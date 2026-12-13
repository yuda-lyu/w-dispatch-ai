# 現況(state)(類型:日期處理用 wsemi 日期函數)

索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 〇之17、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 2026-12-04 日期處理用 wsemi 日期函數(排程第 846、866 項) | `sgud/state/state_date.md` | 846 已發布(1.0.137);866 未發布(預計 1.0.138;README 第 114 條;帳本 R-DATE-1):`claudeLimitUntil` 之時區換算改 `time2msTZ`、`wsemi` `^1.9.98`、dist 已重建 |

## 一、版本與未發布之改動

- 已發布:第 846 項(`createUsageCounter` 預設日期改 `nowDay2str`、`claudeLimitUntil` 之日期是否存在改 `isday`;README 第 112 條;含於 npm 1.0.137).
- 未發布(預計 1.0.138;1.0.137 已發布;README 第 114 條;排程第 866 項,2026-12-04):`claudeLimitUntil` 之牆上時間換算與粗算選年改 wsemi `time2msTZ`／`addDay`(刪除 `zoneWall`、二次迭代、回驗、`Date.UTC`、`isday` 前置、`try/catch`)、`wsemi` `^1.9.98`;`dist` 已重建(`docs/` 未重產,由發布流程產製);不宣告 `dayjs`.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 日期處理用 wsemi(今日字串、IANA 時區之牆上時間換算) | `rulebook_date.md` R-DATE-1 | `test/unit-dateByWsemi.test.mjs`、`test/tools/dateTzRunnerForTest.mjs`;回歸 `unit-createUsageCounter`、`unit-subQuotaGate`、`unit-quotaGateSubscription` |

## 三、已知待辦

- (已裁示接受)隨 wsemi 升版,以 async generator 函數或已撤銷之函數 Proxy 為回呼者改按函數處理(README 第 112 條③).
- 夏令重疊之牆上時間:依偏移正負取較早或較晚(R-DATE-1 第 8 點;2026-12-04 主控裁示行為不改).
- 已知限制(年份小於 1 之現在、`time2msTZ` 之轉換次數前提、UTC 時刻可超出 9999 年):見 `rulebook_date.md` R-DATE-1 第 7 點.
