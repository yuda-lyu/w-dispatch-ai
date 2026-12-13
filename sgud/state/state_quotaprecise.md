# 現況(state)——`getQuotaClaude` 之精確百分比與 `lockedReason`(dai1139c,2026-12-13)

> 類型:額度查詢之讀數精度.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_quotaprecise.md` R-QUOTAPREC-1;README 第 126 條.只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.153(已發布);本節改動未發布(README 第 126 條,預計 1.0.154;版號與發布由主控處理).
- **任務**:主控任務 20261213105942 之 dai1139c 第三輪裁示 3(排程第 1144 項(a)).
- **改動**:`src/quota/getQuotaClaude.mjs`——`usedPercent` 取端點之精確欄位(`limits[]` 之 `percent_precise`、頂層舊欄位之 `utilization_precise`),僅限有限 number,否則退回整數欄位;窗口新增 `lockedReason`(Claude 窗口獨有;頂層舊欄位 `locked_reason` 為字串才取,`limits[]` 恆為空字串);頂層舊欄位之 `severity` 有給即用、否則由 `usedPercent` 推導.行為變更(Breaking changes):Claude 窗口之 `usedPercent`／`remainingPercent` 由整數變為可帶小數,窗口多一欄;額度預檢(`subQuotaGate` 之 ≥ 門檻判定)比修前略寬鬆.
- **到 100% 不等於已拒絕**:確知額度用盡之訊號是推論回應標頭 `anthropic-ratelimit-unified-status: rejected`(`stream-json` 之 `rate_limit_event.rate_limit_info.status`),本函數讀不到;已載於檔頭註解與 README 第 126 條③、額度查詢節.
- **文件與測試**:檔頭【百分比之精度與「到100」之意義】段;README 第 126 條、額度查詢節之結果結構與「Claude 給已用 %」句、預檢表列;`test/unit-getQuotaClaude.test.mjs` 新增 12 案(8 案新行為＋4 案 mutcheck 補案)、夾具 `FIXTURES_CLAUDE_PRECISE`;額度測試檔全綠.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| Claude 窗口之 `usedPercent` 取精確值、無效者退回整數、精確值 0 取 0 | `rulebook_quotaprecise.md` R-QUOTAPREC-1①② | `test/unit-getQuotaClaude.test.mjs`(`limits[]` 與頂層各二案) |
| `lockedReason` 與頂層 `severity` | R-QUOTAPREC-1③ | 同上(3 案) |
| 100% 不等於已拒絕(註解與 README 載明;99.6 不被推導為 `exhausted`) | R-QUOTAPREC-1④ | 同上(severity 案) |
| 既有整數形狀不變 | R-QUOTAPREC-1① | 同上(既有夾具案) |

## 三、已知待辦

- **回退整數時仍為進位值**:端點未給精確欄位(舊回應形狀或欄位改名)時 `usedPercent` 為進位值、可能高估至多 1 個百分點;偵測改名需實際比對端點新回應,本輪僅唯讀實查一次.
- **下游說明同步(屬各該套件維護方,本輪不改他套件)**:`w-trade-adaptivess` 內「進位後之顯示值」之說明部分過時;`w-manage-ai`、`w-trade-adaptivess` 之整數門檻比較仍正確、略寬鬆;技能 `dispatch-claude` 若載有 `getQuotaClaude` 窗口形狀說明須補 `lockedReason` 與小數(主控).
