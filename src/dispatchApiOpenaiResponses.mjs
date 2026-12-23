import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import readTimerMs from './readTimerMs.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import getErrorResult from './getErrorResult.mjs'
import { readCallerObj, errMsg, errField, asText, REASON_NOT_SERIALIZABLE, REASON_HEADERS } from './callUserFn.mjs'
import { checkReadObj } from './readSafeOpt.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import redactText, { secretHeaderValues, redactApiKeyText, redactDeep } from './redactText.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { normalizeFinishReason, safeValidateAsync, judgeTruncated } from './checkTruncation.mjs'
import describeNonJsonBody from './describeNonJsonBody.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { readAttemptHints } from './attemptDeadline.mjs'
import retryRestCall from './retryRestCall.mjs'
import mergeHeaders from './mergeHeaders.mjs'


// dispatchApiOpenaiResponses.mjs — 以fetch直呼OpenAI Responses API(/responses)
//
// 【為何需要(2026-09-03實測後新增)】OpenCode Zen(現稱OpenCode Console)之端點「依模型家族而異」, 並非全部走
//   chat/completions: 官方文件(https://opencode.ai/v2/docs/console/models/ ; 2026-09-03當時為/docs/zh-tw/zen/, 現已302轉至該頁)之端點欄明載
//   muse-spark系與GPT系走/responses(@ai-sdk/openai)、Claude系走/messages、Gemini系走
//   /models/<id>, 僅deepseek/glm/kimi/minimax/nemotron/ling/mimo等走/chat/completions。
//   以dispatchApiOpenaiCompat打/responses型模型會得到HTTP 500而非404, 極易被誤判為
//   「模型故障」而反覆重試——實測muse-spark-1.2/1.3走/chat/completions連續10次500,
//   同金鑰同模型改打/responses立即200。本轉接器即為補上該端點型別。
//
// 【與chat/completions之協定差異(皆2026-09-03於Zen實測確認)】
//   請求: 單一輸入欄位input(字串或訊息陣列)而非messages; system提示走instructions;
//        輸出上限為max_output_tokens而非max_tokens。
//   回應: 無choices, 改為output陣列, 元素type可為'reasoning'(思考, 實測content為空)、
//        'message'(內容在content[].text, type為'output_text')、'function_call'(工具呼叫);
//        另有頂層status(completed/incomplete/failed)與incomplete_details。
//   用量: usage欄位名不同——input_tokens/output_tokens/total_tokens
//        (chat/completions為prompt_tokens/completion_tokens/total_tokens)。
//        本套件usage一律原樣透傳不做正規化, 跨kind加總時呼叫端須自行對應欄位名。
//
// 【status不為completed預設失敗, 不回半截內容】incomplete(如max_output_tokens
//   耗盡)之output常為空陣列或截斷內容, 當成功回傳會讓截斷結果流入下游而無人察覺;
//   故以INCOMPLETE_RESPONSE回報(errorType為incomplete), 呼叫端據此調高max_output_tokens
//   或換家。實測: max_output_tokens為16時status為incomplete、incomplete_details為
//   {reason:'max_output_tokens'}、output為空陣列。
//   2026-09-24起與dispatchApiOpenaiCompat同一截斷規則(單一來源checkTruncation.mjs): 僅status為incomplete
//   視為截斷(結果帶truncated:true, finishReason將max_output_tokens正規化為length), 呼叫端明示
//   acceptTruncated:true才放行length之截斷(交validate裁決); failed/缺status/處理中等屬非截斷之失敗,
//   truncated:false, 遞補層照舊換金鑰(服務回錯)。可見輸出為空之截斷訊息附reasoning_tokens。
//
// 【不支援工具, 與dispatchApiOpenaiCompat同一決策】output含function_call型元素時
//   以TOOL_CALLS_UNSUPPORTED回報而不假裝成功; 理由(工具迴圈須自建harness、tool_call
//   有會話束縛無法外傳上層agent)詳見dispatchApiOpenaiCompat.mjs與adapters.mjs檔頭。
//
// 【預設帶Accept-Encoding: identity(2026-09-24起)】防伺服器壓縮卻漏標Content-Encoding而令fetch不解壓、
//   JSON.parse失敗; 與dispatchApiOpenaiCompat同一決策與依據(見該檔檔頭), opt.headers可覆寫。
//   HTTP 200但本體非JSON時另報INVALID_RESPONSE: body is not JSON(附原始位元組資訊), 與「缺output陣列」分開
//   (同dispatchApiOpenaiCompat, 見describeNonJsonBody.mjs)。
//
// 【錯誤碼實測(Zen)】壞金鑰401(AuthError); 未知model亦回401(ModelError: Model X is not
//   supported)而非404——故不可用狀態碼區分「金鑰錯」與「模型名錯」, 須讀stderr之訊息。
//
// 【key不外洩(2026-11-24 tdai4b; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】錯誤路徑(fetch例外訊息、HTTP錯誤本體、非JSON診斷之回應標頭值、tool_calls／截斷／未完成／驗證失敗之stdout、stderr與INCOMPLETE_RESPONSE之error、
//   validate例外訊息、啟動前params錯誤之外來例外訊息)一律先經redactApiKeyText: 遮蔽本次全部機密標頭值與key本身(伺服器常回顯去掉Bearer前綴之本體)、金鑰樣式集與內建憑證樣式(見redactText.mjs), 字樣***。
//   【成功路徑(2026-11-25 t628; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】成功之stdout為模型輸出: 只精確遮蔽本次機密值(redactText, 不套樣式集; validate收到原文);
//   取自伺服器回應之usage(深層)與finishReason亦先遮蔽(診斷家族)。
// 【結果結構對齊execCli】{ ok, stdout, stderr, code, error, errorType, durationMs,
//   attempts, usage }, 與dispatchApiOpenaiCompat完全一致, 故dispatchAiFallback之
//   失敗分流與工作流層無須任何修改即可使用本kind。


