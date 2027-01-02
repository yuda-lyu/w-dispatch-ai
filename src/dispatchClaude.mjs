import get from 'lodash-es/get.js'
import { omitOwn } from './ownObj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import getEnvValue from 'wsemi/src/getEnvValue.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import getCliArgs from './getCliArgs.mjs'
import getErrorResult from './getErrorResult.mjs'
import runExecCli from './runExecCli.mjs'
import { asText } from './callUserFn.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { readStrOpt, readBoolOpt, readEnvOpt, readNameOpt, readFunOpt, readEnumOpt, readArgsOpt, ANTHROPIC_EFFORTS } from './readSafeOpt.mjs'
import { checkClaudeArgs, READ_ONLY_ARGS } from './claudeArgs.mjs'
import readTimerMs from './readTimerMs.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { redactApiKeyText, redactResult, maskStreamCallbacks, SECRET_MIN_LEN } from './redactText.mjs'
import { classifyCliFailure, hasBilledOutput } from './failureKind.mjs'
import { limitDetailOf } from './failureDiag.mjs'
import claudeLimitHitOf from './claudeLimitHit.mjs'
import createTail, { TAP_STDOUT_CHARS, TAP_STDERR_CHARS } from './createTail.mjs'
import onAttemptStart from './onAttemptStart.mjs'
import { probeAnthropicKey } from './probeAnthropicKeys.mjs'


