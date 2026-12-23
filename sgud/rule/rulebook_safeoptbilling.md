# 規則帳本(類型:safeopt 規則 11(影響計費之 opt 與 `env`／`exes`／`pick`／`patch` 之值))

> 自 `rulebook_safeopt.md` 抽出(2026-11-25 t628 依全域 sgud 規則整理:`rulebook_safeopt.md` 逾約 30KB 門檻,過長即依類型拆檔;節號與標題不變,不刪內容,只搬移).本檔收:R-SAFEOPT-1 規則 11(影響計費之 opt 與 `env`／`exes`／`pick`／`patch` 之值;含盤點表與 tdai2b 補).主檔索引見 `sgud/rule/rulebook.md`.

11. **影響計費之 opt 與 `env`／`exes`／`pick`／`patch` 之值**(排程第 553 項主控裁定;2026-11-23 tdai2;dspec §11〈安全相關 opt 為 K3 之例外〉之「影響下單數量或金額之 opt 視同安全相關 opt」):
    - **判準**:給了而無效時**會改變計費**(改用 CLI 預設模型、預設 effort、預設輸出上限、預設 `max_tokens`、實際發出請求)者 ⇒ 給了而無效即以 `params` 拒絕(`attempts 0`、起子行程／送請求之前、訊息不回顯值);不改變計費者 ⇒ 維持 K3(視為未給).未給＝`undefined`／`null`;`model`／`effort`(名稱型)與 Anthropic `effort`(列舉型)之 `''` 為文件載明之預設,亦視為未給(`readNameOpt`、`readEnumOpt`);`outputTokenMax`、`body`、`fetch`、`crossCheck` 之 `''` 為給了而無效.
    - **判定單一來源**(`src/readSafeOpt.mjs`):`readNameOpt`(`model`、agy `effort`)、`readEnumOpt`＋`ANTHROPIC_EFFORTS`(Anthropic `effort`;不經原型鏈判定)、`readTokenMaxOpt`(委派 `castOutputTokenMax`,回傳之值即使用之值)、`readFunOpt`(`fetch`)、`readBoolOpt`(`crossCheck`,既有)、`checkReadObj`(四個 REST 之 `body`,對 `readCallerObj` 已物化之值判一般物件)、`checkObjOpt(v, name, vals)`(形狀;`vals` 為 `'env'`／`'exe'` 時另驗**資料屬性**之值,**存取器不執行**)、`readEnvOpt`(形狀後物化一次、於副本上驗全部值)、`readExesOpt`(同,回物化副本)、`checkArrOpt`／`assertArrOpt`(`pick`).`checkSafeOpts` 之 `SAFE_SPEC` 加 `name`／`enum`／`tokmax`／`fun`／`obj` 五種判定(含 `api-openai-compat`／`api-openai-responses` 之 `body`),遞補層於發 `try` 之前同源判定.
    - **`env` 之值**:須為原始字串;**`undefined` 合法**——實測(Node 24,Windows)`spawn` 之 `env` 值為 `undefined` 者子行程不收到該變數(`has: false`),`null`→`'null'`、數字→`'123'`、布林→`'true'`、物件→`'[object Object]'`、陣列→`'1,2'`、函數→其原始碼、`BigInt`→`'10'`、`String` 包裝物件→原字串、`Symbol`→拋 `TypeError`;wsemi `execCli` 文件載明「值為 `undefined` 代表移除該變數(可遮蔽繼承值),值為 `null` 會成為字面字串 `'null'` 故建議勿傳」,`dispatchClaude` key 模式自身即以 `undefined` 遮蔽繼承之憑證變數.故 `undefined` **不是「視同未給」**(未給該變數＝繼承 `process.env`,`undefined`＝移除),維持原樣照傳(合法輸入行為不變);其餘非字串(含 `null`)拒絕.空字串為合法之字串值.`process.env` 本身不驗(值恆為字串).`resolveProviders`／`resolveCatalogue` 之 `env`(金鑰來源)只驗資料屬性之值與**被取用之變數值**(getter 於取值處讀一次再判),未被取用之 getter 不執行(既有契約).
    - **`exes` 之值**:各 kind 之值須為非空字串;`undefined`／`null` 為未給該 kind(照舊略過);`''`、數字、布林、物件、陣列、包裝物件、函數、`Symbol`、`BigInt` 同步 throw.`exes` 物化一次(getter 只讀一次,檢查之值即注入之值),`resolveCatalogue` 將副本交 `resolveProviders`.
    - **`pick`**:給了而非陣列(含 `''`)同步 throw(修前視同未給而全取、含付費條目);空陣列、未給照舊(全取);元素非字串列入 `missing`(不 throw,既有).**`patch`**:給了而非物件(含陣列、`Map`)同步 throw(修前整份略過);逐 id 之非物件值仍略過(**未改,列裁示**).
    - **盤點表**(站點為 2026-11-23 本批改後之 `file:line`;全表含無效時之計費後果見 `sgud/state/state_tdai2.md`):
      | 站點 | opt | 修前處置 | 判定 | 判定函數 |
      |---|---|---|---|---|
      | `dispatchClaude.mjs:390` | `model` | 無效→不帶 `--model`,CLI 預設模型 | **拒絕** | `readNameOpt` |
      | `dispatchCodex.mjs:114` | `model` | 無效→不帶 `-m` | **拒絕** | `readNameOpt` |
      | `dispatchOpencode.mjs:322` | `model` | 無效→不帶 `-m` | **拒絕** | `readNameOpt` |
      | `dispatchAntigravity.mjs:275` | `model` | 無效→不帶 `--model`(agy 預設 Argon Medium) | **拒絕** | `readNameOpt` |
      | `dispatchAntigravity.mjs:280` | `effort` | 無效→不帶 `--effort` | **拒絕** | `readNameOpt` |
      | `dispatchOpencode.mjs:330` | `outputTokenMax` | 無效→預設 128000／呼叫端環境 | **拒絕** | `readTokenMaxOpt` |
      | `dispatchApiAnthropic.mjs:463` | `effort` | 無效→不送,API 依模型預設 | **拒絕** | `readEnumOpt` |
      | `dispatchApiTypesafeSystemone.mjs:327` | `model` | 無效→`jev-latest` | **拒絕** | `readNameOpt` |
      | `dispatchApiAnthropic.mjs:477`、`dispatchApiOpenaiCompat.mjs:395`、`dispatchApiOpenaiResponses.mjs:445`、`dispatchApiTypesafeSystemone.mjs:348` | `body` | 非物件→`{}`,預設 `max_tokens` | **拒絕** | `checkReadObj` |
      | `dispatchApiAnthropic.mjs:435` | `fetch` | 非函數→全域 `fetch`(真實請求) | **拒絕** | `readFunOpt` |
      | `dispatchClaude.mjs:401` | `fetch`(交叉確認) | 非函數→全域 `fetch` | **拒絕** | `readFunOpt` |
      | `dispatchClaude.mjs:397` | `crossCheck` | 非布林→視為開(多發請求) | **拒絕** | `readBoolOpt` |
      | `dispatchApiAnthropic.mjs:429`、`dispatchApiOpenaiCompat.mjs:372`、`dispatchApiOpenaiResponses.mjs:422` | `model` | 必填,未給或無效本就 `params` | 本就拒絕(不改) | `isestr` |
      | `resolveProviders.mjs:110-118`、`resolveCatalogue.mjs:210-216` | `env`(值)、`exes`(值)、`pick`、`patch` | 見上 | **拒絕** | `assertObjOpt(…,'env')`、`readExesOpt`、`assertArrOpt`、`assertObjOpt` |
      | `readSafeOpt.mjs:151`(`readEnvOpt`)經 `runExecCli`、四家 CLI、`filterOpencodeFree`、額度讀者 | `env`(值) | 非字串原樣交子行程(轉成字面字串) | **拒絕** | `readEnvOpt` |
      | `dispatchOpencode.mjs:336` | `agent` | 無效→`build` | **維持**(權限面而非計費;主控 tdai1b、tdai2b 裁定) | — |
      | `dispatchOpencode.mjs:384`(`checkConfigOpt`;判定在 `readSafeOpt.mjs:496`) | `config` | 非字串非物件→略過而沿用使用者既有設定(其內可載 model、provider 之預設) | **拒絕**(tdai2b 主控裁定;`''`、字串、一般物件、未給照舊) | `checkConfigOpt`(`SAFE_SPEC` opencode 加 `config`) |
      | `resolveProviders.mjs:119,214`、`resolveCatalogue.mjs:218,241`(判定在 `readSafeOpt.mjs:207,221`) | `patch` 內逐 id 之值 | 非物件值略過(丟掉覆寫之欄位如 `model`) | **拒絕**(tdai2b;`undefined`／`null` 為未給該 id) | `readPatchOpt` |
      | `resolveCatalogue.mjs:211` | `catalogue` | 非陣列→改用含付費條目之內建目錄 | **拒絕**(tdai2b;未給才用內建目錄、`[]` 合法) | `assertArrOpt` |
      | `maxRetries`、`timeoutMs`、`retryDelayMs`、`promptVia`、`printTimeout`、`stopOnLimit`、`detectTruncation`、`continueLoopOnDeny`、`acceptTruncated`、`system`、`headers`、`crossCheckModel`、`crossCheckBaseURL`、`spawnGate`、`probeAnthropicKeys.model`(非派工) | — | 無效→視為未給 | **維持 K3**(不改變計費:只會更少重試、更短逾時、更保守之旗標、或更便宜之探測) | — |
    - **訊息(K9)**:名稱型 `<name> must be a non-empty string when given (got <typeof>); …`、列舉型 `effort must be one of low, medium, high, xhigh, max when given (got <typeof>); …`、輸出上限型 `outputTokenMax must be a positive integer (number or numeric string) when given (got <typeof>); …`、函數型 `fetch must be a function when given (got <typeof>); …`、物件型 `body must be an object when given (got <typeof>); …`、`pick must be an array when given (…)`、值型 `env values must be strings when given (<n> invalid, first got <typeof>); …`／`exes values must be non-empty strings when given (…)`;皆不含值本身、變數名與 kind 名.
    - **刻意不套**:`providerTimeouts`(逾時,不改變計費);`mergeCatalogue` 單獨呼叫之 `catalogue` 非陣列仍用內建目錄(其自身之匯出契約,測試釘住;`resolveCatalogue`／`createAiCaller` 已先拒絕);`resolveProviders` 之 `env` 其未被取用且為存取器之值(不執行 getter,無從判).(2026-11-23 tdai2b 前列於此之 `patch` 內逐 id 之非物件值、`resolveCatalogue.catalogue` 為非陣列、`dispatchOpencode.config` 已套用,見下條.)
    - **tdai2b 補**(排程第 601 項主控裁定 2、3、4;與上列同一單一來源):①`patch` 內逐 id 之值給了而非一般物件(字串、數字、布林、陣列、`Map`、函數、包裝物件、`Symbol`、`BigInt`、`''`、已撤銷之 `Proxy`)同步 throw,`undefined`／`null` 為未給該 id,未列之 id 照舊:`readPatchOpt`(與 `readExesOpt` 同源之 `readMapOpt`,物化一次、於副本上驗全部值;`checkObjValues` 加 `'obj'` 種類),訊息 `patch values must be objects when given (N invalid, first got <typeof>)…`,不含 id 與值;`resolveProviders` 與 `resolveCatalogue` 皆用其副本(getter 只讀一次,K4);②`resolveCatalogue`(及經之之 `createAiCaller`)之 `catalogue` 給了而非陣列同步 throw(`assertArrOpt`,訊息 `catalogue must be an array when given…`),先於合併與讀 `envFile`;未給(`undefined`／`null`)才用內建目錄,`[]` 為合法之空目錄;③`dispatchOpencode.config` 給了而非字串亦非一般物件(數字、布林、陣列、`Map`、函數、包裝物件、`Symbol`、`BigInt`)→ `params`(`attempts 0`、不起子行程):`checkConfigOpt`(`''`、字串、一般物件、未給有效;不可讀者之訊息同修前 `config is not JSON-serializable: …`;可序列化與否仍由轉接器於序列化時判),遞補層 `SAFE_SPEC` opencode 加 `['config', 'config']`(發 `try` 之前判).事前盤點(任務書指定):README、測試與內建條目內 `config` 之既有用法——內建 `oc:`／`ocgo:` opencode 條目之 `config` 皆為物件字面量(`{ permission: { edit: 'deny', bash: 'ask' } }` 等),README 範例為物件(`configAgnes`)與 JSON 字串,測試有物件、JSON 字串、非 JSON 字串(`continueLoopOnDeny` 案)、`''`、不可序列化物件(`{ x: 10n }`)、已撤銷之 `Proxy`:合法形態皆不受影響(內建 35 條目逐條 `checkSafeOpts` 皆回空字串).

