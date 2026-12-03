# 規則帳本:測試衛生——全套不對外發請求、守門案不隨本機負載(R-TESTHYG-1、R-TESTHYG-2)

本檔自 2026-12-04(排程第 846 項補輪)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

## R-TESTHYG-1 `npm test` 不對外部端點發請求

1. **規則**:①`test/` 下每個 `*.test.mjs` 於匯入區接上外連守門:`import netGuard from './tools/netGuardForTest.mjs'` 與頂層 `netGuard()`(守門攔 `net.Socket.prototype.connect`,非迴環連線不解析、不送出,記當時測試名,於該檔收尾失敗);②會走到官方端點之路徑一律注入替身(假 `fetch`、`quotaGate.usage` 假讀者、迴環假服務),不得以假金鑰打真端點;③比對上游當日資料之連網守門(`api-providersOpencodeGo`、`api-providersConsoleEndpoint`、`api-providersOpencodeFree`)只在 `WDA_ONLINE_TESTS=1` 時執行,並以 `netGuard({ allow })` 只放行所需主機;④起真實 CLI 之子行程(守門管不到)須自行守:關閉其型錄抓取與自動更新,並以記錄用代理驗收到 0 個請求(`api-opencodeOutputCap`).
2. **盤點**:`test/unit-netGuard.test.mjs`(S1 全部測試檔已接線;S2 攔截與迴環放行、違規使整檔失敗〔子行程夾具 `test/tools/netGuardFixtureForTest.mjs`〕;S3 連網守門以環境變數開啟).匯入區之判定在 `test/tools/importHeaderForTest.mjs`(只認檔首連續之 import,字串樣板內之 import 不算).
3. **盲點**:子行程(含非 node 之 CLI)、直接 `dns.lookup`、UDP 不在守門內;新增起真實 CLI 之測試須依④自守.
4. **實證**(2026-12-04,補輪前):未接守門前全套嘗試對外者——`unit-dispatchClaudeKey` R07(Anthropic `/v1/messages`)、`unit-providersOpencodeGoEntries` G1 兩案(Go 用量端點)、兩個連網守門(`opencode.ai`)、`api-opencodeOutputCap` 與 `api-providersOpencodeFree` 之 opencode 子行程(`models.opencode.ai`).`opencode run` 設 `OPENCODE_DISABLE_MODELS_FETCH=1`、`OPENCODE_DISABLE_AUTOUPDATE=1` 後嘗試 0 次(opencode 1.19.6).

## R-TESTHYG-2 守門類測試不隨本機實際負載而變;須用真實環境者寫明前提並明確略過

1. **規則**:能注入時鐘或取樣來源者注入;`spawnGate: true`(無法帶注入鍵)於獨立子行程替換取樣來源;真實 `tasklist`／`ps`／取樣之整合案寫明前提(指令存在且於產品探針逾時內回應),前提不成立時 `this.skip()` 並印原因——不加長等待、不重試.
2. **站點**:`unit-cliSpawnGateAdapters`(`true` 另案,`test/tools/spawnGateTrueRunnerForTest.mjs`;無效值清單不含 `true`)、`unit-cliSpawnGateMinGap`「不計入timeoutMs」(守門假時鐘＋真實子進程)、`api-cliSpawnGateReal`(前提略過).
3. **成因**(2026-12-04):`spawnGate: true` 取預設 CPU／RAM 門檻而讀本機實況;原 700 ms 之 `timeoutMs` 短於高負載下假 CLI 耗時;`tasklist` 逾探針 8 秒被終止(訊息恰為 `Command failed: tasklist …`、無 stderr).以注入替身決定性重現:改前三案皆紅,改後通過或略過.
