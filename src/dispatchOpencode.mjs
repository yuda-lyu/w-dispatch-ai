import path from 'path'
import get from 'lodash-es/get.js'
import { omitOwn, snapOwn } from './ownObj.mjs'
import fixPaths from './fixPaths.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import strOneline from 'wsemi/src/strOneline.mjs'
import getCliArgs from './getCliArgs.mjs'
import getErrorResult from './getErrorResult.mjs'
import runExecCli, { optTruncate } from './runExecCli.mjs'
import onAttemptStart from './onAttemptStart.mjs'
import { asText, REASON_NOT_SERIALIZABLE } from './callUserFn.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { readStrOpt, readBoolOpt, readEnvOpt, readProviderOpt, readNameOpt, readTokenMaxOpt, readArgsOpt, checkConfigOpt, readMergeableConfig } from './readSafeOpt.mjs'
import readTimerMs from './readTimerMs.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import parseOpencodeEvents from './parseOpencodeEvents.mjs'
import { applyOutputTokenMax } from './outputTokenMax.mjs'
import getTrace from 'wsemi/src/getTrace.mjs'
import { addUpstream, addErrorDetail, finishOf, maskDiag, upstreamClassOf } from './failureDiag.mjs'
import { readOpencodeUpstream, UPSTREAM_MAX } from './opencodeUpstream.mjs'
import { logFlagsToAdd, printLogsOn, createLimitWatch, upstreamFromLines } from './opencodeLimit.mjs'
import execProcessKillPid from 'wsemi/src/execProcessKillPid.mjs'
import pmTimeout from 'wsemi/src/pmTimeout.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import { createDenyWatch, DOOM_LOOP } from './opencodeDeny.mjs'
import { createCompactWatch } from './opencodeCompact.mjs'
import { createContextWatch } from './opencodeContext.mjs'
import { redactResult, maskStreamCallbacks, SECRET_MIN_LEN } from './redactText.mjs'


