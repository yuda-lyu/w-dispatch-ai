# 規則帳本(類型:opencode 提示詞逾模型脈絡之判讀)

> 2027-01-01 dd2074 建立(回饋 #189).需求出處:使用端以長材料派工,提示詞逾模型脈絡而被伺服器拒收,結果只有 `errorType: 'exec'`,遞補層對同一條目逐把換金鑰.主檔索引見 `sgud/rule/rulebook.md`.

## R-OCCONTEXT-1 伺服器以脈絡超限拒收者,結果標 `failureKind: 'context-too-long'`,遞補只跳過該條目

1. **判讀單一來源**:`src/opencodeContext.mjs`(`isContextText`、`createContextWatch`).只看 CLI 之錯誤輸出,依序取第一個有內容之來源:①事件流之 `error` 事件(`error.name` 為 `ContextOverflowError`,或訊息命中字樣);②stderr 之 `Error: ` 行(只看該行);③主要請求之 ERROR 日誌列(`opencodeLimit.mjs` 之 `mainErrorText`).`text`、`tool_use` 事件與預設格式之 stdout 一律不看.
2. **只看最後一則錯誤**:先前之錯誤可能已由壓縮脈絡後續跑而排除.事件流中該則錯誤之後另有 `step_finish` 者視為已排除,維持一般失敗、照舊重試.
3. **字樣來源**(`RE_CONTEXT` 三段):ⓐ伺服器實際回過之訊息;ⓑ已安裝之 opencode 1.19.6 執行檔內自用之樣式表;ⓒ opencode 自身於壓縮後仍放不下之訊息.不憑記憶增列;新字樣須附出處.ⓑ刻意不採 4 款(`too many tokens`、`token limit exceeded`、`exceeds the limit of <數字>`、無本體之 400／413):限流與檔案大小之訊息亦用,誤判會使本應換金鑰之失敗整組跳過.限流與服務暫停之排除條件(`RE_NOT_CONTEXT`)照採.
4. **結果**:只標「`errorType: 'exec'`」之失敗;`errorType` 不變,另加 `failureKind`、`failureDetail`(伺服器之訊息,經遮蔽與截斷).`denied`、`quota`、`rate-limit`、`timeout`、`incomplete`、`validation` 先判得者不改標.
5. **不重試**:判中即由 `stopRetryIf` 停止轉接器之重試(同一提示詞必再被拒).此接點與額度監看共用,`stopOnLimit: false` 或自給 `--no-print-logs` 者不設,仍依 `maxRetries` 重試;標記與遞補之處置不受影響.
6. **遞補**(`dispatchAiFallback`):出自 `kind: 'opencode'` 者走整組跳過(`skip-group`),同一條目不換金鑰,續試後續條目——opencode 各條目為不同供應商之不同模型,脈絡上限各異.`tried` 與事件帶 `failureKind`.失敗結果另帶 `contextTooLong`(條目 id 陣列,僅有時才有);最後一筆失敗即為此類者,頂層 `error` 以 `CONTEXT_TOO_LONG: ` 開頭.**`claude`、`api-anthropic` 照舊立即結束整個呼叫**(R-ANTHROPIC-5 R5.5②).冷卻與連敗之規則不變.
7. **帶出**:工作流之單一名額 `src/wkf/callAiWithFallback.mjs` 之回傳為白名單,`contextTooLong` 於該處另列.
8. **三者互不混淆**:輸出被上限截斷＝`errorType: 'incomplete'`;途中壓縮脈絡而續跑＝`compacted: true`(R-OCCOMPACT-1);提示詞被拒收＝本條.壓縮後仍被拒收而失敗者,`compacted` 與本條並存.

- **已知限制**:伺服器只回籠統訊息(如 `Bad Request`)者認不出;伺服器不拒收而懸置者為 `timeout`;預設輸出格式沒有事件流,「拒收後壓縮而續跑完成、離開碼 1」亦判中;升級 opencode 後 ⓑ 段須重取樣式表核對.
- 盤點指令:`rg -n "createContextWatch|isContextText|contextTooLong|isContextSkip" src`;站點全集:`src/opencodeContext.mjs`(定義)、`src/dispatchOpencode.mjs`(建立、餵入、清空、停止重試、標記)、`src/dispatchAiFallback.mjs`(分流、`contextTooLong`、頂層訊息)、`src/wkf/callAiWithFallback.mjs`(帶出).
- 判準:已套＝上列 4 檔;刻意不套＝`codex`、`antigravity`(無相應實例與字樣出處)、`claude` 訂閱路徑(結果不帶 `failureKind`)、OpenAI 相容之 REST 轉接器(同上).
- 對應測試:`test/unit-opencodeContext.test.mjs`(字樣、監看器、轉接器、遞補、工作流帶出、三者不混淆);假執行檔為 `test/tools/fakePlayCliForTest.mjs`(依腳本輸出).`test/unit-opencodeCompact.test.mjs` C6 守住第 2 點之「已排除」.
