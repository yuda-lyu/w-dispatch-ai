import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import readTimerMs from './readTimerMs.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import getErrorResult from './getErrorResult.mjs'
import { readCallerObj, errMsg, errField, asText, REASON_NOT_SERIALIZABLE, REASON_HEADERS } from './callUserFn.mjs'
import { checkReadObj } from './readSafeOpt.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import redactText, { secretHeaderValues, redactApiKeyText, redactDeep } from './redactText.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { TRUNCATION_REASONS, normalizeFinishReason, safeValidateAsync, judgeTruncated } from './checkTruncation.mjs'
import describeNonJsonBody from './describeNonJsonBody.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { readAttemptHints } from './attemptDeadline.mjs'
import retryRestCall from './retryRestCall.mjs'
import mergeHeaders from './mergeHeaders.mjs'


// dispatchApiOpenaiCompat.mjs — 以fetch直呼OpenAI相容API(chat/completions)
//
// 【為何需要】opencode CLI調用的Zen閘道(現稱OpenCode Console)模型與agnes-ai本體都是
//   OpenAI相容REST API, 直呼即可免安裝CLI、免預先登入(2026-08-11於本機實測):
//     OpenCode Console(原Zen) — https://opencode.ai/inference/openai/v1 (金鑰為Console之oc_sk_…, 模型名去掉opencode/前綴; 2026-08-11當時網址為https://opencode.ai/zen/v1, 官方現行路徑見providers.mjs檔頭)
//     Agnes — https://apihub.agnes-ai.com/v1
//   實測四把金鑰直呼皆200; 壞金鑰回401(Zen: `{"type":"AuthError","message":"Invalid API key."}`,
//   Agnes: `{"message":"无效的令牌...","type":"AgnesAI_error"}`)。
//
// 【與CLI轉接器之差異】prompt走HTTP body無命令列長度限制; 錯誤依HTTP狀態碼精確分流
//   (401/403金鑰、429限流、5xx服務端), 不再依賴stderr字串猜測; 純completion無agentic
//   能力(不讀檔不跑指令), 天然無寫檔風險。
//   注意: codex走訂閱帳號登入態而非API金鑰, 無法比照, 仍須CLI轉接器; claude預設亦走訂閱登入態(CLI),
//   2026-10-24起另有以Anthropic Console API金鑰計費之兩條路: dispatchClaude帶key(要工具)與dispatchApiAnthropic(純文字REST)。
//
// 【本轉接器不支援工具, 需要工具請改用CLI類kind(2026-08-11實測後之決策)】
//   閘道端零內建工具: 實測Zen與Agnes皆對`tools:[{type:'web_search'}]`回400並要求
//   function.parameters, 即只接受「呼叫端自行定義且自行執行」之function工具;
//   協定層雖支援function calling(Zen之nemotron-3-ultra-free與Agnes皆實測回
//   finish_reason:'tool_calls'且tool_calls格式標準), 但工具之定義、執行、錯誤處理與
//   安全邊界全須本套件自行實作與維護, 等同重造CLI已提供之harness, 故不做。
//   又tool_calls有會話束縛(tool_call_id須於同一條messages串內回填, 且須保留前文),
//   該messages串活在本函數單次呼叫之生命週期內, 無法暫停後跨行程外傳給上層agent代跑
//   ——工作流是被上層阻塞呼叫的函式, 沒有反向請求工具的通道; 同理工作流(如runFanout)
//   之各名額亦只是同行程之async函數呼叫, 無法把tool_calls往上層轉送。
//   故呼叫端若於body帶入tools, 本函數一律以TOOL_CALLS_UNSUPPORTED回報失敗而不假裝成功
//   (實測Agnes於tool_calls時content為"\n\n"而非null, 不特別處理會靜默回傳空白內容)。
//
// 【預設帶Accept-Encoding: identity(2026-09-24起, 三個REST轉接器同步)】Node內建fetch(undici)只在回應
//   帶Content-Encoding時才自動解壓; 伺服器若壓縮了本體卻漏標此標頭, fetch原樣交出壓縮位元組,
//   JSON.parse失敗而回INVALID_RESPONSE(使用端回報Zen之space-bunny-free即此症: 手動brotli解壓得完整答案,
//   改帶identity即得正常JSON)。本機以假伺服器重現該機制。重現條件(安裝方使用端, 2026-09-24 11:5x實測):
//   長回應(chat/completions約35秒)時Node fetch所見回應標頭為0個、本體9,224 bytes為brotli位元組, 改帶identity
//   則本體為22,124 bytes之JSON; 同環境同時段他端點標頭正常(npm registry 13個、Zen /models 8個含content-encoding=br)
//   且未設代理。本機同日對Zen取樣7次(含65KB長回應)皆正確標示br、未重現——推測漏標為有條件出現(長回應),
//   條件未定。identity請伺服器勿壓縮, 從源頭消除「壓縮處理不一致」一類失敗(不論成因在伺服器、代理或執行環境),
//   代價僅傳輸量變大(實測Zen回應約5~8KB→20~65KB)。呼叫端可以opt.headers之'Accept-Encoding'覆寫。
//
// 【HTTP 200但本體非JSON另報(安裝方建議C2)】JSON.parse失敗時不再與「缺choices[0].message.content」同一句,
//   改回INVALID_RESPONSE: body is not JSON(附原始位元組數、前16位元組hex、content-encoding、content-type,
//   規則單一來源見describeNonJsonBody.mjs), 遞補層據此整組跳過; 「JSON缺content」維持換金鑰。
//
// 【截斷(finish_reason為length或content_filter)預設失敗(2026-09-24起, 規則單一來源見checkTruncation.mjs)】
//   舊版不看finish_reason, 實測Zen之space-bunny-free於max_tokens:600時推理即耗盡而回content:""、
//   本轉接器卻回ok:true(靜默成功)。現於null檢查與validate之前裁定: 預設回INCOMPLETE_RESPONSE
//   (errorType incomplete, 結果帶truncated:true), 不論validate為何——「validate接受」不代表內容完整。
//   呼叫端明示acceptTruncated:true才放行length之截斷(交validate裁決, 通過者仍標truncated:true);
//   content_filter與可見輸出為空者一律失敗。finish_reason為stop/null/未知值者照舊(不可誤殺)。
//
// 【重試語意對齊execCli】4xx(429除外)為客戶端錯誤不可重試而立即中止; 截斷亦不重試(同一請求必然再截斷);
//   429/5xx/網路錯誤/逾時依maxRetries線性退避重試(間隔retryDelayMs*次數, 上限15000ms)。
//
// 【key不外洩(2026-11-24 tdai4b; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】錯誤路徑(fetch例外訊息、HTTP錯誤本體、非JSON診斷之回應標頭值、tool_calls／截斷／驗證失敗之stdout與stderr、
//   validate例外訊息、啟動前params錯誤之外來例外訊息)一律先經redactApiKeyText: 遮蔽本次全部機密標頭值與key本身(伺服器常回顯去掉Bearer前綴之本體)、金鑰樣式集與內建憑證樣式(見redactText.mjs), 字樣***。
//   【成功路徑(2026-11-25 t628; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】成功之stdout為模型輸出: 只精確遮蔽本次機密值(redactText, 不套樣式集; validate收到原文);
//   取自伺服器回應之usage(深層)與finishReason亦先遮蔽(診斷家族)。
// 【結果結構對齊execCli】{ ok, stdout, stderr, code, error, durationMs, attempts, usage },
//   usage為原始回應之token用量原樣透傳(無則null; 驗證失敗等已耗token之失敗亦帶出),
//   CLI類轉接器無可靠來源故無此欄——呼叫端可據此把「真實用量」與「只能估算」分開處理。
//   取得並解析回應後之結果另帶finishReason(正規化終止原因, 缺值為'')與truncated(是否截斷)。
//   失敗結果另帶機器可讀之errorType(timeout/fetch/http/tool-unsupported/invalid-response/
//   incomplete/validation/params, 一覽見getErrorType.mjs檔頭), error字串保留不動, 兩者並存。
//   stdout為回覆內容、code為HTTP狀態碼(網路錯誤與逾時為null)、逾時error以TIMEOUT開頭、
//   驗證失敗error為OUTPUT_VALIDATION_FAILED(validate拋錯亦同, 拋錯訊息置stderr)——
//   dispatchAiFallback據此分流: 逾時/驗證失敗/截斷/工具不支援/本體非JSON整組跳過, 其餘換金鑰。