// dispatchOpencode.mjs — 以opencode CLI呼叫AI模型
//
// 【金鑰注入(2026-08-08於本機實測確認，非讀碼推論)】
//   OPENCODE_AUTH_CONTENT環境變數會「完全覆蓋」opencode的auth.json：
//   實測帶入無效key → `Error: Invalid API key.`(code=1、訊息在stderr、stdout空)；
//   帶入真實key → 正常回應。以env傳入「不會改寫」auth.json(實測md5前後一致)，
//   屬process層級，可與同時執行的其他專案並行而互不干擾。
//   註：OPENCODE_API_KEY在auth.json已有憑證時不生效，故一律走OPENCODE_AUTH_CONTENT。
//   原始碼依據(anomalyco/opencode dev, packages/opencode/src/auth/index.ts之Auth.all):
//   `if (process.env.OPENCODE_AUTH_CONTENT) return JSON.parse(...)`, 解析成功即整份取代, 不與auth.json合併;
//   空字串為falsy、非法JSON會落回讀auth.json。auth.json位於<XDG_DATA_HOME|~/.local/share>/opencode/。
//
// 【本轉接器只驗證過opencode v1(實測至1.18.32), v2尚未支援(2026-09-22查證, 2026-09-23補④)】
//   opencode已另發布v2(2026-09-23已至2.0.15, npm套件@opencode/cli, bin另含opencode2; 文件自成一棵樹
//   https://opencode.ai/v2/docs), 官方〈Migrate from V1〉明載「OpenCode 1 and OpenCode 2 both use the opencode
//   command and are no longer installed side by side by default... the V2 curl installer replaces the V1 binary」
//   ——即升級v2會取代同名執行檔。v1之npm套件opencode-ai(1.18.32)仍為latest且未標deprecated。
//   v2仍有`opencode run`(文件列為自動化用途)與`--agent`, 但至少四處與本轉接器之假設不同, 升級前須逐一實測:
//     ① 模型旗標: v2文件一律寫`--model provider/model`, 本轉接器用`-m`(v2是否保留為別名未驗證);
//     ② provider設定形狀: v2改為`providers.<id>.package`(單數provider→providers, npm→package並加aisdk:前綴),
//        與本轉接器經OPENCODE_CONFIG_CONTENT注入之v1形狀(provider.<id>.npm)不同;
//     ③ 金鑰注入: v2憑證走/connect與新憑證庫, OPENCODE_AUTH_CONTENT是否仍被讀取未驗證;
//     ④ 權限設定形狀: v2改為單一有序`permissions`陣列, 動作亦改名(bash→shell、task→subagent、write/patch→edit),
//        providers.mjs之OC_READONLY({edit:'deny', bash:'ask'})為v1形狀, 在v2不會被認得——唯讀鎖等同失效,
//        升v2前須以金絲雀(要求寫檔, 驗未落地)重驗防寫, 不可假設仍有效。
//   故本機若升v2, 請先以單一呼叫實測上述四項再調整本檔; 條目端可先以exe指定v1執行檔路徑過渡。
//
// 【cwd須同步PWD環境變數(2026-09-23實測後新增)】opencode run決定session目錄之原始碼為
//   `const root = Filesystem.resolve(process.env.PWD ?? process.cwd())`(packages/opencode/src/cli/cmd/run.ts),
//   即「繼承來的PWD優先於子進程真實cwd」。Git Bash與Linux/macOS之shell皆會設PWD, 故呼叫端給opt.cwd而
//   父進程PWD指向他處時, opencode會在父進程目錄作業: 讀相對路徑落空(回NOTFOUND且ok:true, 靜默失敗),
//   允許寫檔時檔案落在父進程目錄(本專案曾因此於根目錄留下金絲雀孤兒檔, 當時誤判為「以git根目錄為準」)。
//   實測(cwd指向探針目錄, 父PWD=專案根): 不處理→working directory為專案根、讀MARKER.txt失敗;
//   注入PWD=cwd→正確; 帶--dir亦正確。採注入PWD: 不動命令列(與--attach等extraArgs無衝突), 語意即shell
//   於該目錄啟動程式時之環境; 且以本函數之值蓋過opt.env之PWD(呼叫端常整份展開process.env, 若讓其覆寫
//   則缺陷靜默回歸)。claude與codex以同組探針實測皆遵循spawn cwd, 不受影響, 故只在本轉接器處理。
//
// 【Zen免費層閘門與config注入(2026-09-18實測)】opencode自2026-09-17起限制免費模型只准在opencode本體內使用
//   (403 FreeTierError: free tier can only be used from within OpenCode)。CLI本身可通, 但經OPENCODE_CONFIG_CONTENT
//   注入之設定若把bash工具deny掉(permission.bash:'deny'、tools.bash:false、agent覆寫deny), 請求之工具清單
//   少了bash即被判非opencode而403; 改permission.bash:'ask'則通過, 且非互動run下ask自動拒絕, 仍為機械防寫。
//   詳見providers.mjs檔頭【Zen免費層閘門】與OC_READONLY常數。
//
// 【免費池用盡與免費層429: run不結束, 本轉接器讀到主要請求之錯誤列即樹狀終止(2026-11-15 wda156, Gitea #156; 帳本R-OCLIMIT-1)】
//   CLI行為(不經本套件直接跑原始CLI亦同, 非本轉接器所致): 免費池用盡(`Free usage limit reached`, 2026-11-03起本機與使用端多次見)與免費層429(`Rate limit exceeded`
//   之FreeUsageLimitError, 2026-09-23實測1.18.32: REST探測0.7s即回429)時, `opencode run`收到錯誤後不退出——預設stderr只有session標頭, 直到呼叫端逾時;
//   錯誤原因只在日誌列(預設寫入日誌檔; 帶--print-logs改印到stderr: `… level=ERROR … providerID=opencode … agent=build … error.error="AI_APICallError: Free usage limit reached. …"`)。
//   修前: 以TIMEOUT回報(errorType 'timeout'), 每次嘗試都耗滿timeoutMs(使用端實況: 節點逾時120分鐘, 兩個節點各空等7,202秒)。
//   現行(opt.stopOnLimit預設true):
//   ①呼叫端未給任何--print-logs形式之旗標時, 本轉接器補`--print-logs --log-level ERROR`(呼叫端已給--log-level者只補--print-logs; 已給--print-logs／--print-logs=…／--no-print-logs者一律不補),
//     置於固定旗標之後、extraArgs之前; 呼叫端不必知道這些旗標。不採「讀日誌檔」: 日誌檔為多行程共用之累積檔, 同模型並行時無從歸屬(會誤殺), stderr為本行程專屬。
//   ②逐行監看stderr(跨區塊之行於收到換行時才判; 頂層key=value解析), 主要請求之錯誤列(agent欄存在且非title——標題用小模型之附帶請求同時段常見同字樣, 其失敗不代表主要請求失敗;
//     mode欄存在時須為primary; providerID為opencode; 訂閱opencode-go只認其到頂之專屬字樣, 見下)含`Free usage limit reached`, 或modelID以`-free`結尾且含
//     `Rate limit exceeded`(按量模型之429無實例, 不判), 或providerID為opencode-go且含`OpenCode Go usage limit reached`(訂閱到頂)即發觀察事件'limit-stop' { kind, pid }(經opt.onTrace)並樹狀終止該次子行程(wsemi之execProcessKillPid, 1.9.95起——Windows: spawn taskkill /pid N /T /F, windowsHide、不經shell;
//     其他平台: spawn ps -A -o pid=,ppid=列舉後由深至淺SIGKILL, ps不可用時只對根發出; 2026-12-03 da837起, 原為本套件自寫之killProcessTree.mjs), 失敗(行程已不存在等)不外拋,
//     等終止完成後回傳(使用端實測: 判中約3.1秒、終止後3.2～4.3秒回失敗)。限制: 列舉與終止之間新生、或已脫離父子關係之行程不在樹內; 非Windows路徑本套件未於真實Linux／macOS實測。
//     判準細節見opencodeLimit.mjs檔頭。
//   ③結果: 免費池用盡 → ok:false、errorType 'quota'、failureKind 'no-credit'; 429 → errorType依既有判定(被終止之子行程為非零離開, 即'exec')、failureKind 'rate-limit';
//     皆帶failureDetail(遮蔽後之原因, 至多200字元)與errorDetail.upstream(該錯誤列之原因), error為`Exit code 1 [Free usage limit]: <stderr尾段>`／`Exit code 1 [rate limit]: …`
//     (Windows經taskkill之離開碼為1; POSIX為`Signal: SIGKILL [...]`)。該次不重試: maxRetries不再跑、暫時性重試(database is locked)不觸發(runExecCli之stopRetryIf, 見其檔頭【命中即不重試】)。
//     子行程於終止前已自行以0結束者亦回失敗(主要請求已失敗; 不等validate, error為`Exit code 0 [分類]: …`; 外審terra #1)。上游原因即觸發終止之該列。
//     訂閱(opencode-go)到頂(2026-11-16 wda158, Gitea #158; 判準見opencodeLimit.mjs檔頭【訂閱(opencode-go)到頂】) → 同免費池用盡之形狀(errorType 'quota'、failureKind 'no-credit'), error之分類詞為`[Go usage limit]`,
//     另帶limitScope 'key'(額度綁該金鑰所屬之訂閱; 免費池用盡無此欄)與字樣內可解析時之limitWindow(如'weekly')、limitResetsInMs、limitUntil(判中時刻加重置所餘, ISO字串; 重置所餘之字樣只到分鐘, 精度為分鐘級);
//     failureDetail與errorDetail.upstream內之工作區代號(網址內之wrk_…)一律遮蔽(redactText.mjs之DIAG_PATTERNS; 結果之stderr欄為子行程原始輸出之前段, 不經此工作區代號遮蔽, 同既有; 有機密值時另依下方【金鑰之不外洩】遮蔽金鑰)。
//     呼叫端判定「因額度而未完成」: r.ok === false && r.errorType === 'quota'(不必讀stderr、不必自行終止); 欲分辨免費池用盡或訂閱到頂者看limitScope是否為'key'。
//     已知限制(外審terra #2／#3): 樹狀終止失敗(taskkill回錯)時須等execCli之逾時; execCli之「樹殺後3秒仍未close即定案」路徑之後若重試, 舊行程遲到之stderr仍會進入監看(execCli之onStderr不分嘗試),
//     理論上可令新一次嘗試被誤判——兩者皆須終止失敗在先, 本機與測試皆未見, 未處理。
//   ④遞補層(dispatchAiFallback)對免費池用盡(無limitScope)之errorType 'quota'以reason 'quota'(固定視窗)冷卻並整組跳過、改派下一條目, 429走既有rate-limit冷卻, 見其檔頭【轉接器回報之額度用盡】;
//     訂閱到頂(limitScope 'key'且條目有金鑰)則走既有「該把沒額度 → 換組內下一把」之路徑(組內每把皆到頂才視同整組沒額度, quotaExhausted)。
//   ⑤對既有結果欄之影響(stderr多了ERROR級日誌列; 成功呼叫之stderr實測不變〔只有session標頭〕):
//     a. stderr欄位: 失敗時可含ERROR列(execCli之失敗結果只留前1000字元〔逾時500〕, 原樣);
//     b. error尾段與errorDetail.stderrTail: 取stderr最後300字元, 子行程自行失敗而其最後輸出為ERROR列時, 尾段會是該列(而非修前之`Error: …`行)——內容更具體, 非分類依據;
//     c. errorDetail.upstream: 日誌列印到stderr時opencode不寫入日誌檔(本機實測: 同一匿名成功呼叫, 帶旗標者opencode.log增0位元組、不帶者增17490位元組), 故改由本次嘗試之stderr ERROR列取
//        (擇一規則同日誌檔: 非title優先、其次最後一筆、provider/model相符), 不再讀日誌檔(opt.opencodeLog只管讀檔, 此時不作用); 修前之讀檔在並行時可能取到他行程之列, 改後無此問題;
//     d. errorType／failureKind: 只新增上列兩種情形, 其餘失敗之判定不變(錯誤列未判中者照舊為exec／timeout且無failureKind, 唯脈絡超限者見opencodeContext.mjs檔頭);
//     e. 呼叫端自給--log-level DEBUG／INFO等而未給--print-logs者: 該層級之日誌由日誌檔改印到stderr(該層級原樣保留)。
//   opt.stopOnLimit:false: 不補旗標、不監看、上游原因照舊讀日誌檔, 與修前逐位元相同(此時run不結束之情形仍以TIMEOUT回報)。
//   呼叫端以--print-logs=false或--no-print-logs明示關閉時無從監看, 行為同stopOnLimit:false。
//
// 【不讀auth.json之匿名呼叫: useStoredAuth:false(2026-09-17實測後新增)】
//   未注入金鑰時opencode會自動沿用auth.json之登入; 該帳號工作區若未開某免費模型(如union-alpha),
//   就回`Error: Model is disabled`, 而同一模型在「無auth.json」之機器上匿名可用——結果隨執行機器而異。
//   useStoredAuth:false時注入OPENCODE_AUTH_CONTENT='{}'(空憑證), 令本次不讀auth.json而以匿名免費存取。
//   實測(以XDG_DATA_HOME指向內含opencode金鑰之暫存auth.json): 不帶key→Model is disabled;
//   加'{}'→7.0s成功; 改注入''→仍Model is disabled(空字串無效, 故不可讓呼叫端自填); auth.json前後md5一致。
//   同時給key與provider時金鑰注入本就整份取代auth.json, 此旗標不再作用。
//   風險備忘: 原始碼Auth.set會以Auth.all()(即注入內容)為底寫回auth.json, 僅於OAuth權杖刷新等寫入時發生;
//   api型金鑰與空憑證皆無刷新, 實測未觸發。
//
// 【金鑰之不外洩(2026-11-24 tdai4b; 帳本R-REDACT-2、R-REDACT-3)】本次子進程實際收到之OPENCODE_AUTH_CONTENT(本轉接器依key與provider注入者、呼叫端以opt.env自給者, 或env未給而繼承自本行程環境者; opt.env以undefined移除者不取)
//   所含之金鑰(各層字串值, 屬性名type之字串值除外)與key本身, 於結果之stdout／stderr／error與呼叫端自給之onStdout／onStderr回調一律遮蔽(字樣***; 長度不足6者不遮):
//   結果之成功stdout(模型輸出)只遮蔽機密值本身, 失敗之stdout、stderr、error另遮蔽金鑰樣式集與內建憑證樣式(同dispatchClaude之key模式; 見redactText.mjs之redactResult);
//   回調經串流遮蔽器(maskStreamCallbacks)以列為單位收到文字(收到換行才收到該列, 結尾無換行之一段於子進程結束後補送; 跨塊跨列之金鑰整段遮到), 內部之事件流累積與限額／被拒監看仍收原文;
//   無任何機密值(未注入金鑰、環境亦無OPENCODE_AUTH_CONTENT)時完全不包, 回調與結果原樣。已知限制: validate收到未遮蔽之原始stdout; 呼叫端行程若在子進程結束前被外力終止, 最後未滿一列不落檔。
//
// 【provider與model必須配對】不同provider的金鑰不可互換：
//   實測把agnes-ai的金鑰用於opencode/...模型 → `Invalid API key`。
//   故呼叫端傳入的key／provider／model須為同一組。
//
// 【OpenCode Go(月費訂閱)——provider opencode-go(2026-11-03 da65, Gitea #65; 全貌見providers.mjs檔頭【OpenCode Go】段)】
//   同一把Console工作區金鑰(前綴oc_sk_)有兩個provider id: model `opencode/<id>`(provider opencode)走免費池或按量餘額; model `opencode-go/<id>`(provider opencode-go)走Go月費額度。
//   本轉接器不必改動即支援Go: opt.provider給 'opencode-go' 時依上段注入 OPENCODE_AUTH_CONTENT={"opencode-go":{type:'api',key}}(以opt.provider為鍵), model給 'opencode-go/<id>';
//   key／provider／model仍須為同一組(見下【provider與model必須配對】)。Go走opencode CLI本身(官方支援之客戶端, 自帶x-opencode-session標頭);
//   直打Go之REST基底須自帶該標頭(缺則400 MissingSessionID), 故本套件只收CLI類Go條目(providers.mjs之ocgo:)。
//   錯誤字樣對照〔本機實測 2026-11-03, opencode 1.19.5〕:
//     未訂閱Go之金鑰 → stderr「Upstream request failed: An active OpenCode Go subscription is required to use Go models.」, opencode內部重試約77秒才exit 1(errorType 'exec');
//     id不在Go型錄 → 「ProviderModelNotFoundError: Model not found: opencode-go/<id>.」, 約1.7秒即exit 1;
//     「Free usage limit reached…subscribe to OpenCode Go to keep going」＝ provider opencode之免費池用盡, 不影響opencode-go/之模型(同一分鐘內opencode-go/beam-free 6.1s成功); 此時run不結束,
//     本轉接器讀到該錯誤列(providerID=opencode、主要請求)即樹狀終止並回errorType 'quota'(見上【免費池用盡與免費層429】; 2026-11-15起, 修前以TIMEOUT回報)。
//   〔issue #65提出端自述, 本機未重現〕隱私開關未開: 「This Go model requires Global regions. Select Global in your workspace's Privacy settings to use it.」(DeepSeek)、
//     「This Go model trains on request data. Allow paid endpoints that train on request data in your workspace's Privacy settings to use it.」(Muse／Iceman Contributor);
//     付費id錯用opencode/前綴 → 「Upstream request failed: Model access is disabled」; 以OPENCODE_CONFIG_CONTENT補定義Go專屬id後 → 「Model is unavailable」。
//   〔2026-11-16 使用端以真實CLI實測, 見opencodeLimit.mjs檔頭【訂閱(opencode-go)到頂】〕Go額度到頂(週視窗100%)時run同樣不結束、不重試、不再輸出, 錯誤列為
//     「AI_APICallError: OpenCode Go usage limit reached (weekly, resets in 5h 3m). To keep going now, turn on Extra Usage or upgrade to Go Plus at …」(providerID=opencode-go、agent=build)。
//     本轉接器讀到該列即樹狀終止並回errorType 'quota'、failureKind 'no-credit', 另帶limitScope 'key'與可解析時之limitWindow、limitResetsInMs、limitUntil(見上【免費池用盡與免費層429】③)。
//     用量端點(opencodeGoUsage, src/opencodeGoUsage.mjs; 該端點已載於官方Go頁〈Usage〉節, 「到頂之同一秒即回limited」為同次本機實測)於到頂之同一秒即回limited(同次實測), 故派前之檢查(經dispatchAiFallback時預設由quotaGate〔src/goQuotaGate.mjs〕
//     於用量≥95%或被限時略過該把金鑰)於快取(cacheMs預設60秒)過期且查詢成功時可擋住「已到頂」者(查詢失敗一律不擋), 本項處理的是「呼叫中途才到頂」者與閘門未擋住者。其他視窗(5小時、月)到頂之字樣無實例: 判準只認`OpenCode Go usage limit reached`, 不以視窗名為判準;
//     opencode-go之429與免費池字樣仍不判(不臆測)。呼叫端仍宜以timeoutMs封頂。
//
// 【spawnGate: 機器級守門(預設啟用, 2026-11-04 Gitea #67)】每次spawn前查機器上opencode.exe行程數(預設上限 max(1, 核心數-1))與RAM(已用>0.85)、CPU(>0.90), 達上限即等(每10秒再查, 等逾10分鐘放行), 計數或取樣失敗亦放行;
//   等待不計入timeoutMs; spawnGate:false關閉; 預設只守exe為真的opencode(假CLI與包裝腳本不守, 明給spawnGate才守); 詳見cliSpawnGate.mjs檔頭(含opencode.exe單次占約1.1核心之實測、成本量測、跨行程預約票)。
//   實際呼叫由runExecCli統一處理(四家共用), 本轉接器只傳spawnGateKind: 'opencode'。
//   另有放行最小間隔minGapMs(預設1500ms, 同行程併發呼叫之放行至少相隔此時距, 避免多個實例同瞬間啟動而搶本機資料庫; false關閉)與暫時性錯誤重試(失敗訊息含`database is locked`、非逾時且耗時<15秒者多重試一次,
//   不佔maxRetries次數、重試前再過守門、attempts照實累計, 見runExecCli.mjs檔頭【暫時性錯誤重試】; 2026-11-05 Gitea #85)。
//   隱私前提: Go繼承工作區Settings›Privacy——預設擋「以請求資料訓練之付費端點」且地區限歐美; DeepSeek須選Global、Muse／Iceman Contributor須開train-on-data開關; 該兩條官方載明會以請求資料訓練(原文見providers.mjs各條目註解), 可送何種資料由使用端自行決定, 本套件不代為取捨。
//
// 【單次回應輸出上限: 預設注入OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX(2026-11-04 da78, Gitea #78; 規則細節與證據見outputTokenMax.mjs檔頭、帳本R-OCGO-4)】
//   opencode以min(型錄limit.output, 環境變數或預設32000)為請求之max_tokens——「32,000」是CLI端預設而非閘道限制(假OpenAI相容服務攔截請求實測)。
//   推理模型之reasoning與output共用此額度: 長提示詞配高檔位(--variant high)時reasoning可把32000吃光, 正文為空或被截,
//   而CLI回ok:true、stdout空、離開碼0、stderr僅標頭、opencode日誌無ERROR(Go模型glm-5.3-flash實測: 3萬字元提示詞, high, 預設上限 → finish=length、reasoning恰32000、output 0)。
//   本轉接器預設把上限調為DEFAULT_OUTPUT_TOKEN_MAX(見outputTokenMax.mjs); opt.outputTokenMax可覆寫; 呼叫端環境(opt.env或process.env)已設有效值者原樣保留。
//
// 【截斷偵測(opt.detectTruncation, 預設false; 2026-11-04 da78)】預設格式下回應「為何結束」不可見; `--format json`事件流之step_finish事件帶終止原因(reason)與token。
//   detectTruncation:true時本轉接器加`--format json`, 解析事件流後把stdout/stderr還原為預設格式(逐案比對與預設路徑之stdout逐位元相同; stderr不含`> agent · model`標頭與工具進度行,
//   錯誤事件還原為`Error: 訊息`), 並於最後一步之reason為length時回報截斷: 失敗(errorType 'incomplete', error以INCOMPLETE_RESPONSE開頭, 結果帶truncated:true、finishReason、tokens),
//   與REST轉接器同一規則(checkTruncation.mjs); 確定性截斷不驗證、不重試(runExecCli), dispatchAiFallback依truncated旗標整組跳過、換下一個條目。
//   opt.acceptTruncated:true可放行length且有可見輸出之結果(標truncated:true)。未開detectTruncation者行為與修前逐位元相同(預設格式、不判截斷)。
//   呼叫端自給`--format json`(extraArgs)者視為要原始事件: stdout不改寫, 但仍判截斷並加欄位。
//
// 【脈絡壓縮之旗標(結果之compacted; 2026-12-31; 標示、證據與已知限制見opencodeCompact.mjs檔頭, 帳本R-OCCOMPACT-1)】工作階段逼近脈絡上限時opencode自動把前文壓成摘要再續跑, 離開碼與成敗判定皆不變。
//   有事件流可讀時(detectTruncation為true, 或呼叫端自給`--format json`)見到壓縮之標示者, 結果加compacted: true(成功與失敗皆加; 重試時只看最後一次嘗試); 沒有見到者不加此欄, 其他欄位不受影響。
//   預設輸出格式沒有事件流, 壓縮過亦不加, 本轉接器不為此加旗標或多起行程: 要此旗標者開detectTruncation。
//   compacted: true只表示中途發生過壓縮: 答案可能在壓縮之前已寫完, 亦可能依摘要寫成; stdout會含摘要文字(如「## Objective…」)與opencode之續跑訊息, 呼叫端應重驗內容或縮小任務重派。
//
// 【失敗原因帶回與日誌對時擷取(opt.opencodeLog, 2026-11-08 da110, Gitea #110)】失敗(離開碼非零、逾時)時error帶stderr尾段並加errorDetail(共用邏輯在runExecCli.mjs／failureDiag.mjs);
//   opencode另在失敗後讀其日誌檔一次, 取失敗時刻±60秒內providerID／modelID相符之ERROR行的原因附入errorDetail.upstream並把簡短分類放進error文字(實查日誌格式與位置見opencodeUpstream.mjs檔頭)。
//   (2026-11-15 wda156)日誌列印到stderr者(預設補--print-logs, 見上【免費池用盡與免費層429】⑤c)改由本次嘗試之stderr ERROR列取, 不讀日誌檔; 讀日誌檔只在stopOnLimit:false或呼叫端明示關閉--print-logs時。
//   本機實查(opencode 1.19.5): 不存在之model令run離開碼1, stderr為帶ANSI色碼之`Error: {pretty JSON UnknownError「Unexpected server error. Check server logs for details.」, ref}`——通稱字樣, 真因只在日誌;
//   detectTruncation(--format json)時錯誤改為stdout之error事件, stderr空, 本轉接器還原為`Error: 訊息`後交runExecCli取尾段(reshapeResult以diagStderr／diagStdout傳遞, runExecCli取用後移除)。
//   另: 成功結果之finish取自事件流最後一步之終止原因(僅detectTruncation為true時可得, 否則由runExecCli補'unknown')。
//
// 【第三方provider須另給config(2026-08-09於本機實測確認)】
//   opencode僅內建自家provider，第三方(例如agnes-ai)未定義於設定檔時，
//   只注入金鑰仍無法使用：實測`opencode models`不列出該provider之模型，
//   直接指定模型則回`UnknownError／Unexpected server error`。
//   OPENCODE_CONFIG_CONTENT環境變數可逐次注入設定內容，補上provider定義後
//   `opencode models`即列出agnes-ai/agnes-2.0-flash且可正常對話，
//   與OPENCODE_AUTH_CONTENT同為process層級，不改寫使用者設定檔。


