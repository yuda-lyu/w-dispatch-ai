# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.

> 2026-10-25 整理(檔過長,約 37KB):2026-10-14～16 之舊經驗(Windows 執行檔錯誤碼、依賴新舊版比對、審計／實作流程、agy、wsemi 1.9.17)已抽出至 `experience_20261025.md`(逐字搬移,節號與標題不變);需要久遠經驗時再調閱.

> 2026-11-03 再整理(檔約 45KB,超過約 30KB 門檻):2026-10-24～28 之 Anthropic API 金鑰計費、failureKind、codex 型號條目,與 2026-11-01～02 之自專案端移入 AI 件(da40／da42)、`createAiCaller` 逐次預算(da52)、`oneline` 與 `strTruncate` 站點(r3da)之經驗,已抽出至 `experience_20261103.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-11-07 再整理(檔約 34KB,超過約 30KB 門檻;第 325 項):2026-10-23～11-03 之 opencode 免費模型脈絡長度、免費條目漂移與 `filterOpencodeFree`(R-OCFREE-1～2)、OpenCode Zen 改名 Console 與額度用盡下的收錄判斷(R-CONSOLE-1)、OpenCode Go 月費訂閱之 provider 分流／金鑰／用量端點／實測法(R-OCGO-1～3)等四節,已抽出至 `experience_20261107.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-11-08 再整理(檔約 34KB,超過約 30KB 門檻):2026-10-23～11-05 之遞補與錯誤型別、CLI spawn 守門與 Go 用量冷卻(da67)、opencode 單次輸出上限與截斷偵測(da78)、放行最小間隔與暫時性重試(da320)等四節,已抽出至 `experience_20261108.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-11-19 再整理(檔約 51KB,超過約 30KB 門檻):2026-11-07～11-11 之免費期 Go 條目下架連網守門紅燈(da405)、OpenCode Go 型錄漂移對齊與 crouton-alpha-free(ke339)、訂閱類條目用量門檻與額度帳(ke340)、agy 提示詞走 stdin(ke342)、CLI 失敗帶回原因(da110)、額度帳帳號識別與重探(da116)、冷卻／健康／預算語意邊界(di402)、呼叫端期限與遞補層期限取早(d417)共八節,已抽出至 `experience_20261119.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-11-24 再整理(檔約 54KB,超過約 30KB 門檻;tdai4b):2026-11-13～11-21 之 Poolside 下架(dl583)、可讀性探針與金鑰型 opt 收嚴(dai492i2)、訂閱 `opencode-go` 到頂(wda158)、免費池用盡／免費層 429(wda156)、`timeoutMs` 判定單一來源與 Hydrogen 條目(da-hy)、連網守門紅燈(wda530)共六節,已逐字抽出至 `experience_20261124.md`;2026-11-19～11-23 之 tdai1、tdai1b、wsemi 1.9.69(dai492i)、tdai2、tdai2b 共五節,已逐字抽出至 `experience_20261124b.md`(節號與標題不變,只搬移,不刪內容).主檔留 tdai3 以後各節;需要久遠經驗時再調閱.

