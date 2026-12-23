import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import readOwnOpt from '../src/readOwnOpt.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import callAiWithFallback from '../src/wkf/callAiWithFallback.mjs'
import runFanout from '../src/wkf/runFanout.mjs'
import runRolePipeline from '../src/wkf/runRolePipeline.mjs'
import runFanoutPipeline from '../src/wkf/runFanoutPipeline.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import opencodeGoUsage from '../src/opencodeGoUsage.mjs'
import makeArrayCoverageValidator from '../src/wkf/makeArrayCoverageValidator.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-ownOptShapes.test.mjs — unit-ownOptEntrances 之補強(排程第911項mutcheck存活者之補案; 帳本R-OWNOPT-1)
//
// 規格句:
//   S1 readOwnOpt自身之契約(options.all與options.lenient之回傳形狀、非一般物件之拒絕與opt之列舉拋錯皆為固定訊息、全部自有鍵模式每鍵只讀一次)——
//      入口之測試(unit-ownOptEntrances)只經各入口觀察, 各入口皆含嚴格鍵, 看不到「keys為空或全為一般鍵時非一般物件仍須拒絕」。
//   S2 工作流函數(callAiWithFallback、runFanout、runRolePipeline、runFanoutPipeline)對給了而非一般物件之opt, 失敗結果之全部欄位(不只ok、errorType、error)為既定形狀。
//   S3 opencodeGoUsage之params失敗: code為null、durationMs為有限之非負數。
//   S4 dispatchAiWkf綁定之三個工作流函數: defaults併入callOpt, 呼叫端逐次給之callOpt逐項覆寫defaults。
//   S5 equivalence證據: readOwnOpt之tag參數僅為wsemi警告之前綴, 本函數之讀取(rd.strict、rd.read、rd.opt)於opt.debug為true時亦不輸出任何警告; general省略與給[]相同。
//   S6 makeArrayCoverageValidator之一般鍵onReject: 其getter拋錯視為未給(驗證器照常建成、其getter只被讀一次、不回報、不拋), 其餘(嚴格)鍵之getter拋錯則throw固定訊息。

let MSG = 'invalid opt: must be a readable object'
class Holder {}


