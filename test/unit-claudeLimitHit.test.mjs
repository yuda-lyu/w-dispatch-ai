import assert from 'assert'
import claudeLimitHitOf from '../src/claudeLimitHit.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-claudeLimitHit.test.mjs — claude失敗輸出之「訂閱額度用盡」判定(排程第1467項; Gitea #390)
//
// 規格來源: src/claudeLimitHit.mjs檔頭【判定】之①～④(依序, 先中先回)與「是否為額度用盡」和「重置時刻是否解析得到」分開判定。
// 全部以固定之now驗證; 事件之session_id等識別資料為假值。


let T = Date.UTC(2026, 11, 2, 19) //台北12/3 03:00
let H = 3600000
let D = 24 * H
let iso = (ms) => new Date(ms).toISOString()
let DATED = 'You\'ve hit your weekly limit · resets Dec 7, 5pm (Asia/Taipei)'
let CLOCK = 'You\'ve hit your weekly limit · resets 7am (Asia/Taipei)'
let DATED_UNTIL = '2026-12-07T09:00:00.000Z'
let CLOCK_UNTIL = '2026-12-02T23:00:00.000Z'

let line = (o) => JSON.stringify(o)
let init = line({ type: 'system', subtype: 'init', session_id: '00000000-0000-4000-8000-000000000000' })
let rl = (status, sec, extra = {}) => line({ type: 'rate_limit_event', rate_limit_info: { status, resetsAt: sec, rateLimitType: 'seven_day', isUsingOverage: false, ...extra } })
let result = (text, extra = {}) => line({ type: 'result', subtype: 'success', is_error: true, result: text, ...extra })
let ULR = { api_error: 'usage_limit_reached' }
let sec = (ms) => ms / 1000
let hit = (out, err = '') => claudeLimitHitOf(out, err, T)


