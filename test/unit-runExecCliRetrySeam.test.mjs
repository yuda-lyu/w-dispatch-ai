import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
import runExecCli from '../src/runExecCli.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import { createGateState } from '../src/cliSpawnGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import CODE_ENTRY_LIMIT from './tools/fakeOpencodeLimitForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import { T_CHILD } from './tools/loadMarginForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-runExecCliRetrySeam.test.mjs — runExecCli之非驗證失敗重試: 改用wsemi execCli之重試接縫後, 對呼叫端之可觀察行為不變(2026-12-03 da837; 帳本rulebook_retryseam.md R-RETRYSEAM-1、R-RETRYSEAM-2)
//
// spec(皆為「與改用前逐位元相同」之規格, 出處: src/runExecCli.mjs檔頭【命中即不重試stopRetryIf】【期限約束重試】, 帳本rulebook_oclimit.md R-OCLIMIT-1、rulebook_cooling.md R-COOL-4):
//   S1 無驗證路徑, 給了stopRetryIf且maxRetries>0: 未命中之一般失敗依maxRetries重試, 間隔retryDelayMs×已嘗試次數(上限15000), 觀察事件為attempt n累計、重試前retry{n, ms}、只一則done(n為總次數);
//   S2 stopRetryIf命中即不再重試(該次結果為最終結果), done之reason為'exhausted'(同修前之接管; wsemi之接縫中止為'stopped', 本層對應回原值);
//   S3 stopRetryIf判定的是經reshapeResult重整後之結果; 回調為同步判定(回傳Promise、拋錯、非true皆視為否);
//   S4 截斷(incomplete)或重整後為成功者不再重試; 不可重試之失敗(離開碼2)不重試, done之reason為'code2';
//   S5 遞補層有期限(attemptHints): 「剩餘 − 退避 < minAttemptMs」即不再重試; 重試之逾時以期限封頂, 被封頂之末次逾時標cutByDeadline;
//   S6 有驗證路徑, 給了stopRetryIf而無期限: 同修前之execCli內部重試(一次execCli呼叫內先用完maxRetries剩餘次數, 間隔以該次呼叫內之次數計, attempt n於該次呼叫內累計);
//   S7 重試不重新守門: 無驗證路徑只守門一次; 有驗證路徑於每次驗證重試前守門, execCli呼叫內之非驗證失敗重試不守門;
//   S8 呼叫端給之beforeRetry不轉傳execCli(本層自用之接縫鍵, 同stopRetryIf; 修前wsemi 1.9.94無此鍵而無作用);
//   S9 dispatchOpencode判中後之樹狀終止失敗(行程已不存在)不使呼叫reject、不產生未處理之拒絕。
// 子行程以node直接執行本檔於before寫出之假CLI(--seq依序決定各次嘗試之行為), 計時以事件之ms值斷言, 不以牆鐘。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'da837-retryseam')
let FAKE = path.join(FD, 'fake.mjs')
let PROBE_DELAY_WARN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tools', 'probeRetryDelayWarnForTest.mjs')
let CODE = `
import fs from 'node:fs'
let args = process.argv.slice(2)
let get = (k) => {
    let p = '--' + k + '='
    let a = args.find((x) => x.startsWith(p))
    return a ? a.slice(p.length) : ''
}
let counter = get('counter')
let seq = get('seq').split(',')
let n = 0
try {
    n = Number(fs.readFileSync(counter, 'utf8')) || 0
}
catch {}
fs.writeFileSync(counter, String(n + 1))
let b = seq[Math.min(n, seq.length - 1)]
if (b === 'ok') {
    process.stdout.write('GOOD')
    process.exit(0)
}
else if (b === 'bad') {
    process.stdout.write('bad')
    process.exit(0)
}
else if (b === 'code2') {
    process.stderr.write('usage error')
    process.exit(2)
}
else if (b === 'mark') {
    process.stdout.write('MARK')
    process.stderr.write('boom mark')
    process.exit(1)
}
else if (b === 'hang') {
    setTimeout(() => process.exit(0), 60000)
}
else {
    process.stderr.write('boom ' + b)
    process.exit(1)
}
`


