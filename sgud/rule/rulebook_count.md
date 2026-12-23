# 規則帳本(類型:count 次數類參數)

> 2026-11-22 tdai1(排程第 446 項)立;2026-12-22 rd1458 改寫.類型說明:次數類設定(`maxRetries` 等)以 wsemi `iseint` 之 `count` 判定(讀設定鍵走 `rd.int`,非設定鍵之純量走 `castIntOr`)(R-COUNT-1).主檔索引見 `sgud/rule/rulebook.md`.
> 來源:主控帳本 G17(opt 之數值以 `ise*` 判定「可計算」,`is*` 只作數學定義之判斷)、跨套件規格〈輸入參數之檢測機制〉K3(非預期之值視為未給)、K4(檢測之值即使用之值)、wsemi `iseint` 之 `count` 用途(0～4294967295);承 `rulebook_timeout.md` R-TIMEOUT-1 規則 5「次數／索引類(本輪不動)」之待辦.

## R-COUNT-1 次數類參數一律以 `iseint` 之 `count` 判定並用轉換值,所有入口一致

### 軸

- 輸入值類別(測試表 `test/unit-castIntOr.test.mjs`「輸入表」38 格;同表另以 `quietReader(…).int` 逐格比對):有效(0、1、2、數字字串、含空白之數字字串、`'2e0'`、`'+2'`、恰 4294967295)、超過 count 上限(4294967296、1e10、`Number.MAX_SAFE_INTEGER`、`Number.MAX_VALUE`)、非有限(`Infinity`、`'Infinity'`、`-Infinity`、`NaN`)、非正或非整(`-1`、`-0.5`、`1.5`、`'1.5'`)、非十進位字串(`'0x10'`、`'0o7'`、`'0b1'`、`'abc'`、`''`、`' '`、`'1,000'`)、非原始數值(包裝物件、布林、`null`、未給、陣列、物件、BigInt、函數);另有 min 1 之下界(0 與 `'0'` 無效)與取值即拋錯之物件(不 throw).
- 入口:REST 四家 `maxRetries`、`runExecCli` 之 `maxRetries`(CLI 四家經此)、`dispatchAiFallback` 之 `coolAfterFails`、遞補層游標(索引類)、金鑰冷卻時間戳(時間戳類)、`appliedTimeoutMs`(轉接器內部結果值)、工作流之 `keepDays`／`maxLengths`／`minCandidates`／`topN`／`min`／`max`、驗證規則 `min:N`(2026-12-04 起由 wsemi `buildOutputValidator` 判定,同一判定條件 `iseint` 之 `count`).

### 規則

1. **判定**(兩個入口,同一判定條件):`iseint(v, { use: 'count', min })` 為真才採用(0 或 1 至 4294967295 之整數,數字或可無損轉數字之十進位字串),回 `Number(trim 後之值)`(K4);其餘一律回呼叫端給之預設(K3),**不夾上限、不報錯**.與 wsemi `execCli` 之 `maxRetries` 判定逐案相同(其無效時用 0).
   - **讀設定鍵**:wsemi `getOptReader` 之 `rd.int(鍵, 預設, 範圍)`;對 `readOwnOpt`／`snapOwn` 之快照以 `quietReader(o)` 取靜默讀取器(不重讀使用端之 `opt`;除錯提示仍只由 `readOwnOpt` 之 `GENERAL_FORMATS` 發,不重複、嚴格鍵不提示).`-0` 由 `rd.int` 正規化為 `0`.
   - **不是設定鍵之純量**(累加量、逐欄上限、兩來源合併值):`src/castIntOr.mjs`(2026-12-22 併原 `castPintOr`、`castCountOr`;`-0` 原樣).
   - **例外——`keepDays`**(決定刪除哪些舊日,dspec §11 之 K3 例外):`rd.strictInt`,給了而無效(含讀取拋錯)於建立時拋 `invalid opt.keepDays: must be an integer between 1 and 4294967295`,未給(`undefined`、`null`)取 14.
