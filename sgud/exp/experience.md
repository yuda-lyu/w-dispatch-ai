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

## 2026-11-25 t628:三家 REST 成功路徑與繼承金鑰之遮蔽(排程第 628 項;承 tdai4b 需裁示①②;帳本 `rulebook_redact.md` R-REDACT-4)

- **盤點「以輸出回聲取證」之測試,以兩法對照**:遮蔽改動後先跑全套一次(約 7 分鐘)取得轉紅清單,另以 `Grep "\.auth\b|echoAuth"` 靜態盤點——兩者吻合共 9 案(上輪估約 30 處為高估);3 案「未給 key 不帶 Authorization」於遮蔽後仍綠(空字串無可遮),亦改讀取證通道(斷言更強)。全套紅者另有 `unit-redactSites` S1 一案:新增程式碼誤寫 `'***'` 字面值(盤點測試守門),改為「過深子樹序列化後遮蔽」而不另寫字面值。
- **成功路徑遮蔽不能對序列化文字再遮**:typesafe 之 `stdout` 由 `JSON.stringify(answers)` 而來,含引號或反斜線之金鑰於 JSON 文字內已被跳脫,精確比對不到——改為對 `answers` 遞迴遮蔽字串值與屬性名(`redactDeep`),`stdout` 由遮蔽後之 `answers` 序列化;獨立複審另指出同一類成因(`red(txt)`、compat 陣列形態 content)而在 `secretList` 加 JSON 跳脫形變體一處修全部(2026-11-27 dai650 起此展開改由 wsemi ≥1.9.82 內建,本庫刪除,見該日一節).
- **終止原因須「先遮、正規化、再遮」**:`normalizeFinishReason` 轉小寫——只先遮則全小寫之金鑰而伺服器回顯大寫版時,轉小寫後即還原為金鑰本體;只後遮則大小寫混合之金鑰已不等於登錄值.測試金鑰須參數化含「大小寫混合」與「全小寫」兩種;`api-anthropic` 之測試金鑰屬 `sk-ant-` 樣式,診斷家族之樣式集會掩蓋順序錯誤(A03 變異首輪存活),須另用不屬樣式之金鑰.
- **預設拒絕把過遮由診斷訊息擴及合法輸出**(M1,獨立複審):`secretHeaderValues` 把自給之非白名單標頭值全登錄為機密,成功路徑起其字樣出現於模型輸出即被靜默改成 `***`(`api-anthropic` 修前即如此);值為 `undefined`(送出前字串化為字面值)亦被登錄——已排除 `undefined`／`null`,其餘維持並以測試 S25 釘住、列需裁示.
- **`dispatchClaude` 繼承金鑰僅遮蔽、不併入 `ckKey`**:`ckKey` 決定 `failureKind` 分類與「沒額度」之 REST 交叉確認(會以該金鑰發真實請求);把環境繼承之金鑰併入會改變失敗結果形狀並新增對外請求,超出「遮蔽」範圍.以變異 K04 證明該界線有測試鎖.
- **發布包配置跑全套之守門**:守門(`NODE_OPTIONS=--import`)啟用後,mocha 須安裝於沙箱內(`npm install --no-save --omit=dev --min-release-age=0 mocha@<版>`),否則連 mocha 自身之解析一併被擋;另以「匯入只存在於上層 devDependency 之套件須被擋」自檢守門確實觸發.
- **獨立複審之價值**:自派 sonnet(唯讀)412 個探測格找出作者之 46 案與 40 項變異皆未涵蓋之維度(含引號反斜線之金鑰、全小寫金鑰、自給標頭、超深巢狀);複審前先把程式碼與文件收斂至「可審」狀態、複審期間並行跑全套(複審唯讀),省去一輪等待.
- **sgud 整理**:六個規則帳本依類型抽出節(節號與標題不變、主檔留標題與一行指標,腳本由 git HEAD 取原檔、逐節自驗「新檔本文逐字放回指標處即等於原檔」);`spawngate` 之「變異驗證(68 個)」屬放行判定(R-SPAWNGATE-1)之紀錄而非 #85,故留主檔、只抽 #85 三節;`feedback.md` 把「已有處置列」之舊列連同處置列(25 列)抽出——處置列文內之「第 N 列」為抽出前之行號,於新檔檔頭附原行號→新檔行號對照.

## 2026-11-27 dai650:機密值之 JSON 跳脫形收斂至 wsemi 內建(排程第 650 項;帳本 `rulebook_redact.md` R-REDACT-5)

