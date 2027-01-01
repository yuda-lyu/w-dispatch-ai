import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import delay from 'wsemi/src/delay.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import execCli from 'wsemi/src/execCli.mjs'
import getTrace from 'wsemi/src/getTrace.mjs'
import { attachErrorType } from './getErrorType.mjs'
import { isTimeoutFail } from './failReason.mjs'
import getErrorResult from './getErrorResult.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import cliSpawnGate, { DEFAULT_MIN_ATTEMPT_MS } from './cliSpawnGate.mjs'
import { orStop, maxMinAttemptMs } from './gateHints.mjs'
import readTimerMs from './readTimerMs.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { judgeTruncated } from './checkTruncation.mjs'
import { awaitUserFn, callHookSync, validateNote } from './callUserFn.mjs'
import { readEnvOpt } from './readSafeOpt.mjs'
import { addErrorDetail, withOutputInfo, createTailCapture } from './failureDiag.mjs'
import { readAttemptHints, retryFits, capByHints, createCutTracker } from './attemptDeadline.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import { snapOwn, snapChain, mergeOwn, ownGet } from './ownObj.mjs'
import fixPaths from './fixPaths.mjs'
import { cwdNow } from './toAbsPath.mjs'


// runExecCli.mjs — CLI類轉接器呼叫wsemi之execCli之單一入口(四家轉接器共用, 規則只寫一處)
//
// 【validate由本層判定(2026-10-16起, 帳本R-USERFN-2)】本套件之timeoutMs為「單次嘗試」時限(README之Timeout總覽),
//   且遞補層把剩餘預算壓進timeoutMs; 自訂validate可回傳Promise, 其等待須與子進程共用同一次嘗試之時限,
//   否則單次嘗試可達2×timeoutMs而突破budgetMs(2026-10-14實測budgetMs 3000 → 5093ms)。wsemi之execCli於子進程結束時才呼叫validate
//   且不受timeoutMs約束(永不落定之validate令execCli永不落定), 亦不提供該次嘗試之起點, 故本層不把validate交execCli:
//   以maxRetries之剩餘次數呼叫execCli(不帶validate, 非驗證之失敗與其重試由execCli自理),
//   成功後於本層以「timeoutMs − 該次子進程耗時」為上限等待驗證; 驗證不過且尚有次數時依wsemi同一公式延遲後重試。
//   驗證失敗結果之形狀同wsemi(stdout/stderr截斷500、code 0、error恰為OUTPUT_VALIDATION_FAILED), stderr前綴
//   'validate threw: <訊息>'(拋錯、reject)或'validate timed out: did not settle within <N>s'(逾時); durationMs含驗證時間;
//   註記只屬該次結果(重試不殘留前次訊息)。規則字串('nonempty'等)以wsemi之buildOutputValidator判定(execCli亦以它建立驗證函數)。
//   判定不依賴wsemi是否承接Promise(降版亦不靜默放行)。
//
// 【自wsemi複製之部分(來源: wsemi 1.9.16之src/execCli.mjs; 帳本R-USERFN-2之Q3來源記錄)】wsemi改下列任一項時須同步本檔,
//   測試unit-userFnValidate之「CLI驗證失敗之結果形狀、attempts與重試間隔與wsemi之execCli一致」把兩者釘在一起:
//   ①重試間隔Math.min(retryDelayMs × 已嘗試次數, 15000)(:562-566) ②maxRetries無效回退0、retryDelayMs無效回退5000(:522-536)
//   ③驗證失敗結果{ ok, stdout, stderr, code: 0, error: 'OUTPUT_VALIDATION_FAILED', failReason: 'validate'(wsemi 1.9.114起), durationMs, pid }與stderr前綴之組法(:352-370), attempts(:589)
//   ④截斷500之optTruncate(:33-36)
//   已知差異(2026-10-16外審): 驗證失敗後重呼execCli時, 其後「非驗證之失敗」之重試間隔由execCli以其本次呼叫內之次數計(自1起算),
//   故「驗證不過→非零離開→…」之混合序列中, 後段間隔短於整輪以已嘗試次數計之公式(attempts與成敗判定不受影響);
//   要完全一致須由本層逐次呼叫execCli(maxRetries 0)並複製其不重試判準——遞補層有期限時已由本層接管(見下【期限約束重試】), 無期限時仍為上述已知差異。
//
// 【期限約束重試(2026-11-11 da402／di402; 帳本R-COOL-4)】遞補層有期限(budgetMs)時經內部鍵attemptHints傳{ deadlineAt, minAttemptMs, entryTimeoutMs }(見attemptDeadline.mjs):
//   ①非驗證失敗之重試受期限約束——修前無驗證路徑之重試在wsemi execCli內部而不看期限(探測P7: budgetMs 1500、牆鐘3327、3次請求):
//     無驗證路徑經execCli之重試接縫(2026-12-03 da837起, 見下【重試接縫】; 原為本層逐次呼叫execCli〔maxRetries 0〕之接管迴圈);
//     有驗證路徑本層接管: 交execCli之maxRetries為0, 由本層逐次呼叫並沿用execCli之不重試判準(以其觀察事件done之reason: 'spawn'／'enoent'／'code2'不重試, 'exhausted'可重試)
//     與間隔公式(retryDelayMs×跨驗證輪次之累計嘗試次數, 上限15000ms), 每次重試前重新守門(不改用接縫之理由見【重試接縫】④);
//   ②每次重試之逾時以期限封頂, 「剩餘 − 退避 < minAttemptMs」即不再重試(驗證重試亦同); 無驗證路徑之重試不重新守門(同修前execCli內部重試之已知限制);
//   ③封頂之標記: 最後一次嘗試以逾時結束(TIMEOUT開頭或validate timed out)且其逾時由遞補層期限決定(< entryTimeoutMs, 且非呼叫端自給之spawnGate.deadlineAt早於遞補層期限所致——兩者取早後由誰決定即依誰判)、
//     先前之重試沒有以足額逾時者, 結果加cutByDeadline與appliedTimeoutMs, 由遞補層裁定是否為budget-cut(見dispatchAiFallback檔頭【封頂逾時】)。
//   未給attemptHints(直呼轉接器、遞補層無期限)者與修前逐位元相同。
//
// 【env不可讀】呼叫端env物件不可讀(拋錯之getter、已撤銷之Proxy)者, 於啟動前以params回報(四家同; opencode於自身組env時同判);
//   可讀者以物化之淺層副本交execCli(只讀一次; 自有可列舉屬性, 同wsemi之buildSpawnEnv)。
//
// 【spawn守門(2026-11-04 Gitea #67; 見cliSpawnGate.mjs)】四家轉接器經本層統一於「每次spawn前」呼叫cliSpawnGate(轉接器只傳spawnGateKind與使用端之spawnGate, 皆為本層自用鍵, 不轉傳execCli):
//   無validate: 守門一次後以execCli自理之重試跑(execCli內部之非驗證失敗重試不重新守門, 已知限制); 有validate: 每次(含驗證不過後之重試)spawn前各守門一次。
//   守門等待不計入timeoutMs: 守門實際運作過(outcome非'off')且有deadlineAt(遞補層之budgetMs經spawnGateHints, 或使用端自給之spawnGate物件;
//   兩者皆有時取較早者——2026-11-11 排程第417項, 主控裁示甲; 修前使用端之值優先, 其值較晚時可越過budgetMs)者, spawn之timeoutMs以剩餘預算封頂, 令等待計入budgetMs;
//   守門未運作(關閉、預設不限之kind、假exe)時timeoutMs原值不動, 與修前逐位元相同。守門中止(shouldStop)回errorType 'aborted'。
//   實際等過或fail-open時結果加gateWaitedMs(驗證重試時為合計)與gateFailOpen; 未等待者不加欄位。cliSpawnGate永不reject, 此處另以try/catch為最後防線(守門失敗一律放行)。
//
// 【輸出重整與截斷(2026-11-04 da78, Gitea #78)】本層自用鍵reshapeResult(函數(execCli結果)=>結果)由轉接器傳入, 對execCli之每個結果(成功與否皆然)
//   在驗證之前套用, 拋錯一律沿用原結果; 目前僅dispatchOpencode使用(把`--format json`之事件流還原為預設格式之文字並讀出終止原因, 見parseOpencodeEvents.mjs)。
//   重整後之結果若帶truncated:true(終止原因為length／content_filter), 於驗證之前以checkTruncation之judgeTruncated裁定(與REST轉接器同一規則):
//   預設失敗(errorType 'incomplete', error以INCOMPLETE_RESPONSE開頭, 結果帶truncated、finishReason), 不驗證、不重試——同提示詞同上限必然再截斷;
//   呼叫端明示acceptTruncated:true才放行length(可見輸出為空與content_filter仍一律失敗), 放行後照常驗證, 結果標truncated:true。
//   未給reshapeResult者此段全不作用, 與修前逐位元相同。
//
// 【暫時性錯誤重試(2026-11-05 Gitea #85; 帳本R-SPAWNGATE-5; 只對spawnGateKind為'opencode')】opencode實例同瞬間啟動時, 偶因本機sqlite資料庫鎖競爭而立即失敗(離開碼1, 訊息含「database is locked」);
//   這類失敗幾秒內即回、與額度或模型無關, 換家(遞補層)是浪費且改變觀點組成, 而maxRetries預設0(其設計考量是逾時乘以次數)不涵蓋。故本層對這個已知字樣多給一次同家重試:
//   ①辨識(isTransientFailure): 失敗(ok非true)、非逾時(error不以TIMEOUT開頭)、失敗耗時durationMs < 15秒(很快)、且stderr含`database is locked`(不分大小寫)——或stdout含type為error之事件行且該行含此字樣
//      (`--format json`且未經還原者; detectTruncation還原後之錯誤已併入stderr)。stdout之純文字不算(模型輸出可能談到資料庫)。正規式為內部常數、不開放可配置, 日後真有第二個已知字樣再開;
//   ②獨立於maxRetries、不佔其次數: 該次重試單獨跑一次(execCli之maxRetries 0), 其attempts計入結果之attempts(照實累計)但不計入驗證重試之次數預算; 每次呼叫至多一次(整個呼叫鏈共用一次額度, 含有validate時之各輪);
//   ③重試前先等延遲(預設2000ms)並再過守門(含放行最小間隔; 守門等待照常計入deadlineAt): 無validate與有validate兩路皆然;
//   ④不重試之情形: spawnGateKind非'opencode'(claude／codex／antigravity與未給kind者行為不變)、逾時、失敗很慢、其他錯誤字樣、stdout已有tool_use事件(工具已執行, 重試會重跑整個提示詞而重做副作用)、截斷(incomplete)、驗證失敗、shouldStop成立(取spawnGate物件之shouldStop, 否則遞補層提示;
//      回原失敗而非ABORTED)、遞補層預算不足(有deadlineAt時, 剩餘 − 重試延遲 < minAttemptMs)。仍失敗則原樣交遞補層(errorType仍為'exec', 結果形狀只多attempts之累計);
//   ⑤opt.transientRetry({ delayMs, fastMs })為測試用注入(非預期之值逐鍵改用預設, K3), 不轉傳execCli; 一般呼叫端不必給;
//   ⑥觀察回調: 決定重試時(等延遲之前)經opt.onTrace(與execCli同一回調, 凍結事件、同步、拋錯忽略、未給時不組事件)發出 'transient-retry' { n(已嘗試次數), ms(重試延遲), durationMs(該次失敗耗時) },
//      令測試與診斷能以事件為同步點(dspec〈計時器相關函數之觀察回調與測試〉); 事件不含輸出內文。
//
// 【命中即不重試stopRetryIf(2026-11-15 wda156, Gitea #156; 帳本R-OCLIMIT-1)】本層自用鍵stopRetryIf(函數(結果)=>Boolean, 轉接器傳入, 不轉傳execCli; 目前僅dispatchOpencode使用:
//   該次嘗試之stderr已見主要請求之免費池用盡／免費層429錯誤列並已樹狀終止子行程, 見opencodeLimit.mjs)。每次execCli結果出來後判定, 真即該次結果為最終結果:
//   不再依maxRetries重試、不做暫時性重試、不驗證(子行程於終止前自行以0結束者亦不等驗證, 原樣回傳由轉接器改標為失敗——驗證可能永不落定, 外審terra #1)。
//   呼叫端之maxRetries以rd.int(iseint count, 與execCli判定相同)判定,非有效次數(Infinity、'0x10'、超過4294967295等)視為0而不重試、不接管(外審terra #11; 2026-11-22 排程第446項: 驗證路徑之重試迴圈亦同, 修前Infinity使驗證近乎無限重試);
//   暫時性重試輪之失敗不再重試(修前其為單獨一次execCli呼叫; 外審terra #12); stopRetryIf在場時暫時性錯誤之判定不看stderr之日誌列(外審terra #13)。
//   給了stopRetryIf且maxRetries>0時, 非驗證失敗之重試經execCli之重試接縫判停(見下【重試接縫】; wsemi 1.9.94以前之execCli內部重試無法中途喊停〔被終止之子行程離開碼為1, 屬其可重試者〕,
//   2026-11-15至2026-12-02由本層接管〔交execCli之maxRetries為0、逐次呼叫並重現其觀察事件〕): 無驗證路徑之各次重試沿用首次之逾時、不重新守門(同execCli內部重試);
//   有驗證路徑無期限時以一次execCli呼叫(maxRetries之剩餘次數)先用完非驗證失敗之重試, 之後才考慮暫時性重試(修前順序; 有期限者沿既有之「暫時性重試先、接管重試後」)、
//   間隔以該次呼叫內之次數計、不重新守門——即修前之execCli內部重試(2026-11-15外審agy-hydrogen #5／#6所要求之順序與事件序列, 由execCli原生提供)。
//   maxRetries為0(預設)或未給stopRetryIf者與修前逐位元相同。回調為同步判定: 拋錯、回傳Promise或非true皆視為否。
//
// 【重試接縫(2026-12-03 da837; wsemi 1.9.95之execCli之opt.stopRetryIf／opt.beforeRetry; 對照表: wsemi第835項報告〈w-dispatch-ai改用對照〉)】
//   ①何時用: 無驗證路徑且maxRetries>0且(遞補層有期限或給了stopRetryIf); 有驗證路徑無期限而給了stopRetryIf時之每次execCli呼叫(暫時性重試輪除外)。其餘路徑不帶接縫, 與修前逐位元相同。
//   ②stopRetryIf(execCli於某次嘗試失敗而將重試時、retry事件與等待之前呼叫): 對該次結果套shape(重整與截斷裁定), 截斷(incomplete)、重整後為成功、本層stopRetryIf命中、
//     或「剩餘 − 退避(info.delayMs) < minAttemptMs」(有期限時)即中止, 以該次結果為最終結果; 同時記該次之逾時與結果供封頂標記(首次之callerBound沿用守門, 重試輪為false);
//     中止之該次已套過shape, 結束後沿用(reshapeResult每次嘗試只套一次, 同修前之接管)。
//     本層自用鍵之可觀察差異(對呼叫端之結果與事件無影響; 外審neon #4): stopRetryIf與reshapeResult收到之結果其attempts為execCli至今之累計(修前接管各次為1; 使用端皆不讀此欄);
//     未經接縫中止之最後一次嘗試, 其done事件先於reshapeResult(修前接管為後; 同非接縫路徑之既有順序); 接縫之間隔以本層判定之retryDelayMs交execCli(同有驗證路徑),
//     故呼叫端給了無效之retryDelayMs且debug為true時, execCli不再對原值印警告(修前接管交原值而印)。
//   ③beforeRetry(僅有期限; 等待之後、啟動之前): 回{ timeoutMs: 以期限封頂之逾時(capByHints) }, 不重新守門(同execCli內部重試)。
//   ④保留之接管(有驗證且有期限; 對照表12b): 不改用接縫, 因三項無法由接縫等價取得——退避以跨驗證輪次之累計次數計(execCli以該次呼叫內之次數計, 接縫不能縮短其等待);
//     修前每次重試為獨立之execCli呼叫, 呼叫端所見為每次attempt 1／done 1而無retry事件(改用接縫須在onTrace刪retry、重編attempt、補發done, 即本輪刪除之事件重現);
//     「先判暫時性重試、後接管重試」之順序與每次重試前之守門(可中止回ABORTED)須以stopRetryIf中止後再由本層續跑——皆須重建原接管之機制, 故保留(逐位元相同)。
//   ⑤觀察事件: 由execCli原生發出(attempt之n累計、重試前retry{ n, ms }、只一則done); 經接縫中止時execCli之done之reason為'stopped', 本層於onTrace包裝內對應回'exhausted'
//     (修前之接管於同一情形, 其逐次呼叫〔maxRetries 0〕之done為'exhausted'), 呼叫端所見不變。
//   ⑥呼叫端給之opt.stopRetryIf為本層自用鍵(同修前); opt.beforeRetry亦為本層自用鍵, 不轉傳execCli(wsemi 1.9.94無此鍵, 修前無作用; 轉傳則於非接縫路徑生效而改變重試, 呼叫端不得藉之干預)。
//
// 【失敗診斷與成功欄位(2026-11-08 da110, Gitea #110; 規則與實查見failureDiag.mjs檔頭)】本層於每個最終結果(withGate)統一補:
//   ①失敗(errorType 'exec'或'timeout', 即非零離開、訊號結束、逾時)加errorDetail{ exitCode, stderrTail, stdoutTail? }, 且execCli原生error形狀(`Exit code N`、`Signal: X`、`TIMEOUT after Ns`)
//     寫成`<原始>: <尾段>`(stderr空且為Exit code時退用stdout尾段——claude把失敗訊息印在stdout); stdout／stderr／errorType等既有欄位不動, errorType於補原因之前已決定;
//     spawn、params、validation、incomplete、aborted不加(它們的error已自足或與子進程輸出無關)。
//   ②成功加finish(終止原因, 取不到為'unknown')與outputChars(stdout字元數), 已有者不覆寫(reshapeResult可先給finish)。
//   尾段來源: 本層包onStdout／onStderr／onTrace擷取每次嘗試(spawn事件重置)輸出之最後4096字元(execCli失敗結果之stderr欄位只留前1000字元、逾時前500字元, 真正的尾端不在其中);
//   呼叫端自給之回調照常呼叫(非函數者視同未給, 同execCli), 回調內容與時機不變。機密值遮罩: opt.diagSecrets(字串陣列, 轉接器傳入本次注入之金鑰)＋樣式遮罩, 見failureDiag.mjs。
//   reshapeResult可於結果帶diagStderr／diagStdout(轉接器還原之完整文字, 優先於擷取), 本層取用後自結果移除。
//
// 【不reject】wsemi>=1.9.15之execCli對spawn同步錯誤回結果物件(code null、pid undefined、attempts 1),
//   本函數不另包try/catch(四家一致, 見getErrorType.mjs之isSpawnFail)。
//
// 【失敗結果補errorType】僅機械可判者, 見getErrorType.mjs。