// dispatchClaude.mjs — 以Claude Code CLI呼叫Claude模型
//
// 【調用方式】參考全域技能dispatch-claude之慣例，依專案方針「不直接引用全域技能」，
//   將其調用方式移植於此，方便本專案自行偵錯、修改與擴充。
//   2026-08-08於本機實測：`claude -p --dangerously-skip-permissions --model sonnet` + stdin
//   可正確產出合規JSON摘要(15.5s)。
//
// 【認證——兩種模式, 由opt.key有無決定】
//   ① 未給key(預設, 行為與2026-10-24前完全相同): 沿用Claude Code既有登入狀態(帳號層級, 訂閱額度)——
//      輪替時它是「一個獨立的供應商」而非「另一把金鑰」(如providers.mjs之claude:條目)。
//   ② 給key(2026-10-24起): 以Anthropic Console之API金鑰計費(與Claude訂閱額度分開計費), 供要工具之派工使用
//      (純文字派工請用kind api-anthropic, 見dispatchApiAnthropic.mjs與adapters.mjs之選型判準)。
//      key「只」注入該次子進程的環境變數ANTHROPIC_API_KEY, 不寫入process.env(並行呼叫可各帶不同key)、
//      不進命令列參數(ps可見)、不出現於回傳物件(stdout/stderr/error經遮蔽, 見下)。
//
// 【key模式之憑證優先序——為何要自子進程環境移除其他憑證變數(2026-10-24查官方authentication文件)】
//   Claude Code同時有多種憑證時依序擇一(序位高者勝出):
//     1. 雲端供應商選擇器: CLAUDE_CODE_USE_BEDROCK/VERTEX/FOUNDRY/MANTLE/ANTHROPIC_AWS(另有已登入之gateway工作階段, 屬登入態不經環境變數)
//     2. ANTHROPIC_AUTH_TOKEN(Authorization: Bearer)
//     3. ANTHROPIC_API_KEY(X-Api-Key; 互動模式須核可一次, -p「一律使用」)   ← 本模式要勝出者
//     4. apiKeyHelper(settings之腳本)  5. CLAUDE_CODE_OAUTH_TOKEN(claude setup-token之長效權杖)
//     6. Anthropic profile/federation(ANTHROPIC_PROFILE、ANTHROPIC_FEDERATION_RULE_ID等)  7. 訂閱OAuth(/login)
//   故序位高於3者(1、2)若殘留於父環境或opt.env, 會蓋過key而悄悄走別的計費/路徑, 給key時一律自子進程環境移除;
//   序位低於3者(5、6)目前不會蓋過key, 為防日後改序一併移除(縱深防禦)。移除只作用於該次子進程, 不動本進程環境。
//   無法由環境變數處理而仍可能蓋過者: 使用者settings.json之env區塊重新設入上述變數、已登入之gateway工作階段、ANTHROPIC_BASE_URL將請求導向他處
//   ——故「確實走API金鑰」須以實際輸出驗證, 不以本層之設定推定: 加`--output-format stream-json --verbose`時,
//   首個system/init事件之apiKeySource為'ANTHROPIC_API_KEY'是「走API金鑰」之必要條件(四種值: ANTHROPIC_API_KEY | apiKeyHelper | /login managed key | none,
//   none代表以登入態/bearer/雲端供應商認證); 但它只證明來源「種類」, 不證明是「本次傳入的那把key」或預期的Console/端點
//   (例如settings.json之env區塊另設了ANTHROPIC_API_KEY、或ANTHROPIC_BASE_URL導向他處時, 來源仍顯示ANTHROPIC_API_KEY)——
//   故另須核對Console之用量/費用(對應該把key所屬組織/工作區)與實際端點(詳README「Claude以API金鑰計費」)。
//
// 【key模式——繼承之父session連結變數(2026-10-25 dispatch-run03; 主控以Claude Code 2.1.302實測)】
//   本函數在Claude Code工作階段內被呼叫時(例如主控agent派工), 子進程會繼承父session注入之連結變數
//   (CLAUDECODE、CLAUDE_CODE_CHILD_SESSION、CLAUDE_CODE_ENTRYPOINT、CLAUDE_CODE_MESSAGING_SOCKET、CLAUDE_CODE_MESSAGING_TOKEN、CLAUDE_CODE_SESSION_ID、
//   CLAUDE_AGENT_SDK_VERSION、CLAUDE_PID、CLAUDE_EFFORT等): 子claude因而沿用父session之登入, 即使環境有ANTHROPIC_API_KEY, init事件之apiKeySource仍為none(訂閱登入, 未走API計費)。
//   主控探測: 全部繼承+ANTHROPIC_API_KEY → none; 移除繼承之CLAUDE_CODE_*、CLAUDE_AGENT_SDK_VERSION、CLAUDE_PID、CLAUDE_EFFORT後 → ANTHROPIC_API_KEY
//   (stderr並出現「claude.ai connectors are disabled because ANTHROPIC_API_KEY … takes precedence」)。
//   官方env-vars文件只載明這些變數「由Claude Code設定」, 未載明巢狀session如何沿用登入; 元兇是哪一個變數未逐一隔離(本套件未自行啟動真實claude探測), 故以前綴規則整批移除。
//   規則(僅key模式; 僅作用於「繼承自process.env」者, 不動本進程環境):
//     移除: 前綴CLAUDE_CODE_、CLAUDE_AGENT_SDK_, 與完整名稱CLAUDECODE、CLAUDE_PID、CLAUDE_EFFORT、CLAUDE_JOB_DIR(Windows下名稱不分大小寫)。
//     保留(例外): CLAUDE_CODE_GIT_BASH_PATH——它是使用者設定而非父session注入; Windows上Git Bash不在PATH時claude靠它找Bash, 移除會令子進程無法啟動工具。
//     呼叫端以opt.env明確傳入者保留(同名以呼叫端值為準, 值為undefined者維持移除); 要保留某使用者設定(如CLAUDE_CODE_EFFORT_LEVEL、CLAUDE_CODE_USE_POWERSHELL_TOOL)請由opt.env傳入。
//     憑證類(CLAUDE_CODE_USE_*、CLAUDE_CODE_OAUTH_TOKEN等)仍依上節規則一律移除, 含opt.env中者。
//   「整批移除CLAUDE_CODE_*會否誤刪必要變數」之判斷(依官方env-vars文件, 未實測): CLAUDE_CODE_*中絕大多數是行為偏好(TMPDIR、SHELL、USE_POWERSHELL_TOOL、EFFORT_LEVEL、SUBAGENT_MODEL、PLUGIN_*等),
//     子進程缺它們只是回到預設而非失效; 唯一「缺了即可能無法啟動」者是Windows之CLAUDE_CODE_GIT_BASH_PATH, 故列為保留。日後若發現其他必要變數, 加進LINK_KEEP即可。
//   不處理: CLAUDE_CONFIG_DIR(非上述前綴; 決定設定/登入目錄, 屬使用者設定)、ANTHROPIC_BASE_URL等。
//   未給key時完全不處理(行為與舊版相同, 繼承之連結變數照舊流入)。
//   這是令key「有機會勝出」之必要修正而非證明: 是否確實走API金鑰仍以apiKeySource==='ANTHROPIC_API_KEY'(必要條件)加Console用量(充分條件)驗證, 見上節。
//
// 【key之不外洩(帳本R-ANTHROPIC-1)】
//   適用範圍(2026-11-24 tdai4b起): 給opt.key, 或不給opt.key而只以opt.env.ANTHROPIC_API_KEY傳入金鑰(不建議), 結果與回調皆遮蔽該金鑰;
//   2026-11-25 t628起另含「子進程自本行程環境繼承之ANTHROPIC_API_KEY」(opt.key未給, 且opt.env未給或未含該名稱[含以undefined明示移除者不收]; 取呼叫當下之process.env值, 須達遮蔽長度下限6):
//   該變數存在時同樣遮蔽結果與回調(與dispatchOpencode之authSecretsOf對稱), 不存在時回調與結果原樣; 此情形僅遮蔽, 不參與失敗分類與交叉確認(仍只認opt.key與opt.env.ANTHROPIC_API_KEY)。
//   ①結果物件之stdout/stderr/error以redactText遮蔽key本身; stderr與error與失敗結果之stdout另以金鑰樣式集(sk-ant-殘段與他把金鑰、sk-／oc_sk_／AIza／ghp_／JWT／wrk_等, 單一定義於redactText.mjs之DIAG_PATTERNS)與內建憑證樣式遮蔽;
//     成功之stdout為模型輸出, 只遮蔽key本身而不套樣式(合法內容可含「sk-ant-api03-…」範例字樣)。
//   ②呼叫端自給之onStdout/onStderr回調(例如把串流寫入stdout.log): key模式下包一層串流遮蔽器(maskStreamCallbacks→createStreamRedactor, 實作為wsemi genDiagStreamMasker), 回調收到的是已遮蔽之文字——
//     stdout回調只遮蔽key本身(credPatterns為false, 與成功之stdout同規則)、stderr回調另遮蔽金鑰樣式集與wsemi內建憑證樣式(網址帳密、password／token等鍵值對、Bearer; 與stderr結果同規則);
//     遮蔽字樣為'***'; 以列為單位輸出(2026-11-24起; 此前為逐塊即時): 回調於收到換行時才收到該列, 最後無換行之一段於子進程結束後補送;
//     金鑰被切在兩塊(或跨列)之間者整段遮到, 回調收到非空字串才呼叫(空字串不呼叫)。
//   ③啟動前之參數檢核失敗(例如opt.env不可讀)之錯誤訊息亦經遮蔽(外來例外訊息可能夾帶key)。
//   ④key含NUL字元時(無法放進環境變數)回INVALID_KEY失敗(errorType 'exec', 與金鑰相依, 遞補層換下一把而非整組跳過; 否則子進程啟動失敗會被歸為與金鑰無關之spawn)。
//   已知限制: validate函數收到的是未遮蔽之原始stdout(其需要原文判斷, 處置由呼叫端負責);
//   長度不足6字元之key不遮蔽(redactText.mjs之機密值長度下限; 真實sk-ant-金鑰遠長於此);
//   子進程(模型)可讀環境之情境(如Linux之/proc/self/environ經Read工具)仍可能讀到key, 但其輸出經上述遮蔽不會回到呼叫端
//   (CLI自己的session紀錄不在本套件掌握內)。
//
// 【勿帶--bare, 並留意其未來成為-p預設(2026-09-23查官方headless文件)】文件原文:
//   「--bare is the recommended mode for scripted and SDK calls, and will become the default for -p in a
//   future release」且「In bare mode, Claude Code never reads OAuth credentials or the system keychain」。
//   本轉接器靠訂閱登入(OAuth), 故extraArgs勿帶--bare(會直接認證失敗); 若日後某版把-p預設改為bare,
//   所有訂閱條目會一併失效——徵狀為非零離開碼, 失敗訊息印在stdout而非stderr(官方: 執行期失敗如未登入
//   以result印在stdout)。2.1.280尚無退出bare之旗標, 無法預先處理; 每次升級Claude Code後跑一次claude
//   條目即可偵測, 屆時再查該版之退出方式調整此處。
//   另兩點同日查證: stdin傳入之prompt上限10MB(超過即非零離開, 見@param prompt);
//   2.1.280起Pro/Team Standard方案未給model時預設由Sonnet改為Opus(只影響未帶--model之呼叫)。
//
// 【勿以env傳金鑰並搭--bare(2026-10-25 dispatch-run01 重現紀錄)】主控以Claude Code 2.1.302於Claude Code工作階段內重現:
//   `env: { ANTHROPIC_API_KEY }` ＋ extraArgs含`--bare` 呼叫claude-opus-5-5, init事件之apiKeySource雖為ANTHROPIC_API_KEY,
//   assistant與result卻皆為「Credit balance is too low」(is_error: true、費用0); 同一把金鑰改經`key`參數(不加--bare)則正常回覆並扣費, REST(max_tokens 64000)亦正常。
//   成因未隔離(未知是--bare、env傳遞或繼承之父session變數所致), 故不得據此判定「API額度用盡」——先前即有人因此誤判。
//   處置: ①金鑰一律走`key`參數、不加--bare(--bare另會令訂閱登入失效, 見上節); ②本函數對「API金鑰在場」(key，或opt.env.ANTHROPIC_API_KEY)之失敗結果加failureKind細分類,
//   CLI回「沒額度」字樣時以REST極小請求交叉確認同一把金鑰(見下節)——REST成功則判為'env-error'(呼叫方式或環境錯誤)而非'no-credit'。
//
// 【失敗細分類failureKind與「沒額度」交叉確認(2026-10-25 dispatch-run01)】
//   範圍: 只在API金鑰在場(opt.key有效，或opt.env.ANTHROPIC_API_KEY有效字串)且已進入執行階段之失敗結果; 訂閱路徑(未給金鑰)與成功結果完全不經此路徑(訂閱路徑之額度用盡改標見下節)。
//   分類: 依stream-json之result.api_error_status／assistant.error(官方列舉)與失敗文字(stdout夠短之純文字、stderr)分類, 規則、字樣來源與未實測者見failureKind.mjs檔頭。
//     execCli失敗時stdout只留前500字元(stream-json之result事件在尾端會被截掉), 故本函數以onStdout／onStderr另錄尾段(僅供分類, 不外送, 不改變呼叫端回調所見)。
//   交叉確認: 分類為'no-credit'時, 以同一把金鑰對REST送極小請求(POST /v1/messages, max_tokens: 1, 模型預設claude-haiku-5-5, 費用極小)——
//     REST亦為沒額度→維持'no-credit'(crossCheck.restKind為'no-credit'); REST成功→'env-error'(呼叫方式或環境錯誤, 不得當成沒額度); REST其他結果(限流、金鑰無效、網路、其他)→'other'(無法確認, 不判額度)。
//     做到一半才用盡者: 本次執行之輸出已證明同一把金鑰成功計費過(result之total_cost_usd大於0, 或模型之assistant事件; hasBilledOutput)時, 金鑰與呼叫方式皆已證實有效, 而極小請求所需餘額遠小於任務, 其成功不足以推翻——
//       不論REST結果皆維持'no-credit'(遞補層據以換下一把), 交叉確認之結果照載於crossCheck。maxRetries之前次嘗試亦計入。純文字輸出無從判斷, 依上列三種處置。
//       已知限制: 沒有total_cost_usd且assistant事件已不在尾段(64KB)內者看不到, 依上列三種處置。
//     結果另帶crossCheck: { done, restKind, restStatus }(未交叉確認時done為false)。opt.crossCheck預設true; false代表只憑CLI字樣(誤判風險自負); opt.fetch可注入; opt.crossCheckBaseURL／crossCheckModel可改端點與模型。
//     交叉確認與CLI共用同一次嘗試之期限(2026-10-25外審#8): 只用「timeoutMs扣除CLI已耗時」之剩餘時間(且至多30秒)，故整次嘗試仍在timeoutMs內(遞補層之budgetMs以timeoutMs封頂各次嘗試，契約不破);
//     交叉確認之耗時併入durationMs(同validate耗時之算法)。
//   已知限制: CLI之maxRetries重試由execCli在分類「之前」進行(分類只看最後一次嘗試之輸出，見failureKind.mjs)，故脈絡過長、沒額度等決定性失敗在maxRetries>0時仍會重送CLI(預設maxRetries為0，建議維持);
//     REST轉接器則已把沒額度與脈絡過長排除於重試之外。
//   已知限制: claude在API金鑰額度不足時之離開碼未實測(假設非零；若為0則execCli回ok: true，本函數不分類——屬既有行為)。
//   已知限制: 「官方端點」判定(遞補層跨條目略過沒額度之金鑰)看不到settings.json之env區塊所設的ANTHROPIC_BASE_URL。
//
// 【訂閱額度用盡改標errorType 'quota'(2026-12-22 排程第1467項, Gitea #390)】
//   範圍: 只在訂閱路徑(未給key, 子進程亦收不到ANTHROPIC_API_KEY: opt.env含該名稱者以其值為準, 否則看本行程環境)且errorType為'exec'之失敗;
//     金鑰計費、成功、'validation'、逾時、'spawn'皆照舊。判定與重置時刻之推定見claudeLimitHit.mjs檔頭(判得用盡而時刻解析不到者仍改標, 不帶limitUntil)。
//   結果: errorType 'quota'、failureDetail、可得時之limitUntil; 不帶failureKind(遞補層對claude訂閱條目以額度帳依帳號略過, 帶'no-credit'會另寫不分帳號之冷卻,
//     與帳號改變即作廢牴觸, 帳本R-SPAWNGATE-7); ok、code、error、stdout、stderr不變。
//   證據: 以onStdout／onStderr另錄尾段(同上節; stream-json／json輸出之result事件在尾端, execCli失敗結果之stdout只留前500字元)。