describe('readOwnOpt自身之契約(S1、S5)', function() {

    cliGuard()

    let bads = () => [
        ['number', 5],
        ['string', 'abc'],
        ['boolean', true],
        ['array', []],
        ['class instance', new Holder()],
        ['Map', new Map()],
        ['function', () => 1],
    ]

    it('S1 全部自有鍵模式: 非一般物件一律拒絕(固定訊息、bad為invalid、o為空), 不論keys為空、全為一般鍵或含嚴格鍵', function() {
        let rows = []
        let want = []
        for (let [label, o] of bads()) {
            for (let [kname, keys, general] of [['空keys', [], []], ['全為一般鍵', ['a'], ['a']], ['含嚴格鍵', ['a'], []]]) {
                let r = readOwnOpt('w-dispatch-ai demo', o, keys, general, { all: true })
                rows.push([label, kname, r.err, r.bad, Object.keys(r.o).length])
                want.push([label, kname, MSG, 'invalid', 0])
            }
        }
        assert.strict.deepEqual(rows, want)
    })

    it('S1 全部自有鍵模式: ownKeys陷阱拋錯之Proxy → 固定訊息、bad為unreadable、不夾帶陷阱拋出之文字', function() {
        let px = new Proxy({ a: 1 }, {
            ownKeys() {
                throw new Error('SECRET-ownKeys-boom')
            },
        })
        let r = readOwnOpt('w-dispatch-ai demo', px, [], [], { all: true })
        let rr = { err: r.err, bad: r.bad, own: Object.keys(r.o).length, echo: r.err.includes('SECRET') }
        assert.strict.deepEqual(rr, { err: MSG, bad: 'unreadable', own: 0, echo: false })
    })

    it('S1 全部自有鍵模式: 一般物件之每個自有鍵(含keys首位與列名之外者)之getter只被讀一次(V11), 取得之快照含全部自有鍵', function() {
        let n = { a: 0, z: 0 }
        let src = {}
        Object.defineProperty(src, 'a', {
            enumerable: true,
            get() {
                n.a++; return 'A'
            }
        })
        Object.defineProperty(src, 'z', {
            enumerable: true,
            get() {
                n.z++; return 'Z'
            }
        })
        let r = readOwnOpt('w-dispatch-ai demo', src, ['a'], [], { all: true })
        assert.strict.deepEqual([n, r.err, r.bad, { ...r.o }], [{ a: 1, z: 1 }, '', '', { a: 'A', z: 'Z' }])
    })

    it('S1 lenient: 原始值與陣列視為未給, 回傳形狀為{ o: 無原型之空物件, err: \'\', bad: \'\' }(三欄俱在)', function() {
        let rows = []
        for (let o of ['x', 5, true, []]) {
            let r = readOwnOpt('w-dispatch-ai demo', o, ['a'], [], { lenient: true })
            rows.push([Object.keys(r).sort(), Object.getPrototypeOf(r.o), Object.keys(r.o), r.err, r.bad])
        }
        let want = []
        for (let i = 0; i < 4; i++) {
            want.push([['bad', 'err', 'o'], null, [], '', ''])
        }
        assert.strict.deepEqual(rows, want)
    })

    it('S1 undefined、null為未給: 回傳形狀同上(三欄俱在、o為無原型之空物件)', function() {
        let rows = []
        for (let opt of [{ all: true }, { lenient: true }, {}]) {
            for (let o of [undefined, null]) {
                let r = readOwnOpt('w-dispatch-ai demo', o, ['a'], [], opt)
                rows.push([Object.keys(r).sort(), Object.getPrototypeOf(r.o), Object.keys(r.o), r.err, r.bad])
            }
        }
        let want = rows.map(() => [['bad', 'err', 'o'], null, [], '', ''])
        assert.strict.deepEqual(rows, want)
    })

    it('S5 equivalence證據: tag僅為wsemi警告前綴, 本函數於opt.debug為true時對各種失敗(嚴格鍵getter拋錯、一般鍵getter拋錯、非一般物件、ownKeys拋錯)皆不輸出任何警告; general省略與給[]之結果相同', function() {
        let logs = []
        let funLog = (m) => {
            logs.push(String(m))
        }
        let bad = {
            debug: true,
            funLog,
            get a() {
                throw new Error('boom')
            }
        }
        let px = new Proxy({ debug: true, funLog }, {
            ownKeys() {
                throw new Error('boom')
            }
        })
        let rows = [
            readOwnOpt('w-dispatch-ai demo', bad, ['a'], []),
            readOwnOpt('w-dispatch-ai demo', bad, ['a'], ['a']),
            readOwnOpt('w-dispatch-ai demo', { debug: true, funLog }, ['a'], [], { all: true }),
            readOwnOpt('w-dispatch-ai demo', 5, ['a'], [], { all: true }),
            readOwnOpt('w-dispatch-ai demo', px, ['a'], [], { all: true }),
        ].map((r) => [r.err, r.bad])
        assert.strict.deepEqual([logs, rows], [[], [
            ['invalid opt.a: must be readable', 'unreadable'],
            ['', ''],
            ['', ''],
            [MSG, 'invalid'],
            [MSG, 'unreadable'],
        ]])
        //general省略(預設[])與給[]相同
        let same = (...args) => JSON.stringify(readOwnOpt('w-dispatch-ai demo', { a: 1, b: 2 }, ['a'], ...args))
        assert.strict.equal(same(undefined), same([]))
        assert.strict.equal(same(undefined, { all: true }), same([], { all: true }))
    })

})


