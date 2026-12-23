import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import { coolEntry, coolingOf, sweepCooling, coolCfgOf } from '../src/cooling.mjs'

netGuard()


// unit-coolNumKinds — 冷卻紀錄與現在時刻之數值判定: 只認有限數值, 數字字串、NaN、Infinity不採用
// (2026-12-23 da1472b; 帳本 sgud/rule/rulebook_cooling.md R-COOL-2、sgud/rule/rulebook_wsemiswap.md)
//   A 紀錄之時刻(新格式之at、舊格式之數字)不是正有限數值者, 視為畸形(coolingOf回null)。
//   B opt.now(值或函數之回傳)不是有限數值者改用Date.now, 不以之為時刻。
//   C 掃表時連敗紀錄之k須為正整數、at須為有限數值, 不合者刪除並回報有改動。


//BAD_TIMES, 不得當成時刻之值
let BAD_TIMES = [['數字字串', '5000'], ['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity], ['布林', true], ['空字串', '']]


describe('unit-coolNumKinds', function() {

    it('紀錄之時刻只認正有限數值: 其餘(含0與負數)回null; 正數照讀', function() {
        let of = (rec) => coolingOf({ cooling: { a: rec } }, 'a', { now: 9000 })
        let bad = [...BAD_TIMES, ['0', 0], ['負數', -5]]
        assert.strict.deepEqual(bad.map(([name, v]) => [name, of({ at: v, n: 1, reason: 'quota' }), of(v)]), bad.map(([name]) => [name, null, null]))
        assert.strict.deepEqual([of({ at: 5000, n: 2, reason: 'quota' }), of(5000)], [{ at: 5000, n: 2, reason: 'quota' }, { at: 5000, n: 1, reason: 'timeout' }])
        assert.strict.deepEqual([of({ at: 1, n: 1, reason: 'quota' }), of(1)], [{ at: 1, n: 1, reason: 'quota' }, { at: 1, n: 1, reason: 'timeout' }]) //下界: 1毫秒仍為正數
    })

    it('opt.now只認有限數值: 其餘(值或函數之回傳)改用Date.now', function() {
        let atOf = (now) => coolEntry({ cooling: {} }, 'a', { cooldownMs: 1000, now }).at
        let r = BAD_TIMES.map(([name, v]) => {
            let t0 = Date.now()
            let ats = [atOf(v), atOf(() => v)]
            let t1 = Date.now()
            return [name, ats.map((at) => typeof at === 'number' && at >= t0 && at <= t1)]
        })
        assert.strict.deepEqual(r, BAD_TIMES.map(([name]) => [name, [true, true]]))
        assert.strict.deepEqual([atOf(7000), atOf(() => 8000)], [7000, 8000])
    })

    it('掃表: 連敗紀錄之k須為正整數、at須為有限數值, 不合者刪除並回true; 皆合者不動並回false', function() {
        let cfg = coolCfgOf({ cooldownMs: 1000 })
        let good = { g1: { k: 1, at: 5 }, g2: { k: 3, at: 7000 } }
        let bad = [...BAD_TIMES.map(([, v]) => ({ k: 1, at: v })), { k: 0, at: 5 }, { k: 1.5, at: 5 }, { k: '2', at: 5 }, { at: 5 }, { k: 2 }, 5, null]
        let r = bad.map((s) => {
            let st = { cooling: {}, failStreak: { ...good, x: s } }
            return [sweepCooling(st, cfg, 9000), st.failStreak]
        })
        assert.strict.deepEqual(r, bad.map(() => [true, good]))
        let st = { cooling: {}, failStreak: { ...good } }
        assert.strict.deepEqual([sweepCooling(st, cfg, 9000), st.failStreak], [false, good])
    })

})