//optTruncate, 同execCli: 刪節號後標註原始總長度
let optTruncate = {
    funWithMsg: (str) => `(truncated, total ${str.length} chars)`,
}


//MAX_RETRY_DELAY_MS, 同execCli之重試間隔上限
let MAX_RETRY_DELAY_MS = 15000


//暫時性錯誤(見檔頭【暫時性錯誤重試】): 辨識用正規式(內部常數, 不開放配置)與預設值
let TRANSIENT_RE = /database is locked/i
let TOOL_USE_RE = /"type"\s*:\s*"tool_use"/
let LOG_LINE_RE = /(?:^|\s)level=(?:DEBUG|INFO|WARN|ERROR)(?:\s|$)/ //opencode日誌列(--print-logs印到stderr者)
let TRANSIENT_RETRY_DEFAULTS = { delayMs: 2000, fastMs: 15000 }
let TRANSIENT_KIND = 'opencode'


/**
 * 判斷失敗結果是否為「opencode本機資料庫鎖競爭」之暫時性錯誤(失敗、非逾時、失敗很快、stdout無tool_use事件、stderr或type為error之stdout事件行含`database is locked`)
 *
 * @param {Object} r 輸入execCli(或經重整)之結果物件
 * @param {Number} [fastMs=15000] 輸入「很快」之門檻毫秒，失敗耗時(durationMs)須小於此值；無durationMs者無從判斷，視為否
 * @param {Boolean} [skipLogLines=false] 輸入stderr中之opencode日誌列(含`level=DEBUG|INFO|WARN|ERROR`)是否不算布林值，true代表只看日誌列以外之行(本轉接器自動補--print-logs時用，令判定同修前〔修前日誌寫入日誌檔、不在stderr〕；2026-11-15 外審terra #13)，預設false
 * @returns {Boolean} 回傳是否為暫時性錯誤之布林值
 * @example
 *
 * import { isTransientFailure } from './src/runExecCli.mjs'
 *
 * console.log(isTransientFailure({ ok: false, code: 1, error: 'Exit code 1', stderr: 'Error: Unexpected error database is locked', stdout: '', durationMs: 900 }))
 * // => true
 *
 * console.log(isTransientFailure({ ok: false, code: 1, error: 'TIMEOUT after 300s', stderr: 'database is locked', stdout: '', durationMs: 900 }))
 * // => false (逾時不算)
 *
 */
