import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import execCli from 'wsemi/src/execCli.mjs'
import runExecCli from '../src/runExecCli.mjs'
import dispatchClaude from '../src/dispatchClaude.mjs'
import dispatchCodex from '../src/dispatchCodex.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAntigravity from '../src/dispatchAntigravity.mjs'
import dispatchApiOpenaiCompat from '../src/dispatchApiOpenaiCompat.mjs'
import dispatchApiOpenaiResponses from '../src/dispatchApiOpenaiResponses.mjs'
import dispatchApiTypesafeSystemone from '../src/dispatchApiTypesafeSystemone.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import fakeServerForApiTest from './tools/fakeServerForApiTest.mjs'
import userFnForms, { captureUnhandled } from './tools/userFnFormsForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import { T_NO_TIMEOUT, T_CHILD, T_HTTP, mapForms, brief } from './tools/loadMarginForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


//SLOW_CHILD／SLOW_HTTP, 'slow-true'形態之resolve延遲: 須晚於該案之驗證時限(T_CHILD／T_HTTP)
let SLOW_CHILD = T_CHILD + 2000
let SLOW_HTTP = T_HTTP + 2000

//capOf, 該形態之時限: 預期為驗證逾時者取caseMs(子行程／HTTP須在其內完成), 其餘預期不逾時
let capOf = (f, caseMs) => (f.kind === 'timeout' ? caseMs : T_NO_TIMEOUT)


//cls, 結果之stderr分類: validate拋錯(含reject)為'threw'、逾時為'timeout'、其餘''
function cls(stderr) {
    let s = String(stderr || '')
    if (s.indexOf('validate timed out: did not settle within') === 0) {
        return 'timeout'
    }
    if (s.indexOf('validate threw: ') === 0) {
        return 'threw'
    }
    return ''
}


//expectOf, 由形態種類推導應然(帳本R-USERFN-2): 通過→ok; 不通過→validation; 拋錯/reject→validation且stderr前綴validate threw; 逾時→同前且訊息為did not settle
function expectOf(kind, failType = 'validation') {
    if (kind === 'pass') {
        return [true, undefined, '']
    }
    return [false, failType, kind === 'fail' ? '' : kind === 'threw' ? 'threw' : 'timeout']
}