// 【防寫: opt.readOnly(帳本R-CLAUDE-LOCK-1)】
//   true時加`--tools Read,Glob,Grep --strict-mcp-config`(白名單; 旗標與衝突清單見claudeArgs.mjs, 實測經過見providers.mjs〈claude條目共用之機械防寫〉段)。
//   與skipPermissions正交: 預設skipPermissions為true時仍加`--dangerously-skip-permissions`(-p不因權限確認而卡住), 模型可用之工具已只剩讀檔三項。
//   預設false(中間層不因安全性改預設), 內建claude與claude-api條目皆自帶true。取代「以extraArgs自帶同一組旗標」之舊寫法: 條目之extraArgs被整組覆寫時, 鎖不再隨之消失。
//   邊界: 只管模型可用之工具; 資料夾未受信任時-p仍會執行該專案.claude/settings.json之hooks與env(可另於extraArgs加`--setting-sources user`)。


//預設值
let DEFAULT_EXE = 'claude'

//交叉確認單次逾時上限(毫秒)
let CROSSCHECK_MAX_TIMEOUT_MS = 30000


//本轉接器自用之設定鍵, 其餘鍵一律原樣轉傳execCli
let OWN_KEYS = ['exe', 'model', 'effort', 'key', 'skipPermissions', 'readOnly', 'extraArgs', 'input', 'crossCheck', 'crossCheckBaseURL', 'crossCheckModel', 'fetch']


//key模式下自子進程環境移除之憑證變數(單一來源; 序位與理由見檔頭【key模式之憑證優先序】)
let CRED_VARS_REMOVED = [
    //序位高於ANTHROPIC_API_KEY者: 不移除則key被蓋過
    'CLAUDE_CODE_USE_BEDROCK',
    'CLAUDE_CODE_USE_VERTEX',
    'CLAUDE_CODE_USE_FOUNDRY',
    'CLAUDE_CODE_USE_MANTLE',
    'CLAUDE_CODE_USE_ANTHROPIC_AWS',
    'ANTHROPIC_AUTH_TOKEN',
    //序位低於ANTHROPIC_API_KEY者: 目前不會蓋過key, 縱深防禦
    'CLAUDE_CODE_OAUTH_TOKEN',
    'ANTHROPIC_PROFILE',
    'ANTHROPIC_FEDERATION_RULE_ID',
]


//key模式下自「繼承之process.env」移除之父session連結變數(單一來源; 規則、保留例外與理由見檔頭【key模式——繼承之父session連結變數】)
let LINK_PREFIXES = ['CLAUDE_CODE_', 'CLAUDE_AGENT_SDK_']
let LINK_NAMES = ['CLAUDECODE', 'CLAUDE_PID', 'CLAUDE_EFFORT', 'CLAUDE_JOB_DIR']
let LINK_KEEP = ['CLAUDE_CODE_GIT_BASH_PATH'] //屬前綴範圍但為使用者設定、移除會令子進程無法運作者


//Windows環境變數名不分大小寫: 比對一律先正規化(非Windows區分大小寫, 原樣)
let normName = (k) => process.platform === 'win32' ? k.toUpperCase() : k