> 2026-12-02 再整理(檔約 32KB,超過約 30KB 門檻;dai807):2026-11-24 tdai3(免費池重新盤點與 agy 真防寫)一節已抽出至 `experience_20261202.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-12-04 再整理(檔約 31KB,超過約 30KB 門檻):2026-11-24 tdai4、tdai4b(全庫遮罩改用 wsemi 共用遮罩)兩節已抽出至 `experience_20261204.md`(逐字搬移,節號與標題不變);需要時再調閱.

> 2026-12-09 再整理(檔約 34KB,超過約 30KB 門檻;da1209b):2026-11-25 t628、2026-11-27 dai650、2026-11-30 da762／da762b／da762c、2026-12-01 dai799、2026-12-02 dai807 共 7 節已抽出至 `experience_20261209.md`(逐字搬移,節號與標題不變);需要時再調閱.

## 2026-12-03 da837:CLI 重試改用 wsemi `execCli` 之重試接縫、樹殺改用 `execProcessKillPid`(帳本 `rulebook_retryseam.md` R-RETRYSEAM-1～2)

- **以上游接縫取代自寫之接管前,先寫「逐位元釘住」之測試並於改前之 src 跑綠**:接管碼之每個行為(判停條件與順序、間隔、事件序列與 `done.reason`、`attempts`、封頂標記、守門次數、`reshapeResult` 次數)各一案,以 HEAD 之 src 鏡像(`git archive HEAD src test` 解到 `./tmp`)跑;鏡像內無 `node_modules` 時裸名匯入向上解析到本庫之 `node_modules`(即升版後之依賴),要對照舊版依賴者在鏡像根另放 `node_modules/<套件>`(`npm pack <套件>@<舊版>` 解開)即優先取用.
- **升級依賴本身就可能改變行為,與本輪改碼無關**:本套件之 CLI 轉接器把「其餘設定原樣轉傳 `execCli`」,wsemi 新增 `beforeRetry` 鍵後,呼叫端給的同名鍵在非接縫路徑直接生效.以「HEAD 之 src＋新版依賴」紅、「HEAD 之 src＋舊版依賴」綠之兩組對照證明是升版所致;上游之〈對下游之影響〉盤點只看下游有無「傳新鍵」,沒看「原樣轉傳呼叫端之鍵」者.
- **上游接縫之中止原因與自寫接管之原因字樣不同時,在本層之觀察回調包裝內對應回原值**(`'stopped'` → `'exhausted'`),並先確認該值只可能來自本層(呼叫端之同名鍵已自轉傳刪除),才不會改到他處來源之事件.
- **上游接縫無法縮短其等待、無法改寫其事件序列**:「退避以跨輪次之累計次數計」「每次重試為獨立呼叫之事件序列」之路徑,改用接縫須在回調包裝內刪改事件、補等待,等於重建被刪之機制——保留原接管,於檔頭與帳本寫明逐項理由.
- **變異之單案耗時看「被擋住之等待」**:拿掉期限判停(`retryFits`)或逾時封頂(`beforeRetry`)之變異,會讓測試真的等到退避上限(15 秒)或條目逾時(20 秒),單項 50 秒上下;夾具之退避與逾時取「足以分辨、又不使變異跑太久」之值.

## 2026-12-04 日期處理改用 wsemi(帳本 `rulebook_date.md` R-DATE-1)

- **包在 `try/catch` 回 `null` 之函式改依賴第三方後,打包版要實走那條路徑**:`claudeLimitUntil` 改用 `isday`(內部需 `dayjs`),打包若壞掉只會靜默不入帳;以安裝 `npm pack` 之包、假 CLI 回額度字樣、檢查 `store.quota` 驗之.
- **既有測試有幾處真的對外送請求**:全套以預載模組擋非迴環 `fetch` 即可看出(`api.anthropic.com`、Go 用量端點),見 `feedback.md`.
- **驗發布包之乾淨目錄不要用 `npm --prefix <dir> init -y`**:`init` 不受 `--prefix`,改寫的是本庫之 `package.json`;乾淨目錄之 `package.json` 以寫檔建立,事後看 `git diff --stat`.

## 2026-12-04 補輪:測試衛生與夏令重疊(帳本 `rulebook_testhyg.md`、`rulebook_date.md` R-DATE-1 第 8 點)

- **由單一實例概括行為會寫錯**:上輪以 New_York 一例寫成「重疊一律取較早」,全時區掃描後實為依偏移正負而異(正偏移取較晚),裁示也沿用了錯的前提.寫行為敘述前先掃該軸全部成員.
- **批次在測試檔插入程式碼,不能以「最後一行 `import`」定位**:假 CLI 之原始碼字串樣板內也有行首 `import`,插進樣板後整批測試以「假 CLI 無輸出」失敗;只認檔首連續之匯入區(`test/tools/importHeaderForTest.mjs`).
- **守門只管本行程**:真實 CLI 子行程之外連要另以記錄用代理量(`opencode run` 預設向 `models.opencode.ai` 取型錄).
- **負載敏感以替身決定性重現**:預載模組改 `os.cpus`／慢 `tasklist`／假 CLI 延遲啟動,改前紅、改後綠,不對機器加壓.改前版若在守門中等待,行程要到等待上限(10 分鐘)才退出.

## 2026-12-04 範例與註解不含個人 email(帳本 `rulebook_privmail.md` R-PRIVMAIL-1)

- **本機實跑所得之帳號會被順手寫進 `@example` 與檔頭實測註解**,再由 `docs/` 與發布包帶出;只盤「@ 加郵件網域」抓不到單獨的帳號名,要另以改前版取出帳號名、對工作樹比對一次.
- **重產 `docs/` 只跑 `script.txt` 之清空、jsdoc、rollup、複製 dist 四步**(其後之列會 commit、push、deploy,不可整檔執行);只改註解時 `dist/` 逐位不變,`docs/` 除目標行外只有各頁之產製時間戳.
- **掃描夾具之 email 以字串相接組出**,否則測試檔自己被掃到.

## 2026-12-04 牆上時間換算改用 wsemi `time2msTZ`(帳本 `rulebook_date.md` R-DATE-1)

- **空窗偵測不必轉回字串比對**:`reject` 回 `null` 而 `compatible` 與 `later` 同值即空窗(重疊時兩者不同值),不受含秒偏移之字串捨入影響.初版用「`compatible` ≠ `earlier`」,外審指出它依賴牆上時間前後 1 日之偏移相異.
- **「行為差異只在某範圍」之敘述要以全範圍對拍定界,不以抽樣推廣**:初版只掃 2026 年以後與少數極端年份,寫成「只差西元 1～101 年」;外審掃歷史年份找到另兩類(正偏移撥慢為負之重疊、不足 1 分鐘之空窗),範圍實為 1～100 年.1850～1969 之轉換點對拍(步長 5 日)約 30 秒即可跑完,下次改時區換算時一併跑.
- **舊碼之偶然行為要先掃全軸再決定去留**:重疊之取法原是迭代起點之副作用;改寫時以「`later` 之偏移＝牆上時間當 UTC 減該時刻」明寫即逐組相同.對拍取全部 IANA 時區之轉換點(1250 處)比只取常見時區可靠,工具先以三種變異驗過.
- **回 `null` 之函式取代回 `NaN` 者,比較前一律判 `null`**:`null < 正數`、`null >= 負數` 皆真;只在「現在」為負(1970 年以前)時現形,需有該案.
- **自寫換算改共用函式時,年份超出可表示範圍之路徑要另想**:前一年(-1 年)組不出合法字串而被略過,會誤取次年——以「現在之年份 < 1 回 `null`」擋下.

## 2026-12-04 配額換算上界、自寫寫法改用 wsemi(排程第 896 項;wsemi 1.9.98 → 1.9.102)

- **共用函式庫升版要查「新增結果欄之欄名」是否與本套件自有欄位同名**:wsemi 1.9.99 之 `execCli` 超過 `maxBuffer` 時加 `truncated: true`,本套件之 `truncated` 是模型輸出截斷;不移除則成功結果被改判 `incomplete`.只比對函式簽章與 JSDoc 變更清單看不出來,要讀 diff.
- **改用 `round` 前先看輸入是否為運算結果**:`round(100 - 8.085, 2)` 得 91.91(浮點 91.91499999999999),`Math.round(x*100)/100` 得 91.92;半位值取法要以「算出來的值」對拍,不能只看 `1.005` 類字面.
- **互斥鎖改用 `pmKeyMutex` 時,臨界區後立即要做的收尾要放進 `fn` 內**:`run()` 的呼叫端續行排在下一位 `fn` 開始之後(下一位的放行間隔 `sleep` 會先推進假時鐘),事件時刻因此被後者推遲.
- **對外入口改「只讀自有屬性」不可把非一般物件當未給**:含 `env`、`homeDir`、`usageUrl`、`dir` 者靜默改用預設即換了帳號或端點;用 `rd.strict` 之判準回錯誤.陣列與原始值照舊視為 `{}`(既有規格案).
- **審查副本不複製 `.env`**:repo 根有 `.env` 時,唯讀審查者一樣讀得到.

## 2026-12-07 da977:`goKeyOrder`(OpenCode Go 多把金鑰依月額度重置時刻排序;排程第 977 項;帳本 `rulebook_gokeyorder.md` R-GOKEYORDER-1)

- **在嘗試迴圈之前新增「查詢點」會繞過同一函數既有之契約**:本函數之預算檢查先於額度閘(DA-3:剩餘不足 `minAttemptMs` 即不查)、中止檢查於每個嘗試邊界;排序用之用量查詢一開始排在兩者之前,自己之測試全綠,獨立外審才指出.新增等候點或查詢點前先 Grep 同函數之 `budget`、`deadline`、`stopRequested`、`capWait`,逐項寫「新點是否受其約束」.
- **扇出 N 把查詢再 `Promise.all` 等最慢者,一把懸置即餓死其他**:等候上限取「剩餘扣 `minAttemptMs` 之盈餘之半」(另一半與 `minAttemptMs` 留給首次嘗試),逾時者視同查不到而排後;算式抽為純函數 `orderWaitMsOf`(內聯時變異驗證存活 8 項,抽出後 3 案全殺).
- **排序比較器之並列與缺漏**:並列回 0、缺漏之鍵取 `Number.MAX_SAFE_INTEGER`,小陣列看不出寫錯,須 33～150 把之大陣列才現形(合併階段);並列依 ES2019 穩定排序,勿再加索引次鍵(冗餘次鍵產生等價變異).
- **`freshIdx` 保 `quota-skip.cached` 語意**:排序階段先查而填快取,迴圈內之判定取自快取會變 `cached: true`;以 Set 記「本次呼叫親自查詢」之索引,迴圈內刪除並標 `false`.重複金鑰字串(同指紋)之語意與修前相同,不因排序而變.
- **預設行為改變時之既有案**:新增事件(`key-order`)使逐位釘死事件序列之案(`unit-providersOpencodeGoNewFree` 換把案)多一筆;游標輪轉為主題之案(`unit-goQuotaGate`)條目改給 `goKeyOrder: 'given'` 保留其主題.動工前先 Grep `evs.map`、`'quota-skip#` 可一次列出.
- **含預算之真時間案餘裕取秒級**:`budgetMs` 400／`minAttemptMs` 100 之案單檔綠、全套平行負載下被判 `budget-cut`;改 6000／2000.`budgetMs` 恰等於 `minAttemptMs` 時首次必 `budget-out`(既有行為,待裁示,見 `sgud/feedback/feedback.md`).
- **修前鏡像要帶齊讀取之檔**:鏡像未含 `README.md` 時,讀 README 之文件案 ENOENT 假紅,不算鑑別證據;報告之紅綠計數須逐一分類.
- **外審**:`oc:opencode/deepseek-v4.1-flash-free`(`--variant high`、唯讀、只 Read／Grep／Glob)約 12 分鐘提 7 條,其中 2 條為自己漏掉之真缺陷、1 條誤報;派工之 `budgetMs` 須大於 `minAttemptMs`(加 120000).

