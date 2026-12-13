# 現況:CLI 重試改用 wsemi `execCli` 之重試接縫、樹殺改用 `execProcessKillPid`(da837)

索引見 `sgud/state/state.md`;規則見 `sgud/rule/rulebook_retryseam.md`(R-RETRYSEAM-1～2).

## 〇之16、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 2026-12-03 da837(排程第 837 項;wsemi 1.9.95:CLI 非驗證失敗重試改用 `execCli` 之 `stopRetryIf`／`beforeRetry` 接縫、`dispatchOpencode` 判中之樹殺改用 `execProcessKillPid`;刪 `killProcessTree.mjs`) | `sgud/state/state_retryseam.md` | 未發布(預計 1.0.135;README 第 111 條;帳本 R-RETRYSEAM-1～2):對呼叫端行為不變(`done.reason` 之 `'stopped'` 對應回 `'exhausted'`;呼叫端之 `beforeRetry` 不轉傳);有驗證且有期限之路徑保留接管(三項無法等價);新測試 `unit-runExecCliRetrySeam`(26 案)、變異 21／21 殺死、全套 2377 passing／1 pending;待辦:POSIX 樹殺屬 wsemi 未實測、docs 殘留頁、下游技能清單(主控) |

## 一、版本與未發布之改動

- 2026-12-03 da837(排程第 837 項;未發布,預計 1.0.135;`package.json` 之 `version` 仍為 1.0.134,npm 已有 1.0.134):依賴 `wsemi` 由 `^1.9.94` 升為 `^1.9.95`(其相依不再含 tree-kill);README 行為變更第 111 條;dist 已以本輪之 src 重建.
- 改動檔:`src/runExecCli.mjs`(`createSeam`、`onTrace` 之 `'stopped'` 對應、`delete base.beforeRetry`、無驗證路徑之接縫交本層判定之 `retryDelayMs`;刪接管迴圈與事件重現)、`src/dispatchOpencode.mjs`(判中之樹殺改 `execProcessKillPid(...).catch`)、刪 `src/killProcessTree.mjs`、刪 `test/unit-killProcessTree.test.mjs`、新增 `test/unit-runExecCliRetrySeam.test.mjs`(26 案).
- 外審:sol 額度用盡(未審);neon 完成 6 條(屬實 2、部分屬實 4),已依之補 `retryDelayMs`、補 6 案測試、補文件之內部差異與 taskkill 懸置之限制.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 | 狀態 |
|---|---|---|---|
| 無驗證路徑(有期限或 `stopRetryIf`,`maxRetries > 0`)之重試經接縫 | R-RETRYSEAM-1 第 1～4 點 | `unit-runExecCliRetrySeam` S1～S5、S7;`unit-retryDeadline`;`unit-dispatchOpencodeLimit` | 完成 |
| 有驗證路徑無期限而給 `stopRetryIf` 之重試經接縫 | R-RETRYSEAM-1 第 1、2 點 | S6、S7;`unit-dispatchOpencodeLimit`(兩路之順序與事件序列同 `stopOnLimit:false`) | 完成 |
| 有驗證且有期限之路徑保留接管 | R-RETRYSEAM-1 第 6 點 | `unit-retryDeadline`、`unit-opencodeTransientRetry`(既有) | 刻意不改 |
| `done.reason` 之 `'stopped'` 對應回 `'exhausted'` | R-RETRYSEAM-1 第 4 點 | S2、S6 | 完成 |
| 呼叫端之 `beforeRetry` 不轉傳 | R-RETRYSEAM-1 第 5 點 | S8(HEAD 之 src＋wsemi 1.9.95 紅、＋1.9.94 綠) | 完成 |
| 判中之樹殺改用 wsemi、失敗不外拋 | R-RETRYSEAM-2 | S9;`unit-dispatchOpencodeLimit`(子孫行程皆不在) | 完成 |

### 驗證(2026-12-03)