/**
 * 判斷環境變數名是否為須自繼承環境移除之父session連結變數(前綴或完整名稱命中，且不在保留清單)
 *
 * @param {String} name 輸入環境變數名字串
 * @returns {Boolean} 回傳是否須移除布林值
 */
function isLinkVar(name) {
    let u = normName(name)
    if (LINK_KEEP.some((n) => normName(n) === u)) {
        return false
    }
    return LINK_NAMES.some((n) => normName(n) === u) || LINK_PREFIXES.some((p) => u.startsWith(normName(p)))
}


/**
 * 取子進程自本行程環境繼承之ANTHROPIC_API_KEY(僅供遮蔽，不參與失敗分類與交叉確認)
 *
 * 子進程環境為「本行程環境併入opt.env」(同名以opt.env為準，值為undefined者移除)：opt.env未含該名稱(不分大小寫，Windows)時，子進程所見者為呼叫當下之process.env值；
 * opt.env含該名稱者(含以undefined明示移除)不取(其值已由呼叫端之env收進遮蔽集合，與dispatchOpencode之authSecretsOf同語意)；非字串、含NUL或長度不足遮蔽下限者不收
 *
 * @param {Object|null} envObj 輸入已物化之呼叫端env物件(未給為null)
 * @returns {Array} 回傳機密值字串陣列(無則為空陣列)
 */
function inheritedKeyOf(envObj) {

    //opt.env是否含該名稱(含值為undefined者, 大小寫規則依平台): 查找規則交wsemi getEnvValue(單一擁有者, 與execCli、Node傳給子行程者相同; 2026-12-15 da1221)
    if (envObj !== null && getEnvValue(envObj, 'ANTHROPIC_API_KEY', { keepUndefined: true }) !== null) {
        return []
    }
    let v = process.env.ANTHROPIC_API_KEY
    return (isestr(v) && v.length >= SECRET_MIN_LEN && !v.includes('\u0000')) ? [v] : []
}


/**
 * 判斷子進程是否會收到ANTHROPIC_API_KEY(有值即以API金鑰計費；不分長度，與遮蔽對象之下限無關)
 *
 * opt.env含該名稱者(大小寫規則依平台)以其值為準(undefined、null、''視為沒有)，否則取本行程環境之值
 *
 * @param {Object|null} envObj 輸入已物化之呼叫端env物件(未給為null)
 * @returns {Boolean} 回傳是否有金鑰布林值
 */
function hasApiKeyInChild(envObj) {
    let hit = envObj === null ? null : getEnvValue(envObj, 'ANTHROPIC_API_KEY', { keepUndefined: true })
    let v = hit !== null ? hit.value : process.env.ANTHROPIC_API_KEY
    return v !== undefined && v !== null && v !== ''
}


/**
 * 組出key模式之子進程環境差異物件：自呼叫端env剔除全部憑證變數後設入ANTHROPIC_API_KEY，另將繼承自process.env之父session連結變數(呼叫端未以env明確傳入者)標記移除，被移除之變數以undefined標記(execCli以之遮蔽繼承自process.env之同名變數)
 *
 * @param {Object} base 輸入呼叫端env物件(已物化之淺層副本，可為空物件)
 * @param {String} key 輸入Anthropic API金鑰字串
 * @returns {Object} 回傳env物件
 */
function buildKeyEnv(base, key) {

    //Windows環境變數名不分大小寫, 呼叫端env若以不同大小寫給了同名變數亦須剔除(否則與下方設值並存而行為不定)
    let drop = new Set([...CRED_VARS_REMOVED, 'ANTHROPIC_API_KEY'].map(normName))
    let env = {}
    for (let k of Object.keys(base)) {
        if (!drop.has(normName(k))) {
            env[k] = base[k]
        }
    }

    //父session連結變數: 只處理繼承自process.env者; 呼叫端明確傳入者(上方已原樣收進env, 含值為undefined者)保留, 以同名(含大小寫)已在env為準
    //(呼叫端以不同大小寫傳入者, execCli於Windows以不分大小寫視為同名覆蓋, 於非Windows則為另一變數; 兩者皆為呼叫端之值留存、繼承值被移除)
    for (let k of Object.keys(process.env)) {
        if (isLinkVar(k) && !Object.prototype.hasOwnProperty.call(env, k)) {
            env[k] = undefined
        }
    }

    for (let n of CRED_VARS_REMOVED) {
        env[n] = undefined
    }
    env.ANTHROPIC_API_KEY = key
    return env
}


/**
 * 失敗結果加上failureKind細分類；分類為'no-credit'時以REST極小請求交叉確認同一把金鑰(規則見檔頭【失敗細分類failureKind與「沒額度」交叉確認】)
 *
 * @param {Object} out 輸入已遮蔽之失敗結果物件(將淺拷貝後追加failureKind、failureDetail與必要時之crossCheck)
 * @param {Object} raw 輸入execCli未遮蔽之失敗結果物件(分類用)
 * @param {String} ckKey 輸入API金鑰字串(交叉確認用，只送往Anthropic端點，不進回傳物件)
 * @param {Object} tap 輸入輸出尾段記錄器物件，內含stdout與stderr(各具text方法)
 * @param {Object} cc 輸入交叉確認設定物件，內含enabled(布林)、fetch、baseURL、model、timeoutMs、billed(布林，前次嘗試之輸出已證明該金鑰計費過)
 * @returns {Promise} 回傳Promise，resolve回傳追加欄位後之結果物件，不會reject
 */
async function addFailureKind(out, raw, ckKey, tap, cc) {

    //證據來源(2026-10-25外審二#3): execCli之失敗結果stdout／stderr屬「最後一次嘗試」(每次嘗試各自累積，只留前500／1000字元)，未被截斷時即最後一次嘗試之完整輸出，優先採用；
    //被截斷者(長輸出，如stream-json)才改用onStdout／onStderr累積之尾段(每次嘗試開始時清空，故亦屬最後一次嘗試)
    let isTrunc = (s) => !isstr(s) || /\.\.\.\(truncated, total \d+ chars\)$/.test(s)
    let tailOut = tap.stdout.text()
    let tailErr = tap.stderr.text()
    let evOut = (!isTrunc(raw.stdout) || tailOut === '') ? raw.stdout : tailOut
    let evErr = (!isTrunc(raw.stderr) || tailErr === '') ? raw.stderr : tailErr
    let c = classifyCliFailure(raw, { stdout: evOut, stderr: evErr })
    let kind = c.kind
    let detail = c.detail
    let extra = {}
    if (kind === 'no-credit') {
        if (cc.enabled) {

            //交叉確認與CLI共用同一次嘗試之期限(2026-10-25外審#8): 只用剩餘時間(cc.timeoutMs為整次嘗試上限，扣除CLI已耗時)，耗時併入durationMs
            let left = Math.max(cc.timeoutMs - (isnbr(raw.durationMs) ? raw.durationMs : 0), 1)
            let p = null
            try {
                p = await probeAnthropicKey(ckKey, { fetch: cc.fetch, baseURL: cc.baseURL, model: cc.model, timeoutMs: Math.min(left, CROSSCHECK_MAX_TIMEOUT_MS) })
            }
            catch {
                p = { kind: 'other', status: null, durationMs: 0 } //probeAnthropicKey不應拋錯; 最後防線, 不使本函數reject
            }
            if (isnbr(p.durationMs)) {
                out = { ...out, durationMs: (isnbr(out.durationMs) ? out.durationMs : 0) + p.durationMs }
            }
            let billed = cc.billed || hasBilledOutput(evOut)
            if (billed && p.kind !== 'no-credit') {
                detail = `${c.detail} (this key was billed earlier in the same run, so it ran out partway; REST cross-check: kind=${p.kind}, status=${p.status})` //維持no-credit(見檔頭)
            }
            else if (p.kind === 'ok') {
                kind = 'env-error'
                detail = `CLI reported no credit (${c.detail}) but a REST request with the same key succeeded (max_tokens: 1, not out of credit): call method or environment error, not a quota problem. Pass the key via opt.key without --bare, not via opt.env`
            }
            else if (p.kind !== 'no-credit') {
                kind = 'other'
                detail = `CLI reported no credit (${c.detail}) but the REST cross-check was inconclusive (kind=${p.kind}, status=${p.status}): not judged as no-credit`
            }
            extra.crossCheck = { done: true, restKind: p.kind, restStatus: p.status }
        }
        else {
            extra.crossCheck = { done: false }
        }
    }
    return { ...out, failureKind: kind, failureDetail: redactApiKeyText(detail, [ckKey]), ...extra }
}


