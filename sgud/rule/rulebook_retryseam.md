# 規則帳本:CLI 重試改用 wsemi `execCli` 之重試接縫、主動樹殺改用 wsemi `execProcessKillPid`(R-RETRYSEAM-1、R-RETRYSEAM-2)

本檔自 2026-12-03 da837(排程第 837 項)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.規則以「程式碼須長成什麼樣」為單位,附盤點指令、站點全集與判準.

來源:wsemi 1.9.95(排程第 835 項)之 `execCli` 新增 `opt.stopRetryIf(result, info)`(失敗而將重試時、`retry` 事件與等待之前;可回 Promise;恰為 `true` 即中止,`done.reason` 為 `'stopped'`)與 `opt.beforeRetry(info)`(等待之後、啟動之前;回 `{ timeoutMs }` 為該次重試之逾時、`{ stop: true }` 不啟動);`execProcessKillPid` 之 Windows 路徑自行 `spawn` taskkill(`windowsHide`)、POSIX 路徑自行 `ps -A` 樹殺(不再經 tree-kill).對照表(本套件之接管與自寫樹殺之每個需求對應 wsemi 之哪個選項或事件)由 wsemi 第 835 項之主責提出,本輪依之改用.

## R-RETRYSEAM-1 非驗證失敗之重試交 `execCli` 自身之重試迴圈,以接縫判停與封頂;不自行重現其重試迴圈與觀察事件

1. **站點全集**(盤點指令:`git grep -n "createSeam\|maxRetries: 0\|stopRetryIf\|beforeRetry" -- src`):

| 站點 | 角色 | 判定 |
|---|---|---|
| `src/runExecCli.mjs` 無驗證路徑(`validator === null`),遞補層有期限(`attemptHints`)或給了 `stopRetryIf`,且 `maxRetries > 0` | 接縫:`stopRetryIf`(＋有期限時 `beforeRetry`) | 已套 |
| `src/runExecCli.mjs` 有驗證路徑,無期限而給了 `stopRetryIf`(每次 `execCli` 呼叫,暫時性重試輪除外) | 接縫:`stopRetryIf` | 已套 |
| `src/runExecCli.mjs` 有驗證路徑,有期限(`hints !== null`) | 本層接管(交 `execCli` 之 `maxRetries` 為 0、逐次呼叫、`lastDone` 判可否重試、`retryDelayMs × used`、回迴圈頂再守門) | **刻意不套**(見第 6 點) |
| `src/runExecCli.mjs` 暫時性重試輪(兩路) | 單獨一次(`maxRetries: 0`) | 不適用 |
| `src/runExecCli.mjs` 其餘(無期限且無 `stopRetryIf`,或 `maxRetries` 為 0) | `execCli` 自理(不帶接縫) | 不適用(與修前逐位元相同) |
| `src/checkAgyStdinSupport.mjs`、`src/quota/getQuotaAntigravity.mjs` 直呼 `execCli` | 不重試(`maxRetries: 0` 或未給) | 不適用 |