function isTransientFailure(r, fastMs = TRANSIENT_RETRY_DEFAULTS.fastMs, skipLogLines = false) {
    if (!isobj(r) || r.ok === true) {
        return false
    }
    if (isTimeoutFail(r)) { //逾時不算(execCli之失敗結果依failReason, 無者依error以TIMEOUT開頭; 見failReason.mjs)
        return false
    }
    let d = get(r, 'durationMs', null)
    if (!isnbr(d) || !(d < fastMs)) {
        return false
    }
    let so = get(r, 'stdout', '')
    if (isstr(so) && TOOL_USE_RE.test(so)) {
        return false
    }
    let se = get(r, 'stderr', '')
    if (isstr(se) && TRANSIENT_RE.test(se)) {
        if (skipLogLines !== true) {
            return true
        }
        if (se.split('\n').some((l) => TRANSIENT_RE.test(l) && !LOG_LINE_RE.test(l))) {
            return true
        }
    }
    if (isstr(so) && so.includes('"error"')) {
        for (let line of so.split('\n')) {
            if (/"type"\s*:\s*"error"/.test(line) && TRANSIENT_RE.test(line)) {
                return true
            }
        }
    }
    return false
}


/**
 * CLI類轉接器呼叫execCli之單一入口：validate由本層判定(回傳Promise者與子進程共用該次嘗試之timeoutMs)，失敗結果補上errorType
 *
 * @param {String} exe 輸入執行檔名稱或路徑字串
 * @param {Array} args 輸入參數字串陣列
 * @param {Object} [opt={}] 輸入execCli設定物件，validate以外原樣轉傳(env以物化之淺層副本轉傳)；validate可為規則字串、(stdout)=>Boolean或回傳Promise之函數，回傳Promise者至多等待「timeoutMs − 該次子進程耗時」
 * @param {Object} [opt.transientRetry] 輸入暫時性錯誤重試之注入設定{ delayMs(重試前延遲毫秒，預設2000), fastMs(「失敗很快」之門檻毫秒，預設15000) }，僅供測試，非預期之值逐鍵改用預設；暫時性錯誤重試只在spawnGateKind為'opencode'時作用，見檔頭
 * @returns {Promise} 回傳Promise，resolve回傳execCli之結果物件(durationMs含驗證時間)，失敗時另帶errorType；env不可讀時回params錯誤結果；spawnGateKind為'opencode'且遇暫時性錯誤(database is locked)時多重試一次，attempts為兩段之和；本函數不會reject
 * @example
 * //need test in nodejs
 *
 * import runExecCli from './src/runExecCli.mjs'
 *
 * let r = await runExecCli(process.execPath, ['-e', 'process.stdout.write("x")'], {
 *     validate: async () => {
 *         throw new Error('boom')
 *     },
 * })
 * console.log(r.ok, r.error, r.errorType, r.stderr)
 * // => false 'OUTPUT_VALIDATION_FAILED' 'validation' 'validate threw: boom'
 *
 * let r2 = await runExecCli(process.execPath, ['-e', 'process.stdout.write("x")'], {
 *     timeoutMs: 2000,
 *     validate: () => new Promise(() => {}),
 * })
 * console.log(r2.ok, r2.errorType, r2.stderr.indexOf('validate timed out: did not settle within'))
 * // => false 'validation' 0
 *
 */