- 全套(`npm test`):改前(HEAD 之 src＋wsemi 1.9.95＋本輪新測試 19 案時)2376 passing、1 pending、1 failing(S8,升版所致);改後(最終)2377 passing、1 pending、0 failing;發布包解開之目錄同為 2377／1／0;新測試單檔連跑 5 次無偶發.
- 範圍外之修正:`test/unit-providersHydrogenDocs.test.mjs` 之公開庫掃描略過 `test/tmp`(不入版控、不隨包;並行之他測試於其中建刪假 CLI,本輪全套偶發 1 次 ENOENT).
- 新測試之修前:HEAD 之 src 鏡像＋wsemi 1.9.95 為 25 綠／S8(一般路徑)紅;另放 wsemi 1.9.94 於鏡像跑當時之 19 案為全綠(其後之 7 案於 1.9.95 鏡像綠).
- 發布包:`npm pack` 解開後 dist 之匯出鍵 39 與 `src/WDispatchAi.mjs` 相同;以 dist 實跑 `dispatchClaude` 之一般重試(呼叫端 `beforeRetry` 不生效)與接縫路徑(`stopRetryIf` 命中即停、`done` 為 `exhausted`).

### 變異

鏡像(src 與 test 之複本)逐項植入、以 `unit-runExecCliRetrySeam`(M16 以 `unit-dispatchOpencodeLimit`、M18b 以 `unit-retryDeadline`)判定;外審修正後以最終碼重跑全部,21 項全數殺死(M20 首跑存活:該案經測試輔助函數時被其自有之 `retryDelayMs` 遮住,改為直呼後殺死):

| id | 變異 | 結果 |
|---|---|---|
| M1 | 接縫不帶 `stopRetryIf` | 殺死(10 紅) |
| M2 | 判停拿掉本層 `stopRetryIf`(`isStop`) | 殺死(6) |
| M3 | 判停拿掉截斷 | 殺死(2) |
| M4 | 判停拿掉「重整後為成功」 | 殺死(1) |
| M5 | 判停拿掉期限(`retryFits`) | 殺死(1) |
| M6 | 不給 `beforeRetry`(重試逾時不封頂) | 殺死(2) |
| M7 | `isStop` 收未重整之結果 | 殺死(1) |
| M8 | 不對應 `'stopped'` → `'exhausted'` | 殺死(4) |
| M9 | 轉傳呼叫端之 `beforeRetry` | 殺死(1) |
| M10 | 最後一次嘗試不記封頂標記 | 殺死(2) |
| M11 | 有驗證路徑不帶接縫 | 殺死(3) |
| M12 | `stopRetryIf` 改為等待其 Promise | 殺死(2) |
| M13 | 無驗證路徑只在有期限時帶接縫 | 殺死(6) |
| M14 | 中止之該次不沿用已重整之結果(重整兩次) | 殺死(1) |
| M15 | 樹殺失敗未承接(拿掉 `.catch`) | 殺死(1) |
| M16 | 判中不樹殺 | 殺死(4,`unit-dispatchOpencodeLimit`) |
| M17 | 接縫重試輪之 `callerBound` 不改為 `false` | 殺死(1) |
| M18 | 接縫內不記封頂標記(外審 neon #1) | 殺死(2) |
| M18b | 同 M18,以既有 `unit-retryDeadline` 判定 | 殺死(1) |
| M19 | 凍結之結果直交重整(外審 neon #2) | 殺死(1) |
| M20 | 無驗證路徑之接縫不交本層之 `retryDelayMs`(外審 neon #3) | 殺死(1) |

## 三、已知待辦

- POSIX 之樹殺與 `execCli` 逾時樹殺屬 wsemi,未於真實 Linux／macOS 實測(wsemi 以攔截子行程之執行器測);S9 之 reject 路徑只在 Windows 觸發.
- wsemi 之 taskkill 無逾時:懸置時呼叫端行程不能自然結束(已列回饋,待 wsemi).
- `docs/killProcessTree.mjs.html` 為建置文件之殘留(docs 由發布流程產製,本輪未重產).
- 下游 AI 設定庫技能(dispatch-*)之文字是否須改:清單見本輪報告(主控處理).
- `sgud/feedback/feedback.md` 約 43KB,逾約 30KB 門檻;有處置列者僅少數,抽出之效益低,待累積處置後再整理.
