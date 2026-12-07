# 現況(state)(類型:OpenCode Go 多把金鑰依月額度重置時刻排序 goKeyOrder)

索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 一、版本與未發布之改動

- 已發布 1.0.143(2026-12-07;主控重跑全套 2482 通過;改動起點為 1.0.142 commit 4f2167c;README 第 121 條;帳本 R-GOKEYORDER-1;排程第 977 項,2026-12-07 da977;使用者裁示「長期修法 甲」).
- 改動檔:`src/goQuotaGate.mjs`(`resolveGoKeyOrder`、`monthlyResetMsOf`、`orderGoKeys`、`judgeGoUsage` 回傳加 `monthlyResetsAt`)、`src/dispatchAiFallback.mjs`(自用鍵 `goKeyOrder`、排序區塊、`key-order` 事件、`freshIdx`)、`src/createAiCaller.mjs`(轉傳);測試:新增 `test/unit-goKeyOrder.test.mjs`(43 案),調整 `unit-goQuotaGate`(1 案改 `goKeyOrder: 'given'`)與 `unit-providersOpencodeGoNewFree`(換把案事件序列多一筆 `key-order`).
- **行為變更(預設)**:有 2 把以上金鑰之 `ocgo:` 條目,未給 `goKeyOrder` 者由「給定順序＋游標輪轉」改為「月視窗重置較近者優先、不輪轉」,且每次先對全部金鑰各查一次用量;要維持舊行為給 `goKeyOrder: 'given'`.
- `docs/`、`dist/` 由 1.0.143 之發布流程產製(先例見 `state_date.md`).
- 驗證:全套 `npm test` 2482 passing、6 pending(既有:連網守門 5、非 win32 平台 1)、0 failing;mutcheck 最終輪 `killed 174/175 survived 1`(存活 1 為等價,見帳本 R-GOKEYORDER-1 第 7 點);與使用端既有取法對拍(純函數 20,000 組＋整合 60 組)規格內 0 不一致;外審 1 位(opencode 免費層 deepseek-v4.1-flash-free,variant high)提 7 條:屬實 4、部分屬實 2、誤報 1,逐條核對後修正 5 項(排序階段預算與中止、懸置查詢不餓死健康金鑰、文件措辭、測試補 11 案〔32 → 43〕).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `goKeyOrder`(`'monthlyReset'` 預設／`'given'`;條目層優先;無效值視為未給)、排序純函數、判定帶 `monthlyResetsAt` | `rulebook_gokeyorder.md` R-GOKEYORDER-1 | `test/unit-goKeyOrder.test.mjs`;回歸 `test/unit-goQuotaGate.test.mjs`、`test/unit-providersOpencodeGoNewFree.test.mjs`、`test/unit-dispatchAiFallback.test.mjs` |
| `key-order` 事件(只帶索引與 ISO 重置時刻)、`quota-gate-error` 改於排序階段發出、`quota-skip.cached` 語意不變 | 同上 | `test/unit-goKeyOrder.test.mjs`(事件、快取共用、`cached` 各案) |
| `createAiCaller` 轉傳 `goKeyOrder` | 同上 | `test/unit-goKeyOrder.test.mjs`「createAiCaller轉傳goKeyOrder」 |

## 三、已知待辦

- 下游待辦(屬使用端與主控,本套件不改):使用端既有取法(已自行實作依月額度重置選用)可改回經本套件之 `goKeyOrder`;使用端若以事件序列逐位斷言(如 `quota-skip` 為首個事件),須容許新增之 `key-order`;全域技能 `dispatch-opencode` 之 `quotaGate` 說明補 `goKeyOrder`(主控).
- 已知限制(帳本 R-GOKEYORDER-1 第 6 點):只讀 `resetsAt`(不收舊欄名 `resetAt`)、`'monthlyReset'` 每次呼叫排序前多呼叫一次 `shouldStop`(排序進行中之中止要到排序完成後之嘗試邊界才生效)、併發呼叫皆先試重置最近之那把直到其被 `quotaGate` 略過、每次呼叫排序一次(快取 60 秒內不重查).
- 排序階段之預算與中止(外審 da977#1、#2 後):剩餘不足 `minAttemptMs` 或已要求中止者不排序不查用量;有期限時排序查詢之等候上限為「剩餘扣 `minAttemptMs` 之盈餘」之半.
- 待裁示:`budgetMs` 恰等於 `minAttemptMs` 時首次 `budget-out`(見 `sgud/feedback/feedback.md` 2026-12-07 列;本輪未改).
