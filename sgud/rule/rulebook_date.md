# 規則帳本:日期處理用 wsemi 日期函數(R-DATE-1)

本檔自 2026-12-04(排程第 846 項)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

來源:使用者 2026-12-03 裁示(第 846 項)——日期處理優先用 wsemi 之日期函數,不在各套件自寫曆法運算;`dayjs` 由 wsemi 統一提供,自有套件不另宣告.

## R-DATE-1 曆法運算與「今日」字串用 wsemi,不自寫;不直接依賴 dayjs;IANA 時區換算維持 `Intl`

1. **規則**:①日期加減、月末日、日期是否存在、「今日」字串等曆法運算,一律用 wsemi 之函數(`nowDay2str`、`isday`、`ismonth`、`istime`、`addDay`、`addMonth`、`addYear`、`getMonthLastDay`、`getTimeBetween` 等);②`src`／`test`／`toolg` 不 `import` `dayjs`,`package.json` 不宣告 `dayjs`;③以指定之 IANA 時區把牆上時間換算為絕對時刻(含夏令空窗之回驗)wsemi 無對應函數,維持 `Intl`＋`Date.UTC`;④改用 wsemi 後,年份超出 0000～9999 或無效輸入由 wsemi 回 `false`／`''`,依此判失敗者以測試釘住.
2. **盤點指令**:`git grep -nE "getFullYear|getUTCFullYear|getMonth|getUTCMonth|getDate\(|getUTCDate|setUTCFullYear|Date\.UTC|padStart\(|from ['\"]dayjs" -- src`
3. **站點全集**(2026-12-04):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/wkf/createUsageCounter.mjs` 預設日期與退用日期 | 主機本機時區之今日 `YYYY-MM-DD` | 已套:`nowDay2str`(原自寫字串已刪) |
| `src/claudeLimitUntil.mjs` `wallToUtc` 之日期是否存在(如 2 月 30 日) | 曆法判定 | 已套:`isday`(原以 `Date.UTC` 建立後比對月日,已刪);`padStart` 只組其輸入字串 |
| `src/claudeLimitUntil.mjs` `zoneWall`／`wallToUtc` 之偏移推算與回驗、粗算選年(`Date.UTC`、`getUTCFullYear`) | IANA 時區換算 | 刻意不套(規則③;wsemi 無「牆上欄位＋IANA 時區 → 時刻」函數) |
| `src/describeNonJsonBody.mjs` `padStart` | 十六進位字串 | 不適用(非日期) |
| 其他 `Date.now`、`Date.parse`、`toISOString` | 時刻戳與毫秒期間 | 不適用(非曆法運算) |

4. **語意核對**(改寫前後;L3 對拍 4 個主機時區):`createUsageCounter` 6000 個時刻只在年份 <1000 不同(補零);`claudeLimitUntilOf` 6004 組只在所指日期落在 10000 年時不同(原回 `+010000-…` 字串,今回 `null`).`isday` 之前置判定與其後之牆上時間回驗重疊:拿掉回驗者夏令空窗測試轉紅;拿掉前置判定者只在年份超出 0000～9999 可觀察.
5. **對應測試**:`test/unit-dateByWsemi.test.mjs`(S1 預設日期 10 組多時區＋退用路徑＋同一實例跨午夜分兩日;S2 閏年、世紀、跨月跨年、不存在之日期、年份界線;S3 結果與主機時區無關);子行程執行器 `test/tools/dateTzRunnerForTest.mjs`(多時區以子行程 `env.TZ` 指定並斷言偏移已生效);回歸:`test/unit-createUsageCounter.test.mjs`、`test/unit-subQuotaGate.test.mjs`(claudeLimitUntilOf 節).
6. **變異驗證**(10 項全殺死):預設日期改 UTC 日、退用日期改 UTC 日、預設／退用日期每實例只取一次、拿掉 `isday` 前置檢查、改以本機時間判日、拿掉牆上時間回驗、日／月／年不補零.
7. **已知限制**:①`nowDay2str`(經 `dayjs`)受行程內全域 `dayjs` 外掛影響——宿主載入 `preParsePostFormat` 並設阿拉伯文語系時,以 `src` 深層匯入者之日期鍵會變為非 ASCII 數字(打包之 `dist` 內含自己的 `dayjs`,不受影響);`dayjs` 不可用或其格式化外掛拋錯時,`bump`／`today` 之預設日期路徑會外拋;②粗算選年之 `Date.UTC` 仍把年份 0～99 對映為 19xx(僅假想時鐘).
8. **夏令重疊(同一牆上時間出現兩次)之現行行為**:回其中之一——撥慢後 UTC 偏移為負之時區取較早之時刻,零或正者取較晚之時刻(偏移由「牆上時間當 UTC」起算所致).2027 年全部 IANA 時區之重疊 124 處實測:負偏移 53 處全取較早、零偏移 10 處與正偏移 61 處全取較晚.檔頭已照此敘述,以 `test/unit-subQuotaGate.test.mjs`「夏令重疊」案釘住(New_York 取較早、London 與 Sydney 取較晚).原記「一律取較早」為單一時區之概括,已更正(2026-12-04).