//預設值
let DEFAULT_TIMEOUT_MS = dfTimeoutMs //全套件統一預設300000
let DEFAULT_RETRY_DELAY_MS = 5000


//optTruncate, 裁切失敗結果之內容時於刪節號後標註原始總長度(同execCli)
let optTruncate = {
    funWithMsg: (str) => `(truncated, total ${str.length} chars)`,
}


//textOrNone, 回應之status、incomplete_details.reason、error.message／code只認字串、數值與布林, 物件與陣列視為未給
//(同dispatchApiAnthropic之category、各家finishReason之正規化「非字串即未給」): 這些值會進樣板字串,
//{"toString":1}類之值轉型即拋TypeError而使本函數reject(2026-12-16 da1221c)
function textOrNone(v) {
    return (isstr(v) || isnum(v) || isbol(v)) ? v : ''
}


/**
 * 自Responses API之output陣列取出文字內容(僅取message型元素之output_text)
 *
 * reasoning型元素為模型思考過程(Zen實測其content為空陣列)，不屬回覆內容故略過；
 * 多個message元素依序串接
 *
 * @param {Array} output 輸入回應之output陣列
 * @returns {String} 回傳串接後之文字內容，無有效內容回傳空字串
 * @example
 *
 * import { extractOutputText } from './src/dispatchApiOpenaiResponses.mjs'
 *
 * let output = [
 *     { type: 'reasoning', content: [] },
 *     { type: 'message', content: [{ type: 'output_text', text: '完成' }] },
 * ]
 * console.log(extractOutputText(output))
 * // => '完成'
 *
 */
