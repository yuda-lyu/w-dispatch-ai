# 規則帳本:給了而無效之目標與來源、重試時之累積值、共用內部模組(R-TARGETOPT-1、R-CLI-RETRYTAIL-1、R-JSONLINES-1、R-STRARR-1、R-HEADER-1、R-STATEFILE-1、R-STATEREAD-1)

本檔自 2026-12-23(da1472、da1472b)起單列;索引見 `sgud/rule/rulebook.md`.

## R-TARGETOPT-1 決定「連到哪裡、寫到哪裡、用哪個來源之金鑰、查哪個帳號」之設定,給了而無效即拒

1. **規則**:下表各鍵「給了」(非 `undefined`、`null`)而無效者,一律拒絕而不改用預設;拒絕時不讀憑證、不連網、不起子行程、不寫檔.訊息固定(`invalid opt.<鍵>: must be <種類>`),不回顯所給之值.非同步之對外函數回 `errorType 'params'`,同步之建構函數同步 throw.空字串屬給了而無效(唯 `email` 之 `''` 為文件載明之「不比對」).
2. **判定件**(單一來源):字串 `readStrOpt`、布林 `readBoolOpt`、函數 `readFunOpt`(`src/readSafeOpt.mjs`);路徑經 wsemi `rd.strictPath`(另拒含 NUL 者);`email` 為 `src/quota/readEmail.mjs`;狀態檔為 `src/wkf/stateFileOf.mjs`.
3. **站點全集**:

| 函數 | 鍵 | 無效時改前之行為 | 改後 |
|---|---|---|---|
| `getQuotaClaude` | `usageUrl`、`profileUrl` | 改用官方網址並帶權杖送出 | `params` |
| `getQuotaClaude` | `profileFallback` | 視為開啟而多查一個端點 | `params` |
| `getQuotaClaude` | `useProfile`(2026-12-24 新增;R-QUOTAOWNER-1) | (新鍵)視為未給時,呼叫端以為 `email` 已由帳號端點確認,實為帳號檔所載 | `params` |
| `getQuotaCodex` | `usageUrl` | 改用官方網址並帶權杖送出 | `params` |
| `getQuotaCodex` | `useAppServer`、`fallbackHttp` | 視為開啟而起子行程、連網 | `params` |
| `getQuotaClaude`、`getQuotaCodex`、`getQuotaAntigravity` | 第一引數 `email` | 視為不比對;設定物件誤放於此時,設定全數未生效而查本機預設帳號 | `params` |
| `createFileStore`、`createUsageCounter` | `file`、`dir`、`name` | 改寫到另一鍵或預設檔名所指之檔 | throw |
| `resolveCatalogue`(`createAiCaller` 經此) | `envFile` | 改用 `process.env` 之金鑰 | throw |
| `resolveProviders` | 條目之 `envVar`(條目未帶有效 `keys` 時) | 視同未給,CLI 條目即改走登入態 | throw(訊息帶條目原索引) |
| `probeAnthropicKey`、`probeAnthropicKeys` | `fetch` | 改用全域 `fetch` 而真的送出 | 分類 `other`;`params` |
| `coolEntry`、`coolingOf` | `opt` 本身 | 非一般物件視為未給 | throw |

4. **刻意不套**(主參數給了物件而得空結果,但不改變查哪個帳號、寫到哪裡、連到哪裡):`probeAnthropicKeys(keys)`(無有效金鑰即不送)、`readEnvFile(file)`(讀不到回空或依 `missing` 拋錯)、`resolveProviders(providers)`(非陣列回空清單)、`splitKeys`、`parseIndexList`、`callAiWithFallback(prompt)`(各家 `prompt` 判定擋下).既已拒絕者:各 `dispatch*` 之 `prompt`、`filterOpencodeFree` 之 `providers`、`fetchQuotaJson` 之 `url`、`coolEntry`／`coolingOf`／`forgetQuota` 之 `state`、`id`.
5. **盤點指令**:`Grep "strictPath\(" src` → 4 站(`resolveCatalogue` 1、`stateFileOf` 3);`Grep "readEmail\(email\)" src` → 4 站(定義 1、讀者 3);`Grep "readStrOpt\(get\(opt, '(usageUrl|profileUrl)'" src` → 3 站;`Grep "readBoolOpt\(get\(opt, '(profileFallback|useProfile|useAppServer|fallbackHttp)'" src` → 4 站.
6. **對應測試**:`test/unit-targetOpts.test.mjs`(每列至少一案,皆斷言請求數 0;未給照舊亦各有一案);`test/unit-quotaParamsShape.test.mjs`(額度讀者拒收時結果欄位仍齊全);`test/unit-quotaReaderArgs.test.mjs`(未給 `usageUrl` 查官方端點、給了只查所給者;`timeoutMs`;錯誤訊息不含權杖與帳號 ID).