- **上游內建後刪本庫之展開**:wsemi 1.9.82 起 `getMatcher` 對清單內每個值內建 JSON 跳脫形,本庫 `secretList` 之 `JSON.stringify(x).slice(1, -1)` 隨之刪除,只留原值／去空白／去 `Bearer` 三變體與長度下限(去重冗餘而保留,同修前).
- **過渡組合會「碰巧多遮」**:舊展開＋新 wsemi 時,wsemi 再對本庫已展開之 `J(x)` 加一層而遮到 `J(J(x))`;收斂後回到舊 wsemi 時之行為.對拍須同時取「改前＋舊 wsemi」(已發布之真實組合)與「改前＋新 wsemi」兩個基準,否則只比後者會把兩層形當成回歸.
- **刪除本庫展開後,本庫測試守的是「wsemi 之退化」**:以 `./tmp` 鏡像根於 wsemi `jsonEscOf` 逐類注入變異(不跳脫換行／反斜線／引號／孤立代理碼元／控制字元).原有 S9、S23、S26 只涵蓋「引號＋反斜線＋換行」之組合,孤立代理碼元與控制字元要等 S9b 才抓得到;對改前 src 之舊根同批變異全存活,可證測試確實把守 wsemi 側.
- **`\uXXXX` 之寫入**:Write／Edit 之內容若含 `\uXXXX` 恐被解碼——測試內寫孤立代理碼元用 `\u{D800}` 並於寫入後 Grep 回驗(本輪腳本以 `od -c` 驗過字面保留).
- **`npm i wsemi@latest` 之附帶改動**:會順手把 `package-lock.json` 之頂層 `version` 同步為 `package.json` 現值(1.0.119 → 1.0.120,與升版無關),並於 `package.json` 末尾補換行;屬 npm 行為,非版本變更.

## 2026-11-30 da762:四家 CLI 更新調研與 opencode free 模型收錄(帳本 `rulebook_quotagate.md` R-SPAWNGATE-6 追加、`rulebook_opencodefree.md` R-OCFREE-2⑧)

- **CLI 升版後,「旗標仍被接受」之外要看「讀者回應之結構」**:四家 `--help` 與最小實跑皆照常,真正的漂移出在 agy `/usage` 之群組結構(Argon 併入 Gemini Models)——只看旗標與派工結果會判「不需更新」.升版調研固定加跑三家額度讀者,並把 `raw` 之群組名與說明(遮掉 email 後)看一遍.
- **群組名對應之錯是 fail-open 的靜默失效**:對不到群組時「不擋」,所以 Argon 條目在額度滿時照派而無任何錯誤;測試要有「新形狀下應被擋」之正例,不能只測「不誤擋」.
- **舊測試釘住了修前之錯**:`unit-subQuotaGate` 原有一斷言「Argon 條目於只有 Gemini Models 視窗時 → 空(不擋)」,正是 1.5.20 下之錯誤行為;改動前 Grep 測試內釘住被改之物之斷言(validate Step 2 第 6 點)即先找到,改為以 claude 系保留「方案無該群組 → 不擋」之原則.
- **opencode 免費模型「列而不可用」之新形狀**:`tidepool-alpha-free` 在 CLI 清單、官方文件、Console 截圖皆列,呼叫卻 72 秒後回 `Upstream request failed: Model is unavailable.`(CLI 自行重試約 70 秒);與舊下架形狀「約 2s UnknownError」不同.判讀以錯誤日誌(`--print-logs --log-level ERROR` 之 `agent=build` 列)為準,不以離開碼或耗時.匿名 `GET /zen/v1/models` 之清單可作輔證(本例不列).
- **Go 方案模型須已訂閱金鑰才看得到型錄**:無金鑰時 `opencode models opencode-go` 回 `Provider not found`;公開 `GET /inference/go/v1/models` 可匿名核對 id(本輪 37 個,含 free 者 4 個).金鑰來源受任務限制時,Go 路徑之實測整批做不了,早點確認 `.env` 內有無 `OPENCODE_GO_KEYS`.
- **隱私外掛會擋「指名讀 email 之原始檔」之指令**:以 Bash 對額度讀者原始檔做 grep 被環境之隱私外掛拒絕;改以只讀他檔或透過套件函數呼叫並只落視窗百分比即可.
- **新增之具名匯出**:修前紅須以命名空間匯入(`import * as ns`)取用,否則整檔於載入時 `SyntaxError` 而看不到逐案紅綠.

## 2026-11-30 da762b:codex／agy 新模型條目與 opencode 兩條補測(帳本 R-CODEX-1、R-AGY-1、R-SPAWNGATE-6、R-OCFREE-2⑧)

