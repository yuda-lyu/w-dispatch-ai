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

> 2026-12-13 再整理(檔約 39KB,逾約 30KB 門檻;第 1149 項):2026-12-03 da837(CLI 重試接縫)～2026-12-10 dai1063(flint-40b-free 下架)之 12 節已抽出至 `experience_20261213.md`(逐字搬移,節號與標題不變);需要時再調閱.

## 2026-12-13 dai911／dai911b:對外入口 `opt` 只讀自有屬性(第 911 項;帳本 `rulebook_wsemiswap.md` R-OWNOPT-1)與同輪 1148、1154、1048 各項

- **臨時驗證腳本呼叫會連網之函數前,先讀被呼叫者對無效選項之處置**:以為「無效 `timeoutMs` 會拋錯,走最後防線」,實則該函數對無效毫秒值取預設而照常送出請求(`opencodeGoUsage` 對官方 Go 用量端點送出 1 次 GET,401;無真實金鑰外送).此後一律先 `netGuardForTest`(替換全域 `fetch`、清空金鑰環境變數、HOME 指向空夾、PATH 去掉真實 CLI)再驗,連網只限任務書明列之實測,且寫呼叫前先讀被呼叫者之參數處理與預設值.
- **「嚴格僅及讀取」之判準**(主控 2026-12-13 裁定):getter 拋錯、`ownKeys` 拋錯、無法讀取 → `params`;值層(如 `timeoutMs: 'abc'`)維持取預設,以測試釘住(O5).把「讀取層」與「值層」分開判,避免一次改兩個行為而無從歸因.
- **區分「展開／`omit` 是否回頭讀原 opt」須靠 getter 計次,不靠污染**:`Object.prototype` 上之繼承鍵與非列舉自有鍵,展開與 `omit` 皆只複製自有可列舉鍵,污染案兩種寫法結果相同;首輪 G1 變異(取得快照後不採用)存活 2 處即因此.補 O7「每鍵只讀一次」(原 opt 之 getter 被展開或 `omit` 再讀即計 2;`lodash omit` 亦會再讀 getter)後 27 站點 G1、G2 全紅.
- **修前鏡像把測試分「行為本就不變之釘住」與「本輪行為」**:修前 `src` ＋新測試得 66 紅／56 綠,56 綠逐案歸類(原本即只讀自有屬性、原本即嚴格、值層不變、例外),避免把綠誤讀為無鑑別力或有效;紅之 66 案即本輪行為.
- **改動之測試落點**:原釘住舊行為(原始值與陣列視為 `{}`)之 6 案改寫斷言為新契約,不刪案;`makeArrayCoverageValidator` 之測試第 122 行不動(例外),`splitKeys` 與 `parseIndexList` 維持寬鬆(`unit-exportHelpers` 釘住不拋錯),README 與帳本之敘述首稿曾寫成 `splitKeys` 也拒絕,由讀測試發現並改正.
- **27 檔 JSDoc 同步以腳本批次改**:Write 一支暫存腳本批次取代,改前整份快照,事後逐檔 `git diff` 只含註解行(58 行)才採信;不憑「腳本只動註解」之設計意圖.
- **Go 型錄中單價為 0 者不等於免費可用**:`beam-contributor` 型錄 `cost.text` 皆 0、id 不帶 free、`monthly_usage` null;官方 Go 頁載明「免費,代價為允許以請求資料訓練」且須工作區開「Allow paid endpoints that train on request data」,未開者簡答約 3 秒回「Model access is disabled for beam-contributor in this workspace」.判斷順序:先讀官方頁〈費用〉〈Privacy〉〈工作區設定〉原文,再以金鑰簡答 1 次;簡答不通即止,其後各項不測、不以他款數據代替(R-OCFREE-2⑧ g).用量端點前後各讀一次以證明失敗呼叫不扣額度.
- **「Model access is disabled」是當下設定態,不是永久判定;1M 級脈絡之可用輸入要扣掉輸出上限(2026-12-14 dai1148c)**:同一條 `beam-contributor` 於 2026-12-13 兩把金鑰皆回該錯,翌日 key#1 以條目原樣簡答通過(轉通之原因無從由外部判別,不臆測),故失敗只記為「當時未通過、列待測」,重測依 R-OCFREE-2⑧ g 全項重跑.伺服器以「輸入加 `max_tokens` ≤ 型錄脈絡」驗證,1M 級亦然:條目原樣(轉接器預設 `max_tokens` 128000)輸入 891,562 token(型錄上限之 85.0%)答對,約 100 萬輸入被拒(`context_length_exceeded`,伺服器訊息載「at least 1131133 tokens」);以 `--out-max 32000` 調低後 1,008,991 token(96.2%)答對——可用輸入約為上限減輸出上限(920,576,推論值,未逐點二分),要送更長者調低 `outputTokenMax`,條目不覆寫.重測前後各讀一次用量,證明失敗之探測呼叫不扣額度(本輪 key#1 0/0/81、key#2 0/0/28 前後不變).CLI 型錄呼叫(`opencode models opencode-go --refresh --verbose`)須注入金鑰,逾本輪網路範圍而未做,條目標〔公開Go型錄〕不標〔CLI型錄〕,不以推論補欄位.
- **「非改名」無法由型錄證明**:型錄只能證明「未見名稱對應之 id」,不能證明「不是改名」;措辭一律「未見名稱對應之 id;無從以型錄證明是否改名,不以名稱推測為改名或後繼」.釘住舊措辭之測試(`unit-providersSeaglassFreeRemoved`、`unit-providersFlintFreeRemoved`、`unit-providersMuseSubqFlintFree`)與 README、兩帳本、state 須同改,改前以 Grep 列全.
- **任務書禁呼叫模型時之下架**:第一條件(`--refresh` 至少查 2 次、`removed` 恰此條、Console／Go 型錄無)成立才得依任務書下架,且「第二條件未驗」須於檔頭、README、帳本、state、報告逐處載明並列補驗清單(已寫入 R-OCFREE-2①之例外處置).
- **子代理整理 sgud 須由主責獨立覆驗**:以腳本逐行比對(缺 0、新增逐行歸類、標題集合、行尾、改前副本與 HEAD 逐檔位元組相同),不採信子代理之自述;覆驗後再動之檔(如 `rulebook.md` 索引列)於報告另註.
- **mutcheck 存活者之歸類不得只看「第幾個引數」,須對照實際原片段並以探針比對原版與變異**:`readOwnOpt` 第 4 引數 `general` 之變異,多數站點原值為 `[]`(與預設同值,等價),但 `makeArrayCoverageValidator` 為 `['onReject']`——變異後拋錯 getter 之 `onReject` 由「視為未給」變成被拒,屬真缺口(S6 補案後轉為被殺).分類腳本依位置自動填「等價」時,每一類先抽驗原片段是否同質.
- **mutcheck 跑期間不讀 `src/`**:被變異之檔此時是變異狀態(曾讀到 `readOwnOpt.mjs` 之 `throw` 被換成 `;`),需讀原碼時讀輸出夾 `orig/src/…`;跑期間亦不改所選測試檔(完整性檢查比對雜湊),新增之測試檔待跑完後以 `--rerun --ids` 補驗.
- **改既有文字前先對被改之字面 Grep `test/`**(本輪漏做):改 `providers.mjs` 檔頭「未收之其餘 28 個 Go 模型(…」一句,被 3 案釘住(全套首跑 3 紅);解法為保留原句(歷史快照)、另置新行補記 2026-12-13 重查,不改釘住之字面.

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

## 2026-12-14 dai1158:巢狀物件與內部交接物件只讀自有屬性、合併 `undefined` 視為未給、`debug` 提示、非 JSON 診斷之 hex、`readEnvFile` `missing`、Go 端點敘述改寫(第 1158、1159、989、649、767 項;帳本 `rulebook_ownoptnested.md`、`rulebook_redact.md` R-REDACT-6)

- **「只讀自有屬性」要管到交接物件,不只最外層 opt**:最外層 `opt` 快照後,下游仍以 lodash `get`／`omit`／展開處理「一般物件」——這些會讀繼承鍵(`omit` 還會複製繼承之可列舉鍵)。污染 `Object.prototype` 後,`validate`、`timeoutMs`、`onTrace`、`label` 等「呼叫端未給之鍵」即被讀到。寫法一律是:邊界處取**無原型**快照(`snapOwn`),其後所有讀取讀快照;交給外部函式庫(wsemi `execCli`)而它自己以 lodash `get` 逐鍵讀者,把它讀取之鍵未給者宣告為自有 `null`(`execCliOpt`,〔2026-12-15 da1221 退場:wsemi 1.9.114 起 `execCli` 只讀自有屬性,此遮蔽不再需要;以後遇外部函式庫改為只讀自有屬性,先升版重跑污染案,綠即拆除遮蔽〕),並以對拍測試守住「讀取之鍵清單」。盤點先於修:以「讀取站點 × 鍵 × 接收者」列表(89 列),分「處置／維持(結果資料)」,逐列有測試。
- **站點層級變異首跑被殺率 7／66 是正常的,不是測試太弱**:全域污染案(一次污染多鍵、斷言結果不變)只觸及入口層;下游站點因前一層已快照或被後段正規化吸收,改回舊寫法不現形。補**逐站測試**(每案只動一個站點之輸入)才殺得到;補完後仍存活者以探針比對原版與變異,確證等價才收(14 個等價中 11 個附 `probe-equiv` 探針;另 3 個〔`runExecCli` 之 `base` 兩案、交 `cliSpawnGate` 之字面值〕以讀碼為證:`base` 為入口私有快照、其後只讀未被改動之鍵,字面值之被呼叫端入口自行快照,無獨立探針)。**做法**:規則套到 N 站點時,變異一律逐站植入,先量被殺比例,低就補逐站案。另兩個真缺口(`subQuotaGate` 視窗標籤名為 `__proto__`、`runExecCli` 之 `minAttemptMs`)是重跑後才補的,各別以新案殺死。
- **等價判定要看上游行為,不要只看運算子**:`Object.assign` 取代 `mergeOwn` 於 `dispatchAiWkf`／`getQuotaCodex` 存活,因 `readOwnOpt` 之快照本就丟棄 `undefined` 值(`if (v !== undefined) o[k] = v`);去掉 `rd.debug === true` 存活,因 wsemi `rd.warn` 於 `debug` 非真時本就不輸出。初判「wsemi `getOptReader` 會讀繼承之 `debug`」為誤,探針顯示它只讀自有屬性(一般物件)——**先探針、後下結論**。
- **遮罩器(比對文字)看不見「同一內容之另一種編碼」**:HTTP 200 非 JSON 診斷附「前 16 位元組 hex」,伺服器回顯之金鑰前綴因而以 hex 外顯而繞過遮罩。判定須與遮罩**同源**(`prefixOverlapsSecret` 用 `secretList` 之變體:原值、去空白、去 `Bearer`、JSON 跳脫形,不分大小寫),且須涵蓋「機密值起於前綴內而延伸其後」與「前綴整段為機密值中段」兩形;不另寫第二套遮罩(D1)。
- **訊息改格式前先 Grep 釘住舊訊息之斷言**:`is not readable: <例外文字>` 改固定詞彙後,全套首跑(2743 passing／11 failing)才現形 7 檔(派工四家、ClaudeKey R05、userFnHostile、dispatchApiAnthropic)。本輪另有三類「盤點型」測試釘住站點集合:`unit-castTimerMs`(新增 `castTimerMs` 站點須入表)、`unit-redactSites`(新增引用遮罩入口之檔須入 `SITES` 與其「呼叫之函數」正則)、`unit-netGuard` S1(每個新測試檔須接 `netGuard()`)——新增站點、新增測試檔時先查這三處。
- **mutcheck 之作業限制**:`--rerun` 不能與 `--custom` 併用(重跑存活者須另寫小 spec);同一 repo 一次只跑一個;執行期間 `src` 與選定之測試檔不得變動;原生模式依改動行取樣(本輪 1188 個候選取 200),每個變異需跑相關測試檔集(53 檔約 100 秒),故宜依站點分組、各給最小相關測試子集,並於報告寫明取樣與分組。
- **原生 mutcheck 取樣＋縮小測試子集後之存活者分兩類處置**(2026-12-14):(a)專屬測試不在子集內者(本輪 80 樣本中 6 個:`filterOpencodeFree`、`quotaLedgerAccount`、`retryDeadline`)先以 `--rerun --ids` 並擴大 `--test-files` 重跑,多半即被殺——不是缺測試;(b)擴大後仍存活才讀碼判補案或等價。逾時列以 `--bail --test-timeout 10000` 重跑,可由逾時換成明確之被殺。判讀變異點**先看 `result.json` 之 `col`**,不憑 log 摘要之 `` `1` → `2` ``:`prefixOverlapsSecret` 之 `slice(1, -1)` 被變異者是 `-1` 而非 `1`,首次補之案殺不到(多花一輪)。**補案揭出真缺陷**:`describeNonJsonBody` 解碼視窗取 4 倍機密值長度,含大量控制字元之機密值其 JSON 跳脫形每字元 6 位元組而被截斷(漏判、外顯 hex),補案「含控制字元機密值」於補案時對現碼為紅,改 6 倍後轉綠——存活者不只指出缺測試,也可能指出實作之界線假設不成立。改碼後該行行文已變、`--rerun` 對不上者,以 `--custom` 小規格驗證(6→5、6→4 殺、餘裕 16→17 預期存活)。
- **公開庫之紀律**:測試與 sgud 不寫本機路徑、使用端專案名;污染測試用 `test/tools/pollutedProtoForTest.mjs`(污染鍵不可列舉、`finally` 還原),避免一個失敗案污染後續案;連網守門一律 `netGuard()`,本輪唯一之連網為任務書允許之 767 官方頁讀取與 `WDA_ONLINE_TESTS=1` 守門三檔。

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

## 2026-12-22 da1446:內建 Claude 條目升版(Opus／Sonnet 5.5 → 5.6)與 `schema_enforcement_failed`

- **升版內建型號要改之處**:`src/providers.mjs` 條目與費率／`effort` 預設註解、`dispatchApiAnthropic` 檔頭與 JSDoc、`dispatchAiFallback`／`dispatchClaude` 範例、README(表、範例、行為變更紀錄)、`rulebook_anthropic.md`,以及**測試中之 id 字面**(16 個既有檔)與 `unit-providersFreeStandingRule` 之 `HASH33` 五列指紋(雜湊含 id、model,改名即變;欄位不變之證明另寫在 `unit-providersClaude56`:新條目映回舊 id／model 後雜湊等於舊值).改測試前先 Grep `opus-5\.5|sonnet-5\.5|claude-(opus|sonnet)-5-5`,逐處分「現行字面／歷史紀錄／agy slug」(agy 型錄尚無 5.6,不動).
- **「比照 `pause_turn`」不等於行為一致**:`pause_turn` 實際於 `maxRetries > 0` 時會重試(假伺服器 `maxRetries: 2` 送 3 次),新分支另在 `isFinal` 明列才不重試;參考既有分支時以實跑確認其重試與遞補行為,不只看失敗形狀.

## 2026-12-22 rd1458:讀設定鍵改用 wsemi `rd.int`、`keepDays` 無效即拒(帳本 R-COUNT-1)

- **對快照取讀取器要去掉 `debug`**:`getOptReader` 之 `debug` 於讀取器建構時讀取,直接餵 `opt` 快照會使 `rd.int` 對無效值自行提示,與 `readOwnOpt` 之 `GENERAL_FORMATS` 重複、且使嚴格鍵開始提示;故 `quietReader` 先 `omitOwn(values, ['debug'])`.
- **要嚴格拒收又要同一份讀取**:`readOwnOpt` 以不可列舉之 `src` 帶出原讀取器,`createUsageCounter` 之 `keepDays` 以 `ro.src.strictInt` 判定,使用端之存取器只被呼叫一次;該鍵須列為 `general`,否則讀取拋錯時先回 `must be readable`.
- **`rd.int` 把 `-0` 正規化為 `0`**,自寫之 `Number(v)` 保留 `-0`;以對拍確認差異只在此(及第二節)再下結論.
- **改刪檔案用 `rm`,不用 `git rm`**(即使 `--cached`):後者改索引,本輪禁止 commit／stash 時連索引也不應動.本輪誤用一次,以 `git add` 還原並以 `git diff --cached --stat` 為空回驗.
- **站點盤點測試只驗「讀法怎麼寫」,驗不到下界與預設值**:變異 `min`、預設值仍存活者,各鍵須另有行為案(有效下界值、0、未給三列);預設間隔之類用攔 `setTimeout` 判其值,不實等.
- **mutcheck 之耗時**:單組全量時存活者每個約 100 秒;依被變異檔分組、各組只列相關測試檔、`--bail`(循序)且快殺者排前,才在時限內跑完.跑期間不可改該組所列之測試檔(改了該組作廢),要邊跑邊補案就改不在清單內之檔.

## 2026-12-22 dq1467:訂閱claude額度用盡改標 `quota`(帳本 R-SPAWNGATE-8)

- **換一個 `errorType` 值要把讀它的每一處都走一遍,尤其累計類**:改標後 `learnQuotaFromFailure` 照常入帳,但持久連敗(`failStreak`)原先以 `exec` 計數、遞補層只排除 `adapterQuota`(須帶 `'no-credit'`),入帳之訂閱額度用盡仍被計、達 `coolAfterFails` 即寫 `streak` 條目冷卻,違反「入帳不寫條目冷卻」.靠逐站盤點發現、以紅測證實,只看改動站點看不到.
- **官方訊息有只有時刻之形**:重置在 24 小時內時為 `resets 7am (<IANA>)`,不含日期;以「解析得到重置時刻」當作「是否用盡」之判準會漏掉這一形.命中與解析分開判定.
- **失敗結果之 `stdout` 只留前 500 字元**:`--output-format json`／`stream-json` 之 `result` 事件在末尾,要判定須在 `onStdout` 另錄尾段(`createTail`),不能讀結果之 `stdout`.
- **派工前守門之用量快取是行程內全域**:測試以 `quotaGate.readers` 替身回報「無視窗」時,結果寫入該快取;`--parallel` 下同一 worker 之後續測試檔沿用,他檔之查詢次數斷言因此落空(單跑皆綠、全套才紅).給 `quotaGate.state: createQuotaGateState()` 即各自獨立.

## 2026-12-23 cx1488:ChatGPT訂閱codex額度用盡改標 `quota`(帳本 R-SPAWNGATE-9)

- **旁接 `onStdout`／`onStderr` 之尾段記錄會跨嘗試累積**:`maxRetries` 大於0時,前次嘗試之官方訊息會被當成本次;以 `onTrace` 之 `spawn`(每次嘗試一次,含內部重試)清空.`runExecCli` 自己之診斷擷取即同一作法.
- **`codex exec` 不帶 `--json` 時提示詞整份回顯於 `stderr`**:判定只看末一個非空列且須以 `ERROR: ` 起頭,不得以全文比對字樣.
- **只有時刻之重置訊息是印出當日之時刻**:解析晚於印出而跨過午夜時會取到次日,推得距現在逾23小時50分者不採.
- **依本地時區換算之測試,期望值以本地時區之「3天後中午」組出**:任一時刻、時區皆在8天上限內且不落夏令空窗;純函數另以時區名與固定「現在」直測.
- 假CLI之入口檔為 ESM(`createFakeCli`),內容須用 `import`,用 `require` 者靜默失敗(子行程拋錯、結果像是沒有輸出).

## 2026-12-23 da1472、da1472b:目標設定給了而無效即拒、重試時累積清空、測試行程之家目錄隔離(帳本 `rulebook_da1472.md`、R-TESTHYG-1)

- **事故與成因**:對拍探測腳本把設定物件誤放在 `getQuotaClaude` 之第一個引數(`email`),設定全數未生效而讀到本機憑證並查了一次真實額度.測試檔已有連網與 CLI 守門,探測腳本沒有.修法三層:函數本身拒絕非字串之 `email`;測試行程把家目錄類變數指到空夾;探測腳本第一行匯入同一守門.寫呼叫前先讀函數簽章.
- **守門須為第一個 import**:ESM 之 import 依序求值,守門若排在被測模組之後,被測模組於載入時讀環境變數者即不受保護.以「第一個 import 為守門」之掃描案固定,比「匯入區內有守門」嚴.
- **替身傳錯位置時,案會以他種原因通過**:額度讀者之案斷言「請求數 0」與 `errorType` 之外,另斷言訊息,才分得出「被本規則拒絕」與「找不到憑證」.
- **Windows 上以改名取代被開著之檔會失敗**(即使只是讀取;Node 之 `openSync` 亦然):原子寫入之狀態檔於此情形保留舊檔並回錯誤.測試不能寫成「讀取端開著時寫入成功」,應分成「開著時舊內容不變」與「關檔後寫入即就位」兩段.
- **依平台分支之規則以改寫 `process.platform` 測兩個平台**(wsemi `getEnvValue` 於呼叫時讀取),不以本機平台決定期望值;否則非 Windows 之分支在 Windows 上從未執行.
- **wsemi 讀取器之警告每行程每鍵只印一次**:同檔多案驗警告文字者,各案前呼叫 `getOptReader.resetWarned()`.
- **`eslint` 對資料夾須給 `--ext .mjs`**,否則回報找不到檔而非檢查通過.
- **mutcheck 分批時於同一個測試鎖內依序跑各批**:每批各自取鎖須各等一次資源閘門(負載高時每批最長 15 分),一批本身可能只要數分鐘.補案另寫於未被該批選入之新測試檔,只以該檔 `--rerun` 存活者(每個變異不到 1 秒),比帶著首輪之整組測試快一個數量級.
- **權限不足而略過之案,其護之程式行在該機器上沒有測試**:建立檔案符號連結需額外權限,真連結案在本機略過,`writeStateJson` 之連結分支變異因此全數存活;以替換 `fs.lstatSync`、`fs.realpathSync` 之替身案補上後才轉殺.
- **不給 `opt` 而直接呼叫 `dispatchOpencode` 之測試會隨整機負載而紅**:預設執行檔會啟用 opencode 守門,CPU 高於 90% 或 RAM 高於 85% 即等待,最長 10 分鐘,超過 mocha 之 180 秒;逾時後守門仍在背景輪詢,其計時器會被同一 worker 之後案記到(da1472c 已重現,見下節).期限類之案另須留足餘裕:期限 25 秒而預設 `minAttemptMs` 20 秒者,只容許 5 秒之執行耗時.整機滿載時之紅先查這兩類,再疑 `src/`.

## 2026-12-23 da1472c:整機負載讀數於守門模組固定(帳本 R-TESTHYG-2)

- **隨負載而紅之推論以固定讀數決定性重現,不靠再等一次滿載**:以 mocha `--require` 之替身給高負載讀數,`unit-ownOptEntrances` 兩案必逾時、`unit-userFnValidate` 之計時器記錄案必多收到 8000、10000 毫秒(前兩案逾時後殘留之守門輪詢);給低負載讀數三案皆綠.
- **模組層狀態記下建立當時之函數參考時,逐檔替換無效**:`cliSpawnGate` 之 CPU 取樣器首次使用時即記下 `os.cpus`,平行之 worker 逐檔重用同一模組,替換須放在每檔第一個匯入之守門模組.
- **固定讀數後須另留案釘住守門本身**:預設取樣、預設門檻、預設輪詢間隔皆不注入,只改讀數與時鐘,否則「負載高即等待」不再有測試驗到.
- **夾具寫死牆上時刻而被測路徑讀真實時鐘者,每天固定一段時間轉紅**(帳本 R-TESTHYG-4):`unit-retryTail` 之 `resets 11pm (Asia/Taipei)` 白天連跑皆綠,23:00～23:10 必紅(規格:所載時刻剛過 10 分鐘內不推到隔日).偶發紅而重跑即綠者,除整機負載外另查執行當下之時刻.
- **計數類斷言之各類個數須取不同值**:`pickStrs` 之案有效與無效各 2 個,把判斷反過來計得之數相同而照綠;改為 3 與 2 後即轉紅.
- **派工轉接器與額度讀者對「執行檔不存在」之 `errorType` 不同**:前者 `'spawn'`、後者 `'notfound'`,寫期望值前先查 JSDoc.
- **變異重跑所選之測試檔須能在單案期限內跑完**:`unit-keyOptReject` 單案要起多個子行程,於 `--test-timeout 15000` 加整機滿載時未變異即紅 3 案,整批中止;改選只跑純函數之 `unit-readSafeOptShape`(不到 1 秒),同樣殺得掉.
- **變異之速率取決於整機負載**:`--cpu-max 85` 下整機超過 85% 時,每個變異最長先等 3 分鐘.負載低時 3 份複本合計每分鐘約 3 個,持續滿載時約 1 個;估時須分兩種情形寫,不以前半段之速率外推.

## 2026-12-24 `getQuotaClaude` 之 `useProfile`(帳本 R-QUOTAOWNER-1)

- **同一查詢寫在兩個分支時,只有其中一支有測試**:初稿於 `useProfile` 與預設兩支各寫一次額度查詢,「不帶逾時」「不遮蔽權杖」之變異植於新分支皆存活(既有案只走預設).併為單一呼叫處後既有案即涵蓋,不必逐支補案.
- **「問不到」各案須同時斷言請求次數**:只斷言結果時,「失敗後再問一次」之變異存活;第二次若問到,會得到 `email` 有值而原因欄亦有值之矛盾結果.
- **兩個端點成敗各異之組合,以一枚權杖表達**:假伺服器之 `tok-split|<甲>|<乙>` 使帳號端點與額度端點各依一種既有行為回應,不必為每種組合另加夾具.
- **「同時詢問」以互等之閘門驗,不以耗時驗**:兩請求皆到達後才放行,依序詢問者先問之一方等到逾時而轉紅,不受整機負載影響.

## 2026-12-25 狀態檔暫時讀不到時不得當成沒有資料(帳本 R-STATEREAD-1)

- **「把本行程改過之頂層鍵併上」不足以保住檔案內容**:`dispatchAiFallback` 取得狀態後即補上空的 `cursors`、`cooling`,首次讀不到時這兩個頂層鍵都算「本行程改過」,整鍵取代會清空檔案內之其他條目.須再往下比一層;以「只比頂層」之變異驗得 S1 案轉紅.
- **併回時要有「最後一次與檔案一致之內容」作基準**:只有現值而無基準時,分不出「本行程新增」與「他行程已刪」、「本行程已刪」與「他行程新增」,會使已刪之冷卻復活.
- **恢復後須回到一般行為,並以對照組驗**:「曾讀不到」之旗標若寫成後不解除,全部恢復類案仍綠,而一般情形之 `set` 會多讀檔、`get` 之內容亦不同;以「曾讀不到」與「從未讀不到」兩個實例跑同一串作業,逐步比對讀寫次數與檔案內容才抓得到.
- **Windows 之短暫等待會進位**:計時器粒度約 15.6 毫秒,名目 85 毫秒(10、25、50)實測最短 107 毫秒,改為名目 60 毫秒(10、20、30)後最短約 76 毫秒.以「合計不超過 N 毫秒」為規格者須量實際耗時,不以名目相加為證.
- **查詢函數因補寫而寫檔時,不得套用自己之保留設定**:`today` 改為可寫回後沿用同一段裁剪,查詢者未給 `keepDays`(14)即刪去記帳者以 90 天保留之日.同一檔可由多個實例使用者,測試須含「各實例之選項不同」一案;各實例選項相同之隨機對照(上千組)測不出來.
- **「恢復後正確」之案不足以釘住中間狀態**:讀回而未寫成前他行程再改、寫入失敗前後是否同一物件、未曾失敗時就地改而未 `set`、待併之日期早於檔案既有者,四者各須一案,缺一即有對應之變異存活.
- **對拍改前與改後時,兩方不得共用同一組輸入物件**:`createFileStore` 之 `set` 於未曾 `get` 時以傳入物件本身為共用狀態,第一方之後續改動會改到第二方之輸入而出現假差異;每一方各取深層複本.

## 2026-12-29 快取內容、選項無效之條目、文件清單(帳本 R-SPAWNGATE-2、R-SAFEOPT-1 規則14、R-COOL-3、R-DOCLIST-1)

- **快取鍵不含之輸入,不得影響快取內容**:Go 用量快取之鍵只有金鑰與端點,存入者卻是套用門檻後之判定,於是同一把金鑰換門檻時得到前一次之結論.查同形之方法:列出每個快取之鍵,再問「存入之值由哪些輸入算出」,多出來之輸入即是缺口;`checkAgyStdinSupport` 之快取(結果隨 `PATH`、`PATHEXT` 而異而鍵未含)是以此法查到之同一類.
- **「次數未變」不等於「沒有改寫」**:冷卻寫入可以只換原因而不增次數,以次數變動登記待還原者會漏掉它.還原所需之前值須在每次寫入時記,且同一次呼叫內可能連續寫兩次,第二次寫入所見之「前值」已是本次所寫;此點由逐項改回時之存活者(拿掉「更新待比對之原因」)發現,原先七案皆只寫一次.
- **選項已判無效之條目,問的是「之後還有哪些分支會對外」**:原本只擋住派工,查用量仍照跑,達門檻時錯誤類別還被改掉.盤點時以「會查詢、會起子行程、會改錯誤類別、會寫冷卻」四類動作逐一找分支,比只搜 `entryErr` 完整.
- **先探測再執行者,探測與執行須用同一份環境**:探測用母行程環境而執行用呼叫端給之 `env` 時,兩者可能找到不同之執行檔,結論用錯對象.探測本身之其餘條件(工作目錄、是否經 shell)亦逐項比對.
- **文件清單之守門,正本只取「真的會回傳之字面值」**:以引號字串全收時會把屬性名(如 `'pid'`)當成錯誤類別;只取 `return`、`?`、`:` 之後者,並以刪去一項與多加一項兩種改動自測.筆數不寫進文件,改寫條件或指向匯出之清單,否則目錄一動就錯.
