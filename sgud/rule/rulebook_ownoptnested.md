# 規則帳本(類型:對外入口 opt 之巢狀物件、內部交接物件、合併語意、除錯提示、`readEnvFile` 缺檔)

> 2026-12-14 dai1158 立(排程第 1158、1159、989、649② 項),承 `rulebook_wsemiswap.md` R-OWNOPT-1(最外層 opt 只讀自有屬性;原「範圍外」之巢狀物件與內部交接物件於此補齊).依據 dspec〈輸入參數之檢測機制〉:K3(`undefined`／無效＝未給)、V4(只讀自有屬性、每鍵一次)、V20／K9(提示與錯誤訊息不回顯值)、D1(單一遮罩實作).主檔索引見 `sgud/rule/rulebook.md`.狀態見 `sgud/state/state_ownopt.md` 〇之21.

## R-OWNOPT-2 巢狀物件與本庫內部交接之選項物件只讀自有屬性(第 1158 項①、第 1159 項)

1. **規則**:
   - ①**唯一實作 `src/ownObj.mjs`**(不另寫第二份):`snapOwn(v)`(無原型之自有快照:只含自有可列舉字串鍵、每鍵只讀一次,有狀態之 getter 不被讀第二次)、`snapChain(v)`(自訂原型鏈者展平為一個快照,只給「直接呼叫 `runExecCli` 且傳入自訂原型物件」之入口)、`mergeOwn(...)`(多物件淺層合併,結果無原型;`undefined` 視為未給,見 R-OWNOPT-3)、`omitOwn(v, keys)`(取代 lodash `omit`,結果無原型)、`ownGet(o, k, d)`／`ownRead(o, k, d)`(單鍵之自有可列舉讀取;2026-12-15 da1221 起不取不可列舉之自有鍵,見 R-OWNOPT-5)。〔原 `execCliOpt(...)`＋`EXEC_CLI_READ_KEYS`(為舊版 wsemi `execCli` 逐鍵以 lodash `get` 讀而把未給鍵宣告為自有 `null`)已於 2026-12-15 da1221 退場:wsemi 1.9.114 起 `execCli` 只讀 `opt` 之自有屬性,呼叫處改 `mergeOwn`,見 `rulebook_da1221.md` R-OWNOPT-5〕
   - ②**巢狀物件**(呼叫端交入、本庫會讀其內鍵者):`env`(四家 CLI 之 `readEnvOpt`)、`spawnGate`／`quotaGate`／`state`／`windowMax`(`cliSpawnGate`、`subQuotaGate`、`goQuotaGate`)、provider 條目(`dispatchAiFallback`、`resolveProviders`、`resolveCatalogue` 之 patch、`wkf/callAiWithFallback` 之條目)、`defaults`／`callOpt`／階段規格(`dispatchAiWkf`、`runFanout`、`runRolePipeline`)、`body`／`headers` 之呼叫端物件(`fetchQuotaJson`、四家 REST)、`callUserFn.readCallerObj`:一律經上列函數取自有快照後才讀其鍵;`windowMax` 以 `JSON.parse` 取得之無原型字典其鍵(含名為 `__proto__` 者)視為資料鍵。
   - ③**內部交接**:本庫把設定物件交給下層(`runExecCli`、wsemi `execCli`、`getTrace`、`pmTimeout`、`resolveSpawnGate`、w-sysmonitor `createCpuSampler` 等)者,一律為無原型物件;下層讀「呼叫端未給之鍵」不得沿原型鏈讀到被污染之 `Object.prototype`(例:污染 `validate`、`timeoutMs`、`onTrace`、`label` 後結果不變)。
   - ④**不在範圍(維持,不改)**:結果資料之讀取(上游回應 JSON 之 `usage`／`stop_details`／`error`／`model`／`category`、結果物件之 `truncated`／`text`／`finishReason`／`gateWaitedMs`／`gateFailOpen`、Node 內建回呼物件之 `error`／`errorType`),共 21 列;理由:其來源非呼叫端之 opt,而是上游回應或本庫自己組成之結果物件,V4 管的是「呼叫端交入之物件」。
