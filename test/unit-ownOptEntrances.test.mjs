import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import dispatchAi from '../src/dispatchAi.mjs'
import dispatchClaude from '../src/dispatchClaude.mjs'
import dispatchCodex from '../src/dispatchCodex.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAntigravity from '../src/dispatchAntigravity.mjs'
import dispatchApiAnthropic from '../src/dispatchApiAnthropic.mjs'
import dispatchApiOpenaiCompat from '../src/dispatchApiOpenaiCompat.mjs'
import dispatchApiOpenaiResponses from '../src/dispatchApiOpenaiResponses.mjs'
import dispatchApiTypesafeSystemone from '../src/dispatchApiTypesafeSystemone.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import createAiCaller from '../src/createAiCaller.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import createFileStore from '../src/wkf/createFileStore.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'
import makeArrayCoverageValidator from '../src/wkf/makeArrayCoverageValidator.mjs'
import probeAnthropicKeys from '../src/probeAnthropicKeys.mjs'
import opencodeGoUsage from '../src/opencodeGoUsage.mjs'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import filterOpencodeFree from '../src/filterOpencodeFree.mjs'
import runFanout from '../src/wkf/runFanout.mjs'
import runRolePipeline from '../src/wkf/runRolePipeline.mjs'
import runFanoutPipeline from '../src/wkf/runFanoutPipeline.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { SENT, revoked, pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'

netGuard()


// unit-ownOptEntrances.test.mjs — 對外入口之opt「只讀一般物件之自有屬性; 給了而非一般物件即拒絕」(排程第911項; 帳本R-OWNOPT-1; dspec〈輸入參數之檢測機制〉V4、V5、V11、O1、K3、K9)
//
// 規格句(每案註解標明):
//   O1 undefined、null為未給(照舊); 一般物件(含無原型物件)照舊。
//   O2 opt給了而非一般物件(原始值、陣列、類別實例、Object.create之物件、Map、函數、已撤銷之Proxy)一律拒絕: 派工類入口回ok false、errorType 'params'
//      (額度類、目錄類同; 三個工作流函數之失敗結果另帶errorType 'params'), 同步工廠與函數throw; 不起子行程、不送請求、不寫檔; 訊息為固定字串、不回顯該值(K9)。
//   O3 只讀自有屬性: 原型鏈上之鍵(Object.create之物件、被污染之Object.prototype)不被讀到, 不得因此改變行為。
//   O4 鍵層(V4): 嚴格鍵(派工類入口之全部自有鍵; 其餘入口之未列於一般鍵者)讀取拋錯即params／throw(固定訊息); 一般鍵(逾時、識別字串、回呼之類)讀取拋錯視為未給。
//   O5 值層不變(K3): 一般鍵給了而值無效(如timeoutMs: 'abc')照舊視為未給、取預設, 不因本輪改為拒絕。
//   O6 例外: makeArrayCoverageValidator之鍵不涉安全, 原始值與陣列仍視為未給(options.lenient); 類別實例與Object.create之物件仍拒絕。
//
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔(PATH換為移除真CLI者並驗證; 修前版之無效opt會退回PATH上之預設執行檔), 全域fetch換為記錄替身, netGuard拒絕任何外連;
//   家目錄與帳號設定夾指向空之暫存夾(修前版之無效opt會退回預設帳號, 不得讀到本機真憑證); 可能攜帶金鑰之環境變數於測試期間清空。
//   Object.prototype污染案僅限單一入口呼叫之期間, 以try/finally還原並回驗。