## 2026-12-07 主入口匯出內部純函數(Gitea #320;帳本 `rulebook_export.md` R-EXPORT-1)

- **內部函數改為對外入口時,「長度」類檢查之變異會以逾時呈現而非被殺**:放行超大 `length` 即走訪數十億次.以 `vm.runInNewContext('f(v)', { f, v }, { timeout })` 圈住同步呼叫(try/catch 攔不住該中斷,行程照常),放行者判失敗、上限邊界(`2^32-1` 不拒絕)也可測.
- **全庫掃描型守門之略過清單要含全部測試暫存落點**:`test/tmp/`(假 CLI)漏列,平行全套偶發 `ENOENT scandir`(本輪 4 次中 1 次);已補並以 `unit-noPersonalEmail` E5 釘住.
- **匿名免費模型之額度可能已用盡**(數秒即回 `errorType: 'quota'`),外審派工腳本要能改走 Go 條目.

## 2026-12-09 負載下之計時型測試紅(排程第 1028 項;帳本 `rulebook_testhyg.md` R-TESTHYG-3)

- **有界負載重現不出時,以決定性注入重現**:4 份並行加 4 條短命子行程迴圈(CPU 90～99%)下子行程啟動最慢約 1 秒,原失敗(>1.5 秒)不出現;改為只注入該案所需之延遲(子行程啟動延後、第二次啟動延後、寫檔寫到一半被終止),修前紅、修後同一注入綠.
- **不要照上一條之負載量做**:8 核機之共通守則上限為壓力行程 6(邏輯核數減 2),「2～4 份」之外再加子行程迴圈即超限,且仍未重現.起負載批次前把「派工段」與「共通守則」兩處之上限都算進去;重現不出就直接改用注入,不加壓.
- **四案皆測試端**:時限同時當「受測物」與「防懸置」用;比兩次實跑之牆鐘差;子行程被終止時留下半寫之檔.
- **放寬時限最容易悄悄丟掉鑑別力**:自查通過後兩家外審仍指出多處「改壞了也照綠」.放寬一處即問「原本抓得到哪些改法」,以直接斷言補回(計時器之毫秒值可包 `globalThis.setTimeout`、依呼叫堆疊過濾來源;套用之逾時看錯誤字樣或事件欄位).
- **`fetch` 之禁用埠(1、9 等)立即失敗、不連線**,時限多短都不影響;真正「連線被拒」之未監聽埠在 Windows 約 2 秒才回,兩者不要混用(外審誤報 2 條出於此).
- **Windows 上 `fs.renameSync` 覆蓋既存檔可行**(Node 24 實測),不必先刪.

