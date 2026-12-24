# 規則帳本:額度讀者之帳號以權杖所屬者為準(R-QUOTAOWNER-1)

本檔自 2026-12-24 起單列;索引見 `sgud/rule/rulebook.md`.

## R-QUOTAOWNER-1 `getQuotaClaude` 之 `opt.useProfile`:`email` 只取帳號端點所答者

1. **為何**:Claude Code 之憑證檔(`.credentials.json`)與帳號檔(`.claude.json`)是兩個檔,換登入時分別寫入;只換到其一時帳號檔載甲而權杖屬乙.憑證檔不載 email,以帳號檔之 email 回報即把乙之憑證與額度當成甲之.能回答「這份權杖屬於誰」者,是以該權杖查帳號端點(`/api/oauth/profile`)所得之帳號.
2. **規則**:
   - ①**預設 `false`**(未給、`undefined`、`null` 同):`email` 取帳號檔,帳號檔無 email 且 `profileFallback` 不為 `false` 時才問帳號端點;不多送請求,結果逐鍵不變,不帶第 ③ 點之兩欄.
   - ②**`true`**:完全不看帳號檔之 email;有權杖即問帳號端點恰一次,**額度查詢失敗亦問**(兩者獨立),`profileFallback` 不起作用.問不到者 `email` 為空字串,**不退回帳號檔**(退回則呼叫端分不出已確認與未確認).
   - ③**問不到之原因**另以 `profileError`(訊息)、`profileErrorType`(類別)表達,問到時兩者皆為空字串;不影響 `ok`、`error`、`errorType`、`windows`.不變式:參數有效時 `email === ''` 與 `profileErrorType !== ''` 恆同時成立.類別沿用 `fetchQuotaJson` 者;有回應而其中沒有 email 為 `parse`,訊息固定、不含回應內容(可能帶姓名等個人資料);沒有權杖可問者(不連網)兩欄同 `error` 與 `errorType`(`notfound`、`unsupported`).
   - ④**比對**:給了 `email` 參數者照舊由 `toQuotaResult` 比對;`email` 為空字串時一律 `matched: false`、`ok: false`,額度查得到者 `errorType: 'account'`.
   - ⑤**給了而非布林**:`params`、不讀憑證、不連網(R-TARGETOPT-1);參數無效之結果不帶第 ③ 點之兩欄.
   - ⑥**兩端點同時詢問**,總耗時以一次 `timeoutMs` 為限.
   - ⑦`plan`、`planTier` 不在本規則內:憑證檔為先,缺漏時仍取帳號檔(可能為另一帳號者).
3. **帳號端點之回應形狀**:依序取 `account.email`、`account.email_address`、`email`、`email_address` 之第一個非空字串(單一處 `toOwner`,`profileFallback` 與 `useProfile` 共用).
4. **站點全集與盤點指令**:`Grep "askOwner\(\)" src` → 2 列(皆於 `getQuotaClaude.mjs`:`useProfile` 與 `profileFallback` 各一);`Grep "fetchQuotaJson\(profileUrl" src` → 1 列.新增他家額度讀者之同類需求時,欄位名沿用 `profileError`、`profileErrorType`.
5. **判準**:已套＝上列皆合.未套＝問不到時以帳號檔之 email 代替、額度查詢失敗即不問、把問不到併入 `error` 或 `ok`、未給時多送請求或多帶欄位.刻意不套＝`getQuotaCodex`、`getQuotaAntigravity`(其帳號由查詢來源自身回報,沒有另一個帳號檔);遞補層之額度預檢(只要額度,維持 `profileFallback: false`).
6. **對應測試**:`test/unit-getQuotaClaudeOwner.test.mjs`(各情形之值、請求數與欄位;本機假伺服器,兩端點可各給一種行為〔`tok-split`〕);`test/unit-targetOpts.test.mjs`、`test/unit-quotaParamsShape.test.mjs`(無效值);`test/unit-fetchQuotaJson.test.mjs`(429 訊息所稱之端點).
7. **已知限制**:帳號端點為非公開端點,形狀以寬容取法應對,改名時表現為 `profileErrorType: 'parse'`;所答者為查詢當下該憑證檔內權杖之所屬,查詢期間憑證檔被換掉者,呼叫端須自行於查詢前後比對憑證檔內容.
