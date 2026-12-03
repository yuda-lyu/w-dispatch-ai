# 現況(state)(類型:日期處理用 wsemi 日期函數)

索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 一、版本與未發布之改動

- 未發布(預計 1.0.136;1.0.135 已發布;README 第 112 條;排程第 846 項,2026-12-04):`createUsageCounter` 預設日期改 `nowDay2str`、`claudeLimitUntil` 之日期是否存在改 `isday`、`wsemi` `^1.9.97`;`dist` 已重建;不宣告 `dayjs`.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 日期處理用 wsemi(今日字串、日期存在性;IANA 時區換算仍用 `Intl`) | `rulebook_date.md` R-DATE-1 | `test/unit-dateByWsemi.test.mjs`、`test/tools/dateTzRunnerForTest.mjs`;回歸 `unit-createUsageCounter`、`unit-subQuotaGate` |

## 三、已知待辦

- (已裁示接受)隨 wsemi 升版,以 async generator 函數或已撤銷之函數 Proxy 為回呼者改按函數處理(README 第 112 條③).
- 夏令重疊之牆上時間:檔頭與測試已照現行行為(依偏移正負取較早或較晚,R-DATE-1 第 8 點);裁示原文為「取較早」,實際只對負偏移時區成立——是否改行為為一律取較早,待裁示.
- 已知限制(全域 `dayjs` 外掛、年份 0～99 之粗算選年):見 `rulebook_date.md` R-DATE-1 第 7 點.