## 2026-12-09 da1209b:Go 官方月額表換新來源、共用額度更正、使用端實測標示(排程第 1044 項;帳本 `rulebook_ocgolimits.md` R-OCGO-6)

- **結論句要引原文,不能由表格形狀推論**:2026-11-07 見月額表每列各有金額,就寫成「官方月額逐模型獨立」;官方原文其實是「All Go models draw on the same limits」,各列金額是「只用該模型時」之上限.表有「每列一個數字」不等於「每列一個獨立額度」.寫「官方載…」之句時,先找到並逐字引原文,找不到就標推論.
- **更正一個前提後,依它推得之句要逐句複核,「同形」不等於「同類」**:本輪對 `quotaGate` 之三句歸因逐句問「前提現在還成立嗎」——①擋整把金鑰之行為不變且與共用相符;②無從歸因到模型仍屬實;③免費期模型被連坐略過不依賴該前提.外審仍抓到③內部矛盾(同句既稱「不計額度」又稱「是否計入共用額度未核實」):複核時不只問前提,還要讀改後整句有無自相矛盾.
- **被其他測試釘住之句要在動手前全 `test/` 找出**:③句被兩處斷言釘住(`unit-providersBeamFreeRemoved`、`unit-providersOpencodeGoDocs` 之 Unlimited 清單案),外審後改句才見紅.改任何既有句之前,先以句內關鍵片語 Grep 全 `test/`,一併改釘住處並說明.
- **表以腳本由快照產生,再以人工鍵入之獨立錨點交叉**:夾具與產出同源時兩者會同錯;另以三列人工鍵入之原文(月額最特殊者)釘住,外審 B／C 逐列比對 30／30 一致.
- **文字守門斷言之三種弱點(外審 B I1～I3,對應變異 M19～M21)**:子串比對放行「月額$300」(`$30` 為其前綴),金額類錨定須排除後接數字;清單類錨定只釘到前幾個成員,須含全部成員;只釘括號補述而不釘主句,主句被刪仍綠,須連主句一併釘.來源標示(「主控」「使用端實測、非本套件實測」)亦須獨立錨定,否則可被悄悄刪掉(M10 首輪存活).
- **`providers.mjs` 為 CRLF**:多行修改走腳本(每處驗恰好命中一次才寫入),單行 `Edit` 可行;測試內以 `split(/\r?\n/)` 取行.
- **外審派工之形狀**:提示詞列 A～I 逐項與「ROW n 一致」逐列輸出,可由輸出驗證覆蓋;外審 B(codex)約 3.7 分鐘 7 條(中 1、低 6)、外審 C(Console 免費池已用盡,改走 Go 金鑰第一把即成)約 4.7 分鐘 0 條,兩者互補(C 全「OK」卻漏了 B 之 D1),不以一家無異議當作已查完.
- **審查副本不含環境檔,且以真實金鑰全字串比對審查日誌**(0 洩漏;只印計數,不印內容);抽查外審之工具呼叫皆在副本內.

## 2026-12-09 da1209c:「從未實測」句改為載條件與範圍之實證句、三檔 sgud 過長整理(排程第 1044 項收尾;帳本 `rulebook_ocgolimits.md` R-OCGO-6〈da1209c 收尾〉)