//預設值
let DEFAULT_TIMEOUT_MS = dfTimeoutMs //全套件統一預設300000
let DEFAULT_RETRY_DELAY_MS = 5000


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
 * @param {Array} secrets 輸入須遮蔽之機密值字串陣列(全部機密標頭值與key本身)
 * @returns {Promise} 回傳Promise，resolve回傳結果物件
 */
async function callOnce(url, headers, bodyText, timeoutMs, validator, acceptTruncated, secrets) {

    let t0 = Date.now()

    //red, 錯誤路徑文字(外來之回應本體、診斷、validate例外訊息、fetch例外訊息)一律先遮蔽機密值與金鑰樣式集(2026-11-24 tdai4b起比照dispatchApiAnthropic; 見redactText.mjs)
    let red = (s) => redactApiKeyText(s, secrets)

    //redOk, 成功路徑之模型輸出(stdout)只精確遮蔽機密值, 不套樣式集(合法內容可含「sk-…」範例字樣; 同dispatchApiAnthropic; 2026-11-25 t628);
    //redV, 取自伺服器回應之結構化外來值(usage)深層遮蔽(診斷家族: 屬回應中介資料而非模型輸出, 與modelResolved、finishReason同)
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

    //HTTP非2xx, 原始回應本體放stderr供除錯與分類(先遮蔽再截短, 避免機密值被截半後漏出)
    if (!res.ok) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: `HTTP ${res.status}`,
            errorType: 'http',
        })
    }

    //取出choices[0]與usage(token用量, 原樣透傳; 失敗回應亦可能已耗token, 一併帶出)
    let content = null
    let finishReasonRaw = null
    let toolCalls = null
    let usage = null
    let parsed = true
    try {
        let j = JSON.parse(txt)
        content = get(j, 'choices.0.message.content', null)
        finishReasonRaw = get(j, 'choices.0.finish_reason', null)
        toolCalls = get(j, 'choices.0.message.tool_calls', null)
        usage = get(j, 'usage', null)
        if (!isobj(usage)) {
            usage = null
        }
    }
    catch {
        parsed = false
    }
    usage = redV(usage) //原樣透傳之token用量物件, 其字串值與屬性名屬外來文字(成功與失敗結果皆帶出), 先遮蔽(置於解析之try外: 遮蔽失敗不得被誤報為本體非JSON; redV永不拋錯, 失敗時為null)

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

    //fin, 自此起之每個結果皆外顯正規化終止原因與是否截斷(規則見checkTruncation.mjs)
    let finishReason = normalizeFinishReason(finishReasonRaw)
    //外顯之終止原因取自伺服器回應: 先遮蔽原值、正規化(轉小寫)、再遮蔽一次(前者遮大小寫相符者, 後者遮「轉小寫後才與登錄值相同」者——
    //如全小寫之金鑰而伺服器回顯其大寫版); 判斷用之finishReason維持原值
    let fin = { finishReason: red(normalizeFinishReason(isestr(finishReasonRaw) ? red(finishReasonRaw) : finishReasonRaw)), truncated: TRUNCATION_REASONS.includes(finishReason) }

    //tool_calls, 本轉接器不支援工具迴圈(見檔頭), 明確回報而不假裝成功
    //(Agnes於tool_calls時content為"\n\n"非null, 不攔截會靜默回傳空白內容)
    if (finishReason === 'tool_calls' || (toolCalls !== null && toolCalls !== undefined)) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: 'TOOL_CALLS_UNSUPPORTED: use a cli kind (opencode/claude/codex/antigravity) when tools are needed',
            errorType: 'tool-unsupported',
            usage,
            ...fin,
        })
    }

    //content字串化(少數閘道回array形態); null/undefined一律視為無內容
    if (content === undefined) {
        content = null
    }
    if (content !== null && !isstr(content)) {
        content = JSON.stringify(content)
    }

    //截斷, 於null檢查與validate之前裁定: 預設失敗, 明示acceptTruncated才交validate放行(見檔頭)
    if (fin.truncated) {
        let d = await judgeTruncated({
            finishReason,
            content,
            acceptTruncated,
            validator,
            timeoutMs: Math.max(timeoutMs - (Date.now() - t0), 1), //validate與本次嘗試共用timeoutMs(剩餘時間)
            reasoningTokens: get(usage, 'completion_tokens_details.reasoning_tokens', null),
            label: `finish_reason=${finishReason}`,
        })
        if (!d.accept) {
            return mkResult({
                stdout: strTruncate(red(content || ''), 500, optTruncate),
                stderr: strTruncate(red((d.note ? `${d.note}\n` : '') + txt), 500, optTruncate), //d.note含呼叫端validate之例外訊息(外來文字), 與本體一併遮蔽再截斷
                code: res.status,
                error: red(d.error), //label含伺服器回傳之終止原因, 屬外來文字
                errorType: 'incomplete',
                usage,
                ...fin,
            })
        }
        return mkResult({ ok: true, stdout: redOk(content), code: res.status, usage, ...fin })
    }

    if (content === null) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: missing choices[0].message.content',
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
 * 以fetch直呼OpenAI相容API(chat/completions)呼叫AI模型
 *
 * 特點：
 * 免安裝CLI、免預先登入，給baseURL＋key＋model即可呼叫(如OpenCode Console、Agnes等OpenAI相容閘道)；
 * 僅供純文字生成(摘要、分析、改寫、產出JSON等素材已在prompt內之任務)——
 * 需要讀本機檔案、grep、執行指令、抓網頁等工具能力時，請改用CLI類kind(opencode/claude/codex/antigravity)；
 * prompt走HTTP body，無命令列長度限制；
 * 錯誤依HTTP狀態碼分流：4xx(429除外)為客戶端錯誤不重試，429/5xx/網路錯誤/逾時依maxRetries線性退避重試；
 * 結果結構與逾時/驗證失敗之error字樣對齊execCli，可直接作為dispatchAi與dispatchAiFallback之kind('api-openai-compat')使用；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，作為user訊息置於HTTP body
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} opt.baseURL 輸入API基底網址字串，例如'https://opencode.ai/inference/openai/v1'、'https://apihub.agnes-ai.com/v1'，將於尾端接上/chat/completions
 * @param {String} opt.model 輸入模型ID字串，例如'agnes-3.0-flash'、'kimi-k2.7-code'(Console之模型名不帶opencode/前綴)
 * @param {String} [opt.key=''] 輸入API key字串，以Bearer置於Authorization標頭，未給(undefined、null、'')代表不帶認證標頭；給了非字串之值回params且不送請求(帳本R-KEYOPT-1)
 * @param {String} [opt.system=''] 輸入system提示詞字串，將以system角色置於messages首位，預設''代表不帶
 * @param {Object} [opt.body={}] 輸入額外請求本體物件(如temperature、max_tokens、response_format)，將併入預設body(同名鍵以此為準)，預設{}；未給(undefined、null)為空物件，給了而非一般物件(字串、數字、陣列等)以params回報、不送請求(不略過；帳本R-SAFEOPT-1規則11)。注意本轉接器不支援工具，帶入tools而模型回tool_calls時一律以TOOL_CALLS_UNSUPPORTED回報失敗，需要工具請改用CLI類kind
 * @param {Object} [opt.headers={}] 輸入額外請求標頭物件，同名鍵覆寫預設標頭；預設標頭含'Accept-Encoding: identity'(防伺服器壓縮卻漏標Content-Encoding，見檔頭)，要改回允許壓縮可給{'Accept-Encoding':'gzip, deflate, br'}，預設{}
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將中止請求(含回應串流讀取)，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String|Function} [opt.validate=undefined] 輸入回覆內容驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與該次HTTP嘗試共用timeoutMs)，拋錯或reject視同驗證失敗(stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，durationMs含驗證時間，預設undefined代表不驗證
 * @param {Boolean} [opt.acceptTruncated=false] 輸入是否接受被截斷(finish_reason為length)之內容布林值，true代表交validate裁決(無validate則直接接受)且結果標truncated:true；content_filter與可見輸出為空者一律失敗，預設false代表截斷一律失敗(errorType incomplete)
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，4xx(429除外)與截斷不重試，預設0
 * @param {Number} [opt.retryDelayMs=5000] 輸入重試間隔毫秒正整數，實際間隔為retryDelayMs乘以重試次數且上限15000ms，預設5000
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(回覆內容字串)、stderr(失敗時之原始回應本體)、code(HTTP狀態碼，網路錯誤與逾時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，一覽見getErrorType.mjs檔頭)、durationMs(耗時毫秒)、attempts(實際嘗試次數)、usage(原始回應之token用量物件，字串值已遮蔽金鑰、其餘原樣透傳，無則null)、finishReason(已取得回應時之正規化終止原因字串，缺值為'')、truncated(已取得回應時是否被截斷布林值)，本函數不會reject
 * @example
 * //need network, no cli required
 *
 * import dispatchApiOpenaiCompat from './src/dispatchApiOpenaiCompat.mjs'
 *
 * let test = async () => {
 *
 *     //Agnes
 *     let r1 = await dispatchApiOpenaiCompat('請只回覆兩個字：完成', {
 *         baseURL: 'https://apihub.agnes-ai.com/v1',
 *         key: 'sk-xxxxxx',
 *         model: 'agnes-3.0-flash',
 *     })
 *     console.log(r1.ok, r1.stdout.trim())
 *     // => true 完成
 *
 *     //OpenCode Console(原Zen, 即opencode CLI之自家閘道), 模型名不帶opencode/前綴; 走此端點者見providers.mjs檔頭之端點表
 *     //注意Console之免費對話模型自2026-09-17起多數禁止REST直呼(403 FreeTierError; 2026-11-03實測先遇免費額度用盡之429 FreeUsageLimitError), 該類模型須改走opencode CLI(kind:'opencode'),
 *     //但CLI與REST共用同一免費額度, 額度用盡時兩者皆不通, 診斷見providers.mjs檔頭〈診斷流程〉;
 *     //閘門係逐模型套用(space-bunny-free曾於2026-09-24實測REST仍200, 2026-10-13已收回改403), 能否走REST以實測為準, 例外見providers.mjs檔頭
 *     let r2 = await dispatchApiOpenaiCompat('請只回覆兩個字：完成', {
 *         baseURL: 'https://opencode.ai/inference/openai/v1',
 *         key: 'oc_sk_xxxxxx',
 *         model: 'kimi-k2.7-code', //付費模型不受免費層限制
 *     })
 *     console.log(r2.ok, r2.stdout.trim())
 *     // => true 完成
 *
 *     let re = await dispatchApiOpenaiCompat('abc', { baseURL: 'https://apihub.agnes-ai.com/v1', key: 'sk-bad', model: 'agnes-3.0-flash' })
 *     console.log(re.ok, re.code, re.error)
 *     // => false 401 HTTP 401
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchApiOpenaiCompat(prompt, opt = {}) {

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return getErrorResult('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不送請求(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之baseURL、key、model等不再被讀到, 金鑰不會送往原型鏈上設定之端點)
    let ro = readOwnOpt('w-dispatch-ai dispatchApiOpenaiCompat', opt, ['baseURL', 'model', 'key', 'body'], [], { all: true })
    if (ro.err !== '') {
        return getErrorResult(ro.err)
    }
    opt = ro.o

    //baseURL必填, API無CLI可回退
    let baseURL = get(opt, 'baseURL', null)
    if (!isestr(baseURL)) {
        return getErrorResult('baseURL must be a non-empty string')
    }

    //model必填, chat/completions無預設模型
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

    //system
    let system = get(opt, 'system', null)

    //bodyExtra
    let rbody = readCallerObj(get(opt, 'body', null), 'body') //呼叫端物件不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 可讀者取物化之淺層副本
    if (!rbody.ok) {
        return getErrorResult(redEarly(rbody.msg))
    }
    let bodyExtra = rbody.value

    //body為影響計費之opt(可帶max_tokens等): 未給(undefined、null)為空物件; 給了而非一般物件(字串、數字、陣列、Map等)以params回報、不送請求(修前被略過而用伺服器預設輸出上限; 帳本R-SAFEOPT-1規則11)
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
    let url = baseURL.replace(/\/+$/, '') + '/chat/completions'

    //messages
    let messages = []
    if (isestr(system)) {
        messages.push({ role: 'system', content: system })
    }
    messages.push({ role: 'user', content: prompt })

    //body, 額外鍵以bodyExtra為準(可覆寫temperature等, 覆寫messages屬進階用法)
    let body = { model, messages, ...bodyExtra }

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


export default dispatchApiOpenaiCompat