//預設值
let DEFAULT_EXE = 'opencode'
let DEFAULT_AGENT = 'build'


//本轉接器自用之設定鍵, 其餘鍵一律原樣轉傳execCli(acceptTruncated由runExecCli讀取, 見其檔頭; reshapeResult為本轉接器內部傳給runExecCli之接縫, 呼叫端給的一律剔除)
let OWN_KEYS = ['exe', 'model', 'key', 'provider', 'useStoredAuth', 'agent', 'config', 'extraArgs', 'input', 'env', 'outputTokenMax', 'detectTruncation', 'reshapeResult', 'opencodeLog', 'diagSecrets', 'stopOnLimit', 'stopRetryIf', 'continueLoopOnDeny']


//免費池用盡／免費層429判中時之failureDetail上限(字元), 同failureKind.mjs之detail慣例
let LIMIT_DETAIL_MAX = 200

//DENIED_RULE_MAX, deniedRule之樣式含換行者(簽章跨多行, 見opencodeDeny.mjs檔頭)折成單行後之字元上限(同單行簽章之上限); 單行者原樣
let DENIED_RULE_MAX = 4000


//等待樹狀終止完成之上限(毫秒): wsemi之execProcessKillPid對taskkill不設逾時(POSIX之ps另有15秒逾時), 此為等待之上限(終止本身於背景照常進行)
let KILL_WAIT_MS = 20000


