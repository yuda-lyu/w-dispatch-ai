import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import { baseErrorOf } from './failureDiag.mjs'
import { failReasonOf, isTimeoutFail } from './failReason.mjs'


// getErrorType.mjs — 由失敗結果推導機器可讀之errorType
//
// 【為何需要】失敗分類原本只能靠error字串前綴(TIMEOUT/ENOENT/OUTPUT_VALIDATION_FAILED...)
//   比對, 呼叫端各自重寫字串規則既脆弱又易漂移。errorType提供穩定的機器可讀分類,
//   error字串保留不動(人讀), 兩者並存。
//
// 【只判機械可判者, 不猜測】本函數僅涵蓋「由error字樣/結構即可100%確定」的類別;
//   dispatchAiFallback之isKeyIndependentFail直接取用本函數產出之'spawn'與'params'分流(單一來源, 不另寫字串規則);
//   各家CLI的其餘失敗(額度上限/金鑰無效/服務端錯誤等, 字樣各家不同且隨版本漂移)一律歸'exec',
//   不維護簽章表(與否決金鑰停用清單同一理由, 呼叫端需細分時用coolDetect式注入自判)。
//
// 【'spawn'以結構判定, 不列錯誤碼(wsemi>=1.9.15)】子進程未能啟動時execCli之結果code為null且pid為undefined
//   (同步拋錯與'error'事件兩路皆然, 且兩路皆帶自有之pid鍵; node文件: 子進程未能spawn時subprocess.pid為undefined),
//   已啟動者(逾時、非零離開、訊號結束)皆帶pid。錯誤碼隨平台與成因而異, 2026-10-14本機實測即有ENOENT(執行檔不存在、
//   cwd不存在、路徑為資料夾)、UNKNOWN(非有效PE)、EFTYPE(零位元組.exe、.ps1)、EPERM(ACL拒絕)、ENAMETOOLONG(命令列過長)、
//   ERR_INVALID_ARG_VALUE(參數或環境變數含空字元), 列舉必漏(如EFTYPE), 故以結構判定。
//   判定限於帶自有pid鍵之物件(execCli結果): REST結果與getErrorResult物件亦為code null且無pid, 若不限定會被誤判為spawn。
//   不存在之.cmd/.bat(wsemi>=1.9.16)與入口檔缺失之npm shim形狀.cmd(wsemi>=1.9.17)皆為ENOENT且帶pid鍵而值為undefined, 歸'spawn'且不重試
//   (2026-10-16改寫, 原載「路徑不存在亦歸exec」與「npm shim入口缺失經cmd.exe退路、離開碼1、歸exec且依maxRetries重試」之已知限制, 已由wsemi解除)。
//   不帶pid鍵之輸入(非execCli結果)以ENOENT/ENAMETOOLONG字樣判定。
//
// 【CLI類改依failReason(2026-12-15 da1221第2項; wsemi 1.9.114起execCli失敗結果帶failReason與errorCode)】CLI類結果(帶自有failReason者)之逾時、啟動失敗、驗證失敗由結構化欄位判別,
//   不再比對error文字(詞彙與讀法見failReason.mjs): 'timeout'／'stuck'→timeout; 'error'或isSpawnFail→spawn; 'validate'→validation; 其餘→exec。
//   既有errorType值與判準不變(原文字判準於execCli原生error形狀下恆與failReason一致); 差別在error文字被改寫或恰含該字樣而實際非該類時以failReason為準。
//   api類結果(REST轉接器, 無failReason)與合成之失敗結果(getErrorResult等)照舊依error文字與結構。
//
// 【errorType一覽(僅失敗結果帶此欄, 成功結果無)】
//   'params'           參數/設定檢核失敗(進入執行前即被擋, getErrorResult預設)
//   'timeout'          逾時(execCli強殺或API abort, error以TIMEOUT開頭)
//   'spawn'            子進程未能啟動(execCli結果之code為null且帶pid鍵而值為undefined, 見isSpawnFail; 如執行檔不存在、入口缺失之npm shim、
//                      非有效執行檔、權限不足、命令列過長、參數或環境變數含空字元、cwd不存在)
//   'validation'       stdout未過validate(OUTPUT_VALIDATION_FAILED)
//   'exec'             CLI非零離開碼之一般執行失敗(未能再機械細分)
//   'http'             HTTP非2xx(code為狀態碼, 僅api類)
//   'fetch'            網路層錯誤(DNS/連線拒絕, 僅api類)
//   'tool-unsupported' 模型回tool_calls而本轉接器不支援工具(僅api類)
//   'invalid-response' 回應結構不合規(缺choices[0].message.content、缺output陣列,
//                      或api-typesafe-systemone缺answers物件/缺所請求題目之答案, 僅api類);
//                      HTTP 200但本體非JSON時error另為'INVALID_RESPONSE: body is not JSON (...)'(附位元組資訊,
//                      遞補層整組跳過; 見describeNonJsonBody.mjs), 「JSON缺欄位」則仍換金鑰
//   'incomplete'       回應未完整: 截斷(chat/completions之finish_reason為length/content_filter、
//                      Responses API之status為incomplete、Anthropic Messages API之stop_reason為max_tokens; 結果另帶truncated:true, 規則見checkTruncation.mjs)
//                      與Responses API之其餘非completed狀態(如failed; truncated:false)、Messages API之pause_turn與schema_enforcement_failed(truncated:false)。api類;
//                      半截內容預設不當成功回傳, 呼叫端明示acceptTruncated才可放行(2026-09-24起三轉接器同規則)。
//                      2026-11-04起CLI類之dispatchOpencode在opt.detectTruncation為true時亦回此類(opencode run --format json之最後一個step_finish.part.reason為length;
//                      同樣帶truncated:true、finishReason, 另帶tokens; 由runExecCli於驗證與重試之前裁定, 見runExecCli.mjs檔頭【輸出重整與截斷】, Gitea #78)
//   'refusal'          模型拒答(僅api-anthropic: HTTP 200但stop_reason為refusal, 安全分類器所為; 2026-10-24起)。error以'REFUSED:'開頭並帶stop_details.category,
//                      stdout為已輸出之部分文字、stderr為stop_details; 屬模型/請求性質, 同請求換金鑰必然再被拒, 不重試且遞補層整組跳過
//   'aborted'          shouldStop中止(dispatchAiFallback; 2026-11-04起CLI類spawnGate守門等待中被shouldStop中止亦為此類, error為'ABORTED', attempts 0, 見cliSpawnGate.mjs)
//   'quota'            OpenCode Go用量達門檻(quotaGate)而略過該把金鑰(僅dispatchAiFallback之合成失敗結果, error以'QUOTA_COOLDOWN'開頭, 帶failureKind 'no-credit'; 2026-11-04起, 見goQuotaGate.mjs);
//                      2026-11-07起(Gitea #93)訂閱類條目〔claude無金鑰者、codex、antigravity〕用量達門檻、或額度帳(store.quota)記載重置前亦同形(另帶source 'usage-api'／'ledger'; 見subQuotaGate.mjs);
//                      2026-11-15起(Gitea #156)CLI類之dispatchOpencode於主要請求之免費池用盡(`Free usage limit reached`)時亦回此類(樹狀終止子行程後, 帶failureKind 'no-credit'、failureDetail;
//                      error保留execCli原生形狀加分類, 如`Exit code 1 [Free usage limit]: …`; 由dispatchOpencode直接給定, 非本函數推導; 見其檔頭【免費池用盡與免費層429】);
//                      2026-11-16起(Gitea #158)訂閱(opencode-go)到頂(`OpenCode Go usage limit reached`)時同形(分類詞`[Go usage limit]`, 另帶limitScope 'key'與可解析時之limitWindow／limitResetsInMs／limitUntil);
//                      2026-12-22起(Gitea #390)dispatchClaude於訂閱路徑(未給key, 子行程亦收不到ANTHROPIC_API_KEY)之執行失敗判為訂閱額度用盡時亦回此類(此前為'exec'; 另帶failureDetail與可得時之limitUntil, 不帶failureKind;
//                      由dispatchClaude直接給定, 非本函數推導; 判定見claudeLimitHit.mjs檔頭);
//                      2026-12-23起(Gitea #394)dispatchCodex之執行失敗判為ChatGPT訂閱額度用盡時同形(由dispatchCodex直接給定; 判定見codexLimitHit.mjs檔頭)
//   'denied'           opencode之`ask`權限被自動拒絕而整個工作階段結束(離開碼仍為0; 僅dispatchOpencode; 2026-11-22起, 排程第454項, 判讀見opencodeDeny.mjs檔頭):
//                      error以'PERMISSION_DENIED:'開頭, 另帶failureDetail(被拒之簽章行或工具)、deniedTool(事件流所見被拒之工具名, 無則空字串)、deniedRule(stderr所見之類別與樣式, 無則空字串);
//                      屬規則決定(同規則下模型再發同樣之呼叫必被拒), 遞補層整組跳過、改派下一條目; 由dispatchOpencode直接給定, 非本函數推導;
//                      2026-12-15起(da1221第3項)另含doom_loop(同一工具以相同輸入連續3次之詢問, 非互動自動拒絕並以離開碼1結束; stderr見其簽章行且離開碼非0時判定, deniedRule為`doom_loop (工具名)`,
//                      error寫明處置: config.permission加doom_loop: 'allow'並以timeoutMs收住真迴圈; 其他類別於離開碼非0時仍為'exec', 見opencodeDeny.mjs檔頭【doom_loop】)
//   'budget'           時間預算用盡(僅dispatchAiFallback)
//
// 【failureKind: 與errorType並存之另一欄位(2026-10-25 dispatch-run01)】errorType只機械分「http/exec/fetch…」, 同為HTTP 400就分不出「沒額度」與「脈絡過長」,
//   故api-anthropic之全部失敗結果與claude在API金鑰在場(key，或opt.env.ANTHROPIC_API_KEY)且已進入執行階段之失敗結果另帶failureKind
//   ('no-credit'｜'context-too-long'｜'rate-limit'｜'overloaded'｜'key-invalid'｜'no-permission'｜'network'｜'env-error'｜'other')與failureDetail,
//   判準、依據與未實測者見failureKind.mjs檔頭。errorType之值域與判準不因此改變(本檔一覽仍適用); 其他kind與成功結果無failureKind——
//   例外(2026-11-15 Gitea #156): dispatchOpencode於主要請求之免費池用盡／免費層429而終止子行程時帶failureKind('no-credit'／'rate-limit', 判準見opencodeLimit.mjs),
//   於提示詞逾模型脈絡而被伺服器拒收時帶'context-too-long'(errorType仍為'exec'; 2027-01-01 回饋 #189, 判準見opencodeContext.mjs), 其餘opencode失敗無此欄。
//   遞補層(dispatchAiFallback)依failureKind處置(見其檔頭【failureKind處置】), 本檔getErrorType不產生failureKind。


