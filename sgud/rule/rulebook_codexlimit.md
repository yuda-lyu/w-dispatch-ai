# 規則帳本(類型:ChatGPT訂閱之codex額度用盡判定與改標)

本檔自 2026-12-23(cx1488;排程第1488項,Gitea #394)起單列,與 `rulebook_claudelimit.md`(R-SPAWNGATE-8,claude)對稱;編號接續之.索引見 `sgud/rule/rulebook.md`.額度帳本身見 `rulebook_quotagate.md` R-SPAWNGATE-6／7;冷卻與持久連敗見 `rulebook_cooling.md`.

來源:使用端提出——codex 因訂閱額度用盡而失敗時,`dispatchCodex` 只回 `errorType: 'exec'`,呼叫端無從區分;主控以真實輸出核對(codex-cli 0.163.0,離開碼1).官方字樣與時刻格式取自 openai/codex 之 `codex-rs/protocol/src/error.rs`(rust-v0.163.0 與 main 同).

## R-SPAWNGATE-9 codex訂閱額度用盡:判定、改標`quota`、帶`limitUntil`、入帳而不寫條目冷卻

### 1. 判定(`src/codexLimitHit.mjs`;只用於 `errorType` 為 `'exec'` 之失敗)

- 訊息須以三種官方字樣之一**起頭**:`You've hit your usage limit`(直撇或彎撇)、`Your workspace is out of credits`、`You hit your spend cap set`.
- 有頂層 JSON 事件(`--json`)者:只看最後一次嘗試(最後一個 `thread.started` 起)之末一則 `turn.failed`,無則末一則 `error`;其他事件(agent 輸出、工具結果)不看;有事件時不看 stderr.
- 無 JSON 事件者:只看 `stderr` 末一個非空列且須為 `ERROR: <官方字樣>`(提示詞整份回顯於 stderr,不得以全文比對;同一 `ERROR:` 列連印兩次).
- 是否為額度用盡,與重置時刻是否可得,分開判定:時刻不可得仍為額度用盡,只是不帶 `limitUntil`.

### 2. 重置時刻

- 兩形(本地時區,訊息不含時區名):`try again at 10:56 AM.`(與印出當下同日)、`try again at Oct 21st, 2026 12:40 AM.`(跨日);須在訊息末尾.
- 取該分鐘之末(加60秒);上限現在＋8天;已過、日期無效、夏令空窗(該日不存在之時刻)回 `null`;重疊依 `claudeLimitUntil.mjs` 之 `wallToUtc` 同一規則.
- **跨午夜**:只有時刻之形推得之時刻距現在逾 23 小時 50 分者回 `null`(印出後跨過午夜才解析,會取到次日同一時刻).
- **時區無從確定者不帶**:子行程收到之 `TZ`(依 `opt.env` 之既有合併與清除規則,含大小寫變體)與本行程之 `process.env.TZ` 不同者回 `null`;不嘗試換算他時區.

### 3. 改標與結果形狀(`src/dispatchCodex.mjs`)

- 命中者:`errorType: 'quota'`、`failureDetail`(`limitDetailOf`:遮蔽、壓成一行、400字截斷;與 `dispatchClaude` 同一函數)、可得時 `limitUntil`(ISO).不帶 `failureKind`.
- 不變:`ok`、`code`、`error`、`errorDetail`、`stdout`、`stderr`、`raw`、`codexRefsRemoved`、呼叫端之 `onStdout`／`onStderr`／`onTrace` 所見;成功、`'validation'`、逾時、`'spawn'`、`'params'`.
- 尾段記錄(`createTail`;上限 `TAP_STDOUT_CHARS`／`TAP_STDERR_CHARS`,與 `dispatchClaude` 共用):失敗結果之 `stdout` 只留前500字元而事件在尾端,故旁接 `onStdout`／`onStderr`;**每次 spawn(`onTrace` 之 `spawn`,含 `maxRetries` 之重試)清空**,判定只看最後一次嘗試.

### 4. 遞補層

- `limitUntil` 可得:`learnQuotaFromFailure` 依序取注入之 `opt.quotaUntilOf`、`r.limitUntil`(codex 不做文字解析);入帳 `entry:<id>`(需明給 id);不寫條目冷卻、不計持久連敗(`ledgeredQuota`).
- `limitUntil` 不可得:不入帳,連敗照舊計數.

### 5. 站點全集(讀 `errorType` 而對 `'quota'`／`'exec'` 有分支處;改標對 codex 條目之行為影響)

與 R-SPAWNGATE-8 §5 同一批站點,逐站之影響相同(表見該節),差異只在入帳來源:

| 站點 | 對 codex 之影響 |
|---|---|
| `subQuotaGate.learnQuotaFromFailure` | **有**:`sq.kind` 為 `codex` 者讀 `r.limitUntil` 入帳(本規則新增) |
| 同檔 持久連敗 `failStreak` | **有**:入帳者不計(`ledgeredQuota`);不入帳者照舊計 |
| `cooling.mjs`／`dispatchAiFallback` 之 `coolDetect(r)` | 使用端收到之 `r.errorType` 為 `'quota'`(另有 `failureDetail`、`limitUntil`);其自行回 `true` 仍寫 `detect` 冷卻 |
| 事件、`tried`、整組用盡 `errorTypes`、`callAiWithFallback`／`logAiOutcome` | 透傳與列印之值改為 `'quota'` |
| 其餘(`isKeyIndependentFail`、中止、預算封頂、`adapterQuota`／`isKeyQuota`、`addErrorDetail`、`getErrorType`、額度讀者) | 無 |

### 盤點指令

- `Grep "codexLimitHitOf|zoneOfChild" src/`(判定唯一落點:`codexLimitHit.mjs` 定義、`dispatchCodex.mjs` 呼叫)
- `Grep "createTail|TAP_STD" src/`(尾段記錄唯一定義:`createTail.mjs`;使用者:`dispatchClaude`、`dispatchCodex`)
- `Grep "limitDetailOf" src/`(定義:`failureDiag.mjs`;使用者:`dispatchClaude`、`dispatchCodex`)
- `Grep "limitUntil" src/`(寫入者:`dispatchClaude`／`dispatchCodex`／`dispatchOpencode`;讀取者:`subQuotaGate` 之入帳)

### 判準

- 已套:codex 訂閱額度用盡回 `'quota'`、時刻可得即帶、遞補層入帳且不寫任何條目冷卻、只看最後一次嘗試.
- 未套:解析不到重置時刻即退回 `'exec'`、以全文比對字樣、前次嘗試之訊息被當成本次、時區不確定仍帶 `limitUntil`、結果帶 `failureKind`.
- 刻意不套:antigravity(agy)之額度字樣(未內建);時區換算(子行程時區與本行程不同者不猜).
- 已知限制:①codex 為 Rust 程式,Windows 上取本地時區是否依 `TZ` 未經實測;宿主行程自設 `TZ` 而與作業系統時區不同時,只有時刻之形可能偏移;②(**已於 2026-12-23 da1472 處置**:四家轉接器皆於每次嘗試開始時清空,見 `rulebook_da1472.md` R-CLI-RETRYTAIL-1;以下為原文)`dispatchClaude` 之尾段記錄跨嘗試累積、不清空(本輪不改其行為):`maxRetries` 大於0且最後一次嘗試未寫出可判定之內容(文字輸出模式;或事件模式下末次未產生任何事件)時,前次嘗試之官方訊息會使末次失敗判為 `'quota'`(假CLI實測).

### 對應測試

`test/unit-codexLimitHit.test.mjs`(純函數:時刻各形、跨午夜、時區、夏令、三種字樣、判定來源;接線:結果形狀、回調不變、遮蔽截斷、`opt.env.TZ`、重試只看末次;遞補層:入帳、`quota-skip`、不入帳仍計連敗).回歸:`test/unit-dispatchClaudeLimit.test.mjs`、`test/unit-quotaGateSubscription.test.mjs`、`test/unit-subQuotaGate.test.mjs`.