function extractOutputText(output) {
    if (!isarr(output)) {
        return ''
    }
    let rs = []
    for (let item of output) {
        if (get(item, 'type', '') !== 'message') {
            continue
        }
        let content = get(item, 'content', null)
        if (!isarr(content)) {
            continue
        }
        for (let c of content) {
            let t = get(c, 'text', null)
            if (isestr(t)) {
                rs.push(t)
            }
        }
    }
    return rs.join('')
}


/**
 * 單次HTTP呼叫(內部使用, 不含重試邏輯)
 *
 * @param {String} url 輸入完整端點網址字串
 * @param {Object} headers 輸入請求標頭物件
 * @param {String} bodyText 輸入已序列化之請求本體JSON字串(送出前序列化一次, 重試共用)
 * @param {Number} timeoutMs 輸入逾時毫秒
 * @param {Function|null} validator 輸入驗證函式
 * @param {Boolean} acceptTruncated 輸入是否明示接受截斷內容
 * @param {Array} secrets 輸入須遮蔽之機密值字串陣列(全部機密標頭值與key本身)
 * @returns {Promise} 回傳Promise，resolve回傳結果物件
 */
async function callOnce(url, headers, bodyText, timeoutMs, validator, acceptTruncated, secrets) {

    let t0 = Date.now()

    //red, 錯誤路徑文字(外來之回應本體、診斷、validate例外訊息、fetch例外訊息)一律先遮蔽機密值與金鑰樣式集(2026-11-24 tdai4b起比照dispatchApiAnthropic; 見redactText.mjs)
    let red = (s) => redactApiKeyText(s, secrets)

    //redOk, 成功路徑之模型輸出(stdout)只精確遮蔽機密值, 不套樣式集(合法內容可含「sk-…」範例字樣; 同dispatchApiAnthropic; 2026-11-25 t628);
    //redV, 取自伺服器回應之結構化外來值(usage)深層遮蔽(診斷家族: 屬回應中介資料而非模型輸出, 與finishReason同)
    let redOk = (s) => redactText(s, secrets)
    let redV = (v) => redactDeep(v, secrets, true)

    //mkResult, 結果形狀之單一來源(欄位對齊execCli, 追加errorType與usage),
    //durationMs於呼叫當下計算; 失敗分支各自給errorType, 成功分支不帶(僅失敗結果有此欄)
    let mkResult = (patch) => ({
        ok: false,
        stdout: '',
        stderr: '',
        code: null,
        error: '',
        durationMs: Date.now() - t0,
        usage: null,
        ...patch,
    })

    //AbortController, 逾時中止(含回應本體之串流讀取)
    let controller = new AbortController()
    let timer = setTimeout(() => {
        controller.abort()
    }, timeoutMs)

    //本體先取原始位元組再以UTF-8解碼(等同res.text()), 本體非JSON時才有原始位元組可供診斷(見describeNonJsonBody.mjs)
    let res = null
    let raw = new Uint8Array(0)
    let txt = ''
    let tooLarge = false //本體是否逾上限(MAX_REST_BODY_BYTES; 見readBodyCapped.mjs)
    try {
        res = await fetch(url, {
            method: 'POST',
            headers,
            body: bodyText,
            signal: controller.signal,
        })
        let rb = await readBodyCapped(res, MAX_REST_BODY_BYTES)
        tooLarge = !rb.ok
        if (tooLarge) {
            controller.abort() //不再收其餘本體
        }
        raw = rb.raw
        txt = new TextDecoder('utf-8').decode(raw)
    }
    catch (err) {
        clearTimeout(timer)

        //逾時, error以TIMEOUT開頭令dispatchAiFallback視為與金鑰無關而跳組
        if (errField(err, 'name') === 'AbortError') {
            return mkResult({ error: `TIMEOUT after ${timeoutMs / 1000}s`, errorType: 'timeout' })
        }

        //網路層錯誤(DNS/連線拒絕等); 無cause.code者(送出前之例外, 如標頭值含換行)之訊息會夾帶標頭值(含金鑰), 一律遮蔽(見redactText.mjs)
        //拋出值可為null或已撤銷之Proxy(如標頭值之toString拋出者), 一律安全讀取, 訊息經errMsg
        let cause = errField(err, 'cause.code') || red(errMsg(err))
        return mkResult({ error: `FETCH_ERROR: ${cause}`, errorType: 'fetch' })
    }
    clearTimeout(timer)

    //本體逾上限(不論HTTP狀態): 內容已捨棄, 以既有之「回應無效」類回報; 遞補層於HTTP 2xx時據前綴整組跳過(見readBodyCapped.mjs)
    if (tooLarge) {
        return mkResult({
            code: res.status,
            error: BODY_TOO_LARGE,
            errorType: 'invalid-response',
            finishReason: '',
            truncated: false,
        })
    }

    //HTTP非2xx, 原始回應本體放stderr供除錯與分類
    //(Zen實測: 壞金鑰與未知model皆401, 故訊息須讀stderr而非僅看狀態碼)
    if (!res.ok) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: `HTTP ${res.status}`,
            errorType: 'http',
        })
    }

    //解析output/status/usage(token用量原樣透傳; 失敗回應亦可能已耗token, 一併帶出)
    let output = null
    let status = ''
    let incompleteReason = ''
    let failMsg = ''
    let usage = null
    let parsed = true
    try {
        let j = JSON.parse(txt)
        output = get(j, 'output', null)
        status = textOrNone(get(j, 'status', ''))
        incompleteReason = textOrNone(get(j, 'incomplete_details.reason', ''))
        failMsg = textOrNone(get(j, 'error.message', '')) || textOrNone(get(j, 'error.code', ''))
        usage = get(j, 'usage', null)
        if (!isobj(usage)) {
            usage = null
        }
    }
    catch {
        parsed = false
    }
    usage = redV(usage) //原樣透傳之token用量物件, 其字串值與屬性名屬外來文字(成功與失敗結果皆帶出), 先遮蔽(置於解析之try外: 遮蔽失敗不得被誤報為本體非JSON; redV永不拋錯, 失敗時為null)
    //本體非JSON, 與「JSON缺output」分開回報並附原始位元組資訊; 遞補層據前綴整組跳過(見describeNonJsonBody.mjs)
    if (!parsed) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: red(describeNonJsonBody(raw, res.headers, secrets)), //含回應標頭值(content-type等), 屬外來文字故一併遮蔽(前綴INVALID_RESPONSE: body is not JSON不受影響); 本體前綴與機密值重疊者不附hex(排程第649項)
            errorType: 'invalid-response',
            usage,
            finishReason: '',
            truncated: false,
        })
    }

    //fin, 自此起之每個結果皆外顯正規化終止原因與是否截斷(與chat/completions對齊, 規則見checkTruncation.mjs):
    //completed→stop; incomplete→依reason(max_output_tokens→length、content_filter原值、缺→incomplete); 其餘status原值; 缺status→''
    let finishOf = (st, rs) => {
        let sN = normalizeFinishReason(st)
        let rN = normalizeFinishReason(rs)
        if (sN === 'completed') {
            return 'stop'
        }
        if (sN === 'incomplete') {
            return (rN === 'max_output_tokens') ? 'length' : (rN || 'incomplete')
        }
        return sN
    }
    let statusN = normalizeFinishReason(status)
    let finishReason = finishOf(status, incompleteReason)

    //外顯之終止原因取自伺服器回應(status／incomplete_details.reason): 先遮蔽原值、正規化(轉小寫)、再遮蔽一次(前者遮大小寫相符者, 後者遮「轉小寫後才與登錄值相同」者——
    //如全小寫之金鑰而伺服器回顯其大寫版); 判斷用之finishReason維持原值
    let redS = (v) => isestr(v) ? red(v) : v
    let fin = { finishReason: red(finishOf(redS(status), redS(incompleteReason))), truncated: statusN === 'incomplete' }
    let detail = incompleteReason || failMsg || status || 'unknown'
    let isArr = isarr(output)

    //function_call, 本轉接器不支援工具迴圈(見檔頭), 明確回報而不假裝成功
    let hasToolCall = isArr && output.some((o) => get(o, 'type', '') === 'function_call')
    if (hasToolCall) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: 'TOOL_CALLS_UNSUPPORTED: use a cli kind (opencode/claude/codex/antigravity) when tools are needed',
            errorType: 'tool-unsupported',
            usage,
            ...fin,
        })
    }

    //截斷(status為incomplete), 於output檢查與validate之前裁定: 預設失敗, 明示acceptTruncated才交validate放行(見檔頭)
    if (fin.truncated) {
        let partial = isArr ? extractOutputText(output) : ''
        let d = await judgeTruncated({
            finishReason,
            content: partial,
            acceptTruncated,
            validator,
            timeoutMs: Math.max(timeoutMs - (Date.now() - t0), 1), //validate與本次嘗試共用timeoutMs(剩餘時間)
            reasoningTokens: get(usage, 'output_tokens_details.reasoning_tokens', null),
            label: `status=${status} (${detail})`,
        })
        if (!d.accept) {
            return mkResult({
                stdout: strTruncate(red(partial), 500, optTruncate),
                stderr: strTruncate(red((d.note ? `${d.note}\n` : '') + txt), 500, optTruncate), //d.note含呼叫端validate之例外訊息(外來文字), 與本體一併遮蔽再截斷
                code: res.status,
                error: red(d.error), //label含伺服器回傳之status與detail(incomplete_details.reason／error.message), 屬外來文字
                errorType: 'incomplete',
                usage,
                ...fin,
            })
        }
        return mkResult({ ok: true, stdout: redOk(partial), code: res.status, usage, ...fin })
    }

    if (!isArr) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: missing output array',
            errorType: 'invalid-response',
            usage,
            ...fin,
        })
    }

    //其餘非completed(failed/缺status/處理中等)屬非截斷之失敗, 不回半截內容; truncated:false故遞補層照舊換金鑰
    if (statusN !== 'completed') {
        return mkResult({
            stdout: strTruncate(red(extractOutputText(output)), 500, optTruncate),
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: red(`INCOMPLETE_RESPONSE: status=${status || 'missing'} (${detail})`), //status與detail取自伺服器回應, 屬外來文字
            errorType: 'incomplete',
            usage,
            ...fin,
        })
    }

    //content, 自output取message型之output_text
    let content = extractOutputText(output)
    if (content === '') {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: no output_text in output messages',
            errorType: 'invalid-response',
            usage,
            ...fin,
        })
    }

    //validator, error與execCli一致令dispatchAiFallback可統一分流; 拋錯視同拒絕(不reject), 訊息置stderr
    if (validator) {
        let v = await safeValidateAsync(validator, content, Math.max(timeoutMs - (Date.now() - t0), 1)) //validate與本次嘗試共用timeoutMs(剩餘時間)
        if (!v.pass) {
            return mkResult({
                stdout: strTruncate(red(content), 500, optTruncate),
                stderr: red(v.note), //呼叫端validate之例外訊息(外來文字)
                code: res.status,
                error: 'OUTPUT_VALIDATION_FAILED',
                errorType: 'validation',
                usage,
                ...fin,
            })
        }
    }

    return mkResult({
        ok: true,
        stdout: redOk(content), //成功之stdout為模型輸出: 只精確遮蔽(validate已於上方收原文)
        code: res.status,
        usage,
        ...fin,
    })
}