/**
 * 判斷execCli之失敗結果是否為子進程未能啟動(帶自有pid鍵且其值為undefined、code為null，不論錯誤碼；判準見檔頭)
 *
 * 供getErrorType與額度查詢等同樣以execCli啟動CLI之處共用，令「未能啟動」只有一處定義
 *
 * @param {Object} r 輸入execCli之結果物件
 * @returns {Boolean} 回傳是否為子進程未能啟動之布林值
 * @example
 *
 * import { isSpawnFail } from './src/getErrorType.mjs'
 *
 * console.log(isSpawnFail({ ok: false, code: null, pid: undefined, error: 'EPERM: spawn EPERM' }))
 * // => true
 *
 * console.log(isSpawnFail({ ok: false, code: null, pid: 1234, error: 'TIMEOUT after 10s' }))
 * // => false
 *
 * console.log(isSpawnFail({ ok: false, code: null, error: 'FETCH_ERROR: ECONNREFUSED' }))
 * // => false (無pid鍵, 非execCli結果)
 *
 */
function isSpawnFail(r) {
    if (!isobj(r) || r.ok === true) {
        return false
    }
    return r.code === null && Object.prototype.hasOwnProperty.call(r, 'pid') && r.pid === undefined
}


/**
 * 由失敗結果物件推導機器可讀之errorType(僅機械可判者，其餘歸'exec'，不猜測)
 *
 * 帶failReason者(execCli之失敗結果)依結構化欄位：'timeout'、'stuck'為'timeout'，'error'或isSpawnFail為'spawn'，'validate'為'validation'，其餘為'exec'，不比對error文字；
 * 無failReason者(api類、合成結果)：error以TIMEOUT開頭為'timeout'；
 * 帶自有pid鍵且其值為undefined、code為null(execCli之子進程未能啟動，不論錯誤碼，見isSpawnFail)，或error含ENOENT或ENAMETOOLONG(不帶pid鍵之輸入)為'spawn'；
 * 恰為OUTPUT_VALIDATION_FAILED為'validation'；
 * 其餘失敗一律'exec'(各家CLI字樣不同且隨版本漂移，不維護簽章表)。
 * dispatchAiFallback以本函數產出之'spawn'整組跳過
 *
 * @param {Object} r 輸入失敗結果物件(取其error、code與pid欄位判別)
 * @returns {String} 回傳errorType字串
 * @example
 *
 * import getErrorType from './src/getErrorType.mjs'
 *
 * console.log(getErrorType({ error: 'TIMEOUT after 300s' }))
 * // => 'timeout'
 *
 * console.log(getErrorType({ error: 'spawn cli ENOENT' }))
 * // => 'spawn'
 *
 * console.log(getErrorType({ ok: false, code: null, pid: undefined, error: 'UNKNOWN: spawn UNKNOWN' }))
 * // => 'spawn'
 *
 * console.log(getErrorType({ error: 'Exit code 1' }))
 * // => 'exec'
 *
 */
