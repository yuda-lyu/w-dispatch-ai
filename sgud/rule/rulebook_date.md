# 規則帳本:日期處理用 wsemi 日期函數(R-DATE-1)

本檔自 2026-12-04(排程第 846 項)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

來源:使用者 2026-12-03 裁示(第 846 項)——日期處理優先用 wsemi 之日期函數,不在各套件自寫曆法運算;`dayjs` 由 wsemi 統一提供,自有套件不另宣告.

## R-DATE-1 曆法運算、「今日」字串與 IANA 時區換算用 wsemi,不自寫;不直接依賴 dayjs

1. **規則**:①日期加減、月末日、日期是否存在、「今日」字串等曆法運算,一律用 wsemi 之函數(`nowDay2str`、`isday`、`ismonth`、`istime`、`addDay`、`addMonth`、`addYear`、`getMonthLastDay`、`getTimeBetween` 等);②`src`／`test`／`toolg` 不 `import` `dayjs`,`package.json` 不宣告 `dayjs`;③以指定之 IANA 時區把牆上時間換算為絕對時刻一律用 wsemi `time2msTZ`(≥ 1.9.98;`disambiguation` 同 TC39 Temporal),不自寫 `Intl` 偏移推算、迭代與回驗(排程第 866 項;取代原「維持 `Intl`＋`Date.UTC`」);④年份超出 0000～9999 或無效輸入由 wsemi 回 `false`／`''`／`null`,依此判失敗者以測試釘住(注意 `null >= 數值` 為真假依數值正負而定,比較前須先判 `null`).
2. **盤點指令**:`git grep -nE "getFullYear|getUTCFullYear|getMonth|getUTCMonth|getDate\(|getUTCDate|setUTCFullYear|Date\.UTC|Intl\.|getTimezoneOffset|padStart\(|from ['\"]dayjs" -- src`
3. **站點全集**(2026-12-04,第 866 項後):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/wkf/createUsageCounter.mjs` 預設日期與退用日期 | 主機本機時區之今日 `YYYY-MM-DD` | 已套:`nowDay2str`(原自寫字串已刪) |
| `src/claudeLimitUntil.mjs` `wallToUtc`(牆上時間＋IANA 時區 → 時刻;空窗、重疊、無效時區、不存在之日期) | IANA 時區換算 | 已套:`time2msTZ`(原 `zoneWall`、偏移二次迭代、牆上時間回驗、`isday` 前置判定已刪) |
| `src/claudeLimitUntil.mjs` 粗算選年(牆上時間當 UTC;日超出當月者進位) | 曆法運算 | 已套:`addDay`＋`time2msTZ(…, 'UTC')`(原 `Date.UTC` 已刪) |
| `src/claudeLimitUntil.mjs` `untilOfClock`(只有時刻之形;2026-12-22 dq1467) | 指定時區之「今日」與昨日、明日之牆上時間 | 已套:`date2dayTZ`＋`addDay`＋`wallToUtc`(`time2msTZ`),不自寫偏移推算 |
| `src/claudeLimitUntil.mjs` `new Date(nowMs).getUTCFullYear()`、`padStart` | 讀現在之 UTC 年、組日時字串 | 刻意不套(讀欄位與字串組合,非曆法運算) |
| `src/claudeLimitUntil.mjs` JSDoc 範例之 `Date.UTC` | 範例示意值 | 不適用 |
| `src/describeNonJsonBody.mjs` `padStart` | 十六進位字串 | 不適用(非日期) |
| 其他 `Date.now`、`Date.parse`、`toISOString` | 時刻戳與毫秒期間 | 不適用(非曆法運算) |

4. **語意核對**(改寫前後):
   - 第 846 項(L3 對拍 4 個主機時區):`createUsageCounter` 6000 個時刻只在年份 <1000 不同(補零);`claudeLimitUntilOf` 6004 組只在所指日期落在 10000 年時不同(原回 `+010000-…` 字串,今回 `null`).
   - 第 866 項(改前改後 `claudeLimitUntilOf` 對拍):`Intl.supportedValuesOf('timeZone')` 全部時區＋`UTC` 之 2026、2027、2028、2030、2035 年全部轉換點(1250 處:空窗 626、重疊負偏移 265、零或正偏移 359)附近每 15 分與隨機 20 萬組,共 266,260 組 **0 差異**;極端年份 6494 組只在「現在」落在西元 1～100 年者不同(原回 `null`;今值以 `Intl` 回讀 14,280 組:牆上時間相符或恰為上限截斷值,0 不符);1850～1969 年全部轉換點 5961 處 66,781 組只有兩類差異:單次正偏移撥慢為負偏移之重疊 56 組(原取較晚、今依偏移規則取較早)、不足 1 分鐘之空窗 4 組(原回牆上時間非所載者之時刻、今 `null`),其他 0.
5. **對應測試**:`test/unit-dateByWsemi.test.mjs`(S1 預設日期 10 組多時區＋退用路徑＋同一實例跨午夜分兩日;S2 閏年、世紀、跨月跨年、不存在之日期、年份界線;S3 結果與主機時區無關〔6 個主機時區,斷言偏移已生效〕;S4 夏令空窗與重疊〔含 30 分夏令、跨零偏移、午夜轉換〕;S5 西元 1～100 年之現在、年份下限、1970 年以前之無效輸入;S6 粗算之 50 小時界線、前一年之過時與未到、所載時刻等於現在;S7 歷史上正撥負之重疊與不足 1 分鐘之空窗);子行程執行器 `test/tools/dateTzRunnerForTest.mjs`;回歸:`test/unit-createUsageCounter.test.mjs`、`test/unit-subQuotaGate.test.mjs`(claudeLimitUntilOf 節)、`test/unit-quotaGateSubscription.test.mjs`.
6. **變異驗證**:
   - 第 846 項(10 項全殺死):預設日期改 UTC 日、退用日期改 UTC 日、預設／退用日期每實例只取一次、拿掉 `isday` 前置檢查、改以本機時間判日、拿掉牆上時間回驗、日／月／年不補零.
   - 第 866 項(22 項殺 21):拿掉空窗判定、`later` 改 `earlier`、拿掉唯一之早回、`reject` 改 `compatible`、過去判定改 `<=`、重疊一律較早／較晚、重疊規則反向、零偏移改取較早、重疊以訊息時區換算當 UTC、拿掉年份下限、下限改 2、粗算不進位、粗算改用訊息時區、寬限 49 小時、寬限改嚴格大於、不查前一年、拿掉過去時刻判定、拿掉 `null` 判定、日／年不補零;存活 1(粗算不查 `null`)為等價:`null` 只在年份超出 0000～9999 時出現,彼時「現在」為正毫秒(比較恆假)或所載日無效(結果仍 `null`)——原碼與變異碼隨機對拍 10 萬組(非 `null` 44,740)0 差異.
7. **已知限制**:①~~`nowDay2str` 經 `dayjs`、受行程內全域外掛影響~~(wsemi 1.9.98 起不經 `dayjs`,已解除);②~~粗算選年之 `Date.UTC` 把年份 0～99 對映為 19xx~~(第 866 項已解除);③「現在」之年份小於 1 回 `null`(前一年不可表示);④不重疊之時刻判定依 wsemi `time2msTZ` 之前提(牆上時間前後各 1 日之間至多一次轉換);⑤所載日期之年份限 0000～9999,換算後之 UTC 時刻可落在其外(回擴展年份之 ISO 字串;改前同).
8. **夏令重疊(同一牆上時間出現兩次)之行為**(2026-12-04 主控裁示維持):回其中之一——撥慢後 UTC 偏移為負之時區取較早之時刻,零或正者取較晚之時刻.第 866 項起此規則於 `wallToUtc` 明寫(`time2msTZ` 之 `later` 結果之偏移＝牆上時間當 UTC 減該時刻),不再是迭代起點造成之副作用.2027 年全部 IANA 時區之重疊 124 處實測:負偏移 53 處全取較早、零偏移 10 處與正偏移 61 處全取較晚.以 `unit-subQuotaGate`「夏令重疊」案與 `unit-dateByWsemi` S4 釘住.原記「一律取較早」為單一時區之概括,已更正(2026-12-04).
9. **夏令空窗與整日跳過**:回 `null`.判法:`time2msTZ` 之 `reject` 回 `null`(非唯一)而 `compatible` 與 `later` 同值(空窗時兩者皆往後推);重疊時 `compatible` 較早、`later` 較晚而不同值;無效時區名、不存在之日期三者皆 `null`(不再有 `try/catch`).不以「`compatible` ≠ `earlier`」判空窗:該判法依賴牆上時間前後 1 日之偏移相異(2026-12-04 外審指出).