2. **`stopRetryIf`(本層之接縫函數,`createSeam`)**:對 `execCli` 交來之該次結果(凍結複本,以淺層副本)套 `shape`(重整與截斷裁定),依修前接管之判停順序——截斷(`incomplete`)、重整後為成功、本層 `stopRetryIf` 命中(`isStop`:同步判定,拋錯、回傳 Promise、非 `true` 皆為否)、有期限而「剩餘 − 退避(`info.delayMs`)< `minAttemptMs`」(`retryFits`)——任一成立即回 `true`.同時記該次之逾時與結果供封頂標記(`cut.note`;首次之 `callerBound` 沿用守門,重試輪為 `false`).中止之該次已套過 `shape`,結束後沿用(`held`,`reshapeResult` 每次嘗試只套一次);未中止者結束後才套最後一次之 `shape` 並記標記(`noteLast`).結果之 `attempts` 取 `execCli` 之累計.無驗證路徑之接縫以本層判定之 `retryDelayMs` 交 `execCli`(呼叫端之值經原型鏈或 getter 取得者,展開之設定不含或與之不同;修前接管以 `get` 讀得之值計間隔——外審 neon #3,da837 首版漏,已補並以測試釘住).
3. **`beforeRetry`(僅有期限)**:回 `{ timeoutMs: capByHints(timeoutMs, hints) }`,並令其後之封頂標記 `callerBound` 為 `false`;不重新守門(同 `execCli` 內部重試之既有限制).
4. **觀察事件**:由 `execCli` 原生發出(`attempt` 之 n 累計、重試前 `retry { n, ms }`、只一則 `done`).經接縫中止時 `execCli` 之 `done.reason` 為 `'stopped'`,`runExecCli` 之 `onTrace` 包裝改為 `'exhausted'` 再交呼叫端(修前之接管逐次呼叫 `execCli`〔`maxRetries: 0`〕,同一情形之 `done` 為 `'exhausted'`);`'stopped'` 只可能來自本層之接縫(第 5 點).
5. **呼叫端之鍵**:`stopRetryIf`、`beforeRetry` 為 `runExecCli` 自用鍵,自交 `execCli` 之設定刪除(`delete base.stopRetryIf`、`delete base.beforeRetry`).`beforeRetry` 於 wsemi 1.9.94 不存在(修前無作用);若照 README「其餘設定原樣轉傳 `execCli`」,升至 1.9.95 本身即令呼叫端之 `beforeRetry` 於非接縫路徑生效(實測:HEAD 之 src＋wsemi 1.9.95,S8 紅;HEAD 之 src＋wsemi 1.9.94,S8 綠).
6. **刻意不套(有驗證且有期限;對照表 12b)**:三項無法由接縫等價取得——①退避以跨驗證輪次之累計次數計(`retryDelayMs × used`),`execCli` 以該次呼叫內之次數計,接縫不能縮短其等待;②修前每次重試為獨立之 `execCli` 呼叫,呼叫端所見為每次 `attempt 1`／`done 1` 而無 `retry` 事件,改用接縫須於 `onTrace` 刪 `retry`、重編 `attempt`、補發 `done`(即本規則所刪之事件重現);③「先判暫時性重試、後接管重試」之順序與每次重試前之守門(可中止回 `ABORTED`)須以 `stopRetryIf` 中止後再由本層續跑.三者皆須重建原接管之機制,程式不減反增,故保留(逐位元相同).
7. **刪除之碼**(da837):`traceTakeover`／`traceBase`／`heldDone`／`emitUser`(事件重現)、無驗證路徑之接管迴圈、有驗證路徑之 `stopOnly`／`vcN`／`flushVc`／`skipGate`／`wasTr`(以虛擬呼叫比照 `execCli` 內部重試)、`takeover` 旗標.

### 測試(spec 翻譯;`npx mocha --no-parallel <檔> --timeout 180000`)

| 項目 | 測試檔(案數) | 修前(HEAD 之 src＋wsemi 1.9.95＋本輪測試) |
|---|---|---|
| S1 未命中之一般失敗之重試次數、間隔、事件序列、`stopRetryIf` 判定次數、`reshapeResult` 每次嘗試一次、經原型鏈給之 `retryDelayMs`(兩路);S2 命中即停(含第 2 次才命中、與期限並給)、`done` 為 `exhausted`;S3 判定之結果為重整後者(含原地改寫)、同步判定(Promise／拋錯／非 true 為否);S4 截斷與重整後成功不再重試、離開碼 2 不重試;S5 期限:`retryFits` 不重試與對照、重試逾時封頂與 `cutByDeadline`(含封頂逾時後因期限中止者)、先前足額逾時者不標、重試輪不沿用首次之 `callerBound`;S6 有驗證無期限:次數、命中即停(重整 1 次)、驗證不過後之下一次呼叫內之間隔與 n、截斷(事件);S7 守門次數(兩路);S8 呼叫端之 `beforeRetry` 不轉傳(一般與接縫路徑,各兩路);S9 樹殺失敗不 reject、無未處理之拒絕(reject 路徑僅 Windows) | `test/unit-runExecCliRetrySeam.test.mjs`(26) | 25 綠、S8(一般路徑)紅(升版本身所致;HEAD 之 src＋wsemi 1.9.94 跑當時之 19 案為全綠) |
| 有期限之重試受期限約束(REST 與 CLI 兩路)、接管時之事件序列 | `test/unit-retryDeadline.test.mjs`(既有) | 綠 |
| 判中不重試(兩路)、一般失敗之重試與暫時性重試之順序／事件序列同 `stopOnLimit:false`(兩路)、暫時性重試輪之失敗不再重試、無效 `maxRetries` 不重試 | `test/unit-dispatchOpencodeLimit.test.mjs`(既有) | 綠 |
| 暫時性重試之守門、期限、事件 | `test/unit-opencodeTransientRetry.test.mjs`(既有) | 綠 |

### 變異驗證

見 `sgud/state/state_retryseam.md`〈變異〉(21 項全數殺死;接縫之判停各分支、`beforeRetry`、封頂標記、重整之可寫複本與沿用、`'stopped'` 之對應、`beforeRetry` 不轉傳、`retryDelayMs`、樹殺之承接與存在).

### 破壞性／行為變更紀錄

- 2026-12-03 da837:對呼叫端之行為不變(結果物件、`onTrace` 事件序列與 `done.reason`、`attempts`、重試間隔與逾時、封頂標記同前);README 行為變更第 111 條①②.內部差異(本層自用鍵,未載於 README;外審 neon #4):①`stopRetryIf` 與 `reshapeResult` 收到之結果其 `attempts` 為 `execCli` 至今之累計(修前接管各次為 1;使用端 `dispatchOpencode`／`dispatchCodex`／`dispatchAntigravity` 之重整與判停皆不讀此欄);②未經接縫中止之最後一次嘗試,其 `done` 事件先於 `reshapeResult`(修前接管為後;同非接縫路徑之既有順序);③`reshapeResult` 回傳之物件讀 `truncated` 即拋錯者,修前於該次即令 `runExecCli` reject,改後中間輪被 `execCli` 之 `callHook` 承接而照常重試、至最後一次才 reject(病態輸入,未處理);④呼叫端給了無效之 `retryDelayMs` 且 `debug: true` 時,`execCli` 不再對原值印警告(交本層判定之值;同有驗證路徑).

## R-RETRYSEAM-2 主動樹殺用 wsemi `execProcessKillPid`,不自寫

1. **站點全集**(盤點指令:`git grep -n "execProcessKillPid\|taskkill\|process.kill" -- src`):`src/dispatchOpencode.mjs` 判中額度錯誤列之 `onHit`(已套:`execProcessKillPid(pidNow).catch(() => {})`);`execCli` 逾時之樹殺(wsemi 內部,不適用).
2. **失敗不外拋**:`execProcessKillPid` 失敗即 reject(`pid[N] kill failed: …`),一律 `.catch(() => {})` 承接——判中時根行程可能已結束(訂閱到頂之 orphan 情形),未承接則 `dispatchOpencode` 之等待(`Promise.race`)拋出而 reject,且在等待前即成未處理之拒絕.子行程若仍未結束,`execCli` 之逾時樹殺為最後防線.
3. **等待上限** `KILL_WAIT_MS`(20 秒)不變;wsemi 之 taskkill 無自身逾時(原自寫者 15 秒),POSIX 之 `ps` 15 秒.**已知限制**(外審 neon #5):taskkill 本身懸置時,`dispatchOpencode` 於 20 秒後照常回傳,但懸置之 taskkill 子行程(未 `unref`)仍使呼叫端之事件迴圈不能結束,短命腳本無法自然退出,直到 taskkill 結束(原自寫者 15 秒即終止 taskkill);已列回饋請 wsemi 評估為 taskkill 加逾時.
4. **與原自寫者(`src/killProcessTree.mjs`,2026-11-15～2026-12-02)之差異**:回傳為字串(resolve)／reject 而非 `{ ok, how, msg }`(呼叫端不讀欄位);Windows 參數順序 `/pid N /T /F`(同義);POSIX 之 `ps` 輸出任一列無法解析即視為列舉失敗而只對根發出(原略過該列)、pid 0 與自為其父者略過.
5. **刪除之碼**:`src/killProcessTree.mjs`(143 行)與 `test/unit-killProcessTree.test.mjs`(118 行;其 Windows 參數與 `windowsHide`、POSIX 列舉與由深至淺、`ps` 不存在不崩潰、無效 pid 屬 wsemi `execProcessKillPid` 自身之測試範圍;實際樹殺〔detached 孫行程〕由 `unit-dispatchOpencodeLimit` 之「子孫行程皆不在」案覆蓋;失敗不 reject 由 `unit-runExecCliRetrySeam` S9 覆蓋).

### 破壞性／行為變更紀錄

- 2026-12-03 da837:README 行為變更第 111 條③(終止失敗照舊不使呼叫失敗;差異見上第 4 點,僅 taskkill 懸置與 POSIX 之 `ps` 輸出異常時可觀察).
