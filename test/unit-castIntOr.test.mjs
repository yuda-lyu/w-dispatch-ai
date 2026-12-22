/* eslint-disable no-new-wrappers */
import assert from 'assert'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


//loadCastIntOr, 動態匯入被測件: 修前此模組不存在時只使本檔之案以斷言紅燈(可逐案統計且有摘要行)
let loadCastIntOr = async () => (await import('../src/castIntOr.mjs')).default

// unit-castIntOr.test.mjs — castIntOr(不是設定鍵之整數純量之單一判定件; 2026-12-22 rd1458併原castPintOr與castCountOr; 帳本R-COUNT-1、R-TIMEOUT-1、G17)
//
// 規格: 帳本G17與dspec〈輸入參數之檢測機制〉§11、K3(非預期之值視為未給用預設)、K4(檢測之值即使用之值)——以wsemi iseint之範圍設定判定
// ({ min: 1 }正整數至MAX_SAFE_INTEGER; { use: 'count', min }次數類min至4294967295), 有效回number, 其餘(Infinity、'0x10'、小數、負數、超過上限、包裝物件、布林、null、未給)回預設, 不夾上限、不報錯。


describe('castIntOr', function() {

    //規格句: 次數類有效(0～4294967295之整數或其十進位數字字串, 不小於min)回該數值(number), 其餘回預設
    it('輸入表(count, min 0): 有效者回number、其餘回預設', async function() {
        let castIntOr = await loadCastIntOr()
        let wrapped = new Number(2)
        let cases = [
            [0, 0], [1, 1], [2, 2], ['2', 2], [' 2 ', 2], ['2e0', 2], ['+2', 2], [4294967295, 4294967295], ['4294967295', 4294967295],
            [4294967296, 'd'], [1e10, 'd'], [Number.MAX_SAFE_INTEGER, 'd'], [Number.MAX_VALUE, 'd'],
            [Infinity, 'd'], ['Infinity', 'd'], [-Infinity, 'd'], [NaN, 'd'], [-1, 'd'], [-0.5, 'd'], [1.5, 'd'], ['1.5', 'd'],
            ['0x10', 'd'], ['0o7', 'd'], ['0b1', 'd'], ['abc', 'd'], ['', 'd'], [' ', 'd'], ['1,000', 'd'],
            [wrapped, 'd'], [true, 'd'], [false, 'd'], [null, 'd'], [undefined, 'd'], [[], 'd'], [[2], 'd'], [{}, 'd'], [5n, 'd'], [() => 2, 'd'],
        ]
        let r = cases.map(([v]) => castIntOr(v, 'd', { use: 'count', min: 0 }))
        assert.strict.deepEqual(r, cases.map(([, want]) => want))
        assert.strict.deepEqual(r.map((x) => typeof x), cases.map(([, want]) => typeof want))
    })

    //規格句(帳本R-COUNT-1): 讀設定鍵之quietReader(…).int與castIntOr同一判定條件(iseint), 逐格同值; 僅-0由rd.int正規化為0
    //(wsemi升版若改變rd.int之判定, 本案使差異現形)
    it('quietReader之rd.int與castIntOr同判定(次數類與正整數, 逐格同值; -0除外)', async function() {
        let castIntOr = await loadCastIntOr()
        let { quietReader } = await import('../src/readOwnOpt.mjs')
        let vals = [0, 1, 2, '2', ' 2 ', '2e0', '+2', 4294967295, '4294967295', 4294967296, 1e10, Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, Infinity, 'Infinity', -Infinity, NaN, -1, -0.5, 1.5, '1.5', '0x10', '0o7', '0b1', 'abc', '', ' ', '1,000', new Number(2), true, false, null, undefined, [], [2], {}, 5n, () => 2]
        for (let spec of [{ use: 'count', min: 0 }, { use: 'count', min: 1 }, { min: 1 }]) {
            let viaReader = vals.map((v) => quietReader({ k: v }).int('k', 'd', spec))
            let viaCast = vals.map((v) => castIntOr(v, 'd', spec))
            assert.strict.deepEqual(viaReader, viaCast)
        }
        assert.strict.deepEqual([Object.is(quietReader({ k: -0 }).int('k', 'd', { use: 'count', min: 0 }), 0), Object.is(castIntOr(-0, 'd', { use: 'count', min: 0 }), -0)], [true, true])
    })

    //規格句(帳本R-TIMEOUT-1): 遞補層期限提示之毫秒鍵為正整數(含可無損轉換之字串), 無效或未給取預設(minAttemptMs 20000、entryTimeoutMs null)
    it('接線: readAttemptHints之minAttemptMs、entryTimeoutMs, 合法值(含數字字串)照用; 無效或未給取20000與null', async function() {
        let { readAttemptHints } = await import('../src/attemptDeadline.mjs')
        let read = (h) => {
            let r = readAttemptHints({ attemptHints: { deadlineAt: 5000, ...h } })
            return [r.deadlineAt, r.minAttemptMs, r.entryTimeoutMs]
        }
        let got = [
            read({ minAttemptMs: 123, entryTimeoutMs: 456 }),
            read({ minAttemptMs: ' 7 ', entryTimeoutMs: '8' }),
            read({ minAttemptMs: 0, entryTimeoutMs: -1 }),
            read({ minAttemptMs: Infinity, entryTimeoutMs: '0x10' }),
            read({}),
            read({ minAttemptMs: 1, entryTimeoutMs: 1 }),
            read({ entryTimeoutMs: 0 }),
        ]
        assert.strict.deepEqual(got, [[5000, 123, 456], [5000, 7, 8], [5000, 20000, null], [5000, 20000, null], [5000, 20000, null], [5000, 1, 1], [5000, 20000, null]])
    })

    it('count且min 1(至少1之次數): 0與負數回預設, 其餘同上; 預設可為任意值(含null、Infinity)', async function() {
        let castIntOr = await loadCastIntOr()
        let spec = { use: 'count', min: 1 }
        let r = [castIntOr(0, 14, spec), castIntOr('0', 14, spec), castIntOr(1, 14, spec), castIntOr('3', 14, spec), castIntOr(undefined, null, spec), castIntOr(Infinity, Infinity, spec), castIntOr(2, 0, spec)]
        assert.strict.deepEqual(r, [14, 14, 1, 3, null, Infinity, 2])
    })

    it('取值即拋錯之物件不throw而回預設(判斷函數只收原始值)', async function() {
        let castIntOr = await loadCastIntOr()
        let bad = {
            valueOf() {
                throw new Error('x')
            },
            toString() {
                throw new Error('x')
            },
        }
        let proxy = new Proxy({}, {})
        let revoked = Proxy.revocable({}, {})
        revoked.revoke()
        let spec = { use: 'count', min: 0 }
        assert.strict.doesNotThrow(() => castIntOr(bad, 7, spec))
        assert.strict.deepEqual([castIntOr(bad, 7, spec), castIntOr(proxy, 7, spec), castIntOr(revoked.proxy, 7, spec)], [7, 7, 7])
    })

    //以下為正整數({ min: 1 })之案
    it('正整數: 有效者轉整數回傳, 無效值回退預設(含null代表不限)', async function() {
        let castIntOr = await loadCastIntOr()
        let p = (v, df) => castIntOr(v, df, { min: 1 })
        assert.strict.deepEqual([p(5000, 300000), p(1, 0), p('123', 0)], [5000, 1, 123])
        assert.strict.deepEqual([null, undefined, 0, -1, 1.5, 'abc', '', {}, [], true].map((v) => p(v, 300000)), new Array(10).fill(300000))
        assert.strict.deepEqual([p(undefined, null), p(-5, null), p(7, null)], [null, null, 7])
    })

    it('正整數可計算範圍(帳本G17、R-TIMEOUT-1): 1～MAX_SAFE_INTEGER之整數與其十進位數字字串有效; Infinity、\'Infinity\'、\'0x10\'、包裝物件、2**53、1e300、BigInt、陣列一律回預設', async function() {
        //規格: opt之毫秒設定以ise*判定「可計算」, Infinity為非預期、改用預設(dspec〈輸入參數之檢測機制〉§11第19～21項); 舊判定之結果: Infinity→1.797e308、'0x10'→16、new Number(5)→5
        let castIntOr = await loadCastIntOr()
        let p = (v) => castIntOr(v, 'd', { min: 1 })
        let wrapped = new Number(5)
        let r = [2147483648, Number.MAX_SAFE_INTEGER, ' 12 ', '1e3', Infinity, 'Infinity', '0x10', wrapped, 2 ** 53, 1e300, 5n, [5], NaN, 40000.5].map(p)
        let rr = [2147483648, Number.MAX_SAFE_INTEGER, 12, 1000, 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd', 'd']
        assert.strict.deepEqual(r, rr)
        assert.strict.deepEqual(typeof p('123'), 'number')
    })

})