- **把實證寫成註解時,條件與範圍與結果同等重要**:2026-11-30 之實證只有「第 1 把金鑰月視窗到頂、對當時之 `beam-free`、簡答 1 次逾時 60 秒、6.9 秒成功」,概括成「免費期模型於到頂金鑰上仍可用」就多說了視窗(5 小時、週)、模型(現存之 `iceman-contributor-free`)、次數(多次與長提示)與是否計入共用額度四項.寫法:先寫「只該次、該模型、該視窗」,再逐項列「仍未實證」,最後寫「行為不改」及其理由(繞過門檻在未實證之條件下可能把略過換成整個逾時).
- **同一證據之轉述會在全庫多處,同類掃描以證據之獨特片語為鑰**:被指出者只有 `goQuotaGate.mjs`,以「免費期模型於到頂金鑰上」「6.9」Grep 另得 `providers.mjs` 一行與 README 第 108 項⑧ 同缺限定語;測試以正則由三處各取秒數後斷言皆為 6.9,使日後改一處而漏另二處即紅.
- **「只改註解」之證明用 acorn 權杖序列,負對照必須以權杖偏移植入**:以文字正則植入之變異(改數字、改字串、改標點)落在註解而假陰性;改為取第 k 個權杖之起訖偏移後再改其內容,並含「多一權杖、少一權杖、改一權杖之值」三種,才證明工具偵得出執行碼變動.`src/` 三檔權杖(1178／793／1340)與 HEAD 全同.
- **整理 sgud 時之限制**:①回饋檔只能抽「已有處置列者」,本檔 93 列僅 5 列可抽,整理後仍約 60.5KB——判準無法達成時如實回報原因並列待裁示,不硬抽;②搬移 sgud 檔小節前先 Grep `test/`(含 `read('sgud/`)——`unit-providersOpencodeFreeEntries` 讀 `state.md` 之 da762b 小節,搬移後轉紅 1 案,改指新檔後綠;③以機械驗證「只搬移」時,驗證工具本身要有負對照(刪一行、改一字、改行尾、顛倒順序),首輪「改一字」之對照命中了新增之對照表表頭而未偵出,改為改動被抽出列之特定字樣後 4 項皆偵出.
- **索引與引用之連帶改**:搬移後須逐一 Grep 全 `sgud/` 與 `test/` 找「`state.md` 之 da762 小節」「R-OCGO-3 本文」之引用,本輪改了 `rulebook_agy.md`、`rulebook_opencodefree.md`、`state_dai807.md` 各一處、`rulebook_opencodego.md` 之一處,及測試一處;本文搬走之條,標題於原位保留並加指標句,使「某檔之某條」仍可查.
- **單行 `Edit` 於 CRLF 檔(`providers.mjs`)可行**:本輪只改一行註解;改完以 acorn 權杖比對與 `git diff --stat` 驗證行尾未被改成 LF(該檔僅 1 行有差異).

## 2026-12-10 dai1063:`oc:opencode/flint-40b-free` 因上游下架移除(第 1063 項;帳本 `rulebook_opencodefree.md` R-OCFREE-2)

- **下架判準①之「依條目呼叫約 2s 即回 UnknownError」之根因已由日誌證實**:CLI 本機目錄(`opencode models --refresh` 所得)無此 id 時,`opencode run -m opencode/<id>` 於 `SessionPrompt.getModel` 拋 `ProviderModelNotFoundError: Model not found …`,對外只呈現 `UnknownError`「Unexpected server error」——請求未送達模型、不耗額度.故驗 ① 之第二條件時,開 `--print-logs --log-level ERROR`(`stopOnLimit` 預設即開)並記 stderr 之 `level=ERROR` 列,即可把「約 2s 失敗」與網路或伺服器端之暫時錯誤分開.日誌之「Did you mean」為名稱近似建議,不作改名之證據.
- **附帶條數不再於各測試硬寫**:下架一條即有 7～9 個測試檔之「內建 N 條」「量級感受」字面要改(dai799、dai807、本輪皆然).本輪新增 `test/tools/catalogScaleForTest.mjs`(由目錄推得條數與 README 量級感受句、自 README 讀回所載條數),附帶斷言改經它推得;只有該輪之專屬守門測試保留「舊 → 新」字面.下次下架時,應改者為:專屬守門(新檔)、README(第 N 條、量級感受、Options 句等)、`resolveProviders` JSDoc 條數、條目註解之參照.
- **README〈行為變更紀錄〉新增條目之標題須寫「未發布（預計 1.0.N；…」**:`unit-readmeVersions` 以結構檢查擋「未發布」而無預計版號之標題;本輪首版標題漏寫,受影響子集未含此檔,至全套才紅 1 案.改 README 前先 Grep `test/` 內讀 README 並檢查結構之測試(`readmeVersionsForTest`、各文件守門),納入子集.
- **工作樹之行尾本就混雜**:`src/` 有 7 檔為 CRLF(含未碰之 `WDispatchAi.mjs` 等),其餘 LF;`core.autocrlf=true` 使 `git diff` 只見內容改動.判斷是否為本輪改動行尾時,以 `git ls-files --eol` 看全庫分布,不以單檔之現況推論.

## 2026-12-13 dai1136:`oc:opencode/seaglass-alpha-free` 因上游下架移除(第 1136 項;帳本 `rulebook_opencodefree.md` R-OCFREE-2)

- **任務書禁呼模型時,下架判準①只驗得第一條件**:`--refresh` 連查(含經 `filterOpencodeFree` 兩次)與 Console／Zen／Go 型錄、官方 Zen 文件頁(純文字化後 Grep 無 seaglass)皆可不呼叫模型取得;第二條件(依條目呼叫約 2s UnknownError)未驗時,檔頭、README、帳本、state 一律寫「未驗」(同 dai807),不寫成「兩條件成立」.新款之 Privacy 取自官方 Zen 文件頁之 Privacy 段(去 script／style／標籤後以「Privacy」定位),`opencode models opencode --verbose` 之輸出逐款為 JSON 可解析 release_date／limit／variants／modalities.
- **上一輪之專屬守門測試之條數字面於本輪必改**:dai1063 之 `unit-providersFlintFreeRemoved` 之 F3(硬寫 38／31)與 F5(量級感受 38／31、JSDoc 38)於本輪轉紅;本輪新守門與其一併改為由 `catalogScaleForTest` 推得、清單以「舊清單中仍在者之相對順序」比較,日後再下架不必改此兩檔之條數.只有 `unit-providersOpencodeFreeEntries` 之 `OC_ORDER` 與兩個 `*Removed` 檔之清單常數、`OpencodeGoEntries` 之「最後一條 `oc:opencode/*`」仍須逐輪改.
- **修前紅之鏡像根可置於套件自身之 `./tmp/<案名>/mirror/`,不必複製 `node_modules`**:只複製 `src`、`test`、`sgud`、`package.json`,README 與被改之 `src`／`sgud` 檔以改前副本覆蓋,另以套件之 mocha 在鏡像根為工作目錄執行;裸名匯入向上解析到套件自身之 `node_modules`(同一套件之內,無跨專案之疑慮).鏡像無 `g.mjs` 等根層檔時,讀它之測試案為鏡像成因之紅(本輪 1 案),報告須分列.
- **Git Bash 之 `grep -c $'\r$'` 不可靠**(對 LF 檔亦回全行數);判斷行尾以 `git ls-files --eol` 與改前副本之 `file` 輸出為準.本輪 `providers.mjs`、`resolveProviders.mjs` 為 CRLF,其餘改動檔為 LF,`Edit` 改前改後行尾不變.

