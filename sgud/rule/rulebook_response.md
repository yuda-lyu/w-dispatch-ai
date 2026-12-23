# 規則帳本:讀取外來回應與輸出(R-BODYCAP-1、R-VT-1)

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
3. **站點全集與盤點指令**:`Grep "stripVt\(" src`(排除 `stripVt.mjs`)→ 5 站(`wkf/extractJsonLoose`、`opencodeDeny`、`parseOpencodeEvents` 各 1,`filterOpencodeFree` 2);`Grep "stripVTControlCharacters" src` → 只在 `stripVt.mjs`.
   未套:`failureDiag.mjs` 與 `opencodeLimit.mjs` 仍為自寫之正則(涵蓋範圍較只去色碼者廣,用於診斷尾段與日誌列),本輪未改.
   **不得逐段直接套用而不處理耗時**:內建函數遇未終止之標題序列會一路掃到結尾,n 個即掃 n 次(實測 400 KB 約 18 秒,且為同步).`stripVt` 於最後一個終止符之後改以 ESC 切開逐一處理,結果逐字相同而耗時與長度成正比.
4. **已知限制**(內建函數之行為,不另補;測試釘住現況):
   - 不認得 `ESC[!p`、`ESC[ q`、`ESC[X`、`ESC[d`、`ESC[@`,留在原處;
   - 未終止之標題序列(`ESC]0;…`)一直去到其後第一個 BEL 或 ST,其間文字一併遺失;
   - ESC 緊接 `[1,2]` 時失去陣列起首.
5. **對應測試**:`test/unit-stripVt.test.mjs`(各序列、已知限制各例、一般文字與 JSON 逐字不變、U+009B 後之文字保留、隨機組合 20000 筆與內建函數逐字相同、2 MB 未終止之標題序列、四個使用檔之接線).