## R-CLI-RETRYTAIL-1 轉接器自行累積之子行程輸出,於每次嘗試開始時清空

1. **規則**:四家 CLI 轉接器與 `runExecCli` 供判讀 `errorType`、`limitUntil`、`failureDetail`、`errorDetail` 之尾段、事件流全文、被拒監看,只反映最後一次嘗試.接線唯一入口 `src/onAttemptStart.mjs`:以 `execCli` 觀察事件 `attempt` 為準,不用 `spawn`(同步起不來之嘗試沒有 `spawn` 事件,前次之累積會留到結果).呼叫端之 `onTrace` 照常收到全部事件.
2. **例外**:回傳之 `raw`(agy)仍為本次 `execCli` 呼叫之累積全文;判定成功與否則只看最後一次嘗試之片段.
3. **盤點指令**:`Grep "onAttemptStart\(" src` → 定義 1、使用 4(`dispatchAntigravity`、`dispatchClaude`、`dispatchCodex`、`dispatchOpencode`;另 JSDoc 範例 1 列).新增會累積輸出之轉接器須同接.
4. **對應測試**:`test/unit-retryTail.test.mjs`(各家兩個方向:先額度後他因、先他因後額度).每一個累積器各須有一組案——stdout 與 stderr 尾段、事件流全文、被拒監看分別清空,只測其一時刪掉另一個之清空仍全綠(2026-12-23 da1472c 以變異查得,補 claude 與 codex 之 stderr、opencode 預設輸出格式之被拒簽章三案).

## R-JSONLINES-1 逐行解析 CLI 之 JSON 事件流只用 `src/parseJsonLines.mjs`

1. **規則**:只要物件者用 `parseJsonLines(text)`;須保留非事件行原文者逐行用 `parseJsonLine(s)`.不在他處自寫「切行＋`JSON.parse`＋略過非物件」.
2. **盤點指令**:`Grep "parseJsonLines?\(" src`(排除 `parseJsonLines.mjs` 與註解)→ `claudeLimitHit`、`codexLimitHit`、`failureKind`、`parseAgyStream`、`parseCodexEvents`、`parseOpencodeEvents` 六檔.
3. **對應測試**:`test/unit-failureKind.test.mjs` 與各解析器之測試檔.

## R-STRARR-1 呼叫端所給陣列之物化只用 `src/snapArr.mjs`

1. **規則**:每個元素只讀一次;長度非有效、超過上限、讀取拋錯三者回固定訊息(不轉述例外文字);字串元素之取用與無效計數用 `pickStrs`(`undefined`、`null`、`''` 不計入無效).是否為陣列由使用者先判.
2. **站點**:`readKeyOpt`、`readSafeOpt.readDirsOpt`、`probeAnthropicKeys`(只用 `snapArr`,逐元素回報無效者).
3. **盤點指令**:`Grep "snapArr\(|pickStrs\(" src`(排除 `snapArr.mjs`)→ 3 檔、5 站.
4. **對應測試**:`test/unit-sharedInternals.test.mjs` A 組.

## R-HEADER-1 REST 請求標頭之合併只用 `src/mergeHeaders.mjs`

1. **規則**:標頭名不分大小寫,大小寫不同之同名標頭,後者取代前者;不得送出合併之逗號串.合併次序由各轉接器決定(有 `key` 時 OpenAI 系與 Typesafe 以 `key` 為準,Anthropic 以 `headers` 為準).
2. **盤點指令**:`Grep "mergeHeaders\(" src` → 定義 1、使用 4(四家 REST)、JSDoc 範例 1 列.
3. **對應測試**:`test/unit-sharedInternals.test.mjs` H 組.

## R-STATEFILE-1 跨行程狀態檔只用 `src/wkf/writeStateJson.mjs` 寫

