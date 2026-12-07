# 規則帳本:OpenCode Go 多把金鑰依月額度重置時刻排序(R-GOKEYORDER-1)

本檔自 2026-12-07(排程第 977 項)起單列(全域 §14:依類型分檔);索引見 `sgud/rule/rulebook.md`.

來源:使用端需求(排程第 977 項,使用者裁示「長期修法 甲」)——有多把 Go 金鑰時,月額度重置較近者優先使用(將重置之額度先用完).選項名 `goKeyOrder`、值 `'monthlyReset'`／`'given'`、預設 `'monthlyReset'` 為使用者所定,不得更動.

## R-GOKEYORDER-1 多把 Go 金鑰之嘗試順序:預設依月視窗重置時刻由早到晚,排序結果即嘗試順序,不套游標輪轉

1. **規則**(規格表逐列;「測試」欄為 `test/unit-goKeyOrder.test.mjs` 之案,規格代號 r1～r5 標於案名):

| 列 | 情形 | `'monthlyReset'`(預設) | `'given'` | 實作站點 |
|---|---|---|---|---|
| r1 | 有效之 Go 條目、2 把以上金鑰、`quotaGate` 未關 | 嘗試前對每把金鑰並行查 `opencodeGoUsage`(與 `quotaGate` 共用快取,每把 `cacheMs` 內不重查),依 `usage.monthly.resetsAt` 由早到晚排序,排序結果即嘗試順序(不套游標輪轉),發一筆 `key-order` | 給定順序＋游標輪轉(修前行為,逐位相同),只查實際輪到之金鑰,不發 `key-order` | `dispatchAiFallback.mjs` 排序區塊(`goKeyOrder 'monthlyReset'`);`goQuotaGate.mjs` `orderGoKeys`、`monthlyResetMsOf`、`judgeGoUsage` 之 `monthlyResetsAt` |
| r2 | 某把查不到重置時刻(查詢失敗、月視窗或 `resetsAt` 缺漏、非字串、無法解析) | 排在有值者之後;並列(含同一時刻之不同字串寫法)與全缺者維持給定順序(穩定排序) | 不適用 | `orderGoKeys`(comparator 並列回 0) |
| r3 | 某把達門檻或被限 | 照舊由 `quotaGate` 略過、換排序中之下一把;`quota-skip` 之 `cached` 仍標「本次親自查詢」之 `false` | 不變 | 迴圈內 Go 判定處之 `freshIdx` |
| r4 | 單把金鑰、非 Go 條目、`quotaGate: false`(呼叫層或條目層) | 不查、不排(`quotaGate: false` 不增加任何用量查詢);條目已判 `params` 失敗者(`entryErr`)亦不為排序多查 | 同 | 排序區塊之條件 `qg !== null && nk >= 2 && entryErr === '' && orderRemain >= minAttemptMs && … && !stopRequested()` |
| r5 | `goKeyOrder` 無效值 | 視為該層未給:條目層無效落到呼叫層,皆無效用預設 `'monthlyReset'`;條目層有效者優先於呼叫層 | 同 | `goQuotaGate.mjs` `resolveGoKeyOrder`;`FALLBACK_KEYS`、`ENTRY_KEYS`(自用鍵,不轉傳轉接器) |

   ②金鑰不得出現於事件、日誌或檔案:`key-order` 只帶 `keyIndex` 與 ISO 重置時刻(或 `null`),排序時一律發一次(含順序未變、全部查不到重置時刻);③`createAiCaller` 原樣轉傳(轉傳鍵清單與 JSDoc);④排序受預算與中止約束(2026-12-07 外審 da977#1、#2 後):預算檢查先於額度閘(既有 DA-3 契約)——剩餘不足 `minAttemptMs` 或 `shouldStop` 已為 `true` 者不排序、不查用量(迴圈首把回 `budget-out`／`aborted`,不發 `key-order`);有期限時排序查詢之等候上限為「剩餘扣 `minAttemptMs` 之盈餘」之半(至少 1 毫秒),另一半與 `minAttemptMs` 留給首次嘗試,逾時者視同查不到重置時刻,故一把懸置之用量查詢不致使其餘金鑰零嘗試即 `budget`;注入之 `now` 拋錯時視同該把查不到(無 `errorType`,不發 `quota-gate-error`,同修前);⑤`quota-gate-error` 於排序階段對**用量端點失敗**之那把發出,同一把金鑰快取期間內只發一次;⑥同一金鑰字串重複給兩次時,`quota-skip.cached` 之語意同修前(首把親自查詢為 `false`、次把共用查詢為 `true`).
2. **盤點指令**:`git grep -n "goKeyOrder" -- src README.md test sgud`;Go 條目之金鑰輪替入口:`git grep -n "state.cursors\[" -- src/dispatchAiFallback.mjs`(游標只在成交時前進,不隨排序改變).
3. **站點全集**(2026-12-07):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/goQuotaGate.mjs` `resolveGoKeyOrder`、`monthlyResetMsOf`、`orderGoKeys`、`orderWaitMsOf`、`judgeGoUsage.monthlyResetsAt` | 值域判定、重置時刻取值、排序純函數(比較器只比重置時刻,並列依 `Array.prototype.sort` 之穩定性〔ES2019 起語言規格保證〕維持給定順序)、排序階段等候上限純函數、判定結果帶重置時刻 | 已套 |
| `src/dispatchAiFallback.mjs` `FALLBACK_KEYS`、`ENTRY_KEYS` | `goKeyOrder` 為自用鍵,不轉傳 | 已套 |
| `src/dispatchAiFallback.mjs` 排序區塊與 `freshIdx` | 嘗試前查各把、排序、`key-order` 事件、`quota-gate-error` 時點、`cached` 語意 | 已套 |
| `src/createAiCaller.mjs` 轉傳鍵清單與 JSDoc | 原樣轉傳 | 已套 |
| `src/dispatchAiFallback.mjs` 檔頭與 JSDoc(`opt.goKeyOrder`、`opt.providers[].goKeyOrder`、`key-order` 事件) | 文件 | 已套;`docs/` 為產生物(`toolg/genDocsDist.mjs`),隨發布流程重產 |
| README(〈行為變更紀錄〉第 121 條含 Breaking changes、選項表 `goKeyOrder` 列、`onEvent` 事件清單、〈OpenCode Go 用量冷卻〉段) | 文件 | 已套 |
| 非 Go 條目(`claude`、`codex`、`antigravity`、REST) | 無多把金鑰重置排序之語意 | 刻意不套 |
| `subQuotaGate.mjs` 訂閱類 | 同上 | 刻意不套 |
| `opencodeGoUsage.mjs` | 只回三視窗原值,不改 | 刻意不改 |

4. **語意核對**:①與使用端既有取法(月額度重置較近者優先、並列或缺漏者先出現者留用)對拍,以其原始碼文字截出之選用迴圈與本實作比對:純函數 20,000 組(2～4 把、含達門檻、被限、失敗、缺漏、無法解析之重置字串)所選金鑰 0 不一致,整合(`dispatchAiFallback`＋假 CLI)60 組 0 不一致;規格外之探測有兩處已知差異,見第 6 點;②`'given'` 與修前:`unit-goQuotaGate`(另 5 案)、`unit-dispatchAiFallback` 等既有案於 `goKeyOrder: 'given'` 之行為不變(唯一須改者見第 5 點).
5. **對應測試與指令**:`test/unit-goKeyOrder.test.mjs`(43 案:`resolveGoKeyOrder` 2、判定帶重置時刻 4、排序純函數 7、`orderWaitMsOf` 3、整合 26、`createAiCaller` 1;外審與變異驗證後共新增 11 案:整合 6〔DA-3 預算不足、已中止、全缺漏仍發 `key-order`、重複金鑰 `cached`、成交後游標、有耗時之查詢仍參與排序〕、`orderWaitMsOf` 3、判定錯誤分支全欄位 1、排序大陣列 1);既有測試之調整(預設行為改變之合理後果,非回歸):`test/unit-goQuotaGate.test.mjs`「用量查詢失敗不擋…」案(其主題為游標輪轉與逐把查詢)條目改給 `goKeyOrder: 'given'`;`test/unit-providersOpencodeGoNewFree.test.mjs` 換把案之事件序列預期多一筆 `key-order`(第 1 把重置較早,順序同給定,用量查詢仍各 1 次).指令:`npx mocha --no-parallel test/unit-goKeyOrder.test.mjs test/unit-goQuotaGate.test.mjs test/unit-providersOpencodeGoNewFree.test.mjs --timeout 180000`;全套 `npm test`.
6. **已知限制**:①只讀 `usage.monthly.resetsAt`(`opencodeGoUsage` 唯一產出之欄名);使用端既有取法另收舊欄名 `resetAt`,本實作不收(該端點不產出舊名;規格外之探測 2,000 組有 159 組選用結果不同,皆為僅帶舊名者);②用量之 `percent` 為數字字串者:本套件既有之 `quotaJudge`(本次未改)以有效數字(含數字字串)判門檻而擋,使用端既有取法只認 `typeof` 為 `number`、不擋,規格外之探測 2,000 組有 844 組選用結果不同——屬既有門檻判定之差異而非排序之差異,`opencodeGoUsage` 之 `percent` 恆為數字;③`'monthlyReset'` 下每次呼叫於排序前多一次 `stopRequested()`(`shouldStop` 之呼叫次數比 `'given'` 多 1;已要求中止者不排序),排序階段進行中之中止要到排序完成後之嘗試邊界才生效(至多多等已並行發出之 N 把查詢,受 `cacheMs`、預算上限與查詢逾時約束);④`'monthlyReset'` 下游標不影響順序:多個呼叫端併發時皆先試重置最近之那把,直到它被 `quotaGate` 略過(此即需求本意);⑤每次呼叫排序一次,60 秒快取內不重查,兩次呼叫間重置時刻變動則順序隨之變動.
7. **變異驗證**(2026-12-07,主控之 `mutcheck.mjs`;測試檔 `unit-goKeyOrder`、`unit-goQuotaGate`、`unit-providersOpencodeGoNewFree`、`unit-createAiCaller`、`unit-dispatchAiFallback`;`--bail --test-timeout 20000`;src 每改動即全範圍重跑):
   - 首輪(外審修正前):`killed 167/183 survived 16`——存活者為排序等候算式 8(`Math.floor((剩餘 − minAttemptMs) / 2)`、`>=` 邊界與 `awaitUserFn` 之等候引數;原內聯於 `dispatchAiFallback.mjs`)、判定錯誤分支欄位 2(`until`、`code` 之預設值)、`get` 預設值 3、排序比較器常數 3.處置:等候算式抽為純函數 `orderWaitMsOf` 並補純函數案(3 案)與「有耗時之查詢仍參與排序」整合案;判定錯誤分支補全欄位斷言案;比較器改為只比重置時刻(並列依穩定排序),新增大陣列(33～150 把)全序案;本次新增行之 `get` 預設值刪除.
   - 第二輪:`killed 176/180 survived 4`(存活者為比較器之冗餘索引次鍵 1、`get` 預設值 3)→ 刪除冗餘次鍵與本次新增行之預設值.
   - **最終輪(最終 src)**:`[mutcheck] killed 174/175 survived 1 timeout 0 invalid 0 base-reds 0 time 18m06s crash-only 0 lingered 5`.存活 1 項(M124,`goQuotaGate.mjs` 判定錯誤分支 `get(usage, 'errorType', null)` 之預設值 `null` → `undefined`)為**等價**:該預設值只被 `isestr` 消費,`isestr(null)` 與 `isestr(undefined)` 皆為 `false`,結果同為 `'other'`(既有行,非本次新增之邏輯).可重跑證據:①`node --input-type=module -e "import isestr from 'wsemi/src/isestr.mjs'; console.log(isestr(null), isestr(undefined))"` 印 `false false`;②`mutcheck.mjs <套件根> --custom <規格.json>`(規格:該處 `null` 換 `undefined`、`expect: survived`、測試 `unit-goKeyOrder` 與 `unit-goQuotaGate`)印 `C001 survived` 且無 `MISMATCH`.