describe('自訂validate之回傳形態(CLI、REST、遞補層同規則)', function() {

    cliGuard()

    let fakes = {}
    let svr = null

    before(async function() {
        for (let k of ['claude', 'codex', 'opencode', 'agy']) {
            fakes[k] = createFakeCli(`fake-ufv-${k}`)
        }
        svr = await fakeServerForApiTest()
    })

    after(async function() {
        for (let k of Object.keys(fakes)) {
            fakes[k].clean()
        }
        if (svr) {
            await svr.close()
        }
    })

    it('CLI四家: 回傳Promise者以其resolve值判定, 拋錯/reject/逾時視同驗證失敗並註記, 永不落定者於timeoutMs內落定, 不使行程崩潰', async function() {
        //規格: 帳本R-USERFN-2; README Options shared之validate列(改寫後); CLI之validate由runExecCli判定(不交wsemi), 與子進程共用該次嘗試之timeoutMs
        let fns = { claude: dispatchClaude, codex: dispatchCodex, opencode: dispatchOpencode, agy: dispatchAntigravity }
        let forms = userFnForms(true, false, SLOW_CHILD)
        let notes = []
        let { value: r, seen } = await captureUnhandled(() => Promise.all(Object.keys(fns).map((k) => mapForms(forms, async (f) => {
            let t = await fns[k]('abc', { exe: fakes[k].exe, timeoutMs: capOf(f, T_CHILD), validate: f.fn })
            notes.push(brief(`${k}/${f.label}`, t))
            return [k, f.label, t.ok, t.errorType, cls(t.stderr)]
        }))))
        let rr = Object.keys(fns).map((k) => forms.map((f) => [k, f.label, ...expectOf(f.kind)]))
        assert.strict.deepEqual([r, seen], [rr, []], notes.join('\n'))
    })

    it('REST三家: 同CLI類之判定與註記(safeValidateAsync), 永不落定者於timeoutMs內落定', async function() {
        //規格: 帳本R-USERFN-2; README Options only for dispatchApiOpenaiCompat之validate(同dispatch functions)
        let calls = {
            compat: (v, timeoutMs) => dispatchApiOpenaiCompat('abc', { baseURL: svr.url, key: 'sk-ufv-1', model: 'echo', timeoutMs, validate: v }),
            responses: (v, timeoutMs) => dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-ufv-2', model: 'echo', timeoutMs, validate: v }),
            systemone: (v, timeoutMs) => dispatchApiTypesafeSystemone('abc', { baseURL: svr.url, key: 'sk-ufv-3', model: 'echo', timeoutMs, questions: { q1: { type: 'noul', instructions: 'x?' } }, validate: v }),
        }
        let forms = userFnForms(true, false, SLOW_HTTP)
        let notes = []
        let { value: r, seen } = await captureUnhandled(async () => {
            let byKind = await Promise.all(Object.keys(calls).map((k) => mapForms(forms, async (f) => {
                let t = await calls[k](f.fn, capOf(f, T_HTTP))
                notes.push(brief(`${k}/${f.label}`, t))
                return [k, f.label, t.ok, t.errorType, cls(t.stderr)]
            })))
            return byKind.flat()
        })
        let rr = []
        for (let k of Object.keys(calls)) {
            for (let f of forms) {
                rr.push([k, f.label, ...expectOf(f.kind)])
            }
        }
        assert.strict.deepEqual([r, seen], [rr, []], notes.join('\n'))
    })

    it('REST截斷且acceptTruncated:true: validate之回傳形態判定同上, 不放行者為incomplete(rejected by validate)', async function() {
        //規格: README acceptTruncated列(有validate交其裁決); 帳本R-USERFN-2
        let calls = {
            compat: (v, timeoutMs) => dispatchApiOpenaiCompat('abc', { baseURL: svr.url, key: 'sk-ufv-4', model: 'trunc-array', timeoutMs, acceptTruncated: true, validate: v }),
            responses: (v, timeoutMs) => dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-ufv-5', model: 'incomplete-partial', timeoutMs, acceptTruncated: true, validate: v }),
        }
        let forms = userFnForms(true, false, SLOW_HTTP)
        let notes = []
        let { value: r, seen } = await captureUnhandled(async () => {
            let byKind = await Promise.all(Object.keys(calls).map((k) => mapForms(forms, async (f) => {
                let t = await calls[k](f.fn, capOf(f, T_HTTP))
                notes.push(brief(`${k}/${f.label}`, t))
                return [k, f.label, t.ok, t.errorType, cls(t.stderr), t.ok ? true : String(t.error).includes('rejected by validate')]
            })))
            return byKind.flat()
        })
        let rr = []
        for (let k of Object.keys(calls)) {
            for (let f of forms) {
                rr.push([k, f.label, ...expectOf(f.kind, 'incomplete'), true])
            }
        }
        assert.strict.deepEqual([r, seen], [rr, []], notes.join('\n'))
    })

    it('遞補層: 條目validate不通過(含resolve假、reject、逾時)即整組跳過換下一家', async function() {
        //規格: README失敗分流表之「輸出未過驗證 → 整組跳過」; 帳本R-USERFN-2
        let forms = userFnForms(true, false, SLOW_CHILD)
        let notes = []
        let { value: r, seen } = await captureUnhandled(() => mapForms(forms, async (f) => {
            let t = await dispatchAiFallback('abc', {
                providers: [
                    { id: 'A', kind: 'claude', exe: fakes.claude.exe, timeoutMs: capOf(f, T_CHILD), validate: f.fn },
                    { id: 'B', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-ufv-6'] },
                ],
            })
            notes.push(brief(f.label, t))
            return [f.label, t.ok, t.providerId, t.tried.map((x) => [x.providerId, x.outcome, x.errorType || null])]
        }))
        let rr = forms.map((f) => (f.kind === 'pass'
            ? [f.label, true, 'A', [['A', 'ok', null]]]
            : [f.label, true, 'B', [['A', 'skip-group', 'validation'], ['B', 'ok', null]]]))
        assert.strict.deepEqual([r, seen], [rr, []], notes.join('\n'))
    })

    it('CLI重試: 前次拋錯、末次回false時, 結果stderr不殘留前次之validate threw註記', async function() {
        //規格: 帳本R-VALIDATE-1(stderr之validate threw只註記該次結果之拋錯); 前次之訊息不得張冠李戴
        let n = 0
        let t = await dispatchClaude('abc', {
            exe: fakes.claude.exe,
            maxRetries: 1,
            retryDelayMs: 1,
            validate: () => {
                n++
                if (n === 1) {
                    throw new Error('first-boom')
                }
                return false
            },
        })
        let r = [t.ok, t.error, t.attempts, n, t.stderr.includes('first-boom')]
        let rr = [false, 'OUTPUT_VALIDATION_FAILED', 2, 2, false]
        assert.strict.deepEqual(r, rr)
    })

    it('預算: 子進程耗時3秒且validate永不落定時, 驗證與子進程共用該次嘗試之時限, 整輪不超出budgetMs(容差2秒)', async function() {
        //規格: README Timeout總覽(每次嘗試≤timeoutMs; budgetMs之剩餘預算壓進每次嘗試之timeoutMs, 整輪≤budgetMs); 帳本R-USERFN-2之「驗證與子進程共用該次嘗試之timeoutMs」
        //數值(2026-12-09 負載假紅之同形): 子行程啟動之餘裕為budgetMs − 睡眠 = 10秒(T_CHILD); 驗證若未共用該次時限(另給完整時限), 整輪≥睡眠＋budgetMs=16秒,
        //  且stderr之等待秒數為13而非≤10, 兩者皆超出下列上界
        let sleepMs = 3000
        let budgetMs = sleepMs + T_CHILD
        let t0 = Date.now()
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'A', kind: 'claude', exe: fakes.claude.exe, extraArgs: [`--fake-sleep=${sleepMs}`], validate: () => new Promise(() => {}) },
                { id: 'B', kind: 'claude', exe: fakes.claude.exe },
            ],
            budgetMs,
            minAttemptMs: 100,
        })
        let ms = Date.now() - t0
        let a = t.tried[0] || {}
        let waitS = Number((/^validate timed out: did not settle within ([\d.]+)s/.exec(String(a.stderr)) || [])[1]) //驗證實際獲得之等待秒數(該次嘗試之剩餘時間)
        //驗證等待逾時發生在被預算封頂之嘗試(條目逾時預設300000遠大於預算)→ budget-cut、最終budget(2026-11-11 da402 DA-1, 帳本R-COOL-1; 修前為skip-group)
        let r = [a.providerId, a.outcome, a.errorType, waitS > 0 && waitS <= (budgetMs - sleepMs) / 1000, ms <= budgetMs + 2000, t.errorType]
        let rr = ['A', 'budget-cut', 'validation', true, true, 'budget']
        assert.strict.deepEqual(r, rr, `ms=${ms} waitS=${waitS} ${brief('budget', t)}`)
    })

    it('CLI四家之env: 有狀態getter(第2次讀取才拋錯)只讀一次而照常執行; 已撤銷之Proxy以params回報, 皆不reject', async function() {
        //規格: README「All functions never reject」; 帳本R-USERFN-1之呼叫端物件規則(readCallerObj)(只讀一次、不可讀即params); 複審B5、B6
        let fns = { claude: dispatchClaude, codex: dispatchCodex, opencode: dispatchOpencode, agy: dispatchAntigravity }
        let rows = []
        for (let k of Object.keys(fns)) {
            let n = 0
            let env2 = {}
            Object.defineProperty(env2, 'FAKE_ENV', {
                enumerable: true,
                get: () => {
                    n++
                    if (n > 1) {
                        throw new Error('getter-2nd-boom')
                    }
                    return 'v1'
                },
            })
            let p = Proxy.revocable({}, {})
            p.revoke()
            let res = []
            for (let env of [env2, p.proxy]) {
                try {
                    let t = await fns[k]('abc', { exe: fakes[k].exe, env })
                    res.push(t.ok ? 'ok' : t.errorType)
                }
                catch (err) {
                    res.push(`rejected:${String(err && err.message)}`)
                }
            }
            rows.push([k, ...res])
        }
        let rr = Object.keys(fns).map((k) => [k, 'ok', 'params'])
        assert.strict.deepEqual(rows, rr)
    })

    it('durationMs含驗證時間(CLI與REST同): validate於300ms後resolve真時, durationMs不少於300', async function() {
        //規格: 帳本R-USERFN-2——durationMs為該次嘗試之耗時(含驗證); 下游以tried[].durationMs區分快速失敗與空耗一輪逾時
        let slow = () => new Promise((resolve) => setTimeout(() => resolve(true), 300))
        let c = await dispatchClaude('abc', { exe: fakes.claude.exe, validate: slow })
        let s = await dispatchApiOpenaiCompat('abc', { baseURL: svr.url, key: 'sk-ufv-7', model: 'echo', validate: slow })
        let r = [c.ok, c.durationMs >= 300, s.ok, s.durationMs >= 300]
        let rr = [true, true, true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('CLI與REST對稱: validate同步回傳已撤銷Proxy或then getter會拋錯之物件時皆以真值判定(通過)', async function() {
        //規格: 帳本R-USERFN-2——同步回傳值以真值判定(!!), CLI與REST同規則
        let p = Proxy.revocable({}, {})
        p.revoke()
        let thenBoom = {}
        Object.defineProperty(thenBoom, 'then', {
            get: () => {
                throw new Error('then-getter-boom')
            }
        })
        let rows = []
        for (let [label, val] of [['revoked', p.proxy], ['then-getter', thenBoom]]) {
            let c = await dispatchClaude('abc', { exe: fakes.claude.exe, validate: () => val })
            let s = await dispatchApiOpenaiCompat('abc', { baseURL: svr.url, key: 'sk-ufv-8', model: 'echo', validate: () => val })
            rows.push([label, c.ok, s.ok])
        }
        assert.strict.deepEqual(rows, [['revoked', true, true], ['then-getter', true, true]])
    })

    it('CLI驗證失敗之結果形狀、attempts與重試間隔與wsemi之execCli一致(自wsemi複製之公式與形狀釘住)', async function() {
        //規格: 帳本R-USERFN-2之「自wsemi複製之部分(Q3來源記錄)」——runExecCli自判validate時, 失敗結果形狀(stdout/stderr截斷、code 0、error)、attempts與重試間隔(retryDelayMs×已嘗試次數, 上限15000ms)同wsemi execCli; wsemi改公式或形狀時本案即紅
        let fd = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', `ufv-pin-${process.pid}`) //測試暫存落test/_tmp/<案名>/(gitignore), 本案finally刪除; 夾帶pid免同機並行之另一次執行寫入同一時刻檔
        fs.rmSync(fd, { recursive: true, force: true }) //先清空: 前次執行中斷(如降版至wsemi 1.9.15時此案拋未捕捉例外而finally未執行)會殘留時刻檔
        fs.mkdirSync(fd, { recursive: true })
        try {
            //子進程: 記下啟動時刻(供量測重試間隔), 輸出stdout與stderr後以0離開
            let script = (fp) => `require('fs').appendFileSync(${JSON.stringify(fp)}, Date.now() + '\\n'); process.stdout.write('out-' + 'x'.repeat(600)); process.stderr.write('err-' + 'y'.repeat(600))`
            let run = async (label, fn, validate) => {
                let fp = path.join(fd, `${label}.txt`)
                //waits, 執行期間交給計時器之全部毫秒(不限呼叫者; 只排除逾時類之長計時器與0～49毫秒之讓出): 直接核對兩者之重試間隔恰為公式值且沒有另加之等待, 不以牆鐘時間差推論(子進程啟動耗時於負載下抖動數百毫秒以上)
                let waits = []
                let realSetTimeout = globalThis.setTimeout
                globalThis.setTimeout = (cb, ms, ...rest) => {
                    if (ms >= 50 && ms < T_NO_TIMEOUT / 2) {
                        waits.push(ms)
                    }
                    return realSetTimeout(cb, ms, ...rest)
                }
                let r = null
                try {
                    r = await fn(process.execPath, ['-e', script(fp)], { maxRetries: 2, retryDelayMs: 400, timeoutMs: T_NO_TIMEOUT, validate })
                }
                finally {
                    globalThis.setTimeout = realSetTimeout
                }
                let ts = fs.readFileSync(fp, 'utf8').trim().split('\n').map(Number)
                let gaps = ts.slice(1).map((t, i) => t - ts[i])
                let shape = { keys: Object.keys(r).filter((k) => k !== 'errorType').sort(), ok: r.ok, stdout: r.stdout, stderr: r.stderr, code: r.code, error: r.error, attempts: r.attempts, pid: typeof r.pid, durationMs: typeof r.durationMs }
                return { shape, gaps, waits }
            }
            let vThrow = () => {
                throw new Error('pin-boom')
            }
            let vFalse = () => false
            let w1 = await run('w-throw', execCli, vThrow)
            let o1 = await run('o-throw', runExecCli, vThrow)
            let w2 = await run('w-false', execCli, vFalse)
            let o2 = await run('o-false', runExecCli, vFalse)
            //形狀: 本層與wsemi逐欄相同(本層另補errorType, 不在比對之列)
            assert.strict.deepEqual([o1.shape, o2.shape], [w1.shape, w2.shape])
            //重試間隔: 兩者執行期間之等待計時器皆恰為公式值min(400×已嘗試次數, 15000)兩筆(即彼此一致、無另加之等待), 實際間隔亦不短於它(只斷言下界, 負載只使間隔變長)
            let near = [w1, o1, w2, o2].map((x) => x.gaps.length)
            let asked = [w1, o1, w2, o2].map((x) => x.waits)
            let floor = [w1, o1, w2, o2].map((x) => x.gaps.every((g, i) => g >= Math.min(400 * (i + 1), 15000)))
            assert.strict.deepEqual([near, asked, floor], [[2, 2, 2, 2], [0, 1, 2, 3].map(() => [400, 800]), [true, true, true, true]], `gaps=${JSON.stringify([w1, o1, w2, o2].map((x) => x.gaps))}`)
        }
        finally {
            fs.rmSync(fd, { recursive: true, force: true })
        }
    })

    it('一般資料物件(含巢狀、陣列)經readCallerObj後送出之內容與修前相同: CLI之env、REST三家之body與headers、遞補條目, 且不改動呼叫端物件', async function() {
        //規格: 主控裁示Q7之條件「一般資料物件之語意不得改變」; 帳本R-USERFN-1之readCallerObj(淺層副本、只取自有可列舉屬性, 同修前之物件展開)。本案修前修後皆應為綠
        let meta = { tags: ['a', { b: [1, 2] }], deep: { s: 'x', n: 0, f: false, z: null } }
        let mkBody = () => ({ metadata: meta, temperature: 0.3, list: [{ k: 'v' }] })
        let mkHeaders = () => ({ 'Authorization': 'Bearer from-headers', 'X-Extra': 'e1' })
        let snap = JSON.stringify([mkBody(), mkHeaders()])
        let body = mkBody()
        let headers = mkHeaders()
        let pick = (b) => ({ metadata: b.metadata, temperature: b.temperature, list: b.list })
        let rows = []

        //REST三家(直呼轉接器): 未給key, 故Authorization來自headers
        //(成功之stdout／answers回聲之Authorization已遮蔽為***[2026-11-25 t628], 標頭與本體改讀伺服器端取證通道svr.lastRequest())
        let c = await dispatchApiOpenaiCompat('abc', { baseURL: svr.url, model: 'echo', body, headers })
        let jc = svr.lastRequest()
        rows.push(['compat', c.ok, jc.auth, pick(jc.body)])
        let s = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, model: 'echo', body, headers })
        let js = svr.lastRequest()
        rows.push(['responses', s.ok, js.auth, pick(js.body)])
        let o = await dispatchApiTypesafeSystemone('abc', { baseURL: svr.url, model: 'echo', questions: { q1: { type: 'noul', instructions: 'x?' } }, body, headers })
        let ao = svr.lastRequest()
        rows.push(['systemone', o.ok, ao.auth, pick(ao.body)])

        //遞補條目(條目本身經readCallerObj物化)
        let f = await dispatchAiFallback('abc', { providers: [{ id: 'A', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', body, headers }] })
        let jf = svr.lastRequest()
        rows.push(['fallback', f.ok, jf.auth, pick(jf.body)])

        //CLI四家之env
        let fns = { claude: dispatchClaude, codex: dispatchCodex, opencode: dispatchOpencode, agy: dispatchAntigravity }
        for (let k of Object.keys(fns)) {
            let env = { FAKE_ENV: 'env-v1' }
            let t = await fns[k]('abc', { exe: fakes[k].exe, env })
            rows.push([k, t.ok, JSON.parse(t.stdout).env.FAKE_ENV, JSON.stringify(env)])
        }

        let exp = pick(mkBody())
        let rr = [
            ['compat', true, 'Bearer from-headers', exp],
            ['responses', true, 'Bearer from-headers', exp],
            ['systemone', true, 'Bearer from-headers', exp],
            ['fallback', true, 'Bearer from-headers', exp],
            ...Object.keys(fns).map((k) => [k, true, 'env-v1', '{"FAKE_ENV":"env-v1"}']),
        ]
        assert.strict.deepEqual([rows, JSON.stringify([body, headers])], [rr, snap])
    })

})
