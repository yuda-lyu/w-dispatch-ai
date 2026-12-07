# 規則帳本:公開庫與發布包不含個人 email／帳號名(R-PRIVMAIL-1)

本檔自 2026-12-04(第 863 項)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

## R-PRIVMAIL-1 範例與文件一律用保留網域之示意值

1. **規則**:本套件倉庫公開,`src/`、`docs/`、`dist/`、`sgud/`、`test/` 亦隨 npm 包發布.①JSDoc `@example`(引數與 `// =>` 示意輸出)、README、`sgud/`、測試夾具之 email 一律用保留網域之示意值(例:`user@example.com`),不貼本機實跑所得之帳號;②行註解記實測結果時只寫事實(例:兩帳號不同),不寫帳號名(email 之 @ 前段);③唯一刻意保留者為 `SECURITY.md` 之聯絡方式(恰 1 處);④改 `src/` 之 JSDoc 後,`docs/` 依建置步驟重產(`script.txt` 之清空、jsdoc、rollup、複製 dist 四步;不含其後之 git 與 deploy 列),不手改 `docs/`.
2. **盤點**:`npx mocha --no-parallel test/unit-noPersonalEmail.test.mjs`(E1 掃描器自測;E2 全庫除 `SECURITY.md` 外無「@ 加常見郵件網域」之字串,含 `docs/`、`dist/`、`sgud/`;E3 `SECURITY.md` 恰 1 處;E4 三個 `getQuota*` 範例以示意值呼叫;E5 暫存夾〔根 `tmp`、`test/_tmp`、`test/tmp`〕不掃描——不入版控、不發布,`test/tmp` 為假 CLI 之落點,平行時走訪到被刪中之夾即 `ENOENT`).掃描器單一實作 `test/tools/personalEmailScanForTest.mjs`;失敗時只列「檔:行」,不印命中字串.
3. **站點全集**(以示意值呼叫之 email 參數範例):`src/quota/getQuotaClaude.mjs`、`src/quota/getQuotaCodex.mjs`、`src/quota/getQuotaAntigravity.mjs`(含示意輸出一列);另 `getQuotaAntigravity.mjs` 檔頭【為何不走 Gemini CLI 憑證】段之行註解不寫帳號名.
4. **盲點**:①只認掃描器列出之常見郵件網域,自有網域之信箱抓不到;②單獨出現之帳號名(無 @)無法以樣式偵測,靠本條②與審查;③拆成兩段字串相接者不算(測試夾具即以此寫法組出).
