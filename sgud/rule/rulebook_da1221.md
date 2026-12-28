# 規則帳本(類型:隨 wsemi 1.9.115 收斂——失敗分類改依 `failReason`、opencode `doom_loop`、wsemi 函數改用、殘留站點固定詞彙)

> 2026-12-15 da1221 立(wsemi 1.9.114 起 `execCli` 只讀 `opt` 之自有屬性、失敗結果帶 `failReason`／`errorCode`;本庫隨之收斂與清殘項).依據 dspec〈輸入參數之檢測機制〉:V4(只讀自有屬性)、V20／K9(錯誤訊息不回顯值)、D1(單一遮罩實作);全域設定 §4(自寫通用函數前先查既有).主檔索引見 `sgud/rule/rulebook.md`.狀態見 `sgud/state/state_da1221.md`.

> 2026-12-16 da1221b(外審後修正):改 R-OWNOPT-5 第 6、7 點(`ownRead` 單一描述子、`snapChain` 走訪上限)、R-ECHO-1 第 1～3、6 點(最後防線固定詞彙);「不 reject」之額度讀取器部分記於 `rulebook_wsemiswap.md` R-QUOTATIME-1.

## R-FAILREASON-1 CLI 類失敗結果之 `errorType` 改依 `failReason` 判別

1. **規則**:wsemi `execCli` 之失敗結果帶 `failReason`(`error`／`params`／`timeout`／`stuck`／`exit`／`signal`／`validate`／`truncated`)與 `errorCode`(未能啟動時).帶**自有** `failReason` 者:`timeout`、`stuck`＝逾時類;`error` 或結構上之未啟動(`isSpawnFail`)＝`spawn`;`validate`＝`validation`;其餘＝`exec`.**不再比對 `error` 文字**(`TIMEOUT`、`ENOENT`).無 `failReason` 者(REST 轉接器之結果、本庫合成之失敗結果)照舊依 `error` 文字與結構.`errorType` 既有值與意義不變.
2. **單一來源** `src/failReason.mjs`(`failReasonOf` 只讀自有屬性、讀取拋錯視為無;`isTimeoutFail`);消費者:`getErrorType`、`runExecCli.isTransientFailure`、`attemptDeadline.isTimeoutLike`、`failureKind`、`dispatchAiFallback`、`quota/getQuotaAntigravity`(逾時判定).`errorCode` 不參與分類,只隨結果交給呼叫端.
3. **盤點指令**:`git grep -nE "TIMEOUT|ENOENT|/timeout/i" -- src` → 命中者須為「無 `failReason` 之路徑」(api 類、合成結果)或訊息產生處,不得為 CLI 類結果之分類判斷.
4. **對應測試**:`unit-failReasonClass`(40 案:各 `failReason` 值對應之 `errorType`、「錯誤文字恰含 `TIMEOUT`／`ENOENT` 而實際非該類」之案、api 類照舊、讀取拋錯、繼承鍵不採用;修前鏡像 13 紅).既有 `unit-getErrorType`、`unit-failureKind` 等斷言未改.
5. **判準**:已套＝上列 6 個消費者;刻意不套＝api 類與合成結果(無結構化欄位)、`cliSpawnGate` 內部之 fail-open 錯誤字串.

## R-OCDENY-2 opencode `doom_loop` 拒絕判為 `denied`(補 R-OCDENY-1)

1. **規則**:opencode 對「同一工具以相同輸入連續 3 次」詢問 `doom_loop`,非互動時自動拒絕並以**離開碼 1** 結束;stderr 含 `permission requested: doom_loop`.`dispatchOpencode` 於「離開碼非 0、`errorType` 為 `exec`、未命中既有簽章、stderr 有 `doom_loop` 之拒絕簽章行」時回 `errorType: 'denied'`、`deniedRule: 'doom_loop (<工具名>)'`,`error` 寫明成因與處置(`config.permission` 加 `doom_loop: 'allow'`,並以 `timeoutMs` 收住真迴圈).離開碼 0 之 `doom_loop` 亦用專用文字.`continueLoopOnDeny` 管不到此情形(不改).
2. **其他權限類別於離開碼非 0 時是否亦判 `denied`**:**不判**(維持 `exec`).理由:`doom_loop` 之簽章與離開碼 1 有實測證據;其他類別於離開碼非 0 時,簽章行是否為「被拒而結束」之成因而非只是過程中一次被拒、其後另有失敗,無證據可分(既有 `denied-exit1` 案釘住);推論不足不擴大.
3. **遞補層**:`dispatchAiFallback` 對 `denied` 整組跳過、不冷卻該條目——`doom_loop` 屬規則決定(同規則下重試必再被拒),合宜;`unit-opencodeDoomLoop` 另以案證.
4. **對應測試**:`unit-opencodeDoomLoop`(16 案,假 opencode 執行檔夾具,不呼叫真模型;修前鏡像 10 紅).
5. **判準**:已套＝`opencodeDeny.createDenyWatch().doom()`、`dispatchOpencode` 之判定與文字;刻意不套＝其他類別之離開碼非 0.

