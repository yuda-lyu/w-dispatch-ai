# 規則帳本:給了而無效之目標與來源、重試時之累積值、共用內部模組(R-TARGETOPT-1、R-CLI-RETRYTAIL-1、R-JSONLINES-1、R-STRARR-1、R-HEADER-1、R-STATEFILE-1)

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

1. **規則**:同夾暫存檔寫完再改名就位(wsemi `fsWriteTextAtomic`),讀取端不會讀到半截;內容格式與修前逐位元相同(2 格縮排、檔尾無換行),舊檔照讀;檔為符號連結者寫到其指向之檔.失敗(含無法序列化)回 `{ error }`,舊檔原樣、無暫存殘留.
2. **政策**:冷卻與計次檔寫入失敗時略過該次寫檔、不拋錯(與修前相同),行程內之狀態不受影響,下一次寫入即補上.Windows 上目標檔被他行程開著時改名會失敗,有界重試(約 0.3 秒)用盡後屬此情形;不退回就地覆寫.
3. **盤點指令**:`Grep "writeStateJson\(" src` → 定義 1、使用 2(`createFileStore`、`createUsageCounter`)、JSDoc 範例 1 列;`Grep "fsWriteJson|writeFileSync" src/wkf` → 僅 `writeStateJson.mjs` 註解 1 列.
4. **對應測試**:`test/unit-sharedInternals.test.mjs` S 組;`test/unit-stateFileKinds.test.mjs`(連結之處置以替身模擬,不需建立符號連結之權限;`getDate` 之日期鍵判定).

## 環境變數名之比對

依平台規則取變數(Windows 不分大小寫、其他平台區分)只用 `src/envOf.mjs`(`envKeyOf` 取實際鍵名而不讀值、`envValueOf` 取值),底層為 wsemi `getEnvValue`;歸 R-CALLWSEMI-1(`rulebook_wsemiswap.md`).站點:`dispatchAiFallback`、`opencodeUpstream`、`getQuotaClaude`、`getQuotaCodex`、`resolveProviders`、`subQuotaGate`.測試 `test/unit-sharedInternals.test.mjs` E 組(`win32`、`linux` 各一案).