1. **規則**:同夾暫存檔寫完再改名就位(wsemi `fsWriteTextAtomic`),讀取端不會讀到半截;內容格式與修前逐位元相同(2 格縮排、檔尾無換行),舊檔照讀;檔為符號連結者寫到其指向之檔、連結保留,指向尚不存在者於該處建立(2027-01-02;wsemi 之 `followLink: true`,不自行解析連結).失敗(含無法序列化、連結互相指向、指向資料夾)回 `{ error }`,舊檔原樣、無暫存殘留.
2. **政策**:冷卻與計次檔寫入失敗時略過該次寫檔、不拋錯,該次改動留在行程內,下一次寫入即補上(R-STATEREAD-1 第 3、4 點).Windows 上目標檔被他行程開著時改名會失敗,有界重試(約 0.3 秒)用盡後屬此情形;不退回就地覆寫.
3. **盤點指令**:`Grep "writeStateJson\(" src` → 定義 1、使用 2(`createFileStore`、`createUsageCounter`)、JSDoc 範例 1 列;`Grep "fsWriteJson|writeFileSync" src/wkf` → 僅 `writeStateJson.mjs` 註解 1 列.
4. **對應測試**:`test/unit-sharedInternals.test.mjs` S 組;`test/unit-stateFileKinds.test.mjs`(連結之處置以替身模擬,不需建立符號連結之權限:指向既有之檔、尚不存在之處、資料夾、互相指向四種;`getDate` 之日期鍵判定).

## R-STATEREAD-1 跨行程狀態檔讀不到不等於沒有資料,只用 `src/wkf/readStateJson.mjs` 讀

1. **規則**:讀出後會整份寫回之狀態檔,讀取結果分三類.「讀不到」者不得以空內容寫檔.

| 類 | 判定 | `readStateJson` 之結果 | 使用端 |
|---|---|---|---|
| 沒有資料 | wsemi `fsReadJson` 之 `state` 為 `missing`(`ENOENT`、`ENOTDIR`) | `readable: true`、空物件 | 照常寫檔 |
| 內容毀損 | `state` 為 `corrupt`(讀得到而非合法 JSON),或內容不是物件 | `readable: true`、空物件 | 下一次寫入取代 |
| 讀不到 | 其餘(`state` 為 `unreadable`、`invalid`):一切其他讀取失敗(`EBUSY`、`EPERM`、`EACCES`、`EISDIR`、`UNKNOWN`、沒有錯誤碼者等) | `readable: false` | 不寫檔,改動留在行程內 |

2. **重試**:讀不到者以 wsemi `delay` 之 `useSync` 同步等待後再讀,最多再讀 3 次,等待名目合計不超過 100 毫秒;執行環境不能同步等待者不重試.每次作業(`get` 需重讀時、`set` 需先讀時、`bump`、`today`)各自重試,檔案持續讀不到時每次作業皆等待.
3. **站點一 `createUsageCounter`**:增量先記入行程內之待併紀錄(以檔案絕對路徑為鍵,同一檔之各計數器共用),讀得到即併入檔案內容寫回,寫成才移除,故不遺失、不重複計.`today` 之回傳含待併者(讀不到檔案時只含待併者);有待併者時 `today` 亦寫回,沒有則只讀.
   - `keepDays` 之裁剪只由 `bump` 於寫檔時為之,刪去者為最舊之日;`today` 寫回時保留檔案內全部日期.同一檔可由多個計數器使用,查詢者之 `keepDays` 可能小於記帳者(未給即 14),由查詢裁剪會刪去記帳者要保留之日.
   - 日期與計帳鍵為外部給之字串,以自有屬性讀寫(`ownRead`、wsemi `setOwnKey`):`__proto__` 等與原型成員同名者照一般鍵計數,不寫到 `Object.prototype`,原型上之值不當成既有之數.
4. **站點二 `createFileStore`**:
   - `get` 讀不到:回既有之共用物件(首次即讀不到者為空物件),不更新簽章,下次再讀.
   - `set`:先前有讀不到或寫入失敗,而檔案又不是本行程所知之版本者,先再讀一次;讀得到即以檔案內容為底併上本行程改過者再寫,仍讀不到則不寫檔.
   - 寫入失敗:不更新簽章.`get` 恆回同一物件.
   - 未曾 `get` 即 `set` 者,以傳入之物件本身為共用物件;不可擴充者(凍結、密封、禁止擴充)不能就地更新,取其淺層複本,其後之 `get`、`set` 不拋錯.
   - 「本行程改過者」以最後一次與檔案一致時之內容為基準逐鍵比對;頂層鍵之值為物件者再往下比一層(`cooling`、`cursors`、`quota`、`failStreak` 皆以 id 為鍵),條目整筆取用、不混合兩方之欄位,同一條目兩方皆改過時取本行程者.只比到頂層不足:`dispatchAiFallback` 取得狀態後會補上空的 `cursors`、`cooling`,整個頂層鍵取代即把檔案內其他條目清空.
   - 取不到檔案狀態(`stat` 失敗而錯誤碼不是 `ENOENT`、`ENOTDIR`;`createFileStore` 內之 `NO_DATA_CODES`,須與上表「沒有資料」一致)者簽章為未知,恆重讀,不當成檔案不存在.