## R-WSEMIREUSE-1 自寫之通用函數改用 wsemi 既有函數(DA1～DA7)

1. **規則**(全域設定 §4:自寫通用函數前先查既有):暫存檔名 → `genTmpFilePath`(`getQuotaAntigravity` 之 `--log-file`);環境變數大小寫變體之讀取 → `getEnvValue(env, key, { keepUndefined: true })`(`outputTokenMax.lookupEnv`、`dispatchClaude.inheritedKeyOf`;取字典序第一個,與 Node 傳給子行程者相同),且注入或刪除環境變數時**大小寫變體全部刪除**;`cleanCodexRefs` 之 git 呼叫 → `execCli`(逾時 5 秒／15 秒、`maxBuffer` 16 MiB、`failOnTruncated: true`、環境以 `undefined` 移除 `GIT_DIR`／`GIT_WORK_TREE`／`GIT_INDEX_FILE`);`castOutputTokenMax` → `castIntOr(v, null, { min: 1 })`(2026-12-22 rd1458 併 `castPintOr`／`castCountOr`);`createHash().digest('hex').slice(0, N)` → `src/shaTag.mjs`(包 `str2sha`:孤立代理碼元先以 `toWellFormed()` 正規化〔`str2sha` 對其回空字串〕,空字串回空字串);`readEnvFile` 之讀檔 → `fsReadText`(錯誤碼對照不變;路徑須為非空字串且不含 NUL).
2. **刻意不套**:`cliSpawnGate` 之 `createHash`(`images` 為空時 key 為空字串,`str2sha` 對空字串回空字串而 node:crypto 回非空雜湊,改用會改變鍵值;`unit-shaTag` H3、H4 盤點釘住「`createHash` 僅此一處」).
3. **盤點指令**:`git grep -n "createHash\|randomBytes\|os.tmpdir()" -- src`;`git grep -n "execFile\|execSync\|spawnSync" -- src`.
4. **對應測試**:`unit-shaTag`(H1～H4)、`unit-envCaseVariants`(win32 真子行程對照:偵測值＝子行程實得值、刪除全部變體)、`unit-wsemiReuseDa`(T1 暫存檔名、T2 `readEnvFile`、T3／T4 `cleanCodexRefs` 之參數、環境、逾時、`maxBuffer`、`failOnTruncated`、stdin);既有 `unit-codexRefsClean` S4 改驗 `execCli` 而非 `execFile`.修前鏡像 11 紅／3 綠(純替換者綠).

## R-FETCHQUOTA-1 `fetchQuotaJson` 之 `content-length` 明確判定

> 2026-12-24:判定件 `parseContentLength` 移至 `src/readBodyCapped.mjs`,四家 REST 與金鑰探測共用(R-BODYCAP-1,`rulebook_response.md`);規則不變.

1. **規則**:`content-length` 只收純十進位數字字串(`/^[0-9]+$/`,去頭尾空白後);非字串、空字串、`1e9`、`Infinity`、`0x10`、小數、負數、含雜字元者**視為未給**,不略過預檢亦不當成超大,仍走串流上限(`maxBodyBytes`).有效值大於上限者預檢即拒(`toolarge`).
2. **對應測試**:`unit-fetchQuotaJsonContentLength`(7 案;修前鏡像 2 紅 5 綠);既有 `unit-fetchQuotaJson`(8 案)不變.
3. **mutcheck 等價註記**:`cl !== null` 之守衛於行為上冗餘(`null > n` 為 false,`maxBytes` 恆 ≥ 1)、正則 `[0-9]+` 改 `[0-9]*` 亦同(空字串轉 0 不大於上限);二者保留為可讀性與防禦.