## 2026-12-13 dai1139b:使用者常設規則(有免費模型即自動實測與收錄,隱私由使用端自行決定)下之補測、改序與文字改寫(帳本 `rulebook_opencodefree.md` R-OCFREE-2⑦⑧、`rulebook_opencodego.md` R-OCGO-1⑦)

- **「隱私字樣」不再是不測、不收、限提示詞、殿後之理由**:官方〈Privacy〉只逐字引於條目註解與 README 並註明「可送何種資料由使用端自行決定,本套件不代為取捨」;測試內容仍只用合成文字(外部呼叫界線,與隱私無關).改文字時先以 Grep 列 `src/`、README、`sgud/` 之取捨用語(敏感內容、殿後、只送無害短提示、不送大脈絡、勿走),**現行說明改、歷史紀錄不改**(檔頭各日期紀錄、README 舊行為變更條目、各日期之帳本記載);守門測試以「首條條目之 `id:` 行」切開檔頭(歷史,須仍含舊字樣)與條目區(現行,須不含取捨用語),並對偵測函式餵含舊字樣之字串自驗非恆回空.
- **同批新條目之排序依據寫成可執行之資料,不只敘述**:測試內嵌穩定性實測數據(簡答耗時、答錯次數),以「答錯次數少者先、簡答中位數小者先」算出之序須等於目錄序;並證數據對判準有鑑別力(只看中位數得 muse → flint → subq、只看答錯次數則 muse 與 subq 同列),註解與 README 之數字與內嵌數據逐項相符.排序依據之樣本小(各 5 次)、機器有他任務並行,flint 排在 subq 之後僅憑 1 次答錯,**報告與註解須標「現況而非長期排名」,日後重測可調整**.
- **重測用之提示詞原文與答案須存入證據檔**:dai1139 首輪之推理題題文未留存(答 23),dai1139b 之重測題(答 127)不同,兩者之耗時不可互比;日後重測時沿用證據檔內之題文.
- **伺服器以「輸入 token ＋ completion 上限」驗脈絡**:flint(型錄 262,144)輸入 260,461 加 completion 8,000＝268,461 即回 400 `ContextOverflowError`;條目明給 `outputTokenMax: 32000` 者可用輸入約為上限減 32,000(約 230,144,推論值).逼近型錄上限之脈絡測須本機覆寫 `limit{context, output}` 與 `outputTokenMax`(本輪 8000),並以 `--format json` 取伺服器回報之 token(不以字元數估);答對至 252,781 token(96.4%)後再向上限試一次得拒絕,即得實際上限.
- **opencode 之 `agent=title` 小請求可先撞 `FreeUsageLimitError` 而主請求仍成交**:判讀依主請求之結果與答案,不因錯誤日誌出現額度字樣即判失敗;計外部呼叫次數時仍以主請求計.
- **轉接器回報之 `durationMs` 不含 spawnGate 等候**(`gateWaitedMs` 另列):機器有他任務並行時牆鐘時間遠大於 `durationMs`,排序用 `durationMs` 並於註解註明含雜訊.
- **tidepool-alpha-free 之失敗形狀可與額度類區分**:CLI 型錄列而 Console 型錄不列;CLI 離開碼 1 約 72~80s(內部重試後放棄)、`errorType 'exec'`、「Upstream request failed: Model is unavailable.」;REST 約 0.3~0.5s 回 HTTP 400 `server_error`(同訊息),對照組 big-pickle 為 429——前者為上游不可用,後者為免費額度閘門.
- **`OPENCODE_KEYS` 在套件自身之 `./.env`,不在主控夾之 `.env`**:探測腳本須兩處合併讀取(本輪 `readEnvFile` 逐一合併),金鑰只讀入記憶體、輸出遮蔽、證據檔以記憶體內腳本掃描確認不含金鑰字樣.
- **「原 N 條零改動」以逐條 canonical JSON 雜湊表釘住**,不憑 `git diff` 人眼比:去掉新增條目後逐條 `sha256(JSON.stringify(排序鍵後之物件))` 取前 12 碼與改前樹逐項相同,工具另以改欄位值、增欄位、刪巢狀欄位、對調兩條四種變異自驗;日後合法修改這些條目(如依下架判準移除)時須依該次任務書更新雜湊表並寫明依據,不得為過測試而改表.
- **改序(非新增)之字面釘子**:新增款時之清單見上節(dai1139);改序另須改之處為順序陣列(`OC_ORDER`／`GO_ORDER`／`OC_IDS`／`GO_IDS`)、相鄰條目之斷言(某條「其後為 ocgo:」「其前為 iceman」)、依序排列之檔位陣列(`rr`)、`go.slice(-2)` 一類取尾端之斷言與各標題字樣;先以 Grep 列出再改(本輪 9 個檔共 26 處釘子是改完 `src` 後跑該 9 檔才一次列出,應於動手前即以 Grep 列全).
- **逐條註解之斷言須比對「條目自身之註解」,不得由區塊內之共用註解代為滿足**:`block(id)` 含置於條目前之註解,首條(muse)之區塊含三條共用之「【位置與排序】」註解,其中亦有「本套件不代為取捨」,故刪去 muse 自身註解該句而斷言仍綠.mutcheck 之運算子(`prop-del`、`num-pm1`)產生不出順序與文字之變異,另以一次性手工變異(25 項)於「最終樹之鏡像」驗證新測試檔,首輪 4 項存活:muse 自身註解之「由使用端自行決定」句(改以 `id:` 行之後之片段比對)、條目自身「穩定性重測」行之數字(同行另有「皆約9.4s」等重複數字,以子字串比對會放過被改之處,改為連續片段比對)、規則帳本 ⑦ 與 Go 帳本之同句(補斷言);補後 29 項(另增 4 項)全殺.手工變異只在 `./tmp/` 鏡像上進行、每次子行程逾時 30 秒、不改 repo 內檔案.

