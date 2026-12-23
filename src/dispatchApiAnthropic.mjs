import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import readTimerMs from './readTimerMs.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import getErrorResult from './getErrorResult.mjs'
import { readCallerObj, errMsg, errField, asText, REASON_NOT_SERIALIZABLE, REASON_HEADERS } from './callUserFn.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import { readStrOpt, readEnumOpt, readFunOpt, checkReadObj, ANTHROPIC_EFFORTS } from './readSafeOpt.mjs'
import redactText, { secretHeaderValues, redactApiKeyText, redactDeep } from './redactText.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { normalizeFinishReason, safeValidateAsync, judgeTruncated } from './checkTruncation.mjs'
import describeNonJsonBody from './describeNonJsonBody.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { classifyRestFailure, classifyFetchError } from './failureKind.mjs'
import { readAttemptHints } from './attemptDeadline.mjs'
import retryRestCall from './retryRestCall.mjs'
import mergeHeaders from './mergeHeaders.mjs'


// dispatchApiAnthropic.mjs — 以fetch直呼Anthropic Messages API(POST /v1/messages), 以Console之API金鑰計費
//
// 【為何需要】使用者持有Anthropic Console之API額度(與Claude訂閱額度分開計費)。純文字生成(摘要、分析、改寫、產出JSON——素材已在prompt內)
//   直呼REST即可: 免安裝CLI、免預先登入、不受CLI版本與憑證優先序影響; 要工具(讀檔、grep、shell)請用CLI類(kind claude + key, 見dispatchClaude.mjs),
//   選型判準見adapters.mjs檔頭。本轉接器與其他REST轉接器同形(回傳物件、errorType、重試、遞補層分流), 差異集中於Anthropic協定。
//
// 【請求形狀(2026-10-24依官方Messages API與claude-api技能查證)】
//   POST <baseURL>/v1/messages; 標頭x-api-key(金鑰, 非Authorization: Bearer)、anthropic-version: 2023-06-01(必填, 缺則伺服器回400)、Content-Type: application/json;
//   本體: model、max_tokens(必填, 預設16000)、messages: [{role:'user', content: prompt}]、system(頂層字串欄位, 非messages內之角色)、
//   output_config: { effort }(effort選項)。不送stream(非串流, 見下)、不送tools、不送temperature/top_p/top_k。
//
// 【思考與effort(各模型限制; providers.mjs之anthropic:條目引用)】
//   claude-opus-5-6 / claude-sonnet-5-6 / claude-haiku-5-5 / claude-fable-5-2皆為自適應思考: 省略thinking欄位即開啟, 故本轉接器預設不送thinking。
//   - Opus 5.6: 思考恆開、不可關閉——只收省略thinking或{type:'adaptive'}; effort為唯一調節手段, API預設medium(非high), 故條目明給high。
//     另須組織允許30天資料保留, 不符者API回400(具零保留資格之組織另計)。
//   - Sonnet 5.6: 同Opus 5.6只收省略thinking或{type:'adaptive'}; {type:'disabled'}、{type:'enabled',budget_tokens}與{type:'between_tools'}(Sonnet 5.5可用)皆回400;
//     API預設effort medium(Sonnet 5.5為high), 故條目明給high。
//   - Haiku 5.5: 預設自適應思考; {type:'disabled'}僅effort low~high可用(xhigh/max回400); API預設effort medium。
//   - Fable 5.2: 同Opus 5.6只收省略thinking或{type:'adaptive'}, 亦須允許30天資料保留; API預設effort為high(與上列三者不同)。
//   - 四者皆已移除temperature/top_p/top_k(非預設值回400), 本轉接器不送; 亦不支援assistant預填(prefill, 回400)。
//   - 思考預設display為omitted(thinking區塊的thinking字串為空, 僅signature), 思考token計入max_tokens且不另列於usage——
//     故max_tokens須為思考與回覆預留空間; 預設16000(非串流之安全上限量級: 官方SDK對預期逾10分鐘之非串流請求拒絕送出, 約對應max_tokens>21333;
//     本轉接器不串流, 需要更大輸出請改用批次或自行串流, 或確認網路對長連線的閒置容忍)。
//   - 需要更精細控制(thinking.display、budget等)經opt.body覆寫, 例如body:{ thinking:{ type:'adaptive', display:'summarized' } }。
//   - 伺服器端遞補(fallbacks, beta server-side-fallback-2026-07-01)預設不送: 它會在同一次呼叫內改用他型模型、以他型單價計費, 屬計費行為變更,
//     且Haiku 5.5不支援; 供應商層的遞補由dispatchAiFallback負責。需要時經opt.body.fallbacks與opt.headers['anthropic-beta']自行開啟。
//
// 【stop_reason處置(HTTP 200亦可能失敗)】
//   end_turn / stop_sequence / 未知值   視為正常結束(未知值不可誤殺, 同其他REST轉接器)
//   max_tokens   截斷: 預設失敗(INCOMPLETE_RESPONSE、errorType incomplete、truncated true、不重試)——規則單一來源見checkTruncation.mjs;
//                思考耗盡max_tokens而無可見輸出者一律失敗(即使acceptTruncated); acceptTruncated:true才放行有部分文字者
//   refusal      安全分類器拒答(HTTP 200, stop_details含category): 失敗(error 'REFUSED: stop_reason=refusal (category=…)'、errorType refusal), 部分文字置stdout、
//                stop_details置stderr; 不重試, 遞補層視為與金鑰無關而整組跳過(同請求換金鑰必然再被拒); 由遞補鏈下一個條目接手
//   tool_use     本轉接器不支援工具, TOOL_CALLS_UNSUPPORTED(errorType tool-unsupported), 同其他REST轉接器
//   pause_turn   僅伺服器工具會出現(本轉接器不送工具), 保守視為未完成: INCOMPLETE_RESPONSE(errorType incomplete, 非截斷)
//   schema_enforcement_failed   Claude Opus 5.6／Sonnet 5.6之結構化輸出或strict工具(本轉接器不送, 呼叫端可經opt.body帶入)而模型未能產生合schema之內容(HTTP 200):
//                不可當成功, 同pause_turn之失敗形狀(INCOMPLETE_RESPONSE、errorType incomplete、非截斷, 部分文字置stdout、原始本體置stderr), 不重試;
//                不受validate與acceptTruncated改判。遞補層同pause_turn(換組內下一把金鑰, 用盡後接下一個條目)
//   結果之finishReason為stop_reason小寫原值(end_turn、max_tokens、refusal…), truncated僅max_tokens為true。
//
// 【HTTP錯誤(皆errorType http、code為狀態碼、error為'HTTP <碼>', 原始本體置stderr, 另帶apiErrorType取自error.type)】
//   400 invalid_request_error(參數錯誤; 亦用於組織/工作區自訂花費上限, 及——第三方回報——「Your credit balance is too low to access the Anthropic API」額度不足)
//   401 authentication_error(金鑰無效/撤銷/過期)  402 billing_error(帳務問題)  403 permission_error(金鑰無權限)  404 not_found_error(含模型不存在/無權使用)
//   413 request_too_large  429 rate_limit_error(限流; 達用量級別之月花費上限者無retry-after且持續失敗)  500 api_error  504 timeout_error  529 overloaded_error(過載)
//   重試語意對齊execCli與其他REST轉接器: 4xx(429除外)為客戶端錯誤不重試; 429/5xx(含529)/網路錯誤/逾時依maxRetries線性退避重試(不讀retry-after)。
//   遞補層: 429觸發cooldownMs內建冷卻; 其餘HTTP錯誤(401/402/403與額度類400)換組內下一把金鑰、不整組跳過; 額度類字樣的冷卻可由呼叫端經coolDetect注入。
//
// 【key不外洩】錯誤路徑(fetch例外訊息、HTTP錯誤本體、refusal細節、部分輸出、非JSON診斷之回應標頭值、呼叫端validate之例外訊息、
//   啟動前params錯誤之外來例外訊息)一律先經redactApiKeyText: 遮蔽本次全部機密標頭值與key本身、再遮蔽sk-ant-樣式(見redactText.mjs);
//   成功之stdout為模型輸出: 只精確遮蔽本次機密值(redactText), 不做樣式遮蔽(合法內容可含「sk-ant-api03-…」範例字樣)。
//   usage(深層)、finishReason取自伺服器回應, 亦先遮蔽(診斷家族; 2026-11-25 t628起與三家REST一致, 修前原樣透傳)。標頭值先物化為字串且只讀一次, 與其他REST轉接器相同。
//
// 【沿用其他REST轉接器之既有規則】預設Accept-Encoding: identity(防伺服器壓縮卻漏標Content-Encoding)、HTTP 200但本體非JSON另報INVALID_RESPONSE(describeNonJsonBody.mjs)、
//   截斷於validate之前裁定、validate支援Promise與該次嘗試共用timeoutMs、body/headers不可讀或不可序列化以params回報、不reject。
//
// 【失敗細分類failureKind(2026-10-25 dispatch-run01)】每個失敗結果另帶failureKind(沒額度/脈絡過長/限流/過載/金鑰無效/無權限/網路/其他, 一覽、判準與依據見failureKind.mjs檔頭)
//   與failureDetail(API錯誤訊息, 已遮蔽key, ≤200字元); errorType與error照舊不動。HTTP非2xx依狀態碼、error.type、error.message與error.details.error_code分類;
//   逾時歸'network'; fetch例外依classifyFetchError(有cause.code＝'network'、標頭值非法＝'key-invalid'、其餘無法判定＝'other'維持既有處置);
//   截斷、拒答、驗證失敗、結構不合規、params等歸'other'。遞補層依failureKind處置(見dispatchAiFallback.mjs檔頭【failureKind處置】)。
//   重試: 沒額度(含月花費上限429)與脈絡過長為決定性失敗，不重試(限流429與過載529照舊依maxRetries重試)。opt.fetch(Function, 預設全域fetch)可注入以利測試。
//
// 【結果結構】{ ok, stdout, stderr, code, error, durationMs, attempts, usage, finishReason, truncated }, 失敗另帶errorType(一覽見getErrorType.mjs檔頭)與failureKind、failureDetail;
//   usage為原始回應之usage物件原樣透傳(input_tokens、output_tokens、cache_*等; 思考token含於output_tokens)。