/**
 * 以Claude Code CLI呼叫Claude模型
 *
 * 特點：
 * prompt一律走stdin而非位置參數，因摘要內文可達數萬字，當命令列參數會spawn ENAMETOOLONG；
 * 未給key時沿用Claude Code既有登入狀態(訂閱額度)；給key時改以Anthropic Console之API金鑰計費(2026-10-24起)：
 * 該key只注入該次子進程之環境變數ANTHROPIC_API_KEY(不寫入process.env、不進命令列)，並自子進程環境移除會優先於它之憑證變數
 * (ANTHROPIC_AUTH_TOKEN、CLAUDE_CODE_USE_BEDROCK等，見檔頭【key模式之憑證優先序】)，以及繼承自process.env之父session連結變數
 * (於Claude Code工作階段內呼叫時，子claude會因它們沿用父登入而無視key，見檔頭【key模式——繼承之父session連結變數】；呼叫端以env明確傳入者保留)，
 * 結果之stdout/stderr/error與onStdout／onStderr回調收到之文字皆遮蔽key；
 * 未給model時不帶`--model`旗標，由CLI自行決定使用模型；
 * 預設帶`--dangerously-skip-permissions`令非互動之`-p`模式不因權限確認而卡住，
 * 惟prompt含不可信內容(例如待摘要之網頁)時該內容之指示亦將無權限閘門執行，
 * 可給予skipPermissions為false保留CLI權限閘門，或給予readOnly為true令模型只有讀檔工具；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，一律以stdin傳入子進程(Claude Code之stdin上限10MB，超過即非零離開)
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} [opt.exe='claude'] 輸入claude執行檔名稱或絕對路徑字串，給予名稱時由execCli自系統PATH解析(.cmd/.bat只給檔名時依cmd.exe語意先搜cwd再搜PATH，cwd不可信時請給絕對路徑)，未給(undefined、null)用'claude'，給了而非非空字串(含'')以params回報、不起子進程(不退回預設；排程第553項)
 * @param {String} [opt.model=''] 輸入模型別名或模型ID字串，例如'claude-opus-5-6'(全名, 固定版本)、'opus'或'sonnet'(別名, 隨CLI指向最新版)，預設''代表不帶`--model`旗標，由CLI依方案決定(2.1.280起Pro/Team Standard亦預設Opus)；未給(undefined、null、'')才不帶旗標，給了而非原始非空字串(數字、物件等)以params回報、不起子進程(不改用CLI預設模型；影響計費之opt，帳本R-SAFEOPT-1規則11)
 * @param {String} [opt.key=''] 輸入Anthropic Console之API金鑰字串(sk-ant-…)，給予有效字串即以API金鑰計費：只於該次子進程環境設ANTHROPIC_API_KEY並移除ANTHROPIC_AUTH_TOKEN、CLAUDE_CODE_USE_*、CLAUDE_CODE_OAUTH_TOKEN等其他憑證變數(含opt.env中同名者)，另自子進程環境移除繼承自process.env之父session連結變數(前綴CLAUDE_CODE_、CLAUDE_AGENT_SDK_與CLAUDECODE、CLAUDE_PID、CLAUDE_EFFORT、CLAUDE_JOB_DIR，保留CLAUDE_CODE_GIT_BASH_PATH；opt.env明確傳入者保留，要保留某使用者設定如CLAUDE_CODE_EFFORT_LEVEL請由opt.env傳入)，結果之stdout/stderr/error與onStdout／onStderr回調收到之文字遮蔽key(遮蔽字樣為'***'；長度不足6字元者不遮蔽；含NUL字元者回INVALID_KEY失敗；回調以列為單位收到文字：收到換行才收到該列，最後無換行之一段於子進程結束後補送，onStderr另遮蔽sk-ant-樣式與網址帳密、password／token等鍵值對、Bearer)；未給(undefined、null、'')代表沿用登入狀態(行為與無此參數時完全相同，不移除任何變數)，預設''；給了而無效(非字串：數字、物件、陣列、String包裝物件、已撤銷之Proxy等)回params失敗且不起子進程，不靜默改走登入態或繼承之環境金鑰(帳本R-KEYOPT-1)。經dispatchAiFallback時由條目之keys逐把注入(providers.mjs之claude-api:條目以envVar ANTHROPIC_KEYS取得)。勿把Console金鑰設為全域環境變數ANTHROPIC_API_KEY，否則本機全部Claude Code皆改走API計費
 * @param {Boolean} [opt.crossCheck=true] 輸入是否啟用「沒額度」交叉確認布林值(僅API金鑰在場時有意義：opt.key有效，或opt.env.ANTHROPIC_API_KEY有效字串)：CLI失敗且字樣判為沒額度時，以同一把金鑰對REST送極小請求(max_tokens: 1，費用極小)確認——REST亦沒額度才判'no-credit'，REST成功判'env-error'(呼叫方式或環境錯誤)，其餘結果判'other'；本次執行之輸出已證明該金鑰計費過者(json、stream-json輸出之total_cost_usd大於0或已有模型回應)為做到一半用盡，不論REST結果皆為'no-credit'；false代表只憑CLI字樣判定(「Credit balance is too low」曾在金鑰正常時出現，風險自負)，預設true；未給(undefined、null)為true，給了而非布林(0、''、'false'等)以params回報、不起子進程(不視為true而多發請求；帳本R-SAFEOPT-1規則11)
 * @param {Function} [opt.fetch=globalThis.fetch] 輸入交叉確認用之fetch函數，可注入以利測試(不發真實請求)，預設全域fetch；未給(undefined、null)用全域fetch，給了而非函數以params回報、不起子進程(不改走全域fetch而發出真實請求；帳本R-SAFEOPT-1規則11)
 * @param {String} [opt.crossCheckBaseURL='https://api.anthropic.com'] 輸入交叉確認之API基底網址字串，預設官方端點；CLI經ANTHROPIC_BASE_URL導向他處者請同步給予
 * @param {String} [opt.crossCheckModel='claude-haiku-5-5'] 輸入交叉確認用模型ID字串，預設claude-haiku-5-5(最便宜)
 * @param {Boolean} [opt.skipPermissions=true] 輸入是否帶`--dangerously-skip-permissions`旗標布林值，false代表保留CLI權限閘門，未給(undefined、null)用true，給了而非布林以params回報、不起子進程(不退回true；排程第553項)
 * @param {Boolean} [opt.readOnly=false] 輸入是否機械防寫之布林值：true代表加`--tools Read,Glob,Grep --strict-mcp-config`(只開放讀檔三工具並排除所有MCP工具；模型無法寫檔或執行指令，讀檔照常，亦失去WebFetch、WebSearch等工具)，與skipPermissions正交；extraArgs已含--tools、--allowedTools(--allowed-tools)、--mcp-config、--strict-mcp-config、--dangerously-skip-permissions、--allow-dangerously-skip-permissions者並用時以params拒絕；未給(undefined、null)用false(不帶旗標)，給了而非布林以params回報、不起子進程(不退回false)
 * @param {String} [opt.effort=''] 輸入思考強度字串，可選'low'、'medium'、'high'、'xhigh'、'max'，對應`--effort`旗標；未給(undefined、null、'')不帶旗標由CLI決定，給了而不在其內以params回報、不起子進程(影響計費之opt，帳本R-SAFEOPT-1規則11)；extraArgs已含--effort者並用時以params拒絕
 * @param {Array} [opt.extraArgs=[]] 輸入額外命令列旗標字串陣列，將接於固定旗標之後，預設[]；未給(undefined、null)為無，給了而非字串陣列(字串、數字、物件，或含非字串元素)以params回報、不起子進程(不略過；影響安全之opt，帳本R-SAFEOPT-1規則13)
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將強制關閉子進程及其子孫程序，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String} [opt.cwd=process.cwd()] 輸入子進程工作目錄字串，未給(undefined、null)用process.cwd()，給了而非非空字串(含'')以params回報、不起子進程(排程第553項)
 * @param {String|Function} [opt.validate=undefined] 輸入stdout驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與子進程共用該次嘗試之timeoutMs)，拋錯或reject視同驗證失敗(OUTPUT_VALIDATION_FAILED，stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，durationMs含驗證時間，預設undefined代表不驗證
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，預設0
 * @param {Boolean|Object} [opt.spawnGate=undefined] 輸入spawn前之機器級守門設定：未給為預設(claude預設不限，守門為no-op、零成本，因等候模型回應時claude.exe幾乎不占CPU)，false關閉，物件可明給maxCli(數claude.exe)、ramUsedMax、cpuMax等逐次開啟，等待不計入timeoutMs，見cliSpawnGate.mjs檔頭，預設undefined
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(標準輸出字串)、stderr(標準錯誤字串，自訂validate拋錯時前綴'validate threw: 訊息')、code(離開碼，子進程未能啟動時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，子進程未能啟動為'spawn'，一覽見getErrorType.mjs檔頭)、durationMs(耗時毫秒)、pid(子進程pid，未能啟動時為undefined)、attempts(實際嘗試次數)；API金鑰在場(opt.key，或opt.env.ANTHROPIC_API_KEY)且已進入執行階段之失敗結果另帶failureKind(細分類：'no-credit'沒額度｜'context-too-long'脈絡過長｜'rate-limit'限流｜'overloaded'過載｜'key-invalid'金鑰無效｜'no-permission'無權限｜'network'網路(逾時、連不上)｜'env-error'呼叫方式或環境錯誤(CLI稱沒額度、本次輸出無計費證據而REST同一把金鑰成功)｜'other'其他，判準、字樣來源與未實測者見failureKind.mjs檔頭)、failureDetail(命中之失敗文字或判定說明，已遮蔽金鑰，≤約400字元)與crossCheck(僅CLI字樣判為沒額度時：{ done, restKind, restStatus }，done為是否已做REST交叉確認)；成功結果與訂閱路徑(未給金鑰)之結果不帶failureKind與crossCheck；訂閱路徑(未給key，子進程亦收不到ANTHROPIC_API_KEY)之執行失敗判為訂閱額度用盡者errorType為'quota'(其餘失敗之errorType照舊)，另帶failureDetail(判定依據，已遮蔽，≤400字元)與可得時之limitUntil(重置時刻ISO字串，判定與時刻之推定見claudeLimitHit.mjs檔頭)；失敗(離開碼非零、訊號結束、逾時)時error為`Exit code N: <尾段>`(尾段至多300字元，已遮蔽金鑰權杖；claude把失敗訊息印在stdout而stderr空，故stderr空時Exit code之尾段取自stdout)並另帶errorDetail({ exitCode(數字或null), stderrTail, stdoutTail(僅stdout非空) })；成功時另帶finish(claude輸出不揭露終止原因故恆為'unknown')與outputChars(stdout字元數)，見runExecCli.mjs與failureDiag.mjs檔頭；本函數不會reject
 * @example
 * //need claude cli in system PATH
 *
 * import dispatchClaude from './src/dispatchClaude.mjs'
 *
 * let test = async () => {
 *
 *     let r = await dispatchClaude('請只回覆兩個字：完成', { model: 'sonnet' })
 *     console.log(r.ok, r.stdout.trim())
 *     // => true '完成'
 *
 *     let re = await dispatchClaude('')
 *     console.log(re.ok, re.error)
 *     // => false 'prompt must be a non-empty string'
 *
 *     //以Anthropic API金鑰計費(要工具之派工): key自.env的ANTHROPIC_KEYS取得, 不設全域ANTHROPIC_API_KEY
 *     //驗證確實走API金鑰: extraArgs加['--output-format', 'stream-json', '--verbose'], 首個system/init事件之apiKeySource須為'ANTHROPIC_API_KEY'
 *     let rk = await dispatchClaude('請只回覆兩個字：完成', { model: 'claude-haiku-5-5', key: 'sk-ant-api03-xxxxxx' })
 *     console.log(rk.ok, rk.stdout.trim())
 *     // => true '完成'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchClaude(prompt, opt = {}) {

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return getErrorResult('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不起子行程(訊息不回顯其值);
    //其後之get與omit只見此自有鍵之快照(原型鏈上之exe、key、env等不再被讀到; 未列名而轉傳execCli之鍵亦取自有鍵, getter拋錯者同以params回報)
    let ro = readOwnOpt('w-dispatch-ai dispatchClaude', opt, OWN_KEYS, [], { all: true })
    if (ro.err !== '') {
        return getErrorResult(ro.err)
    }
    opt = ro.o

    //exe、skipPermissions、cwd為影響執行與安全之純量opt: 未給(undefined、null)用預設('claude'、true、process.cwd()), 給了而無效即以params回報、不起子行程(帳本R-SAFEOPT-1; dspec §11, 不退回預設)
    //exe, 由execCli自系統PATH解析實體路徑
    let rexe = readStrOpt(get(opt, 'exe', null), 'exe')
    if (rexe.err !== '') {
        return getErrorResult(rexe.err)
    }
    let exe = rexe.value === null ? DEFAULT_EXE : rexe.value

    //model為影響計費之opt: 未給(undefined、null、'')不帶`--model`旗標由CLI自行決定使用模型; 給了而無效(非原始非空字串)以params回報、不起子行程——
    //修前無效時整段`--model`旗標悄悄不出現而改用CLI預設模型(帳本R-SAFEOPT-1規則11; dspec §11〈影響下單數量或金額之opt視同安全相關opt〉)
    let rmodel = readNameOpt(get(opt, 'model', null), 'model')
    if (rmodel.err !== '') {
        return getErrorResult(rmodel.err)
    }
    let model = rmodel.value

    //effort為影響計費之opt: 未給(undefined、null、'')不帶`--effort`由CLI自行決定強度; 給了而不在允許集合內以params回報、不起子行程(規則11)
    let reffort = readEnumOpt(get(opt, 'effort', null), 'effort', ANTHROPIC_EFFORTS)
    if (reffort.err !== '') {
        return getErrorResult(reffort.err)
    }
    let effort = reffort.value

    //crossCheck與fetch亦為影響計費之opt(僅API金鑰在場且失敗時才發交叉確認之REST請求): crossCheck給了而非布林(修前視為true而多發請求)、fetch給了而非函數(修前改走全域fetch而發出真實請求)以params回報、不起子行程(規則11)
    let rcc = readBoolOpt(get(opt, 'crossCheck', null), 'crossCheck')
    if (rcc.err !== '') {
        return getErrorResult(rcc.err)
    }
    let rfetch = readFunOpt(get(opt, 'fetch', null), 'fetch')
    if (rfetch.err !== '') {
        return getErrorResult(rfetch.err)
    }

    //skipPermissions(非互動-p模式不卡權限確認之預設true): 修前非布林退回true(原要求保留權限閘門之意圖被關掉)
    let rskip = readBoolOpt(get(opt, 'skipPermissions', null), 'skipPermissions')
    if (rskip.err !== '') {
        return getErrorResult(rskip.err)
    }
    let skipPermissions = rskip.value === null ? true : rskip.value

    //readOnly(機械防寫, 見檔頭【防寫】): 未給(undefined、null)用false(不帶旗標); 給了而非布林以params回報、不起子行程(不退回false放寬; 帳本R-SAFEOPT-1、R-CLAUDE-LOCK-1)
    let rro = readBoolOpt(get(opt, 'readOnly', null), 'readOnly')
    if (rro.err !== '') {
        return getErrorResult(rro.err)
    }
    let readOnly = rro.value === true

    //cwd(原樣留在optCli轉傳execCli): 修前非字串由execCli退回process.cwd()(在別的目錄動手)
    let rcwd = readStrOpt(get(opt, 'cwd', null), 'cwd')
    if (rcwd.err !== '') {
        return getErrorResult(rcwd.err)
    }

    //extraArgs(可載權限、工具、設定檔、強度等旗標): 未給(undefined、null)為無; 給了而非字串陣列以params回報、不起子行程(修前非陣列或非字串元素被略過, 所要之限制旗標悄悄不見; 規則13)
    let rargs = readArgsOpt(get(opt, 'extraArgs', null), 'extraArgs')
    if (rargs.err !== '') {
        return getErrorResult(rargs.err)
    }
    let extraArgs = rargs.args

    //extraArgs含與readOnly或effort衝突之旗標: 於起子行程前以params拒絕(不依賴CLI對重複旗標之處置; 判定與遞補層同源, 見claudeArgs.mjs)
    let conflict = checkClaudeArgs({ readOnly, effort, extraArgs })
    if (conflict !== '') {
        return getErrorResult(conflict)
    }

    //args
    let args = getCliArgs(
        '-p',
        skipPermissions ? '--dangerously-skip-permissions' : [],
        isestr(model) ? ['--model', model] : [],
        readOnly ? READ_ONLY_ARGS : [],
        isestr(effort) ? ['--effort', effort] : [],
        extraArgs,
    )

    //timeoutMs, 無效回退全套件統一預設(dfTimeoutMs=300000), 各轉接器一致令呼叫方無須記多套數字
    let timeoutMs = readTimerMs(opt, 'timeoutMs', dfTimeoutMs)

    //optCli, 剔除本轉接器自用鍵後原樣轉傳, 令呼叫端可用execCli全部設定(例如onStdout、maxBuffer)
    let optCli = omitOwn(opt, OWN_KEYS) //無原型(2026-12-14 dai1158 第1159項: lodash omit之結果為一般物件, 其後get(optCli, 'env')等讀未給之鍵會讀到被污染之Object.prototype)

    //key, 有效字串才啟用API金鑰模式(無效視同未給, 與全套件「無效回退預設」慣例一致; 未給時env原樣交runExecCli, 行為與舊版相同)
    //給了而無效(非字串: 數字、物件、包裝物件、已撤銷之Proxy等)以params回報、不起子進程: 不靜默改走登入態(訂閱)或繼承之環境金鑰(帳本R-KEYOPT-1); 未給(undefined、null、'')照舊
    let rkey = readKey(get(opt, 'key', null))
    if (rkey.err !== '') {
        return getErrorResult(rkey.err)
    }
    let key = rkey.key === '' ? null : rkey.key
    let hasKey = isestr(key)
    let maskKeys = [] //結果與回調須遮蔽之金鑰: opt.key, 或opt.env.ANTHROPIC_API_KEY全部大小寫變體之值, 或(opt.key與opt.env皆未給該變數時)子進程自本行程環境繼承之值(inheritedKeyOf)
    let ckKey = null //API金鑰在場(key，或opt.env.ANTHROPIC_API_KEY)時為該金鑰字串: 失敗結果加failureKind細分類與「沒額度」交叉確認(見檔頭)
    let isSub = false //訂閱路徑(未給key, 子進程亦收不到ANTHROPIC_API_KEY): 失敗時判定是否為訂閱額度用盡(見claudeLimitHit.mjs)
    if (hasKey) {

        //key含NUL字元無法放進環境變數: 回與金鑰相依之失敗(errorType 'exec'), 令遞補層換下一把; 不可放行至spawn(其失敗會被歸為與金鑰無關之spawn而整組跳過)
        if (key.includes('\u0000')) {
            return { ...getErrorResult('INVALID_KEY: key contains a NUL character and cannot be passed in an environment variable', 'exec'), failureKind: 'key-invalid' }
        }
        ckKey = key
        maskKeys = [key]

        //呼叫端env給了而非物件或不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 判定與訊息與runExecCli同(readEnvOpt, 四家一致; 帳本R-SAFEOPT-1規則10); 外來例外訊息可能夾帶key故先遮蔽
        let er = readEnvOpt(get(opt, 'env', null), 'env')
        if (er.err !== '') {
            return getErrorResult(redactApiKeyText(er.err, [key]))
        }
        optCli.env = buildKeyEnv(er.env === null ? {} : er.env, key)
    }
    else {

        //未給key: 呼叫端若以opt.env自行傳入ANTHROPIC_API_KEY(不建議, 見檔頭【勿以env傳金鑰並搭--bare】), 該金鑰亦參與失敗分類與交叉確認。
        //env物件只讀一次(取omit已取得之optCli.env, 不再讀opt.env; 以物化之副本交runExecCli, 令呼叫端getter不被讀兩次);
        //給了而非物件或不可讀者於此直接以params回報(判定與訊息同runExecCli之readEnvOpt; 2026-10-25外審#9: 不得交下層重讀而放行第二次讀取成功之物件); 未給env或無此鍵時env與行為完全不變
        let er = readEnvOpt(get(optCli, 'env', null), 'env')
        if (er.err !== '') {
            return getErrorResult(er.err)
        }
        if (er.env !== null) {
            optCli.env = er.env
            //取子進程實際所見之值: wsemi getEnvValue依平台決定大小寫(Windows不分, 多個大小寫變體並存取字典序第一個, 同Node傳給子行程者)
            let hit = getEnvValue(er.env, 'ANTHROPIC_API_KEY')
            let ek = (hit === null) ? null : hit.value
            if (isestr(ek) && !ek.includes('\u0000')) {
                ckKey = ek
            }

            //遮蔽對象: 全部名稱(不分大小寫, Windows環境變數名不分大小寫而子進程只見其一)相符者之值, 不只分類用之第一個(2026-11-24 tdai4b; 帳本R-REDACT-3)
            maskKeys = Object.keys(er.env)
                .filter((k) => normName(k) === normName('ANTHROPIC_API_KEY'))
                .map((k) => er.env[k])
                .filter((v) => isestr(v) && !v.includes('\u0000'))
        }

        //繼承: opt.env未給或未含該名稱時, 子進程自本行程環境繼承ANTHROPIC_API_KEY(claude CLI即以之計費), 其值亦遮蔽(2026-11-25 t628; 帳本R-REDACT-3);
        //呼叫當下該變數不存在(或過短)時maskKeys維持空陣列, 回調與結果原樣(行為與修前相同); 僅供遮蔽, 不改變失敗分類(ckKey)
        maskKeys = [...maskKeys, ...inheritedKeyOf(er.env)]
        isSub = !hasApiKeyInChild(er.env)
    }

    //onStdout／onStderr(如把串流寫入stdout.log): API金鑰在場(opt.key, 或只給opt.env.ANTHROPIC_API_KEY; 2026-11-24 tdai4b起兩者同一路徑)時包串流遮蔽器,
    //回調收到已遮蔽文字(stdout只遮蔽金鑰本身, stderr另遮蔽金鑰樣式集與內建憑證樣式, 與結果物件同規則; 以列為單位, 結束時補送最後一段);
    //須先於下方之尾段記錄包裝(其收原文、只供分類, 不外送)
    let flushStreams = maskKeys.length > 0 ? maskStreamCallbacks(optCli, maskKeys) : null

    //輸出尾段記錄(API金鑰在場或訂閱路徑): execCli失敗結果之stdout只留前500字元, stream-json之result事件在尾端會被截掉, 故另錄尾段供分類(不外送、不改變呼叫端回調所見);
    //於每次嘗試開始時清空, 只看最後一次嘗試: 不清空則前次之額度字樣殘留, 重試後他因失敗(如離開碼1)被誤標'quota'
    let tap = { stdout: createTail(TAP_STDOUT_CHARS), stderr: createTail(TAP_STDERR_CHARS) }
    let billed = false //前次嘗試之輸出是否已證明所給之金鑰計費過(供「沒額度」之判讀)
    if (ckKey !== null || isSub) {
        for (let [name, t] of [['onStdout', tap.stdout], ['onStderr', tap.stderr]]) {
            let fn = get(optCli, name, null)
            optCli[name] = (chunk) => {
                t.push(chunk)
                if (isfun(fn)) {
                    fn(chunk)
                }
            }
        }
        onAttemptStart(optCli, () => {
            billed = billed || (ckKey !== null && hasBilledOutput(tap.stdout.text())) //清空前先記下前次嘗試之計費證據
            tap.stdout.reset()
            tap.stderr.reset()
        })
    }

    //execCli(經runExecCli: 自訂validate拋錯視同驗證失敗、失敗結果補上機器可讀之errorType, 見runExecCli.mjs), prompt一律走stdin
    //spawnGate(使用端給之守門設定, 原樣留在optCli)與spawnGateKind交runExecCli於每次spawn前守門(見cliSpawnGate.mjs; claude預設不限)
    //diagSecrets: 本次注入之金鑰(opt.key或opt.env.ANTHROPIC_API_KEY), 失敗診斷尾段(errorDetail、error文字)據以精確遮蔽(另有sk-ant-樣式遮蔽, 見failureDiag.mjs)
    let r = await runExecCli(exe, args, {
        ...optCli,
        input: prompt,
        timeoutMs,
        spawnGateKind: 'claude',
        diagSecrets: maskKeys,
    })

    //補送串流遮蔽器保留之尾端; 回調拋錯不得使本函數reject(其錯誤屬呼叫端回調, 補送內部已吞掉)
    if (flushStreams !== null) {
        flushStreams()
    }

    //API金鑰在場(opt.key, 或只給opt.env.ANTHROPIC_API_KEY)時遮蔽結果中的金鑰(皆未給時結果原樣, 見檔頭【key之不外洩】)
    let out = maskKeys.length > 0 ? redactResult(r, maskKeys) : r

    //訂閱路徑之一般執行失敗: 額度用盡者改標errorType 'quota', 帶failureDetail與可得之limitUntil(與dispatchOpencode之同名欄位同義);
    //不帶failureKind: 遞補層對claude訂閱條目以額度帳(依帳號)略過, 帶'no-credit'會另加不分帳號之冷卻
    if (isSub && out.ok !== true && out.errorType === 'exec') {
        let hit = claudeLimitHitOf(tap.stdout.text(), tap.stderr.text())
        if (hit !== null) {
            out = { ...out, errorType: 'quota', failureDetail: limitDetailOf(hit.detail), ...(hit.until !== null ? { limitUntil: hit.until } : {}) }
        }
    }

    //API金鑰在場之失敗: 加failureKind細分類, 「沒額度」以REST交叉確認(成功結果與訂閱路徑不經此處)
    if (ckKey !== null && out.ok !== true) {
        out = await addFailureKind(out, r, ckKey, tap, {
            enabled: rcc.value !== false, //已於前段驗為未給或布林(規則11); 未給為true
            fetch: rfetch.value, //已於前段驗為未給或函數(規則11)
            baseURL: get(opt, 'crossCheckBaseURL', null),
            model: get(opt, 'crossCheckModel', null),
            timeoutMs, //整次嘗試之上限: 交叉確認只用扣除CLI已耗時後之剩餘時間(見addFailureKind)
            billed,
        })
    }
    return out
}


export default dispatchClaude
export { inheritedKeyOf } //內部函數, 匯出供單元測試直測(不列入套件匯出, 見WDispatchAi.mjs)
