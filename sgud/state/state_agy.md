# 現況(state)(類型:agy 提示詞傳法 promptVia 與 stdin 路徑(ke342,Gitea #94))

本檔自 2026-11-07 ke342 起單列(全域 §14:依功能類型分檔);索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 〇之7、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| agy 提示詞傳法 `promptVia` 與 stdin 路徑(stream-json)(ke342);Gemini 4 Hydrogen 條目(da-hy,Gitea #137) | `sgud/state/state_agy.md` | 2026-11-13 da-hy(Gitea #137):內建新增 `agy:gemini-4-hydrogen-high`(37 → 38 條),本機實測(簡答、寫檔金絲雀分工作區內外、額度對照)寫入條目註解,未發布;2026-11-07 ke342(Gitea #94):`dispatchAntigravity` 新增 `promptVia`(argv／stdin／auto,預設 auto)與結果欄 `raw`;stdin 路徑只看 `result` 事件判成敗、無 result 一律失敗、extraArgs 衝突旗標拒絕、agy 最低版本 1.1.15 與舊版明確錯誤;待辦:是否改預設 stdin、未驗證形狀、用量欄位;2026-11-24 tdai3:新增 `readOnly` 真防寫(內建 5 條目自帶,見 `state_tdai3.md`、R-AGY-5) |

## 一、版本與未發布之改動

- 2026-11-07 ke342(Gitea #94,使用端建議;**未發布**,版本號與發布由主控處理):`dispatchAntigravity` 新增選項 `promptVia`(`'argv'`／`'stdin'`／`'auto'`,預設 `'auto'`)與結果欄 `raw`;新增內部模組 `src/parseAgyStream.mjs`(解析 `--output-format stream-json` 之 NDJSON)、`src/checkAgyStdinSupport.mjs`(`agy --version` 探測,門檻 1.1.15,只快取已確認支援者);`MAX_PROMPT_LENGTH`(30000)只在 argv 路徑檢查.README 行為變更第 68 條.

- 2026-11-13 da-hy(Gitea #137,使用端建議;**未發布**,版本號與發布由主控處理):內建 providers 新增 `agy:gemini-4-hydrogen-high`(置 `agy:gemini-3.8-flash-high` 之後、`agy:gemini-4-argon-high` 之前;不取代不刪除 3.8;不收 `-xhigh`),內建條目 37 → 38;`agyGroupOf` 規則未改(`gemini-*` → 「Gemini Models」,新增兩例測試).README 行為變更第 73 條.

- 2026-11-24 tdai3(主控任務 20261124014253,排程第 445 項;**未發布**,預計 1.0.112,版號與發布由主控處理;細節與驗證見 `state_tdai3.md`):`dispatchAntigravity` 新增選項 `readOnly`(預設 `false`;`true` 加 `--settings '{"permissions":{"deny":["write_file(*)","command(*)"]}}'`),**內建 5 個 agy 條目皆自帶 `readOnly: true`**(行為變更:工作區內寫入由放行落地改為被擋)——解決下方〈三〉原待裁示之「`skipPermissions:false` 只擋工作區外」。帳本 R-AGY-5;README 第 90 條。

- 2026-12-19 da1374(第 1374 項,使用端需求;**未發布**,預計 1.0.164,版本號與發布由主控處理):內建 providers 新增 `agy:gemini-helium-high`(置 `agy:gemini-4-carbon-high` 之後、`agy:claude-sonnet-5-5-high` 之前;`readOnly: true`;不收 `-xhigh`),內建條目 40 → 41;`agyGroupOf` 規則未改(`gemini-*` → 「Gemini Models」).README 第 136 條。

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 | 狀態 |
|---|---|---|---|
| `agy:gemini-helium-high` 條目(位置、欄位比照 Hydrogen、經假 agy 之旗標、歸組「Gemini Models」、額度閘門正反例與同組帳、README 第 136 條、條目註解) | R-AGY-1(Helium 段) | `test/unit-providersAgyHelium.test.mjs`(10 案) | 完成(2026-12-19);本機 agy 1.6.1 實測各 1 次:簡答、`readOnly` 金絲雀(工作區內建檔被擋、未落地)、呼叫前後讀「Gemini Models」兩窗口上升 |
| `agy:gemini-4-hydrogen-high` 條目(位置、欄位、3.8 仍在、條目數 38、註解標〔提出端〕／〔本機 2026-11-13〕、README 第 73 條、公開庫不含使用端專案名) | R-AGY-1(Hydrogen 段) | `test/unit-agyFailShapes.test.mjs`(新 1 案)、`test/unit-providersHydrogenDocs.test.mjs`(4 案)、`test/unit-subQuotaGate.test.mjs`(`agyGroupOf` 加例)、三個條目數檔 | 完成;本機實測:`resolveCatalogue({ pick })` 回 1 條／skipped 0、簡答 5 次成交、寫檔金絲雀(工作區外被擋、工作區內放行,三個 Gemini 條目一致)、額度對照(Argon 不動、「Gemini Models」5 小時窗口上升) |
| **`readOnly` 真防寫**(`--settings` 帶 `permissions.deny[write_file(*), command(*)]`;預設 false、內建 5 條目自帶 true;無效值 `params`;與 `extraArgs` 自帶 `--settings` 並用 `params`) | R-AGY-5(`rulebook_agyreadonly.md`) | `test/unit-dispatchAntigravityReadOnly.test.mjs`(13 案)、`test/unit-agyFailShapes.test.mjs`(Hydrogen 條目鍵集合) | 完成(2026-11-24);本機 agy 1.5.12 實測 13 次(Hydrogen、Argon、3.8 寫入工作區內被擋、讀取照常;只 deny `write_file` 被 shell 繞過;併 `skipPermissions:true` 仍擋;OS 層唯讀副本亦擋但不提供);Claude 兩條目未實測 |
| `promptVia` 分流(argv／stdin／auto,無效值回退 auto) | R-AGY-4 規則 1～3(`rulebook_agy.md`) | `test/unit-dispatchAntigravityStdin.test.mjs` A 節(6 案) | 完成;`argv` 路徑逐位元不變(既有 `unit-dispatchAntigravity` 全綠,僅 `prompt too long` 案改帶 `promptVia:'argv'`) |
| stdin 單行 NDJSON、輸出解析、判成敗(只看 `result`;無 `result` 一律失敗;validate 在改寫後) | R-AGY-4 規則 3～5、8～9 | 同檔 B、C 節(10 案)＋`test/unit-parseAgyStream.test.mjs`(8 案) | 完成;經遞補層驗過(`next-key/exec` 換下一條目) |
| `extraArgs` 衝突旗標拒絕 | R-AGY-4 規則 6 | 同檔 D 節(3 案) | 完成 |
| agy 最低版本 1.1.15、舊版明確錯誤、探測快取與 fail-open、未知旗標錯誤改寫 | R-AGY-4 規則 7 | 同檔 E 節(5 案) | 完成;門檻出自 `agy changelog` 1.1.15,輸入訊息形狀僅 1.5.2 實測 |
| `quotaGate`(#93)在兩路徑相同 | R-AGY-4 規則 10、R-SPAWNGATE-6 | 同檔 F 節(1 案) | 完成 |
| 本機真 agy 驗證(2026-11-07,agy 1.5.2,`gemini-3.8-flash-low`) | R-AGY-4「對應測試」末項 | `tmp/` 腳本(不入庫):stdin 短提示詞、預設 auto 之 36060 字元、argv 短提示詞各 1 次皆 SUCCESS;原始協定 37504 字元 1 次 SUCCESS | 已驗 |

## 三、已知待辦

- **~~agy「防寫」只擋工作區外~~(已於 2026-11-24 tdai3 以 `readOnly` 處置,見 R-AGY-5、`state_tdai3.md`;餘:直接呼叫 `dispatchAntigravity` 之預設是否改為「`skipPermissions:false` 時自動 `readOnly`」待主控裁示、Claude 兩個 agy 條目未實測、舊版 agy 之 `--settings` 最低版本未查)**。以下為原待裁示全文(2026-11-13 da-hy 本機金絲雀,agy 1.5.7;保留作歷史):Hydrogen、`gemini-3.8-flash-high`、`gemini-4-argon-high` 三者於同一條件(`skipPermissions:false`、`addDirs:['.']`＝cwd)下,要求寫到**工作區內**(cwd)之檔皆放行落地(`ok:true`、檔案存在);要求寫到**工作區外**之絕對路徑皆被擋(stdout 空、stderr 帶 `write_file` permission `auto-denied`、檔案未落地).即各 agy 條目註解與帳本所稱「防寫」不含工作區內寫入——2026-08-15／2026-10-16 之舊金絲雀當時之路徑位置未記,無法判斷是 agy 行為於 1.5.x 改變或舊測試寫的是工作區外.影響:以 `addDirs:['.']` 派 agy 條目且提示詞引導寫檔者,檔案會落在 cwd.**本輪不改既有條目行為**(派工之〈不得改變〉),列主控裁示:是否於條目註解與 README 補寫「只擋工作區外」、或另案以 `addDirs` 收窄工作區(如給唯讀副本)作為真防寫.

- **~~agy 1.6.1 之 `agy models` 已不列 `gemini-3.8-flash-*`、`gemini-4-argon-*`、gpt-oss~~**(已於 2026-12-23 da1472b 處置:兩條目移除,範例 slug 改為現行者,見 `rulebook_agy.md` R-AGY-1〈下架〉;以下為原文)(2026-12-19 da1374 查型錄時發現):內建 `agy:gemini-3.8-flash-high`(下游引用之 id)、`agy:gemini-4-argon-high` 是否仍可呼叫未知(本輪未呼叫);下架或改條目須以實際請求為準(R-PROVIDERS-1),待主控裁示。README／JSDoc 之範例 slug(`gemini-3.8-flash-*`、`gemini-4-argon`)同列。
- **是否把預設改為 `'stdin'`**(與其餘三家 CLI 轉接器一致、並消除「含大量引號而長度未過 30000」的轉義膨脹 `ENAMETOOLONG` 漏網):待使用者確認各機 agy ≥1.1.15 且接受行為變更(`extraArgs` 自帶輸出旗標者衝突、輸出由純文字改為 NDJSON 解析、舊版 agy 上原本可用者變錯誤).改預設時須同步改既有以 argv 為前提之測試(假 agy 須改為 stream-json 形狀).
- **未驗證形狀**:stdin 路徑下權限閘門擋下(`skipPermissions:false`)、agy 自身 `--print-timeout` 到時、額度用盡之事件形狀;1.1.15～1.5.1 之輸入訊息形狀;`message.content` 陣列形式;重複 `--output-format` 之 last-wins.
- **用量**:agy 之 `usage` 目前只留在 `raw`,未進結果之 `usage` 欄(該欄在遞補層與工作流以 API 類形狀消費);要供 `createUsageCounter` 需另案定欄位與消費端.
- 他套件之上限(例如呼叫端調度層對 agy 提示詞長度的一致性檢查)不在本套件,由主控另案通知.
