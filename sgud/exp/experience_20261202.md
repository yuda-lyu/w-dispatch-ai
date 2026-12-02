# 累積經驗(2026-12-02 自 experience.md 抽出)

> 逐字搬移,節號與標題不變,不刪內容;主檔見 `sgud/exp/experience.md`.

## 2026-11-24 tdai3:免費池重新盤點與 agy 真防寫(排程第 341、445 項;帳本 `rulebook_opencodefree.md` R-OCFREE-2⑦、`rulebook_agyreadonly.md` R-AGY-5)

- **有限度外部呼叫之作法(opencode 免費模型 ≤ 30、agy ≤ 15 次)**:先備好「證據檔＋次數守門」再呼叫——`./tmp/tdai3/lib.mjs` 之 `guard(svc)` 於每次呼叫前讀證據 JSONL 計次、達上限即拋錯,`record()` 追加一行(模型、目的、結果、耗時、檔案是否落地);所有呼叫一律經本套件之 `dispatchOpencode`／`dispatchAntigravity`(生產路徑,附帶 `--print-logs` 額度偵測與 `denied` 判別)而非手組命令列;目錄查詢與官方文件 GET 不計次但以 `counted:false` 備註.額度字樣(`quota`／`rate-limit`、agy 之 `RESOURCE_EXHAUSTED`)出現即以離開碼 3 停.失敗之呼叫(agy 第 1 次因 OAuth 刷新網路逾時)照算次數.
- **先讀官方 Privacy 再決定能送什麼**:`tidepool-alpha-free` 之 CLI 四項實測送完後才讀到官方〈Zen〉Privacy 載明「collected data is retained and used to improve the model」(iceman 同),已無法補救(所送皆為無害固定提示詞,但違反「訓練類只送回覆」之界線精神).**下次順序:查目錄 → 讀官方 Privacy／Free models 段(`curl -sL https://opencode.ai/docs/zen/` 以 `html2txt` 去標籤後 Grep 模型名) → 才決定每個候選可送之提示詞範圍**.官方文字:hy4 為零保留不訓練;beam 保留 30 天不訓練;deepseek 零保留不訓練;其餘 stealth／NVIDIA 試用者皆為「改進模型」類.
- **脈絡長度校準:字元／token 比隨文字而異**:本輪偽隨機英文常用字句 120 萬字元 → 伺服器回報 278235 token(扣系統提示約 3.5 萬 ≈ 4.9 字元/token);先前 OpenCode Go 實測偽隨機句約 2.96、舊測資約 2.2.**不可沿用舊比值**,先以約 1/4 上限之小尺寸呼叫校準再換算目標;`--format json` 之 `step_finish.part.tokens.total` 為伺服器回報之總 token(含系統提示).450 萬字元 → 950292(型錄上限 1048576 之 90.6%),一次命中、未需第二次修正.覆寫 `limit{context:1048576, output:8000}` 並 `outputTokenMax` 8000 令本機不先壓縮.
- **新版 opencode 寫檔金絲雀之形狀**:1.0.109 起 `ask` 被自動拒絕回 `errorType 'denied'`(`ok:false`、stdout 空),不再是舊條目註解之「回空字串而 `ok:true`」;新條目註解與測試依新形狀記(舊條目註解未改,屬歷史實測).
- **agy 權限引擎(官方〈Agent permissions〉頁)**:`write_file`、工作區內 `command`(終端機沙箱內)預設為「Ask(工作區內自動允許)」,headless 下 Ask 一律自動拒絕——故 `skipPermissions:false` 只擋**工作區外**;deny 優先於 ask／allow、任何模式皆擋(含 `--dangerously-skip-permissions`,實測);**只 deny `write_file` 不夠**,模型改走 shell 繞過(實測 70s 落地),`command(*)` 缺一不可.`--settings` 接內聯 JSON(本次工作階段限定、不存檔),Node `spawn` 於 Windows 傳含雙引號之 JSON 實測無須額外跳脫.被擋時模型回說明文字、`ok:true`、stdout 非空(與工作區外自動拒絕之空輸出不同)——判被擋用「檔案是否落地」.`--mode plan` 只在提示詞前加 `/plan`,不是防線.
- **agy 登入權杖過期之診斷**:第 1 次呼叫回「Authentication required … Waiting for authentication (timeout 60s)」,`~/.gemini/antigravity-cli/cli.log` 見 `keyringAuth: loaded token … expired=true` 與 `token refresh failed due to network error: Post "https://oauth2.googleapis.com/token": dial tcp … connectex`(瞬時網路逾時,非需重新登入);數十秒後(期間 `quota-agy` 之 `/usage` 成功)重試即成.遇此訊息先看 `cli.log` 是否為網路刷新逾時,不要當成須互動登入.
- **OS 層唯讀工作區之實驗**:`icacls <夾> /deny "<使用者>:(OI)(CI)(WD,AD,DC)"` 令本使用者無法新增／寫入／刪除,`icacls <夾> /remove:d <使用者>` 還原;**重建夾具(`rmSync`)前必先還原 ACL**,否則刪除失敗;腳本內以 `writeFileSync` 自測拒絕(`EPERM`)/還原後成功.
- **任務書版號與實況不符**:任務書稱「完成後發布 1.0.111」,但 `npm view w-dispatch-ai time` 顯示 1.0.111 已於 2026-11-23 21:10(+8)發布、`package.json` 亦為 1.0.111;README「未發布」標題依 `unit-readmeVersions` 之提示規則須寫大於 `package.json` 版號者,故寫「預計 1.0.112」並請主控裁示.派工前以 `npm view <pkg> time` 核對最新版號.
- **新增內建條目前先 Grep 條數字面**:條數 35 散落於 `unit-providersOpencodeFreeEntries`、`unit-providersOpencodeGoDocs`(README／`resolveProviders` JSDoc 字面)、`unit-providersOpencodeGoEntries`、`unit-patchCatalogueConfig`(`[35, []]` 形狀,`\b35\b` 才抓得到)與 README 量級感受(35／27／175／135／8.75／6.75);另有結構斷言釘條目鍵集合(`unit-agyFailShapes` 之 `Object.keys(...)`):改條目欄位前先搜.
- **守門攔截**:`echo … >` 寫自測檔被 `bash-write` 擋、`sed -i` 被擋——改把自測寫進 `.mjs` 內、以 Edit `replace_all` 取代 `sed -i`.