//本轉接器不使用execCli, 全部設定鍵自理, 未知鍵一律忽略


/**
 * 以fetch直呼OpenAI Responses API(/responses)呼叫AI模型
 *
 * 特點：
 * 免安裝CLI、免預先登入，給baseURL＋key＋model即可呼叫(如OpenCode Console之GPT系與Grok系)；
 * 端點型別與dispatchApiOpenaiCompat不同——Console之端點依模型家族而異，收錄前須查官方文件端點欄
 * (https://opencode.ai/v2/docs/console/models/)，打錯端點會得到HTTP 500而非404，詳見providers.mjs檔頭；
 * 僅供純文字生成，需要工具能力請改用CLI類kind(opencode/claude/codex/antigravity)；
 * status非completed(如max_output_tokens耗盡)一律以INCOMPLETE_RESPONSE回報，不回半截內容；
 * 結果結構與dispatchApiOpenaiCompat完全一致，可直接作為dispatchAi與dispatchAiFallback之kind('api-openai-responses')使用；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，作為input置於HTTP body
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} opt.baseURL 輸入API基底網址字串，例如'https://opencode.ai/inference/openai/v1'，將於尾端接上/responses
 * @param {String} opt.model 輸入模型ID字串，例如'gpt-6-luna'
 * @param {String} [opt.key=''] 輸入API key字串，以Bearer置於Authorization標頭，未給(undefined、null、'')代表不帶認證標頭；給了非字串之值回params且不送請求(帳本R-KEYOPT-1)
 * @param {String} [opt.system=''] 輸入system提示詞字串，將置於instructions欄位(Responses API之system管道)，預設''代表不帶
 * @param {Object} [opt.body={}] 輸入額外請求本體物件(如temperature、max_output_tokens、reasoning)，將併入預設body(同名鍵以此為準)，預設{}；未給(undefined、null)為空物件，給了而非一般物件(字串、數字、陣列等)以params回報、不送請求(不略過；帳本R-SAFEOPT-1規則11)。注意輸出上限欄位名為max_output_tokens而非max_tokens；本轉接器不支援工具，帶入tools而模型回function_call時一律以TOOL_CALLS_UNSUPPORTED回報失敗
 * @param {Object} [opt.headers={}] 輸入額外請求標頭物件，同名鍵覆寫預設標頭；預設標頭含'Accept-Encoding: identity'(防伺服器壓縮卻漏標Content-Encoding，見檔頭)，預設{}
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將中止請求(含回應串流讀取)，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String|Function} [opt.validate=undefined] 輸入回覆內容驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與該次HTTP嘗試共用timeoutMs)，拋錯或reject視同驗證失敗(stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，durationMs含驗證時間，預設undefined代表不驗證
 * @param {Boolean} [opt.acceptTruncated=false] 輸入是否接受被截斷(status為incomplete且reason為max_output_tokens)之內容布林值，true代表交validate裁決(無validate則直接接受)且結果標truncated:true；content_filter與可見輸出為空者一律失敗，預設false代表截斷一律失敗
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，4xx(429除外)與截斷不重試，預設0
 * @param {Number} [opt.retryDelayMs=5000] 輸入重試間隔毫秒正整數，實際間隔為retryDelayMs乘以重試次數且上限15000ms，預設5000
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(回覆內容字串)、stderr(失敗時之原始回應本體)、code(HTTP狀態碼，網路錯誤與逾時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，一覽見getErrorType.mjs檔頭)、durationMs(耗時毫秒)、attempts(實際嘗試次數)、usage(原始回應之token用量物件，字串值已遮蔽金鑰、其餘原樣透傳，欄位名為input_tokens/output_tokens/total_tokens，無則null)、finishReason(已取得回應時之正規化終止原因字串，completed為'stop'、max_output_tokens為'length')、truncated(已取得回應時是否被截斷布林值，僅status為incomplete時為true)，本函數不會reject
 * @example
 * //need network, no cli required
 *
 * import dispatchApiOpenaiResponses from './src/dispatchApiOpenaiResponses.mjs'
 *
 * let test = async () => {
 *
 *     //OpenCode Console之GPT系走/responses(非chat/completions), 詳見providers.mjs檔頭; 付費模型不受免費層限制(此例之成功路徑2026-11-03未實測以免產生費用, 僅假金鑰401已實測)
 *     let r = await dispatchApiOpenaiResponses('請只回覆兩個字：完成', {
 *         baseURL: 'https://opencode.ai/inference/openai/v1',
 *         key: 'oc_sk_xxxxxx',
 *         model: 'gpt-6-luna',
 *     })
 *     console.log(r.ok, r.stdout.trim())
 *     // => true 完成
 *
 *     let re = await dispatchApiOpenaiResponses('abc', { baseURL: 'https://opencode.ai/inference/openai/v1', key: 'oc_sk_bad', model: 'gpt-6-luna' })
 *     console.log(re.ok, re.code, re.errorType)
 *     // => false 401 http
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchApiOpenaiResponses(prompt, opt = {}) {

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return getErrorResult('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不送請求(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之baseURL、key、model等不再被讀到, 金鑰不會送往原型鏈上設定之端點)
    let ro = readOwnOpt('w-dispatch-ai dispatchApiOpenaiResponses', opt, ['baseURL', 'model', 'key', 'body'], [], { all: true })
    if (ro.err !== '') {
        return getErrorResult(ro.err)
    }
    opt = ro.o

    //baseURL必填, API無CLI可回退
    let baseURL = get(opt, 'baseURL', null)
    if (!isestr(baseURL)) {
        return getErrorResult('baseURL must be a non-empty string')
    }

    //model必填, responses無預設模型
    let model = get(opt, 'model', null)
    if (!isestr(model)) {
        return getErrorResult('model must be a non-empty string')
    }

    //key, 未給(undefined、null、'')代表不帶認證標頭(部分閘道免認證); 給了而無效(非字串)以params回報、不送請求(帳本R-KEYOPT-1: 不靜默改送不帶認證之請求)
    let rkey = readKey(get(opt, 'key', null))
    if (rkey.err !== '') {
        return getErrorResult(rkey.err)
    }
    let key = rkey.key === '' ? null : rkey.key

    //redEarly, 啟動前params錯誤之外來例外訊息(body／headers之getter、toJSON、標頭值toString拋出者)可能夾帶key, 先遮蔽(key本身與其Bearer標頭值; 其餘標頭值此時尚未物化)
    let redEarly = (s) => redactApiKeyText(s, isestr(key) ? [key, `Bearer ${key}`] : [])

    //system, Responses API之system管道為instructions
    let system = get(opt, 'system', null)

    //bodyExtra
    let rbody = readCallerObj(get(opt, 'body', null), 'body') //呼叫端物件不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 可讀者取物化之淺層副本
    if (!rbody.ok) {
        return getErrorResult(redEarly(rbody.msg))
    }
    let bodyExtra = rbody.value

    //body為影響計費之opt(可帶max_output_tokens、reasoning等): 未給(undefined、null)為空物件; 給了而非一般物件(字串、數字、陣列、Map等)以params回報、不送請求(修前被略過而用伺服器預設輸出上限; 帳本R-SAFEOPT-1規則11)
    let ebody = checkReadObj(bodyExtra, 'body')
    if (ebody !== '') {
        return getErrorResult(redEarly(ebody))
    }
    if (!isobj(bodyExtra)) {
        bodyExtra = {}
    }

    //headersExtra
    let rheaders = readCallerObj(get(opt, 'headers', null), 'headers')
    if (!rheaders.ok) {
        return getErrorResult(redEarly(rheaders.msg))
    }
    let headersExtra = rheaders.value
    if (!isobj(headersExtra)) {
        headersExtra = {}
    }

    //timeoutMs
    let timeoutMs = readTimerMs(opt, 'timeoutMs', DEFAULT_TIMEOUT_MS)

    //maxRetries, 次數類: iseint count(0～4294967295之整數或其數字字串)才採用, 其餘(Infinity、'0x1'、小數、負數、超過上限等)視為未給用0(帳本R-COUNT-1)
    let rd = quietReader(opt)
    let maxRetries = rd.int('maxRetries', 0, { use: 'count', min: 0 })

    //retryDelayMs
    let retryDelayMs = rd.int('retryDelayMs', DEFAULT_RETRY_DELAY_MS, { min: 1 })

    //validator
    let validator = buildOutputValidator(get(opt, 'validate', null))

    //acceptTruncated, 僅明示true才放行截斷內容(見檔頭)
    let acceptTruncated = get(opt, 'acceptTruncated', null) === true

    //url, baseURL尾端斜線正規化後接上端點
    let url = baseURL.replace(/\/+$/, '') + '/responses'

    //body, input為Responses API之輸入欄位; 額外鍵以bodyExtra為準(可覆寫temperature等)
    let body = { model, input: prompt }
    if (isestr(system)) {
        body.instructions = system
    }
    body = { ...body, ...bodyExtra }

    //headers, Accept-Encoding預設identity(防伺服器壓縮卻漏標Content-Encoding, 見檔頭), headersExtra同名鍵可覆寫
    let headers = mergeHeaders(
        { 'Content-Type': 'application/json', 'Accept-Encoding': 'identity' },
        headersExtra,
        isestr(key) ? { 'Authorization': `Bearer ${key}` } : {}, //key有給者優先於headersExtra自帶之Authorization
    )

    //body, 送出前序列化一次(BigInt、循環參照、toJSON或getter拋錯等以params回報; 此前於callOnce內拋錯而歸fetch, 逐把空耗),
    //重試共用同一字串, 不再執行呼叫端之toJSON/getter
    let bodyText = ''
    try {
        bodyText = JSON.stringify(body)
    }
    catch {
        return getErrorResult(redEarly(`body is not JSON-serializable: ${REASON_NOT_SERIALIZABLE}`)) //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項)
    }

    //headers之值, 物化為字串(同fetch之轉換: undefined→'undefined'、數值→字串)且只讀一次; 轉換拋錯以params回報;
    //遮蔽集合(secretHeaderValues)因而涵蓋以toString交出秘密之包裝物件(此前非字串值不在遮蔽集合)
    try {
        for (let k of Object.keys(headers)) {
            headers[k] = String(headers[k])
        }
    }
    catch {
        return getErrorResult(redEarly(`headers is not readable: ${REASON_HEADERS}`)) //同上
    }

    //secrets, 錯誤路徑須遮蔽之機密值: 全部機密標頭值(Authorization、呼叫端自給之x-api-key等; Content-Type與Accept-Encoding除外)與key本身(伺服器常回顯去掉Bearer前綴之本體)
    let secrets = [...secretHeaderValues(headers), ...(isestr(key) ? [key] : [])]

    //重試(wsemi pmRetry; 次數、間隔、期限約束與封頂標記見retryRestCall.mjs); 下列失敗不可重試, 重試只會再送一次必敗(或再燒一次)之請求
    return retryRestCall((tmo) => callOnce(url, headers, bodyText, tmo, validator, acceptTruncated, secrets), {
        maxRetries,
        retryDelayMs,
        timeoutMs,
        hints: readAttemptHints(opt), //遞補層之期限提示(內部鍵attemptHints, 見attemptDeadline.mjs); 未給者無期限約束
        isFinal: (r) => {
            //截斷為決定性(同一請求必然再截斷, 重試只會再燒一次輸出上限)
            if (r.truncated === true) {
                return true
            }

            //4xx(429除外)為客戶端錯誤, 重試無意義
            let c = r.code
            return isnum(c) && c >= 400 && c < 500 && c !== 429
        },
    })
}


export default dispatchApiOpenaiResponses
export { extractOutputText }