describe('makeArrayCoverageValidator: 一般鍵onReject與嚴格鍵之getter拋錯(S6)', function() {

    cliGuard()

    //withGetter, 回傳[含拋錯getter之opt, 讀取次數計數]; getter拋出之訊息含SECRET, 供檢查不被回顯
    let withGetter = (name) => {
        let n = { read: 0 }
        let o = { indices: [1] }
        Object.defineProperty(o, name, {
            enumerable: true,
            get() {
                n.read++
                throw new Error('SECRET-getter-boom')
            },
        })
        return [o, n]
    }

    it('onReject(一般鍵)之getter拋錯: 視為未給 — 驗證器照常建成、getter只被讀一次、不拋、驗證結果照常', function() {
        let [o, n] = withGetter('onReject')
        let v = makeArrayCoverageValidator(o)
        assert.strict.deepEqual([typeof v, v('[{"index":1}]'), v('[]'), n.read], ['function', true, false, 1])
    })

    it('嚴格鍵(indexField、contentFields、maxLengths、indices)之getter拋錯: throw固定訊息、不回顯getter拋出之文字(與onReject之容忍成對照)', function() {
        let rows = []
        for (let k of ['indexField', 'contentFields', 'maxLengths', 'indices']) {
            let [o] = withGetter(k)
            let msg = ''
            try {
                makeArrayCoverageValidator(o)
            }
            catch (err) {
                msg = err.message
            }
            rows.push([k, msg, msg.includes('SECRET')])
        }
        assert.strict.deepEqual(rows, ['indexField', 'contentFields', 'maxLengths', 'indices'].map((k) => [k, `makeArrayCoverageValidator 之 invalid opt.${k}: must be readable`, false]))
    })

})


describe('工作流函數對給了而非一般物件之opt: 失敗結果之全部欄位(S2)', function() {

    cliGuard()

    let kinds = () => [['number', 5], ['string', 'x'], ['array', []], ['class instance', new Holder()]]

    it('dispatchAiFallback: ok為false、errorType為params、error為固定訊息、tried為空陣列(不起任何嘗試)', async function() {
        let rows = []
        for (let [, o] of kinds()) {
            let r = await dispatchAiFallback('abc', o)
            rows.push([r.ok, r.errorType, r.error, r.tried])
        }
        let want = kinds().map(() => [false, 'params', MSG, []])
        assert.strict.deepEqual(rows, want)
    })

    it('callAiWithFallback: { ok:false, json:null, error, errorType:\'params\', ms:0, tried:[] }', async function() {
        let rows = []
        for (let [, o] of kinds()) {
            rows.push(await callAiWithFallback('abc', o))
        }
        let want = kinds().map(() => ({ ok: false, json: null, error: MSG, errorType: 'params', ms: 0, tried: [] }))
        assert.strict.deepEqual(rows, want)
    })

    it('runFanout: { ok:false, result:null, integrated:false, agents:[], candidates:[], totalMs:0, error, errorType:\'params\' }', async function() {
        let rows = []
        for (let [, o] of kinds()) {
            rows.push(await runFanout(o))
        }
        let want = kinds().map(() => ({ ok: false, result: null, integrated: false, agents: [], candidates: [], totalMs: 0, error: MSG, errorType: 'params' }))
        assert.strict.deepEqual(rows, want)
    })

    it('runFanoutPipeline: { ok:false, result:null, A:null, B:null, totalMs:0, error, errorType:\'params\' }', async function() {
        let rows = []
        for (let [, o] of kinds()) {
            rows.push(await runFanoutPipeline(o))
        }
        let want = kinds().map(() => ({ ok: false, result: null, A: null, B: null, totalMs: 0, error: MSG, errorType: 'params' }))
        assert.strict.deepEqual(rows, want)
    })

    it('runRolePipeline: { ok:false, result:null, stages:{}, results:{}, order:[], failedStage:null, totalMs:0, error, errorType:\'params\' }', async function() {
        let rows = []
        for (let [, o] of kinds()) {
            rows.push(await runRolePipeline(o))
        }
        let want = kinds().map(() => ({ ok: false, result: null, stages: {}, results: {}, order: [], failedStage: null, totalMs: 0, error: MSG, errorType: 'params' }))
        assert.strict.deepEqual(rows, want)
    })

})