- **新條目之位置先對既有帳本規則,不只看任務書之字面**:任務書只說「插在同家族既有條目旁、不改既有相對次序」,codex 群組之頭尾兩處都符合;帳本 R-CODEX-1② 另有「新首選排在舊首選之前、luna 維持最前」(terra 當初即依此排在 sol 之前),故 `gpt-6.2-sol`(使用者新定之外審首位)置 luna 之後、terra 之前.agy 無同類規則,Neon、Carbon 置 Gemini 系之末,使全取鏈之既有前段不變.
- **名稱規則已涵蓋新模型時,純對應案修前即綠**:`agyGroupOf` 之 `gemini-*` 規則本就把 Neon、Carbon 對到「Gemini Models」,只測 `agyGroupsOf` 不會紅;要有「經內建條目＋假讀者到頂 → 被擋、假 CLI 未被啟動」之正例(及他群組到頂不擋之反向對照),才同時守住條目存在與群組對應.
- **新測試之匯入先 Grep 既有測試**:修前紅首跑因 `createQuotaGateState` 之出處猜錯(實在 `goQuotaGate.mjs`)而整檔載入失敗;寫新測試前先 Grep 同類測試之 import 行.
- **一次 Edit 插入多個區塊時,錨點後之原文仍在**:以「NEON 佔位列」為錨點改寫並一併寫出 Carbon 區塊,原有之 Carbon 區塊仍留在其後而重複;多區塊改寫後以 `Grep "id: '<新id>'"` 數每個 id 恰為 1.
- **同機同名 CLI 之歸屬以建立時刻與命令列判**:收尾 `tasklist` 見 `opencode.exe`、`codex.exe` 殘留,以 VBScript 之 WMI 查詢(`role-handler-for-command-windows` references)取建立時刻與命令列,判為他方之外審派工(模型、輸出路徑皆非本輪),不終止;本輪所起者以結果之 `pid` 逐一 `process.kill(pid,0)` 確認已結束.
- **agy `readOnly` 擋下寫入時 stdout 非空**:Neon、Carbon 之金絲雀皆回 `ok:true`、stdout `WRITE=FAILED`;判定一律以檔案是否落地(工作夾仍為空),不以 stdout 是否為空.

## 2026-11-30 da762c:OpenCode Go 實測與收錄(帳本 R-OCGO-1、R-OCGO-2、R-OCGO-3⑧、R-OCGO-5)

- **付費 Go 實跑前先查型錄之計價倍率**:公開 Go 型錄 `cost.multipliers` 載 deepseek 兩模型平日 UTC 01–04、06–10 ×2;本輪於 UTC+8 13:00 前後(離峰)跑完 20 次.實跑順序先付費、後免費,趕在倍率時段之前.
- **`Model access is disabled. Change model access at …/go.` 是第三種成因**:已訂閱且未到頂之金鑰,依 `ocgo:` 條目呼叫 4～5 秒即 exit 1;同把金鑰對其他 Go 模型成交、模型仍在公開與 CLI 型錄 → 推定為該工作區 Go 頁之模型存取設定,不是額度、未訂閱或下架.轉接器回 `errorType:'exec'`(`error` 帶 `[Model access is disabled]`),遞補層照「金鑰相關」換下一把;判讀時讀 `errorDetail.upstream`,不要誤當成下架而移除條目.
- **換把之實證要看事件,不看成敗**:主控提供之 key#1 月視窗已到頂,每次呼叫之事件皆為 `quota-skip#0`(source `usage-api`、windows monthly 100)→ `try#1`;沒對 key#1 發模型請求.單元測試以注入之 `quotaGate.usage` 重現同一形狀,並以假 CLI 之側通道確認子進程只收到第 2 把.
- **新條目以合併輸入之候選條目先實跑,實跑過再寫入目錄**:候選條目由既有 `beam-free` 之 `config` 深拷貝組成,經 `resolveProviders`(合併進輸入,不動回傳)＋`dispatchAiFallback` 實跑;寫入 `providers.mjs` 後以整物件斷言與「除 id／model／extraArgs 外與 beam-free 逐鍵相等」守住.
- **帳本增補會把檔推過 30KB**:本輪在 `rulebook_opencodego.md` 增補後兩度逾 30KB,先後把型錄漂移紀錄、實測狀態與變異驗證之歷史紀錄逐字搬到 `rulebook_opencodego_drift.md`,以腳本驗「原檔非空行皆在新檔、缺 0」.增補前先估字數,長紀錄直接寫進拆出之檔.
- **Bash 之 Grep 樣式勿放反引號於雙引號內**:`grep "…\`src/providers.mjs\`…"` 會令殼層把反引號內之路徑當指令執行(本輪只報語法錯誤、無副作用);含反引號之樣式用 Grep 工具或單引號.

## 2026-12-01 dai799:Go 型錄下架之兩條目移除(帳本 R-OCGO-1⑩、R-OCGO-3⑨、R-OCFREE-2)

