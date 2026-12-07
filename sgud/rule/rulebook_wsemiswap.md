# 規則帳本(類型:自寫寫法改用 wsemi;配額時間換算;對外入口之 opt)

> 2026-12-04 排程第 896 項立(wsemi 升至 `^1.9.102`).主檔索引見 `sgud/rule/rulebook.md`.R-USERFN-4(可讀性探針改用 `chkReadable`)之本文仍在 `rulebook_userfnprobe.md`.

## R-QUOTATIME-1 供應商之額度數值不得使換算拋錯

1. **規則**:①額度窗口之數值欄位(`windowSeconds`、`usedPercent`、`resetAt` 之 unix 秒、`resetAfterSeconds`)只採有效數字(wsemi `isenum`);②毫秒時刻轉 ISO 字串一律經 `src/quota/isoOfMs.mjs`(超出 `Date` 範圍±8.64e15 回 `''`),`resetAfterSeconds` 所指時刻超出者視為未提供;③查詢函數文件載明不 reject 者,任何供應商回應值或憑證檔值皆不得使其 reject.
2. **站點全集**:`quota/toQuotaWindow`(已套)、`quota/toQuotaLabel`(已套,`isenum` gt 0)、`quota/getQuotaClaude` 之 401 提示 `expiresAt`(已套)、`quota/fromCodexUsageHttp`(`limit_window_seconds` 兩處,已套)、`quota/getQuotaCodex` `fromRpcWindow`(已套)、`quota/getQuotaAntigravity` `remaining_fraction`(已套 `isenum`;`windowToSeconds` 之超大字串得 `Infinity` 由 `toQuotaWindow` 濾掉).
   - **刻意不套**:`dispatchOpencode` 之 `limitUntil`(`resetsInMs` 由日誌字樣之 `\d{1,6}[dhms]` 組出,上限約 4.3e14 毫秒,不可能越界);`quotaLedger`／`subQuotaGate` 之帳時刻(皆經 `clampUntilMs` 或 `until <= now + 上限` 之檢查).
3. **盤點**:`Grep "new Date\(|toISOString\(\)" src`——新增站點須判定輸入是否出自供應商／檔案/使用端值;是則經 `isoOfMs` 或有界檢查.
4. **對應測試**:`test/unit-quotaTimeBounds.test.mjs`(修前紅 7)、`unit-toQuotaWindow`、`unit-toQuotaLabel`.變異:H1～H6(見 `state_da896.md`).

## R-OWNOPT-1 對外入口之 opt 只讀一般物件之自有屬性

