# 規則帳本:測試衛生——全套不對外發請求、守門案與計時型案不隨本機負載、時刻夾具不隨執行時刻(R-TESTHYG-1～4)

本檔自 2026-12-04(排程第 846 項補輪)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

## R-TESTHYG-1 `npm test` 不對外部端點發請求

1. **規則**:①`test/` 下每個 `*.test.mjs` 於匯入區接上外連守門:`import netGuard from './tools/netGuardForTest.mjs'` 與頂層 `netGuard()`(守門攔 `net.Socket.prototype.connect`,非迴環連線不解析、不送出,記當時測試名,於該檔收尾失敗);②會走到官方端點之路徑一律注入替身(假 `fetch`、`quotaGate.usage` 假讀者、迴環假服務),不得以假金鑰打真端點;③比對上游當日資料之連網守門(`api-providersOpencodeGo`、`api-providersConsoleEndpoint`、`api-providersOpencodeFree`)只在 `WDA_ONLINE_TESTS=1` 時執行,並以 `netGuard({ allow })` 只放行所需主機;④起真實 CLI 之子行程(守門管不到)須自行守:關閉其型錄抓取與自動更新,並以記錄用代理驗收到 0 個請求(`api-opencodeOutputCap`);⑤**`netGuardForTest.mjs` 須為每個測試檔之第一個 import**(2026-12-23 da1472b):匯入當下即把 `HOME`、`USERPROFILE`、`CODEX_HOME`、`CLAUDE_CONFIG_DIR`、`XDG_CONFIG_HOME`、`XDG_DATA_HOME`、`APPDATA`、`LOCALAPPDATA` 指到該行程自建之空夾(`test/_tmp/guard-home-<pid>/`,行程結束即刪),使參數寫錯或變異令選項失效時落到空夾,而不是本機之真實憑證與設定.臨時探測腳本亦須先匯入同一守門.
2. **盤點**:`test/unit-netGuard.test.mjs`(S1 全部測試檔已接線;S2 攔截與迴環放行、違規使整檔失敗〔子行程夾具 `test/tools/netGuardFixtureForTest.mjs`〕;S3 連網守門以環境變數開啟;S4 家目錄隔離:8 個變數皆在空夾、不傳 `homeDir`／`env` 呼叫額度讀者回 `notfound` 且請求 0、子行程 0,拿掉守門之對照只以 `fs` 替身記錄將要讀取之路徑〔夾具 `test/tools/homeGuardProbeForTest.mjs`〕;S5 整機負載之固定讀數與 `withOsLoad`,規則見 R-TESTHYG-2).第一個 import 之檢查附自測.匯入區之判定在 `test/tools/importHeaderForTest.mjs`(只認檔首連續之 import,字串樣板內之 import 不算).
3. **盲點**:子行程(含非 node 之 CLI)、直接 `dns.lookup`、UDP 不在守門內;新增起真實 CLI 之測試須依④自守.
4. **實證**(2026-12-04,補輪前):未接守門前全套嘗試對外者——`unit-dispatchClaudeKey` R07(Anthropic `/v1/messages`)、`unit-providersOpencodeGoEntries` G1 兩案(Go 用量端點)、兩個連網守門(`opencode.ai`)、`api-opencodeOutputCap` 與 `api-providersOpencodeFree` 之 opencode 子行程(`models.opencode.ai`).`opencode run` 設 `OPENCODE_DISABLE_MODELS_FETCH=1`、`OPENCODE_DISABLE_AUTOUPDATE=1` 後嘗試 0 次(opencode 1.19.6).

## R-TESTHYG-2 守門類測試不隨本機實際負載而變;須用真實環境者寫明前提並明確略過

1. **規則**:能注入時鐘或取樣來源者注入;`spawnGate: true`(無法帶注入鍵)於獨立子行程替換取樣來源;真實 `tasklist`／`ps`／取樣之整合案寫明前提(指令存在且於產品探針逾時內回應),前提不成立時 `this.skip()` 並印原因——不加長等待、不重試.**整機負載之讀數由守門模組固定**(2026-12-23 da1472c):`netGuardForTest.mjs` 匯入當下即把 `os.cpus`、`os.freemem` 換成固定讀數之替身(CPU 10%、RAM 已用 30%、64 核;`os.totalmem` 照舊;只及本行程,不及子行程),故不給 `opt` 而走 opencode 預設守門之案不隨整機負載等待;要驗「負載高即等待、低即放行」者以 `withOsLoad({ cpu, ram }, fn)` 給讀數,要讀真實值者以 `withOsLoad('real', fn)`.**不得在個別測試檔自行替換 `os.cpus`**:CPU 取樣器存於 `cliSpawnGate.mjs` 之模組層狀態,首次建立時即記下當時之 `os.cpus`,而 `--parallel` 之同一 worker 逐檔重用該模組,後載入者之替換不生效.產品之門檻(CPU 90%、RAM 85%)、輪詢間隔與等待上限不因測試而放寬.
2. **走預設取樣之站點**(2026-12-23 全集,`WDA_OSLOAD_TRACE=<檔> npx mocha --no-parallel "test/*.test.mjs"` 印出每次讀取 RAM 之「檔名、案名」):`unit-ownOptEntrances` 之 O1、O3 兩個 `dispatchOpencode` 案(不給 `opt`)、`unit-ownOptSites`〈createCountCli… createCpuSampler〉(直接呼叫取樣器,不等待)、`api-cliSpawnGateReal`〈預設RAM與CPU取樣皆回0~1〉(以 `withOsLoad('real')` 讀實況);守門本身之案為 `unit-cliSpawnGate`〈預設取樣與預設門檻: 整機負載高即等待, 低即立即放行〉5 案、`unit-cliSpawnGateAdapters`〈dispatchOpencode以預設執行檔(未給exe)派工…〉、`unit-netGuard` S5.其餘站點:`unit-cliSpawnGateAdapters`(`true` 另案,`test/tools/spawnGateTrueRunnerForTest.mjs`;無效值清單不含 `true`)、`unit-cliSpawnGateMinGap`「不計入timeoutMs」(守門假時鐘＋真實子進程)、`api-cliSpawnGateReal`(前提略過).
3. **成因**(2026-12-04):`spawnGate: true` 取預設 CPU／RAM 門檻而讀本機實況;原 700 ms 之 `timeoutMs` 短於高負載下假 CLI 耗時;`tasklist` 逾探針 8 秒被終止(訊息恰為 `Command failed: tasklist …`、無 stderr).以注入替身決定性重現:改前三案皆紅,改後通過或略過.