2. **站點全集**:修前以盤點腳本(讀取站點 × 鍵,含 lodash `get` 與屬性存取)加逐檔讀碼盤出 **89 列**,其中處置 **68 列**、維持 **21 列**(上列④);逐列表(檔:行〔修前〕、鍵、修前讀法與接收者、修後、測試)隨本輪報告交付,**帳本只記家族與判準**:

   | 家族 | 檔 | 修後 | 測試 |
   |---|---|---|---|
   | 派工入口之內部交接 | `dispatchClaude`／`dispatchCodex`／`dispatchOpencode`／`dispatchAntigravity`(`omitOwn(opt, OWN_KEYS)`)、`dispatchAiFallback`(`omitOwn`／`mergeOwn`)、`createAiCaller`(`budgetMs`)、`dispatchOpencode` 之 `snapOwn({ onTrace })` | 無原型 | `unit-ownOptPollution`「公開入口之內部交接」12 案 |
   | `runExecCli` 全部讀取 | `runExecCli`(入口 `snapChain`／`readOwnOpt(all)` 快照、`base` 與每次 `execCli` 設定為 `mergeOwn`)、`attemptDeadline`(`attemptHints` 只認自有)、`getTrace`／`pmTimeout`(`snapOwn({ onTrace })`、`Object.create(null)` 之第 3 參數)、`spawnGate` 交接物件 | 無原型 | `unit-ownOptPollution` P1(逐鍵＋全污染＋getter 一次＋自訂原型)、P3、P4 |
   | `cliSpawnGate`／`subQuotaGate`／`goQuotaGate` | `resolveSpawnGate`(入口 `snapOwn`、`state` 之 `mutex`／`queue` 以 `ownGet`)、w-sysmonitor `createCpuSampler`、`resolveSubQuotaGate`(`windowMax` 無原型字典、attemptOpt 以 `ownRead`) | 無原型 | `unit-ownOptNested`「spawnGate」6 案、`unit-ownOptSites` 24 案 |
   | `env` | `readSafeOpt.readEnvOpt`(`snapOwn`)、四家 CLI 之 env 讀取 | 無原型 | `unit-ownOptNested`「env」9 案 |
   | provider 條目與 `defaults`／`callOpt` | `dispatchAiFallback`、`resolveProviders`(`omitOwn(entry, ['envVar'])`、`mergeOwn`)、`resolveCatalogue`(patch 之 `ownRead`／`mergeOwn`)、`dispatchAiWkf`、`wkf/callAiWithFallback`／`runFanout`／`runRolePipeline`／`runFanoutPipeline` | 無原型 | `unit-ownOptNested`「provider 條目…」4 案、「合併語意(N4)」9 案 |
   | 公開入口之呼叫端物件 | `quota/fetchQuotaJson`(`snapOwn(opt)` 後讀 `body`／`maxBodyBytes`)、`callUserFn.readCallerObj`(`snapOwn`) | 無原型 | `unit-ownOptNested`「quotaGate」「readCallerObj」 |
3. **盤點指令**:`git grep -n "snapOwn\|snapChain\|mergeOwn\|omitOwn\|ownGet\|ownRead" -- src`(`execCliOpt` 已退場,`git grep -n "execCliOpt\|EXEC_CLI_READ_KEYS" -- src` 須無程式引用,僅 `ownObj.mjs` 檔頭註解之歷史敘述;`unit-ownObj` O7 掃描之)(實作唯一在 `src/ownObj.mjs`);`git grep -nE "\bomit\(" -- src` → 僅餘 `dispatchAiFallback.mjs` 對「本庫自己組成之結果物件」之一處(`r = omit(r, ['cutByDeadline', 'appliedTimeoutMs'])`,屬結果資料,維持;呼叫端交入之物件一律以 `omitOwn` 取代);污染驗證用 `test/tools/pollutedProtoForTest.mjs`(`withPolluted`／`restorePolluted`:污染鍵為不可列舉、以 `finally` 還原,測試檔不得自寫第二份)。
4. **對應測試**:`unit-ownObj`(20 案:實作自身之契約)、`unit-ownOptNested`(47)、`unit-ownOptPollution`(46)、`unit-ownOptSites`(26,逐站植入型案;其中 2 案為原生變異核查之補案:內部交接物件不可讀時回固定詞彙)。**修前鏡像紅**(修前 `src` ＋ 現行測試檔,2026-12-14 逐檔重跑):`unit-ownObj` 修前無 `src/ownObj.mjs`、整檔載入失敗;`unit-ownOptNested` 18 紅／29 綠(47 案);`unit-ownOptPollution` 37 紅／8 綠(含 P4 組 `before` 之 1 個 hook 失敗,其下 2 案因而未執行;46 案);`unit-ownOptSites` 24 全紅(24 案;其中 `__proto__` 視窗標籤一案、`minAttemptMs` 一組斷言為 mutcheck 重跑後補);`unit-readOwnOptDebug` 6 紅／4 綠(10 案);另 `unit-describeNonJsonBodySecret` 16 紅／5 綠(21 案)、`unit-readEnvFileMissing` 6 紅／2 綠(8 案)。綠者為修前即正確之釘住(預設行為不變、不重疊照附 hex 等)。
5. **已知限制**:〔2026-12-15 da1221 結案:原以 `execCliOpt` 宣告 11 個未給鍵為自有 `null`(為舊版 wsemi `execCli` 逐鍵 lodash `get` 而設);wsemi 1.9.114 起 `execCli` 以 `getOptReader` 只讀自有屬性,`execCliOpt` 與 `EXEC_CLI_READ_KEYS` 已刪,呼叫處改 `mergeOwn`;`unit-ownOptPollution` P4 改驗「Object.prototype 被污染 `validate`／`env`／`cwd`／`input` 時各呼叫處不受影響」,新增 `unit-execCliOptRetired`。`src/ownObj.mjs` 為單一使用端,依 wsemi 收錄原則留在本庫,第二個自有套件需相同語意時再提〕;類別實例之自有可列舉屬性照取、原型上之鍵與存取器不取(同修前之物件展開,未新增拒絕);直接呼叫 `runExecCli` 且傳入自訂原型物件者以 `snapChain` 展平(只此一入口)。