//accumulate上限(字元), 偵測截斷時累積子進程stdout全文以供解析, 超出部分不再累積
let ACC_MAX = 32 * 1024 * 1024


/**
 * 取本次子進程實際收到之OPENCODE_AUTH_CONTENT所含之機密值(連同key)，供遮蔽結果與回調之用
 *
 * 來源：key參數；env(本轉接器注入之或呼叫端以opt.env自給者，名稱不分大小寫；env未給該變數時為本行程環境所繼承者)之OPENCODE_AUTH_CONTENT(JSON)內各層字串值(屬性名type者除外)；
 * 無法解析為JSON者只取key。長度下限6由遮罩入口(redactText.mjs)過濾
 *
 * @param {Object} env 輸入交子進程之環境物件
 * @param {String} key 輸入key參數(無則null)
 * @returns {Array} 回傳不重複之機密值字串陣列，皆無為空陣列
 * @example
 *
 * console.log(authSecretsOf({ OPENCODE_AUTH_CONTENT: '{"opencode":{"type":"api","key":"sk-secret-1"}}' }, null))
 * // => [ 'sk-secret-1' ]
 *
 */
function authSecretsOf(env, key) {
    let list = new Set()
    if (isestr(key)) {
        list.add(key)
    }
    //遮蔽用途: 大小寫不同之同名變數全部收(子行程只取其一, 但各值皆為機密)
    let nks = Object.keys(env).filter((k) => k.toUpperCase() === 'OPENCODE_AUTH_CONTENT')
    let contents = nks.length === 0 ? [process.env.OPENCODE_AUTH_CONTENT] : nks.map((k) => env[k])
    for (let content of contents.filter((v) => isestr(v))) {
        let walk = (v, depth) => {
            if (depth > 6 || v === null) {
                return
            }
            if (isstr(v)) {
                if (v.length >= SECRET_MIN_LEN) { //過短者(如帳號簡稱)不收: 同時供failureDiag.maskDiag(不設長度下限)作診斷尾段遮蔽, 收了會把一般文字誤遮
                    list.add(v)
                }
            }
            else if (typeof v === 'object') {
                for (let [k, x] of Object.entries(v)) {
                    if (!(k === 'type' && isstr(x))) { //type為憑證種類(如'api'、'oauth'), 非機密值; 其值為物件者(provider名稱恰為type)仍須走訪
                        walk(x, depth + 1)
                    }
                }
            }
        }
        try {
            walk(JSON.parse(content), 0)
        }
        catch {}
    }
    return [...list]
}


/**
 * 由命令列旗標陣列取`--format`之值(支援`--format json`與`--format=json`，取最後一個)
 *
 * @param {Array} args 輸入旗標字串陣列
 * @returns {String} 回傳旗標值字串，未給為空字串
 */
function getFormatArg(args) {
    let fmt = ''
    for (let i = 0; i < args.length; i++) {
        let a = args[i]
        if (a === '--format' && i + 1 < args.length) {
            fmt = args[i + 1]
        }
        else if (a.startsWith('--format=')) {
            fmt = a.slice(9)
        }
    }
    return fmt
}