## R-TESTHYG-3 計時型測試:時限本身不是受測物者,拉開間距或以事件同步

1. **規則**(時限常數單一來源 `test/tools/loadMarginForTest.mjs`;被測之逾時判定與重試公式不放寬):
   - ①預期不逾時之呼叫給 `T_NO_TIMEOUT`(只防懸置,正常路徑等不到它).
   - ②逾時為預期結果、而逾時前須先完成真子行程之工作者,時限 ≥ `T_CHILD`;只需完成本機 HTTP 往返者 ≥ `T_HTTP`.替身之睡眠遠大於時限,使「應逾時」側不受負載影響.以 `budgetMs`／`deadlineAt`／`minAttemptMs` 區分「放行／放不下」之案,兩側差距比照.
   - ③判定依賴子行程兩次輸出之先後(分塊)者,以門檔握手(父行程收到第一塊才寫檔,替身見檔才續寫),不賭間隔.
   - ④子行程可能被逾時終止而測試事後讀它寫的檔者,替身以暫存名寫入再改名.
   - ⑤比對重試間隔者,斷言交給計時器之毫秒值(公式之輸出),牆鐘只驗下限;不比兩次實跑之牆鐘差.
   - ⑥要求本機未監聽埠回「拒絕」者,時限 ≥30000(Windows 約 2 秒才回).
   - ⑦斷言訊息帶實際分類、耗時、替身 stderr(`brief`).
   - ⑧多個「各自要等滿時限」之形態用 `mapForms` 並行,避免時限加長後耗時累加.
   - ⑨放寬時限後,原寫法抓得到之改法(多等一段、套用之逾時被放大或縮小、推導少扣、退避不足仍重試)仍須抓得到:放寬後之牆鐘上界擋不住者,改斷言交給計時器之毫秒值、實際套用之逾時(含錯誤字樣之秒數)、事件發生之時點,或由量到之啟動時刻推出之界.改完以該改法於複本實跑確認轉紅.
2. **盤點**:Grep `test/` 之 `timeoutMs|budgetMs|deadlineAt|minAttemptMs|retryDelayMs|waitGone|ms <`,逐站判「哪一側是預期、另一側要在時限內完成什麼」.
3. **刻意不套**:替身睡眠遠大於時限之「應逾時」案;只驗下限者;假時鐘／注入時鐘者;只在同一行程內排序計時器且裕度 ≥1 秒者;`src/` 內固定之時限常數(測試無法調整,如 codex refs 清理與 git 探針之 5000 毫秒).
4. **實證**(2026-12-09):整機 CPU 98～99% 時 4 案以 `timeout`／空報告檔轉紅,低負載全綠;以注入延遲(子行程啟動 +1.6 秒、第二次啟動 +0.7 秒、報告寫到一半被終止)決定性重現,改後同一注入通過.有界負載(4 份並行加 4 條短命子行程迴圈)重現不出原失敗.初版放寬後經兩家外審指出多處⑨之缺口(如退避前另加 5 秒、排序後多等 4 秒、交叉確認多給 1 秒皆仍綠),補直接斷言後 7 種改法於複本皆轉紅.

## R-TESTHYG-4 官方額度字樣之重置時刻夾具:走真實時鐘者由現在推算

1. **規則**(2026-12-23 da1472c):夾具文字含牆上時刻(claude 之 `resets 11pm (Asia/Taipei)`、codex 之 `try again at 2:51 PM`)而被測路徑讀真實時鐘(派工轉接器不收 `now`)者,時刻由 `Date.now()` 推算(約 2 小時以上之後);寫死者,每天該時刻起 10 分鐘內依 `claudeLimitUntil.mjs`〈只有時刻之形〉解析為 `null`,該案每天固定一段時間轉紅.可注入 `now` 者(純函數、額度閘)寫死日期並注入.只斷言 `failureDetail` 文字而不看 `limitUntil` 者可寫死.
2. **盤點**:Grep `test/` 之 `resets [0-9]|resets [A-Z][a-z]{2} [0-9]|try again at`(2026-12-23 全集):走真實時鐘者 `unit-retryTail`、`unit-dispatchClaudeLimit`、`unit-codexLimitHit`(轉接器案)三檔,皆由現在推算;`unit-dispatchClaudeLimit`〈failureDetail: 換行與連續空白併為一格…〉寫死而只看文字;其餘各檔皆注入 `now`.
3. **實證**:`unit-retryTail` 原寫死 `resets 11pm (Asia/Taipei)`,22:59 全綠,23:02 兩案轉紅(`limitUntil` 未帶);改為推算後同一時段轉綠.
