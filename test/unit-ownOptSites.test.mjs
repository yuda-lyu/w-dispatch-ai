import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import path from 'path'
import { fileURLToPath } from 'url'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { readAttemptHints } from '../src/attemptDeadline.mjs'
import cliSpawnGate, { createCountCli, createCpuSampler, createGateState } from '../src/cliSpawnGate.mjs'
import { coolCfgOf, normRec, REASONS } from '../src/cooling.mjs'
import { isGoEntry, resolveQuotaGate } from '../src/goQuotaGate.mjs'
import { resolveSubQuotaGate } from '../src/subQuotaGate.mjs'
import fetchQuotaJson from '../src/quota/fetchQuotaJson.mjs'
import toQuotaResult from '../src/quota/toQuotaResult.mjs'
import toQuotaWindow from '../src/quota/toQuotaWindow.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import checkAgyStdinSupport, { clearAgyStdinSupportCache } from '../src/checkAgyStdinSupport.mjs'
import { readEnvOpt, readExesOpt, readPatchOpt, checkSafeOpts } from '../src/readSafeOpt.mjs'
import resolveCatalogue, { mergeCatalogue, timeoutPatch } from '../src/resolveCatalogue.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import runExecCli from '../src/runExecCli.mjs'
import callAiWithFallback from '../src/wkf/callAiWithFallback.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-ownOptSites.test.mjs — 「只讀自有屬性」之逐站測試(排程第1158、1159項之變異核查補案; 帳本R-OWNOPT-1之2026-12-14延伸[dai1158]; dspec〈輸入參數之檢測機制〉V4、V11)
//
// 緣由: 逐站變異(把各站之ownRead／ownGet／snapOwn改回「讀繼承鍵」之寫法)核查時, 不少站點無案例會轉紅——它們是匯出之內部函數(readAttemptHints、normRec、isGoEntry、
//   resolveSubQuotaGate、timeoutPatch……)或內部交接物件(spawnGate、spawnGateHints、transientRetry)之讀取站, 先前只經公開入口間接覆蓋(入口已快照, 內層讀法不被檢驗)。
// 規格句(每案註解標明):
//   X1 各站之讀取只認自有鍵: 物件上未給之鍵, 即使Object.prototype(污染)或自訂原型上有同名鍵亦不讀(結果與未給時相同)。
//   X2 鑑別力(前提): 同一鍵若為「自有」鍵則結果不同——污染案才證明了「被讀到」會改變行為。
//   X3 污染於finally還原並回驗(afterEach再補一道); 污染期間只呼叫單一被測函數。
//
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔(PATH換為移除真CLI者)、全域fetch換為記錄替身、netGuard拒絕外連。


let HERE = path.dirname(fileURLToPath(import.meta.url))
let inh = (proto, own = {}) => Object.assign(Object.create(proto), own) //自有鍵own＋自訂原型之繼承鍵proto

//same, 逐站之共同判式: clean(未給)＝polluted(污染), 且own(同鍵為自有)≠clean(前提X2); f(extra)以extra為被測物件上之額外自有鍵
let same = async (label, props, f, own = props) => {
    let clean = await f({})
    let ownR = await f(own)
    assert.notDeepStrictEqual(ownR, clean, `${label}: 前提不成立(此鍵為自有鍵時結果應與未給不同, 污染案才有鑑別力)`)
    let polluted = await withPolluted(props, () => f({}))
    assert.strict.deepEqual(polluted, clean, `${label}: 污染之鍵被讀到`)
}