/**
 * 以opencode CLI呼叫AI模型
 *
 * 特點：
 * prompt一律走stdin而非位置參數，因摘要內文可達數萬字，當命令列參數會spawn ENAMETOOLONG，
 * 而opencode run未帶位置message時即從stdin讀取；
 * 同時給予key與provider時，以OPENCODE_AUTH_CONTENT環境變數逐次注入金鑰(結果之stdout／stderr／error與onStdout／onStderr回調遮蔽該金鑰，字樣***，回調以列為單位，見檔頭【金鑰之不外洩】)，
 * 該注入僅作用於當次子進程且不改寫auth.json，故可多把金鑰輪替並與其他程序並行；
 * 未給key或provider時沿用CLI既有登入狀態(auth.json)，useStoredAuth為false則改以匿名存取；
 * 使用opencode未內建之第三方provider時，須另以config給予其provider定義；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，一律以stdin傳入子進程
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} [opt.exe='opencode'] 輸入opencode執行檔名稱或絕對路徑字串，給予名稱時由execCli自系統PATH解析(.cmd/.bat只給檔名時依cmd.exe語意先搜cwd再搜PATH，cwd不可信時請給絕對路徑)，未給(undefined、null)用'opencode'，給了而非非空字串(含'')以params回報、不起子進程(不退回預設；排程第553項)
 * @param {String} [opt.model=''] 輸入模型ID字串，例如'opencode/deepseek-v4.1-flash-free'，預設''代表不帶`-m`旗標；未給(undefined、null、'')才不帶旗標，給了而非原始非空字串(數字、物件等)以params回報、不起子進程(不改用CLI預設模型；影響計費之opt，帳本R-SAFEOPT-1規則11)
 * @param {String} [opt.key=''] 輸入該provider之API key字串，須與provider同時給予才會注入，未給(undefined、null、'')代表沿用CLI既有登入狀態；給了非字串之值回params且不起子進程(帳本R-KEYOPT-1)
 * @param {String} [opt.provider=''] 輸入key所屬provider名稱字串，須與key同時給予才會注入，且須與model為同一組，預設''；未給(undefined、null、'')維持沿用auth.json；key有效而provider給了非字串(數字、布林、物件、陣列等)者以params回報、不起子進程(不悄悄不注入key而改用auth.json既有登入)，未給key者不判
 * @param {Boolean} [opt.useStoredAuth=true] 輸入未注入金鑰時是否沿用本機auth.json之登入布林值，false代表注入空憑證令本次以匿名存取(適用opencode之免費模型，避免結果隨本機登入帳號而異)；已同時給key與provider時不作用，預設true；給了而非布林(如'false'、0)者以params回報、不起子進程(不視為true沿用登入)
 * @param {Object|String} [opt.config=null] 輸入opencode設定內容物件或其JSON字串，將以OPENCODE_CONFIG_CONTENT逐次注入，供補上第三方provider之定義，預設null代表沿用使用者既有設定檔；未給(undefined、null)與''沿用既有設定，給了而非字串亦非一般物件(數字、布林、陣列、Map、函數、包裝物件等)以params回報、不起子進程(不悄悄沿用既有設定；既有設定內可載model與provider之預設，帳本R-SAFEOPT-1規則11)；不可讀(已撤銷之Proxy等)或不可序列化(BigInt、循環參照)者亦以params回報
 * @param {String} [opt.agent='build'] 輸入opencode代理名稱字串，預設'build'
 * @param {Array} [opt.extraArgs=[]] 輸入額外命令列旗標字串陣列，將接於固定旗標之後，預設[]；未給(undefined、null)為無，給了而非字串陣列(字串、數字、物件，或含非字串元素)以params回報、不起子進程(不略過；影響安全之opt，帳本R-SAFEOPT-1規則13)
 * @param {Object} [opt.env=undefined] 輸入本次調用額外注入之環境變數物件，同時給予key與provider時會再併入OPENCODE_AUTH_CONTENT，預設undefined；給了而非物件(字串、數字、陣列等)或不可讀者以params回報、不起子進程(不視為未給)；各變數之值須為字串(undefined代表移除該變數，合法；null、數字、布林、物件等以params回報，不轉成字面字串'null'、'123'等交子進程；帳本R-SAFEOPT-1規則11)
 * @param {Number|String} [opt.outputTokenMax=128000] 輸入單次回應輸出上限(token)正整數(數字或數字字串)，注入子進程環境OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX(reasoning與output合計，實際上限取此值與模型型錄limit.output之較小者；opencode自身預設32000)；給了有效值即蓋過呼叫端環境；未給(undefined、null)時，呼叫端環境(opt.env或process.env)已設有效值者原樣保留，否則用套件預設128000；給了而無效(0、負數、小數、非數字、''、Infinity、布林等)以params回報、不起子進程(不悄悄改用預設而使輸出上限與計費改變；帳本R-SAFEOPT-1規則11)；調高會使可用輸入約減少同量，見outputTokenMax.mjs檔頭，預設128000
 * @param {Boolean} [opt.continueLoopOnDeny=false] 輸入是否把`experimental.continue_loop_on_deny: true`併入注入之config布林值(排程第454項)，true代表`ask`權限被自動拒絕時只把錯誤交回模型、工作階段續跑(權限規則不變)，非true視為未給；預設false(不開)：被拒即結束者由本轉接器回errorType 'denied'(見檔頭【ask被自動拒絕】)。唯讀條目(edit deny、bash ask)不建議加：被鎖擋下之回覆會變成「看似成功」而遞補鏈不換家。config為JSON字串時須可解析為物件(否則以params回報)，其`experimental`下之其他鍵保留
 * @param {Boolean} [opt.detectTruncation=false] 輸入是否偵測輸出被上限截斷布林值，true代表改用`--format json`事件流並還原輸出，最後一步終止原因為length時回報失敗(errorType 'incomplete'、truncated:true、finishReason、tokens)且不重試，見檔頭【截斷偵測】；開啟後亦判得出任務中途之脈絡壓縮(結果加compacted: true，不影響成敗，見檔頭【脈絡壓縮之旗標】)，預設false代表不偵測(行為同修前)
 * @param {Boolean} [opt.acceptTruncated=false] 輸入是否接受被截斷(finish為length)但有可見輸出之結果布林值，true代表放行(照常交validate)並標truncated:true，僅detectTruncation為true時有作用，預設false
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將強制關閉子進程及其子孫程序，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String} [opt.cwd=process.cwd()] 輸入子進程工作目錄字串，未給(undefined、null)用process.cwd()，給了而非非空字串(含'')以params回報、不起子進程(排程第553項)；其絕對路徑並同步注入環境變數PWD(opencode以繼承之PWD優先於真實cwd決定session目錄，見檔頭)，呼叫端env內之PWD會被覆寫
 * @param {String|Function} [opt.validate=undefined] 輸入stdout驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與子進程共用該次嘗試之timeoutMs)，拋錯或reject視同驗證失敗(OUTPUT_VALIDATION_FAILED，stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，durationMs含驗證時間，預設undefined代表不驗證
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，預設0；另有不佔此次數之暫時性錯誤重試(失敗訊息含`database is locked`、非逾時且耗時<15秒者多重試一次，每次呼叫至多一次，attempts照實累計)
 * @param {Boolean|Object} [opt.spawnGate=undefined] 輸入spawn前之機器級守門設定：未給為預設(opencode預設啟用：機器上opencode.exe數達max(1, 核心數-1)、RAM已用>0.85或CPU>0.90即等，每10秒再查，等逾10分鐘或計數取樣失敗即放行；且只守exe為真的opencode)，false關閉，true取預設且不受exe比對限制，物件可覆寫maxCli、ramUsedMax、cpuMax、minGapMs(放行最小間隔，預設1500毫秒，false關閉)、pollMs、gateWaitMaxMs等；等待不計入timeoutMs，見cliSpawnGate.mjs檔頭，預設undefined
 * @param {Boolean} [opt.stopOnLimit=true] 輸入是否於主要請求之免費池用盡(`Free usage limit reached`)、免費層429(`Rate limit exceeded`)或訂閱(opencode-go)到頂(`OpenCode Go usage limit reached`)時樹狀終止子行程布林值(opencode此時run不結束，見檔頭【免費池用盡與免費層429】)，true代表呼叫端未給`--print-logs`類旗標時自動補`--print-logs --log-level ERROR`(已給者不重複、不覆寫)並逐行監看stderr，讀到agent非title之該類錯誤列(免費池用盡與429為providerID opencode，訂閱到頂為providerID opencode-go)即發觀察事件'limit-stop'並終止，回errorType 'quota'(免費池用盡或訂閱到頂，failureKind 'no-credit'；訂閱到頂另帶limitScope 'key'與可解析時之limitWindow、limitResetsInMs、limitUntil)或failureKind 'rate-limit'(429)，該次不重試；false代表不補旗標、不監看(同修前，以逾時回報)，預設true
 * @param {Function} [opt.onTrace=null] 輸入觀察回調函數(同wsemi execCli之onTrace：同步呼叫、事件為凍結物件、拋錯與回傳值皆忽略)，除execCli之事件與runExecCli之'transient-retry'外，本轉接器另發'limit-stop'事件{ kind('quota'或'rate-limit'), pid(該次子行程pid，無則null) }——stopOnLimit為true且判中主要請求之免費池用盡、免費層429或訂閱到頂錯誤列、即將樹狀終止該次子行程時，每次嘗試至多一則，預設null
 * @param {String|Boolean} [opt.opencodeLog=undefined] 輸入opencode日誌檔路徑字串(覆寫預設)或false(不讀)，失敗(離開碼非零、訊號結束、逾時)時才讀一次；日誌列印到stderr者(stopOnLimit預設true時)不讀日誌檔、改取本次stderr之ERROR列(opencode此時不寫入日誌檔)，本選項不作用(檔尾至多2MiB)，取失敗時刻前後各60秒內providerID／modelID與model(須為`provider/model`形式)相符之level=ERROR行的原因，遮蔽後附入errorDetail.upstream並把簡短分類放進error文字(如`Exit code 1 [overloaded]: …`)；找不到、檔案不存在或不可讀皆略過、不影響成敗、不拋錯；預設undefined代表依平台推得`<XDG_DATA_HOME(opt.env優先於process.env)或~/.local/share>/opencode/log/opencode.log`(找不到時退用同資料夾最新之*.log)，見opencodeUpstream.mjs檔頭
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(標準輸出字串)、stderr(標準錯誤字串，自訂validate拋錯時前綴'validate threw: 訊息')、code(離開碼，子進程未能啟動時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，子進程未能啟動為'spawn'，一覽見getErrorType.mjs檔頭)、durationMs(耗時毫秒)、pid(子進程pid，未能啟動時為undefined)、attempts(實際嘗試次數)；detectTruncation為true且最後一步被輸出上限截斷時另帶truncated(true)、finishReason('length')、tokens(最後一步之token用量物件{ total, input, output, reasoning, cache })，未截斷者不加此三欄；有事件流可讀(detectTruncation為true，或extraArgs自給`--format json`)且opencode於任務中途自動壓縮過脈絡時另帶compacted(true；成功與失敗皆同，不影響其他欄位)，沒有壓縮或沒有事件流者不加此欄，見檔頭【脈絡壓縮之旗標】；失敗(離開碼非零、訊號結束、逾時)時error為`Exit code N[ [分類]]: <stderr尾段>`(尾段至多300字元，已遮蔽金鑰權杖；stderr空時Exit code退用stdout尾段)並另帶errorDetail({ exitCode(數字或null), stderrTail, stdoutTail(僅stdout非空), upstream(僅日誌擷取到時) })；成功時另帶finish(終止原因簡值：detectTruncation為true時取最後一步之終止原因，如'stop'、'length'，否則'unknown')與outputChars(stdout字元數)；incomplete(截斷)失敗結果不加errorDetail、finish、outputChars；stopOnLimit為true且主要請求遇免費池用盡或訂閱(opencode-go)到頂時errorType為'quota'並帶failureKind('no-credit')與failureDetail(遮蔽後之原因；工作區代號亦遮蔽)，訂閱到頂者另帶limitScope('key')與字樣可解析時之limitWindow(如'weekly')、limitResetsInMs、limitUntil(判中時刻加重置所餘之ISO字串)，遇免費層429時帶failureKind('rate-limit')與failureDetail(errorType依既有判定)，三者error皆含分類(如`Exit code 1 [Free usage limit]: …`、`[Go usage limit]`)且errorDetail帶upstream；提示詞逾模型脈絡而被伺服器拒收(離開碼非0)時errorType維持'exec'並帶failureKind('context-too-long')與failureDetail(遮蔽後之錯誤訊息，至多200字元)，判準見opencodeContext.mjs檔頭；本函數不會reject
 * @example
 * //need opencode cli in system PATH
 *
 * import dispatchOpencode from './src/dispatchOpencode.mjs'
 *
 * let test = async () => {
 *
 *     //沿用CLI既有登入狀態(auth.json)
 *     let r1 = await dispatchOpencode('請只回覆兩個字：完成', { model: 'opencode/deepseek-v4.1-flash-free' })
 *     console.log(r1.ok, r1.stdout.includes('完成'))
 *     // => true true
 *
 *     //不沿用本機登入之匿名存取(opencode自家免費模型建議如此, 見檔頭【Zen免費層閘門】)
 *     let r2 = await dispatchOpencode('請只回覆兩個字：完成', {
 *         model: 'opencode/deepseek-v4.1-flash-free',
 *         useStoredAuth: false,
 *     })
 *     console.log(r2.ok)
 *     // => true
 *
 *     //opencode未內建之第三方provider, 須另以config給予其定義
 *     let r3 = await dispatchOpencode('請只回覆兩個字：完成', {
 *         model: 'agnes-ai/agnes-2.0-flash',
 *         provider: 'agnes-ai',
 *         key: 'sk-xxxxxx',
 *         config: {
 *             provider: {
 *                 'agnes-ai': {
 *                     npm: '@ai-sdk/openai-compatible',
 *                     name: 'Agnes',
 *                     options: { baseURL: 'https://apihub.agnes-ai.com/v1' },
 *                     models: { 'agnes-2.0-flash': { name: 'Agnes 2.0 Flash' } },
 *                 },
 *             },
 *         },
 *     })
 *     console.log(r3.ok)
 *     // => true
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchOpencode(prompt, opt = {}) {

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return getErrorResult('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不起子行程(訊息不回顯其值);
    //其後之get與omit只見此自有鍵之快照(原型鏈上之exe、key、env、config等不再被讀到; 未列名而轉傳execCli之鍵亦取自有鍵, getter拋錯者同以params回報)
    let ro = readOwnOpt('w-dispatch-ai dispatchOpencode', opt, OWN_KEYS, [], { all: true })
    if (ro.err !== '') {
        return getErrorResult(ro.err)
    }
    opt = fixPaths(ro.o) //相對路徑於呼叫當時定案(帳本R-LATEPATH-1): opencodeLog於執行結束後才讀, cwd須與下方之PWD為同一處

    //exe、cwd為影響執行與安全之純量opt: 未給(undefined、null)用預設('opencode'、process.cwd()), 給了而無效即以params回報、不起子行程(帳本R-SAFEOPT-1; dspec §11, 不退回預設)
    //exe, 由execCli自系統PATH解析實體路徑
    let rexe = readStrOpt(get(opt, 'exe', null), 'exe')
    if (rexe.err !== '') {
        return getErrorResult(rexe.err)
    }
    let exe = rexe.value === null ? DEFAULT_EXE : rexe.value

    //cwd(原樣留在optCli轉傳execCli): 修前非字串由execCli退回process.cwd()(在別的目錄動手)
    let rcwd = readStrOpt(get(opt, 'cwd', null), 'cwd')
    if (rcwd.err !== '') {
        return getErrorResult(rcwd.err)
    }

    //model為影響計費之opt: 未給(undefined、null、'')不帶`-m`旗標由CLI自行決定使用模型; 給了而無效(非原始非空字串)以params回報、不起子行程——
    //修前無效時整段`-m`旗標悄悄不出現而改用CLI預設模型(帳本R-SAFEOPT-1規則11; dspec §11〈影響下單數量或金額之opt視同安全相關opt〉)
    let rmodel = readNameOpt(get(opt, 'model', null), 'model')
    if (rmodel.err !== '') {
        return getErrorResult(rmodel.err)
    }
    let model = rmodel.value

    //outputTokenMax為影響計費之opt(單次回應輸出上限): 未給(undefined、null)用呼叫端環境之有效值或套件預設; 給了而無效(非正整數、0、負數、小數、''、Infinity、布林、包裝物件等)以params回報、不起子行程——
    //修前無效時悄悄改用預設128000或呼叫端環境(輸出上限與計費隨之改變; 規則11); 回傳值為有效之正整數(檢查之值即使用之值, K4)
    let rtok = readTokenMaxOpt(get(opt, 'outputTokenMax', null), 'outputTokenMax')
    if (rtok.err !== '') {
        return getErrorResult(rtok.err)
    }

    //agent, 無效回退預設'build'
    let agent = get(opt, 'agent', null)
    if (!isestr(agent)) {
        agent = DEFAULT_AGENT
    }

    //extraArgs(可載權限、工具、設定檔、強度等旗標): 未給(undefined、null)為無; 給了而非字串陣列以params回報、不起子行程(修前非陣列或非字串元素被略過, 所要之限制旗標悄悄不見; 規則13)
    let rargs = readArgsOpt(get(opt, 'extraArgs', null), 'extraArgs')
    if (rargs.err !== '') {
        return getErrorResult(rargs.err)
    }
    let extraArgs = rargs.args

    //截斷偵測(detectTruncation, 預設false): 預設格式下終止原因不可見, 須改用`--format json`事件流(見parseOpencodeEvents.mjs檔頭);
    //呼叫端未自給--format時由本轉接器加上並把輸出還原為預設格式(rewrite); 呼叫端自給json者視為要原始事件, 不改寫輸出只加判定欄位; 自給其他格式者無從偵測
    let detectTruncation = get(opt, 'detectTruncation', null) === true
    let fmtUser = getFormatArg(getCliArgs(extraArgs))
    let rewrite = detectTruncation && fmtUser === ''
    let detect = rewrite || (detectTruncation && fmtUser === 'json')

    //免費池用盡／免費層429即終止(stopOnLimit, 預設true; 見檔頭【免費池用盡與免費層429】): 呼叫端未給之日誌旗標由本轉接器補上(已給者不重複、不覆寫), 令ERROR列印到本行程之stderr;
    //false則不補旗標、不監看(與修前逐位元相同)
    let stopOn = get(opt, 'stopOnLimit', null) !== false
    let logArgs = stopOn ? logFlagsToAdd(getCliArgs(extraArgs)) : []

    //args
    let args = getCliArgs(
        'run',
        ['--agent', agent],
        isestr(model) ? ['-m', model] : [],
        rewrite ? ['--format', 'json'] : [],
        logArgs,
        extraArgs,
    )

    //日誌列實際印到stderr(呼叫端以--print-logs=false或--no-print-logs明示關閉者否): 才監看stderr, 且失敗時之上游原因改由stderr之ERROR列取(此時日誌檔不寫入本行程之列)
    let logsOnStderr = stopOn && printLogsOn(args)

    //env, 給了而非物件(字串、數字、陣列等)或不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 不reject(帳本R-SAFEOPT-1規則10: 與另三家經runExecCli同一判定readEnvOpt, 不視為未給而令子行程悄悄繼承process.env);
    //可讀者取物化之淺層副本(只讀一次); 未給(undefined、null)回退undefined代表不覆寫任何變數
    let renv = readEnvOpt(get(opt, 'env', null), 'env')
    if (renv.err !== '') {
        return getErrorResult(renv.err)
    }
    let env = renv.env === null ? undefined : renv.env

    //config有效才注入, 否則沿用使用者既有設定檔, 物件則序列化為JSON字串;
    //不可序列化(BigInt、循環參照、toJSON或getter拋錯)或不可判型(已撤銷之Proxy)以錯誤結果物件回報, 不reject(呼叫無法開始, 與金鑰無關故為params)
    let config = get(opt, 'config', null)

    //config給了而無效以params回報、不起子行程(帳本R-SAFEOPT-1規則11, tdai2b): 未給(undefined、null)、原始字串(含'')、可讀之一般物件才有效;
    //數字、布林、陣列、Map、函數、包裝物件等修前被略過而沿用使用者既有設定檔(其內可載model、provider之預設, 計費路徑隨之改變)。
    //可讀性先經探針(帳本R-USERFN-4): isobj對已撤銷之Proxy不再拋錯而回false, 會使不可讀之config被靜默當成未給;不可讀者之訊息同修前('config is not JSON-serializable: …')
    let cerr = checkConfigOpt(config, 'config')
    if (cerr !== '') {
        return getErrorResult(cerr)
    }
    //continueLoopOnDeny(排程第454項): 恰為true才把experimental.continue_loop_on_deny:true併入config(物件或JSON字串; 未給config則單獨注入); 其餘視為未給
    let contDeny = get(opt, 'continueLoopOnDeny', null) === true
    try {
        if (contDeny) {
            let { base, err } = readMergeableConfig(config) //判定與遞補層同源(readSafeOpt.mjs)
            if (err !== '') {
                return getErrorResult(err)
            }
            let exp = isobj(base.experimental) ? base.experimental : {}
            config = JSON.stringify({ ...base, experimental: { ...exp, continue_loop_on_deny: true } })
        }
        else if (isobj(config)) {
            config = JSON.stringify(config)
        }
    }
    catch {
        return getErrorResult(`config is not JSON-serializable: ${REASON_NOT_SERIALIZABLE}`) //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項; JSON.parse之錯誤訊息亦會夾帶片段)
    }
    if (isestr(config)) {
        env = {
            ...env,
            OPENCODE_CONFIG_CONTENT: config,
        }
    }

    //key與provider皆有效才注入, 否則沿用auth.json既有登入狀態(單金鑰時即為原有行為);
    //useStoredAuth為false且未注入金鑰時, 注入'{}'令opencode本次不讀auth.json(匿名, 見檔頭)
    //key給了而無效(非字串)以params回報、不起子進程: 不靜默改沿用auth.json既有登入狀態(帳本R-KEYOPT-1); 未給(undefined、null、'')照舊
    let rkey = readKey(get(opt, 'key', null))
    if (rkey.err !== '') {
        return getErrorResult(rkey.err)
    }
    let key = rkey.key === '' ? null : rkey.key

    //provider給了而無效(非原始非空字串; 未給與''維持現狀)且key有效: 以params回報、不起子進程——provider無效則key不被注入, 悄悄改用auth.json既有登入(計費路徑改變, 同R-KEYOPT-1); 未給key者不影響計費路徑, 維持現狀(帳本R-SAFEOPT-1規則9)
    let rprov = readProviderOpt(get(opt, 'provider', null), isestr(key))
    if (rprov.err !== '') {
        return getErrorResult(rprov.err)
    }
    let provider = rprov.value

    //useStoredAuth給了而非原始布林以params回報(修前視為true, 沿用auth.json之登入; 放寬權限來源); 未給(undefined、null)為true
    let rauth = readBoolOpt(get(opt, 'useStoredAuth', null), 'useStoredAuth')
    if (rauth.err !== '') {
        return getErrorResult(rauth.err)
    }
    let useStoredAuth = rauth.value !== false
    if (isestr(key) && isestr(provider)) {
        env = {
            ...env,
            OPENCODE_AUTH_CONTENT: JSON.stringify({ [provider]: { type: 'api', key } }),
        }
    }
    else if (!useStoredAuth) {
        env = {
            ...env,
            OPENCODE_AUTH_CONTENT: '{}',
        }
    }

    //PWD同步為有效cwd之絕對路徑(有給cwd則解析之, 否則process.cwd(), 與execCli之spawn cwd同源),
    //以本值蓋過呼叫端env之PWD——opencode以繼承之PWD優先於真實cwd決定session目錄(見檔頭【cwd須同步PWD】)
    let cwdEff = rcwd.value === null ? process.cwd() : path.resolve(rcwd.value)
    env = {
        ...env,
        PWD: cwdEff,
    }

    //單次回應輸出上限: opencode預設以min(型錄limit.output, 32000)為max_tokens, 長提示詞配高檔位時reasoning把32000吃光、正文為空(見outputTokenMax.mjs檔頭);
    //優先序 opt.outputTokenMax > 呼叫端環境已設之有效值(opt.env或process.env, 保留不動) > 套件預設
    env = applyOutputTokenMax(env, rtok.value).env

    //timeoutMs, 無效回退全套件統一預設(dfTimeoutMs=300000), 各轉接器一致令呼叫方無須記多套數字
    let timeoutMs = readTimerMs(opt, 'timeoutMs', dfTimeoutMs)

    //optCli, 剔除本轉接器自用鍵後原樣轉傳, 令呼叫端可用execCli全部設定(例如onStdout、maxBuffer)
    let optCli = omitOwn(opt, OWN_KEYS) //無原型(2026-12-14 dai1158 第1159項)

    //金鑰之不外洩(2026-11-24 tdai4b, 帳本R-REDACT-2、R-REDACT-3): 本次子進程之OPENCODE_AUTH_CONTENT(本轉接器注入或呼叫端以opt.env自給)與key所含之機密值, 結果之stdout／stderr／error與
    //呼叫端自給之onStdout／onStderr回調皆遮蔽(同dispatchClaude之key模式: stdout精確家族、stderr診斷家族; 回調以列為單位, 結束時補送結尾之一段)。
    //包裝須先於下方各監看包裝(事件流累積、免費池用盡與ask被拒之監看): 其以userOnStdout／userOnStderr轉交呼叫端回調, 內部判讀仍收原文、只有呼叫端回調收遮蔽文字。
    //無任何機密值時完全不包(回調原樣、行為與修前相同)
    let maskSecrets = authSecretsOf(env, key)
    let flushStreams = maskSecrets.length > 0 ? maskStreamCallbacks(optCli, maskSecrets) : null

    //ask被自動拒絕之判讀(排程第454項; 見opencodeDeny.mjs檔頭): evDenied為最後一次嘗試之事件流所見被拒資訊(reshapeResult設), evSeen為事件流是否可讀(可讀者只信事件流, 不另看stderr);
    //stderr簽章行由denyWatch逐行判讀(每次嘗試重置); 皆於runExecCli回傳後統一判定
    let evDenied = null
    let evSeen = false
    let denyWatch = createDenyWatch()

    //脈絡超限之判讀(見opencodeContext.mjs檔頭; 帳本R-OCCONTEXT-1): 只看事件流之錯誤事件、stderr之錯誤行與主要請求之ERROR日誌列, 每次嘗試重置
    let ctxWatch = createContextWatch()
    let contextText = () => ctxWatch.hit(lim !== null ? lim.watch.errorLines() : [])

    //截斷偵測之接縫: onStdout累積事件流全文(失敗結果之stdout被execCli裁到500字元, 事件流會被截斷, 故須自行累積), reshapeResult於每次execCli結果出來後還原輸出並讀出終止原因
    let acc = '' //每次嘗試開始時清空(見下方onAttemptStart)
    if (detect) {
        let userOnStdout = get(optCli, 'onStdout', null)
        optCli.onStdout = (str) => {
            if (acc.length < ACC_MAX) {
                acc += str
            }
            if (isfun(userOnStdout)) {
                userOnStdout(str) //呼叫端回調拋錯由execCli的callUser承接
            }
        }
        optCli.reshapeResult = (r) => {
            let raw = acc !== '' ? acc : String(get(r, 'stdout', '') || '')
            let p = parseOpencodeEvents(raw, { lastSessionOnly: true }) //重試各開新session, 只取本次嘗試
            evSeen = p.hasEvents
            evDenied = p.denied
            if (!p.hasEvents) {
                return r
            }
            let ok = get(r, 'ok', false) === true
            let extra = (ok && p.truncated) ? { truncated: true, finishReason: p.finishReason, tokens: p.tokens } : {}

            //成功結果之終止原因(最後一步之reason; 事件流才取得到): finish由runExecCli補outputChars, 已有finish者不覆寫(見failureDiag.mjs)
            let fin = ok ? { finish: finishOf(p.finishReason) } : {}
            if (!rewrite) {

                //呼叫端自給--format json(要原始事件): stdout不動; 失敗時錯誤事件還原之`Error: 訊息`仍作為診斷尾段來源(diagStderr, 由runExecCli取用後移除)
                if (ok) {
                    return { ...r, ...extra, ...fin }
                }
                return p.stderr !== '' ? { ...r, diagStderr: `${get(r, 'stderr', '') || ''}${p.stderr}` } : r
            }
            if (ok) {
                return { ...r, stdout: p.stdout, ...extra, ...fin }
            }

            //失敗: 還原stdout(裁500同execCli)與stderr(原stderr後接錯誤事件還原之`Error: 訊息`, 裁1000同execCli之離開碼失敗);
            //未裁切之還原全文另以diagStderr／diagStdout交runExecCli取診斷尾段(裁切後之欄位只留前段, 錯誤行常在末端; 取用後自結果移除);
            //無錯誤事件可還原時不給diagStderr(由runExecCli取擷取到之原始stderr尾端)
            let seFull = `${get(r, 'stderr', '') || ''}${p.stderr}`
            return {
                ...r,
                stdout: strTruncate(p.stdout, 500, optTruncate),
                stderr: strTruncate(seFull, 1000, optTruncate),
                ...(p.stderr !== '' ? { diagStderr: seFull } : {}),
                diagStdout: p.stdout,
            }
        }
    }

    //免費池用盡／免費層429之監看與終止(見檔頭【免費池用盡與免費層429】; 判準見opencodeLimit.mjs): 包onTrace取每次嘗試之pid(spawn事件, 同時重置監看),
    //包onStderr逐行判讀(跨區塊之行於收到換行時才判); 判中即發觀察事件'limit-stop'{ kind, pid }並樹狀終止該次子行程, 並以stopRetryIf令runExecCli不再重試;
    //呼叫端自給之onStderr／onTrace照常呼叫(先監看後轉交, 呼叫端回調拋錯不影響監看)
    let lim = null
    if (logsOnStderr) {
        let pidNow = null
        let killP = null
        let hitAt = null //判中之時刻(毫秒; 訂閱到頂之limitUntil據以推算), 每次spawn重置
        let limTrace = getTrace(snapOwn({ onTrace: get(optCli, 'onTrace', null) })) //交wsemi之選項物件: 無原型(dai1158)
        let watch = createLimitWatch({
            onHit: (h) => {
                hitAt = Date.now()
                if (limTrace) {
                    limTrace('limit-stop', { kind: h.kind, pid: pidNow })
                }
                if (pidNow !== null) {
                    killP = execProcessKillPid(pidNow).catch(() => {}) //終止失敗(行程已不存在、權限不足等)不外拋: 子行程若仍未結束, execCli之逾時樹殺為最後防線
                }
            },
        })
        let userOnStderr = get(optCli, 'onStderr', null)
        optCli.onStderr = (str) => {
            try {
                watch.push(str)
            }
            catch {} //監看為最佳努力, 不得影響輸出累積
            if (isfun(userOnStderr)) {
                return userOnStderr(str) //呼叫端回調拋錯由execCli的callUser承接
            }
        }
        let userOnTrace = get(optCli, 'onTrace', null)
        optCli.onTrace = (ev) => {
            if (get(ev, 'type', '') === 'spawn') {
                let p = get(ev, 'pid', null)
                pidNow = (isnbr(p) && p > 0) ? p : null
                killP = null
                hitAt = null
                watch.reset()
            }
            if (isfun(userOnTrace)) {
                return userOnTrace(ev)
            }
        }
        optCli.stopRetryIf = (r) => watch.hit() !== null || (get(r, 'ok', false) !== true && contextText() !== null) //脈絡超限者同一請求再送必然再被拒(同dispatchApiAnthropic)
        lim = { watch, killing: () => killP, hitAt: () => hitAt }
    }

    //ask被自動拒絕之stderr簽章與脈絡超限之錯誤行: 包onStderr逐行判讀(呼叫端自給之回調照常呼叫, 其拋錯不影響監看);
    //事件流全文、被拒資訊與監看皆於每次嘗試開始時清空(每次嘗試重新判讀)
    let userErr2 = get(optCli, 'onStderr', null)
    optCli.onStderr = (str) => {
        try {
            denyWatch.push(str)
            ctxWatch.pushStderr(str)
        }
        catch {} //監看為最佳努力, 不得影響輸出累積
        if (isfun(userErr2)) {
            return userErr2(str)
        }
    }

    //任務中途壓縮脈絡之監看(見opencodeCompact.mjs檔頭; 帳本R-OCCOMPACT-1): 只在本來就取得事件流時(本轉接器加上或呼叫端自給--format json)包onStdout逐行判讀, 不為此加旗標;
    //自行監看而不用上方acc: acc有長度上限, 且呼叫端自給json而未開detectTruncation者不累積
    let compactWatch = (rewrite || fmtUser === 'json') ? createCompactWatch() : null
    if (compactWatch !== null) {
        let userOut2 = get(optCli, 'onStdout', null)
        optCli.onStdout = (str) => {
            compactWatch.push(str)
            ctxWatch.pushEvents(str)
            if (isfun(userOut2)) {
                return userOut2(str)
            }
        }
    }

    onAttemptStart(optCli, () => {
        acc = ''
        if (compactWatch !== null) {
            compactWatch.reset()
        }
        denyWatch.reset()
        ctxWatch.reset()
        evDenied = null
        evSeen = false
    })

    //execCli(經runExecCli: 自訂validate拋錯視同驗證失敗、失敗結果補上機器可讀之errorType, 見runExecCli.mjs), prompt一律走stdin
    //spawnGate(使用端給之守門設定, 原樣留在optCli)與spawnGateKind交runExecCli於每次spawn前守門(見cliSpawnGate.mjs; opencode預設啟用)
    //diagSecrets: 本次注入之金鑰, 失敗診斷尾段(errorDetail、error文字)據以精確遮蔽(見failureDiag.mjs)
    let r = await runExecCli(exe, args, {
        ...optCli,
        input: prompt,
        env,
        timeoutMs,
        spawnGateKind: 'opencode',
        diagSecrets: maskSecrets, //本次子進程收到之OPENCODE_AUTH_CONTENT所含之金鑰與key(同回調與結果之遮蔽對象, 見檔頭【金鑰之不外洩】)
    })

    //補送串流遮蔽器保留之結尾無換行之一段(回調拋錯不外拋)
    if (flushStreams !== null) {
        flushStreams()
    }

    //免費池用盡／免費層429(最後一次嘗試判中者): 先等樹狀終止完成(令回傳時子孫行程已不在; 上限KILL_WAIT_MS), 失敗結果改標分類——
    //免費池用盡: errorType 'quota'、failureKind 'no-credit'; 免費層429: errorType不動(依既有判定, 通常'exec')、failureKind 'rate-limit'; 皆帶failureDetail(遮蔽後之原因)。
    //子行程於終止前已自行以0結束者亦為失敗(主要請求已失敗, 需求為「讀到錯誤列即回失敗」; runExecCli此時不驗證、原樣回傳——外審terra #1): 改為失敗之形狀
    //(error `Exit code 0`＋分類與尾段、stdout裁500同execCli、去掉成功專屬之finish／outputChars、加errorDetail)
    let secrets = maskSecrets //failureDetail、deniedRule、errorDetail與上游原因所用之遮蔽對象(2026-11-24 tdai4b起含OPENCODE_AUTH_CONTENT所含之金鑰, 不只key)
    let hit = lim !== null ? lim.watch.hit() : null
    if (lim !== null && lim.killing() !== null) {
        await pmTimeout(lim.killing(), KILL_WAIT_MS, Object.create(null)).catch(() => {}) //killing()恆resolve, reject只可能是逾時(不再等, 照原結果回)
    }
    if (hit !== null && r.ok === true) {
        let rf = { ...r, ok: false, stdout: strTruncate(String(get(r, 'stdout', '') || ''), 500, optTruncate), error: 'Exit code 0', errorType: 'exec' }
        delete rf.finish
        delete rf.outputChars
        delete rf.truncated
        delete rf.finishReason
        delete rf.tokens
        r = addErrorDetail(rf, { stderr: String(get(r, 'stderr', '') || ''), stdout: String(get(r, 'stdout', '') || ''), secrets })
    }
    if (hit !== null && r.ok !== true) {
        let d = strOneline(maskDiag(hit.text, secrets))
        let failureDetail = strTruncate(d, LIMIT_DETAIL_MAX, { ellipsis: '…', inclusive: true })
        if (hit.kind === 'quota') {
            //訂閱(opencode-go)到頂者(判中列帶scope)另帶: limitScope 'key'(額度綁該金鑰所屬之訂閱)、limitWindow(視窗名)、
            //limitResetsInMs與limitUntil(判中時刻加重置所餘, ISO字串; 字樣內解析不到者不帶)。免費池用盡之結果形狀不變
            let extra = {}
            if (isestr(hit.scope)) {
                extra.limitScope = hit.scope
                if (isestr(hit.window)) {
                    extra.limitWindow = hit.window
                }
                if (isnbr(hit.resetsInMs) && hit.resetsInMs > 0) {
                    extra.limitResetsInMs = hit.resetsInMs
                    let at = lim.hitAt()
                    if (isnbr(at)) {
                        extra.limitUntil = new Date(at + hit.resetsInMs).toISOString()
                    }
                }
            }
            r = { ...r, errorType: 'quota', failureKind: 'no-credit', failureDetail, ...extra }
        }
        else {
            r = { ...r, failureKind: 'rate-limit', failureDetail }
        }
    }

    //ask被自動拒絕而結束(離開碼0; 排程第454項, 見opencodeDeny.mjs檔頭): 事件流可讀者只信事件流(最後一步被拒且無收尾之stop步驟); 否則(預設輸出格式)stderr見簽章行且stdout為空才判定。
    //只處理「成功」與「僅驗證失敗(OUTPUT_VALIDATION_FAILED)」之結果——其餘失敗(離開碼非0、逾時、額度等)原因已明, 不改標; 唯一特例為doom_loop(見下)。改標為errorType 'denied'(失敗; 去掉成功專屬欄位), 遞補層整組跳過
    let denied = null
    if (hit === null && (r.ok === true || (r.ok !== true && r.errorType === 'validation'))) {
        if (evSeen) {
            if (evDenied !== null) {
                denied = { tool: evDenied.tool, category: '', pattern: '' }
            }
        }
        else {
            let dh = denyWatch.hit()
            if (dh !== null && String(get(r, 'stdout', '') || '').trim() === '') {
                denied = { tool: '', category: dh.category, pattern: dh.pattern }
            }
        }
    }

    //doom_loop(2026-12-15 da1221第3項, 見opencodeDeny.mjs檔頭【doom_loop】): 同一工具以相同輸入連續3次時opencode詢問doom_loop, 非互動自動拒絕並使工作階段以非0離開碼(實測1)結束,
    //修前此情形回errorType 'exec'而看不出成因。判定: 尚未判明其他原因(hit為null、非逾時非額度)之離開碼非0失敗(errorType 'exec'), 且stderr任一行為doom_loop之簽章行; 其他類別於離開碼非0時不判denied(理由見該檔頭)
    if (denied === null && hit === null && r.ok !== true && r.errorType === 'exec' && isnbr(r.code) && r.code !== 0) {
        let dm = denyWatch.doom()
        if (dm !== null) {
            denied = { tool: '', category: DOOM_LOOP, pattern: dm.pattern }
        }
    }
    if (denied !== null) {
        let rule = denied.category !== '' ? `permission requested: ${denied.category} (${denied.pattern}); auto-rejecting` : `tool ${denied.tool} rejected permission`
        let d = strOneline(maskDiag(rule, secrets))
        let failureDetail = strTruncate(d, LIMIT_DETAIL_MAX, { ellipsis: '…', inclusive: true })
        let pat = maskDiag(denied.pattern, secrets)
        if (/[\r\n\u2028\u2029]/.test(pat)) {
            pat = strTruncate(strOneline(pat), DENIED_RULE_MAX, { ellipsis: '…', inclusive: true })
        }
        let errDenied = 'PERMISSION_DENIED: opencode auto-rejected a permission request (ask) and ended the session (exit code 0); the reply is empty or incomplete. Set opt.continueLoopOnDeny, widen cwd to cover every path the task needs, or relax the permission rule'
        if (denied.category === DOOM_LOOP) {

            //doom_loop之處置不同於一般ask: continue_loop_on_deny管不到(opt.continueLoopOnDeny無效), 須放行該規則; 放行後真迴圈只能靠逾時收住
            errDenied = `PERMISSION_DENIED: opencode asked permission doom_loop (the same tool call with identical input three times in a row) and auto-rejected it in non-interactive mode, ending the session (exit code ${isnbr(r.code) ? r.code : 'unknown'}); opt.continueLoopOnDeny does not cover it. If the repetition is intended, set config.permission.doom_loop to "allow" (opt.config), and stop a genuinely stuck loop with opt.timeoutMs`
        }
        let rf = {
            ...r,
            ok: false,
            stdout: strTruncate(String(get(r, 'stdout', '') || ''), 500, optTruncate),
            error: errDenied,
            errorType: 'denied',
            failureDetail,
            deniedTool: denied.tool,
            deniedRule: denied.category !== '' ? `${denied.category} (${pat})` : '',
        }
        delete rf.finish
        delete rf.outputChars
        delete rf.truncated
        delete rf.finishReason
        delete rf.tokens
        r = addErrorDetail(rf, { stderr: String(get(r, 'stderr', '') || ''), stdout: String(get(r, 'stdout', '') || ''), secrets })
    }

    //提示詞逾模型脈絡而被伺服器拒收(見opencodeContext.mjs檔頭): 尚未判明其他原因之離開碼非0失敗, 另標failureKind與failureDetail(遮蔽後之錯誤訊息); errorType維持'exec', 逾時者不標
    if (hit === null && r.ok !== true && r.errorType === 'exec' && isnbr(r.code) && r.code !== 0) {
        let t = contextText()
        if (t !== null) {
            r = { ...r, failureKind: 'context-too-long', failureDetail: strTruncate(strOneline(maskDiag(t, secrets)), LIMIT_DETAIL_MAX, { ellipsis: '…', inclusive: true }) }
        }
    }

    //失敗(exec或逾時, 即runExecCli已加errorDetail者)時取opencode之上游原因:日誌列印到stderr者(logsOnStderr)由本次嘗試之stderr ERROR列取(此時日誌檔不寫入本行程之列, 讀檔只會取到他行程者);
    //否則對時擷取opencode日誌檔(見opencodeUpstream.mjs): 只讀一次、讀檔失敗或無相符不影響結果、永不拋錯; opencodeLog為false關閉讀檔, 字串為日誌檔路徑(覆寫預設), 未給依平台推得
    let logOpt = get(opt, 'opencodeLog', null)
    if (r.ok !== true && isobj(r.errorDetail)) {
        let up = null
        if (hit !== null) {
            //判中者: 上游原因即觸發終止之該列(同區塊其後之他列不得取代, 令upstream、error分類與failureKind一致; 外審terra #14)
            let u = strOneline(maskDiag(hit.text, secrets))
            u = strTruncate(u, UPSTREAM_MAX, { ellipsis: '…', inclusive: true })
            up = u !== '' ? { upstream: u, class: upstreamClassOf(u) } : null
        }
        else if (lim !== null) {
            let u = upstreamFromLines(lim.watch.errorLines(), { model, secrets })
            up = u !== null ? { upstream: u.upstream, class: upstreamClassOf(u.upstream) } : null
        }
        else if (logOpt !== false && denied === null) { //被拒結束者原因已明(規則決定), 不讀日誌檔取上游原因
            up = await readOpencodeUpstream({
                model,
                tFailMs: Date.now(),
                durationMs: r.durationMs,
                file: isestr(logOpt) ? logOpt : '',
                env,
                secrets,
            })
        }
        r = addUpstream(r, up)
    }

    //任務中途壓縮過脈絡(最後一次嘗試之事件流見到標示): 成功與失敗結果皆加compacted, 其他欄位與成敗判定不變; 未壓縮或沒有事件流可讀者不加此欄
    if (compactWatch !== null && compactWatch.hit()) {
        r = { ...r, compacted: true }
    }

    //結果之stdout／stderr／error遮蔽注入之機密值(成功之stdout為模型輸出, 只遮機密值本身; 失敗之輸出另遮金鑰樣式集與內建憑證樣式); 無機密值時原樣
    return maskSecrets.length > 0 ? redactResult(r, maskSecrets) : r
}


export default dispatchOpencode
