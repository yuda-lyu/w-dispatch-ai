import assert from 'assert'
import claudeLimitUntilOf from '../src/claudeLimitUntil.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-claudeLimitClockOnly.test.mjs — 只有時刻、沒有日期之官方額度訊息(排程第1467項; Gitea #390)
//
// 規格來源: src/claudeLimitUntil.mjs檔頭【只有時刻之形】: 重置在24小時內時官方訊息只載時刻; 取該時區之牆上時刻中晚於現在之最近一次;
//   所載時刻剛過(10分鐘內)者回null、不推到隔日; 夏令空窗與無效時區回null。
// 全部以固定之now驗證, 不讀系統時間、不發出任何請求。


let text = (clock, tz = 'Asia/Taipei') => `You've hit your weekly limit · resets ${clock} (${tz})`
let at = (y, mo, d, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h, mi)
let iso = (ms) => new Date(ms).toISOString()
let run = (clock, now, tz, opt) => claudeLimitUntilOf(text(clock, tz), now, opt)


describe('unit-claudeLimitClockOnly', function() {

    it('當日稍後: 取當日之該時刻; 時刻形式h(am|pm)與h:mm(am|pm)皆認', function() {
        let now = at(2026, 12, 1) //台北08:00
        assert.strict.deepEqual([run('5pm', now), run('5:45pm', now), run('12pm', now)], [iso(at(2026, 12, 1, 9)), iso(at(2026, 12, 1, 9, 45)), iso(at(2026, 12, 1, 4))])
    })

    it('當日已過逾10分鐘: 取隔日之該時刻(含12am)', function() {
        let now = at(2026, 12, 1) //台北08:00
        assert.strict.deepEqual([run('7am', now), run('7:30am', now), run('12am', now)], [iso(at(2026, 12, 1, 23)), iso(at(2026, 12, 1, 23, 30)), iso(at(2026, 12, 1, 16))])
    })

    it('實遇之形: 台北03:00讀到resets 7am, 取當日07:00', function() {
        assert.strict.equal(run('7am', at(2026, 12, 2, 19)), iso(at(2026, 12, 2, 23)))
    })

    it('所載時刻剛過(10分鐘內, 含恰為現在與恰10分鐘): 回null, 不推到隔日; 11分鐘前者取隔日', function() {
        let target = at(2026, 11, 30, 23) //台北12/1 07:00
        assert.strict.deepEqual([0, 5, 10].map((m) => run('7am', target + m * 60000)), [null, null, null])
        assert.strict.equal(run('7am', target + 11 * 60000), iso(target + 86400000))
        assert.strict.equal(run('7am', target + 10 * 60000 + 1), iso(target + 86400000)) //逾10分鐘1毫秒即不在範圍內
    })

    it('分之上界: 59分有效, 60分回null', function() {
        let now = at(2026, 11, 30, 20) //台北12/1 04:00
        assert.strict.deepEqual([run('7:59am', now), run('7:60am', now)], [iso(at(2026, 11, 30, 23, 59)), null])
    })

    it('次日超出可表示之年份(9999之後)回null', function() {
        assert.strict.equal(run('9am', Date.UTC(9999, 11, 31, 10), 'UTC'), null)
    })

    it('跨午夜: 昨日23:58剛過者回null, 昨日23:40(逾10分鐘)者取今日23:40', function() {
        let now = at(2026, 12, 1, 16, 5) //台北12/2 00:05
        assert.strict.deepEqual([run('11:58pm', now), run('11:40pm', now)], [null, iso(at(2026, 12, 2, 15, 40))])
    })

    it('跨夏令切換日: 隔日之時刻依當日之UTC偏移換算', function() {
        //紐約2026-03-08 02:00撥快; 3/7 15:00(EST)讀到resets 9am → 3/8 09:00(EDT)=13:00Z
        assert.strict.equal(run('9am', at(2026, 3, 7, 20), 'America/New_York'), iso(at(2026, 3, 8, 13)))
    })

    it('夏令空窗: 所載時刻當日不存在且在未來者回null; 空窗已過者取隔日', function() {
        assert.strict.equal(run('2:30am', at(2026, 3, 8, 5), 'America/New_York'), null)
        assert.strict.equal(run('2:30am', at(2026, 3, 8, 12), 'America/New_York'), iso(at(2026, 3, 9, 6, 30)))
    })

    it('夏令重疊: 依既有規則取其一(美洲取較早之時刻)', function() {
        //紐約2026-11-01 02:00撥慢; 00:00(EDT)讀到resets 1:30am → 01:30(EDT)=05:30Z
        assert.strict.equal(run('1:30am', at(2026, 11, 1, 4), 'America/New_York'), iso(at(2026, 11, 1, 5, 30)))
    })

    it('無效時區、超出範圍之時分、無時區、無效now回null', function() {
        let now = at(2026, 12, 1)
        let r = [
            run('7am', now, 'Mars/Olympus'),
            run('13pm', now),
            run('7:75am', now),
            claudeLimitUntilOf('You\'ve hit your weekly limit · resets 7am', now),
            run('7am', NaN),
            run('7am', null),
        ]
        assert.strict.deepEqual(r, [null, null, null, null, null, null])
    })

    it('capMs截斷沿用既有規則', function() {
        let now = at(2026, 12, 1)
        assert.strict.equal(run('5pm', now, 'Asia/Taipei', { capMs: 3600000 }), iso(now + 3600000))
    })
})