5. **已知限制**(不處置):跨行程同時「讀、改、寫」同一檔者,後寫者仍蓋掉先寫者之改動,使用端須自行加鎖或各用一檔;行程結束前一直無法讀寫者,該段改動隨行程消失;`createFileStore` 首次讀不到而 `get` 回空物件時,呼叫端若另作副本修改,其間同一行程之他處已讀到檔案,再以該副本 `set` 者,副本之 `cursors`、`cooling` 等整鍵取代檔案原有之內容(`set` 對副本一向以頂層鍵取代).呼叫端應就地修改 `get` 所回之物件再 `set`,不另作副本;`dispatchAiFallback` 即如此,不受影響.
6. **盤點指令**:`Grep "readStateJson\(" src` → 定義 1、使用 3(`createFileStore` 2〔重讀、補回自用欄位〕、`createUsageCounter` 1)、JSDoc 範例 1 列;`Grep "fsReadJson\(" src` → 2 站(`readStateJson`;`quota/readJsonOrNull` 只讀不寫回,刻意不套).新增「讀出後整份寫回」之檔案時須同用本模組.`Grep "sync\((true|false)\)" src/wkf/createUsageCounter.mjs` → 2 列(`bump` 為 `true`、`today` 為 `false`);`Grep "ownRead\(|setOwnKey\(" src/wkf/createUsageCounter.mjs` → 5 列(讀 3、寫 2),該檔不得以 `raw[…]`、`cur[…]` 直接讀寫.
7. **對應測試**:`test/unit-stateFileUnreadable.test.mjs`(R 分類與重試、U 計數、S 狀態、M 隨機失敗、N 可讀寫時之次數與格式、L 實際占用).其中 U7 為查詢者與記帳者之 `keepDays` 不同,U8 為裁去最舊之日,U9 為鍵名與原型成員同名;S16 為讀回而未寫成前他行程再改,S17 為寫入失敗前後同一物件,S18 為未曾失敗時就地改而未 `set` 者不保留,S19 為不可擴充之物件.
8. **`createFileStore` 之 `ownKeys`**(2026-12-29 da1829):`get` 剔除;`set` 時 `at` 以外之各鍵以寫入當下檔案內之值補回(檔案沒有者不新增;傳入之狀態自帶同名鍵者不採用;以 `setOwnKey` 寫,`__proto__` 亦為自有鍵),`at` 恆為本次之時間戳.該次讀不到檔案者不寫檔(寫了即把自用欄位寫掉),同「讀不到」之處置.只有 `at`(預設)者不多讀檔.測試:`test/unit-createFileStoreOwnKeys.test.mjs`.
   - **同一檔案之多個實例**(2026-12-31 fc1928):共用紀錄 `SHARED` 保存各實例 `ownKeys` 之聯集(`shared.ownKeys`,只增不減),剔除與補回一律依聯集,不依各實例自己所列者;聯集含 `at` 以外之鍵者,任一實例之 `set` 皆讀檔一次.共用物件已有內容而新增實例使聯集變大者:該鍵即自共用物件剔除,簽章清空並設 `behind`,下次 `get` 或 `set` 先重讀檔案併入,未落檔之改動保留.盤點指令:`Grep "ownKeys" src/wkf/createFileStore.mjs`(工廠內除讀取選項與併入聯集外,皆須為 `shared.ownKeys`).測試:同檔 K7、K8.

## 環境變數名之比對

依平台規則取變數(Windows 不分大小寫、其他平台區分)只用 `src/envOf.mjs`(`envKeyOf` 取實際鍵名而不讀值、`envValueOf` 取值),底層為 wsemi `getEnvValue`;歸 R-CALLWSEMI-1(`rulebook_wsemiswap.md`).站點:`dispatchAiFallback`、`opencodeUpstream`、`getQuotaClaude`、`getQuotaCodex`、`resolveProviders`、`subQuotaGate`.測試 `test/unit-sharedInternals.test.mjs` E 組(`win32`、`linux` 各一案).