## R-OWNOPT-5 `ownGet`／`ownRead` 不取不可列舉之自有鍵;例外文字固定詞彙;記錄接收函數之成員查找

1. **`ownGet`／`ownRead`**:與 `snapOwn`、`mergeOwn`、`omitOwn`、`snapChain` 一致,只取**自有且可列舉**之字串鍵(`enumerable !== true` 者視為未給).站點全集 17 檔約 60 處皆讀呼叫端資料物件之具名可列舉鍵,無站點須讀不可列舉鍵.測試:`unit-ownObj` O8 組(7 案;修前鏡像 7 紅).
2. **例外文字固定詞彙(R-ECHO-1)**:見下.
3. **記錄接收函數(`log`)之成員查找**:`logAiOutcome.loggerMember` 沿原型鏈查至 `Object.prototype` 之前(類別之原型方法、`console` 式自有成員皆照用;被污染之 `Object.prototype.info`／`warn`／`log` 等不是記錄器之成員),存取器以記錄器為 `this` 呼叫一次;`Proxy` 包成之記錄器沿鏈查不到時退回 `log[n]`.`emitLine` 每行日誌只讀成員一次、以 `Reflect.apply(fn, log, [line])` 呼叫.測試:`unit-echoFixedVocab` E8(6 案).
4. **`execCliOpt`、`EXEC_CLI_READ_KEYS` 已退場**(wsemi 1.9.114 起 `execCli` 只讀 `opt` 之自有屬性):呼叫處(`checkAgyStdinSupport`、`quota/getQuotaAntigravity` ×2、`runExecCli` ×3)改 `mergeOwn`;`unit-execCliOptRetired`(7 案,含 E4 自有 `cwd` 送達之 mutcheck 補案)證各呼叫處於 `Object.prototype` 被污染 `validate`／`env`／`cwd`／`input` 時不受影響.
5. **`ownObj.mjs` 之定位**:單一使用端(本套件),依 wsemi 收錄原則留在本庫;第二個自有套件需相同語意時再提.不再有「過渡」「待 wsemi」.
6. **`ownRead` 與 `ownGet` 取值同源**(da1221b):兩者共用 `readOwnEnum`——只取一次屬性描述子(資料屬性取 `value`、存取器以 `v` 為 `this` 呼叫 getter 一次、只有 setter 者為 `undefined`),不經 `Proxy` 之 `get` 陷阱;判定與取值不得分兩次存取.測試:`unit-ownObj` O8 組之二案(描述子與 `get` 陷阱不一致者取描述子值;只有 setter 者回 `undefined`).
7. **`snapChain` 走訪上限**(da1221b):沿原型鏈走訪之物件數上限 `CHAIN_MAX = 1000`(同 wsemi `chkReadable`、`logAiOutcome.loggerMember`),超過拋 `prototype chain is too deep or cyclic`;`runExecCli` 取原型(含 `Array.isArray`、`getPrototypeOf`)與 `snapChain` 同在一個 `try`,失敗一律回 `opt is not readable: a property is unreadable`.凡沿原型鏈走訪呼叫端物件之迴圈一律須有上限(`Proxy` 之 `getPrototypeOf` 陷阱可回循環或每次回新物件).盤點:`git grep -n "getPrototypeOf" -- src`(逐處判有無迴圈、有無上限).測試:`unit-ownObj` O9 組(深度 999/1000 界線;三形狀 `Proxy` 以子行程驗「有上限、會結束」,探針 `test/tools/probeSnapChainForTest.mjs`;已撤銷 `Proxy`、陷阱拋錯).

## R-ECHO-1 呼叫端例外文字不回顯,改固定詞彙(dspec V20、K9)