## R-OWNOPT-3 合併語意:`undefined` 視為未給(第 1158 項②;dspec K3)

1. **規則**:兩層以上之設定合併(共用 ← 條目、defaults ← 呼叫端、callOpt ← 階段規格、patch ← 型錄)一律經 `mergeOwn`:後者之值為 `undefined` 者視為未給,**不蓋掉**前者之值〔2026-12-24 起載有防寫設定之鍵(`LOCK_KEYS`:`readOnly`、`sandbox`、`config`)之 `null` 亦同,見 `rulebook_claudelock.md` 第 5 點〕(修前之展開語法 `{ ...a, ...b }` 會以 `undefined` 蓋掉);`null` 與其他值照常覆蓋(`null` 為「給了」,下游依各鍵之無效處置視為未給或拒絕)。
2. **站點全集**(2026-12-14 之行號;`git grep -n "mergeOwn(" -- src` 可重盤):`dispatchAiFallback.mjs:948`、`:1148`(共用 ← 條目)、`dispatchAiWkf.mjs:138`、`:153`、`:156`、`:159`、`:162`(defaults ← 呼叫端、綁定函數)、`wkf/callAiWithFallback.mjs:109`、`:302`、`:306`、`wkf/runFanout.mjs:151`、`:179`、`:194`、`wkf/runFanoutPipeline.mjs:95`、`wkf/runRolePipeline.mjs:135`、`:152`、`resolveCatalogue.mjs:91`、`:263`、`resolveProviders.mjs:232`、`:238`、`quota/getQuotaCodex.mjs:418`、`:440`、`cliSpawnGate.mjs:489`、`runExecCli.mjs:606`。
3. **對應測試**:`unit-ownOptNested`「合併語意(N4)」9 案、`unit-ownObj`(`mergeOwn` 各案)。
4. **等價註記**:經 `readOwnOpt` 取得之快照本就丟棄 `undefined` 值(`if (v !== undefined) o[k] = v`),故少數站點於「兩邊皆為快照」時 `Object.assign` 與 `mergeOwn` 行為相同;仍一律用 `mergeOwn`(單一寫法、不依賴上游已丟棄)。mutcheck 之等價判定見 `state_ownopt.md` 〇之21。

## R-OWNOPT-4 `readOwnOpt` 一般鍵之除錯提示(第 989 項;dspec K3、V20、K9)