async function runExecCli(exe, args, opt0 = {}) {

    //交接選項物件之入口快照(2026-12-14 dai1158 第1159項; 帳本R-OWNOPT-1): 本層為內部交接點(四家轉接器、遞補層與測試皆以物件字面值、展開或omit組成opt, 其原型為Object.prototype),
    //其後以lodash get讀「未給之鍵」會沿原型鏈讀到被污染之Object.prototype(例: 污染validate使成功結果回errorType 'validation'; 污染env、spawnGate、diagSecrets、onTrace亦然)。
    //故先取自有屬性快照(無原型; 每個自有鍵只讀一次; 同派工入口之readOwnOpt all模式: 非一般物件或任一自有鍵讀取拋錯即以固定訊息回params, 不回顯值), 其後之get與展開讀的都是快照;
    //轉交execCli之base與每次呼叫之設定物件亦為無原型(wsemi execCli對cwd、input、stopRetryIf、beforeRetry等未給之鍵以屬性存取讀取)
    //例外: 呼叫端以Object.create(自訂原型)給者(其原型鏈在Object.prototype之前; 測試unit-runExecCliRetrySeam S1釘住其retryDelayMs亦採用, 外審neon #3)先展平為無原型快照(沿鏈至Object.prototype之前, 每鍵一次),
    //Object.prototype本身之鍵不取, 故污染時結果不變
    let src0 = opt0
    try {
        let pr0 = opt0 !== null && typeof opt0 === 'object' && !Array.isArray(opt0) ? Object.getPrototypeOf(opt0) : null //已撤銷之Proxy、getPrototypeOf陷阱拋錯者亦在try內
        if (pr0 !== null && pr0 !== Object.prototype) {
            src0 = snapChain(opt0) //原型鏈超過上限(含循環)亦拋錯
        }
    }
    catch {
        return getErrorResult('opt is not readable: a property is unreadable') //固定訊息(不轉述例外文字)
    }
    let rown = readOwnOpt('w-dispatch-ai runExecCli', src0, [], [], { all: true })
    if (rown.err !== '') {
        return getErrorResult(rown.err)
    }

    //相對路徑(cwd、spawnGate.ticketDir)於呼叫當時定案, 未給cwd者固定為呼叫當時之工作目錄(帳本R-LATEPATH-1):
    //守門等待、重試延遲與重試皆在其後, 期間使用端切換工作目錄不得令子行程於他處執行
    let opt = fixPaths(rown.o)
    if (get(opt, 'cwd', null) === null) {
        let c = cwdNow()
        if (c !== null) {
            opt.cwd = c
        }
    }

    //env, 給了而非物件(字串、數字、陣列等)或不可讀以params回報(帳本R-SAFEOPT-1規則10: 不視為未給而令子行程悄悄繼承process.env; 與額度讀者之env同一判定readEnvOpt);
    //未給(undefined、null)原樣交execCli; 可讀之物件以物化之副本交execCli(只讀一次)
    let envRaw = get(opt, 'env', undefined)
    let er = readEnvOpt(envRaw, 'env')
    if (er.err !== '') {
        return getErrorResult(er.err)
    }
    let envValue = er.env === null ? envRaw : er.env

    //validator, 規則字串與自訂函式皆由本層判定; 無有效規則則不驗證
    //timeoutMs, 兩路(有無validate)同一預設: 1～2147483647之整數才採用, 無效(含超過計時器上限)回退全套件統一之dfTimeoutMs(四家轉接器皆已正規化後傳入, 此為直呼本函數時之一致性;
    //判定同wsemi execCli(1.9.59起iseint之timer), 但無效時用本套件之預設而非execCli自有之120000, 不夾上限; 帳本R-TIMEOUT-1)
    let timeoutMs = readTimerMs(opt, 'timeoutMs', dfTimeoutMs)

    //spawnGate／spawnGateKind為本層自用鍵(不轉傳execCli): 每次spawn前經cliSpawnGate守門(見cliSpawnGate.mjs); kind未給(直呼本函數)則不守門
    //spawnGateHints為遞補層傳入之提示({ shouldStop, deadlineAt, minAttemptMs }, 見dispatchAiFallback), 令預設情形下守門等待亦可被中止、計入budgetMs
    let sgKind = get(opt, 'spawnGateKind', null)
    let sg = get(opt, 'spawnGate', undefined)
    let sgHints = get(opt, 'spawnGateHints', null)
    let gateWaitedMs = 0 //各次守門等待之合計
    let gateFailOpen = false
    //遞補層之期限提示(內部鍵attemptHints, 見attemptDeadline.mjs與檔頭【期限約束重試】): 有期限時重試受期限約束, 最後一次逾時由期限決定者標記cutByDeadline
    let hints = readAttemptHints(opt)
    let cut = createCutTracker(hints)

    //有效期限(2026-11-11 排程第417項, 主控裁示甲): 呼叫端自給之spawnGate.deadlineAt與遞補層經spawnGateHints傳入之期限(由budgetMs換算)皆有效時取較早者
    //(修前呼叫端之值優先, 其值較晚時守門等待與放行後之首次spawn可越過遞補層之budgetMs); 只有一者有效則用該者; 皆無回at: null。
    //期限之來源只這兩個(與修前相同): attemptHints不併入封頂與暫時性重試之預算判斷——它另由retryFits約束重試(含其自帶之minAttemptMs);
    //遞補層於守門運作時恆兩者同給同值, spawnGate:false時只給attemptHints而守門不運作, 若併入則暫時性重試之預算判斷會改採守門之預設minAttemptMs(外審terra #02)。
    //callerBound: 取早後由呼叫端之值決定(嚴格早於遞補層之期限; 相等視為遞補層)——封頂之標記依此判, 呼叫端期限所致者不得標記為遞補層封頂(budget-cut);
    //遞補層期限無spawnGateHints時, 比對基準退用attemptHints.deadlineAt(同修前之callerBelowDa; 僅影響標記, 不影響封頂)。
    //一次決定(封頂值與標記)只讀一次呼叫端物件: 呼叫端為可動態讀取之物件(getter), 分次讀取可使封頂值與標記分叉(外審terra #04), 故回傳之快照供同一次決定共用。
    //spawnGate為呼叫端物件, 讀取拋錯視為該來源無期限(另一來源仍生效)
    let daOf = (v) => (v !== null && v !== undefined && isenum(v, { gt: 0 }) ? cdbl(v) : null)
    let effDeadline = () => {
        let c = null
        let l = null
        try {
            c = daOf(ownGet(sg, 'deadlineAt', null)) //自有屬性單鍵讀取(sg為呼叫端物件、每次重讀; 不讀原型鏈)
        }
        catch {}
        try {
            l = daOf(ownGet(sgHints, 'deadlineAt', null))
        }
        catch {}
        if (c === null) {
            return { at: l, callerBound: false }
        }
        let ref = l !== null ? l : (hints !== null ? hints.deadlineAt : null)
        let callerBound = ref === null || c < ref
        if (l === null) {
            return { at: c, callerBound }
        }
        return { at: c < l ? c : l, callerBound }
    }

    //spawn之timeoutMs: 守門實際運作過且有有效期限(effDeadline: 遞補層之budgetMs與呼叫端自給期限取早)者, 以守門後之剩餘預算封頂, 令守門等待計入budgetMs(逾時仍自spawn起算);
    //守門未運作(off: 關閉、預設不限之kind、假exe)時一律原值, 與修前逐位元相同。ed為effDeadline之快照
    let capByDeadline = (ed) => {
        let da = ed.at
        if (da !== null) {
            //向下取整: 呼叫端自給之deadlineAt可為小數, 小數之timeoutMs交execCli會被其判為無效而改用120000(整數/計時器範圍之判定, 見castTimerMs)
            return Math.max(Math.min(timeoutMs, Math.floor(da - Date.now())), 1)
        }
        return timeoutMs
    }

    //enterGate: 回傳{ aborted, tmo, callerBound, ed }(tmo為該次spawn之timeoutMs; callerBound為守門後之封頂由呼叫端自給期限決定; ed為本次決定所用之期限快照,
    //守門未運作者亦附, 供暫時性重試輪另以期限封頂時沿用——同一次決定之封頂值與標記取自同一快照)
    let enterGate = async () => {
        let g = null
        try {
            g = await cliSpawnGate(snapOwn({ //無原型之交接物件(cliSpawnGate內另有入口快照)
                kind: sgKind,
                exe,
                spawnGate: sg,
                shouldStop: ownGet(sgHints, 'shouldStop', undefined),
                deadlineAt: ownGet(sgHints, 'deadlineAt', undefined),
                minAttemptMs: ownGet(sgHints, 'minAttemptMs', undefined),
            }))
        }
        catch {
            g = null //cliSpawnGate不reject, 此為最後防線: 守門失敗一律放行
        }
        let ran = g !== null && get(g, 'outcome', 'off') !== 'off'
        if (ran) {
            gateWaitedMs += get(g, 'waitedMs', 0)
            gateFailOpen = gateFailOpen || get(g, 'failOpen', false) === true
        }
        let ed = effDeadline()
        return { aborted: get(g, 'aborted', false) === true, tmo: ran ? capByDeadline(ed) : timeoutMs, callerBound: ran && hints !== null && ed.callerBound, ed }
    }
    //輸出尾端擷取與機密值名單(失敗診斷用, 見檔頭【失敗診斷與成功欄位】): 擷取器於每次嘗試開始時重置, 故取到的是最後一次嘗試之輸出
    let cap = createTailCapture()
    let diagSecrets = (Array.isArray(get(opt, 'diagSecrets', null)) ? opt.diagSecrets : []).filter((v) => isestr(v))

    //finalize: 最終結果統一補欄位——取走reshapeResult帶來之diagStderr／diagStdout提示(不論成敗皆自結果移除); 失敗加errorDetail與原因, 成功加finish與outputChars
    let finalize = (r) => {
        let hasHint = Object.prototype.hasOwnProperty.call(r, 'diagStderr') || Object.prototype.hasOwnProperty.call(r, 'diagStdout')
        let hintErr = hasHint ? r.diagStderr : undefined
        let hintOut = hasHint ? r.diagStdout : undefined
        let rr = r
        if (hasHint) {
            rr = { ...r }
            delete rr.diagStderr
            delete rr.diagStdout
        }
        if (get(rr, 'ok', false) === true) {
            return withOutputInfo(rr)
        }
        return addErrorDetail(rr, {
            stderr: isstr(hintErr) ? hintErr : cap.err(), //提示為空字串者(轉接器還原後確實為空)不退用原始擷取(如json事件流), 由addErrorDetail退回結果欄位
            stdout: isstr(hintOut) ? hintOut : cap.out(),
            secrets: diagSecrets,
            prefer: sgKind === 'claude' ? 'stdout' : 'stderr', //claude把失敗訊息印在stdout(stderr可能只有無關警告), 見failureDiag.mjs檔頭
        })
    }

    //守門等待之註記: 只在實際等過或fail-open時才加欄位(未等待者結果形狀不變)
    let withGate = (r0) => {
        let r = finalize(r0)
        if (gateWaitedMs > 0 || gateFailOpen) {
            return { ...r, gateWaitedMs, ...(gateFailOpen ? { gateFailOpen: true } : {}) }
        }
        return r
    }

    //暫時性錯誤重試(見檔頭【暫時性錯誤重試】): 只對spawnGateKind為opencode; transientRetry為測試用注入, 非預期之值逐鍵改用預設(K3)
    let trOpt = get(opt, 'transientRetry', null)
    let trObj = Object.create(null)
    if (isobj(trOpt)) {
        try {
            trObj = snapOwn(trOpt) //測試用注入物件: 自有屬性快照(每鍵一次、不讀原型鏈); 讀取拋錯視為未給(逐鍵取預設, K3)
        }
        catch {}
    }
    let trDelayMs = readTimerMs(trObj, 'delayMs', TRANSIENT_RETRY_DEFAULTS.delayMs) //交wsemi delay(計時器): 超過2147483647者無效(wsemi delay對其改用10毫秒)
    let trFastMs = quietReader(trObj).int('fastMs', TRANSIENT_RETRY_DEFAULTS.fastMs, { min: 1 })
    let trOn = sgKind === TRANSIENT_KIND
    let trTrace = getTrace(snapOwn({ onTrace: get(opt, 'onTrace', null) })) //觀察回調: 與execCli共用同一opt.onTrace(凍結事件、同步、拋錯忽略、未給時為null); 無原型之交接物件
    let trUsed = false //每次呼叫至多一次(含有validate時之各輪)
    let trAtt = 0 //暫時性重試耗用之嘗試次數: 計入結果之attempts, 不計入驗證重試之次數預算
    //shouldStop: spawnGate物件之鍵與遞補層提示以「或」合併(同cliSpawnGate之取法, 單一來源gateHints.mjs; 排程第422項, 修前物件優先); 非函數、拋錯、回傳不為true之來源視為不中止
    let stopNow = () => {
        try {
            let f = orStop(ownGet(sg, 'shouldStop', null), ownGet(sgHints, 'shouldStop', null))
            return f !== null && f()
        }
        catch {
            return false //spawnGate為呼叫端物件, 讀取拋錯視為不中止
        }
    }
    //budgetOk: 有deadlineAt(遞補層之budgetMs)時, 重試後剩餘預算(扣掉重試延遲)須仍夠一次最低嘗試(minAttemptMs); 無deadlineAt不限
    let budgetOk = () => {
        //遞補層之期限提示(attemptHints)恆受約束: 「剩餘 − 重試延遲 < minAttemptMs」即不重試(守門關閉時無spawnGateHints, 修前因而不看期限——外審terra F01)
        if (!retryFits(hints, trDelayMs)) {
            return false
        }
        try {
            let da = effDeadline().at //呼叫端自給期限與遞補層(spawnGateHints)期限取早(第417項)
            if (da === null) {
                return true
            }

            //minAttemptMs: 呼叫端物件與遞補層提示取有效(正整數)值之較大者(排程第422項, 單一來源gateHints.mjs; 與守門同規則, 修前物件優先且判型與守門不同)
            let ma = maxMinAttemptMs(ownGet(sg, 'minAttemptMs', null), ownGet(sgHints, 'minAttemptMs', null), DEFAULT_MIN_ATTEMPT_MS)
            return da - Date.now() - trDelayMs >= ma
        }
        catch {
            return true
        }
    }
    //stopRetryIf(本層自用鍵, 見檔頭【命中即不重試】): 結果命中即為最終結果; 非函數視同未給, 回調拋錯或回傳非true皆為否
    let stopFn = get(opt, 'stopRetryIf', null)
    if (!isfun(stopFn)) {
        stopFn = null
    }
    let isStop = (r) => {
        if (stopFn === null) {
            return false
        }
        let h = callHookSync(() => stopFn(r))
        return h.state === 'value' && h.value === true
    }
    //canTransient: stopRetryIf在場(本轉接器自動補--print-logs)時, stderr之日誌列不算暫時性錯誤之依據(同修前, 日誌原在日誌檔; 外審terra #13)
    let canTransient = (r) => trOn && !trUsed && isTransientFailure(r, trFastMs, stopFn !== null) && !isStop(r) && !stopNow() && budgetOk()

    //reshapeResult／acceptTruncated為本層自用鍵(不轉傳execCli), 見檔頭【輸出重整與截斷(2026-11-04 da78)】
    let reshapeFn = get(opt, 'reshapeResult', null)
    let acceptTruncated = get(opt, 'acceptTruncated', false) === true

    //shape: 對execCli之每個結果(成功與否皆然)套重整函數, 再裁定截斷; 回傳{ r, fail }, fail非null代表應立即以該失敗結果收場(不驗證、不重試)
    //wsemi 1.9.99起execCli於輸出超過maxBuffer時另帶truncated:true; 本套件之truncated專指模型輸出被上限截斷(checkTruncation.mjs), 二者不混用:
    //execCli之每個結果皆經本函數, 故於此移除該旗標(超過maxBuffer之結果形狀同升版前, 不改判incomplete); 重整函數其後自行標示之截斷不受影響
    let shape = async (raw) => {
        let r0 = raw
        if (get(raw, 'truncated', false) === true) {
            r0 = { ...raw }
            delete r0.truncated
        }
        let r = r0
        if (isfun(reshapeFn)) {
            try {
                let x = reshapeFn(r0)
                if (isobj(x)) {
                    r = x
                }
            }
            catch {} //重整為最佳努力, 拋錯一律沿用原結果
        }
        if (get(r, 'truncated', false) !== true) {
            return { r, fail: null }
        }
        let fr = get(r, 'finishReason', '')
        let d = await judgeTruncated({
            finishReason: fr,
            content: get(r, 'stdout', ''),
            acceptTruncated,
            validator: null, //放行後之驗證交本層既有流程(有validate則於其後驗證)
            reasoningTokens: get(r, 'tokens.reasoning', null),
            label: `finish_reason=${fr}`,
        })
        if (d.accept) {
            return { r, fail: null }
        }
        let failBase = { ...r }
        delete failBase.finish //reshapeResult為成功路徑先給之finish不帶入incomplete失敗結果(截斷失敗之形狀不變, 終止原因已在finishReason／truncated)
        return {
            r,
            fail: {
                ...failBase,
                ok: false,
                stdout: strTruncate(get(r, 'stdout', '') || '', 500, optTruncate),
                error: d.error,
                errorType: 'incomplete',
            },
        }
    }

    //createSeam: 交execCli之重試接縫(見檔頭【重試接縫】); tmo0／cb0為首次嘗試之逾時與封頂標記之callerBound, track為是否記封頂標記(有驗證路徑之接縫無期限, 不記)
    //回傳{ opt(併入execCli之設定), held(stopRetryIf中止時該次之shape結果, 未中止為null), noteLast(記最後一次嘗試; 已於stopRetryIf記過者不重記) }
    let createSeam = (tmo0, cb0, track) => {
        let curTmo = tmo0
        let curCb = cb0
        let held = null
        let seamOpt = {
            stopRetryIf: async (rf, info) => {
                let s = await shape({ ...rf }) //rf為execCli之凍結複本, 以淺層副本交重整(同修前接管所見之可寫物件)
                let r = s.fail !== null ? s.fail : s.r
                if (track) {
                    cut.note(curTmo, r, curCb)
                }
                //判停順序同修前之接管: 截斷、重整後為成功、stopRetryIf命中、期限內放不下「退避＋一次最低嘗試」
                let stop = s.fail !== null || r.ok === true || isStop(r) || !retryFits(hints, get(info, 'delayMs', 0))
                if (stop) {
                    held = s
                }
                return stop
            },
        }
        if (hints !== null) {
            seamOpt.beforeRetry = () => {
                curTmo = capByHints(timeoutMs, hints) //重試之逾時以遞補層期限封頂(於等待之後, 同修前接管之時點)
                curCb = false
                return { timeoutMs: curTmo }
            }
        }
        return {
            opt: seamOpt,
            held: () => held,
            noteLast: (r) => {
                if (track && held === null) {
                    cut.note(curTmo, r, curCb)
                }
            },
        }
    }

    //交execCli之設定物件一律經mergeOwn組成(無原型之自有鍵物件; 不蓋undefined, 上游以undefined表示「未給」之base.validate、base.env等不會留在結果;
    //wsemi 1.9.114起execCli只讀opt之自有屬性, 被污染之Object.prototype上之validate、env、cwd、input不會被讀到: 污染validate曾使成功結果變errorType 'validation', 污染env、cwd、input曾改變子行程之環境、工作目錄與stdin)
    let validator = buildOutputValidator(get(opt, 'validate', null))
    let base = snapOwn(opt) //無原型(其後以mergeOwn組成每次呼叫execCli之設定物件, 亦為無原型)
    base.env = envValue
    base.validate = undefined
    base.timeoutMs = timeoutMs
    delete base.spawnGate
    delete base.spawnGateKind
    delete base.spawnGateHints
    delete base.reshapeResult
    delete base.acceptTruncated
    delete base.transientRetry
    delete base.diagSecrets
    delete base.attemptHints
    delete base.stopRetryIf
    delete base.beforeRetry //本層自用之重試接縫鍵(見檔頭【重試接縫】⑥), 呼叫端給的不轉傳execCli

    //maxRetries、retryDelayMs, 無效回退與execCli相同之預設(0、5000)
    //maxRetries為次數類: iseint count(0～4294967295之整數或其數字字串)才採用, 其餘(Infinity、'0x1'、小數、負數、超過上限等)視為未給用0(帳本R-COUNT-1; 與execCli自身之判定相同),
    //並以採用值(而非原值)轉交execCli(K4: 檢測之值即使用之值); 修前isp0int＋cint使Infinity變1.8e308, 驗證重試近乎無限(execCli對其改用0, 驗證迴圈之used > maxRetries卻永不成立)
    let rd = quietReader(opt)
    let maxRetries = rd.int('maxRetries', 0, { use: 'count', min: 0 })
    base.maxRetries = maxRetries
    let retryDelayMs = rd.int('retryDelayMs', 5000, { min: 1 })

    //lastDone: execCli之觀察事件done之reason(本層接管重試時沿用其不重試判準: 'spawn'無法啟動、'enoent'命令不存在、'code2'離開碼2皆不重試, 'exhausted'可重試); 每次呼叫execCli前重置
    let lastDone = null

    //擷取回調: 先記入擷取器再呼叫呼叫端自給之回調(回傳值與拋錯原樣交execCli處理); 非函數者視同未給(同execCli判型)
    for (let [name, push] of [['onStdout', cap.pushOut], ['onStderr', cap.pushErr]]) {
        let userFn = get(base, name, null)
        base[name] = (s) => {
            push(s)
            if (isfun(userFn)) {
                return userFn(s)
            }
        }
    }
    let userTrace = get(base, 'onTrace', null)

    //觀察回調: 擷取器於每次嘗試開始(attempt; 含同步起不來而無spawn事件者)重置、記下done之reason(有驗證且有期限之接管據以沿用execCli之不重試判準); 其餘事件原樣交呼叫端,
    //唯經重試接縫中止時execCli之done之reason為'stopped', 對應回修前之'exhausted'(見檔頭【重試接縫】⑤)
    base.onTrace = (ev) => {
        let t = get(ev, 'type', '')
        if (t === 'attempt') {
            cap.reset() //新一次嘗試(含execCli內部重試)開始, 前次輸出不混入尾段
        }
        if (t === 'done') {
            lastDone = get(ev, 'reason', null)
        }
        if (!isfun(userTrace)) {
            return
        }
        if (t === 'done' && lastDone === 'stopped') {
            return userTrace(Object.freeze({ ...ev, reason: 'exhausted' }))
        }
        return userTrace(ev)
    }
    if (validator === null) {
        let g0 = await enterGate()
        if (g0.aborted) {
            return getErrorResult('ABORTED', 'aborted')
        }

        //無期限且無stopRetryIf(或不重試): 同修前, 非驗證之失敗與其重試由execCli自理;
        //有期限(或給了stopRetryIf)且maxRetries>0: 經重試接縫(見檔頭【重試接縫】)——每次重試之逾時以期限封頂、「剩餘 − 退避 < minAttemptMs」即不再重試, stopRetryIf命中即停;
        //重試不重新守門(同execCli內部重試之已知限制); 無期限時各次重試沿用首次之逾時
        let seam = (hints !== null || stopFn !== null) && maxRetries > 0 ? createSeam(g0.tmo, g0.callerBound, true) : null
        //接縫路徑之間隔以本層判定之retryDelayMs交execCli(同修前接管以此值計間隔; 呼叫端之值經原型鏈或getter取得者, 展開之base不含或與之不同, 外審neon #3; 同有驗證路徑)
        let rRaw0 = await execCli(exe, args, mergeOwn(base, { timeoutMs: g0.tmo }, seam !== null ? mergeOwn(seam.opt, { retryDelayMs }) : null))
        let s0 = seam !== null && seam.held() !== null ? seam.held() : await shape(rRaw0)
        let r0 = s0.fail !== null ? s0.fail : s0.r
        if (seam === null) {
            cut.note(g0.tmo, r0, g0.callerBound)
        }
        else {
            seam.noteLast(r0)
            r0 = { ...r0, attempts: get(rRaw0, 'attempts', 1) } //attempts取execCli之累計(重整結果不保證帶此欄, 同修前之接管)
        }

        //暫時性錯誤: 等延遲、再過守門、單獨再跑一次(execCli之maxRetries 0; execCli自理之重試已用完), 結果之attempts為兩段之和
        if (s0.fail === null && canTransient(r0)) {
            trUsed = true
            let a0 = get(r0, 'attempts', 1)
            if (trTrace) {
                trTrace('transient-retry', { n: a0, ms: trDelayMs, durationMs: get(r0, 'durationMs', 0) })
            }
            await delay(trDelayMs)
            if (!stopNow()) {
                let g1 = await enterGate()
                if (g1.aborted) {
                    return withGate({ ...getErrorResult('ABORTED', 'aborted'), attempts: a0 })
                }
                //重試輪之timeoutMs另以期限封頂(即使守門未運作而g1.tmo為原值: 首次耗時與重試延遲已用掉預算, 原值可能超出期限);
                //封頂之標記依本輪實際決定者: 呼叫端期限(取早後)決定且遞補層之封頂未更短者為呼叫端所致, 不論守門是否運作(外審terra #03)
                let m1 = Math.min(g1.tmo, capByDeadline(g1.ed))
                let capL = capByHints(timeoutMs, hints)
                let tmo1 = Math.min(m1, capL)
                let s1 = await shape(await execCli(exe, args, mergeOwn(base, { maxRetries: 0, timeoutMs: tmo1 })))
                let r1 = s1.fail !== null ? s1.fail : s1.r
                cut.note(tmo1, r1, hints !== null && g1.ed.callerBound && !(capL < m1))
                return withGate(cut.mark(attachErrorType({ ...r1, attempts: a0 + get(r1, 'attempts', 1) })))
            }
        }
        return withGate(cut.mark(attachErrorType(r0)))
    }

    let used = 0 //計入maxRetries預算之嘗試次數(暫時性重試之嘗試不計入, 另記於trAtt)
    let trPending = false //下一輪為暫時性重試(單獨一次嘗試, 不佔預算)
    for (;;) {

        //守門(每次驗證重試、暫時性重試與有期限之接管重試前皆重新守門; execCli呼叫內之非驗證失敗重試不在此列, 見cliSpawnGate.mjs檔頭)
        let gi = await enterGate()
        if (gi.aborted) {
            return withGate({ ...getErrorResult('ABORTED', 'aborted'), attempts: used + trAtt })
        }
        let tmo = trPending ? Math.min(gi.tmo, capByDeadline(gi.ed)) : gi.tmo //暫時性重試輪另以期限封頂(同路徑A)
        let cb = gi.callerBound || (trPending && hints !== null && gi.ed.callerBound) //暫時性重試輪之封頂不論守門是否運作皆含呼叫端期限, 標記同依取早後之來源(外審terra #03)
        if (hints !== null && (used > 0 || trPending)) {
            let th = capByHints(timeoutMs, hints) //有期限: 重試之逾時以遞補層期限封頂(見檔頭【期限約束重試】)
            if (th < tmo) {
                tmo = th
                cb = false
            }
        }

        //子進程: 無期限時本次至多maxRetries-used次重試由execCli自理非驗證之失敗與其重試(給了stopRetryIf者經重試接縫判停, 見檔頭【重試接縫】); 暫時性重試輪只跑一次;
        //有期限時本層接管非驗證失敗之重試(execCli之maxRetries 0, 沿用其不重試判準), 令每次重試皆受期限約束(不改用接縫之理由見檔頭【重試接縫】④)
        let seam = !trPending && hints === null && stopFn !== null ? createSeam(tmo, cb, false) : null
        lastDone = null
        let rRaw = await execCli(exe, args, mergeOwn(base, { timeoutMs: tmo, maxRetries: (trPending || hints !== null) ? 0 : maxRetries - used, retryDelayMs }, seam !== null ? seam.opt : null))
        if (trPending) {
            trAtt += get(rRaw, 'attempts', 1)
            trPending = false
        }
        else {
            used += get(rRaw, 'attempts', 1)
        }
        let sh = seam !== null && seam.held() !== null ? seam.held() : await shape(rRaw)
        let r = sh.r
        if (!r.ok) {
            cut.note(tmo, r, cb)

            //有期限時本層接管之非驗證失敗重試是否可行(execCli判準: 可重試、尚有次數; 且stopRetryIf未命中)
            let tkAvail = hints !== null && sh.fail === null && lastDone === 'exhausted' && used <= maxRetries && !isStop(r)

            //暫時性錯誤: 等延遲後回迴圈頂(再過守門)單獨再跑一次; shouldStop於等待中成立則回原失敗
            if (sh.fail === null && canTransient(r)) {
                trUsed = true
                if (trTrace) {
                    trTrace('transient-retry', { n: used + trAtt, ms: trDelayMs, durationMs: get(r, 'durationMs', 0) })
                }
                await delay(trDelayMs)
                if (!stopNow()) {
                    trPending = true
                    continue
                }
            }

            //有期限時本層接管之非驗證失敗重試(既有, R-COOL-4): 「剩餘 − 退避 ≥ minAttemptMs」才重試, 回迴圈頂再過守門
            if (tkAvail) {
                let d = Math.min(retryDelayMs * used, MAX_RETRY_DELAY_MS)
                if (retryFits(hints, d)) {
                    await delay(d)
                    continue
                }
            }
            return withGate(cut.mark(attachErrorType({ ...r, attempts: used + trAtt })))
        }

        //stopRetryIf命中而子行程於終止前自行以0結束: 即為最終結果, 不等驗證(驗證可能永不落定而耗滿逾時; 由轉接器改標為失敗, 外審terra #1)
        if (isStop(r)) {
            return withGate({ ...r, attempts: used + trAtt })
        }

        //截斷(確定性: 同提示詞同上限必然再截斷), 不驗證、不重試, 直接以incomplete收場
        if (sh.fail !== null) {
            return withGate(attachErrorType({ ...sh.fail, attempts: used + trAtt }))
        }

        //驗證, 上限為該次嘗試之剩餘時間(timeoutMs − 子進程耗時)
        let t0 = Date.now()
        let v = await awaitUserFn(() => validator(r.stdout), Math.max(tmo - get(r, 'durationMs', 0), 1))
        let vMs = Date.now() - t0
        if (v.state === 'value' && !!v.value) {
            return withGate({ ...r, durationMs: r.durationMs + vMs, attempts: used + trAtt })
        }

        //驗證失敗, 形狀同execCli
        let se = strTruncate(r.stderr || '', 500, optTruncate)
        let note = validateNote(v)
        let fail = {
            ok: false,
            stdout: strTruncate(r.stdout || '', 500, optTruncate),
            stderr: note !== '' ? `${note}${se !== '' ? `\n${se}` : ''}` : se,
            code: 0,
            error: 'OUTPUT_VALIDATION_FAILED',
            failReason: 'validate', //同execCli(wsemi 1.9.114起失敗結果帶failReason)
            durationMs: r.durationMs + vMs,
            pid: r.pid,
            attempts: used + trAtt,
            ...(get(r, 'truncated', false) === true ? { truncated: true, finishReason: get(r, 'finishReason', ''), tokens: get(r, 'tokens', null) } : {}), //acceptTruncated放行後驗證不過者仍標明被截斷
        }
        cut.note(tmo, fail, cb)
        if (used > maxRetries) {
            return withGate(cut.mark(attachErrorType(fail)))
        }

        //重試間隔, 同execCli: retryDelayMs×已嘗試次數, 上限15000ms; 有期限時「剩餘 − 退避 < minAttemptMs」即不再重試
        let dv = Math.min(retryDelayMs * used, MAX_RETRY_DELAY_MS)
        if (!retryFits(hints, dv)) {
            return withGate(cut.mark(attachErrorType(fail)))
        }
        await delay(dv)
    }
}


export default runExecCli
export { optTruncate, isTransientFailure, TRANSIENT_RETRY_DEFAULTS }
