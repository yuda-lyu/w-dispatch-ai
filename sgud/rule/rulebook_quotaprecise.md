# 規則帳本:`getQuotaClaude` 之精確百分比與 `lockedReason`(R-QUOTAPREC-1)

> 類型:額度查詢之讀數精度(2026-12-13 dai1139c,排程第 1144 項(a);主控任務 20261213105942 第三輪裁示 3).索引見 `sgud/rule/rulebook.md`;現況見 `sgud/state/state_quotaprecise.md`;README 第 126 條.

## R-QUOTAPREC-1 Claude 額度窗口之已用百分比取精確值,到 100% 不等於伺服器已拒絕

- **規則**:
  - ①**精確值優先**:`src/quota/getQuotaClaude.mjs` 之 `usedPercent` 取端點之精確欄位——`limits[]` 項目之 `percent_precise`、頂層舊欄位之 `utilization_precise`(小數一位,例 73.4);`remainingPercent` 由 `toQuotaWindow` 由其推得(四捨五入至小數 2 位,例 26.6).依據(2026-12-13 本機唯讀實查):端點之整數百分比為**無條件進位**——同一回應 `percent` 為 74 而 `percent_precise` 為 73.4,頂層 `seven_day.utilization` 74 而 `utilization_precise` 73.4.
  - ②**只採有限之 number**(單一判定處 `pickUsedPercent`):字串(`'73.4'`)、`NaN`、`Infinity`(JSON 之 `1e999`)、`null`、缺漏皆不採,退回整數欄位(即修前之行為;此時 `usedPercent` 仍為進位值,可能高估至多 1 個百分點);精確值為 `0` 即取 `0`(不因 falsy 退回整數);只有精確欄位而無整數欄位亦可用.整數欄位之有效性仍由 `toQuotaWindow` 判定(夾 0～100、非有效數字視為未知).
  - ③**`lockedReason`(Claude 窗口獨有)**:只有頂層舊欄位帶 `locked_reason`,字串才取、否則空字串;`limits[]` 端點無此欄,恆為空字串,項目內即使有同名鍵亦不讀;`toQuotaWindow` 不加此欄(Codex、agy 之窗口形狀不變).頂層舊欄位之 `severity`:該欄為字串即用,否則由 `usedPercent` 推導(沿用既有規則;精確值 99.6 推導為 `normal`,不再因進位為 100 而被推導為 `exhausted`).
  - ④**到 100% 不等於伺服器已拒絕**:確知額度用盡之訊號是推論回應之標頭 `anthropic-ratelimit-unified-status: rejected`(Claude Code 之 `stream-json` 輸出為 `rate_limit_event.rate_limit_info.status`);本函數只讀額度端點、讀不到該訊號.`usedPercent: 100`／`severity: 'exhausted'` 只是用量讀數,不證明下一次請求必被拒(亦不證明不會);註解與 README 須載明此點,用 100% 當門檻者自行承擔誤擋或誤放.
  - ⑤**預檢門檻之影響**:遞補層 `quotaGate` 判定「任一視窗 `usedPercent` ≥ 門檻(預設 95)即略過」,精確值使同一用量下之判定比修前略寬鬆(例 94.2% 修前讀 95 而被略過、現讀 94.2 而放行);此為預期之行為變更,README 第 126 條已列為 Breaking change 並寫明使用端須做之事(整數門檻比較無須改;`===` 比對整數、`Number.isInteger`、固定欄寬排版者須容許小數).
- **站點全集**(讀 Claude 窗口 `usedPercent` 之處):`src/quota/getQuotaClaude.mjs` 之 `fromLimitItem`(`limits[]`)與 `fromTopField`(頂層舊欄位)兩處,皆經 `pickUsedPercent`;額度預檢之下游 `src/subQuotaGate.mjs`(第 347、474 行取統一窗口之 `usedPercent`)經 `src/quotaJudge.mjs` 判定,不直接讀原始欄位.盤點指令:`Grep "pickUsedPercent|percent_precise|utilization_precise" src` 應僅命中 `getQuotaClaude.mjs`.
- **跨套件消費者盤點**(2026-12-13,Grep 同機全部自有套件原始碼目錄下呼叫 `getQuotaClaude` 或讀其窗口者;只讀、未改他套件):`w-manage-ai` `src/claudeRotate.mjs`(約第 20、26、41 行);`w-trade-adaptivess` `src/arsi/dispatchers.mjs`(約第 165 行 `pctOf`、199、705、781～792 行)與 `src/tools/quota.mjs`(約第 44 行).皆為數值之整數門檻比較,仍正確且略寬鬆;顯示字串現會帶小數;`w-trade-adaptivess` 內「進位後之顯示值」之說明部分過時,屬該套件維護方,本輪不改.
- **判準**:已套＝兩處皆經 `pickUsedPercent`、無效精確值退回整數、精確值 0 取 0、`lockedReason` 僅頂層字串、檔頭註解與 README 載明 ④;未套＝直接 `get(o, 'utilization')`／`get(it, 'percent')` 傳入 `toQuotaWindow`、以 truthy 判精確值(0 退回整數)、字串精確值被採用、`limits[]` 讀 `locked_reason`、註解稱 100% 即已拒絕;刻意不套＝Codex(`usedPercent` 原為小數)、agy(由 `remaining_fraction` 反推)不改.
- **對應測試**:`test/unit-getQuotaClaude.test.mjs`(新增 12 案(前 8 案釘住新行為,修前紅;後 4 案為 mutcheck 補案,釘住 `limits[]` 與頂層各窗口欄位〔`key`、`windowSeconds`、`resetAt`、`scope`、`active`、`severity`〕之傳遞與缺漏預設,屬修前即存在之行為、修前亦綠),前 8 案:`limits[]` 與頂層各「精確值優先」「無效精確值退回整數／精確值 0／只有精確值」、`limits[]` 之 `lockedReason` 恆空、頂層 `lockedReason` 非字串取空、頂層 `severity` 推導與 99.6 不為 `exhausted`、既有整數夾具行為不變);夾具 `test/tools/fakeServerForQuotaTest.mjs` 之 `FIXTURES_CLAUDE_PRECISE`;其餘額度測試(`unit-getQuotaCodex`、`unit-getQuotaAntigravity`、`unit-getQuotaAntigravityGroups`、`unit-toQuotaWindow` 與額度閘各測試檔)窗口形狀不變、全綠(七個額度測試檔共 140 案通過).
- 指令:`node node_modules/mocha/bin/mocha.js --no-parallel test/unit-getQuotaClaude.test.mjs --timeout 180000`.
