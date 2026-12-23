import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { resolveSpawnGate } from '../src/cliSpawnGate.mjs'
import { resolveQuotaGate } from '../src/goQuotaGate.mjs'
import { resolveSubQuotaGate } from '../src/subQuotaGate.mjs'
import { readCallerObj } from '../src/callUserFn.mjs'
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
import { buildChain } from '../src/wkf/callAiWithFallback.mjs'
import resolveCatalogue, { mergeCatalogue } from '../src/resolveCatalogue.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'

netGuard()


// unit-ownOptNested.test.mjs — opt內巢狀物件(env、headers、body、spawnGate、quotaGate、defaults、callOpt、provider條目)之自有屬性讀取與合併語意(排程第1158項; 帳本R-OWNOPT-1之2026-12-14延伸[dai1158]; dspec〈輸入參數之檢測機制〉V4、V11、K3、K9、V20)
//
// 規格句(每案註解標明):
//   N1 巢狀物件之內部鍵只讀自有屬性(含帳號、金鑰、端點、權限、寫入目標、計費、網路類之安全鍵): 原型鏈上之鍵(Object.create({鍵})、類別之原型存取器與方法)不被讀到。
//   N2 每鍵只讀一次: getter型之自有鍵於一次呼叫內只被呼叫一次(快照)。
//   N3 類別實例(內部標籤'[object Object]')與Object.create之物件: 只取其自有可列舉字串鍵(同修前之展開, 本輪未新增拒絕; 決策見sgud);
//      原始值、陣列、函數: 依各鍵既有之處置(env與body給了而非物件即params拒絕; headers、defaults、callOpt、spawnGate、quotaGate視為未給)。
//   N4 合併語意(K3): 同一工廠內「值為undefined之鍵視為未給、不蓋掉前一層之預設」; 函數與其他值照常覆寫(並列斷言: undefined保留預設、函數覆寫之)。
//   N5 原型污染: 內部解析函數於未給之鍵不讀Object.prototype(usage、now、state、readers等函數鍵尤然: 污染即換掉用量讀者與時鐘)。
//
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔(PATH換為移除真CLI者), 全域fetch換為記錄替身, netGuard拒絕任何外連;
//   家目錄與帳號設定夾指向空之暫存夾; 可能攜帶金鑰之環境變數於測試期間清空。


