// netGuardFixtureForTest.mjs — 供unit-netGuard以子行程執行之夾具: 一個吞掉錯誤的非迴環請求, 驗守門於收尾仍使整檔失敗。
// 目標為保留位址192.0.2.9(TEST-NET-1), 守門失效時亦到不了任何真實主機。
import netGuard from './netGuardForTest.mjs'

netGuard()


describe('netGuard夾具', function() {

    this.timeout(30000) //子行程之mocha未帶--timeout(預設2000毫秒), 負載下首次fetch之初始化可能超過

    it('吞掉錯誤之非迴環請求', async function() {
        await fetch('http://192.0.2.9/', { signal: AbortSignal.timeout(5000) }).catch(() => {})
    })

})