let seqNo = 0


//run: 以假CLI執行runExecCli; ev為attempt/retry/done事件之摘要字串, spawns為spawn事件數
async function run(seq, opt = {}) {
    seqNo++
    let cf = path.join(FD, `c${seqNo}.txt`)
    let ev = []
    let spawns = 0
    let userTrace = opt.onTrace
    let r = await runExecCli(process.execPath, [FAKE, `--counter=${cf}`, `--seq=${seq}`], {
        retryDelayMs: 20,
        timeoutMs: 20000,
        ...opt,
        onTrace: (e) => {
            if (e.type === 'attempt') {
                ev.push(`attempt:${e.n}`)
            }
            if (e.type === 'retry') {
                ev.push(`retry:${e.n}:${e.ms}`)
            }
            if (e.type === 'done') {
                ev.push(`done:${e.n}:${e.ok}:${e.reason}`)
            }
            if (e.type === 'spawn') {
                spawns++
            }
            if (typeof userTrace === 'function') {
                userTrace(e)
            }
        },
    })
    return { r, ev, spawns }
}


//counting: 回傳計次之stopRetryIf
function counting(fn) {
    let c = { n: 0 }
    c.fn = (r) => {
        c.n++
        return fn(r)
    }
    return c
}


describe('runExecCli之非驗證失敗重試(改用execCli重試接縫, da837)', function() {

    cliGuard()

    before(function() {
        fs.mkdirSync(FD, { recursive: true })
        fs.writeFileSync(FAKE, CODE)
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD)) //test/_tmp已空才移除(並行之他測試仍在用時失敗即忽略)
        }
        catch {}
    })

    describe('無驗證路徑, 給了stopRetryIf(無期限)', function() {

        it('S1 未命中之一般失敗: maxRetries 2 → spawn 3、attempts 3; 事件 attempt1 → retry2(20) → attempt2 → retry3(40) → attempt3 → done3(exhausted); stopRetryIf判2次; reshapeResult每次嘗試套1次(共3)', async function() {
            //spec: S1(間隔retryDelayMs×已嘗試次數; attempt n累計; 只一則done); S3(每次嘗試之結果經重整)
            let st = counting(() => false)
            let shapes = 0
            let { r, ev, spawns } = await run('fail', {
                maxRetries: 2,
                stopRetryIf: st.fn,
                reshapeResult: (x) => {
                    shapes++
                    return x
                },
            })
            assert.strict.deepEqual([r.ok, r.errorType, r.attempts, spawns, ev, st.n, shapes], [false, 'exec', 3, 3, ['attempt:1', 'retry:2:20', 'attempt:2', 'retry:3:40', 'attempt:3', 'done:3:false:exhausted'], 2, 3])
        })

        it('S2 命中即停: 第1次即命中 → spawn 1、attempts 1, 事件 attempt1 → done1(reason exhausted, 非stopped); reshapeResult只套1次', async function() {
            //spec: S2; S3(命中之該次結果不重複重整)
            let st = counting(() => true)
            let shapes = 0
            let { r, ev, spawns } = await run('fail', {
                maxRetries: 2,
                stopRetryIf: st.fn,
                reshapeResult: (x) => {
                    shapes++
                    return x
                },
            })
            assert.strict.deepEqual([r.ok, r.attempts, spawns, ev, st.n, shapes], [false, 1, 1, ['attempt:1', 'done:1:false:exhausted'], 1, 1])
        })

        it('S2 第2次才命中(stdout含MARK者): spawn 2、attempts 2, 事件 attempt1 → retry2 → attempt2 → done2(exhausted)', async function() {
            //spec: S2(命中之該次結果為最終結果)
            let { r, ev, spawns } = await run('fail,mark,fail', { maxRetries: 3, stopRetryIf: (x) => String(x.stdout).includes('MARK') })
            assert.strict.deepEqual([r.ok, r.attempts, spawns, ev, r.stdout], [false, 2, 2, ['attempt:1', 'retry:2:20', 'attempt:2', 'done:2:false:exhausted'], 'MARK'])
        })

        it('S3 stopRetryIf判定的是reshapeResult重整後之結果(重整加之欄位可見) → 第1次即停', async function() {
            //spec: S3
            let { r, spawns } = await run('fail', { maxRetries: 2, reshapeResult: (x) => ({ ...x, shapedTag: 'S' }), stopRetryIf: (x) => x.shapedTag === 'S' })
            assert.strict.deepEqual([r.ok, r.attempts, spawns], [false, 1, 1])
        })

        it('S3 reshapeResult原地改寫結果(不另建物件)亦生效: 改寫之欄位為stopRetryIf所見 → 第1次即停', async function() {
            //spec: S3(重整收到可寫之結果物件, 同修前接管所見)
            let { r, spawns } = await run('fail', {
                maxRetries: 2,
                reshapeResult: (x) => {
                    x.shapedTag = 'S'
                    return x
                },
                stopRetryIf: (x) => x.shapedTag === 'S',
            })
            assert.strict.deepEqual([r.attempts, spawns], [1, 1])
        })

        it('S1 retryDelayMs經原型鏈給者(非自有屬性)亦採用: 重試間隔20、40(非預設5000、10000) — 無驗證與有驗證兩路', async function() {
            //spec: S1(間隔以本層判定之retryDelayMs計; 修前接管以get讀取, 含原型鏈)
            //直接呼叫runExecCli(不經run: run會另給自有之retryDelayMs而遮住原型鏈之值)
            let rr = []
            for (let v of [undefined, 'nonempty']) {
                seqNo++
                let ev = []
                let o = Object.assign(Object.create({ retryDelayMs: 20 }), {
                    maxRetries: 2,
                    timeoutMs: 20000,
                    stopRetryIf: () => false,
                    onTrace: (e) => {
                        if (e.type === 'retry') {
                            ev.push(`retry:${e.n}:${e.ms}`)
                        }
                    },
                    ...(v ? { validate: v } : {}),
                })
                await runExecCli(process.execPath, [FAKE, `--counter=${path.join(FD, `c${seqNo}.txt`)}`, '--seq=fail'], o)
                rr.push(ev)
            }
            assert.strict.deepEqual(rr, [['retry:2:20', 'retry:3:40'], ['retry:2:20', 'retry:3:40']])
        })

        it('S1 交execCli之retryDelayMs、maxRetries為本層判定之有效值: 呼叫端給無效之retryDelayMs且debug為true時, 接縫與有驗證路徑不印警告、非接縫路徑交原值而印一則(對照組); 有期限之有驗證路徑與暫時性再跑之maxRetries 0亦不印警告', function() {
            //spec: S1(間隔以本層判定之retryDelayMs計, 交execCli者亦為該值; 見src/runExecCli.mjs「接縫路徑之間隔以本層判定之retryDelayMs交execCli」)與各處交execCli之maxRetries 0(2026-12-16 da1221 mutcheck補案: 若改交無效值-1, execCli以debug警告現形)
            //execCli之警告同一參數每個行程只一次, 故每情境一個子行程; 探針見test/tools/probeRetryDelayWarnForTest.mjs; 子行程為node本身, 不連網
            this.timeout(240000)
            let got = {}
            let att = {}
            for (let s of ['plain', 'seam', 'validate', 'hints', 'transient']) {
                let p = spawnSync(process.execPath, [PROBE_DELAY_WARN, s], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
                assert.ok(p.status === 0, `探針子行程失敗(情境${s})`)
                let o = JSON.parse(String(p.stdout).trim().split('\n').pop())
                got[s] = o.keys
                att[s] = o.attempts
            }
            assert.strict.deepEqual(got, { plain: ['opt.retryDelayMs'], seam: [], validate: [], hints: [], transient: [] })
            assert.strict.equal(att.transient, 2, '暫時性再跑確實發生(結果attempts為兩段之和)')
        })

        it('S2、S5 同時給stopRetryIf與遞補層期限: 命中即停(spawn 1, done1 exhausted)', async function() {
            //spec: S2、S5(兩者皆為接縫之判停條件)
            let { r, ev, spawns } = await run('fail', { maxRetries: 2, stopRetryIf: () => true, attemptHints: { deadlineAt: Date.now() + 20000, minAttemptMs: 100, entryTimeoutMs: 20000 } })
            assert.strict.deepEqual([r.attempts, spawns, ev], [1, 1, ['attempt:1', 'done:1:false:exhausted']])
        })

        it('S3 回調為同步判定: 回傳Promise(resolve true)、拋錯、回傳1者皆視為否 → 照maxRetries重試(spawn 3)', async function() {
            //spec: S3(恰為true才中止; 回傳Promise者不等待其結果)
            let rr = []
            for (let fn of [() => Promise.resolve(true), () => {
                throw new Error('boom')
            }, () => 1]) {
                let { r, spawns } = await run('fail', { maxRetries: 2, stopRetryIf: fn })
                rr.push([r.attempts, spawns])
            }
            assert.strict.deepEqual(rr, [[3, 3], [3, 3], [3, 3]])
        })

        it('S4 截斷(重整後truncated: length)不再重試: spawn 1, errorType incomplete', async function() {
            //spec: S4
            let { r, spawns } = await run('fail', { maxRetries: 2, stopRetryIf: () => false, reshapeResult: (x) => ({ ...x, truncated: true, finishReason: 'length' }) })
            assert.strict.deepEqual([r.ok, r.errorType, r.attempts, spawns], [false, 'incomplete', 1, 1])
        })

        it('S4 重整後為成功者不再重試: spawn 1, ok:true', async function() {
            //spec: S4
            let { r, spawns } = await run('fail', { maxRetries: 2, stopRetryIf: () => false, reshapeResult: (x) => ({ ...x, ok: true }) })
            assert.strict.deepEqual([r.ok, r.attempts, spawns], [true, 1, 1])
        })

        it('S4 不可重試(離開碼2): spawn 1, done1(code2), 不呼叫stopRetryIf', async function() {
            //spec: S4(沿用execCli之不重試判準)
            let st = counting(() => false)
            let { r, ev, spawns } = await run('code2', { maxRetries: 2, stopRetryIf: st.fn })
            assert.strict.deepEqual([r.ok, r.attempts, spawns, ev, st.n], [false, 1, 1, ['attempt:1', 'done:1:false:code2'], 0])
        })

        it('S1 重試成功: fail → ok, ok:true、attempts 2, 事件 attempt1 → retry2 → attempt2 → done2(ok)', async function() {
            //spec: S1
            let { r, ev } = await run('fail,ok', { maxRetries: 2, stopRetryIf: () => false })
            assert.strict.deepEqual([r.ok, r.stdout, r.attempts, ev], [true, 'GOOD', 2, ['attempt:1', 'retry:2:20', 'attempt:2', 'done:2:true:ok']])
        })

    })

    describe('無驗證路徑, 遞補層有期限(attemptHints)', function() {

        it('S5 「剩餘 − 退避 < minAttemptMs」即不重試(spawn 1, done1 exhausted); 退避小者照重試(對照: spawn 3)', async function() {
            //spec: S5(期限約20秒、minAttemptMs 6000: 退避min(15000×1, 15000) → 剩餘約4800 < 6000 不重試; 退避20 → 重試)
            let a = await run('fail', { maxRetries: 2, retryDelayMs: 15000, attemptHints: { deadlineAt: Date.now() + 20000, minAttemptMs: 6000, entryTimeoutMs: 20000 } })
            let b = await run('fail', { maxRetries: 2, retryDelayMs: 20, attemptHints: { deadlineAt: Date.now() + 20000, minAttemptMs: 6000, entryTimeoutMs: 20000 } })
            assert.strict.deepEqual([a.spawns, a.ev, b.spawns], [1, ['attempt:1', 'done:1:false:exhausted'], 3])
        })

        it('S5 重試之逾時以期限封頂: 第2次掛住 → 於期限附近逾時(TIMEOUT), 標cutByDeadline且appliedTimeoutMs < 期限; 事件 attempt1 → retry2 → attempt2 → done2(exhausted)', async function() {
            //spec: S5(timeoutMs 20000、期限約T_CHILD; 未封頂則等到20秒。期限取T_CHILD: 首次(快速失敗之子進程)須於期限前結束才有第2次)
            let { r, ev } = await run('fail,hang', { maxRetries: 1, attemptHints: { deadlineAt: Date.now() + T_CHILD, minAttemptMs: 100, entryTimeoutMs: 20000 } })
            assert.strict.deepEqual([String(r.error).indexOf('TIMEOUT') === 0, r.cutByDeadline, r.appliedTimeoutMs < T_CHILD, r.attempts, ev], [true, true, true, 2, ['attempt:1', 'retry:2:20', 'attempt:2', 'done:2:false:exhausted']], `applied=${r.appliedTimeoutMs} error=${r.error}`)
        })

        it('S5 重試輪被封頂而逾時、其後因期限放不下下一次而中止: 仍標cutByDeadline(中止之該次之封頂標記)', async function() {
            //spec: S5(maxRetries 2: 第2次封頂逾時後, 剩餘 − 退避 < minAttemptMs 而中止; 末次即被封頂者)
            let { r, ev } = await run('fail,hang', { maxRetries: 2, attemptHints: { deadlineAt: Date.now() + T_CHILD, minAttemptMs: 100, entryTimeoutMs: 20000 } })
            assert.strict.deepEqual([String(r.error).indexOf('TIMEOUT') === 0, r.cutByDeadline, r.appliedTimeoutMs < T_CHILD, r.attempts, ev], [true, true, true, 2, ['attempt:1', 'retry:2:20', 'attempt:2', 'done:2:false:exhausted']], `applied=${r.appliedTimeoutMs} error=${r.error}`)
        })

        it('S5 先前之嘗試已以足額逾時結束者, 其後被封頂之逾時不標cutByDeadline', async function() {
            //spec: S5(timeoutMs＝entryTimeoutMs 5000: 第1次足額逾時; 期限約9秒 → 第2次之逾時被封頂(剩餘必 < 5000)而逾時; 先前有足額逾時即不標。期限與足額逾時之差4秒容納負載下之終止行程樹)
            let { r } = await run('hang', { maxRetries: 1, timeoutMs: 5000, attemptHints: { deadlineAt: Date.now() + 9000, minAttemptMs: 100, entryTimeoutMs: 5000 } })
            assert.strict.deepEqual([String(r.error).indexOf('TIMEOUT') === 0, r.attempts, r.cutByDeadline, r.appliedTimeoutMs], [true, 2, undefined, undefined])
        })

        it('S5 首次之逾時由呼叫端期限決定(callerBound)而重試輪改由遞補層期限封頂: 重試輪逾時仍標cutByDeadline(重試輪之標記不沿用首次之callerBound)', async function() {
            //spec: S5(封頂之標記依該次逾時之實際決定者; 修前接管於重試輪令callerBound為false)
            let now = Date.now()
            let { r } = await run('fail,hang', {
                maxRetries: 1,
                spawnGateKind: 'opencode',
                spawnGate: {
                    maxCli: 2,
                    ramUsedMax: false,
                    cpuMax: false,
                    countCli: async () => 0,
                    state: createGateState(),
                    ticketDir: false,
                    minGapMs: false,
                    deadlineAt: now + 15000, //呼叫端期限(早於遞補層之守門期限與timeoutMs → 首次之逾時由呼叫端決定)
                },
                spawnGateHints: { deadlineAt: now + 30000, minAttemptMs: 100 },
                attemptHints: { deadlineAt: now + T_CHILD, minAttemptMs: 100, entryTimeoutMs: 20000 },
            })
            assert.strict.deepEqual([String(r.error).indexOf('TIMEOUT') === 0, r.cutByDeadline, r.appliedTimeoutMs < T_CHILD, r.attempts], [true, true, true, 2], `applied=${r.appliedTimeoutMs} error=${r.error}`)
        })

    })

    describe('有驗證路徑, 給了stopRetryIf(無期限)', function() {

        it('S6 未命中之一般失敗: maxRetries 2 → spawn 3、attempts 3, 事件同無驗證路徑(done3 exhausted)', async function() {
            //spec: S6
            let st = counting(() => false)
            let { r, ev, spawns } = await run('fail', { maxRetries: 2, validate: 'nonempty', stopRetryIf: st.fn })
            assert.strict.deepEqual([r.ok, r.errorType, r.attempts, spawns, ev, st.n], [false, 'exec', 3, 3, ['attempt:1', 'retry:2:20', 'attempt:2', 'retry:3:40', 'attempt:3', 'done:3:false:exhausted'], 2])
        })

        it('S6 命中即停: spawn 1, done1(exhausted); reshapeResult只套1次', async function() {
            //spec: S2、S6; S3(命中之該次結果不重複重整)
            let shapes = 0
            let { r, ev, spawns } = await run('fail', {
                maxRetries: 2,
                validate: 'nonempty',
                stopRetryIf: () => true,
                reshapeResult: (x) => {
                    shapes++
                    return x
                },
            })
            assert.strict.deepEqual([r.ok, r.attempts, spawns, ev, shapes], [false, 1, 1, ['attempt:1', 'done:1:false:exhausted'], 1])
        })

        it('S6 驗證不過後之下一次呼叫內: 非驗證失敗之重試間隔以該次呼叫內之次數計(retry2之ms為20而非40), attempt n於該次呼叫內累計; 結果ok、attempts 3', async function() {
            //spec: S6(bad → 驗證不過; 第二次呼叫: fail → 重試 → ok)
            let { r, ev, spawns } = await run('bad,fail,ok', { maxRetries: 2, validate: (s) => s === 'GOOD', stopRetryIf: () => false })
            assert.strict.deepEqual([r.ok, r.stdout, r.attempts, spawns, ev], [true, 'GOOD', 3, 3, ['attempt:1', 'done:1:true:ok', 'attempt:1', 'retry:2:20', 'attempt:2', 'done:2:true:ok']])
        })

        it('S4、S6 截斷(重整後truncated: length)之失敗不再重試: spawn 1', async function() {
            //spec: S4、S6
            let { r, ev, spawns } = await run('fail', { maxRetries: 2, validate: 'nonempty', stopRetryIf: () => false, reshapeResult: (x) => ({ ...x, truncated: true, finishReason: 'length' }) })
            assert.strict.deepEqual([r.ok, r.attempts, spawns, ev], [false, 1, 1, ['attempt:1', 'done:1:false:exhausted']])
        })

    })

    describe('守門(spawnGateKind opencode, 注入之守門)', function() {

        let gate = (timeline) => ({
            maxCli: 2,
            ramUsedMax: false,
            cpuMax: false,
            countCli: async () => 0,
            now: () => 0,
            sleep: async () => {},
            state: createGateState(),
            ticketDir: false,
            minGapMs: false,
            onTrace: (e) => {
                if (e.type === 'pass') {
                    timeline.push('gate')
                }
            },
        })

        it('S7 無驗證路徑: 只守門一次, 其後之重試不守門(gate → spawn → spawn → spawn)', async function() {
            //spec: S7
            let timeline = []
            let { r } = await run('fail', {
                maxRetries: 2,
                stopRetryIf: () => false,
                spawnGateKind: 'opencode',
                spawnGate: gate(timeline),
                onTrace: (e) => {
                    if (e.type === 'spawn') {
                        timeline.push('spawn')
                    }
                },
            })
            assert.strict.deepEqual([r.attempts, timeline], [3, ['gate', 'spawn', 'spawn', 'spawn']])
        })

        it('S7 有驗證路徑: 驗證重試前守門, execCli呼叫內之非驗證失敗重試不守門(gate → spawn → gate → spawn → spawn)', async function() {
            //spec: S7
            let timeline = []
            let { r } = await run('bad,fail,ok', {
                maxRetries: 2,
                validate: (s) => s === 'GOOD',
                stopRetryIf: () => false,
                spawnGateKind: 'opencode',
                spawnGate: gate(timeline),
                onTrace: (e) => {
                    if (e.type === 'spawn') {
                        timeline.push('spawn')
                    }
                },
            })
            assert.strict.deepEqual([r.ok, r.attempts, timeline], [true, 3, ['gate', 'spawn', 'gate', 'spawn', 'spawn']])
        })

    })

    describe('呼叫端給之beforeRetry不轉傳execCli', function() {

        it('S8 無驗證與有驗證兩路: beforeRetry回{ stop: true }亦照maxRetries重試(spawn 3), 回調不被呼叫', async function() {
            //spec: S8
            let calls = 0
            let br = () => {
                calls++
                return { stop: true }
            }
            let a = await run('fail', { maxRetries: 2, beforeRetry: br })
            let b = await run('fail', { maxRetries: 2, validate: 'nonempty', beforeRetry: br })
            assert.strict.deepEqual([a.spawns, a.r.attempts, b.spawns, b.r.attempts, calls], [3, 3, 3, 3, 0])
        })

        it('S8 接縫路徑(給了stopRetryIf)亦然: 呼叫端之beforeRetry不生效(spawn 3) — 無驗證與有驗證兩路', async function() {
            //spec: S8(本層之接縫只帶本層之beforeRetry)
            let calls = 0
            let br = () => {
                calls++
                return { stop: true }
            }
            let a = await run('fail', { maxRetries: 2, stopRetryIf: () => false, beforeRetry: br })
            let b = await run('fail', { maxRetries: 2, validate: 'nonempty', stopRetryIf: () => false, beforeRetry: br })
            assert.strict.deepEqual([a.spawns, b.spawns, calls], [3, 3, 0])
        })

    })

    describe('dispatchOpencode判中後之樹狀終止失敗', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('fake-da837-orphan', CODE_ENTRY_LIMIT)
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        it('S9 根行程已結束後才判中(終止打在已不存在之pid上而失敗): 呼叫照常resolve(errorType quota, error以TIMEOUT開頭), 發limit-stop事件, 無未處理之拒絕', async function() {
            //spec: S9(假CLI go-limit-orphan: 根行程100毫秒後自行結束, detached之孫行程確認根行程已消失後才印到頂列; 只能等execCli之逾時)
            //  timeoutMs取T_CHILD: 逾時前須完成假CLI與其孫行程之啟動與列印(孫行程存活15秒>該時限, 故逾時時仍握著管線)
            //限制(外審neon #6): 終止之reject路徑只在Windows觸發(taskkill找不到行程而非0結束); POSIX之execProcessKillPid對已不存在之根行程(ESRCH)為resolve, 本案於POSIX不能分辨「未承接」
            let got = []
            let collect = (e) => {
                got.push(String((e && e.message) || e))
            }
            process.on('unhandledRejection', collect)
            let r = null
            let thrown = null
            let stops = []
            try {
                try {
                    r = await dispatchOpencode('abc', {
                        exe: fake.exe,
                        provider: 'opencode-go',
                        model: 'opencode-go/deepseek-v4.1-flash',
                        key: 'oc_sk_fakeLIMITEDaaaaaaaaaaaa1',
                        useStoredAuth: false,
                        spawnGate: false,
                        extraArgs: ['--fake-limit=go-limit-orphan', '--fake-limited-key=LIMITED'],
                        timeoutMs: T_CHILD,
                        onTrace: (e) => {
                            if (e.type === 'limit-stop') {
                                stops.push(typeof e.pid)
                            }
                        },
                    })
                }
                catch (err) {
                    thrown = err
                }
                await new Promise((resolve) => setImmediate(resolve))
                await new Promise((resolve) => setImmediate(resolve))
            }
            finally {
                process.off('unhandledRejection', collect)
            }
            assert.ok(thrown === null, 'dispatchOpencode must not reject')
            assert.strict.deepEqual([r.ok, r.errorType, String(r.error).indexOf('TIMEOUT') === 0, stops, got.length], [false, 'quota', true, ['number'], 0])
        })

    })

})