1. **規則**:呼叫端之 getter、`toJSON`、標頭值 `toString`、`Proxy` 陷阱所拋例外之文字(可能含金鑰)**不寫進結果之 `error`**;改用 `src/callUserFn.mjs` 匯出之四個常數:`REASON_UNREADABLE`(`a property is unreadable`)、`REASON_NOT_SERIALIZABLE`(`serialization threw (a toJSON, a getter, a BigInt or a circular reference)`)、`REASON_HEADERS`(`a header getter or a header value toString threw`)、`REASON_UNEXPECTED`(`unexpected error (exception text withheld)`;**最後防線(catch-all)一律用它**,來源不明之例外不轉述).注入函數之拋錯文字若保留作診斷(`filterOpencodeFree` 之 `query threw:`),須先經 `redactApiKeyText`.
2. **已套站點**:四個 REST 轉接器之 `body`／`headers`;`dispatchOpencode` 之 `config`;`readSafeOpt` 之 `readDirsOpt`／`checkArrOpt`／`checkSafeOpts`;`readKeyOpt.readKeys`;`dispatchAiFallback` 之 `providers`;`wkf/callAiWithFallback` 之 `spec`／條目;`probeAnthropicKeys` 之 `opt`／`keys`;`filterOpencodeFree` 末道與 `query threw:`(後者遮蔽)、`cliSpawnGate` 之 fail-open `error`、`quota/getQuotaAntigravity` 末道(皆 da1221b);衝突旗標之拒收訊息見第 7 點.
3. **刻意維持(附理由)**:REST 於 HTTP 200 而本體非 JSON 之 `stderr` 診斷與 `validate` 拋錯之 `note`(回應本體與例外文字經單一來源 `redactText` 遮蔽後附加,README 第 129 條載明);`readOwnOpt` 之 `errMsg(err)`(其錯誤為 wsemi `getOptReader` 之固定字串);`failureKind` 之僅分類用途;`callUserFn.awaitUserFn` 之 `note`;`probeAnthropicKeys` 之 fetch 錯誤細節(網路層訊息,非呼叫端物件);呼叫端回調自身之拋錯訊息(`runFanout`／`runRolePipeline` 之 `threw:`、`checkTruncation.validateNote`;dspec〈輸入參數之檢測機制〉V20⑥ 列為保證範圍外);`filterOpencodeFree` 對注入 `query` 回傳物件之 `error`／`stderr` 原樣透傳(CLI 診斷文字,非例外文字,`opencode models` 不用金鑰).
4. **防禦性 catch 之可達性**:`callAiWithFallback` 之 `spec` catch 並非不可達——`spec.fallback` 為於展開(`Symbol.iterator` 取得)時才拋錯之陣列 `Proxy` 者,可越過前置之探針與 `isearr` 而進入該 catch(E7b);E7 與 E7b 斷言整個結果形狀(`ok`、`json`、`error`、`errorType`、`ms`、`tried`),`dispatchAiFallback` 之 `providers` catch 之 `tried: []` 亦由 E6 釘住(mutcheck 補案).`checkArrOpt` 之 catch(前置 `probeReadable`)、`probeAnthropicKeys` 對無原型快照之 catch 為前置探測後之防禦,本輪 mutcheck 抽樣未產生其存活項.
5. **盤點指令**:`git grep -n "errMsg(" -- src`(逐處判是否回顯呼叫端之例外文字).
6. **對應測試**:`unit-echoFixedVocab` E1～E8(16 案;修前鏡像 6 紅,E7 之 getter 路徑本即固定詞彙為綠;E7b、E8 之深度上限與無原型記錄器為 mutcheck 補案);`unit-dispatchApiAnthropic`(金鑰不外洩案)、`unit-dispatchApiRestRedact`(S5)、`unit-keyOptReject`(`length-getter-boom`)三案之斷言由「遮蔽後回顯」改為精確之固定詞彙.da1221b 增 `unit-echoFixedVocab` E9(`filterOpencodeFree` 末道)、E10(`query threw:` 遮蔽)、E11(`cliSpawnGate` 之 `now`／`sleep`／`state.mutex`)、E11b(計數、取樣函數拋錯由探測層接住而不到末道).
7. **衝突旗標之拒收訊息只列本套件之旗標名稱,不含呼叫端所給之字串**(2026-12-24;dspec V20):`extraArgs` 之 `--旗標=值` 為同一個字串,值可能為機密而隨訊息進日誌.
   - **站點全集**(四家 CLI 轉接器,共 4 處):`src/agyArgs.mjs` 之 `readOnly` 與 `--settings`、stdin 傳法與 `STDIN_CONFLICT_SHOW`(二處皆 2026-12-24 改;2026-12-29 自 `dispatchAntigravity` 移出,訊息不變);`src/claudeArgs.mjs` 之 `readOnly` 與 `effort`(原即固定文字).`dispatchCodex`、`dispatchOpencode` 無衝突旗標之拒收.
   - **盤點指令**:`Grep "findFlagArg\(" src`——回傳值只可用於判斷有無,不得進入 `error`.
   - **驗證方式**:四家轉接器之各項設定逐一給含辨識字串之值,起子行程前即拒收者之訊息皆不含該字串(2235 次呼叫,其中 590 次為 `params`,含該字串者 0).
   - **對應測試**:`unit-dispatchAntigravityReadOnly` R6、`unit-dispatchAntigravityStdin` D(逐字比對訊息,並斷言不含所給之值);`unit-dispatchClaudeReadOnly`(既有).
