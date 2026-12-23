import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import dispatchClaude from '../src/dispatchClaude.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli, { createUnstartableExe } from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-dispatchClaudeLimit.test.mjs — 訂閱登入之claude因額度用盡而失敗時, dispatchClaude回errorType 'quota'(排程第1467項; Gitea #390)
//
// 規格來源: src/claudeLimitHit.mjs檔頭【判定】與dispatchClaude之@returns; 實遇輸出之欄位: `claude -p --output-format json`週額度用盡時離開碼1,
//   stdout為單一result事件(is_error、api_error_status 429、api_error_origin first_party、api_error usage_limit_reached、api_error_type rate_limit_error〔較舊版無〕、terminal_reason api_error),
//   result文字有「帶日期」與「只有時刻」二形; 本檔依欄位自行組出, session_id等為假值。
// 全部以假CLI驗證, 不呼叫任何AI服務。


let H = 3600000
let MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

//台北為UTC+8且無夏令時間: 由整點毫秒組官方字樣之時刻
let taipei = (ms) => {
    let d = new Date(ms + 8 * H)
    let h = d.getUTCHours()
    return { d, clock: `${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'pm' : 'am'}` }
}
//自現在之整點起n小時
let hourAhead = (n) => Math.floor(Date.now() / H) * H + n * H
let clockText = (ms) => `You've hit your weekly limit · resets ${taipei(ms).clock} (Asia/Taipei)`
let datedText = (ms) => {
    let { d, clock } = taipei(ms)
    return `You've hit your weekly limit · resets ${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${clock} (Asia/Taipei)`
}
let iso = (ms) => new Date(ms).toISOString()

let line = (o) => JSON.stringify(o)
let SID = '00000000-0000-4000-8000-000000000000'
//單一result事件(result欄在長欄位之後, 令stdout前500字元不含官方字樣)
let jsonOut = (text, extra = {}) => line({ type: 'result', subtype: 'success', is_error: true, api_error_status: 429, api_error_origin: 'first_party', api_error: 'usage_limit_reached', api_error_type: 'rate_limit_error', session_id: SID, usage: { note: 'x'.repeat(900) }, terminal_reason: 'api_error', result: text, ...extra })
//stream-json: init事件超過500字元
let init = line({ type: 'system', subtype: 'init', session_id: SID, tools: 'x'.repeat(2000) })
let rl = (status, sec) => line({ type: 'rate_limit_event', rate_limit_info: { status, resetsAt: sec, rateLimitType: 'seven_day', isUsingOverage: false } })