describe('逐站: 內部函數與交接物件只讀自有屬性(排程第1158、1159項; 帳本R-OWNOPT-1)', function() {

    this.timeout(60000)

    let fake = null
    let fakeVer = null
    let fakeAgy = null
    let fakeCodex = null
    let fakeTrans = null
    let savedPath = null
    let realFetch = null
    let fcalls = []
    let seqNo = 0

    let TRANS_CODE = `
import fs from 'node:fs'
let args = process.argv.slice(2)
let counter = (args.find((x) => x.startsWith('--counter=')) || '').slice(10)
let n = 0
try {
    n = Number(fs.readFileSync(counter, 'utf8'))
}
catch {}
fs.writeFileSync(counter, String(n + 1))
let chunks = []
process.stdin.on('data', (d) => chunks.push(d))
process.stdin.on('end', () => {
    if (n === 0) {
        process.stderr.write('Error: Unexpected error database is locked')
        process.exit(1)
    }
    process.stdout.write(JSON.stringify({ env: process.env.FAKE_ENV || null, cwd: process.cwd(), stdin: Buffer.concat(chunks).toString('utf8') }))
    process.exit(0)
})
`
    let AGY_CODE = `
let args = process.argv.slice(2)
let say = (o) => process.stdout.write((typeof o === 'string' ? o : JSON.stringify(o)) + '\\n')
if (args.includes('--version')) {
    say('1.1.27')
    process.exit(0)
}
say({ status: 'SUCCESS', num_turns: 0, usage: {}, command: { name: 'usage', data: { description: 'd', groups: [
    { name: 'Gemini Models', buckets: [ { id: 'gemini-5h', window: '5h', remaining_fraction: 0.5, reset_time: '2099-01-01T05:00:00Z' } ] },
] } } })
process.exit(0)
`
    let CODEX_CODE = `
import readline from 'readline'
let rl = readline.createInterface({ input: process.stdin })
rl.on('line', (l) => {
    let m = null
    try {
        m = JSON.parse(l)
    }
    catch (e) {
        return
    }
    if (m.id === undefined) {
        return
    }
    let out = (result) => process.stdout.write(JSON.stringify({ id: m.id, result }) + '\\n')
    if (m.method === 'initialize') {
        return out({ userAgent: 'fake-codex' })
    }
    if (m.method === 'account/read') {
        return out({ account: { type: 'chatgpt', email: 'codex-user@example.com', planType: 'plus' } })
    }
    if (m.method === 'account/rateLimits/read') {
        return out({ rateLimits: { limitId: 'codex', planType: 'plus', primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 4102444800 }, secondary: { usedPercent: 31, windowDurationMins: 10080, resetsAt: 4102444800 } } })
    }
    out({})
})
rl.on('close', () => process.exit(0))
`

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
        fake = createFakeCli('fake-own-opt-sites')
        fakeVer = createFakeCli('fake-own-opt-sites-ver', 'process.stdout.write("1.5.2\\n")\nprocess.exit(0)\n')
        fakeAgy = createFakeCli('fake-own-opt-sites-agy', AGY_CODE)
        fakeCodex = createFakeCli('fake-own-opt-sites-codex', CODEX_CODE)
        fakeTrans = createFakeCli('fake-own-opt-sites-trans', TRANS_CODE)
        realFetch = globalThis.fetch
        globalThis.fetch = async (url, init) => {
            fcalls.push({ url: String(url), method: init ? init.method : undefined, headers: init ? init.headers : undefined, body: init ? init.body : undefined })
            return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
    })

    after(function() {
        restorePolluted()
        if (savedPath !== null) {
            process.env.PATH = savedPath
        }
        if (realFetch !== null) {
            globalThis.fetch = realFetch
        }
        for (let f of [fake, fakeVer, fakeAgy, fakeCodex, fakeTrans]) {
            if (f) {
                f.clean()
            }
        }
    })

    afterEach(function() {
        restorePolluted()
    })


    //---------- 期限提示、守門、冷卻 ----------
    describe('attemptDeadline、cliSpawnGate、cooling之讀取站', function() {

        it('readAttemptHints: attemptHints與其deadlineAt、minAttemptMs、entryTimeoutMs只認自有鍵(X1)', async function() {
            let DA = Date.now() + 600000
            await same('attemptHints', { attemptHints: { deadlineAt: DA } }, (x) => readAttemptHints({ ...x }))
            await same('deadlineAt', { deadlineAt: DA }, (x) => readAttemptHints({ attemptHints: { ...x } }))
            await same('minAttemptMs+entryTimeoutMs', { minAttemptMs: 1234, entryTimeoutMs: 5678 }, (x) => readAttemptHints({ attemptHints: { deadlineAt: DA, ...x } }))
            //自訂原型之attemptHints(物件上之繼承鍵)
            assert.strict.equal(readAttemptHints({ attemptHints: Object.create({ deadlineAt: DA }) }), null)
        })

        it('createCountCli: platform、run只認自有鍵(X1); createCpuSampler: cpus、sleep、now、windowMs只認自有鍵(X1)', async function() {
            //platform: 以記錄用run觀察所選平台之指令(win32為tasklist、其他為ps)
            let other = process.platform === 'win32' ? 'linux' : 'win32'
            let probe = async (x) => {
                let calls = []
                let run = async (file) => {
                    calls.push(file)
                    return ''
                }
                await createCountCli({ run, ...x })(['dai1158-image'])
                return calls
            }
            await same('platform', { platform: other }, probe)

            //run: 未給時走真實runText(win32為tasklist、其他為ps; 失敗即reject, 此處不關心結果), 污染之記錄用run不得被呼叫
            let polluted = []
            let rec = async (file) => {
                polluted.push(file)
                return ''
            }
            await withPolluted({ run: rec }, () => createCountCli({ platform: process.platform })(['dai1158-no-such-image']).catch(() => null))
            assert.strict.equal(polluted.length, 0, '污染之run被呼叫')
            await createCountCli({ platform: process.platform, run: rec })(['dai1158-no-such-image']).catch(() => null)
            assert.strict.equal(polluted.length, 1, '前提: run為自有鍵時被呼叫')

            //createCpuSampler
            let seen = []
            let pol = {
                cpus: () => {
                    seen.push('cpus')
                    return []
                },
                now: () => {
                    seen.push('now')
                    return 0
                },
                sleep: async () => {
                    seen.push('sleep')
                },
            }
            let v = await withPolluted(pol, () => createCpuSampler({ windowMs: 5 }).sample())
            assert.strict.deepEqual(seen, [], '污染之cpus、now、sleep被讀到')
            assert.ok(v === null || (typeof v === 'number' && v >= 0 && v <= 1))
            let seen2 = []
            let own = {
                windowMs: 5,
                cpus: () => {
                    seen2.push('cpus')
                    return []
                },
                sleep: async () => {
                    seen2.push('sleep')
                },
            }
            await createCpuSampler(own).sample()
            assert.ok(seen2.length > 0, '前提: 為自有鍵時被使用')
        })

        it('cliSpawnGate: 取互斥鎖時交pmKeyMutex之選項物件不讀被污染之onTrace(X1)', async function() {
            let ev = []
            let run = (x) => cliSpawnGate({
                kind: 'opencode',
                spawnGate: { maxCli: 5, countCli: async () => 0, ramUsedMax: false, cpuMax: false, minGapMs: false, ticketDir: false, state: createGateState(), deadlineAt: Date.now() + 60000, ...x },
            })
            let clean = await run({})
            assert.strict.equal(clean.outcome, 'pass')
            let polluted = await withPolluted({ onTrace: (e) => ev.push(e) }, () => run({}))
            assert.strict.equal(polluted.outcome, 'pass')
            assert.strict.deepEqual(ev, [], '污染之onTrace被讀到(交wsemi pmKeyMutex之選項物件須無原型)')
            //前提: onTrace為自有鍵時守門自身之觀察回調被呼叫
            let own = []
            await run({ onTrace: (e) => own.push(e) })
            assert.ok(own.length > 0)
        })

        it('coolCfgOf: cooldownMs、cooldownGrowth、cooldownMaxMs只認自有鍵; 交getOptReader之物件不讀被污染之debug(X1)', async function() {
            await same('coolCfg', { cooldownMs: 777, cooldownGrowth: 3, cooldownMaxMs: 99999 }, (x) => coolCfgOf({ ...x }))
            let warns = []
            let ow = console.warn
            console.warn = (...a) => warns.push(a)
            try {
                getOptReader.resetWarned()
                await withPolluted({ debug: true }, () => coolCfgOf({ cooldownGrowth: 'abc' }))
            }
            finally {
                console.warn = ow
                getOptReader.resetWarned()
            }
            assert.strict.deepEqual(warns, [], '污染之debug被讀到(輸出警告)')
        })

        it('normRec: 紀錄之at、n、reason只認自有鍵(X1)', async function() {
            let other = REASONS.find((r) => r !== 'timeout')
            assert.ok(typeof other === 'string', '前提: REASONS含timeout以外之值')
            await same('rec.n', { n: 3 }, (x) => normRec({ at: 5, ...x }, 10))
            await same('rec.reason', { reason: other }, (x) => normRec({ at: 5, n: 1, ...x }, 10))
            await same('rec.at', { at: 5 }, (x) => normRec({ n: 1, ...x }, 10))
        })
    })


    //---------- 用量門檻 ----------
    describe('goQuotaGate、subQuotaGate之讀取站', function() {

        it('isGoEntry: kind與provider各自只認自有鍵(X1; 兩鍵分開污染, 因任一鍵不成立即整體為false)', async function() {
            await same('go.kind', { kind: 'opencode' }, (x) => isGoEntry({ provider: 'opencode-go', ...x }))
            await same('go.provider', { provider: 'opencode-go' }, (x) => isGoEntry({ kind: 'opencode', ...x }))
        })

        it('resolveQuotaGate: state為呼叫端物件, 其cache只認自有鍵(X1)', async function() {
            let pick = (x) => {
                let r = resolveQuotaGate({ state: { ...x } })
                return r.state !== null
            }
            await same('go.state.cache', { cache: new Map() }, pick)
        })

        it('resolveSubQuotaGate: attemptOpt之kind、env、exe、model與state.cache只認自有鍵(X1)', async function() {
            let pickOf = (r) => (r === null ? null : { family: r.family, kind: r.kind, model: r.model, group: r.group, groups: r.groups, familyKey: r.familyKey, hasState: r.state !== null })
            let rs = (ao, raw) => pickOf(resolveSubQuotaGate(raw, ao, 0, 'e1', true))
            await same('sub.kind', { kind: 'codex' }, (x) => rs({ ...x }))
            await same('sub.env', { env: { ANTHROPIC_API_KEY: 'xxx-fake-key' } }, (x) => rs({ kind: 'claude', ...x }))
            await same('sub.exe', { exe: path.join(HERE, 'not-the-claude-cli.exe') }, (x) => rs({ kind: 'claude', ...x }))
            await same('sub.model', { model: 'gemini-2.5-pro' }, (x) => rs({ kind: 'antigravity', ...x }))
            await same('sub.state.cache', { cache: new Map() }, (x) => rs({ kind: 'claude' }, { state: { ...x } }))
        })

        it('resolveSubQuotaGate: windowMax為無原型之字典, 視窗label一律為資料鍵(含名為__proto__者不觸發原型設定器; X1)', function() {
            //windowMax之視窗label取自使用端物件之自有鍵; 以JSON.parse得自有之'__proto__'鍵(字面值寫法不會產生自有鍵)
            let wm = JSON.parse('{"__proto__": 55, "five_hour": 60, "off": false}')
            assert.strict.ok(Object.hasOwn(wm, '__proto__'), '前提: 輸入物件有自有之__proto__鍵')
            let r = resolveSubQuotaGate({ windowMax: wm }, { kind: 'codex' }, 0, 'e1', true)
            assert.strict.equal(Object.getPrototypeOf(r.windowMax), null)
            assert.strict.deepEqual(Object.keys(r.windowMax).sort(), ['__proto__', 'five_hour', 'off'])
            assert.strict.equal(Object.getOwnPropertyDescriptor(r.windowMax, '__proto__').value, 55, '名為__proto__之label被當成原型設定而遺失')
            assert.strict.equal(r.windowMax.five_hour, 60)
            assert.strict.equal(r.windowMax.off, null)
        })
    })


    //---------- 額度讀者 ----------
    describe('quota/*之讀取站', function() {

        it('fetchQuotaJson: opt之method、body、headers、timeoutMs未給時不讀被污染之鍵; 本文物件時Content-Type只認headers自有鍵(X1)', async function() {
            let f = async (x, extra = {}) => {
                fcalls.length = 0
                let r = await fetchQuotaJson('http://127.0.0.1:9/dai1158', { ...x })
                return { ok: r.ok, status: r.status, req: fcalls.map((c) => ({ method: c.method, headers: c.headers, body: c.body })), extra }
            }
            await same('fetch.opt', { method: 'POST', body: '{"polluted":1}', headers: { 'X-Polluted': '1' } }, f)
            //Content-Type: headers為{}時補application/json; 污染之'Content-Type'不得被當成「已給」
            let ct = async () => {
                fcalls.length = 0
                await fetchQuotaJson('http://127.0.0.1:9/dai1158', { method: 'POST', body: { a: 1 } })
                return fcalls.map((c) => c.headers)
            }
            let clean = await ct()
            assert.strict.deepEqual(clean, [{ 'Content-Type': 'application/json' }], '前提: 本文為物件且headers未給時補Content-Type')
            let polluted = await withPolluted({ 'Content-Type': 'text/plain' }, ct)
            assert.strict.deepEqual(polluted, clean, '污染之Content-Type被讀到')
        })

        it('toQuotaResult與toQuotaWindow: 內部字面值交接之未給鍵不讀被污染之Object.prototype(X1)', async function() {
            let rProps = { email: 'p@example.com', emailWant: 'w@example.com', error: 'POLLUTED', errorType: 'polluted', windows: [{ a: 1 }], plan: 'P', planTier: 'PT', source: 'S', credits: { c: 1 }, raw: { r: 1 }, durationMs: 99 }
            await same('toQuotaResult', rProps, (x) => toQuotaResult('claude', { ...x }))
            let wProps = { key: 'K', windowSeconds: 3600, label: 'L', usedPercent: 50, resetAt: '2030-01-01T00:00:00Z', resetAfterSeconds: 5, scope: 'S', active: true, severity: 'exhausted' }
            await same('toQuotaWindow', wProps, (x) => toQuotaWindow({ ...x }))
        })

        it('checkAgyStdinSupport: cwd、timeoutMs未給時不讀被污染之鍵; 交execCli之設定物件不讀被污染之cwd(X1)', async function() {
            let nope = path.join(HERE, 'no-such-dir-dai1158')
            let run = async (x) => {
                clearAgyStdinSupportCache()
                let r = await checkAgyStdinSupport(fakeVer.exe, x.cwd === undefined && x.timeoutMs === undefined ? undefined : { ...x })
                clearAgyStdinSupportCache()
                return r
            }
            let clean = await run({})
            assert.strict.equal(clean.supported, true)
            let own = await run({ cwd: nope })
            assert.strict.equal(own.supported, null, '前提: cwd為自有鍵(不存在之目錄)時探測失敗')
            let p1 = await withPolluted({ cwd: nope }, () => run({}))
            assert.strict.deepEqual(p1, clean, '污染之cwd被讀到(opt預設{}或交execCli之物件)')
            let p2 = await withPolluted({ timeoutMs: 1 }, () => run({}))
            assert.strict.deepEqual(p2, clean, '污染之timeoutMs被讀到')
            //交execCli之物件: 另一污染鍵(env、input、validate)
            let p3 = await withPolluted({ validate: () => false, input: 'POLLUTED' }, () => run({}))
            assert.strict.deepEqual(p3, clean, '污染之validate、input被wsemi execCli讀到')
        })

        it('getQuotaAntigravity: 版本檢查與/usage兩次execCli之設定物件不讀被污染之validate(X1)', async function() {
            let run = async () => {
                let r = await getQuotaAntigravity('', { exe: fakeAgy.exe, timeoutMs: 20000 })
                return { ok: r.ok, errorType: r.errorType, windows: r.windows.length }
            }
            let clean = await run()
            assert.strict.deepEqual(clean, { ok: true, errorType: '', windows: 1 })
            let polluted = await withPolluted({ validate: () => false }, run)
            assert.strict.deepEqual(polluted, clean, '污染之validate被wsemi execCli讀到')
        })

        it('getQuotaCodex: app-server之execCliJsonRpc設定物件不讀被污染之cwd(X1)', async function() {
            let nope = path.join(HERE, 'no-such-dir-dai1158')
            let run = async () => {
                let r = await getQuotaCodex('', { exe: fakeCodex.exe, env: {}, fallbackHttp: false, timeoutMs: 20000 })
                return { ok: r.ok, errorType: r.errorType, windows: Array.isArray(r.windows) ? r.windows.length : -1 }
            }
            let clean = await run()
            assert.strict.equal(clean.ok, true, `前提: 假codex查詢成功(${JSON.stringify(clean)})`)
            let polluted = await withPolluted({ cwd: nope }, run)
            assert.strict.deepEqual(polluted, clean, '污染之cwd被讀到')
        })
    })


    //---------- 安全opt與目錄 ----------
    describe('readSafeOpt、resolveCatalogue、resolveProviders之讀取站', function() {

        it('readEnvOpt、readExesOpt、readPatchOpt: 物化之副本為無原型之自有鍵快照(X1)', function() {
            let re = readEnvOpt(Object.create({ A: 'inherited' }, { B: { value: 'own', enumerable: true } }), 'env')
            assert.strict.equal(re.err, '')
            assert.strict.equal(Object.getPrototypeOf(re.env), null, 'env副本留有原型')
            assert.strict.deepEqual(Object.keys(re.env), ['B'])
            let rx = readExesOpt(Object.create({ claude: '/x/claude' }, { codex: { value: '/x/codex', enumerable: true } }), 'exes')
            assert.strict.equal(rx.err, '')
            assert.strict.equal(Object.getPrototypeOf(rx.exes), null, 'exes副本留有原型')
            assert.strict.deepEqual(Object.keys(rx.exes), ['codex'])
            let rp = readPatchOpt(Object.create({ 'a:b': { x: 1 } }, { 'c:d': { value: { y: 2 }, enumerable: true } }), 'patch')
            assert.strict.equal(rp.err, '')
            assert.strict.equal(Object.getPrototypeOf(rp.patch), null, 'patch副本留有原型')
            assert.strict.deepEqual(Object.keys(rp.patch), ['c:d'])
        })

        it('checkSafeOpts: ctx.keyed、opt之各鍵與opt.key只認自有鍵(X1)', async function() {
            //kind opencode: provider無效而無金鑰不拒絕(keyed才拒絕); 污染之keyed、key不得令其變成「有金鑰」
            await same('safe.keyed', { keyed: true }, (x) => checkSafeOpts('opencode', { provider: 123 }, { ...x }) !== '')
            await same('safe.key', { key: 'sk-test-abcdef-123456' }, (x) => checkSafeOpts('opencode', { provider: 123, ...x }) !== '')
            //opt之各鍵: 污染之exe(非字串)不得被當成條目給了之exe
            await same('safe.exe', { exe: 5 }, (x) => checkSafeOpts('claude', { ...x }) !== '')
        })

        it('mergeCatalogue與timeoutPatch: 條目之id、opt之pick、providerTimeouts、timeoutMs只認自有鍵(X1)', async function() {
            //額外條目: 自訂原型上之id與污染之id皆不算「含id之條目」
            assert.throws(() => mergeCatalogue([], [{}]), /須為含 id 之條目物件/)
            assert.throws(() => mergeCatalogue([], [Object.create({ id: 'zz' })]), /須為含 id 之條目物件/)
            await withPolluted({ id: 'zz' }, async () => {
                assert.throws(() => mergeCatalogue([], [{}]), /須為含 id 之條目物件/)
            })
            //同id判定: 目錄中缺id之條目不得因污染之id而被當成同id條目覆蓋
            let base = [{ model: 'x' }]
            let m0 = mergeCatalogue(base, [{ id: 'zz', model: 'y' }])
            let m1 = await withPolluted({ id: 'zz' }, () => mergeCatalogue(base, [{ id: 'zz', model: 'y' }]))
            assert.strict.equal(m0.length, 2)
            assert.strict.deepEqual(m1, m0, '污染之id被當成目錄條目之id')
            //timeoutPatch
            await same('patch.entryId', { id: 'x' }, (x) => timeoutPatch([{ timeoutMs: 5, ...x }]), { id: 'a' })
            await same('patch.pick', { pick: ['zz'] }, (x) => timeoutPatch([{ id: 'a', timeoutMs: 9 }], { ...x }), { pick: ['zz'] })
            await same('patch.providerTimeouts', { providerTimeouts: { a: 777 } }, (x) => timeoutPatch([{ id: 'a', timeoutMs: 9 }], { ...x }))
            await same('patch.timeoutMs', { timeoutMs: 123 }, (x) => timeoutPatch([{ id: 'a' }], { ...x }))
        })

        it('resolveCatalogue: 呼叫端patch之id對應之逾時三層結果只認自有鍵(X1)', async function() {
            let one = (x) => {
                let r = resolveCatalogue({ catalogue: [{ id: 'a:b', kind: 'claude', model: 'm' }], pick: ['a:b'], env: {}, patch: { 'a:b': { effort: 'high' } }, ...x })
                return r.resolved.table['a:b'].timeoutMs === undefined ? null : r.resolved.table['a:b'].timeoutMs
            }
            let clean = one({})
            assert.strict.equal(clean, null, '前提: 此目錄條目無逾時')
            let polluted = await withPolluted({ 'a:b': { timeoutMs: 999 } }, async () => one({}))
            assert.strict.equal(polluted, clean, '污染之同id鍵被當成逾時三層之結果')
        })

        it('resolveProviders: env之變數只認自有鍵(傳入env與預設process.env兩路; X1)', async function() {
            let defs = [{ id: 'a:b', kind: 'claude', envVar: 'DAI1158_SITE_TEST_KEYS' }]
            let count = (x) => resolveProviders(defs, x).providers.length
            assert.strict.equal(count({ env: { DAI1158_SITE_TEST_KEYS: 'sk-test-own-1' } }), 1, '前提: 變數為自有鍵時展開出金鑰')
            let saved = process.env.DAI1158_SITE_TEST_KEYS
            delete process.env.DAI1158_SITE_TEST_KEYS
            try {
                let a = await withPolluted({ DAI1158_SITE_TEST_KEYS: 'sk-test-polluted-1' }, async () => count({ env: {} }))
                let b = await withPolluted({ DAI1158_SITE_TEST_KEYS: 'sk-test-polluted-1' }, async () => count({}))
                assert.strict.equal(a, 0, '傳入之env讀到被污染之變數')
                assert.strict.equal(b, 0, '預設process.env讀到被污染之變數')
            }
            finally {
                if (saved !== undefined) {
                    process.env.DAI1158_SITE_TEST_KEYS = saved
                }
            }
        })
    })


    //---------- runExecCli: 內部交接物件 ----------
    describe('runExecCli: spawnGate、spawnGateHints、transientRetry之讀取站與暫時性重試之第二次呼叫', function() {

        let off = (extra = {}) => ({ maxCli: false, ramUsedMax: false, cpuMax: false, minGapMs: false, ticketDir: false, state: createGateState(), ...extra })
        let run = async (opt) => {
            let counter = path.join(fakeTrans.fd, `counter-sites-${++seqNo}.txt`)
            let r = await runExecCli(fakeTrans.exe, [`--counter=${counter}`], { spawnGateKind: 'opencode', input: 'abc', transientRetry: { delayMs: 1 }, timeoutMs: 20000, ...opt })
            return [r.ok, r.attempts]
        }

        it('spawnGate物件(呼叫端物件)之shouldStop、deadlineAt、minAttemptMs只認自有鍵: 暫時性重試不被繼承鍵中止(X1)', async function() {
            //期限取10分鐘: 遠大於預設minAttemptMs(20000)與本案各次執行之耗時(高負載亦不改變結果), 而小於繼承鍵之minAttemptMs
            let da = Date.now() + 600000
            let a = await run({ spawnGate: inh({ shouldStop: () => true }, off()) })
            let b = await run({ spawnGate: inh({ deadlineAt: Date.now() + 5 }, off()) })
            let c = await run({ spawnGate: inh({ minAttemptMs: 1200000 }, off({ deadlineAt: da })) })
            assert.strict.deepEqual([a, b, c], [[true, 2], [true, 2], [true, 2]], '繼承鍵被讀到(shouldStop、deadlineAt、minAttemptMs各一)')
            //前提(X2): 同鍵為自有鍵時不重試
            let a2 = await run({ spawnGate: off({ shouldStop: () => true }) })
            let b2 = await run({ spawnGate: off({ deadlineAt: Date.now() + 5 }) })
            let c2 = await run({ spawnGate: off({ deadlineAt: da, minAttemptMs: 1200000 }) })
            assert.strict.deepEqual([a2, b2, c2], [[false, 1], [false, 1], [false, 1]])
        })

        it('spawnGateHints(遞補層提示)之shouldStop、deadlineAt、minAttemptMs只認自有鍵: 暫時性重試不被繼承鍵中止(X1)', async function() {
            let da = Date.now() + 600000 //同上案: 期限與minAttemptMs皆取遠離執行耗時之值
            let a = await run({ spawnGate: off(), spawnGateHints: inh({ shouldStop: () => true }) })
            let b = await run({ spawnGate: off(), spawnGateHints: inh({ deadlineAt: Date.now() + 5 }) })
            let c = await run({ spawnGate: off(), spawnGateHints: inh({ minAttemptMs: 1200000 }, { deadlineAt: da }) })
            assert.strict.deepEqual([a, b, c], [[true, 2], [true, 2], [true, 2]], '繼承鍵被讀到(shouldStop、deadlineAt、minAttemptMs各一)')
            let a2 = await run({ spawnGate: off(), spawnGateHints: { shouldStop: () => true } })
            let b2 = await run({ spawnGate: off(), spawnGateHints: { deadlineAt: Date.now() + 5 } })
            let c2 = await run({ spawnGate: off(), spawnGateHints: { minAttemptMs: 1200000, deadlineAt: da } })
            assert.strict.deepEqual([a2, b2, c2], [[false, 1], [false, 1], [false, 1]])
        })

        it('transientRetry(測試用注入物件)之fastMs、delayMs只認自有鍵(X1)', async function() {
            //delayMs自有(1ms)、fastMs僅在自訂原型: 採預設fastMs(15000)而重試; 若讀到繼承之fastMs: 1則失敗不算「很快」而不重試
            let a = await run({ spawnGate: off(), transientRetry: inh({ fastMs: 1 }, { delayMs: 1 }) })
            assert.strict.deepEqual(a, [true, 2])
            let b = await run({ spawnGate: off(), transientRetry: { delayMs: 1, fastMs: 1 } })
            assert.strict.deepEqual(b, [false, 1], '前提: fastMs為自有鍵時不重試')
        })

        it('被擋之守門: spawnGateHints之shouldStop、deadlineAt、minAttemptMs只認自有鍵(交cliSpawnGate之字面值; X1)', async function() {
            let blocked = () => off({ maxCli: 1, countCli: async () => 5, pollMs: 40, gateWaitMaxMs: 400 })
            let go = async (hints) => {
                let r = await runExecCli(fake.exe, ['hello'], { spawnGateKind: 'claude', spawnGate: blocked(), spawnGateHints: hints, timeoutMs: 20000 })
                return { ok: r.ok, failOpen: r.gateFailOpen === true, waited: r.gateWaitedMs >= 300 }
            }
            let clean = await go({})
            assert.strict.deepEqual(clean, { ok: true, failOpen: true, waited: true }, '前提: 被擋至上限後fail-open放行')
            assert.strict.deepEqual(await go(inh({ shouldStop: () => true })), clean, 'shouldStop之繼承鍵被讀到')
            assert.strict.deepEqual(await go(inh({ deadlineAt: Date.now() + 80 })), clean, 'deadlineAt之繼承鍵被讀到')
            let own = await go({ shouldStop: () => true })
            assert.notDeepStrictEqual(own, clean, '前提: shouldStop為自有鍵時中止')

            //minAttemptMs: 守門等待不超過「deadlineAt − minAttemptMs」; 自有且遠大於剩餘預算時不等待, 僅在自訂原型時須採預設(20000)而照常等待至gateWaitMaxMs
            let DA = Date.now() + 60000
            let withDa = await go({ deadlineAt: DA })
            assert.strict.deepEqual(withDa, clean, '前提: 只給deadlineAt(預設minAttemptMs 20000)時照常等待')
            assert.strict.deepEqual(await go(inh({ minAttemptMs: 3600000 }, { deadlineAt: DA })), clean, 'minAttemptMs之繼承鍵被讀到')
            let ownMin = await go({ deadlineAt: DA, minAttemptMs: 3600000 })
            assert.notDeepStrictEqual(ownMin, clean, '前提: minAttemptMs為自有鍵時不等待')
        })

        it('暫時性重試之第二次execCli呼叫: 污染之env、cwd、input不被讀到(第二次呼叫之設定物件亦以mergeOwn組成, 無原型之自有鍵物件; da1221第1項)', async function() {
            let one = async (opt) => {
                let counter = path.join(fakeTrans.fd, `counter-sites-${++seqNo}.txt`)
                let r = await runExecCli(fakeTrans.exe, [`--counter=${counter}`], { spawnGateKind: 'opencode', spawnGate: false, transientRetry: { delayMs: 1 }, timeoutMs: 20000, ...opt })
                let j = null
                try {
                    j = JSON.parse(r.stdout)
                }
                catch {}
                return { ok: r.ok, attempts: r.attempts, echo: j }
            }
            let clean = await one({})
            assert.strict.equal(clean.ok, true)
            assert.strict.equal(clean.attempts, 2, '前提: 經過暫時性重試(第二次呼叫)')
            let own = await one({ cwd: HERE, env: { FAKE_ENV: 'OWN' }, input: 'OWN-STDIN' })
            assert.notDeepStrictEqual(own, clean, '前提: 同鍵為自有鍵時結果不同')
            let polluted = await withPolluted({ cwd: HERE, env: { FAKE_ENV: 'POLLUTED' }, input: 'POLLUTED-STDIN' }, () => one({}))
            assert.strict.deepEqual(polluted, clean, '第二次呼叫讀到被污染之cwd、env、input')
        })
    })
})