- **不能用金鑰時之下架佐證**:公開 Go 型錄(匿名 GET)為主;輔以 models.dev `opencode-go`(下架者標 `status: deprecated` 或不列).官方 Go 頁之靜態 HTML 不含任何模型名(模型表為客戶端渲染),搜不到字樣不能當佐證;`opencode models opencode-go` 須注入金鑰才列,禁用金鑰之輪查不到.
- **付費款欄位與已下架之免費款同形仍不收**:hy4-flash(付費)之脈絡、輸出上限、檔位與 hy4-flash-free 全同,看似同一模型轉付費,但 R-OCGO-1⑩ 不以名稱或欄位推測為改名,收付費款須以金鑰實測;列入未收、記待辦.
- **以「下一段標題字樣」為切段終點之文字守門**:`unit-providersOpencodeGoDocs` 以「【zen免費模型清單」為 Go 段終點;在 Go 段內寫了引用該段之「見檔頭【zen免費模型清單…】段」,Go 段被提前截斷而 3 案假紅.引用他段時不寫其【】標題原字樣.
- **移除條目時,除 id 與條數外另搜「依條目序列推得之期望陣列」**:以 id、條數(10／43)Grep 改完後,受影響檔首跑仍紅 1 案——逐條檔位之期望陣列(`['high', …, null, 'high']`)不含 id 與條數字樣.移除前以被移除條目之欄位值(如其檔位)在其鄰近陣列中定位.
- **變異之鏡像根要含 `sgud/`**:有測試讀 `sgud/state/state.md`(da762b 補測案),鏡像只複製 `src`／`test`／README 時基準即 1 案假紅;基準未全綠前不判讀變異結果.

## 2026-12-02 dai807:beam-free 兩條目(Console 與 Go 路徑)因上游下架移除(帳本 R-OCGO-1⑩、R-OCGO-3⑩、R-OCFREE-2)

- **同一模型常在兩條路徑各有一條**:`beam-free` 既是 `oc:opencode/`(Console 免費池)又是 `ocgo:opencode-go/`(Go 免費期),連網守門兩個同時紅;下架時兩條一併處理,並分別查 Console 型錄(`/zen/v1/models`)、Go 型錄、`opencode models --refresh` 三處(上一輪 dai799 只動 Go 路徑,順查 Console 時是該 id 仍在).
- **「新見之同家族不同 id」要用腳本比對上一輪未收清單才看得到**:以當日型錄逐 id 對「已收（目錄）」與「上輪未收清單」,新增者只有 `beam-contributor`;任務書稱其「付費款」,型錄欄位卻是單價 0、`monthly_usage` 為 null、id 不帶 free——任務書之事實與型錄欄位不符時,以型錄欄位為準、如實寫入報告與待裁示,不照任務書之說法寫入帳本.
- **盤點「範例」與「釘住文字」要分開搜**:除 `providers.mjs` 與條數外,範例(README、`g.mjs`、四個 JSDoc 範例)指向已下架之 id 也要換,並以掃描式測試守住(只掃「呼叫對象」寫法:`model: '…'`、`pick: […]`、`id: '…'`、物件鍵;歷史／實測／變更紀錄之字樣不在內),掃描器附四種寫法之樣本自證;其餘 `beam-free` 字樣(假 CLI 之夾具、日誌樣本、變更紀錄)是歷史或假資料,不動.
- **以「兩份文字釘死」之守門測試多(本輪牽動 9 個測試檔)**:改動前先 Grep 測試目錄中被改之物(`beam`、條數 41／33／8、`以下8條為`、`未收之其餘27個`、`②8條`),逐檔列出再改;條數案之標題含條數字樣亦須同步(否則標題與斷言不一致).
- **鏡像目錄(修前紅／另一配置)用 robocopy 的兩個陷阱**:`/XD dist` 會連 `node_modules/**/dist` 一起排除(mocha 報找不到 `glob/dist/…`);`/E` 會把被忽略之 `.env` 一併複製(須立即刪除並改以 `/XF .env`).`git archive HEAD` 取修前版疊於鏡像,換行與工作樹不同(`providers.mjs` 為 CRLF)對只比對單行字樣之測試無影響.
- **帳本檔逼近 30KB 時,新增之紀錄直接寫進拆出之檔**:`rulebook_opencodego.md` 增補後 31.4KB,把整段 da762c 對應測試明細逐字搬至 `rulebook_opencodego_drift.md` 後回到 30.4KB;主檔之現行收錄範圍改寫、舊範圍逐字搬走.state 檔另開 `state_dai807.md`(per-round,承 tdai 先例),`state.md` 只加一列索引,免推過 30KB.
- **未驗之事實要寫進條目註解與報告**:R-OCFREE-2① 之下架需兩條件(清單消失＋依條目呼叫約 2s 失敗),任務書禁呼叫模型時只滿足第一條,依任務書移除但在檔頭、帳本、README、報告四處明寫「呼叫條件未驗」,不寫成兩條件皆成立.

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