describe('unit-dispatchClaudeLimit', function() {
    cliGuard()

    let fakes = []
    let seq = 0
    //假CLI: 讀完stdin後輸出out(stderr輸出err)並以code結束; hang者輸出後不結束
    let mk = ({ out = '', err = '', code = 1, hang = false } = {}) => {
        seq += 1
        let finish = hang ? 'setInterval(() => {}, 1000)' : `process.exitCode = ${code}`
        let f = createFakeCli(`fake-claude-limit-${seq}`, `
process.stdin.resume()
process.stdin.on('end', () => {
    process.stderr.write(${JSON.stringify(err)})
    process.stdout.write(${JSON.stringify(out)}, () => { ${finish} })
})
`)
        fakes.push(f)
        return f.exe
    }
    let unstartable = null
    let savedKey = null
    before(function() {
        savedKey = process.env.ANTHROPIC_API_KEY
        delete process.env.ANTHROPIC_API_KEY
    })
    beforeEach(function() {
        delete process.env.ANTHROPIC_API_KEY
    })
    after(function() {
        if (savedKey !== undefined) {
            process.env.ANTHROPIC_API_KEY = savedKey
        }
        else {
            delete process.env.ANTHROPIC_API_KEY
        }
        fakes.forEach((f) => f.clean())
        if (unstartable !== null) {
            unstartable.clean()
        }
    })

    let call = (spec, opt = {}) => dispatchClaude('abc', { model: 'sonnet', exe: mk(spec), ...opt })
    //額度用盡之觀察欄位
    let pick = (r) => [r.ok, r.code, r.errorType, r.limitUntil, Object.hasOwn(r, 'failureKind')]

    describe('判為額度用盡', function() {

        it('真實輸出之形(單一result事件; 帶日期與只有時刻二種文字, api_error_type有無): quota、limitUntil、failureDetail, 不帶failureKind; code、error、stdout照舊', async function() {
            let tc = hourAhead(3)
            let td = hourAhead(72)
            let cases = [[clockText(tc), tc, {}], [clockText(tc), tc, { api_error_type: undefined }], [datedText(td), td, {}]]
            for (let [text, ms, extra] of cases) {
                let out = jsonOut(text, extra)
                let r = await call({ out })
                assert.strict.deepEqual(pick(r), [false, 1, 'quota', iso(ms), false])
                assert.strict.equal(r.failureDetail, text)
                assert.strict.equal(r.error.startsWith('Exit code 1'), true)
                assert.strict.equal(out.startsWith(r.stdout.slice(0, 500)) && !r.stdout.includes('hit your'), true, 'stdout前500字元不含官方字樣且未被改寫')
            }
        })

        it('stream-json之rate_limit_event rejected: limitUntil取resetsAt', async function() {
            let ms = hourAhead(30)
            let r = await call({ out: [init, rl('rejected', ms / 1000), jsonOut('You\'ve hit your weekly limit', { api_error: undefined })].join('\n') })
            assert.strict.deepEqual(pick(r), [false, 1, 'quota', iso(ms), false])
            assert.strict.equal(r.failureDetail, 'rate_limit_event status rejected (seven_day)')
        })

        it('result事件無api_error欄位而文字合官方字樣', async function() {
            let ms = hourAhead(3)
            let r = await call({ out: [init, jsonOut(clockText(ms), { api_error: undefined })].join('\n') })
            assert.strict.deepEqual(pick(r), [false, 1, 'quota', iso(ms), false])
        })

        it('純文字輸出(stdout或只有stderr)', async function() {
            let ms = hourAhead(3)
            let r1 = await call({ out: `${clockText(ms)}\n` })
            let r2 = await call({ err: `${clockText(ms)}\n` })
            assert.strict.deepEqual([pick(r1), pick(r2)], [[false, 1, 'quota', iso(ms), false], [false, 1, 'quota', iso(ms), false]])
        })

        it('重置時刻解析不到者仍為quota, 不帶limitUntil', async function() {
            let r = await call({ out: jsonOut('You\'ve hit your weekly limit · resets soon') })
            assert.strict.deepEqual([r.errorType, Object.hasOwn(r, 'limitUntil'), r.failureDetail], ['quota', false, 'You\'ve hit your weekly limit · resets soon'])
        })

        //規格(dispatchClaude): failureDetail為單列(空白併一)、至多400字元(含收尾之…)
        it('failureDetail: 換行與連續空白併為一格; 逾400字元者截斷為400字元(含…)', async function() {
            let head = 'You\'ve hit your weekly limit · resets 7am (Asia/Taipei)'
            let r = await call({ out: jsonOut(`${head}\n\n  ${'y'.repeat(600)}`) })
            assert.strict.equal(r.failureDetail, `${head} ${'y'.repeat(399 - head.length - 1)}…`)
            assert.strict.equal(r.failureDetail.length, 400)
        })

        it('呼叫端之onStdout、onStderr照收全部輸出', async function() {
            let out = [init, jsonOut(clockText(hourAhead(3)))].join('\n')
            let got = { out: '', err: '' }
            let r = await call({ out, err: 'some warning\n' }, {
                onStdout: (c) => {
                    got.out += c
                },
                onStderr: (c) => {
                    got.err += c
                },
            })
            assert.strict.deepEqual([r.errorType, got], ['quota', { out, err: 'some warning\n' }])
        })

        it('以env明示移除或置空繼承之ANTHROPIC_API_KEY者屬訂閱路徑', async function() {
            process.env.ANTHROPIC_API_KEY = 'fake-inherited-key-000000'
            let out = jsonOut(clockText(hourAhead(3)))
            let r1 = await call({ out }, { env: { ANTHROPIC_API_KEY: undefined } })
            let r2 = await call({ out }, { env: { ANTHROPIC_API_KEY: '' } })
            assert.strict.deepEqual([r1.errorType, r2.errorType], ['quota', 'quota'])
        })
    })

    describe('不改標', function() {

        it('api_error為其他值而內文含官方字樣者仍為exec, 不帶limitUntil與failureDetail', async function() {
            let r = await call({ out: jsonOut(clockText(hourAhead(3)), { api_error: 'overloaded', api_error_status: 529 }) })
            assert.strict.deepEqual([r.errorType, Object.hasOwn(r, 'limitUntil'), Object.hasOwn(r, 'failureDetail')], ['exec', false, false])
        })

        it('先被拒後又放行、或只有工具輸出含字樣而因他故失敗者仍為exec', async function() {
            let sec = hourAhead(3) / 1000
            let tool = line({ type: 'user', message: { content: [{ type: 'tool_result', content: clockText(hourAhead(3)) }] } })
            let r1 = await call({ out: [init, rl('rejected', sec), rl('allowed', sec), jsonOut('API Error: 500', { api_error: undefined })].join('\n') })
            let r2 = await call({ out: [init, tool, jsonOut('API Error: 500', { api_error: undefined })].join('\n') })
            assert.strict.deepEqual([r1.errorType, r2.errorType], ['exec', 'exec'])
        })

        it('成功(離開碼0)即使內文為官方字樣亦照舊', async function() {
            let r = await call({ out: jsonOut(clockText(hourAhead(3))), code: 0 })
            assert.strict.deepEqual([r.ok, Object.hasOwn(r, 'errorType'), Object.hasOwn(r, 'limitUntil'), Object.hasOwn(r, 'failureDetail')], [true, false, false, false])
        })

        it('validation、timeout、spawn照舊', async function() {
            let out = jsonOut(clockText(hourAhead(3)))
            let r1 = await call({ out, code: 0 }, { validate: () => false })
            let r2 = await call({ out, hang: true }, { timeoutMs: 5000 })
            unstartable = createUnstartableExe('fake-claude-limit-unstartable')
            let r3 = await dispatchClaude('abc', { model: 'sonnet', exe: unstartable.exe })
            assert.strict.deepEqual([r1.errorType, r2.errorType, r3.errorType], ['validation', 'timeout', 'spawn'])
            assert.strict.deepEqual([r1, r2, r3].map((r) => Object.hasOwn(r, 'limitUntil')), [false, false, false])
        })

        it('金鑰計費(key、env.ANTHROPIC_API_KEY、繼承之ANTHROPIC_API_KEY含過短者)照舊為exec', async function() {
            let out = jsonOut(clockText(hourAhead(3)))
            let k = 'sk-ant-api03-test-only-000000000000'
            let r1 = await call({ out }, { key: k, crossCheck: false })
            let r2 = await call({ out }, { env: { ANTHROPIC_API_KEY: k }, crossCheck: false })
            process.env.ANTHROPIC_API_KEY = 'fake-inherited-key-000000'
            let r3 = await call({ out })
            process.env.ANTHROPIC_API_KEY = 'abc' //短於遮蔽下限: 仍是以金鑰計費
            let r4 = await call({ out })
            assert.strict.deepEqual([r1, r2, r3, r4].map((r) => [r.errorType, Object.hasOwn(r, 'limitUntil')]), [['exec', false], ['exec', false], ['exec', false], ['exec', false]])
        })
    })

    describe('遞補層', function() {

        let memStore = () => {
            let state = null
            return {
                get: () => state,
                set: (s) => {
                    state = JSON.parse(JSON.stringify(s))
                },
                read: () => state,
            }
        }
        //守門之用量查詢以替身代之(不查真實帳號); 快取state每次獨立: 預設為行程內共用(平行模式下同一worker之後續測試檔亦共用), 本檔之快取不得流出
        let run = (limExe, okExe, store, extra = {}) => dispatchAiFallback('abc', {
            providers: [{ id: 'claude:lim', kind: 'claude', model: 'sonnet', exe: limExe }, { id: 'claude:ok', kind: 'claude', model: 'sonnet', exe: okExe }],
            store,
            cooldownMs: 600000,
            quotaGate: { readers: { claude: async () => ({ ok: true, windows: [] }) }, state: createQuotaGateState() },
            ...extra,
        })

        //已入額度帳者不再經持久連敗寫條目冷卻(門檻1: 一次即達); 無法入帳者照舊計連敗(與改標前之'exec'相同)
        it('limitUntil可得: coolAfterFails已達門檻亦不計連敗、不寫條目冷卻; 不可得者照舊計連敗', async function() {
            let ok = mk({ out: 'fine', code: 0 })
            let s1 = memStore()
            await run(mk({ out: jsonOut(datedText(hourAhead(30))) }), ok, s1, { coolAfterFails: 1 })
            let st1 = s1.read()
            assert.strict.deepEqual([Object.keys(st1.quota || {}), Object.keys(st1.cooling || {}), Object.keys(st1.failStreak || {})], [['entry:claude:lim'], [], []])
            let s2 = memStore()
            await run(mk({ out: jsonOut('You\'ve hit your weekly limit · resets soon') }), ok, s2, { coolAfterFails: 1 })
            let st2 = s2.read()
            assert.strict.deepEqual([Object.keys(st2.quota || {}), st2.cooling['claude:lim'].reason, st2.failStreak['claude:lim'].k], [[], 'streak', 1])
        })

        //不計連敗者限「errorType 'quota'且已入帳」; 其他型別之失敗經呼叫端quotaUntilOf入帳者照舊計
        it('已入帳但errorType非quota者(quotaUntilOf判定之一般失敗)照舊計持久連敗', async function() {
            let store = memStore()
            await run(mk({ out: jsonOut('API Error: 500', { api_error: undefined }) }), mk({ out: 'fine', code: 0 }), store, { coolAfterFails: 1, quotaUntilOf: (r) => (r.errorType === 'exec' ? iso(hourAhead(30)) : null) })
            let st = store.read()
            assert.strict.deepEqual([Object.keys(st.quota || {}), st.failStreak['claude:lim'].k, st.cooling['claude:lim'].reason], [['entry:claude:lim'], 1, 'streak'])
        })

        it('limitUntil可得: 入額度帳entry:<id>、不寫條目冷卻, 下一次呼叫於重置前略過該條目', async function() {
            let ms = hourAhead(30)
            let lim = mk({ out: jsonOut(datedText(ms)) })
            let ok = mk({ out: 'fine', code: 0 })
            let store = memStore()
            let r1 = await run(lim, ok, store)
            assert.strict.deepEqual([r1.ok, r1.providerId, r1.tried[0].errorType], [true, 'claude:ok', 'quota'])
            let q = store.read().quota['entry:claude:lim']
            assert.strict.deepEqual([q.until, q.source, Object.keys(store.read().cooling || {})], [iso(ms), 'limit-text', []])
            let r2 = await run(lim, ok, store)
            assert.strict.deepEqual([r2.providerId, r2.tried[0].providerId, r2.tried[0].outcome], ['claude:ok', 'claude:lim', 'quota-skip'])
        })

        it('limitUntil不可得: 不入帳、不寫條目冷卻, 下一次呼叫仍嘗試該條目', async function() {
            let lim = mk({ out: jsonOut('You\'ve hit your weekly limit · resets soon') })
            let ok = mk({ out: 'fine', code: 0 })
            let store = memStore()
            await run(lim, ok, store)
            let st = store.read() || {}
            assert.strict.deepEqual([Object.keys(st.quota || {}), Object.keys(st.cooling || {})], [[], []])
            let r2 = await run(lim, ok, store)
            assert.strict.deepEqual([r2.tried[0].providerId, r2.tried[0].errorType], ['claude:lim', 'quota'])
        })
    })
})