1. **規則**:`opt.debug === true` 時,`general` 列名之一般鍵若「給了(非 `undefined`、`null`)而無效」(格式不符或讀取拋錯;下游視為未給而取預設),對每個鍵(每個 tag 一次,去重由 wsemi `rd.warn` 負責)輸出一則 `[tag] invalid opt.<鍵>: must be <格式>, ignored`;**訊息只含 tag、鍵名與格式描述(程式常數),不含值**;出口為 `opt.funLog`(以 `(msg, { fn, reason, key })` 呼叫),未給則 `console.warn`。只提示、不改變回傳之快照與各鍵之取預設行為;嚴格鍵之拒收訊息不變;`debug` 不為 `true` 時完全不輸出。
2. **格式表** `GENERAL_FORMATS`(`src/readOwnOpt.mjs:24-33`):`timeoutMs`(`castTimerMs(v, null) !== null`,**與下游取值同一判定來源**,見 `rulebook_timeout.md` 站點全集)、`userAgent`／`originator`(`isestr`)、`providerTimeouts`(`isobj`)、`splitSemicolon`(布林)、`stamp`／`onReject`(函數);一般鍵未列於表者不提示(無從得知其格式)。判定須與各入口之下游取值一致:新增一般鍵時須同步補表。
3. **實作位置**:`src/readOwnOpt.mjs:113-120`(提示區塊)。
4. **對應測試**:`unit-readOwnOptDebug`(10 案:七個一般鍵無效值各提示且不含值、有效值與未給不提示、`timeoutMs` 界線與 `castTimerMs` 同判定、`debug` 非 `true` 不提示、每 tag 每鍵一次、讀取拋錯之 getter 提示且不含例外文字、不改變回傳、嚴格鍵拒絕訊息不變、出口 `funLog`／`console.warn`、`splitKeys` 接線)、`unit-castTimerMs`「站點全集」(`readOwnOpt.mjs: 1`)。
5. **已知限制**:`debug` 之判讀為 wsemi `getOptReader` 之自有屬性讀取(繼承之 `debug` 不啟用);`general` 與 `keys` 之差異為既有用法陷阱(只列入 `keys` 不列入 `general` 者為嚴格鍵,不走此提示)〔2026-12-15 da1221 已記入 `src/readOwnOpt.mjs` 之 JSDoc 與檔頭、README 第 133 條⑨,並補 `unit-readOwnOptDebug` 一案(`keys`／`general` 差異:提示、不提示、讀取拋錯處置、只列 `general` 者非 all 模式不讀、all 模式照一般鍵讀)〕。

## R-ENVFILE-1 `readEnvFile` 之 `opt.missing`(第 649 項②)

1. **規則**:`readEnvFile(file, opt)` 之 `opt.missing`:`'empty'`(預設)檔案讀不到(不存在、無權限、是資料夾或其他讀取失敗,含 `file` 不是字串)回空物件(同舊行為);`'throw'` 改 throw `readEnvFile: env file is not readable: <原因詞彙>`(依錯誤碼歸類之固定詞彙,如 file not found;錯誤碼只認自有鍵之原因表 `MISSING_REASON`,其餘為 `read failed`;**不含路徑、不轉述系統例外原文**);**`missing` 為嚴格鍵**(dspec K3 之安全例外):給了而非這兩值者 throw,不當成未給(此選項之目的即在使缺檔大聲;拼錯如 `'throws'` 而靜默退回 `'empty'` 恰使呼叫端以為已設防),訊息不含傳入之值,且先於讀檔(無效之 opt 不產生任何 I/O);`opt` 給了而非一般物件(如誤把 `'throw'` 當第二參數)同拋;檔案讀得到而內容為空、只有註解、無有效行者兩者皆回空物件(那是內容、不是讀取問題)。
2. **實作位置**:`src/readEnvFile.mjs:72`(`rd.strictEnum('missing', 'empty', ['empty', 'throw'], …)`)、`:79`(`'throw'` 分支);檔頭設計理由 `:14-20`。
3. **對應測試**:`unit-readEnvFileMissing`(8 案:預設不 throw、`'throw'` 之不存在／資料夾／非字串路徑詞彙、無權限與其他讀取失敗之錯誤碼歸類、錯誤碼恰為 `Object.prototype` 上之名稱者歸 `read failed`、讀得到而內容為空不 throw、無效值拒收且 `readFileSync` 0 次、`opt` 非一般物件拒收且不讀檔、只讀自有屬性〔污染 `missing` 不影響、無原型物件與 getter 只讀一次〕)。
4. **已知限制**:`'throw'` 之原因詞彙為粗分類(不存在、資料夾、非字串路徑、無權限、`read failed`);詳細系統錯誤文字刻意不轉述(含路徑,V20)。
