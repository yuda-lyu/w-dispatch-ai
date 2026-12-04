# 現況(state):配額換算之缺陷、自寫寫法改用 wsemi(排程第 896 項,2026-12-04)

只記現況,過程寫入經驗.索引見 `state.md`;規則見 `sgud/rule/rulebook_wsemiswap.md`(R-QUOTATIME-1、R-OWNOPT-1、R-RESTRETRY-1、R-UPGRADE-1、R-CALLWSEMI-1)與 `rulebook_userfnprobe.md`(R-USERFN-4).

## 一、版本與未發布之改動

- `package.json` 之 `version` 為 1.0.138(已發布);本節改動**未發布**(預計 1.0.139;README 第 115～120 條;版號與發布由主控處理).
- 相依:`wsemi` `^1.9.102`(自 `^1.9.98`);`dist/`、`docs/` 未重建(發布流程自動產製).
- 新增 `src/quota/isoOfMs.mjs`、`src/readOwnOpt.mjs`、`src/retryRestCall.mjs`;刪除 `src/buildValidator.mjs`(改用 wsemi `buildOutputValidator`).
- 最近一次驗證(2026-12-05):全套平行與串行皆 2439 passing／6 pending／0 failing(pending 為 5 個需 `WDA_ONLINE_TESTS=1` 之線上守門案與 1 個非 win32 案).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 配額時間換算之上界與有效數字(H5) | R-QUOTATIME-1 | `test/unit-quotaTimeBounds.test.mjs` |
| 可讀性探針改 `chkReadable`(固定詞彙) | R-USERFN-4 | `unit-probeReadable`、`unit-keyOptReject` |
| 對外入口 opt 只讀自有屬性 | R-OWNOPT-1 | `test/unit-wsemiSwap.test.mjs`(W5) |
| REST 四家重試(`pmRetry`) | R-RESTRETRY-1 | `unit-wsemiSwap`(W8)、`unit-retryDeadline`、各 REST 測試 |
| 守門互斥鎖(`pmKeyMutex` `waitMs`) | `rulebook_spawngate.md` | `unit-cliSpawnGate*`、`unit-gateHintsMerge` |
| `execCli` 之 `truncated` 不採用 | R-UPGRADE-1 | `test/unit-execCliMaxBuffer.test.mjs` |
| 其他 A／B 類改用 wsemi 之站點與刻意不改者 | R-CALLWSEMI-1 | 各原有測試、`unit-wsemiSwap`(W1～W4、W6、W7、W9)、`unit-strTruncateSites` |

## 三、已知待辦

- 外審(2026-12-05)未改之三項與可接受差異見 `rulebook_wsemiswap.md` R-CALLWSEMI-1 第 4 點.
- 派工入口(四家 CLI／REST、`dispatchAiFallback`、`createAiCaller`、`dispatchAiWkf`)之 opt 尚未改「只讀自有屬性」(R-OWNOPT-1「尚未套」).
- 讀嚴格鍵之入口對原始值／陣列 `opt` 仍視為 `{}`,與 dspec V4 字面不同,待裁定(R-OWNOPT-1).
- 下游同步:本套件發布後,AI 設定庫之全域技能執行依賴由主控連帶更新;`dispatch-codex` 等技能描述中 `src/buildValidator.mjs` 之字樣已過時(該檔刪除).