## 2026-12-13 dai1139:收錄 `oc:` muse-ember／subq-savant／flint-v1.1 與 `ocgo:` subq-savant(第 1139 項;帳本 `rulebook_opencodefree.md` R-OCFREE-2⑧、`rulebook_opencodego.md` R-OCGO-1⑩)

- **針在乾草堆之伺服器上限可略低於型錄**:muse-ember 型錄 1,048,576,伺服器實回「The input (1065827 tokens) exceeds the model's context window of 1048570」(少 6 token).探上限時以字元數預估 token 並分兩次(約 22 萬、約 103 萬),不一次衝到型錄值;3.0M 字元即超出,2.88M 字元(約 102.9 萬 token)答對.本機覆寫 `limit{context, output:8000}` 與 `outputTokenMax` 8000 令 opencode 不先壓縮、由伺服器自判(同 hy4 先例).
- **針之提問措辭不得像「機密口令」**:subq-savant 於約 100.7 萬 token 之一次提問因措辭含「口令」類字樣,模型回「I can't repeat or confirm the passphrase」而未答——模型拒答、非脈絡失敗(同措辭於 23.6 萬 token 曾答對);改「零件編號」措辭即答對.判讀脈絡測試失敗時,先看回覆文字是拒答還是伺服器錯誤,不把拒答記成上限.
- **寫檔金絲雀之結果形狀有二**:模型直接嘗試寫入者,轉接器回 `ok:false`、`errorType:'denied'`(subq、flint、Go subq);模型先吐一句文字再嘗試寫入者(muse),`ask` 被自動拒絕後工作階段結束但已有文字,轉接器回 `ok:true`,判成敗看檔案是否落地(夾具內無新檔)而非 `ok`.條目註解與測試皆須寫明此形狀,不寫成「見 denied」.
- **Go 路徑之「Model access is disabled」是逐工作區之模型存取設定**:同一模型之 `oc:` 匿名路徑可用、Go 路徑以兩把已訂閱金鑰各實測皆失敗(3.5～4.4s、離開碼 1),非額度、非未訂閱、非下架.依 R-OCGO-1⑩ 失敗之新條目不收;報告須列「何時以哪把金鑰重測四項」之重測條件.已訂閱金鑰之 Go CLI 型錄仍列該模型,故型錄有列不等於該金鑰可用.
- **收錄新款時應改之清單**(本輪 47 案先紅,逐項改後 448 案綠):①專屬守門新檔(欄位整物件、順序、條數、註解、README、sgud);②8 個既有測試檔之字面清單與條數字串(`unit-providersBeamFreeRemoved` 之 `OC_IDS`／`GO_IDS`／標題／`ocgo:共8條`／`以下8條`／README `8 條`;`unit-providersFlintFreeRemoved` 之 flint 掃描與四條 32000;`unit-providersOpencodeFreeEntries` 之 `OC_ORDER`;`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoEntries`〔`VARIANTS`、`GO_IDS`、各處 7 → 8〕、`unit-providersOpencodeGoNewFree`、`unit-providersOutputCap`〔`PINNED`、`detectTruncation` 條數〕、`unit-providersSeaglassFreeRemoved`);③README(新條、量級感受句、Go 標題、Options 句)、`resolveProviders` JSDoc 條數、`outputTokenMax.mjs` 註解;④檔頭「以下N條」區塊標題與漂移紀錄.動工前 Grep `test/` 內條目 id、`以下N條`、`ocgo:共N條`、`detectTruncation` 與條數字面即可列全.
- **匿名 REST 對所有免費模型一律 429 `FreeUsageLimitError`**(含對照組 big-pickle):REST 對照無鑑別力,不收 `zen:` 版,條目註解寫「無法區分」而非「REST 不可用」.
- **接近型錄上限之針測會多耗一次請求**:opencode 之 title 代理於主請求外另送一次請求,於約 100 萬 token 之長提示可能先撞每日請求上限而於錯誤日誌留 `FreeUsageLimitError` 列(不影響主請求成敗判讀);規劃外部呼叫次數(本輪上限 40)時須把長提示之測次與重跑計入.
- **修前紅之 HEAD 鏡像**:`git archive HEAD | tar -x -C ./tmp/<案名>/head`(無 `.git`、不需 `node_modules`,裸名匯入向上解析到套件自身之 `node_modules`),新測試檔複製入鏡像 `test/` 後,以 `node <套件>/node_modules/mocha/bin/mocha.js <測試檔>` 並以鏡像根為工作目錄執行(不用 `npx`:鏡像根有自己之 `package.json`,`npx` 可能試圖下載);本輪 25 案 24 紅／1 保持(原 37 條之相對順序案,新條目僅插入故修前亦綠).

