# 累積經驗:2026-12-15～2026-12-17

本檔為 `experience.md` 之分冊(2026-12-30 起,只搬移),總說明與索引見該檔.內文之「本檔」「上節」「下表」等為拆分前之說法,所引之條號與節依索引找到所在之檔.

## 2026-12-15 da1221:隨 wsemi 1.9.115 收斂——失敗分類改依 `failReason`、opencode `doom_loop`、wsemi 函數改用、殘留站點固定詞彙、回饋檔整理(帳本 `rulebook_da1221.md`)

- **外部函式庫新增結構化失敗欄位後,改讀欄位前先列全部以錯誤文字分類之站點**(`git grep -nE "TIMEOUT|ENOENT|/timeout/i" -- src`),分「CLI 類結果」(改讀 `failReason`)與「api 類、合成結果」(無欄位,照舊依文字);以「錯誤文字恰含 `timeout`／`ENOENT` 而實際非該類」之案證明改後較準,並以既有 `errorType` 斷言原封不動證明對外值未變.
- **以 wsemi 函數替換自寫版前,先比兩者於空輸入與畸形輸入之差異**:`str2sha` 對空字串與孤立代理碼元(畸形 UTF-16)皆回 `''`,舊 `createHash` 則回雜湊或取代後之雜湊;故包一層 `shaTag`(先 `toWellFormed()`、要求非空),輸入可能為空者(`cliSpawnGate` 之 key)不換.純替換之證明:新增測試於改前鏡像為綠、改後為綠.
- **Windows 環境變數大小寫變體並存時,偵測值要與子行程實得值同源**:Node 傳給子行程者為字典序第一個(wsemi `getEnvValue` 同),不是物件插入序第一個;注入或刪除時須對全部變體,否則留下之變體仍被子行程讀到.以真子行程對照(`unit-envCaseVariants`);非 win32 之案 pending.
- **opencode `doom_loop`**:同一工具以相同輸入連續 3 次即詢問,非互動時自動拒絕並以離開碼 1 結束,stderr 簽章 `permission requested: doom_loop`,`continueLoopOnDeny` 管不到.其他類別於離開碼非 0 之簽章,無證據可分「被拒而結束」與「過程中一次被拒」,不擴大判 `denied`;遞補層對 `denied` 整組跳過、不冷卻,對此情形合宜.
- Node v24.22.1 實測:`new Headers(obj)` 會收不可列舉之自有鍵,`spawnSync` 之 `env` 不收;「只取可列舉自有鍵」之規則於 fetch 標頭站點之測試只能驗本函數之判定,不能以 `Headers` 當 oracle.
- **搬移或改標籤會破壞釘住它之測試**:回饋檔抽出舊列後 `unit-providersFreeStandingRule` F3 紅(釘住 `feedback.md` 之內容);README 19 個標題由「未發布(預計 N」改為版號後 `unit-providersMuseSubqFlintFree` 紅(釘住標題字面).二者皆於全套首跑才現形;動 `sgud/feedback`、README 標題前先 Grep 測試目錄(skill role-coder-for-validate Step 2 第 6 點).
- **迴圈內之提前 `return` 使其後之退路不可達**:`loggerMember` 沿原型鏈查成員,原寫 `if (p === Object.prototype) { return undefined }` 使「`Proxy` 記錄器退回 `log[n]`」永不執行,由 E8 之 Proxy 案走到退路才發現;止於 `Object.prototype` 之前之迴圈用 `break`,退路置於迴圈之後.
- **回饋檔整理之「處置列」有兩種**:對提案之結果列(已通報、已修、不採納、撤回),與同一請求隨本套件後續發布而改寫之更新列(「承上列」串成之同步請求鏈);技能以「有處置列」為抽出條件而未區分.本輪只抽含明確結果字樣者,鏈留主檔(提案列見回饋 2026-12-15);整理前先 Grep 測試是否釘住該檔內容.
- **機械變異(`mutcheck`)之用法**:①先以子集測試檔分批跑(每批 60～80 項,各 10～30 分),存活者再以 `--rerun <輸出夾> --ids … --test-files <擴大之檔>` 重跑——首批大半存活只因子集缺了釘住該行之測試檔(同批二十餘項於擴大後即殺);②`timeout-sync` 之逾時列以 `--bail --test-timeout` 重跑常轉為被殺(第一個紅案即停,不等懸置之案);③同批之 `--ids` 以各批自己之 `result.json` 編號,不同批之 `M036` 為不同變異;④跑期間不得改 `src/` 與所選測試檔,補案寫在期間一律不動所選檔之他檔,或等該批結束再改.
- **「等價」不可只憑「結果相同」**:把交給 `execCli` 之 `maxRetries` 由 `0` 改 `-1`(無效值,視同未給)結果逐位相同,但 `debug: true` 時 `execCli` 會多印一則「無效值」警告——可觀察,不等價;`retryDelayMs` 於接縫路徑之顯式傳遞亦同(經 `snapChain` 展平後 `base` 已含該值,只有「無效值＋debug」才現形).`execCli` 之此類警告同一參數每個行程只一次,測試須每情境一個子行程(`test/tools/probeRetryDelayWarnForTest.mjs`);子行程以 `process.execPath` 跑固定腳本,不連網.

## 2026-12-16 da1221b:外審後修正(最後防線固定詞彙、走訪上限、單一描述子、不 reject、文件逐字對照)

- **改「回顯固定詞彙」時,最後防線(catch-all)要另列一遍**:逐站改 getter／`toJSON` 之 `catch` 後,`return fail('other', errMsg(err))`、`cliSpawnGate` 之 fail-open `error` 仍回原文,因被當成「內部錯誤」而非呼叫端例外;實際上呼叫端之查詢結果物件 getter、注入之 `now`／`sleep`／`state.mutex` 都走得到.盤點:`git grep -nE "errMsg\(|get\(err, 'message'" -- src` 逐處判可否由呼叫端觸發.
- **沿原型鏈走訪呼叫端物件之迴圈一律設上限**:`Proxy` 之 `getPrototypeOf` 可回循環或每次回新物件,迴圈永不結束且**同步**——mocha 之 `this.timeout` 攔不住,行程只會掛著.紅燈要用子行程＋`spawnSync` 之 `timeout`(看 `signal=SIGTERM`)才看得到(`test/tools/probeSnapChainForTest.mjs`).
- **同一值之判定與取值只做一次存取**:`propertyIsEnumerable` 再 `v[k]` 走兩個陷阱,結果可不一致;取描述子一次即可(wsemi `getOptReader` 同).
- **文件載明不 reject 之函數,`String(x)` 與樣板字串套在 `JSON.parse` 之值上會拋**:JSON 可造出自有 `toString: 1`、`valueOf: 1` 之物件(`String` 即 `TypeError`);型別守衛或整體 `try` 二擇一.同類掃描用假 `fetch` 回敵意 JSON 打一遍,比讀碼快(本輪揭出 `dispatchApiOpenaiResponses` 一處,未改).
- **README 引用之固定訊息要逐字對照常數**:`is a directory` 與 `path is a directory` 差一字,兩輪撰寫皆未發現;寫文件時從程式常數複製.
- **事故:對「依名稱起外部 CLI」之函數跑機械變異,啟動了真的 `agy`**(本輪明令不得呼叫外部 CLI).變異把傳給內部函數之 `opt` 換成 `undefined` → 退回預設執行檔 `agy` → 真 CLI 完成認證並送出額度查詢(非模型呼叫).`netGuard` 只管本行程、管不到子行程;`unit-getQuotaAntigravity` 各案自帶假 `exe`,平時不會走到預設值,故無人察覺沒有守門.**缺的步驟是我自己的**:技能 `role-coder-for-test` §5.2 早已寫明「修前版與變異退回預設執行檔,真的起外部呼叫」,我跑變異前未讀該參考檔、未查測試檔有無守門.**規則**:跑變異或修前版之前,凡被測物含預設執行檔(`claude`／`codex`／`opencode`／`agy`)或預設端點者,測試檔須自帶守門(PATH 移除真 CLI 並斷言解析不到、`fetch` 替身);逾時之變異先查它實際起了什麼.

## 2026-12-16 da1221c:續作(CLI 守門、變異收尾、回應值限型別)

- **守門要用對照實驗證明,且假 CLI 只寫記號**:移除守門時假 `agy` 被起用 19 次、掛上守門 0 次,原碼 11 passing.沙箱內子行程之 `PATH` 只含假 CLI、node 與系統資料夾,移除守門也碰不到真 CLI.
- **批次插入程式碼到多個測試檔,不可用「最後一個 `import` 行」定位**:假 CLI 之樣板字串內含 `import` 行,插入點會落在字串裡而語法檢查照過.只認檔頭之連續匯入區,插入後逐檔核對「除插入行外無任何差異」.
- **`quiet-run --timeout` 之單位是秒**:傳毫秒等於沒有時限.外層工具中止 mutcheck 後,`src` 可能停在變異狀態——先 `mutcheck --restore <輸出夾>` 並讀該行確認,再放鎖.
- **mutcheck 回報 `lingered` 先找測試夾具**:`fakeServerForApiTest` 之 `slow` 模型以 10 秒計時器回應而 `close()` 不清它,串行執行時行程晚退出約 10 秒(`--parallel` 下無影響;非產品計時器).
- **盤點結果要落成測試,不留在暫存腳本**:守門之站點清單改由 `test/unit-cliGuard.test.mjs` 每次掃描.

## 2026-12-17 da1295:官方 Go 型錄下架 `ocgo:opencode-go/muse-ember-1.1-free`(第 1295 項;帳本 `rulebook_opencodego.md` R-OCGO-1⑩)

- **起因與判準**:線上守門 `api-providersOpencodeGo` 紅(缺 id);匿名 GET 官方 Go 型錄 37 個,無 `muse-ember-1.1-free`、只有付費款 `muse-ember-1.1`.R-OCGO-1⑩ 之三項(公開型錄不列、CLI 型錄不列、呼叫回 `ProviderModelNotFoundError`)本輪只驗得第一項——後兩項須金鑰或模型呼叫,任務書禁用——故移除時記為「另兩項未驗」,不省略、不寫成已驗.同名 `oc:`(Console 免費池)另以 `filterOpencodeFree(…, { refresh: true })` 與匿名 `/zen/v1/models` 兩路確認仍在,不動.
- **付費款不收**:使用者 2026-12-13 裁示不留未使用之付費 Go 條目,故只報告 `muse-ember-1.1` 存在,不補收.
- **一條目牽動 11 個既有測試檔**(首次估為 14,實改 11:`unit-providersFlintFreeRemoved`、`unit-providersCodexAgyNewEntries`、`unit-patchCatalogueConfig` 之條數由目錄與 README 推得〔`readmeTotals`／`countsOf`〕,未動而仍綠;列名前以 `git status` 核對,不憑掃描命中數):首次改 `src/` 後全套 73 紅.站點分四類——條目欄位表(`GO_IDS`／`VARIANTS`／`LOCAL`／`NEW_IDS`／`GO_ORDER`)、README 與檔頭之條數句(`以下N條為OpenCode Go`、`ocgo:共N條`、`②N條ocgo:`、`內建條目共N條〔含M條`、README `N 條 ocgo:` 與「其餘 N 個 Go 模型」)、鄰接斷言(前後條目)、sgud 所載案數(`unit-providersFreeStandingRule` 之 `caseCount` 由案內核對 sgud 文字,刪案後須同改 3 處文件).動工前先 Grep 這幾種字樣,一次改完再單跑受影響檔.
- **換行陷阱**:`src/*.mjs` 在此工作樹為 CRLF、README／sgud／test 為 LF(`git ls-files --eol` 可見);新測試對原始碼做含 `\n` 之 `includes()` 須先 `.replace(/\r\n/g, '\n')`,否則 16 案假紅;既有測試以未正規化之 `readSrc` 讀 `src/`,其內不要新增含 `\n` 之斷言.
- **現況句與歷史句分開**:只改「現況」句與共用描述(條數、順序、鄰接、月額表列),dated 漂移紀錄逐字保留並新增一則日期紀錄;共用句改寫成只述 `oc:` 版,避免保留一句既是現況又是歷史之敘述.
- **eslint 範圍**:全庫 54 個既有問題(12 個未動檔,如 `unit-goKeyOrder`、`toolg/gDistRollup.mjs`)不屬本輪,不順手改;本輪動過之檔須 0——順手修了動過檔內 3 處既有 `quotes`,並移除因刪條目而成孤兒之常數(`MUSE_GO`).
- **README 標題守門只在全套才現形**:行為變更各條之標題寫「未發布」者須帶「預計 1.0.N」(`unit-readmeVersions`,排程第 345 項);只跑 `unit-providers*` 子集看不到,首輪全套才紅(本輪標題曾寫「1.0.160 之後」).新增 README 行為變更條目後先單跑 `unit-readmeVersions`.另:文件所列「受影響之測試檔」以 `git status` 為準,不以掃描命中數代替(本輪曾誤記 14 個,實改 11 個).
- **重疊執行會製造無關失敗**:以 `TaskStop` 停掉背景之「連跑多輪」迴圈後隨即重跑,最終樹第 1 輪出現 2 個與本案無關之失敗(`unit-codexRefsClean` S1;`unit-createAiCaller` 之 `onUsage` 對 `createUsageCounter` 計數 6 對 3,恰為兩倍).二者都用固定之 `test/_tmp/<名>/`(計數器又用固定日期);同檔兩行程並行實測 6 回合有 5 回合重現失敗,單獨連跑 20 次與其後連續 3 輪皆綠.**推定**成因為前一輪被停掉之 mocha 工作者仍在跑(只看到日誌停止成長,但日誌由外層寫、看不到子行程,事後無法直接證明).重跑前須以行程命令列(非日誌)確認本套件已無存活之 mocha／worker;失敗輪不計入「連續全綠」,整輪重算.
- **update-pks 之對應**:`w-package-tools` 1.1.40 → 1.1.41(devDependency,只被 `toolg/` 建置腳本用;新增 vue／node polyfill 包裝與跨磁碟機之 sourcemap 路徑處理,本套件之 `gDistRollup.mjs` 皆未用到),`compare-closure`／`check-imports` 無使用端引用落空(60 個 specifier 全數可匯入);被擋之安裝腳本 `@parcel/watcher` 本次未重裝、載入正常.