//預設值
let DEFAULT_BASE_URL = 'https://api.anthropic.com'
let ANTHROPIC_VERSION = '2023-06-01'
let DEFAULT_MAX_TOKENS = 16000
let DEFAULT_TIMEOUT_MS = dfTimeoutMs //全套件統一預設300000
let DEFAULT_RETRY_DELAY_MS = 5000
let STOP_SCHEMA_FAILED = 'schema_enforcement_failed' //結構化輸出／strict工具之終止原因(見檔頭【stop_reason處置】)

//effort有效值(low/medium/high/xhigh/max)為ANTHROPIC_EFFORTS(readSafeOpt.mjs, 轉接器與遞補層共用之單一來源); 給了而不在其內者以params回報(規則11)

//非機密之標頭(其值出現在錯誤本體中不應被遮蔽): 版本與beta旗標; Content-Type與Accept-Encoding已由secretHeaderValues排除
let PUBLIC_HEADERS = ['anthropic-version', 'anthropic-beta']


//optTruncate, 裁切失敗結果之內容時於刪節號後標註原始總長度(同execCli)
let optTruncate = {
    funWithMsg: (str) => `(truncated, total ${str.length} chars)`,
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
 * @param {Array} secrets 輸入須遮蔽之機密值字串陣列
 * @param {Function} fetchFn 輸入fetch函數(預設全域fetch，可由opt.fetch注入)
 * @returns {Promise} 回傳Promise，resolve回傳結果物件
 */
async function callOnce(url, headers, bodyText, timeoutMs, validator, acceptTruncated, secrets, fetchFn) {

    let t0 = Date.now()

    //red, 錯誤路徑文字一律先遮蔽機密值與sk-ant-樣式
    let red = (s) => redactApiKeyText(s, secrets)

    //mkResult, 結果形狀之單一來源(欄位對齊execCli, 追加errorType與usage); 成功分支不帶errorType與failureKind;
    //失敗未明給failureKind者歸'other'(截斷、拒答、驗證失敗、結構不合規等, 遞補層維持既有處置)
    let mkResult = (patch) => {
        let out = {
            ok: false,
            stdout: '',
            stderr: '',
            code: null,
            error: '',
            durationMs: Date.now() - t0,
            usage: null,
            ...patch,
        }
        if (out.ok !== true && out.failureKind === undefined) {
            out.failureKind = 'other'
        }
        return out
    }

    //AbortController, 逾時中止(含回應本體之串流讀取)
    let controller = new AbortController()
    let timer = setTimeout(() => {
        controller.abort()
    }, timeoutMs)

    //本體先取原始位元組再以UTF-8解碼, 本體非JSON時才有原始位元組可供診斷(見describeNonJsonBody.mjs)
    let res = null
    let raw = new Uint8Array(0)
    let txt = ''
    let tooLarge = false //本體是否逾上限(MAX_REST_BODY_BYTES; 見readBodyCapped.mjs)
    try {
        res = await fetchFn(url, {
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

        //逾時, error以TIMEOUT開頭令dispatchAiFallback視為與金鑰無關而跳組; failureKind歸網路類(逾時)
        if (errField(err, 'name') === 'AbortError') {
            return mkResult({ error: `TIMEOUT after ${timeoutMs / 1000}s`, errorType: 'timeout', failureKind: 'network' })
        }

        //網路層錯誤; 無cause.code者(送出前之例外, 如標頭值含換行)之訊息會夾帶標頭值(含金鑰), 一律遮蔽;
        //failureKind: 有cause.code(連線拒絕、DNS、TLS等)＝network; 標頭值非法(金鑰含換行等)＝key-invalid(屬金鑰層, 須換把); 其餘無法判定＝other(維持既有處置: 換下一把), 見failureKind.mjs之classifyFetchError
        let cause = errField(err, 'cause.code') || red(errMsg(err))
        return mkResult({ error: `FETCH_ERROR: ${cause}`, errorType: 'fetch', failureKind: classifyFetchError(err) })
    }
    clearTimeout(timer)

    //本體逾上限(不論HTTP狀態): 內容已捨棄, 以既有之「回應無效」類回報; 遞補層於HTTP 2xx時據前綴整組跳過(見readBodyCapped.mjs)
    //failureKind只能依狀態碼判(無本體可讀): 非2xx照狀態碼(401為key-invalid、429為rate-limit等), 2xx為other
    if (tooLarge) {
        return mkResult({
            code: res.status,
            error: BODY_TOO_LARGE,
            errorType: 'invalid-response',
            failureKind: res.ok ? 'other' : classifyRestFailure({ status: res.status }),
            finishReason: '',
            truncated: false,
        })
    }

    //HTTP非2xx, 原始回應本體放stderr供除錯與分類; apiErrorType取自本體error.type(如rate_limit_error、billing_error);
    //failureKind依狀態碼、error.type、error.message與error.details.error_code細分(見failureKind.mjs), failureDetail為API訊息(已遮蔽, ≤200字元)
    if (!res.ok) {
        let apiErrorType = ''
        let apiMessage = ''
        let apiErrorCode = ''
        try {
            let ej = JSON.parse(txt)
            let t = get(ej, 'error.type', '')
            apiErrorType = isestr(t) ? strTruncate(red(t), 80, optTruncate) : ''
            let m = get(ej, 'error.message', '')
            apiMessage = isestr(m) ? m : ''
            let c = get(ej, 'error.details.error_code', '')
            apiErrorCode = isestr(c) ? c : ''
        }
        catch {}
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: `HTTP ${res.status}`,
            errorType: 'http',
            apiErrorType,
            failureKind: classifyRestFailure({ status: res.status, apiErrorType, message: apiMessage, errorCode: apiErrorCode }),
            failureDetail: strTruncate(red(apiMessage), 200, optTruncate),
        })
    }

    //解析成功本體
    let j = null
    let parsed = true
    try {
        j = JSON.parse(txt)
    }
    catch {
        parsed = false
    }

    //本體非JSON, 與「JSON缺content」分開回報並附原始位元組資訊; 遞補層據前綴整組跳過(見describeNonJsonBody.mjs)
    if (!parsed) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: red(describeNonJsonBody(raw, res.headers, secrets)), //含回應標頭值(content-type等), 屬外來文字故一併遮蔽(前綴INVALID_RESPONSE: body is not JSON不受影響); 本體前綴與機密值重疊者不附hex(排程第649項)
            errorType: 'invalid-response',
            finishReason: '',
            truncated: false,
        })
    }

    let usage = get(j, 'usage', null)
    if (!isobj(usage)) {
        usage = null
    }
    usage = redactDeep(usage, secrets, true) //原樣透傳之token用量物件, 其字串值與屬性名屬外來文字(成功與失敗結果皆帶出), 先遮蔽(診斷家族; 2026-11-25 t628與三家REST一致)
    let content = get(j, 'content', null)
    let blocks = isarr(content) ? content : []
    let stopDetails = get(j, 'stop_details', null)

    //fin, 自此起之每個結果皆外顯終止原因(stop_reason小寫原值)與是否截斷(僅max_tokens)
    let finishReason = normalizeFinishReason(get(j, 'stop_reason', null))
    //外顯之終止原因取自伺服器回應: 先遮蔽原值、正規化(轉小寫)、再遮蔽一次(前者遮大小寫相符者, 後者遮「轉小寫後才與登錄值相同」者——
    //如全小寫之金鑰而伺服器回顯其大寫版); 判斷用之finishReason維持原值
    let stopRaw = get(j, 'stop_reason', null)
    let fin = { finishReason: red(normalizeFinishReason(isestr(stopRaw) ? red(stopRaw) : stopRaw)), truncated: finishReason === 'max_tokens' }

    //text, 全部text區塊依序串接(thinking、redacted_thinking等其他區塊略過); hasText為是否至少有一個text區塊
    let texts = blocks.filter((b) => get(b, 'type', '') === 'text' && isstr(get(b, 'text', null)))
    let text = texts.map((b) => b.text).join('')
    let hasText = texts.length > 0

    //refusal, 安全分類器拒答(HTTP 200), 於結構檢查之前裁定(拒答時content可為空陣列)
    if (finishReason === 'refusal') {
        let cat = get(stopDetails, 'category', null)
        let category = isestr(cat) ? strTruncate(red(cat), 60, optTruncate) : 'unknown'
        return mkResult({
            stdout: strTruncate(red(text), 500, optTruncate),
            stderr: isobj(stopDetails) ? strTruncate(red(JSON.stringify(stopDetails)), 500, optTruncate) : '',
            code: res.status,
            error: `REFUSED: stop_reason=refusal (category=${category})`,
            errorType: 'refusal',
            usage,
            ...fin,
        })
    }

    //tool_use, 本轉接器不支援工具迴圈(同其他REST轉接器), 明確回報而不假裝成功
    if (finishReason === 'tool_use' || blocks.some((b) => get(b, 'type', '') === 'tool_use')) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: 'TOOL_CALLS_UNSUPPORTED: use a cli kind (opencode/claude/codex/antigravity) when tools are needed',
            errorType: 'tool-unsupported',
            usage,
            ...fin,
        })
    }

    //content須為陣列
    if (!isarr(content)) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: missing content array',
            errorType: 'invalid-response',
            usage,
            ...fin,
        })
    }

    //pause_turn(僅伺服器工具會出現, 本轉接器不送工具)保守視為未完成;
    //schema_enforcement_failed(呼叫端經opt.body帶結構化輸出或strict工具而模型未能產生合schema之內容)不可當成功, 同一失敗形狀
    if (finishReason === 'pause_turn' || finishReason === STOP_SCHEMA_FAILED) {
        return mkResult({
            stdout: strTruncate(red(text), 500, optTruncate),
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: `INCOMPLETE_RESPONSE: stop_reason=${finishReason}`,
            errorType: 'incomplete',
            usage,
            ...fin,
        })
    }

    //max_tokens, 截斷於null檢查與validate之前裁定: 預設失敗, 明示acceptTruncated才交validate放行(規則見checkTruncation.mjs; 思考耗盡而無可見輸出者一律失敗)
    if (fin.truncated) {
        let d = await judgeTruncated({
            finishReason: 'length', //checkTruncation之放行規則以'length'代表「輸出上限截斷」
            content: text,
            acceptTruncated,
            validator,
            timeoutMs: Math.max(timeoutMs - (Date.now() - t0), 1), //validate與本次嘗試共用timeoutMs(剩餘時間)
            reasoningTokens: null, //Anthropic不另列思考token(含於output_tokens)
            label: 'stop_reason=max_tokens',
        })
        if (!d.accept) {
            return mkResult({
                stdout: strTruncate(red(text), 500, optTruncate),
                stderr: strTruncate(red((d.note ? `${d.note}\n` : '') + txt), 500, optTruncate), //d.note含呼叫端validate之例外訊息(外來文字), 與本體一併遮蔽再截斷
                code: res.status,
                error: d.error,
                errorType: 'incomplete',
                usage,
                ...fin,
            })
        }
        return mkResult({ ok: true, stdout: redactText(text, secrets), code: res.status, usage, ...fin }) //成功之stdout為模型輸出: 只精確遮蔽本次機密值, 不套sk-ant-樣式(同dispatchClaude)
    }

    //無任何text區塊(如僅thinking), 結構不合規
    if (!hasText) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: no text block in content',
            errorType: 'invalid-response',
            usage,
            ...fin,
        })
    }

    //validator, error與execCli一致令dispatchAiFallback可統一分流; 拋錯視同拒絕(不reject), 訊息置stderr
    if (validator) {
        let v = await safeValidateAsync(validator, text, Math.max(timeoutMs - (Date.now() - t0), 1)) //validate與本次嘗試共用timeoutMs(剩餘時間)
        if (!v.pass) {
            return mkResult({
                stdout: strTruncate(red(text), 500, optTruncate),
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
        stdout: redactText(text, secrets), //同上: 成功之stdout只精確遮蔽
        code: res.status,
        usage,
        ...fin,
    })
}


//本轉接器不使用execCli, 全部設定鍵自理, 未知鍵一律忽略


/**
 * 以fetch直呼Anthropic Messages API(POST /v1/messages)呼叫Claude模型，以Console之API金鑰計費
 *
 * 特點：
 * 免安裝CLI、免預先登入，給key＋model即可呼叫；僅供純文字生成(素材已在prompt內之任務)——
 * 需要讀本機檔案、grep、執行指令等工具能力時，請改用CLI類kind(claude，並給key以API金鑰計費)；
 * 思考與effort依各模型現行規則(見檔頭【思考與effort】)：預設不送thinking(自適應思考)，effort以output_config.effort送出；
 * stop_reason之處置見檔頭：max_tokens預設失敗(截斷)、refusal失敗且遞補層整組跳過、tool_use不支援、pause_turn與schema_enforcement_failed失敗(incomplete、非截斷)；
 * 錯誤依HTTP狀態碼分流：4xx(429除外)為客戶端錯誤不重試，429/5xx(含529)/網路錯誤/逾時依maxRetries線性退避重試；
 * key只置於x-api-key標頭，錯誤路徑之任何文字皆遮蔽key與sk-ant-樣式；
 * 結果結構與逾時/驗證失敗之error字樣對齊execCli，可直接作為dispatchAi與dispatchAiFallback之kind('api-anthropic')使用；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，作為user訊息置於HTTP body
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} opt.model 輸入模型ID字串，例如'claude-opus-5-6'、'claude-sonnet-5-6'、'claude-haiku-5-5'(完整ID，不加日期後綴)；Messages API無預設模型故必填
 * @param {String} [opt.key=''] 輸入Anthropic API金鑰字串(sk-ant-…)，置於x-api-key標頭，未給(undefined、null、'')代表不帶認證標頭(僅供不需金鑰之閘道；直連官方端點會回401)；給了非字串之值回params且不送請求(帳本R-KEYOPT-1)
 * @param {String} [opt.baseURL='https://api.anthropic.com'] 輸入API基底網址字串(不含/v1，尾端/v1會被去除)，將於尾端接上/v1/messages，未給(undefined、null)用官方端點，給了而非非空字串(含'')以params回報、不送請求(不退回官方端點使金鑰改送官方；排程第553項)
 * @param {String} [opt.system=''] 輸入system提示詞字串，置於頂層system欄位(非messages內之角色)，預設''代表不帶
 * @param {String} [opt.effort=''] 輸入思考強度字串，'low'、'medium'、'high'、'xhigh'、'max'之一，以output_config.effort送出，預設''代表不送(由API依模型決定：Opus 5.6、Sonnet 5.6與Haiku 5.5為medium、Fable 5.2為high)；未給(undefined、null、'')才不送，給了而不在五個值內以params回報、不送請求(不改用API預設檔位；影響計費之opt，帳本R-SAFEOPT-1規則11)
 * @param {Object} [opt.body={}] 輸入額外請求本體物件(如max_tokens、thinking、output_config、fallbacks)，將併入預設body(同名鍵以此為準)，預設{}。預設body為{ model, max_tokens: 16000, messages, system?, output_config? }。未給(undefined、null)為空物件，給了而非一般物件(字串、數字、陣列等)以params回報、不送請求(不略過而用預設max_tokens；帳本R-SAFEOPT-1規則11)。注意本轉接器不支援工具，帶入tools而模型回tool_use時一律以TOOL_CALLS_UNSUPPORTED回報失敗，需要工具請改用CLI類kind
 * @param {Object} [opt.headers={}] 輸入額外請求標頭物件，同名鍵(不分大小寫)覆寫預設標頭而不重複送出；預設標頭含'anthropic-version: 2023-06-01'與'Accept-Encoding: identity'，預設{}
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將中止請求(含回應串流讀取)，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String|Function} [opt.validate=undefined] 輸入回覆內容驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與該次HTTP嘗試共用timeoutMs)，拋錯或reject視同驗證失敗(stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，預設undefined代表不驗證
 * @param {Boolean} [opt.acceptTruncated=false] 輸入是否接受被截斷(stop_reason為max_tokens)之內容布林值，true代表交validate裁決(無validate則直接接受)且結果標truncated:true；無可見輸出(思考耗盡max_tokens)者一律失敗，預設false代表截斷一律失敗(errorType incomplete)
 * @param {Function} [opt.fetch=globalThis.fetch] 輸入fetch函數，可注入以利測試(不發真實請求)，簽章同全域fetch(url, init)，預設全域fetch；未給(undefined、null)用全域fetch，給了而非函數以params回報、不送請求(不改走全域fetch而發出真實請求；帳本R-SAFEOPT-1規則11)
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，4xx(429除外)、截斷與拒答不重試，預設0
 * @param {Number} [opt.retryDelayMs=5000] 輸入重試間隔毫秒正整數，實際間隔為retryDelayMs乘以重試次數且上限15000ms，預設5000
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(回覆文字，全部text區塊串接)、stderr(失敗時之原始回應本體或refusal之stop_details)、code(HTTP狀態碼，網路錯誤與逾時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，一覽見getErrorType.mjs檔頭，本轉接器另有'refusal')、durationMs(耗時毫秒)、attempts(實際嘗試次數)、usage(原始回應之usage物件原樣透傳，無則null)、finishReason(已取得回應時之stop_reason小寫原值，缺值為'')、truncated(是否因max_tokens截斷布林值)、apiErrorType(僅HTTP非2xx時，取自錯誤本體error.type之字串，如'rate_limit_error'、'billing_error'，無法解析為'')、failureKind(僅失敗時，細分類字串：'no-credit'沒額度｜'context-too-long'脈絡過長｜'rate-limit'限流｜'overloaded'過載｜'key-invalid'金鑰無效｜'no-permission'無權限｜'network'網路(連不上、逾時)｜'other'其他，判準與依據見failureKind.mjs檔頭)、failureDetail(僅HTTP非2xx時，API錯誤訊息，已遮蔽金鑰，截斷至200字元)，本函數不會reject
 * @example
 * //need network, no cli required
 *
 * import dispatchApiAnthropic from './src/dispatchApiAnthropic.mjs'
 *
 * let test = async () => {
 *
 *     //金鑰自.env的ANTHROPIC_KEYS取得(readEnvFile不污染process.env); 勿把Console金鑰設為全域ANTHROPIC_API_KEY
 *     let r1 = await dispatchApiAnthropic('請只回覆兩個字：完成', {
 *         key: 'sk-ant-api03-xxxxxx',
 *         model: 'claude-haiku-5-5',
 *         effort: 'low',
 *     })
 *     console.log(r1.ok, r1.stdout.trim(), r1.finishReason)
 *     // => true 完成 end_turn
 *
 *     let re = await dispatchApiAnthropic('abc', { key: 'sk-bad', model: 'claude-haiku-5-5' })
 *     console.log(re.ok, re.code, re.errorType, re.apiErrorType)
 *     // => false 401 http authentication_error
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchApiAnthropic(prompt, opt = {}) {

    //paramsErr, 啟動前之參數檢核失敗(failureKind恆為'other')
    let paramsErr = (msg) => ({ ...getErrorResult(msg), failureKind: 'other' })

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return paramsErr('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不送請求(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之baseURL、key、fetch等不再被讀到, 金鑰不會送往原型鏈上設定之端點)
    let ro = readOwnOpt('w-dispatch-ai dispatchApiAnthropic', opt, ['model', 'key', 'baseURL', 'fetch', 'effort', 'system', 'body'], [], { all: true })
    if (ro.err !== '') {
        return paramsErr(ro.err)
    }
    opt = ro.o

    //model必填, Messages API無預設模型
    let model = get(opt, 'model', null)
    if (!isestr(model)) {
        return paramsErr('model must be a non-empty string')
    }

    //fetchFn, 可注入(測試不發真實請求); 未給(undefined、null)用全域fetch; 給了而非函數以params回報、不送請求(修前改走全域fetch而發出真實請求, 計費路徑改變; 帳本R-SAFEOPT-1規則11)
    let rfetch = readFunOpt(get(opt, 'fetch', null), 'fetch')
    if (rfetch.err !== '') {
        return paramsErr(rfetch.err)
    }
    let fetchFn = rfetch.value === null ? fetch : rfetch.value

    //baseURL, 未給(undefined、null)用官方端點; 給了而無效以params回報、不送請求(帳本R-SAFEOPT-1: 不退回官方端點, 否則金鑰改送官方); 正規化: 去尾端斜線與尾端/v1(端點路徑由本函數接上)
    let rbase = readStrOpt(get(opt, 'baseURL', null), 'baseURL')
    if (rbase.err !== '') {
        return paramsErr(rbase.err)
    }
    let baseURL = rbase.value === null ? DEFAULT_BASE_URL : rbase.value
    let url = baseURL.replace(/\/+$/, '').replace(/\/v1$/, '') + '/v1/messages'

    //key, 未給(undefined、null、'')代表不帶認證標頭; 給了而無效(非字串)以params回報、不送請求(帳本R-KEYOPT-1: 不靜默改送不帶認證之請求)
    let rkey = readKey(get(opt, 'key', null))
    if (rkey.err !== '') {
        return paramsErr(rkey.err)
    }
    let key = rkey.key === '' ? null : rkey.key

    //redEarly, 啟動前(組本體與標頭階段)之params錯誤訊息含外來例外文字(呼叫端getter、toJSON、toString之例外), 可能夾帶key, 一律先遮蔽
    let redEarly = (s) => redactApiKeyText(s, isestr(key) ? [key] : [])

    //system
    let system = get(opt, 'system', null)

    //effort為影響計費之opt(思考強度): 未給(undefined、null、'')不送, 由API依模型決定; 給了而不在五個有效值內以params回報、不送請求(修前無效時悄悄不送而改用API預設檔位; 規則11)
    let reffort = readEnumOpt(get(opt, 'effort', null), 'effort', ANTHROPIC_EFFORTS)
    if (reffort.err !== '') {
        return paramsErr(reffort.err)
    }
    let effort = reffort.value

    //bodyExtra
    let rbody = readCallerObj(get(opt, 'body', null), 'body') //呼叫端物件不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 可讀者取物化之淺層副本
    if (!rbody.ok) {
        return paramsErr(redEarly(rbody.msg))
    }
    let bodyExtra = rbody.value

    //body為影響計費之opt(可帶max_tokens、thinking等): 未給(undefined、null)為空物件; 給了而非一般物件(字串、數字、陣列、Map等)以params回報、不送請求(修前被略過而用預設max_tokens; 規則11)
    let ebody = checkReadObj(bodyExtra, 'body')
    if (ebody !== '') {
        return paramsErr(ebody)
    }
    if (!isobj(bodyExtra)) {
        bodyExtra = {}
    }

    //headersExtra
    let rheaders = readCallerObj(get(opt, 'headers', null), 'headers')
    if (!rheaders.ok) {
        return paramsErr(redEarly(rheaders.msg))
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

    //body, 額外鍵以bodyExtra為準
    let body = { model, max_tokens: DEFAULT_MAX_TOKENS, messages: [{ role: 'user', content: prompt }] }
    if (isestr(system)) {
        body.system = system
    }
    if (effort !== null) {
        body.output_config = { effort } //已於前段驗為ANTHROPIC_EFFORTS內之值(未給或''為null)
    }
    body = { ...body, ...bodyExtra }

    //headers, 預設標頭之後併入headersExtra(同名鍵不分大小寫覆寫: fetch對大小寫不同的同名標頭會合併成逗號串, 金鑰與版本不可被合併)
    let headers = mergeHeaders(
        { 'Content-Type': 'application/json', 'Accept-Encoding': 'identity', 'anthropic-version': ANTHROPIC_VERSION },
        isestr(key) ? { 'x-api-key': key } : {},
        headersExtra,
    )

    //body, 送出前序列化一次(BigInt、循環參照、toJSON或getter拋錯等以params回報), 重試共用同一字串
    let bodyText = ''
    try {
        bodyText = JSON.stringify(body)
    }
    catch {
        return paramsErr(redEarly(`body is not JSON-serializable: ${REASON_NOT_SERIALIZABLE}`)) //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項)
    }

    //headers之值, 物化為字串(同fetch之轉換)且只讀一次; 轉換拋錯以params回報
    try {
        for (let k of Object.keys(headers)) {
            headers[k] = String(headers[k])
        }
    }
    catch {
        return paramsErr(redEarly(`headers is not readable: ${REASON_HEADERS}`)) //同上
    }

    //secrets, 錯誤路徑須遮蔽之機密值: 全部機密標頭值(x-api-key、Authorization、呼叫端自給者; 版本與beta旗標除外)與key本身
    let secretSrc = {}
    for (let k of Object.keys(headers)) {
        if (!PUBLIC_HEADERS.includes(k.toLowerCase())) {
            secretSrc[k] = headers[k]
        }
    }
    let secrets = [...secretHeaderValues(secretSrc), ...(isestr(key) ? [key] : [])]

    //重試(wsemi pmRetry; 次數、間隔、期限約束與封頂標記見retryRestCall.mjs); 下列失敗不可重試, 重試只會再送一次必敗(或再燒一次)之請求
    return retryRestCall((tmo) => callOnce(url, headers, bodyText, tmo, validator, acceptTruncated, secrets, fetchFn), {
        maxRetries,
        retryDelayMs,
        timeoutMs,
        hints: readAttemptHints(opt), //遞補層之期限提示(內部鍵attemptHints, 見attemptDeadline.mjs); 未給者無期限約束
        isFinal: (r) => {
            //截斷為決定性(同一請求必然再截斷, 重試只會再燒一次輸出上限)
            if (r.truncated === true) {
                return true
            }

            //拒答為決定性(同一請求必然再被拒)
            if (r.errorType === 'refusal') {
                return true
            }

            //schema_enforcement_failed為模型端對該schema之產出失敗, 同一請求重送即再次計費, 不重試(2026-12-22 da1446)
            if (r.finishReason === STOP_SCHEMA_FAILED) {
                return true
            }

            //沒額度(含月花費上限之429，該情形無retry-after且持續失敗)與脈絡過長皆為決定性(2026-10-25外審#6)
            if (r.failureKind === 'no-credit' || r.failureKind === 'context-too-long') {
                return true
            }

            //4xx(429除外)為客戶端錯誤, 重試無意義
            let c = r.code
            return isnum(c) && c >= 400 && c < 500 && c !== 429
        },
    })
}


export default dispatchApiAnthropic