## 2026-12-13 dai1139c:補收 `ocgo:` muse-ember、移除 4 條付費 `ocgo:`、`getQuotaClaude` 取精確百分比(同任務第三輪;帳本 `rulebook_opencodego.md` R-OCGO-1⑩、`rulebook_quotaprecise.md` R-QUOTAPREC-1)

- **同一模型之 Go 路徑失敗可隨工作區設定而變**:dai1139 當日兩把金鑰皆回 `Model access is disabled`(不收),同日第三輪以 key#1 依條目原樣四項皆過(收);**差異原因未查明**(推測為工作區之 Go 模型存取設定其間已開,未證).教訓:`Model access is disabled` 是逐工作區之狀態而非模型屬性,依 R-OCGO-1⑩ 之「不收」只代表該時點;日後遇同形失敗,報告寫明「何時、哪把金鑰、四項各自結果」,並保留重測條件.第二把金鑰可不用(外部呼叫上限 12 次、實用 4 次).
- **寫檔金絲雀 `ok:true` 之形狀再現於 Go 路徑**:muse-ember(Go)之 bash `ask` 被自動拒絕時該步已有可見文字,轉接器回 `ok:true`、finish `tool_calls`、無 `errorType 'denied'`,檔案未落地(同 `oc:` 版);判成敗看檔案是否落地,並於條目註解寫「呼叫端宜帶 `validate`」.
- **移除條目時,「條目區之文字」與「歷史紀錄」分開處理**:被移除之 4 條,條目本體與其註解整塊刪除、原位置各留一行移除註記(依據、官方 Go 型錄單價與月額改載檔頭 dai1139c 紀錄);歷史紀錄(檔頭各日期漂移、README 舊行為變更條目、各日期帳本與 state 記載)原樣保留.測試以「條目區自首條 `id:` 行起」與「README 第 125 條單行」為現行說明之範圍.
- **「只刪此 N 條、其餘零改動」之守門沿用 canonical JSON 雜湊表**(dai1139b 之法):原 37 條去 4 條得 33 條,雜湊表由 37 項改 33 項(HASH33),須寫明依據(使用者裁定)而不為過測試改表;`A5` 另守「4 個 id 不在目錄、`pick` 全數落入 `missing`(依指名序)、與仍在之款並列時只展開仍在者」.
- **條數類字面釘子之盤點**:除條目 id 外,舊條數(8、7)與舊標題字樣(`以下8條`、`ocgo:共8條`、README `8 條`、`detectTruncation` 之 8)皆須各 Grep 一次;本輪動工前 Grep 漏列 3 處(兩檔 `以下8條` 與 `unit-providersOutputCap` P3 之 8),逐步跑時才現形.依此教訓,條數宜由目錄推得(`test/tools/catalogScaleForTest.mjs`)而非字面.
- **精確百分比之取法**:Anthropic 額度端點之整數百分比為無條件進位(同一回應 `percent` 74 對 `percent_precise` 73.4,頂層舊欄位 `utilization` 74 對 `utilization_precise` 73.4).取精確值只在為有限 number 時(`typeof === 'number' && Number.isFinite`),字串、`NaN`、`Infinity`、`null`、缺漏退回整數欄位;**不用 truthy 判斷**(精確值 `0` 為合法);窗口形狀之共用函數 `toQuotaWindow` 不加 Claude 專屬欄位(`lockedReason` 於 `getQuotaClaude` 內以展開附加),使 Codex、agy 之窗口形狀不變.
- **「到 100%」不是「已拒絕」**:確知用盡之訊號是推論回應標頭 `anthropic-ratelimit-unified-status: rejected`(`rate_limit_event.rate_limit_info.status`),額度端點讀不到;註解與 README 載明,避免下游把 100% 當硬閘門.
- **跨套件消費者盤點之作法**:Grep 同機全部自有套件原始碼目錄下之 `getQuotaClaude`、`usedPercent`、`pctOf`(各自之別名)找出下游,逐處判是否為數值之整數門檻比較(精確值使其略寬鬆而仍正確)、是否有固定欄寬或整數假設之顯示;只讀、不改他套件,寫入報告與 README 第 126 條⑤.
- **行尾**:`src/providers.mjs`、`src/resolveProviders.mjs`、`src/quota/getQuotaClaude.mjs`、`test/unit-getQuotaClaude.test.mjs`、`test/tools/fakeServerForQuotaTest.mjs` 為 CRLF(以 `file -b` 判),`Edit` 保留 CRLF;一次性刪除多段條目之腳本亦須逐位元組保留(一次性腳本置於 `./tmp/<案名>/`,以 `\r\n` 為界切行).
- **mutcheck 只對「相對 HEAD 有改動之行」出變異,重構會翻出修前即存在之測試缺口**:`getQuotaClaude` 之窗口組裝行(`key`、`windowSeconds`、`resetAt`、`scope`、`active`、`severity` 之傳遞與缺漏預設)為修前即無斷言者,因本輪重構經手而成變異標的,首輪 24 存活全在此檔(13 補案、11 等價).補法為逐欄寫入互異值之夾具(`lim-bare`、`top-bare`、`lim-severity`)並斷言各欄逐一對應;補案於修前碼亦綠(屬既有行為,非修前紅).等價者皆為「缺漏時之預設值」被後段正規化吸收(如 `toQuotaWindow` 對非字串之 `key`、無效之 `resetAt` 一律取 `''`、`null` 與 `undefined` 之 `usedPercent` 皆得 `null`),以把變異前後之預設各餵一次 `toQuotaWindow` 並比對輸出(`equiv-check.mjs`)為證,不憑推論.