describe('unit-claudeLimitHit', function() {

    describe('①最後一則rate_limit_event為rejected', function() {

        it('判為用盡, 重置時刻取resetsAt(秒), 優先於result文字', function() {
            let out = [init, rl('allowed_warning', sec(T + D)), rl('rejected', sec(T + 5 * H)), result(DATED, ULR)].join('\n')
            assert.strict.deepEqual(hit(out), { until: iso(T + 5 * H), detail: 'rate_limit_event status rejected (seven_day)' })
        })

        it('resetsAt缺漏、非數字、已過者由result文字解析; 文字亦無法解析者仍判用盡而until為null', function() {
            let r = [undefined, 'soon', sec(T) - 1, sec(T)].map((v) => hit([rl('rejected', v), result(DATED, ULR)].join('\n')).until) //恰為現在亦屬已過
            assert.strict.deepEqual(r, [DATED_UNTIL, DATED_UNTIL, DATED_UNTIL, DATED_UNTIL])
            assert.strict.deepEqual(hit(rl('rejected', undefined)), { until: null, detail: 'rate_limit_event status rejected (seven_day)' })
        })

        it('resetsAt逾8天者截斷為8天', function() {
            assert.strict.equal(hit(rl('rejected', sec(T + 30 * D))).until, iso(T + 8 * D))
        })

        it('先被拒後又放行、isUsingOverage為true、allowed者不由本列判定', function() {
            let r = [
                [rl('rejected', sec(T + H)), rl('allowed', sec(T + H)), result('API Error: 500')],
                [rl('rejected', sec(T + H), { isUsingOverage: true }), result('API Error: 500')],
                [rl('allowed', sec(T + H)), result('API Error: 500')],
            ].map((x) => hit(x.join('\n')))
            assert.strict.deepEqual(r, [null, null, null])
        })
    })

    describe('②result事件is_error且api_error為usage_limit_reached', function() {

        it('真實輸出之兩種文字形式皆判為用盡並解析重置時刻', function() {
            let fields = { api_error_status: 429, api_error_origin: 'first_party', ...ULR, api_error_type: 'rate_limit_error', terminal_reason: 'api_error' }
            assert.strict.deepEqual(hit(result(DATED, fields)), { until: DATED_UNTIL, detail: DATED })
            assert.strict.deepEqual(hit(result(CLOCK, fields)), { until: CLOCK_UNTIL, detail: CLOCK })
        })

        it('文字無法解析(或非字串)者仍判用盡, until為null', function() {
            assert.strict.deepEqual(hit(result('You\'ve hit your weekly limit · resets soon', ULR)), { until: null, detail: 'You\'ve hit your weekly limit · resets soon' })
            assert.strict.deepEqual(hit(result(undefined, ULR)), { until: null, detail: 'result is_error with api_error usage_limit_reached' })
        })

        it('is_error非true者不算; 只看最後一則result', function() {
            assert.strict.equal(hit(result(DATED, { ...ULR, is_error: false })), null)
            assert.strict.equal(hit([result(DATED, ULR), result('API Error: 500')].join('\n')), null)
        })

        it('api_error為其他值而內文含官方字樣者不算', function() {
            let r = [{ api_error: 'overloaded' }, { api_error: '' }].map((x) => hit(result(DATED, x)))
            assert.strict.deepEqual(r, [null, null])
        })
    })

    describe('③result事件無api_error欄位而文字合官方字樣', function() {

        it('判為用盡; api_error為null者視同無欄位', function() {
            assert.strict.deepEqual(hit(result(DATED)), { until: DATED_UNTIL, detail: DATED })
            assert.strict.deepEqual(hit(result(CLOCK, { api_error: null })), { until: CLOCK_UNTIL, detail: CLOCK })
        })

        it('文字不合官方字樣者不算; 有JSON事件時不以全文比對(工具輸出內之字樣不算)', function() {
            let tool = line({ type: 'user', message: { content: [{ type: 'tool_result', content: DATED }] } })
            assert.strict.equal(hit(result('API Error: 500')), null)
            assert.strict.equal(hit([tool, result('API Error: 500')].join('\n')), null)
            assert.strict.equal(hit([tool, init].join('\n'), DATED), null) //stderr亦同: 有事件即不比全文
        })
    })

    describe('④沒有任何頂層JSON事件而全文合官方字樣', function() {

        it('stdout或stderr之純文字皆認, detail為命中之列', function() {
            assert.strict.deepEqual(hit(`preamble\n${DATED}\n`), { until: DATED_UNTIL, detail: DATED })
            assert.strict.deepEqual(hit('', CLOCK), { until: CLOCK_UNTIL, detail: CLOCK })
            assert.strict.deepEqual(hit('Error: exit status 1', CLOCK), { until: CLOCK_UNTIL, detail: CLOCK }) //stdout未以換行結尾亦不與stderr併為一列
        })

        it('重置時刻無法解析者仍判用盡', function() {
            assert.strict.deepEqual(hit('You\'ve hit your weekly limit · resets soon'), { until: null, detail: 'You\'ve hit your weekly limit · resets soon' })
        })

        it('一般失敗、空輸出與非字串不算; 無type欄位之JSON列不算事件', function() {
            let r = [hit('Not logged in'), hit(''), claudeLimitHitOf(null, null, T), claudeLimitHitOf(undefined, undefined, T)]
            assert.strict.deepEqual(r, [null, null, null, null])
            assert.strict.deepEqual(hit(`{"note":"x"}\n${DATED}`), { until: DATED_UNTIL, detail: DATED })
        })
    })

    describe('輸出之形', function() {

        it('尾段記錄所留之殘段首列不影響判定', function() {
            assert.strict.equal(hit(`{"type":"assis\n${rl('rejected', sec(T + H))}`).until, iso(T + H))
            assert.strict.equal(hit(`tail"}\n${result(DATED, ULR)}`).until, DATED_UNTIL)
        })

        it('多次嘗試(每次以init起頭)只看最後一次', function() {
            let first = [init, rl('rejected', sec(T + H)), result(DATED, ULR)]
            let last = [init, result(DATED, { api_error: 'overloaded' })]
            assert.strict.equal(hit([...first, ...last].join('\n')), null)
            assert.strict.equal(hit([...last, ...first].join('\n')).until, iso(T + H))
        })

        it('嘗試之分界只認system/init: 其他system事件不切分; 前一次嘗試只有一則事件亦照切', function() {
            let sys = line({ type: 'system', subtype: 'compact_boundary' })
            let failed = result(DATED, { api_error: 'overloaded' })
            assert.strict.equal(hit([init, rl('rejected', sec(T + H)), sys, failed].join('\n')).until, iso(T + H))
            assert.strict.equal(hit([rl('rejected', sec(T + H)), init, failed].join('\n')), null)
        })

        it('單列JSON陣列(--output-format json加--verbose)之元素視為事件', function() {
            let arr = (x) => JSON.stringify([JSON.parse(init), JSON.parse(x)])
            assert.strict.equal(hit(arr(result(DATED, { api_error: 'overloaded' }))), null)
            assert.strict.deepEqual(hit(arr(result(DATED, ULR))), { until: DATED_UNTIL, detail: DATED })
        })
    })
})