8. **參數不合法之訊息不含所給之值**(2026-12-24;dspec V20):只寫應為何、位於何處.
   - **站點全集**(4 處,皆已套):`dispatchAi` 之種類;`wkf/callAiWithFallback` 之 `spec` 無效(2 處回傳,同一固定文字)與名稱查無定義(只報 `use`、`fallback[i]`,取自 `buildChain` 之 `missingAt`);`wkf/runFanout` 之名額規格.
   - **刻意維持**:階段代號 `stage[id]`(結果物件本身即以此代號為鍵,並列於 `failedStage`);`pick` 指名而目錄所無者之日誌列(`logAiOutcome`,其用途即列出打錯之 id,資料另在 `missing`);額度查詢之 `email`(結果物件自有欄位);`ENV_ERROR`、`agy` 執行檔路徑等本機設定之診斷.
   - **盤點指令**:`Grep "(error|Error|reason|msg)[^\`]*\`[^\`]*\$\{" src`,逐處判插入者是本套件之字面、數值、位置,或呼叫端之值.
   - **對應測試**:`unit-echoFixedVocab` E12～E14(斷言整個結果物件不含所給之值).

## R-TESTGUARD-1 單元測試不得起用本機之真實 AI CLI(2026-12-16 da1221c)

1. **規則**:匯入圖(含 `test/tools` 探針與字串給出之 `src` 路徑)到達「依名稱起 `claude`／`codex`／`opencode`／`agy` 之模組」的 `unit-*.test.mjs`,其**每個頂層 `describe`** 皆掛守門:`cliGuard()`,或自行以 `pathWithoutRealCli()` 改 `PATH` 並於 `after` 還原.守門自 `PATH` 移除含真 CLI 之資料夾(含 `gemini`),以系統之查找指令斷言皆解析不到,斷言失敗即整檔紅.假 CLI 以絕對路徑給 `exe`,或於守門之後前置於 `PATH`.
2. **為何需要**:變異與修前版會把 `exe` 退回預設名;本行程之 `netGuard` 管不到子行程.
3. **單一來源**:`test/tools/cliGuardForTest.mjs`(`hostileValuesForTest.pathWithoutRealCli` 為其轉匯出).
4. **站點全集與盤點**:由 `test/unit-cliGuard.test.mjs` 每次執行時掃描(S1 測試檔、S2 `src/` 起子行程之模組清單;新增者未登記即紅),不另列靜態清單.
5. **判準**:已套＝上述 `unit-*`;**刻意不套**＝`api-*`(本即需真實 CLI 或外部端點者,各以環境變數或可用性自行略過;`api-opencodeOutputCap` 以本機 `opencode` 打本機假服務、代理封外,屬預設全套),以及未到達上述模組之 `unit-*`.
6. **變異**:跑機械變異時另須確認工具印出「AI CLI 守門」一行,測試自帶之守門不取代之.

## R-RESTTEXT-1 伺服器回應之值進樣板字串前須限型別(2026-12-16 da1221c)

1. **規則**:REST 轉接器自回應本體取出、其後會進樣板字串或字串串接之值,只採字串、數值、布林,其餘視為未給.`JSON.parse` 可得自有 `toString`／`valueOf` 非函數之物件,轉型即拋 `TypeError`,使載明 resolve 結果物件之函數改為 reject.
2. **已套**:`dispatchApiOpenaiResponses` 之 `status`、`incomplete_details.reason`、`error.message`、`error.code`(`textOrNone`);`dispatchApiAnthropic` 之 `category` 與各家 `finishReason` 之正規化本即「非字串即未給」.
3. **盤點**:`git grep -nE "get\(j, '" -- src`(逐處看取得之值是否進字串).
4. **對應測試**:`unit-dispatchApiOpenaiResponses` 二案(假 `fetch`,不連網;修前紅:`TypeError`).
