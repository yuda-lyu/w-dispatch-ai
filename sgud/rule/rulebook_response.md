# 規則帳本:讀取外來回應與輸出(R-BODYCAP-1、R-VT-1、R-LOOSEJSON-1)

本檔自 2026-12-24 起單列;索引見 `sgud/rule/rulebook.md`.

## R-BODYCAP-1 HTTP 回應本體一律以 `src/readBodyCapped.mjs` 讀取,邊讀邊量

1. **規則**:讀取對端之回應本體不得用 `arrayBuffer()`、`text()`、`json()` 整份讀入;一律經 `readBodyCapped(r, maxBytes)`.`content-length` 已逾上限者不開始讀(其判定見 R-FETCHQUOTA-1);串流逾限於當塊即取消.逾限後由呼叫端對其 `AbortController` 呼叫 `abort`.
2. **上限**:四家 REST 與金鑰探測為常數 `MAX_REST_BODY_BYTES`(10 MB,與命令列輸出之上限同),不設選項;`fetchQuotaJson` 自有較小之 `maxBodyBytes`,逾限仍回 `'toolarge'`.
3. **逾限之回報**:
   - REST 四家:`errorType 'invalid-response'`、`error` 為常數 `BODY_TOO_LARGE`(固定文字)、`code` 為 HTTP 狀態碼(不論 2xx 與否)、不留內容;`api-anthropic` 之 `failureKind` 於非 2xx 依狀態碼、2xx 為 `other`.
   - 金鑰探測:2xx 為 `other`(不判為可用),非 2xx 依狀態碼;`detail` 為同一訊息.
   - 遞補層:2xx 而逾限為與金鑰無關之失敗,整組跳過(`isKeyIndependentFail`);非 2xx 照舊換下一把金鑰.
4. **站點全集與盤點指令**:`Grep "readBodyCapped\(" src`(排除 `readBodyCapped.mjs`)→ 6 站(四家 REST、`probeAnthropicKeys`、`fetchQuotaJson`);`Grep "await \w+\.(arrayBuffer|text|json)\(\)" src` → 只有 `readBodyCapped.mjs` 1 列(無串流介面時之退路).
5. **對應測試**:`test/unit-readBodyCapped.test.mjs`(共用函數;五處以本機伺服器驗持續送出、宣告長度逾限而停住、恰為上限與多 1 位元組、非 2xx、逾時照舊;遞補層兩種處置);`test/unit-fetchQuotaJson.test.mjs`、`test/unit-fetchQuotaJsonContentLength.test.mjs`(額度查詢).

## R-VT-1 去除終端控制序列用 `src/stripVt.mjs`,不自寫去色碼之正則