describe('opencodeGoUsage之params失敗(S3)', function() {

    cliGuard()

    it('opt給了而非一般物件: code為null、durationMs為有限之非負數、noGoSubscription為false(不送請求)', async function() {
        let rows = []
        for (let o of [5, 'x', [], new Holder()]) {
            let r = await opencodeGoUsage(o)
            rows.push([r.ok, r.errorType, r.error, r.code, Number.isFinite(r.durationMs) && r.durationMs >= 0, r.noGoSubscription])
        }
        let want = [5, 'x', [], new Holder()].map(() => [false, 'params', MSG, null, true, false])
        assert.strict.deepEqual(rows, want)
    })

})


describe('dispatchAiWkf綁定之工作流函數: defaults併入callOpt且呼叫端之callOpt逐項覆寫(S4)', function() {

    cliGuard()

    let fake = null
    let providers = null

    before(function() {
        fake = createFakeCli('fake-own-opt-shapes')
        providers = {
            'p-a': { kind: 'claude', exe: fake.exe, model: 'sonnet' },
            'p-b': { kind: 'codex', exe: fake.exe, model: 'gpt-5.6-luna' },
            'p-int': { kind: 'opencode', exe: fake.exe, model: 'opencode/free' },
        }
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    it('runRolePipeline: defaults.promptPrefix併入(DEF:), 呼叫端callOpt.promptPrefix覆寫(OVR:)', async function() {
        let wkf = dispatchAiWkf({ providers, defaults: { promptPrefix: 'DEF:' } })
        let stages = [{ id: 's1', use: 'p-a', prompt: (ctx) => `on ${ctx.input}` }]
        let t1 = await wkf.runRolePipeline({ input: 'x', stages })
        let t2 = await wkf.runRolePipeline({ input: 'x', stages, callOpt: { promptPrefix: 'OVR:' } })
        assert.strict.deepEqual([t1.ok, t1.results.s1.stdin, t2.ok, t2.results.s1.stdin], [true, 'DEF:on x', true, 'OVR:on x'])
    })

    it('runFanout: defaults.promptPrefix併入(整合階段之stdin以DEF:起首), 呼叫端callOpt.promptPrefix覆寫', async function() {
        let wkf = dispatchAiWkf({ providers, defaults: { promptPrefix: 'DEF:' } })
        let o = { task: 'abc', agents: [{ use: 'p-a' }, { use: 'p-b' }], integrate: { use: 'p-int' } }
        let t1 = await wkf.runFanout(o)
        let t2 = await wkf.runFanout({ ...o, callOpt: { promptPrefix: 'OVR:' } })
        assert.strict.deepEqual([t1.ok, t1.result.stdin.startsWith('DEF:'), t2.ok, t2.result.stdin.startsWith('OVR:')], [true, true, true, true])
    })

    it('runFanoutPipeline: defaults.promptPrefix併入(B階段之stdin為DEF:y), 呼叫端callOpt.promptPrefix覆寫', async function() {
        let wkf = dispatchAiWkf({ providers, defaults: { promptPrefix: 'DEF:' } })
        let o = { task: 'abc', agents: [{ use: 'p-a' }, { use: 'p-b' }], integrate: { use: 'p-int' }, stages: [{ id: 's1', use: 'p-a', prompt: () => 'y' }] }
        let t1 = await wkf.runFanoutPipeline(o)
        let t2 = await wkf.runFanoutPipeline({ ...o, callOpt: { promptPrefix: 'OVR:' } })
        assert.strict.deepEqual([t1.ok, t1.B.results.s1.stdin, t2.ok, t2.B.results.s1.stdin], [true, 'DEF:y', true, 'OVR:y'])
    })

})