13. **四家 CLI 之 `extraArgs` 給了而非字串陣列即拒絕**(2026-12-24;原列於規則 11 盤點表之「維持 K3」,該判準只問是否改變計費):
    - **為何改列**:`extraArgs` 可載權限、工具範圍、設定檔、強度等旗標,屬影響安全之 opt.給了而無效時改前整組或該元素被略過,呼叫端所要之限制旗標悄悄不見;單一字串則被當成一個參數.
    - **判定**(`readArgsOpt`,`src/readSafeOpt.mjs`):未給(`undefined`、`null`)為無;全部元素皆為原始字串之陣列有效(空陣列、空字串元素合法),各元素含空字串一律原樣依序轉傳(`getCliArgs` 保留陣列內之空字串:旗標之值可為空字串,略過會使後一個旗標被當成值);非陣列、含任一非字串元素(含 `undefined`、`null`、巢狀陣列)、不可讀、逾 10000 個者拒絕,**不略過該元素**(與 `readDirsOpt` 不同:少一個目錄只是少揭露,少一個旗標會改變權限).
    - **處置**:`params`、`attempts` 0、不起子行程;遞補層經 `SAFE_SPEC` 之 `args` 種類同源先判,不發 `try` 事件.訊息只含參數名、`typeof` 與不合規個數.
    - **站點全集**(`Grep "readArgsOpt\(" src`,排除定義):四家轉接器各 1、`checkSafeOpts` 2;`Grep "'extraArgs', 'args'" src/readSafeOpt.mjs` → 4 個 kind.
    - **claude 另判衝突旗標**:見 `rulebook_claudelock.md` R-CLAUDE-LOCK-1.
    - **對應測試**:`test/unit-extraArgsReject.test.mjs`(四家各三案與 `readArgsOpt` 之回傳形狀);`test/unit-billingOpts.test.mjs` 之 B8 移除 `extraArgs` 之保持斷言.