1. **規則**:要從 CLI 或 AI 輸出取 JSON、比對行首或固定字樣者,先經 `stripVt`(`node:util` 之 `stripVTControlCharacters`,以 U+009B 切段後逐段套用再接回).只去色碼不足:清行、游標移動、顯隱游標、標題等序列留在文字內,其「[」會被當成 JSON 陣列起首.
2. **不得直接把內建函數套在全文**:它把單一字元 U+009B 也當成序列起首,連同其後之英數字一起刪除;JSON 字串值內可合法含該字元.
3. **站點全集與盤點指令**:`Grep "stripVt\(" src`(排除 `stripVt.mjs`)→ 9 站(`wkf/extractJsonLoose`、`parseOpencodeEvents`、`opencodeContext` 各 1,`filterOpencodeFree` 2,`opencodeDeny` 4);`Grep "stripVtLine\(" src`(排除同檔)→ 2 站(`failureDiag` 之 `tailOf`、`opencodeLimit` 之 `cleanLine`);`Grep "stripVTControlCharacters" src` → 只在 `stripVt.mjs`.
   **單行之診斷文字與日誌列用同檔之 `stripVtLine`**(2027-01-02):先去 `ESC[參數 中介字元 終止字元` 之序列(含下列第 4 點內建函數不認得者),再經 `stripVt`(標題、超連結、冒號參數之色碼、字元集切換).**須逐行使用**:未終止之標題序列會去到其後之終止符,整份文字一次處理會吃掉其間各行.**取 JSON 不得用它**:緊接於 ESC 之 `[1,2]` 會失去前段.
   **不得逐段直接套用而不處理耗時**:內建函數遇未終止之標題序列會一路掃到結尾,n 個即掃 n 次(實測 400 KB 約 18 秒,且為同步).`stripVt` 於最後一個終止符之後改以 ESC 切開逐一處理,結果逐字相同而耗時與長度成正比.
4. **已知限制**(內建函數之行為,`stripVt` 不另補;測試釘住現況.`stripVtLine` 不受第一項影響):
   - 不認得 `ESC[!p`、`ESC[ q`、`ESC[X`、`ESC[d`、`ESC[@`,留在原處;
   - 未終止之標題序列(`ESC]0;…`)一直去到其後第一個 BEL 或 ST,其間文字一併遺失;
   - ESC 緊接 `[1,2]` 時失去陣列起首.
5. **對應測試**:`test/unit-stripVt.test.mjs`(各序列、已知限制各例、一般文字與 JSON 逐字不變、U+009B 後之文字保留、隨機組合 20000 筆與內建函數逐字相同、2 MB 未終止之標題序列、取 JSON 等四個使用檔之接線、`stripVtLine` 之各序列);`stripVtLine` 之接線見 `test/unit-opencodeLimit.test.mjs`(行首、`level=` 之前、值之前、行尾各夾七種序列)與 `test/unit-failureDiag.test.mjs`(`tailOf`).

## R-LOOSEJSON-1 自回覆文字取 JSON 不改動字串值

1. **規則**:`src/wkf/extractJsonLoose.mjs` 去除終端控制序列(R-VT-1)後,依序:
   - 以原文整段 `JSON.parse`,成功且為物件或陣列即回傳;
   - 不成則自第一個 `{` 或 `[` 起以括號配對取第一個完整片段.配對時,字串**外**之 code fence 標記(三個反引號,與緊接其後之 `json`)不列入片段;字串**內**者為值之一部分,原樣保留.
   - 字串內外自第一個開括號起追蹤,其前之說明文字含未配對之引號者不影響判斷.
2. **不得預先刪去全文之標記**:字串值內之標記會一併消失而解析照樣成功,回覆之值含程式碼片段時內容被改動,呼叫端看不出來.
3. **其餘不變**:只收物件與陣列;純量、括號未閉合(截斷)、片段不合法皆回 `null`,不拋錯;只取第一個完整片段,不合法時不再試其後者.
4. **站點全集與盤點指令**:`Grep "extractJsonLoose" src` → 實作 `wkf/extractJsonLoose`、呼叫 `wkf/parseJsonArray`、預設值 `wkf/callAiWithFallback` 之 `parse`,其餘為註解;`Grep "replace\(/[^/]*\x60\x60\x60" src` → 0 站(不得有預先刪去標記之寫法).`wkf/salvageTruncatedArray` 以原文掃描,原即不刪標記.
5. **已知限制**(測試釘住現況):一段 JSON 被切成數個圍欄時,夾在片段內者只略過標記與緊接之 `json`;其他語言名、說明文字、`~~~` 或多出之反引號留在片段內而不合法,回 `null`.包在外圍之 `~~~` 與其他語言名不影響(在第一個開括號之前或片段之後).
6. **驗證方式**:改前改後以同一批隨機輸入逐值比對——值內不含標記者兩者相同;值內含標記者,改後恆等於原值.
7. **對應測試**:`test/unit-extractJsonLoose.test.mjs` F1～F6(F6 為固定種子之隨機輸入)、`test/unit-parseJsonArray.test.mjs`、`test/unit-callAiWithFallback.test.mjs`(遞補層取得之值).
