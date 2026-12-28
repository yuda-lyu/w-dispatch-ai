# 規則帳本:主入口匯出遞補層所用規則之純函數(R-EXPORT-1)

本檔自 2026-12-07(Gitea #320;緣起 #319)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

來源:使用端建議(Gitea #320;緣起 #319,主控裁定採「主入口匯出、使用端改用」)——使用端自行選 Go 金鑰、查訂閱類用量、拆金鑰清單時,各自寫了與本套件遞補層相同之規則;同一規則手寫兩處,日後單邊修改即分岐.純函數且與使用端既有寫法等價者自主入口匯出,使用端改用.

## R-EXPORT-1 主入口匯出之純函數與其輸入之處置

1. **規則**:

| 函數 | 來源模組 | 與遞補層之關係 | 輸入之處置(對外入口;dspec〈輸入參數之檢測機制〉) |
|---|---|---|---|
| `orderGoKeys(decisions)` | `src/goQuotaGate.mjs` | 即 `goKeyOrder: 'monthlyReset'` 之排序(R-GOKEYORDER-1 r1、r2) | `decisions` 為必須參數:非陣列(含類陣列物件、包裝物件)同步拋 `invalid decisions: must be an array`;不可讀(已撤銷之 Proxy、`length` 讀取拋錯、`length` 非 0～2^32-1 之整數)拋 `invalid decisions: must be a readable array`(V11、V19、V20:不帶輸入值);元素以索引逐一讀一次,空位、非物件、讀取拋錯之元素視同查不到重置時刻;只讀元素之 `monthlyResetsAt`;輸出恆為 0 至 n-1 之完整排列,不改輸入 |
| `agyGroupsOf(model)` | `src/subQuotaGate.mjs` | 即 `quotaGate` 對 agy 條目之群組候選(R-QUOTA、R-SPAWNGATE 之視窗判定) | 查表函數,不拋錯;`model` 非字串(含包裝物件)、空字串或對不到者回 `null`;每次回新陣列 |
| `splitKeys(value, opt)` | `src/splitKeys.mjs` | 即 `resolveProviders`、`probeAnthropicKeys` 之 `*_KEYS` 拆法 | 不拋錯;`value` 非字串回空陣列;`opt` 經 `readOwnOpt`(R-OWNOPT-1)只讀一般物件之自有屬性、每鍵一次,`splitSemicolon` 為一般鍵:只有 `false` 保留分號,非一般物件、讀取拋錯、非布林值皆視為未給(預設 `true`)(K3、V4) |

   ②遞補層與 `resolveProviders` 之呼叫(皆傳真陣列、一般物件)行為不變;③不匯出之同類件(判斷用之 `judgeGoUsage`、`judgeWindowItems`,訂閱類之 `itemsOf`、`toSnapshot`,快取 `cachedQuery`,`parseCodexEvents`)維持內部模組——使用端之對應寫法與之不等價(數字字串之百分比、舊欄名、視窗之 `key` 退路等),是否收斂由主控另案裁定(Gitea #320 之盤點表);④`splitSemicolon` 於 `splitKeys` 為一般鍵、於 `resolveProviders` 為嚴格鍵(R-OWNOPT-1 之註記);⑤`orderGoKeys` 之 `length` 只驗為合法陣列長度(0～2^32-1):陣列 Proxy 少報 `length` 者只排前 n 把;回報合法而極大之值者照該筆數走訪(與同長度之稀疏真陣列相同,耗時與記憶體隨之)(本函數無副作用,輸入由呼叫端自建;wsemi 內部之同類檢查未公開,不自寫).
2. **盤點指令**:`git grep -n "orderGoKeys\|agyGroupsOf\|splitKeys" -- src/WDispatchAi.mjs README.md test/unit-exportHelpers.test.mjs test/unit-WDispatchAi.test.mjs`.
3. **站點全集**(2026-12-07):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/WDispatchAi.mjs` 匯入、物件成員、JSDoc | 三函數自主入口匯出 | 已套 |
| `src/goQuotaGate.mjs` `orderGoKeys` | 陣列判定、長度只讀一次、逐索引讀、元素讀取拋錯視同查不到、JSDoc 之 `@throws` 與供 API 表之首行 | 已套 |
| `src/subQuotaGate.mjs` `agyGroupsOf` | JSDoc 載明對外契約與供 API 表之首行(實作未改) | 已套 |
| `src/splitKeys.mjs` | opt 改經 `readOwnOpt`、JSDoc | 已套 |
| `sgud/rule/rulebook_wsemiswap.md` R-OWNOPT-1 站點全集 | `splitKeys` 自「刻意未套」移入「已套」 | 已套 |
| README〈API 一覽〉三列、〈行為變更紀錄〉第 122 條、〈用法〉之範例 | 文件(API 表由 `toolg/modifyReadme.mjs` 依 JSDoc 重產,改 JSDoc 首行時同步) | 已套;`docs/`、`dist/` 為產生物,隨發布流程重產 |

4. **對應測試與指令**:`test/unit-exportHelpers.test.mjs`(13 案:主入口即同一函數 1、`orderGoKeys` 5〔非陣列、不可讀〔含上限 2^32-1 本身不拒絕,以 `vm` 限時中斷走訪〕、稀疏、元素讀取拋錯〔含索引本身〕、`length`／索引／元素只讀一次〕、`agyGroupsOf` 3、`splitKeys` 之 opt 4〔含污染 `Object.prototype` 時一般物件不受影響〕);`test/unit-WDispatchAi.test.mjs` 之鍵名清單與型別(各 +3).鑑別前提(2026-12-07):主入口與測試為新版、`goQuotaGate.mjs` 與 `splitKeys.mjs` 換回 1.0.144 時,`orderGoKeys` 之 5 案與 `splitKeys` 之 opt 2 案(非一般物件、讀取拋錯)失敗,其餘 6 案(行為未改者)通過.指令:`npx mocha --no-parallel test/unit-exportHelpers.test.mjs test/unit-WDispatchAi.test.mjs test/unit-goKeyOrder.test.mjs test/unit-resolveProvidersKeys.test.mjs test/unit-subQuotaGate.test.mjs --timeout 180000`;全套 `npm test`.
5. **與使用端既有寫法之對拍**(使用端提供,Gitea #320):`orderGoKeys` 排序後取第一把未達門檻者,與使用端之選法 20 萬組 0 處不同;`agyGroupsOf` 5 萬組(含非字串)0 處不同;`splitKeys(...).keys` 與使用端之拆法 5 萬組字串 0 處不同(值域為字串;使用端之金鑰檔讀者只產字串).

## R-DOCLIST-1 README 所列之清單與程式逐項相同(2026-12-29 da1829)

1. README 逐項列出程式之列舉值者,值與順序同程式;新增、移除列舉值時同步改文件.內建條目之筆數不寫進敘述句(型錄增減後無人回寫),改寫系列名或「內建 `ocgo:` 條目」;〈行為變更紀錄〉為當時之事實,不回寫.
2. **站點全集**:

| 站點 | 來源 | 守門 |
|---|---|---|
| 種類清單:README 之 `dispatchAi` 說明、`KINDS` 說明、範例輸出 3 處;`adapters.mjs`、`dispatchAi.mjs` 之 JSDoc 各 1 處 | 主入口之 `KINDS` | `unit-readmeLists` L1(凡一列內列出過半種類者皆比對) |
| `errorType` 表 | `src/getErrorType.mjs` 檔頭【errorType一覽】與分派層原始碼所給之值,三者互相比對 | `unit-readmeLists` L2 |
| `opencodeGoUsage` 端點出處之敘述:`src/WDispatchAi.mjs` JSDoc | README 與 `rulebook_opencodego.md` | `unit-readmeLists` L3 |
| 敘述句內之內建條目筆數:只許〈Timeout 總覽〉之量級說明 1 處(其值由 `test/tools/catalogScaleForTest.mjs` 核對) | README | `unit-readmeLists` L4 |
| 事件型別、`outcome`、`failureKind`、公開函數之選項鍵 | 各檔 | 無;2026-12-29 逐項比對無缺漏,新增時人工同步 |

3. 用量查詢、額度讀者、額度門檻、免費模型篩選各有自己之 `errorType` 詞彙,不屬此表(測試之 `NOT_DISPATCH` 列出,並斷言各檔仍存在).
4. **盤點指令**:`Grep "'api-openai-compat'" README.md`(列出種類之各處);筆數之樣式見測試之 `entryCountsOf`.
5. **測試**:`test/unit-readmeLists.test.mjs`(含比對工具對少、多、重複一項之自測).
