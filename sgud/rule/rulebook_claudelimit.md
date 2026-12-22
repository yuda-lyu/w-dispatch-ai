# 規則帳本(類型:訂閱claude之額度用盡判定與改標)

本檔自 2026-12-22(dq1467;排程第1467項,Gitea #390)起單列(`rulebook_quotagate.md` 已近 30KB);編號接續 `R-SPAWNGATE-7`.索引見 `sgud/rule/rulebook.md`.額度帳本身(寫入、讀取、作廢、清帳)見 `rulebook_quotagate.md` R-SPAWNGATE-6／7;冷卻與持久連敗見 `rulebook_cooling.md`.

來源:使用端提出——訂閱登入之 claude 因額度用盡而失敗時,`dispatchClaude` 只回 `errorType: 'exec'`,直接呼叫者無從區分;主控以真實輸出核對(見 ①②之欄位).

## R-SPAWNGATE-8 訂閱claude額度用盡:判定、改標`quota`、帶`limitUntil`、入帳而不寫條目冷卻

### 1. 判定(`src/claudeLimitHit.mjs`;只用於訂閱路徑、`errorType` 為 `'exec'` 之失敗;依序,先中先回)

| 序 | 條件 | `limitUntil` |
|---|---|---|
| ① | stream-json 最後一則頂層 `rate_limit_event` 之 `status` 為 `'rejected'` 且 `isUsingOverage` 非 `true` | `resetsAt`(秒);不可得(缺、非數值、已過)則由②之文字解析;上限現在＋8天 |
| ② | 最後一則頂層 `result` 事件 `is_error: true` 且 `api_error: 'usage_limit_reached'` | 由 `result` 文字解析 |
| ③ | 同上之 `result` 事件沒有 `api_error`(`null` 亦同)而 `result` 文字合官方字樣 | 同上 |
| ④ | 輸出內沒有任何頂層 JSON 事件,全文(stdout、stderr)合官方字樣 | 由命中之列解析 |

- 是否為額度用盡,與重置時刻是否解析得到,分開判定:解析不到仍為額度用盡,只是不帶 `limitUntil`.
- 有 JSON 事件時不以全文比對字樣(agent 讀過之檔案可含同一字樣);`api_error` 為其他值(如 `'overloaded'`)者文字合字樣亦不算.
- 多次嘗試(`maxRetries`)只看最後一次嘗試(最後一個 `system/init` 起).
- 單列 JSON 陣列(`--output-format json --verbose`)取其元素為事件;該列逾尾段記錄上限(64KB)而首段被截去者解析不到,落到④(已知限制).

### 2. 重置時刻之文字解析(`src/claudeLimitUntil.mjs`)

- 兩種形式:`resets Dec 7, 5pm (<IANA>)`(既有)、`resets 7am (<IANA>)`／`7:30am`(只有時刻,本次增認).
- 只有時刻者:取該時區牆上時刻中晚於現在之最近一次(昨日、今日、明日依序檢查);所載時刻剛過(10分鐘內,含恰為現在)回 `null`,不推到隔日;夏令空窗、重疊、無效時區沿用帶日期形式之規則(R-DATE-1).

### 3. 改標與結果形狀(`src/dispatchClaude.mjs`)

- 「訂閱路徑」＝未給 `key` 且子行程收不到 `ANTHROPIC_API_KEY`(`opt.env` 含該名稱者以其值為準,否則取本行程環境;不分長度,與遮蔽對象之下限無關).
- 命中者:`errorType: 'quota'`、`failureDetail`(判定依據之文字,經 `maskDiag` 遮蔽、壓成一行、400字截斷)、可得時 `limitUntil`(ISO).`ok`、`code`、`error`、`stdout`、`stderr` 不變.
- **不帶 `failureKind`**:帶 `'no-credit'` 會另寫不分帳號之冷卻,與 R-SPAWNGATE-7 之「帳號改變即作廢」牴觸.
- 金鑰計費(`key`、`env.ANTHROPIC_API_KEY`、繼承之 `ANTHROPIC_API_KEY`)、成功結果、`'validation'`、逾時、`'spawn'` 不改標.
- 尾段記錄(`createTail`)於訂閱路徑亦掛(失敗結果之 `stdout` 只留前500字元,result 事件在尾端).

### 4. 遞補層

- `limitUntil` 可得:`learnQuotaFromFailure` 依序取注入之 `opt.quotaUntilOf`、error／stderr／stdout 之文字解析(claude 類,既有)、`r.limitUntil`(stream-json／json 之訊息在末尾之 result 事件,文字解析取不到,由此補上);入帳 `entry:<id>`(需明給 id);**不寫條目冷卻、不計持久連敗**(`dispatchAiFallback` 之 `ledgeredQuota`,否則達 `coolAfterFails` 時寫 `streak` 冷卻).
- `limitUntil` 不可得:不入帳,連敗照舊計數(與改標前相同).
- `quotaGate: false` 或條目無明給 id:不入帳(與既有相同),連敗照舊.

### 5. 站點全集(讀 `errorType` 而對 `'quota'`／`'exec'` 有分支處;改標對訂閱claude之行為影響)

| 站點 | 行為影響 |
|---|---|
| `dispatchAiFallback` `isKeyIndependentFail`(spawn／params／refusal／denied) | 無(兩值皆不在內) |
| 同檔 中止(`aborted`)處理 | 無 |
| 同檔 預算封頂 `isTimeoutLike(r) && errorType !== 'quota'` | 無(離開碼1非逾時形) |
| 同檔 `learnQuotaFromFailure`(略過 `validation`) | **有**:多以 `r.limitUntil` 入帳 |
| 同檔 `adapterQuota`(`quota` 且 `no-credit`) | 無(不帶 `failureKind`) |
| 同檔 持久連敗 `failStreak` | **有**:入帳者不計(`ledgeredQuota`);不入帳者照舊計 |
| `cooling.mjs` 內建 `coolReason` | 無;使用端 `coolDetect(r)` 收到之 `r.errorType` 為 `'quota'`(另有 `failureDetail`、`limitUntil`),其自行回 `true` 仍寫 `detect` 冷卻 |
| 同檔 換鑰／整組跳過流程 | 無(事件與 `tried` 之 `errorType` 字面改為 `'quota'`) |
| 同檔 整組用盡 `errorTypes` | 值改為 `'quota'` |
| `dispatchOpencode` 之 `quota` 分支 | 無(僅 opencode) |
| `failureDiag` `addErrorDetail` | 無(於改標前執行,`errorDetail` 保留) |
| `classifyCliFailure` | 無(僅金鑰路徑) |
| `callAiWithFallback`／`logAiOutcome` | 透傳與列印之值改為 `'quota'` |
| 額度讀者／`goQuotaGate`／`opencodeGoUsage`／`getQuota*` | 無(讀的是用量查詢之 `errorType`) |
| `getErrorType` | 結果已帶 `errorType` 者照原樣回傳(檔頭補 `'quota'` 一句) |

### 盤點指令

- `Grep "claudeLimitHitOf|hasApiKeyInChild" src/`(判定唯一落點:`claudeLimitHit.mjs` 定義、`dispatchClaude.mjs` 呼叫)
- `Grep "claudeLimitUntilOf" src/`(使用者:`claudeLimitHit.mjs`、`subQuotaGate.mjs`)
- `Grep "limitUntil" src/`(寫入者:`dispatchClaude`／`dispatchOpencode`;讀取者:`subQuotaGate` 之入帳)
- `Grep "errorType ===|errorType !==|=== 'quota'|=== 'exec'" src/`(改 §5 之站點時先重跑)

### 判準

- 已套:訂閱路徑額度用盡回 `'quota'`、`limitUntil` 可得即帶、遞補層入帳且不寫任何條目冷卻.
- 未套:解析不到重置時刻即退回 `'exec'`、有 JSON 事件時以全文比對、金鑰路徑被改標、結果帶 `failureKind`、入帳之失敗另寫 `streak` 冷卻、只有時刻之形解析為 `null`.
- 刻意不套:codex／antigravity 之額度字樣(未見過、不猜;R-SPAWNGATE-6 ⑦).

### 對應測試

`test/unit-claudeLimitClockOnly.test.mjs`(只有時刻之形:當日、翌日、剛過10分鐘內與11分鐘、分鐘形、夏令切換日、無效輸入)、`test/unit-claudeLimitHit.test.mjs`(四條判定與先後、`api_error` 其他值、解析不到仍命中、多次嘗試、單列陣列)、`test/unit-dispatchClaudeLimit.test.mjs`(假CLI:結果形狀、金鑰路徑與成功結果不改標、遞補層入帳與不寫冷卻、`coolAfterFails` 達門檻不寫 `streak`);回歸:`test/unit-subQuotaGate.test.mjs`(claudeLimitUntilOf 節)、`test/unit-quotaGateSubscription.test.mjs`.