let HERE = path.dirname(fileURLToPath(import.meta.url))
let ENV_KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENCODE_GO_KEYS', 'AGNES_KEYS', 'CLAUDE_CODE_OAUTH_TOKEN']
let ENV_HOME_KEYS = ['HOME', 'USERPROFILE', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']

//counted, 以own之各鍵建立getter型物件(每次讀取計次), 回傳{ o, n }
let counted = (own) => {
    let n = {}
    let o = {}
    for (let [k, v] of Object.entries(own)) {
        n[k] = 0
        Object.defineProperty(o, k, {
            get() {
                n[k]++
                return v
            },
            enumerable: true,
            configurable: true,
        })
    }
    return { o, n }
}

//類別實例(只有自有屬性; 另於類別之原型上放同名鍵以外之存取器protoOnly供斷言「原型存取器不取」)
class Holder {
    constructor(own) {
        for (let [k, v] of Object.entries(own)) {
            Object.defineProperty(this, k, { value: v, enumerable: true, writable: true, configurable: true })
        }
    }
}


describe('巢狀物件之自有屬性讀取與合併語意(排程第1158項; 帳本R-OWNOPT-1)', function() {

    let fake = null
    let savedPath = null
    let savedEnv = {}
    let realFetch = null
    let fcalls = []
    let HOME_FD = path.join(HERE, '_tmp', 'ownOptNested-home')

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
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
        fake = createFakeCli('fake-own-opt-nested')
        realFetch = globalThis.fetch
        globalThis.fetch = async (url, init) => {
            fcalls.push({ url: String(url), headers: init && init.headers ? init.headers : {}, body: init && init.body ? String(init.body) : '' })
            return new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }], status: 'completed', answers: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
    })

    after(function() {
        restorePolluted()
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
        fs.rmSync(HOME_FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(HOME_FD))
        }
        catch {}
    })

    afterEach(function() {
        restorePolluted()
    })

    let rmReport = () => {
        fs.rmSync(path.join(fake.fd, 'last-report.json'), { force: true })
    }

    //---------- readCallerObj(各巢狀物件共用之物化函數) ----------
    describe('readCallerObj: 呼叫端巢狀物件之物化(N1、N2、N3)', function() {

        it('一般物件: 無原型之快照, 值原樣; 原型鏈上之鍵不取(Object.create)', function() {
            let r = readCallerObj({ a: 1, b: undefined }, 'x')
            assert.strict.equal(r.ok, true)
            assert.strict.equal(Object.getPrototypeOf(r.value), null)
            assert.strict.deepEqual(Object.keys(r.value), ['a', 'b'])
            let p = readCallerObj(Object.create({ a: 1 }), 'x')
            assert.strict.deepEqual(Object.keys(p.value), [])
            assert.strict.equal(p.value.a, undefined)
        })

        it('類別實例: 只取自有可列舉鍵, 原型之存取器與方法不取', function() {
            class C {
                constructor() {
                    this.own = 1
                }

                get protoOnly() {
                    return 'P'
                }

                method() {
                    return 1
                }
            }
            let r = readCallerObj(new C(), 'x')
            assert.strict.deepEqual(Object.keys(r.value), ['own'])
            assert.strict.equal(r.value.protoOnly, undefined)
        })

        it('getter型: 每鍵只讀一次; 拋錯之getter回固定詞彙訊息(不轉述例外文字)', function() {
            let { o, n } = counted({ a: 1, b: 2 })
            let r = readCallerObj(o, 'x')
            assert.strict.equal(r.ok, true)
            assert.strict.deepEqual(n, { a: 1, b: 1 })
            assert.strict.deepEqual({ ...r.value }, { a: 1, b: 2 })
            let bad = {}
            Object.defineProperty(bad, 'k', {
                get() {
                    throw new Error('SECRET-IN-ERROR')
                },
                enumerable: true
            })
            let rb = readCallerObj(bad, 'x')
            assert.strict.equal(rb.ok, false)
            assert.strict.equal(rb.msg, 'x is not readable: a property is unreadable')
            assert.ok(!rb.msg.includes('SECRET'))
        })

        it('原始值、陣列、函數: 原樣交回(不物化)', function() {
            for (let v of ['s', 5, null, undefined, true]) {
                let r = readCallerObj(v, 'x')
                assert.strict.equal(r.ok, true)
                assert.strict.equal(r.value, v)
            }
            let arr = [1]
            assert.strict.equal(readCallerObj(arr, 'x').value, arr)
            let fn = () => 1
            assert.strict.equal(readCallerObj(fn, 'x').value, fn)
        })

    })

    //---------- spawnGate ----------
    describe('spawnGate(resolveSpawnGate): 原型鍵不讀、getter一次、類別實例、原始值(N1~N3、N5)', function() {

        let OWN = { pollMs: 1234, minGapMs: 4321, cpuMax: 0.123 }
        //kind取opencode: 其預設啟用限制(claude等預設不守門, 無限制項時回傳null), 未給與給了而非物件皆可得完整之設定物件
        let resolve = (sg) => resolveSpawnGate({ kind: 'opencode', exe: 'opencode', cores: 8, platform: 'linux', spawnGate: sg })
        let pick = (c) => ({ pollMs: c.pollMs, minGapMs: c.minGapMs, cpuMax: c.cpuMax })

        it('自有鍵採用(前提); Object.create之原型鍵不採用(取預設)', function() {
            let own = pick(resolve({ ...OWN }))
            assert.strict.deepEqual(own, OWN)
            let proto = pick(resolve(Object.create({ ...OWN })))
            assert.notDeepStrictEqual(proto, own)
            assert.ok(proto.pollMs !== 1234 && proto.minGapMs !== 4321 && proto.cpuMax !== 0.123)
        })

        it('getter型: 自有鍵採用且每鍵只讀一次', function() {
            let { o, n } = counted(OWN)
            assert.strict.deepEqual(pick(resolve(o)), OWN)
            assert.strict.deepEqual(n, { pollMs: 1, minGapMs: 1, cpuMax: 1 })
        })

        it('類別實例: 自有鍵採用; 原型存取器之同名鍵不採用', function() {
            assert.strict.deepEqual(pick(resolve(new Holder(OWN))), OWN)
            class G {
                get pollMs() {
                    return 1234
                }
            }
            assert.ok(resolve(new G()).pollMs !== 1234)
        })

        it('原始值、陣列、函數: 視為未給(與未給之結果相同)', function() {
            let none = resolve(undefined)
            assert.ok(none !== null, 'premise: kind=opencode時未給即守門')
            for (let v of ['x', 5, [1], () => 1]) {
                let c = resolve(v)
                assert.ok(c !== null, `spawnGate=${typeof v}`)
                assert.strict.deepEqual(pick(c), pick(none), `spawnGate=${typeof v}`)
            }
        })

        it('state(呼叫端自建之狀態物件): mutex、queue只認自有鍵——原型上之同名鍵不使空物件被當成狀態物件', async function() {
            let own = resolve({ state: { queue: [] } })
            assert.ok(own !== null && own.state !== null, 'premise: 自有queue之物件被採用')
            assert.strict.equal(resolve({ state: {} }).state, null)
            let polluted = await withPolluted({ queue: [], mutex: () => {} }, async () => resolve({ state: {} }))
            assert.strict.equal(polluted.state, null, '被污染之Object.prototype.queue／mutex使空物件被當成狀態物件')
            let proto = resolve({ state: Object.create({ queue: [] }) })
            assert.strict.equal(proto.state, null, 'Object.create之原型鍵queue被讀到')
        })

        it('原型污染: 未給spawnGate時Object.prototype之maxCli、pollMs、ticketDir、pid、sampleCpu、sleep、now、onTrace、state、log不採用', async function() {
            let clean = resolve(undefined)
            let pol = { maxCli: 99, pollMs: 7, ticketDir: 'POLLUTED-DIR', pid: 4242, sampleCpu: () => 1, sampleRam: () => 1, countCli: () => 99, sleep: () => {}, now: () => 1, onTrace: () => {}, state: { queue: [] }, log: () => {}, images: ['x'], platform: 'darwin', cores: 99, minAttemptMs: 99999, deadlineAt: 1, shouldStop: () => true }
            let polluted = await withPolluted(pol, async () => resolve(undefined))
            assert.strict.equal(JSON.stringify(polluted), JSON.stringify(clean))
            for (let k of ['countCli', 'sampleCpu', 'sampleRam', 'sleep', 'now', 'onTrace', 'log', 'shouldStop']) {
                assert.strict.equal(polluted[k], clean[k], `${k}`)
            }
            assert.strict.equal(polluted.state, clean.state)
            //前提: 自有時採用
            let ownCfg = resolve({ maxCli: 99, pollMs: 7 })
            assert.strict.equal(ownCfg.pollMs, 7)
        })

    })

    //---------- quotaGate ----------
    describe('quotaGate(resolveQuotaGate、resolveSubQuotaGate): 原型鍵不讀、getter一次、類別實例、原始值、原型污染(N1~N3、N5)', function() {

        let pickG = (c) => ({ rolling: c.max.rolling, cacheMs: c.cacheMs, timeoutMs: c.timeoutMs })
        let OWN_G = { rollingMax: 12.5, cacheMs: 12345, timeoutMs: 4321 }
        let EXP_G = { rolling: 12.5, cacheMs: 12345, timeoutMs: 4321 }

        it('Go: 自有鍵採用(前提)、Object.create之原型鍵不採用、getter每鍵一次、類別實例自有鍵採用', function() {
            assert.strict.deepEqual(pickG(resolveQuotaGate({ ...OWN_G })), EXP_G)
            let proto = pickG(resolveQuotaGate(Object.create({ ...OWN_G })))
            assert.ok(proto.rolling !== 12.5 && proto.cacheMs !== 12345 && proto.timeoutMs !== 4321)
            let { o, n } = counted(OWN_G)
            assert.strict.deepEqual(pickG(resolveQuotaGate(o)), EXP_G)
            assert.strict.deepEqual(n, { rollingMax: 1, cacheMs: 1, timeoutMs: 1 })
            assert.strict.deepEqual(pickG(resolveQuotaGate(new Holder(OWN_G))), EXP_G)
        })

        it('Go: 原始值、陣列、函數視為未給(取預設)', function() {
            let none = pickG(resolveQuotaGate(undefined))
            for (let v of ['x', 5, [1], () => 1]) {
                assert.strict.deepEqual(pickG(resolveQuotaGate(v)), none, `quotaGate=${typeof v}`)
            }
        })

        it('Go: 原型污染——未給quotaGate時Object.prototype之usage、now、state、rollingMax、cacheMs、timeoutMs不採用(污染usage即換掉用量讀者、now即換掉時鐘)', async function() {
            let clean = resolveQuotaGate(undefined)
            let pol = { usage: () => ({ ok: true }), now: () => 1, state: { cache: new Map() }, rollingMax: 1, weeklyMax: 1, monthlyMax: 1, cacheMs: 1, timeoutMs: 1 }
            let polluted = await withPolluted(pol, async () => resolveQuotaGate(undefined))
            assert.strict.equal(polluted.usage, null)
            assert.strict.equal(polluted.now, Date.now)
            assert.strict.equal(polluted.state, null)
            assert.strict.deepEqual(polluted.max, clean.max)
            assert.strict.equal(polluted.cacheMs, clean.cacheMs)
            assert.strict.equal(polluted.timeoutMs, clean.timeoutMs)
            //前提: 自有時採用
            let ownCfg = resolveQuotaGate({ usage: pol.usage, now: pol.now, cacheMs: 1 })
            assert.strict.equal(ownCfg.usage, pol.usage)
            assert.strict.equal(ownCfg.now, pol.now)
        })

        //訂閱類(claude): attemptOpt為條目與共用設定合併後之物件(自有鍵kind、exe)
        let resolveSub = (raw, attempt = { kind: 'codex', exe: 'codex' }) => resolveSubQuotaGate(raw, attempt, 0, 'p:x', true)
        let pickS = (c) => ({ max: c.max, cacheMs: c.cacheMs, timeoutMs: c.timeoutMs })

        it('訂閱類: 自有鍵(codexMax、cacheMs、timeoutMs)採用(前提)、Object.create之原型鍵不採用、getter每鍵一次', function() {
            let own = { codexMax: 33, cacheMs: 23456, timeoutMs: 6543 }
            assert.strict.deepEqual(pickS(resolveSub({ ...own })), { max: 33, cacheMs: 23456, timeoutMs: 6543 })
            let proto = pickS(resolveSub(Object.create({ ...own })))
            assert.ok(proto.max !== 33 && proto.cacheMs !== 23456 && proto.timeoutMs !== 6543)
            let { o, n } = counted(own)
            assert.strict.deepEqual(pickS(resolveSub(o)), { max: 33, cacheMs: 23456, timeoutMs: 6543 })
            assert.strict.deepEqual(n, { codexMax: 1, cacheMs: 1, timeoutMs: 1 })
        })

        it('訂閱類: 原型污染——Object.prototype之readers、windowMax、now、codexMax不採用; attemptOpt未給之key不令claude門檻關閉', async function() {
            let clean = resolveSub(true)
            let SENT = () => ({ ok: true })
            let pol = { readers: { codex: SENT }, windowMax: { x: 1 }, now: () => 1, state: { cache: new Map() }, codexMax: 1, cacheMs: 1, accountCheckMs: 1, timeoutMs: 1 }
            let polluted = await withPolluted(pol, async () => resolveSub(true))
            //前提: 自有readers.codex時採用該哨兵(證明污染版與自有版可區分)
            assert.strict.equal(resolveSub({ readers: { codex: SENT } }).reader, SENT, 'premise')
            assert.ok(polluted.reader !== SENT, '被污染之Object.prototype.readers換掉了用量讀者')
            assert.strict.equal(typeof polluted.reader, typeof clean.reader)
            assert.strict.deepEqual(Object.keys(polluted.windowMax), [])
            assert.strict.equal(polluted.now, Date.now)
            assert.strict.equal(polluted.state, null)
            assert.strict.equal(polluted.max, clean.max)
            assert.strict.equal(polluted.cacheMs, clean.cacheMs)
            assert.strict.equal(polluted.timeoutMs, clean.timeoutMs)
            //attemptOpt: 未給key時污染之key不使claude之門檻被關閉(key在場代表API計費, 該門檻不適用)
            let claudeClean = resolveSubQuotaGate(true, { kind: 'claude' }, 0, 'p:x', true)
            assert.ok(claudeClean !== null)
            let claudePol = await withPolluted({ key: 'sk-polluted' }, async () => resolveSubQuotaGate(true, { kind: 'claude' }, 0, 'p:x', true))
            assert.ok(claudePol !== null, '污染之key被讀到(claude之門檻被關閉)')
            //前提: 自有key則不適用(null)
            assert.strict.equal(resolveSubQuotaGate(true, { kind: 'claude', key: 'sk-own' }, 0, 'p:x', true), null)
        })

    })

    //---------- env(四家CLI轉接器) ----------
    describe('env(dispatchClaude、Codex、Opencode、Antigravity): 子行程環境變數物件(N1~N3)', function() {

        let adapters = [
            ['dispatchClaude', (o) => dispatchClaude('abc', { exe: fake.exe, timeoutMs: 20000, ...o })],
            ['dispatchCodex', (o) => dispatchCodex('abc', { exe: fake.exe, timeoutMs: 20000, ...o })],
            ['dispatchOpencode', (o) => dispatchOpencode('abc', { exe: fake.exe, timeoutMs: 20000, ...o })],
            ['dispatchAntigravity', (o) => dispatchAntigravity('abc', { exe: fake.exe, timeoutMs: 20000, ...o })],
        ]

        //echoOf, 呼叫並取假CLI回聲之FAKE_ENV(未起子行程者為null); 同時回傳結果
        let echoOf = async (call, env) => {
            rmReport()
            let r = await call({ env })
            let rep = fake.lastReport()
            return { r, fakeEnv: rep ? rep.env.FAKE_ENV : null }
        }

        for (let [name, call] of adapters) {
            it(`${name}: 自有FAKE_ENV送達(前提); Object.create之原型鍵與類別原型存取器不送達; getter每鍵一次; 類別實例自有鍵送達`, async function() {
                let own = await echoOf(call, { FAKE_ENV: 'OWN' })
                assert.strict.equal(own.fakeEnv, 'OWN', 'premise')
                let proto = await echoOf(call, Object.create({ FAKE_ENV: 'PROTO' }))
                assert.strict.equal(proto.fakeEnv, '', 'Object.create之原型鍵被送進子行程')
                class G {
                    get FAKE_ENV() {
                        return 'CLASS-GETTER'
                    }
                }
                let cg = await echoOf(call, new G())
                assert.strict.equal(cg.fakeEnv, '', '類別原型存取器被送進子行程')
                let { o, n } = counted({ FAKE_ENV: 'GETTER' })
                let g = await echoOf(call, o)
                assert.strict.equal(g.fakeEnv, 'GETTER')
                assert.strict.equal(n.FAKE_ENV, 1, `getter被讀${n.FAKE_ENV}次`)
                let ci = await echoOf(call, new Holder({ FAKE_ENV: 'INSTANCE' }))
                assert.strict.equal(ci.fakeEnv, 'INSTANCE')
            })

            it(`${name}: env給了而非物件(字串、數字、陣列、函數)以params拒絕且不起子行程; null視為未給`, async function() {
                for (let v of ['FAKE_ENV=1', 5, ['a'], () => 1]) {
                    let x = await echoOf(call, v)
                    assert.strict.equal(x.r.ok, false, `env=${typeof v}`)
                    assert.strict.equal(x.r.errorType, 'params', `env=${typeof v}`)
                    assert.strict.equal(x.fakeEnv, null, `env=${typeof v}: 不應起子行程`)
                }
                let nul = await echoOf(call, null)
                assert.strict.equal(nul.fakeEnv, '')
            })
        }

        it('原型污染: 未給env時Object.prototype之env不送進子行程(四家)', async function() {
            for (let [name, call] of adapters) {
                let polluted = await withPolluted({ env: { FAKE_ENV: 'POLLUTED' } }, () => echoOf(call, undefined))
                assert.strict.equal(polluted.fakeEnv, '', `${name}: 污染之env被送進子行程`)
            }
        })

    })

    //---------- headers、body(REST四家) ----------
    describe('headers、body(REST四家轉接器): 送出之請求(N1~N3)', function() {

        let base = () => ({ key: 'sk-test-0001', model: 'm', baseURL: 'http://127.0.0.1:9/v1', timeoutMs: 20000, questions: { category: { type: 'choice', instructions: '哪一類?', criteria: { '報修': '設備故障', '其他': null } } } })
        let adapters = [
            ['dispatchApiAnthropic', (o) => dispatchApiAnthropic('abc', { ...base(), ...o })],
            ['dispatchApiOpenaiCompat', (o) => dispatchApiOpenaiCompat('abc', { ...base(), ...o })],
            ['dispatchApiOpenaiResponses', (o) => dispatchApiOpenaiResponses('abc', { ...base(), ...o })],
            ['dispatchApiTypesafeSystemone', (o) => dispatchApiTypesafeSystemone('abc', { ...base(), ...o })],
        ]
        let hdrOf = (c) => {
            let h = c.headers
            if (h === null || typeof h !== 'object') {
                return ''
            }
            return Object.entries(h).filter(([k]) => k.toLowerCase() === 'x-own').map(([, v]) => v).join(',')
        }
        let reqOf = async (call, o) => {
            fcalls.length = 0
            let r = await call(o)
            return { r, sent: fcalls.length, x: fcalls.length > 0 ? hdrOf(fcalls[0]) : null, body: fcalls.length > 0 ? fcalls[0].body : null }
        }

        for (let [name, call] of adapters) {
            it(`${name}: headers——自有鍵送出(前提)、原型鍵與類別原型存取器不送出、getter每鍵一次、類別實例自有鍵送出、原始值視為未給`, async function() {
                let own = await reqOf(call, { headers: { 'X-Own': '1' } })
                assert.ok(own.sent >= 1 && own.x === '1', `premise: ${own.sent}/${own.x}`)
                let proto = await reqOf(call, { headers: Object.create({ 'X-Own': 'PROTO' }) })
                assert.ok(proto.sent >= 1 && proto.x === '', 'Object.create之原型鍵被送出')
                class G {
                    get 'X-Own'() {
                        return 'CLASS-GETTER'
                    }
                }
                let cg = await reqOf(call, { headers: new G() })
                assert.ok(cg.sent >= 1 && cg.x === '', '類別原型存取器被送出')
                let { o, n } = counted({ 'X-Own': 'G' })
                let g = await reqOf(call, { headers: o })
                assert.ok(g.sent >= 1 && g.x === 'G')
                assert.strict.equal(n['X-Own'], 1, `getter被讀${n['X-Own']}次`)
                let ci = await reqOf(call, { headers: new Holder({ 'X-Own': 'INSTANCE' }) })
                assert.ok(ci.sent >= 1 && ci.x === 'INSTANCE')
                for (let v of ['X-Own: 1', 5, ['a'], () => 1]) {
                    let x = await reqOf(call, { headers: v })
                    assert.ok(x.sent >= 1 && x.x === '', `headers=${typeof v}: 視為未給(照常送出、不帶自訂標頭)`)
                }
            })
        }

        //body: Anthropic、OpenaiCompat、OpenaiResponses之body可擴充請求本文; 系統一(Typesafe)之body同(依各轉接器之既有契約)
        for (let [name, call] of adapters) {
            it(`${name}: body——自有鍵併入請求本文(前提)、原型鍵不併入、getter每鍵一次、類別實例自有鍵併入、給了而非物件以params拒絕且不送請求`, async function() {
                let own = await reqOf(call, { body: { temperature: 7 } })
                assert.ok(own.sent >= 1 && JSON.parse(own.body).temperature === 7, 'premise')
                let proto = await reqOf(call, { body: Object.create({ temperature: 7 }) })
                assert.ok(proto.sent >= 1 && JSON.parse(proto.body).temperature === undefined, 'Object.create之原型鍵被併入請求本文')
                let { o, n } = counted({ temperature: 7 })
                let g = await reqOf(call, { body: o })
                assert.ok(g.sent >= 1 && JSON.parse(g.body).temperature === 7)
                assert.strict.equal(n.temperature, 1, `getter被讀${n.temperature}次`)
                let ci = await reqOf(call, { body: new Holder({ temperature: 7 }) })
                assert.ok(ci.sent >= 1 && JSON.parse(ci.body).temperature === 7)
                for (let v of ['t=7', 5, ['a'], () => 1]) {
                    let x = await reqOf(call, { body: v })
                    assert.strict.equal(x.r.ok, false, `body=${typeof v}`)
                    assert.strict.equal(x.r.errorType, 'params', `body=${typeof v}`)
                    assert.strict.equal(x.sent, 0, `body=${typeof v}: 不應送請求`)
                }
            })
        }

    })

    //---------- provider條目、defaults、callOpt ----------
    describe('provider條目(dispatchAiFallback)、defaults與callOpt(dispatchAiWkf): 自有屬性與合併(N1~N4)', function() {

        let ENTRY = () => ({ id: 'a:b', kind: 'claude', exe: fake.exe })
        let runEntry = async (entry, shared = {}) => {
            rmReport()
            let r = await dispatchAiFallback('abc', { providers: [entry], timeoutMs: 20000, spawnGate: false, ...shared })
            return { r, spawned: fake.lastReport() !== null }
        }

        it('條目: 自有鍵採用(前提)、Object.create之條目(原型鍵)以params拒絕且不起子行程、getter每鍵一次、類別實例採用', async function() {
            let own = await runEntry(ENTRY())
            assert.strict.equal(own.r.ok, true)
            assert.strict.equal(own.spawned, true)
            let proto = await runEntry(Object.create(ENTRY()))
            assert.strict.equal(proto.r.ok, false)
            assert.strict.equal(proto.r.errorType, 'params')
            assert.strict.equal(proto.spawned, false, '原型鏈上之kind、exe被讀到而起了子行程')
            let { o, n } = counted(ENTRY())
            let g = await runEntry(o)
            assert.strict.equal(g.r.ok, true)
            assert.strict.deepEqual(n, { id: 1, kind: 1, exe: 1 })
            let ci = await runEntry(new Holder(ENTRY()))
            assert.strict.equal(ci.r.ok, true)
        })

        it('條目: 原型污染——條目未給之env、validate、timeoutMs、quotaGate、key、keys、model、exe不採用(遞補層與轉接器之交接)', async function() {
            let clean = await runEntry(ENTRY())
            let pol = { env: { FAKE_ENV: 'POLLUTED' }, validate: () => false, timeoutMs: 1, quotaGate: false, key: 'sk-polluted', keys: ['sk-polluted'], model: 'polluted-model', cwd: HERE, input: 'POLLUTED-STDIN' }
            let polluted = await withPolluted(pol, () => runEntry(ENTRY()))
            assert.strict.equal(polluted.r.ok, clean.r.ok)
            assert.strict.equal(polluted.r.errorType || '', clean.r.errorType || '')
            let rep = fake.lastReport()
            assert.strict.equal(rep.env.FAKE_ENV, '')
            assert.strict.equal(rep.stdin, 'abc')
        })

        //defaults: dispatchAiWkf工廠之共用設定
        let mkWkf = (defaults) => dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults })
        let callWith = async (defaults, o = {}) => {
            rmReport()
            let r = await mkWkf(defaults).callAi('abc', { spec: { use: 'p:one' }, ...o })
            return { r, rep: fake.lastReport() }
        }

        it('defaults: 自有validate採用(前提)、原型鍵不採用、getter每鍵一次、類別實例採用、原始值視為未給', async function() {
            let REJ = () => false
            assert.strict.equal((await callWith({ validate: REJ })).r.ok, false, 'premise')
            assert.strict.equal((await callWith(Object.create({ validate: REJ }))).r.ok, true, 'Object.create之原型鍵被採用')
            let { o, n } = counted({ validate: REJ, promptPrefix: 'DP:' })
            let g = await callWith(o)
            assert.strict.equal(g.r.ok, false)
            assert.strict.equal(n.validate, 1, `getter被讀${n.validate}次`)
            assert.strict.equal(n.promptPrefix, 1, `getter被讀${n.promptPrefix}次`)
            assert.strict.equal((await callWith(new Holder({ validate: REJ }))).r.ok, false)
            for (let v of ['x', 5, [1], () => 1, true]) {
                assert.strict.equal((await callWith(v)).r.ok, true, `defaults=${typeof v}: 視為未給`)
            }
        })

        it('callOpt(runFanout): 自有validate採用(前提)、原型鍵不採用、getter每鍵一次、類別實例採用、原始值視為未給', async function() {
            let REJ = () => false
            let fan = async (callOpt) => mkWkf({ timeoutMs: 20000 }).runFanout({ task: 'abc', agents: [{ use: 'p:one' }], callOpt })
            assert.strict.equal((await fan({ validate: REJ })).ok, false, 'premise')
            assert.strict.equal((await fan(Object.create({ validate: REJ }))).ok, true, 'Object.create之原型鍵被採用')
            let { o, n } = counted({ validate: REJ })
            assert.strict.equal((await fan(o)).ok, false)
            assert.strict.equal(n.validate, 1, `getter被讀${n.validate}次`)
            assert.strict.equal((await fan(new Holder({ validate: REJ }))).ok, false)
            for (let v of ['x', 5, [1], () => 1]) {
                assert.strict.equal((await fan(v)).ok, true, `callOpt=${typeof v}: 視為未給`)
            }
        })

    })

    //---------- 合併語意: undefined視為未給(1158②) ----------
    describe('合併語意(N4): 值為undefined之鍵視為未給、不蓋掉前一層之預設; 函數與其他值照常覆寫', function() {

        let REJ = () => false
        let ACC = () => true
        let mkWkf = (defaults) => dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults: { timeoutMs: 20000, ...defaults } })
        let stdinOf = () => {
            let rep = fake.lastReport()
            return rep ? rep.stdin : null
        }
        let run = async (fn) => {
            rmReport()
            let r = await fn()
            return { r, stdin: stdinOf() }
        }

        //callAi: defaults ← 逐次設定
        it('dispatchAiWkf之callAi: 逐次設定之validate為undefined保留defaults之validate(失敗); 函數覆寫之(成功)並列', async function() {
            let w = mkWkf({ validate: REJ, promptPrefix: 'DEF:' })
            let kept = await run(() => w.callAi('abc', { spec: { use: 'p:one' }, validate: undefined, promptPrefix: undefined }))
            assert.strict.equal(kept.r.ok, false, 'validate被undefined蓋掉')
            assert.strict.equal(kept.stdin, 'DEF:abc', 'promptPrefix被undefined蓋掉')
            let over = await run(() => w.callAi('abc', { spec: { use: 'p:one' }, validate: ACC, promptPrefix: 'OVR:' }))
            assert.strict.equal(over.r.ok, true)
            assert.strict.equal(over.stdin, 'OVR:abc')
        })

        //runFanout: defaults ← callOpt ← 名額規格(agents[i]); 整合規格(integrate)
        it('runFanout: callOpt之undefined保留defaults; 名額規格之undefined保留callOpt與defaults; 函數覆寫並列', async function() {
            let w = mkWkf({ validate: REJ })
            let a = await run(() => w.runFanout({ task: 'abc', agents: [{ use: 'p:one' }], callOpt: { validate: undefined } }))
            assert.strict.equal(a.r.ok, false, 'callOpt.validate之undefined蓋掉defaults')
            let b = await run(() => w.runFanout({ task: 'abc', agents: [{ use: 'p:one', validate: undefined }], callOpt: { validate: REJ } }))
            assert.strict.equal(b.r.ok, false, '名額規格之undefined蓋掉callOpt')
            let c = await run(() => w.runFanout({ task: 'abc', agents: [{ use: 'p:one' }], callOpt: { validate: ACC } }))
            assert.strict.equal(c.r.ok, true, 'callOpt之函數覆寫defaults')
            let d = await run(() => w.runFanout({ task: 'abc', agents: [{ use: 'p:one', validate: ACC }], callOpt: { validate: REJ } }))
            assert.strict.equal(d.r.ok, true, '名額規格之函數覆寫callOpt')
        })

        it('runFanout之整合規格(integrate): undefined保留callOpt; 函數覆寫', async function() {
            let w = mkWkf({})
            //候選階段(名額規格)自帶validate: ACC而通過; 整合階段之validate由callOpt(REJ)或整合規格(ACC)決定, 故整體結果取決於整合規格之合併語意
            let callOpt = { validate: REJ }
            let fan = (integrate) => w.runFanout({ task: 'abc', agents: [{ use: 'p:one', validate: ACC }, { use: 'p:one', validate: ACC }], callOpt, integrate })
            let kept = await run(() => fan({ use: 'p:one', validate: undefined, prompt: () => 'CAND integrate' }))
            let over = await run(() => fan({ use: 'p:one', validate: ACC, prompt: () => 'CAND integrate' }))
            assert.strict.equal(kept.r.ok, false, '整合規格之undefined蓋掉callOpt.validate')
            assert.strict.equal(over.r.ok, true, '整合規格之函數覆寫callOpt.validate')
        })

        //runRolePipeline: defaults ← callOpt ← 階段規格
        it('runRolePipeline: callOpt之undefined保留defaults; 階段規格之undefined保留callOpt; 函數覆寫並列', async function() {
            let w = mkWkf({ validate: REJ })
            let st = (extra) => [{ id: 's1', use: 'p:one', prompt: () => 'abc', ...extra }]
            let a = await run(() => w.runRolePipeline({ input: 'abc', stages: st({}), callOpt: { validate: undefined } }))
            assert.strict.equal(a.r.ok, false, 'callOpt.validate之undefined蓋掉defaults')
            let b = await run(() => w.runRolePipeline({ input: 'abc', stages: st({ validate: undefined }), callOpt: { validate: REJ } }))
            assert.strict.equal(b.r.ok, false, '階段規格之undefined蓋掉callOpt')
            let c = await run(() => w.runRolePipeline({ input: 'abc', stages: st({ validate: ACC }), callOpt: { validate: REJ } }))
            assert.strict.equal(c.r.ok, true, '階段規格之函數覆寫callOpt')
        })

        //runFanoutPipeline: 兩段共用callOpt
        it('runFanoutPipeline: callOpt之undefined保留defaults; 函數覆寫並列', async function() {
            let w = mkWkf({ validate: REJ })
            let st = [{ id: 's1', use: 'p:one', prompt: () => 'abc' }]
            let a = await run(() => w.runFanoutPipeline({ task: 'abc', agents: [{ use: 'p:one' }], stages: st, callOpt: { validate: undefined } }))
            assert.strict.equal(a.r.ok, false, 'callOpt.validate之undefined蓋掉defaults')
            let c = await run(() => w.runFanoutPipeline({ task: 'abc', agents: [{ use: 'p:one' }], stages: st, callOpt: { validate: ACC } }))
            assert.strict.equal(c.r.ok, true, 'callOpt之函數覆寫defaults')
        })

        //目錄類: mergeCatalogue(同id逐欄覆蓋)、resolveCatalogue(逾時三層 ← 呼叫端patch)、resolveProviders(條目 ← patch)
        it('mergeCatalogue: 同id之額外條目其undefined欄不蓋掉目錄原值; 值照常覆寫並列', function() {
            let base = [{ id: 'a', kind: 'claude', model: 'sonnet' }]
            let kept = mergeCatalogue(base, [{ id: 'a', model: undefined, effort: 'high' }])
            assert.strict.equal(kept[0].model, 'sonnet', 'model被undefined蓋掉')
            assert.strict.equal(kept[0].effort, 'high')
            let over = mergeCatalogue(base, [{ id: 'a', model: 'opus' }])
            assert.strict.equal(over[0].model, 'opus')
            assert.strict.equal(base[0].model, 'sonnet', '輸入不被改動')
            assert.strict.equal(Object.getPrototypeOf(kept[0]), Object.prototype, '輸出為一般物件')
        })

        it('resolveCatalogue: 呼叫端patch之undefined不蓋掉逾時三層之結果; 值照常覆寫並列', function() {
            let tbl = (patch) => resolveCatalogue({ pick: ['claude:sonnet'], timeoutMs: 300000, patch }).resolved.table['claude:sonnet']
            assert.strict.equal(tbl({ 'claude:sonnet': { timeoutMs: undefined, effort: 'high' } }).timeoutMs, 300000, 'timeoutMs被undefined蓋掉')
            assert.strict.equal(tbl({ 'claude:sonnet': { timeoutMs: undefined, effort: 'high' } }).effort, 'high')
            assert.strict.equal(tbl({ 'claude:sonnet': { timeoutMs: 111 } }).timeoutMs, 111)
        })

        it('resolveProviders: patch之undefined不蓋掉條目原值; 值照常覆寫並列', function() {
            let defs = [{ id: 'a:m', kind: 'claude', model: 'm', timeoutMs: 77 }]
            let one = (patch) => resolveProviders(defs, { env: {}, patch }).table['a:m']
            assert.strict.equal(one({ 'a:m': { timeoutMs: undefined, effort: 'high' } }).timeoutMs, 77, 'timeoutMs被undefined蓋掉')
            assert.strict.equal(one({ 'a:m': { timeoutMs: undefined, effort: 'high' } }).effort, 'high')
            assert.strict.equal(one({ 'a:m': { timeoutMs: 99 } }).timeoutMs, 99)
        })

        //dispatchAiFallback: 共用設定 ← 條目
        it('dispatchAiFallback: 條目之undefined保留共用設定(validate、env); 條目之函數覆寫共用設定', async function() {
            let sh = { timeoutMs: 20000, spawnGate: false, validate: REJ }
            let ent = (extra) => ({ id: 'a:b', kind: 'claude', exe: fake.exe, ...extra })
            let a = await run(() => dispatchAiFallback('abc', { providers: [ent({ validate: undefined })], ...sh }))
            assert.strict.equal(a.r.ok, false, '條目validate之undefined蓋掉共用設定')
            let c = await run(() => dispatchAiFallback('abc', { providers: [ent({ validate: ACC })], ...sh }))
            assert.strict.equal(c.r.ok, true, '條目之函數覆寫共用設定')
            //env: 共用env給FAKE_ENV, 條目env為undefined保留
            let e = await run(() => dispatchAiFallback('abc', { providers: [ent({ env: undefined })], timeoutMs: 20000, spawnGate: false, env: { FAKE_ENV: 'SHARED' } }))
            assert.strict.equal(fake.lastReport().env.FAKE_ENV, 'SHARED', '條目env之undefined蓋掉共用env')
            assert.ok(e.r.ok === true)
            let f = await run(() => dispatchAiFallback('abc', { providers: [ent({ env: { FAKE_ENV: 'ENTRY' } })], timeoutMs: 20000, spawnGate: false, env: { FAKE_ENV: 'SHARED' } }))
            assert.strict.equal(fake.lastReport().env.FAKE_ENV, 'ENTRY', '條目env之物件覆寫共用env')
            assert.ok(f.r.ok === true)
        })

        it('dispatchAiFallback: 共用env無效而條目env為undefined時, 條目仍以params失敗(不發try事件、不起子行程; 條目之undefined不蓋掉共用之無效env)', async function() {
            let evs = []
            rmReport()
            let r = await dispatchAiFallback('abc', { providers: [{ id: 'a:b', kind: 'claude', exe: fake.exe, env: undefined }], timeoutMs: 20000, spawnGate: false, env: 'bad-env', onEvent: (e) => evs.push(e.type) })
            assert.strict.equal(r.ok, false)
            assert.strict.equal(evs.includes('try'), false, '條目之undefined蓋掉了共用之無效env, 照常起了嘗試')
            assert.ok(!fake.lastReport(), '起了子行程')
        })

        it('callAiWithFallback之buildChain: provider條目之id為undefined時仍以名稱為id(undefined視為未給, 不蓋掉名稱)', function() {
            let idOf = (entry) => buildChain({ 'p:one': entry }, { use: 'p:one' }).chain[0].id
            assert.strict.equal(idOf({ kind: 'claude', id: undefined }), 'p:one', 'id被undefined蓋掉')
            assert.strict.equal(idOf({ kind: 'claude' }), 'p:one')
        })

    })

})