describe('逐站: 內部交接物件不可讀時之固定訊息(V20: 不回顯例外訊息; 原生mutcheck存活者之補案)', function() {
    cliGuard()

    this.timeout(60000)

    let FIXED = 'a property is unreadable'

    it('runExecCli直接呼叫: 自訂原型鏈上之getter拋錯→回params結果, 訊息為固定詞彙(不含例外文字), 不reject、不起子行程', async function() {
        let p = Object.create({
            get timeoutMs() {
                throw new Error('boom-sk-leak-123456')
            },
        })
        let r = await runExecCli('exe-never-started', ['x'], p)
        let rr = [r.ok, r.error, String(r.error).includes('boom') || String(r.stderr).includes('boom')]
        assert.strict.deepEqual(rr, [false, `opt is not readable: ${FIXED}`, false])
    })

    it('遞補鏈展開: 條目之getter拋錯→以固定詞彙回params, 不把空條目放進鏈(其後才以「unknown ai kind: null」誤報)', async function() {
        let entry = {
            get model() {
                throw new Error('boom-sk-leak-123456')
            },
        }
        let r = await callAiWithFallback('abc', { providers: { a: entry }, spec: { use: 'a' } })
        let rr = [r.ok, r.errorType, r.error, String(r.error).includes('boom')]
        assert.strict.deepEqual(rr, [false, 'params', `provider entry is not readable: ${FIXED}`, false])
    })
})