function getErrorType(r) {

    //CLI類(wsemi execCli之失敗結果, 1.9.114起帶failReason)以結構化欄位判別, 不比對error文字(2026-12-15 da1221第2項; 詞彙見failReason.mjs):
    //'timeout'／'stuck'為逾時; 'error'或結構上之未能啟動(isSpawnFail, 涵蓋failReason為'params'而於spawn時即被node擋下者, 如參數或環境變數含空字元)為spawn;
    //'validate'為validation; 其餘('exit'、'signal'、'truncated'、未啟動前之'params')一律exec——錯誤文字恰含TIMEOUT或ENOENT字樣者不因文字改判
    let fr = failReasonOf(r)
    if (fr !== null) {
        if (isTimeoutFail(r)) {
            return 'timeout'
        }
        if (fr === 'error' || isSpawnFail(r)) {
            return 'spawn'
        }
        if (fr === 'validate') {
            return 'validation'
        }
        return 'exec'
    }

    //無failReason者(api類結果、合成之失敗結果)照舊以error文字判定
    let error = get(r, 'error', '')
    if (!isestr(error)) {
        return 'exec'
    }

    //2026-11-08 da110: execCli原生error形狀可能已被補上`: <stderr尾段>`(failureDiag.mjs), 分類只看原始部分, 令尾段字樣(如ENOENT)不改變判定
    error = baseErrorOf(error)
    if (error.indexOf('TIMEOUT') === 0) {
        return 'timeout'
    }

    //子進程未能啟動, 以結構判定(見檔頭): 已啟動者必帶pid, 故不受錯誤碼種類影響
    if (isSpawnFail(r)) {
        return 'spawn'
    }

    //其餘輸入沿用字樣判定(不帶pid鍵、不帶failReason之非execCli結果, 如REST之FETCH_ERROR: ENOENT)
    if (error.includes('ENOENT') || error.includes('ENAMETOOLONG')) {
        return 'spawn'
    }
    if (error === 'OUTPUT_VALIDATION_FAILED') {
        return 'validation'
    }
    return 'exec'
}


/**
 * 失敗結果補上errorType欄位(已帶有效errorType或成功結果則原樣回傳)
 *
 * @param {Object} r 輸入結果物件
 * @returns {Object} 回傳結果物件，失敗且未帶errorType時追加之
 * @example
 *
 * import { attachErrorType } from './src/getErrorType.mjs'
 *
 * console.log(attachErrorType({ ok: false, error: 'TIMEOUT after 10s' }).errorType)
 * // => 'timeout'
 *
 * console.log(attachErrorType({ ok: true, stdout: 'abc' }).errorType)
 * // => undefined
 *
 */
function attachErrorType(r) {
    if (get(r, 'ok', false) === true) {
        return r
    }
    if (isestr(get(r, 'errorType', null))) {
        return r
    }
    return { ...r, errorType: getErrorType(r) }
}


export default getErrorType
export { attachErrorType, isSpawnFail }