1. **規則**:①含安全、寫入目標或憑證去向之鍵的對外入口,opt 一律經 `src/readOwnOpt.mjs`(wsemi `getOptReader`):只讀一般物件之自有屬性、每鍵一次;非一般物件(類別實例、`Object.create` 之物件、`Map` 等)或**嚴格鍵**之 getter 拋錯 → 該函數之失敗通道回報(額度查詢 `params`、同步函數 throw),**不得視為未給而改用預設帳號／端點**;原始值與陣列視為 `{}`(沿既有契約;與 dspec V4「讀嚴格鍵者即拒」字面不同,待裁定).鍵層依 dspec V4:只影響逾時、識別字串與回呼之**一般鍵**於呼叫處以第 4 引數 `general` 列名(讀取拋錯取預設);新增鍵預設為嚴格,列入 `general` 前須確認該鍵不影響安全、連網、資料口徑、寫入目標或刪除時機.②寬鬆之解析函數(`parseIndexList`)以 `getOptReader` 之寬鬆讀取(非一般物件視為未給).
2. **站點全集**(已套):`getQuotaClaude`、`getQuotaCodex`、`getQuotaAntigravity`、`filterOpencodeFree`、`resolveProviders`、`resolveCatalogue`、`createFileStore`、`createUsageCounter`、`makeArrayCoverageValidator`、`parseIndexList`、`splitKeys`(2026-12-07 Gitea #320 起自主入口匯出;唯一之鍵 `splitSemicolon` 列 `general`——純函數、契約不拋錯、只決定呼叫端自己所給字串如何切分而結果交回呼叫端,不由本函數送往任何端點;同一鍵於 `resolveProviders` 仍為嚴格鍵,R-EXPORT-1);數值讀取另有 `goQuotaGate`／`subQuotaGate`／`cooling` 之 `rd.num`、`cliSpawnGate` 之 `getOptReader`(`debug` 警告).
   - **刻意未套(內部函數,opt 由本套件組成,類別實例與繼承鍵不可能出現)**:`quota/toQuotaResult`、`quota/toQuotaWindow`、`quota/fetchQuotaJson`、`wkf/callAiWithFallback`、`wkf/runFanout`.
   - **尚未套(對外,屬待辦)**:派工入口(四家 CLI、四家 REST、`dispatchAiFallback`、`createAiCaller`、`dispatchAiWkf`)仍以 lodash `get` 讀 opt 並以 `readSafeOpt`／`readKeyOpt` 判定安全鍵——改為自有屬性會使「以原型或類別帶設定」之使用端行為改變,涉及面大,本輪未動.
3. **對應測試**:`test/unit-wsemiSwap.test.mjs` W5(含鍵層案);變異 O1～O3、K1～K3.

## R-RESTRETRY-1 REST 轉接器之重試單一落點

1. **規則**:四個 REST 轉接器之重試一律經 `src/retryRestCall.mjs`(wsemi `pmRetry`),只給「哪些失敗不可重試」之 `isFinal`;間隔 `min(retryDelayMs × 已嘗試次數, 15000)`、期限約束、封頂標記寫在該檔.
2. **站點全集**:`dispatchApiAnthropic`(`isFinal`:截斷、拒答、沒額度／脈絡過長、4xx 非 429)、`dispatchApiOpenaiCompat`／`dispatchApiOpenaiResponses`(截斷、4xx 非 429)、`dispatchApiTypesafeSystemone`(4xx 非 429).`runExecCli` 與 `cliSpawnGate` 依 wsemi 建議不改(兩套獨立重試預算、高頻探針).
3. **對應測試**:`test/unit-wsemiSwap.test.mjs` W8(含假計時器之遞增間隔)、`unit-retryDeadline`、各 REST 轉接器測試;變異 R1～R11.

## R-UPGRADE-1 `execCli` 之 `truncated` 不採用

1. **規則**:wsemi 1.9.99 起 `execCli` 於輸出超過 `maxBuffer` 時另帶 `truncated: true`;本套件之 `truncated` 專指模型輸出被上限截斷,`runExecCli` 之 `shape`(每個 `execCli` 結果皆經此)移除該旗標.新增呼叫 `execCli`／`runExecCli` 以外路徑時須檢查.
2. **對應測試**:`test/unit-execCliMaxBuffer.test.mjs`(升版後修前紅 3);變異 U1.

## R-CALLWSEMI-1 本輪改用之 wsemi 函數與刻意不改者

1. **已改用**:`buildOutputValidator`(刪 `src/buildValidator.mjs`,對拍 8205 組 0 差異)、`chkReadable`、`getOptReader`(`rd.num` 等)、`strTruncate`(`ellipsis`／`inclusive`／`from`;`cliSpawnGate`／`failureDiag`／`opencodeLimit`／`opencodeUpstream`／`dispatchOpencode` 之含「…」截斷,對拍 24 萬組 0 差異)、`getEnvValue`(`dispatchClaude` 之金鑰取值一處)、`pmKeyMutex` `waitMs`(守門互斥鎖)、`pmRetry`、`pmTimeout`、`delay`、`cdbl`、`isenum`、`isoOfMs`(自寫小件)、`sep`、`trim`、`chkPath`、`genID`、`dtpick`、`getErrorMessage`、`fsReadText`、`fsDeleteFileSafe`、`isstr`／`isfun`／`isnbr`／`isbol`／`isu8arr`.
2. **刻意不改**(理由):`readEnvFile`(公開匯出,現收字串／URL／Buffer 路徑;`fsReadText` 只收字串會靜默回 `{}`);D11 之 `crypto` 指紋(Node 內建、指紋持久化於 store,`str2sha` 對空字串與孤立代理碼回 `''`,有碰撞與帳鍵漂移風險);D14 之 `Math.round`(wsemi `round` 對相減後之浮點值使半位值向下,例 used=8.085 得 91.91,應為 91.92);D19 之 `slice` 三處(`getQuotaAntigravity`、`fetchQuotaJson`,原生呼叫,`strTruncate` 需另給 `ellipsis: ''` 而無收益);D-B4 其餘站點(`dispatchOpencode`、`dispatchAiFallback`、`outputTokenMax`、`cleanCodexRefs`:須取得「值為 undefined 之鍵」或以描述子避免呼叫 getter 或過濾全部大小寫變體,`getEnvValue` 語意不合);盤查 D 類(D-D1～D-D18)維持自寫;`runExecCli` 之重試與 `cliSpawnGate` 之計數(依 wsemi 主責建議).
3. **盤點指令**:`Grep "Math\.random\(\)\.toString\(36\)|new Promise\(\(resolve\) => setTimeout" src` → 0;`Grep "buildValidator" src` → 0.
4. **已知差異與不改者**(2026-12-05 外審):①`pmKeyMutex` 之 `waitMs` 計時器未 `unref`(原守門鎖有),僅在持鎖者不佔事件迴圈(自給之 `sleep`)時可觀察;②`probeReadable` 經 `chkReadable` 後另取一次標籤,有副作用之 `ownKeys` 陷阱／`toStringTag` getter 會被讀兩次;③`quotaJudge` 之 `Math.max(...ts)` 與 `subQuotaGate` 以注入之 `now` 組帳時刻未加上界——輸入為使用端注入(非供應商資料;供應商回應受 1 MB 上限,視窗數遠低於引數上限),閘門拋錯即 fail-open.
5. **鎖內收尾之順序**:`cliSpawnGate` 之臨界區函數須把本次檢查之同步收尾(中止、fail-open、通過、被擋之記錄與 `wait` 事件)全部做完才回傳(`pmKeyMutex` 於函數落定後即輪下一位);對應 `unit-wsemiSwap`「#3」與 `unit-cliSpawnGateMinGap`.
