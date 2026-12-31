# 規則帳本(類型:opencode 脈絡壓縮之旗標 `compacted`)

> 2026-12-31 da2070 建立.需求出處:使用端以長材料派審查,工作階段中途被 opencode 自動壓縮成摘要後仍回 `ok: true`,呼叫端無從得知結論只依摘要而得.主檔索引見 `sgud/rule/rulebook.md`.

## R-OCCOMPACT-1 事件流有壓縮標示者,結果加 `compacted: true`

1. **判準單一來源**:`src/opencodeCompact.mjs` 之 `isCompactLine`.事件流(`--format json`)之 text 事件,其 `part.synthetic` 為 `true` 且 `part.metadata.compaction_continue` 為 `true`,才算壓縮標示.不比對摘要文字(如「## Objective」):模型可能自行寫出同樣標題,工具輸出亦可能含同樣字樣.
2. **只在本來就取得事件流時判**:`detectTruncation: true`(轉接器改寫為 `--format json`)或呼叫端於 `extraArgs` 自給 `--format json`.其餘不判,不自動加旗標,不為此多起行程(`opencode export` 之訊息另有 `mode: 'compaction'`,須多起一個行程,不採用).
3. **為真才加欄**:沒有壓縮、沒有事件流者結果無此鍵,不給 `false`(給 `false` 會被讀成「確定沒有壓縮」,而已知限制所列情形判不到).
4. **只加欄**:`ok`、`errorType`、`stdout` 等既有判定與內容不變;失敗結果(`incomplete`、`exec`、`validation` 等)亦帶.
5. **每次嘗試重新判讀**:轉接器之重試於 `onAttemptStart` 清空,結果只反映最後一次嘗試.
6. **殘留有上限**:監看器只留尚未換行之尾段,上限 65,536 字元;不累積整份輸出.
7. **帶出**:`dispatchAiFallback`、`createAiCaller` 以展開透傳,不另寫;工作流之單一名額 `src/wkf/callAiWithFallback.mjs` 之回傳為白名單,故該處另列一行(為真才加,同 `envDown`).新增結果欄位時,此白名單為必查站點.
8. **已知限制**(壓縮了而沒有標示):續接既有工作階段且伺服器回報超出脈絡者(讀原始碼所得,未實測)、子代理之工作階段、使用者外掛關閉壓縮後續跑者、預設輸出格式.故 README 與 JSDoc 寫「沒有此欄不代表沒有壓縮」.

- 證據(opencode 1.19.6):以本機假 OpenAI 相容服務造「用量逾上限」與「伺服器回報超出脈絡」兩種壓縮,事件流皆有此標示;真實服務一次(crux-alpha-free 約 104 萬 token)同.升級 opencode 時須以同法重驗:標示為 opencode 內部欄位,官方文件未載.
- 盤點指令:`rg -n "createCompactWatch|isCompactLine|'compacted'|compacted: true" src`;站點全集:`src/opencodeCompact.mjs`(定義與匯出)、`src/dispatchOpencode.mjs`(建立、餵入、清空、加欄)、`src/wkf/callAiWithFallback.mjs`(帶出).
- 判準:已套＝上列三檔;刻意不套＝其餘三家 CLI 與 REST(本條只涉 opencode 之事件流).
- 對應測試:`test/unit-opencodeCompact.test.mjs`(C1 單行判讀、C2 監看器、C3 加欄、C4 不加、C5 其餘欄位與回調不變、C6 重試、C7 各層帶出);假執行檔情境在 `test/tools/fakeOpencodeEventsForTest.mjs` 之 `compacted`、`compacted-length`、`compacted-error`、`compact-words`、`compacted-once`.