let MSG = 'invalid opt: must be a readable object'
let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'ownOptEntrances')
let HOME_FD = path.join(FD, 'home')
let MARK_FILE = path.join(FD, 'mark.txt')
let MARK_CODE = `
import fs from 'fs'
fs.appendFileSync(${JSON.stringify(MARK_FILE)}, 'x')
process.stdin.on('data', () => {})
process.stdin.on('end', () => {
    process.stdout.write(JSON.stringify({ args: process.argv.slice(2) }))
    process.exit(0)
})
`
let Q = {
    category: { type: 'choice', instructions: '哪一類?', criteria: { '報修': '設備故障', '其他': null } },
    urgent: { type: 'noul', instructions: '是否急迫?' },
}
let ENV_KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENCODE_GO_KEYS', 'AGNES_KEYS', 'CLAUDE_CODE_OAUTH_TOKEN']
let ENV_HOME_KEYS = ['HOME', 'USERPROFILE', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']

class Holder {}


describe('對外入口之opt: 只讀自有屬性、給了而非一般物件即拒絕(排程第911項; 帳本R-OWNOPT-1)', function() {

    let fake = null
    let wkf = null
    let caller = null
    let savedPath = null
    let savedEnv = {}
    let realFetch = null
    let fcalls = [] //全域fetch替身收到之請求

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()

        //驗證PATH上已找不到真CLI(修前版之無效opt會退回預設執行檔; 不以「PATH上有真CLI即拋錯」守門, 見skill[role-coder-for-test] §5.2)
        for (let d of String(process.env.PATH).split(path.delimiter)) {
            for (let n of ['claude', 'opencode', 'codex', 'agy']) {
                for (let ext of ['', '.exe', '.cmd', '.bat']) {
                    assert.strict.equal(d !== '' && fs.existsSync(path.join(d, n + ext)), false, `real CLI still on PATH: ${n}${ext}`)
                }
            }
        }

        //金鑰類環境變數清空、家目錄與帳號設定夾指向空夾(修前版之無效opt會退回預設帳號)
        fs.mkdirSync(HOME_FD, { recursive: true })
        for (let k of [...ENV_KEYS, ...ENV_HOME_KEYS]) {
            savedEnv[k] = process.env[k] === undefined ? null : process.env[k]
        }
        for (let k of ENV_KEYS) {
            process.env[k] = ''
        }
        for (let k of ENV_HOME_KEYS) {
            process.env[k] = HOME_FD
        }

        fake = createFakeCli('fake-own-opt-entrances', MARK_CODE)
        realFetch = globalThis.fetch
        globalThis.fetch = async (url, init) => {
            fcalls.push({ url: String(url), init })
            return new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }], status: 'completed', answers: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
        wkf = dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } } })
        caller = createAiCaller({ extraProviders: [{ id: 'ok:one', kind: 'claude', exe: fake.exe }], pick: ['ok:one'], catalogue: [] })
    })

    after(function() {
        if (savedPath !== null) {
            process.env.PATH = savedPath
        }
        for (let [k, v] of Object.entries(savedEnv)) {
            if (v === null) {
                delete process.env[k]
            }
            else {
                process.env[k] = v
            }
        }
        if (realFetch !== null) {
            globalThis.fetch = realFetch
        }
        if (fake) {
            fake.clean()
        }
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch {}
    })

    beforeEach(function() {
        fcalls.length = 0
        fs.rmSync(MARK_FILE, { force: true })
    })

    let spawned = () => fs.existsSync(MARK_FILE)
    let storeDir = () => path.join(FD, 'carried-store')

    //run, 呼叫入口並收下結果或例外(同步throw與非同步reject同收)
    let run = async (e, o) => {
        try {
            return { thrown: null, r: await e.call(o) }
        }
        catch (err) {
            return { thrown: err, r: null }
        }
    }

    //----- 全部入口(依序: 派工類、遞補與工作流、額度與探測、目錄與store) -----
    //mode: 'result'給結果物件、'throw'同步throw(prefix為其訊息前綴); all: 派工類(讀取opt之全部自有鍵, 全部為嚴格鍵); carry: 若被讀到即會起子行程、送請求或寫檔之鍵;
    //gkey: 該入口之一個嚴格鍵(其getter拋錯應回params／throw); unset: undefined、null為未給時可安全呼叫(額度類會讀本機帳號, 不在此呼叫); revokedType: 已撤銷之Proxy之errorType
    let entrances = () => {
        let rest = { key: 'sk-test-0001', model: 'm', baseURL: 'http://127.0.0.1:9/v1', questions: Q }
        let exeCarry = { exe: fake.exe }
        let list = [
            { name: 'dispatchClaude', mode: 'result', all: true, carry: exeCarry, gkey: 'exe', unset: true, call: (o) => dispatchClaude('abc', o) },
            { name: 'dispatchCodex', mode: 'result', all: true, carry: exeCarry, gkey: 'exe', unset: true, call: (o) => dispatchCodex('abc', o) },
            { name: 'dispatchOpencode', mode: 'result', all: true, carry: exeCarry, gkey: 'exe', unset: true, call: (o) => dispatchOpencode('abc', o) },
            { name: 'dispatchAntigravity', mode: 'result', all: true, carry: exeCarry, gkey: 'exe', unset: true, call: (o) => dispatchAntigravity('abc', o) },
            { name: 'dispatchAi(claude)', mode: 'result', all: true, carry: exeCarry, gkey: 'exe', unset: true, call: (o) => dispatchAi('claude', 'abc', o) },
            { name: 'dispatchApiAnthropic', mode: 'result', all: true, carry: rest, gkey: 'key', unset: true, call: (o) => dispatchApiAnthropic('abc', o) },
            { name: 'dispatchApiOpenaiCompat', mode: 'result', all: true, carry: rest, gkey: 'key', unset: true, call: (o) => dispatchApiOpenaiCompat('abc', o) },
            { name: 'dispatchApiOpenaiResponses', mode: 'result', all: true, carry: rest, gkey: 'key', unset: true, call: (o) => dispatchApiOpenaiResponses('abc', o) },
            { name: 'dispatchApiTypesafeSystemone', mode: 'result', all: true, carry: rest, gkey: 'key', unset: true, call: (o) => dispatchApiTypesafeSystemone('abc', o) },
            { name: 'dispatchAiFallback', mode: 'result', all: true, carry: { providers: [{ id: 'ok:one', kind: 'claude', exe: fake.exe }] }, gkey: 'providers', unset: true, call: (o) => dispatchAiFallback('abc', o) },
            { name: 'createAiCaller', mode: 'throw', prefix: 'createAiCaller: ', carry: { extraProviders: [{ id: 'ok:one', kind: 'claude', exe: fake.exe }], pick: ['ok:one'], catalogue: [] }, gkey: 'pick', extraKeys: ['timeoutMs', 'onEvent'], unset: true, call: (o) => createAiCaller(o) },
            { name: 'createAiCaller之callAI', mode: 'result', carry: { validate: () => true }, gkey: 'validate', extraKeys: ['timeoutMs', 'onEvent'], unset: true, call: (o) => caller.callAI('abc', o) },
            { name: 'dispatchAiWkf', mode: 'throw', prefix: 'dispatchAiWkf: ', carry: { providers: { 'p:one': { kind: 'claude', exe: fake.exe } } }, gkey: 'providers', unset: true, call: (o) => dispatchAiWkf(o) },
            { name: 'dispatchAiWkf之callAi', mode: 'result', all: true, carry: { spec: { use: 'p:one' } }, gkey: 'check', unset: true, call: (o) => wkf.callAi('abc', o) },
            { name: 'dispatchAiWkf之runFanout', mode: 'result', all: true, carry: { task: 'abc', agents: [{ use: 'p:one' }] }, gkey: 'task', unset: true, call: (o) => wkf.runFanout(o) },
            { name: 'dispatchAiWkf之runRolePipeline', mode: 'result', all: true, carry: { input: 'abc', stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }] }, gkey: 'input', unset: true, call: (o) => wkf.runRolePipeline(o) },
            { name: 'dispatchAiWkf之runFanoutPipeline', mode: 'result', all: true, carry: { task: 'abc', agents: [{ use: 'p:one' }], stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }] }, gkey: 'task', unset: true, call: (o) => wkf.runFanoutPipeline(o) },
            { name: 'opencodeGoUsage', mode: 'result', carry: { key: 'oc_sk_carried_key', baseURL: 'http://127.0.0.1:9' }, gkey: 'key', extraKeys: ['baseURL', 'timeoutMs'], unset: true, call: (o) => opencodeGoUsage(o) },
            //(probeAnthropicKeys於readOwnOpt之前先以probeReadable判opt可讀性(修前即有, 帳本R-SAFEOPT-1 A5), 已撤銷之Proxy走其固定訊息)
            { name: 'probeAnthropicKeys', mode: 'result', carry: { baseURL: 'http://127.0.0.1:9' }, gkey: 'baseURL', extraKeys: ['model', 'fetch', 'timeoutMs'], unset: true, revokedText: 'opt is not readable: tag is unreadable', call: (o) => probeAnthropicKeys(['sk-ant-test-0001'], o) },
            { name: 'getQuotaClaude', mode: 'result', carry: { env: {}, homeDir: HOME_FD, usageUrl: 'http://127.0.0.1:9/u' }, gkey: 'homeDir', unset: false, call: (o) => getQuotaClaude('', o) },
            { name: 'getQuotaCodex', mode: 'result', carry: { env: {}, homeDir: HOME_FD, codexHome: HOME_FD, exe: fake.exe, useAppServer: true }, gkey: 'homeDir', unset: false, call: (o) => getQuotaCodex('', o) },
            { name: 'getQuotaAntigravity', mode: 'result', carry: { exe: fake.exe, cwd: HOME_FD, checkVersion: false }, gkey: 'cwd', unset: false, call: (o) => getQuotaAntigravity('', o) },
            { name: 'filterOpencodeFree', mode: 'result', carry: { exe: fake.exe, query: () => [] }, gkey: 'exe', unset: true, revokedType: 'other', call: (o) => filterOpencodeFree([], o) },
            { name: 'resolveProviders', mode: 'throw', prefix: '', carry: { env: {}, pick: [] }, gkey: 'env', unset: true, call: (o) => resolveProviders([{ id: 'a:b', kind: 'claude' }], o) },
            { name: 'resolveCatalogue', mode: 'throw', prefix: '', carry: { catalogue: [], pick: [] }, gkey: 'pick', unset: true, call: (o) => resolveCatalogue(o) },
            { name: 'createFileStore', mode: 'throw', prefix: 'createFileStore: ', carry: { dir: storeDir() }, gkey: 'dir', unset: true, call: (o) => createFileStore(o) },
            { name: 'createUsageCounter', mode: 'throw', prefix: 'createUsageCounter: ', carry: { dir: storeDir() }, gkey: 'dir', unset: true, call: (o) => createUsageCounter(o) },
        ]
        return list
    }

    //不合格之opt(每種附carry: 若被讀到即會產生副作用)
    let badKinds = (carry) => [
        ['string', 'x'],
        ['number', 5],
        ['boolean', true],
        ['symbol', Symbol(SENT)],
        ['bigint', 10n],
        ['array', []],
        ['array with own keys', Object.assign([], carry)],
        ['class instance', Object.assign(new Holder(), carry, { note: SENT })],
        ['prototype keys', Object.create(carry)],
        ['Map', new Map()],
        ['function', Object.assign(() => 1, carry)],
        ['revoked proxy', revoked()],
    ]

    //judge, 一次呼叫之觀察列(結果或例外之固定訊息、是否回顯該值、是否起子行程、送請求、寫檔)
    let observe = ({ thrown, r }) => {
        let text = thrown ? String(thrown.message) : String(r && r.error)
        return {
            threw: thrown !== null,
            errorType: thrown ? null : (r && r.errorType),
            ok: thrown ? null : (r && r.ok),
            text,
            echo: text.includes(SENT),
            spawned: spawned(),
            fetches: fcalls.length,
            wrote: fs.existsSync(storeDir()),
        }
    }

    //---------- O2: 拒絕(每個入口 × 每種不合格opt) ----------
    describe('O2 給了而非一般物件: 拒絕(固定訊息、不回顯、不起子行程、不送請求、不寫檔)', function() {

        let names = ['dispatchClaude', 'dispatchCodex', 'dispatchOpencode', 'dispatchAntigravity', 'dispatchAi(claude)', 'dispatchApiAnthropic', 'dispatchApiOpenaiCompat', 'dispatchApiOpenaiResponses', 'dispatchApiTypesafeSystemone',
            'dispatchAiFallback', 'createAiCaller', 'createAiCaller之callAI', 'dispatchAiWkf', 'dispatchAiWkf之callAi', 'dispatchAiWkf之runFanout', 'dispatchAiWkf之runRolePipeline', 'dispatchAiWkf之runFanoutPipeline',
            'opencodeGoUsage', 'probeAnthropicKeys', 'getQuotaClaude', 'getQuotaCodex', 'getQuotaAntigravity', 'filterOpencodeFree', 'resolveProviders', 'resolveCatalogue', 'createFileStore', 'createUsageCounter']

        it('盤點: 入口清單即上列全部(新增入口須同步列入)', function() {
            assert.strict.deepEqual(entrances().map((e) => e.name), names)
        })

        for (let name of names) {
            it(`${name}: 原始值、陣列、類別實例、Object.create之物件、Map、函數、已撤銷之Proxy皆拒絕`, async function() {
                let e = entrances().find((x) => x.name === name)
                let rows = []
                let want = []
                for (let [label, o] of badKinds(e.carry)) {
                    fcalls.length = 0
                    fs.rmSync(MARK_FILE, { force: true })
                    fs.rmSync(storeDir(), { recursive: true, force: true })
                    let t = observe(await run(e, o))
                    let type = label === 'revoked proxy' && e.revokedType ? e.revokedType : 'params'
                    if (e.mode === 'throw') {
                        rows.push([label, t.threw, t.text, t.echo, t.spawned, t.fetches, t.wrote])
                        want.push([label, true, `${e.prefix}${MSG}`, false, false, 0, false])
                    }
                    else {
                        rows.push([label, t.threw, t.errorType, t.ok === true, t.text, t.echo, t.spawned, t.fetches, t.wrote])
                        want.push([label, false, type, false, label === 'revoked proxy' && e.revokedText ? e.revokedText : MSG, false, false, 0, false])
                    }
                }
                assert.strict.deepEqual(rows, want)
            })
        }

    })

    //---------- O1: 未給與一般物件照舊 ----------
    describe('O1 undefined、null(未給)與一般物件照舊: 不被判為不合格', function() {

        for (let name of ['dispatchClaude', 'dispatchCodex', 'dispatchOpencode', 'dispatchAntigravity', 'dispatchAi(claude)', 'dispatchApiAnthropic', 'dispatchApiOpenaiCompat', 'dispatchApiOpenaiResponses', 'dispatchApiTypesafeSystemone',
            'dispatchAiFallback', 'createAiCaller', 'createAiCaller之callAI', 'dispatchAiWkf', 'dispatchAiWkf之callAi', 'dispatchAiWkf之runFanout', 'dispatchAiWkf之runRolePipeline', 'dispatchAiWkf之runFanoutPipeline',
            'opencodeGoUsage', 'probeAnthropicKeys', 'filterOpencodeFree', 'resolveProviders', 'resolveCatalogue', 'createFileStore', 'createUsageCounter']) {
            it(`${name}: undefined、null、{}、無原型物件皆不得以「invalid opt」拒絕`, async function() {
                let e = entrances().find((x) => x.name === name)
                let rows = []
                for (let [label, o] of [['undefined', undefined], ['null', null], ['{}', {}], ['null-prototype', Object.create(null)]]) {
                    let t = observe(await run(e, o))
                    rows.push([label, t.text.endsWith(MSG)])
                }
                assert.strict.deepEqual(rows, [['undefined', false], ['null', false], ['{}', false], ['null-prototype', false]])
            })
        }

        it('額度類(getQuotaClaude、getQuotaCodex、getQuotaAntigravity)之未給不在此呼叫(會讀本機帳號), 以隔離之env與家目錄之一般物件代之: 不被判為不合格', async function() {
            let rows = []
            for (let e of entrances().filter((x) => x.unset === false)) {
                let t = observe(await run(e, { env: {}, homeDir: HOME_FD, codexHome: HOME_FD, useAppServer: false, checkVersion: false, exe: fake.exe, cwd: HOME_FD }))
                rows.push([e.name, t.errorType === 'params' && t.text.endsWith(MSG)])
            }
            assert.strict.deepEqual(rows, [['getQuotaClaude', false], ['getQuotaCodex', false], ['getQuotaAntigravity', false]])
        })

    })

    //---------- O4: 鍵層 ----------
    describe('O4 嚴格鍵讀取拋錯即params／throw(固定訊息、不夾帶例外文字); 一般鍵讀取拋錯視為未給', function() {

        //boom, 帶一個「讀取即拋錯」之自有鍵k之物件(base之鍵一併帶入; 不以展開語法複製, 展開會當場讀取而拋錯)
        let boom = (k, base = {}) => Object.defineProperty({ ...base }, k, {
            enumerable: true,
            get() {
                throw new Error(`boom ${SENT}`)
            },
        })

        let names = ['dispatchClaude', 'dispatchCodex', 'dispatchOpencode', 'dispatchAntigravity', 'dispatchAi(claude)', 'dispatchApiAnthropic', 'dispatchApiOpenaiCompat', 'dispatchApiOpenaiResponses', 'dispatchApiTypesafeSystemone',
            'dispatchAiFallback', 'createAiCaller', 'createAiCaller之callAI', 'dispatchAiWkf', 'dispatchAiWkf之callAi', 'dispatchAiWkf之runFanout', 'dispatchAiWkf之runRolePipeline', 'dispatchAiWkf之runFanoutPipeline',
            'opencodeGoUsage', 'probeAnthropicKeys', 'getQuotaClaude', 'getQuotaCodex', 'getQuotaAntigravity', 'filterOpencodeFree', 'resolveProviders', 'resolveCatalogue', 'createFileStore', 'createUsageCounter']

        for (let name of names) {
            it(`${name}: 嚴格鍵之getter拋錯 → 固定訊息拒絕、不起子行程、不送請求`, async function() {
                let e = entrances().find((x) => x.name === name)
                //派工類(all)讀取全部自有鍵, 未列名之鍵與逾時鍵(timeoutMs)亦為嚴格鍵(主控裁示: 嚴格僅及讀取, 值層不變, 見O5); 非all者另列其逾時、回呼類之嚴格鍵(extraKeys)
                let keys = e.all ? [e.gkey, 'zzzUnlisted', 'timeoutMs'] : [e.gkey, ...(e.extraKeys || [])]
                let rows = []
                let want = []
                for (let k of keys) {
                    fcalls.length = 0
                    fs.rmSync(MARK_FILE, { force: true })
                    let t = observe(await run(e, boom(k)))
                    let msg = `invalid opt.${k}: must be readable`
                    if (e.mode === 'throw') {
                        rows.push([k, t.threw, t.text, t.echo, t.spawned, t.fetches])
                        want.push([k, true, `${e.prefix}${msg}`, false, false, 0])
                    }
                    else {
                        rows.push([k, t.threw, t.errorType, t.text, t.echo, t.spawned, t.fetches])
                        want.push([k, false, e.revokedType || 'params', msg, false, false, 0]) //(filterOpencodeFree之讀取拋錯同修前之最後防線歸other, 其餘params)
                    }
                }
                assert.strict.deepEqual(rows, want)
            })
        }

        //一般鍵(只影響逾時、識別字串與回呼之類; 僅修前即以一般鍵讀取之入口: resolveCatalogue、createFileStore、額度類、filterOpencodeFree): getter拋錯視為未給, 照常進行(同修前, 本輪未改);
        //本輪新轉入之入口(派工類、callAI、probeAnthropicKeys、opencodeGoUsage、createAiCaller)之逾時、回呼鍵則為嚴格鍵(讀取拋錯即params, 同修前之readCallerObj／例外行為; 見上方各入口之案)
        it('一般鍵之getter拋錯視為未給(取預設; 同修前): resolveCatalogue之timeoutMs與providerTimeouts、createFileStore之stamp、額度類與filterOpencodeFree之timeoutMs', async function() {
            let rows = []

            for (let k of ['timeoutMs', 'providerTimeouts']) {
                let o = { catalogue: [], extraProviders: [], pick: [] }
                Object.defineProperty(o, k, {
                    enumerable: true,
                    get() {
                        throw new Error('x')
                    }
                })
                let t2 = observe(await run({ call: (x) => resolveCatalogue(x) }, o))
                rows.push([`resolveCatalogue.${k}`, t2.threw, t2.errorType === 'params', false])
            }

            let t4 = observe(await run({ call: (o) => createFileStore(o) }, boom('stamp', { dir: path.join(FD, 'stamp') })))
            rows.push(['createFileStore.stamp', t4.threw, t4.errorType === 'params', false])

            let base = { env: {}, homeDir: HOME_FD, codexHome: HOME_FD, useAppServer: false, checkVersion: false, exe: fake.exe, cwd: HOME_FD }
            for (let [name, call] of [['getQuotaClaude', (o) => getQuotaClaude('', o)], ['getQuotaCodex', (o) => getQuotaCodex('', o)], ['getQuotaAntigravity', (o) => getQuotaAntigravity('', o)]]) {
                let t5 = observe(await run({ call }, boom('timeoutMs', base)))
                rows.push([`${name}.timeoutMs`, t5.threw, t5.errorType === 'params', false])
            }
            let t6 = observe(await run({ call: (o) => filterOpencodeFree([], o) }, boom('timeoutMs', { exe: fake.exe })))
            rows.push(['filterOpencodeFree.timeoutMs', t6.threw, t6.errorType === 'params', false])

            assert.strict.deepEqual(rows, [
                ['resolveCatalogue.timeoutMs', false, false, false],
                ['resolveCatalogue.providerTimeouts', false, false, false],
                ['createFileStore.stamp', false, false, false],
                ['getQuotaClaude.timeoutMs', false, false, false],
                ['getQuotaCodex.timeoutMs', false, false, false],
                ['getQuotaAntigravity.timeoutMs', false, false, false],
                ['filterOpencodeFree.timeoutMs', false, false, false],
            ])
        })

    })

    //---------- O5: 值層不變 ----------
    describe('O5 一般鍵給了而值無效照舊視為未給(取預設), 不因本輪改為拒絕', function() {

        it('派工類CLI四家與dispatchAi: timeoutMs給了而無效(\'abc\'、-1、0、{})照舊起子行程、不params', async function() {
            let rows = []
            for (let [name, call] of [
                ['dispatchClaude', (o) => dispatchClaude('abc', o)],
                ['dispatchCodex', (o) => dispatchCodex('abc', o)],
                ['dispatchOpencode', (o) => dispatchOpencode('abc', o)],
                ['dispatchAntigravity', (o) => dispatchAntigravity('abc', o)],
                ['dispatchAi(claude)', (o) => dispatchAi('claude', 'abc', o)],
            ]) {
                for (let v of ['abc', -1, 0, {}]) {
                    fs.rmSync(MARK_FILE, { force: true })
                    let t = await call({ exe: fake.exe, timeoutMs: v })
                    rows.push([name, typeof v === 'object' ? 'object' : v, t.errorType === 'params', spawned()])
                }
            }
            assert.strict.deepEqual(rows, rows.map(([name, v]) => [name, v, false, true]))
            assert.strict.equal(rows.length, 20)
        })

        it('REST四家: timeoutMs給了而無效(\'abc\'、-1、0)照舊送出請求、不params', async function() {
            let rest = { key: 'sk-test-0001', model: 'm', baseURL: 'http://127.0.0.1:9/v1', questions: Q }
            let rows = []
            for (let [name, call] of [
                ['dispatchApiAnthropic', (o) => dispatchApiAnthropic('abc', o)],
                ['dispatchApiOpenaiCompat', (o) => dispatchApiOpenaiCompat('abc', o)],
                ['dispatchApiOpenaiResponses', (o) => dispatchApiOpenaiResponses('abc', o)],
                ['dispatchApiTypesafeSystemone', (o) => dispatchApiTypesafeSystemone('abc', o)],
            ]) {
                for (let v of ['abc', -1, 0]) {
                    fcalls.length = 0
                    let t = await call({ ...rest, timeoutMs: v })
                    rows.push([name, v, t.errorType === 'params', fcalls.length])
                }
            }
            assert.strict.deepEqual(rows, rows.map(([name, v]) => [name, v, false, 1]))
            assert.strict.equal(rows.length, 12)
        })

        it('callAI、resolveCatalogue、probeAnthropicKeys、額度類、filterOpencodeFree: 一般鍵(timeoutMs)給了而無效照舊, 不拒絕', async function() {
            let rows = []
            let t = observe(await run({ call: (o) => caller.callAI('abc', o) }, { timeoutMs: 'abc' }))
            rows.push(['callAI', t.errorType === 'params', t.spawned])
            let t2 = observe(await run({ call: (o) => resolveCatalogue(o) }, { catalogue: [], extraProviders: [], pick: [], timeoutMs: 'abc', providerTimeouts: 5 }))
            rows.push(['resolveCatalogue', t2.threw, false])
            fcalls.length = 0
            let t3 = observe(await run({ call: (o) => probeAnthropicKeys(['sk-ant-test-0001'], o) }, { baseURL: 'http://127.0.0.1:9', timeoutMs: 'abc' }))
            rows.push(['probeAnthropicKeys', t3.errorType === 'params', t3.fetches])
            let base = { env: {}, homeDir: HOME_FD, codexHome: HOME_FD, useAppServer: false, checkVersion: false, exe: fake.exe, cwd: HOME_FD, timeoutMs: 'abc' }
            for (let [name, call] of [['getQuotaClaude', (o) => getQuotaClaude('', o)], ['getQuotaCodex', (o) => getQuotaCodex('', o)], ['getQuotaAntigravity', (o) => getQuotaAntigravity('', o)]]) {
                let t4 = observe(await run({ call }, base))
                rows.push([name, t4.errorType === 'params', false])
            }
            let t5 = observe(await run({ call: (o) => filterOpencodeFree([], o) }, { exe: fake.exe, timeoutMs: 'abc' }))
            rows.push(['filterOpencodeFree', t5.errorType === 'params', false])
            assert.strict.deepEqual(rows, [
                ['callAI', false, true],
                ['resolveCatalogue', false, false],
                ['probeAnthropicKeys', false, 1],
                ['getQuotaClaude', false, false],
                ['getQuotaCodex', false, false],
                ['getQuotaAntigravity', false, false],
                ['filterOpencodeFree', false, false],
            ])
        })

    })

    //---------- O3: 只讀自有屬性(被污染之Object.prototype) ----------
    describe('O3 只讀自有屬性: Object.prototype上之同名鍵不被讀到', function() {

        //withPolluted, 於fn執行期間在Object.prototype加上不可列舉之同名鍵, 結束後還原並回驗
        let withPolluted = async (props, fn) => {
            let names = Object.keys(props)
            for (let k of names) {
                assert.strict.equal(Object.hasOwn(Object.prototype, k), false, `Object.prototype already has ${k}`)
            }
            for (let [k, v] of Object.entries(props)) {
                // eslint-disable-next-line no-extend-native -- 刻意污染原型以驗防護, finally內還原
                Object.defineProperty(Object.prototype, k, { value: v, configurable: true, writable: true, enumerable: false })
            }
            try {
                return await fn()
            }
            finally {
                for (let k of names) {
                    delete Object.prototype[k]
                }
                for (let k of names) {
                    assert.strict.equal(Object.hasOwn(Object.prototype, k), false, `Object.prototype still has ${k}`)
                }
            }
        }

        //summarize, 呼叫一次並取其可比對之摘要(含是否起子行程、送出之請求網址)
        let summarize = async (call, proj) => {
            fcalls.length = 0
            fs.rmSync(MARK_FILE, { force: true })
            fs.rmSync(storeDir(), { recursive: true, force: true })
            let out = null
            try {
                out = { ret: proj(await call()) }
            }
            catch (err) {
                out = { threw: String(err.message) }
            }
            return { out, spawned: spawned(), urls: fcalls.map((c) => c.url), wrote: fs.existsSync(storeDir()) }
        }

        let pr = (r) => ({ ok: r.ok, errorType: r.errorType })
        let cases = () => {
            let restP = { key: 'sk-test-0001', model: 'm', baseURL: 'http://127.0.0.1:9/v1', questions: Q }
            return [
                { name: 'dispatchClaude', props: { exe: fake.exe }, call: (o) => dispatchClaude('abc', o), proj: pr },
                { name: 'dispatchCodex', props: { exe: fake.exe }, call: (o) => dispatchCodex('abc', o), proj: pr },
                { name: 'dispatchOpencode', props: { exe: fake.exe }, call: (o) => dispatchOpencode('abc', o), proj: pr },
                { name: 'dispatchAntigravity', props: { exe: fake.exe }, call: (o) => dispatchAntigravity('abc', o), proj: pr },
                { name: 'dispatchAi(claude)', props: { exe: fake.exe }, call: (o) => dispatchAi('claude', 'abc', o), proj: pr },
                { name: 'dispatchApiAnthropic', props: restP, call: (o) => dispatchApiAnthropic('abc', o), proj: pr },
                { name: 'dispatchApiOpenaiCompat', props: restP, call: (o) => dispatchApiOpenaiCompat('abc', o), proj: pr },
                { name: 'dispatchApiOpenaiResponses', props: restP, call: (o) => dispatchApiOpenaiResponses('abc', o), proj: pr },
                { name: 'dispatchApiTypesafeSystemone', props: restP, call: (o) => dispatchApiTypesafeSystemone('abc', o), proj: pr },
                { name: 'dispatchAiFallback', props: { providers: [{ id: 'ok:one', kind: 'claude', exe: fake.exe }] }, call: (o) => dispatchAiFallback('abc', o), proj: pr },
                { name: 'createAiCaller', props: { catalogue: [] }, call: (o) => createAiCaller(o), proj: (c) => c.providers.length },
                //(callAI之逐次鍵以budgetMs為例: validate雖亦由callAI讀取, 但被污染時另會經內部交接之選項物件於下層(runExecCli等)被讀到, 見帳本R-OWNOPT-1之範圍外項, 非本入口之opt自有屬性限制所及)
                { name: 'createAiCaller之callAI', props: { budgetMs: 1 }, call: (o) => caller.callAI('abc', o), proj: pr },
                { name: 'dispatchAiWkf之callAi', props: { spec: { use: 'p:one' } }, call: (o) => wkf.callAi('abc', o), proj: pr },
                { name: 'dispatchAiWkf之runFanout', props: { task: 'abc', agents: [{ use: 'p:one' }] }, call: (o) => wkf.runFanout(o), proj: pr },
                { name: 'dispatchAiWkf之runRolePipeline', props: { input: 'abc', stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }] }, call: (o) => wkf.runRolePipeline(o), proj: pr },
                { name: 'dispatchAiWkf之runFanoutPipeline', props: { task: 'abc', agents: [{ use: 'p:one' }], stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }] }, call: (o) => wkf.runFanoutPipeline(o), proj: pr },
                { name: 'opencodeGoUsage', props: { key: 'oc_sk_polluted_key', baseURL: 'http://127.0.0.1:9' }, call: (o) => opencodeGoUsage(o), proj: pr },
                { name: 'probeAnthropicKeys', props: { baseURL: 'http://127.0.0.1:9' }, call: (o) => probeAnthropicKeys(['sk-ant-test-0001'], o), proj: (r) => r.errorType },
                { name: 'dispatchAiWkf', props: { providers: { 'p:one': { kind: 'claude', exe: fake.exe } } }, call: (o) => dispatchAiWkf(o), proj: (w) => Object.keys(w.providers) },
                { name: 'getQuotaClaude', props: { env: { ANTHROPIC_API_KEY: 'sk-ant-polluted-0001' } }, base: { homeDir: HOME_FD, timeoutMs: 3000 }, call: (o) => getQuotaClaude('', o), proj: pr },
                { name: 'getQuotaCodex', props: { exe: fake.exe }, base: { env: {}, homeDir: HOME_FD, codexHome: HOME_FD, useAppServer: true, timeoutMs: 3000 }, call: (o) => getQuotaCodex('', o), proj: pr },
                { name: 'getQuotaAntigravity', props: { exe: fake.exe }, base: { cwd: HOME_FD, checkVersion: true, timeoutMs: 3000 }, call: (o) => getQuotaAntigravity('', o), proj: pr },
                { name: 'filterOpencodeFree', props: { exe: fake.exe }, call: (o) => filterOpencodeFree([], o), proj: pr },
                { name: 'resolveCatalogue', props: { pick: ['zzz:none'] }, call: (o) => resolveCatalogue(o), proj: (r) => r.resolved.providers.length },
                { name: 'resolveProviders', props: { pick: ['zzz:none'] }, call: (o) => resolveProviders([{ id: 'a:b', kind: 'claude' }], o), proj: (r) => r.providers.length },
                { name: 'createFileStore', props: { dir: storeDir() }, call: (o) => createFileStore(o), proj: () => 'created' },
                { name: 'createUsageCounter', props: { dir: storeDir() }, call: (o) => createUsageCounter(o), proj: () => 'created' },
            ]
        }

        let caseNames = ['dispatchClaude', 'dispatchCodex', 'dispatchOpencode', 'dispatchAntigravity', 'dispatchAi(claude)', 'dispatchApiAnthropic', 'dispatchApiOpenaiCompat', 'dispatchApiOpenaiResponses', 'dispatchApiTypesafeSystemone',
            'dispatchAiFallback', 'createAiCaller', 'createAiCaller之callAI', 'dispatchAiWkf之callAi', 'dispatchAiWkf之runFanout', 'dispatchAiWkf之runRolePipeline', 'dispatchAiWkf之runFanoutPipeline',
            'opencodeGoUsage', 'probeAnthropicKeys', 'dispatchAiWkf', 'getQuotaClaude', 'getQuotaCodex', 'getQuotaAntigravity', 'filterOpencodeFree', 'resolveCatalogue', 'resolveProviders', 'createFileStore', 'createUsageCounter']

        it('盤點: 案例清單即上列全部', function() {
            assert.strict.deepEqual(cases().map((c) => c.name), caseNames)
        })

        for (let name of caseNames) {
            it(`${name}: 原型鏈上之同名鍵不被讀到(行為與未污染時相同); 前提: 同樣之鍵若為自有鍵則行為不同(鑑別力)`, async function() {
                let c = cases().find((x) => x.name === name)
                let base = c.base || {}
                let clean = await summarize(() => c.call({ ...base }), c.proj)
                let own = await summarize(() => c.call({ ...base, ...c.props }), c.proj)
                assert.notDeepStrictEqual(own, clean) //前提: 此鍵之有無會改變行為, 污染案才有鑑別力
                let polluted = await withPolluted(c.props, () => summarize(() => c.call({ ...base }), c.proj))
                assert.strict.deepEqual(polluted, clean)
            })
        }

    })

    //---------- O7: 每個自有鍵只讀一次(轉傳下層時以快照轉傳) ----------
    describe('O7 每個自有鍵只讀一次: 工作流函數取得快照後以快照轉傳, 不再回頭讀原opt(dspec V11)', function() {

        //readCount, 於key上掛會計次之getter(其值為val)後呼叫, 回傳該getter被讀之次數(結果之成敗不論, 只量讀取次數)
        let readCount = async (call, base, key, val) => {
            let n = 0
            let o = { ...base }
            Object.defineProperty(o, key, {
                get() {
                    n++
                    return val
                },
                enumerable: true,
                configurable: true,
            })
            fs.rmSync(storeDir(), { recursive: true, force: true })
            try {
                await call(o)
            }
            catch {}
            return n
        }

        let prov = () => ({ 'p:one': { kind: 'claude', exe: fake.exe } })
        let agents = [{ use: 'p:one' }]
        let stages = [{ id: 's1', use: 'p:one', prompt: () => 'abc' }]
        let cases = () => [
            //[入口, 呼叫, 其餘之鍵, 掛getter之鍵, 其值]
            ['dispatchAiWkf之callAi(綁定層之展開)', (o) => wkf.callAi('abc', o), { }, 'spec', { use: 'p:one' }],
            ['dispatchAiWkf之runFanout(綁定層之展開)', (o) => wkf.runFanout(o), { agents }, 'task', 'abc'],
            ['dispatchAiWkf之runRolePipeline(綁定層之展開)', (o) => wkf.runRolePipeline(o), { stages }, 'input', 'abc'],
            ['dispatchAiWkf之runFanoutPipeline(綁定層之展開)', (o) => wkf.runFanoutPipeline(o), { agents, stages }, 'task', 'abc'],
            ['runFanout(直接呼叫)', (o) => runFanout(o), { providers: prov(), agents }, 'task', 'abc'],
            ['runRolePipeline(直接呼叫)', (o) => runRolePipeline(o), { providers: prov(), stages }, 'input', 'abc'],
            ['runFanoutPipeline(直接呼叫; 其後以omit轉傳前後段)', (o) => runFanoutPipeline(o), { providers: prov(), agents, stages }, 'task', 'abc'],
        ]

        //(cases()於案內才求值: describe本體執行時fake尚未建立)
        let caseNames = [
            'dispatchAiWkf之callAi(綁定層之展開)', 'dispatchAiWkf之runFanout(綁定層之展開)', 'dispatchAiWkf之runRolePipeline(綁定層之展開)', 'dispatchAiWkf之runFanoutPipeline(綁定層之展開)',
            'runFanout(直接呼叫)', 'runRolePipeline(直接呼叫)', 'runFanoutPipeline(直接呼叫; 其後以omit轉傳前後段)',
        ]

        it('盤點: 案例清單即上列全部', function() {
            assert.strict.deepEqual(cases().map((c) => c[0]), caseNames)
        })

        for (let name of caseNames) {
            it(`${name}: 自有鍵之getter只被讀一次(後續之展開與omit讀的是快照, 不再觸發getter)`, async function() {
                let c = cases().find((x) => x[0] === name)
                let n = await readCount(c[1], c[2], c[3], c[4])
                assert.strict.equal(n, 1)
            })
        }

    })

    //---------- O6: 例外 ----------
    describe('O6 makeArrayCoverageValidator之例外(帳本R-OWNOPT-1): 原始值與陣列視為未給; 類別實例與Object.create之物件仍拒絕', function() {

        it('原始值、陣列、undefined、null視為未給(不throw; 其鍵不涉安全, 保持原契約)', function() {
            for (let o of ['x', 5, true, [], undefined, null, {}]) {
                assert.strict.doesNotThrow(() => makeArrayCoverageValidator(o))
            }
        })

        it('類別實例、Object.create之物件(原型鏈上之indices不被讀到)、已撤銷之Proxy: throw TypeError, 訊息不回顯', function() {
            let bad = [Object.assign(new Holder(), { indices: [1], note: SENT }), Object.create({ indices: [1] }), new Map(), () => 1, revoked()]
            let rows = []
            for (let o of bad) {
                try {
                    makeArrayCoverageValidator(o)
                    rows.push(['no throw'])
                }
                catch (err) {
                    rows.push([err instanceof TypeError, err.message, err.message.includes(SENT)])
                }
            }
            assert.strict.deepEqual(rows, bad.map(() => [true, `makeArrayCoverageValidator 之 ${MSG}`, false]))
        })

    })

})