2. **為何不用舊判定(`isp0int`／`ispint`／`isint` 通過後 `cint`)**:舊判定為數學定義之「是否整數」,`Infinity` 為真而 `cint` 得 `1.7976931348623157e308`、`'0x1'` 為真而得 1、超過 4294967295 者原樣通過.後果(實測,修前紅):`runExecCli` 之驗證重試迴圈以本層之 `maxRetries`(1.8e308)判「是否用完」而 `execCli` 對同值用 0,`maxRetries: Infinity` 使驗證不過者近乎無限重試;`minCandidates: Infinity` 使整合永不發生;金鑰冷卻時間戳為 `Infinity` 使該把金鑰永遠冷卻.
3. **站點**(次數類):
   | 站點 | 參數 | 判定 | 下界 | 預設 |
   |---|---|---|---|---|
   | `dispatchApiAnthropic`／`OpenaiCompat`／`OpenaiResponses`／`TypesafeSystemone` | `maxRetries` | `rd.int` | 0 | 0 |
   | `runExecCli`(CLI 四家經此;並以採用值轉交 `execCli`,K4) | `maxRetries` | `rd.int` | 0 | 0 |
   | `dispatchAiFallback` | `coolAfterFails` | `rd.int` | 1 | 0(不計數) |
   | `wkf/createUsageCounter` | `keepDays` | `rd.strictInt` | 1 | 14(給了而無效即拒) |
   | `wkf/makeArrayCoverageValidator` | `maxLengths[欄]` | `castIntOr` | 1 | 略過該欄之上限 |
   | `wkf/runFanout` | `minCandidates` | `rd.int` | 1 | 2 |
   | `wkf/parseIndexList` | `topN` | `rd.int` | 1 | `Infinity`(不限) |
   | `wkf/createUsageCounter` | `bump(key, n)` 之 `n` | `castIntOr` | 0 | 1(複審補:修前不判型,數字字串串接成 `'02'`、`Infinity` 寫檔變 `null`) |
   | wsemi `buildOutputValidator`(2026-12-04 起;原 `src/buildValidator.mjs` 複本已刪) | 規則 `min:N` 之 N | wsemi 內部 | 0 | 規則無效＝驗證失敗(同 `min:abc`;wsemi 1.9.101 起同本判定) |
   就地以 `iseint` 判定者(種類不同):`dispatchAiFallback` 游標(`use: 'index'`,無效從第一把起)、金鑰冷卻時間戳(`use: 'timestamp', min: 1`,無效視為無效紀錄);`parseIndexList` 之 `min`／`max` 走 `rd.int` 預設範圍(安全整數,無效用 1／不限);`appliedTimeoutMs` 改 `castTimerMs`(同 `timeoutMs`).
4. **刻意不改**(量級型、已為 `iseint` 之安全整數判定):各毫秒設定之 `{ min: 1 }`(R-TIMEOUT-1 規則 6)、`outputTokenMax`(token 數)、`maxBodyBytes`(位元組);`cooldownGrowth`(倍率,非次數)、`cliSpawnGate` 之 `maxCli`／`pid`(已 `iseint` `count`);`parseIndexList` 之 `min`／`max` 為編號界限非次數(用安全整數);持久 store 內之計數(`cooling.mjs`、`dispatchAiFallback` 讀回之計數欄,以 `Number.isInteger` 判)為內部值而非呼叫端設定(自派複審所提;值來自本套件自己寫入,不在入口檢測之列).

### 盤點指令

- `Grep "\b(ispint|isp0int|isint|cint)\(" src`(排除註解)→ 0 筆;`Grep "import (ispint|isp0int|isint|cint) from" src` → 0 筆(`test/unit-castCountOr.test.mjs`「src 內無…」兩案).
- `Grep "\.int\('" src`(排除 `readOwnOpt.mjs`;含毫秒站點)→ 14 檔、29 站(2026-12-23 da1472 起;增 `goQuotaGate`、`subQuotaGate` 之讀者逾時,帶 `TIMER_RULE`,見 `rulebook_timeout.md`);`Grep "\.strictInt\('" src` → 2 站(`wkf/createUsageCounter` 之 `keepDays`;2026-12-22 dq1467 起 `cooling.mjs` 之 `cooldownMaxMs`,毫秒類、見 `rulebook_cooling.md`);`Grep "castIntOr\(" src`(排除 `castIntOr.mjs`)→ 4 檔、5 站;`Grep "cast(Pint|Count)Or" src` → 僅 `castBudgetMs.mjs`、`castIntOr.mjs` 之沿革註解(無呼叫、無檔);`Grep "\.int\('maxRetries'" src` → 5 筆且皆為 `let maxRetries = rd.int('maxRetries', 0, { use: 'count', min: 0 })`;`runExecCli` 以 `base.maxRetries = maxRetries` 轉交採用值(皆由 `test/unit-castCountOr.test.mjs` 固定).
- `castTimerMs` 站點全集因 `appliedTimeoutMs` 增 1(`dispatchAiFallback.mjs` 由 2 變 3,共 33 站,`test/unit-castTimerMs.test.mjs` 同步).

### 對應測試

- `test/unit-castCountOr.test.mjs`(站點盤點:舊判定與舊判定件不得復活、`rd.int`／`strictInt`／`castIntOr` 站點全集、`maxRetries` 讀取列、游標與時間戳)、`test/unit-castIntOr.test.mjs`(`castIntOr` 判定件與 `quietReader(…).int` 逐格比對)、`test/unit-countParams.test.mjs`(25 案:REST 四家各 2、`runExecCli` 驗證路徑 2 與期限接管路徑 2、CLI 四家各 1、遞補層游標 2 與金鑰冷卻時間戳 1、工作流 6)、`test/unit-createUsageCounter.test.mjs`(`keepDays` 有效值照用、無效值逐列拋錯且不動既有檔、讀取拋錯同訊息、只讀一次).
- 修前紅:排程第 446 項——HEAD 快照上判定件與盤點 9 案全 failing、`unit-countParams` 18 failing／7 passing;2026-12-22 rd1458——修前版上 `keepDays` 之無效值逐列 26 案與讀取拋錯 1 案 failing(其餘 8 案為保持案).

### 變異驗證

排程第 446 項之變異見 `sgud/state/state_tdai1.md`〈驗證〉(C 系列 21 項;變異腳本為一次性、不入庫,該節記各系列之項數、結果與等價者).rd1458 以機械變異工具覆蓋改動行.
