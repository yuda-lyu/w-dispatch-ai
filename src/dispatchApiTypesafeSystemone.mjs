import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import readTimerMs from './readTimerMs.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import getErrorResult from './getErrorResult.mjs'
import { readCallerObj, errMsg, errField, asText, REASON_NOT_SERIALIZABLE, REASON_HEADERS } from './callUserFn.mjs'
import { readKey } from './readKeyOpt.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import { readStrOpt, readNameOpt, checkReadObj } from './readSafeOpt.mjs'
import { secretHeaderValues, redactApiKeyText, redactDeep } from './redactText.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { safeValidateAsync } from './checkTruncation.mjs'
import describeNonJsonBody from './describeNonJsonBody.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { readAttemptHints } from './attemptDeadline.mjs'
import retryRestCall from './retryRestCall.mjs'
import mergeHeaders from './mergeHeaders.mjs'


// dispatchApiTypesafeSystemone.mjs — 以fetch直呼TypeSafe AI之System One API(POST /v1/systemone)
//
// 【這不是文字生成模型(2026-09-17實測後新增)】TypeSafe之jev為「System One」決策模型:
//   不產生文字, 而是對一段state(被評估的內容)回答呼叫端定義的型別化問題(questions),
//   每題回傳受限於呼叫端選項之答案與機率。權威文件: https://docs.typesafe.ai/api
//   (索引 https://docs.typesafe.ai/llms.txt)。官方僅提供Python/JavaScript SDK、Playground與
//   agent skill, 無CLI(npm之@typesafe-ai/sdk無bin、PyPI之typesafe-sdk無console script), 故只有API版。
//
// 【請求】POST <baseURL>/systemone, Authorization: Bearer <key>, body為{ model, state, questions }:
//   state     ← 本轉接器之prompt(字串)。結構化內容請以JSON.stringify(物件)傳入——2026-09-17實測
//               同一組引用欄位路徑之問題, 物件state與JSON字串state之答案一致(差異≤0.01)。
//   questions ← opt.questions(必填, 非空物件), 鍵為呼叫端自訂之題目id, 值為:
//               { type:'noul', instructions, criteria?:{true,false} }   是非題, 回yes之機率
//               { type:'choice', instructions, criteria:{選項:描述|null} } 單選題
//               { type:'score', instructions, criteria:[層級描述...] }   有序量表(至少2級)
//               題型與欄位由伺服器驗證(不合規回422), 本轉接器只擋「未給questions」, 不重複伺服器規則。
//   model     ← opt.model, 預設'jev-latest'(官方SDK之預設; 回應之model為實際版本如'jev-1.13.0')。
//
// 【回應(實測)】{ model:'jev-1.13.0', answers:{ <id>:{type,choice|score|noul,probabilities?,confidence?,legend?} },
//   usage:{ input_tokens, output_tokens } }; 回應標頭帶x-typesafe-request-id。
//   本轉接器之stdout為JSON.stringify(answers)(令dispatchAiFallback與工作流層之parse/check無須修改即可用),
//   另於結果物件追加answers(已解析物件)與modelResolved(實際模型版本)。
//   請求的題目id在answers中缺任一個即視為INVALID_RESPONSE, 不讓下游取到undefined。
//
// 【錯誤(實測)】壞金鑰401 {detail:{error_type:'authentication_error'}}; 未知model 400
//   {detail:{error_type:'api_usage_error', message:'Unknown model: X'}}; 題型不合規或questions為空422
//   {detail:[{type,loc,msg,...}]}。皆以HTTP <code>回報、原始本體置stderr; 4xx(429除外)不重試。
//
// 【預設帶Accept-Encoding: identity(2026-09-24起)】防伺服器壓縮卻漏標Content-Encoding而令fetch不解壓、
//   JSON.parse失敗; 與dispatchApiOpenaiCompat同一決策與依據(見該檔檔頭; 本kind亦經OpenCode Console〔原Zen〕之/inference/systemone/v1/systemone), opt.headers可覆寫。
//   HTTP 200但本體非JSON時另報INVALID_RESPONSE: body is not JSON(附原始位元組資訊), 與「缺answers」分開
//   (同dispatchApiOpenaiCompat, 見describeNonJsonBody.mjs)。
//
// 【key不外洩(2026-11-24 tdai4b; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】錯誤路徑(fetch例外訊息、HTTP錯誤本體、非JSON診斷之回應標頭值、answers缺漏之stderr、
//   validate例外訊息與失敗時之stdout、啟動前params錯誤之外來例外訊息)一律先經redactApiKeyText: 遮蔽本次全部機密標頭值與key本身(伺服器常回顯去掉Bearer前綴之本體)、金鑰樣式集與內建憑證樣式(見redactText.mjs), 字樣***。
//   【成功路徑(2026-11-25 t628; 帳本R-REDACT-3, 比照dispatchApiAnthropic)】成功之answers(深層)與stdout(由遮蔽後之answers序列化)為模型輸出: 只精確遮蔽本次機密值(不套樣式集; validate收到原文);
//   取自伺服器回應之usage(深層)亦先遮蔽(診斷家族)。
// 【混用注意】
//   1. 答案形狀與文字模型完全不同, 不可與文字生成條目混在同一條dispatchAiFallback鏈中遞補;
//      同一鏈只放本kind之條目(可多把金鑰輪替)。預設providers.mjs收有typesafe:jev-latest,
//      請以pick單獨取出; 全取做文字遞補時該條因無questions以params錯誤0ms失敗後換下一家。
//   2. questions於dispatchAiFallback可放呼叫層opt(非fallback自用鍵會透傳給各條目), 不必寫進條目。
//   3. 工作流callAi預設在prompt前掛防寫檔前綴(NO_SIDE_EFFECT), 對本kind等於把前綴混進被評估的state,
//      經工作流呼叫時務必傳promptPrefix:''。


//預設值
let DEFAULT_BASE_URL = 'https://api.typesafe.ai/v1'
let DEFAULT_MODEL = 'jev-latest'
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
 * @param {Array} ids 輸入請求之題目id陣列，用於檢核回應是否每題皆有答案
 * @param {Number} timeoutMs 輸入逾時毫秒
 * @param {Function|null} validator 輸入驗證函式
 * @param {Array} secrets 輸入須遮蔽之機密值字串陣列(全部機密標頭值與key本身)
 * @returns {Promise} 回傳Promise，resolve回傳結果物件
 */
async function callOnce(url, headers, bodyText, ids, timeoutMs, validator, secrets) {

    let t0 = Date.now()

    //red, 錯誤路徑文字(外來之回應本體、診斷、validate例外訊息、fetch例外訊息)一律先遮蔽機密值與金鑰樣式集(2026-11-24 tdai4b起比照dispatchApiAnthropic; 見redactText.mjs)
    let red = (s) => redactApiKeyText(s, secrets)

    //redOkDeep, 成功路徑之answers(模型輸出, 結構化)深層只精確遮蔽機密值, 不套樣式集(同dispatchApiAnthropic之stdout; 2026-11-25 t628);
    //redV, 取自伺服器回應之結構化外來值(usage)深層遮蔽(診斷家族: 屬回應中介資料而非模型輸出, 與modelResolved同)
    let redOkDeep = (v) => redactDeep(v, secrets, false)
    let redV = (v) => redactDeep(v, secrets, true)

    //mkResult, 結果形狀之單一來源(欄位對齊其他api類轉接器, 追加answers與modelResolved)
    let mkResult = (patch) => ({
        ok: false,
        stdout: '',
        stderr: '',
        code: null,
        error: '',
        durationMs: Date.now() - t0,
        usage: null,
        answers: null,
        modelResolved: '',
        ...patch,
    })

    //AbortController, 逾時中止(含回應本體之讀取)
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
        })
    }

    //HTTP非2xx, 原始回應本體放stderr(401/400之detail.message、422之detail陣列皆在其中)
    if (!res.ok) {
        return mkResult({
            stderr: strTruncate(red(txt), 1000, optTruncate),
            code: res.status,
            error: `HTTP ${res.status}`,
            errorType: 'http',
        })
    }

    //解析answers/model/usage
    let answers = null
    let modelResolved = ''
    let usage = null
    let parsed = true
    try {
        let j = JSON.parse(txt)
        answers = get(j, 'answers', null)
        modelResolved = get(j, 'model', '')
        modelResolved = isestr(modelResolved) ? red(modelResolved) : '' //取自伺服器回應之外來文字(進成功與失敗結果), 先遮蔽
        usage = get(j, 'usage', null)
        if (!isobj(usage)) {
            usage = null
        }
    }
    catch {
        parsed = false
    }
    usage = redV(usage) //原樣透傳之token用量物件, 其字串值與屬性名屬外來文字(成功與失敗結果皆帶出), 先遮蔽(置於解析之try外: 遮蔽失敗不得被誤報為本體非JSON; redV永不拋錯, 失敗時為null)

    //本體非JSON, 與「JSON缺answers」分開回報並附原始位元組資訊; 遞補層據前綴整組跳過(見describeNonJsonBody.mjs)
    if (!parsed) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: red(describeNonJsonBody(raw, res.headers, secrets)), //含回應標頭值(content-type等), 屬外來文字故一併遮蔽(前綴INVALID_RESPONSE: body is not JSON不受影響); 本體前綴與機密值重疊者不附hex(排程第649項)
            errorType: 'invalid-response',
        })
    }
    if (!isobj(answers)) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: 'INVALID_RESPONSE: missing answers object',
            errorType: 'invalid-response',
            usage,
            modelResolved,
        })
    }

    //每個請求之題目皆須有答案, 缺漏即不合規(避免下游取到undefined)
    let missing = ids.filter((id) => !isobj(answers[id]))
    if (missing.length > 0) {
        return mkResult({
            stderr: strTruncate(red(txt), 500, optTruncate),
            code: res.status,
            error: `INVALID_RESPONSE: missing answers for [${missing.join(', ')}]`,
            errorType: 'invalid-response',
            usage,
            modelResolved,
        })
    }

    //content, answers序列化為stdout(令遞補層與工作流層之parse/check通用)
    let content = JSON.stringify(answers)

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
                modelResolved,
            })
        }
    }

    //成功之answers與stdout為模型輸出: 只精確遮蔽(validate已於上方收原文); stdout由遮蔽後之answers序列化(不對序列化文字再遮蔽: 含引號或反斜線之機密值於JSON文字內已被跳脫, 精確比對不到)
    let answersOk = redOkDeep(answers)
    return mkResult({
        ok: true,
        stdout: JSON.stringify(answersOk),
        code: res.status,
        usage,
        answers: answersOk,
        modelResolved,
    })
}


//本轉接器不使用execCli, 全部設定鍵自理, 未知鍵一律忽略


/**
 * 以fetch直呼TypeSafe AI之System One API(POST /v1/systemone)，對prompt(即state)回答型別化問題
 *
 * 特點：
 * 非文字生成——jev等System One模型對state回答呼叫端定義之questions(noul是非題、choice單選題、score量表)，
 * 每題回傳受限於選項之答案與機率；官方無CLI，僅此API路徑；
 * prompt即state，結構化內容以JSON.stringify(物件)傳入(實測答案與物件state一致)；
 * stdout為answers之JSON字串，另於結果追加answers(已解析物件)與modelResolved(實際模型版本)；
 * 請求之題目id於回應缺任一即以INVALID_RESPONSE回報；
 * 不可與文字生成條目混在同一條遞補鏈，經工作流callAi呼叫時須傳promptPrefix:''(理由見檔頭)；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入被評估之內容字串，作為state置於HTTP body，結構化內容請先JSON.stringify
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {Object} opt.questions 輸入題目物件(必填且非空)，鍵為自訂題目id，值為{type:'noul'|'choice'|'score', instructions, criteria}，格式見檔頭與https://docs.typesafe.ai/api
 * @param {String} [opt.baseURL='https://api.typesafe.ai/v1'] 輸入API基底網址字串，將於尾端接上/systemone，未給(undefined、null)用官方端點，給了而非非空字串(含'')以params回報、不送請求(不退回官方端點使金鑰改送官方；排程第553項)
 * @param {String} [opt.model='jev-latest'] 輸入模型名稱字串，預設'jev-latest'(另有'jev-preview')；未給(undefined、null、'')用預設，給了而非原始非空字串以params回報、不送請求(不悄悄改用官方預設模型；影響計費之opt，帳本R-SAFEOPT-1規則11)
 * @param {String} [opt.key=''] 輸入API key字串，以Bearer置於Authorization標頭，未給(undefined、null、'')代表不帶認證標頭；給了非字串之值回params且不送請求(帳本R-KEYOPT-1)
 * @param {Object} [opt.body={}] 輸入額外請求本體物件，將併入預設body(同名鍵以此為準)，預設{}；未給(undefined、null)為空物件，給了而非一般物件(字串、數字、陣列等)以params回報、不送請求(不略過；帳本R-SAFEOPT-1規則11)
 * @param {Object} [opt.headers={}] 輸入額外請求標頭物件，同名鍵覆寫預設標頭；預設標頭含'Accept-Encoding: identity'(防伺服器壓縮卻漏標Content-Encoding，見檔頭)，預設{}
 * @param {Number} [opt.timeoutMs=300000] 輸入逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，逾時將中止請求，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String|Function} [opt.validate=undefined] 輸入stdout(answers之JSON字串)驗證規則字串或自訂驗證函數，規則字串支援'nonempty'、'json'、'min:100'，多規則可用逗號串接，自訂函數可回傳Promise(以resolve值判定，與該次HTTP嘗試共用timeoutMs)，拋錯或reject視同驗證失敗(stderr前綴'validate threw: 訊息')，逾時亦同(前綴'validate timed out: did not settle within Ns')，durationMs含驗證時間，預設undefined代表不驗證
 * @param {Number} [opt.maxRetries=0] 輸入失敗後最大重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，4xx(429除外)不重試，預設0
 * @param {Number} [opt.retryDelayMs=5000] 輸入重試間隔毫秒正整數，實際間隔為retryDelayMs乘以重試次數且上限15000ms，預設5000
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(answers之JSON字串)、stderr(失敗時之原始回應本體)、code(HTTP狀態碼，網路錯誤與逾時為null)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串，一覽見getErrorType.mjs檔頭)、durationMs(耗時毫秒)、attempts(實際嘗試次數)、usage(原始回應之token用量物件，字串值已遮蔽金鑰、其餘原樣透傳，欄位名為input_tokens/output_tokens，無則null)、answers(成功時為已解析之答案物件，字串值與屬性名已精確遮蔽金鑰，否則null)、modelResolved(回應所載之實際模型版本字串，如'jev-1.13.0'，無則'')，本函數不會reject
 * @example
 * //need network and a TypeSafe api key, no cli required
 *
 * import dispatchApiTypesafeSystemone from './src/dispatchApiTypesafeSystemone.mjs'
 *
 * let test = async () => {
 *
 *     let r = await dispatchApiTypesafeSystemone('房間浴室水龍頭一直滴水，吵到睡不著', {
 *         key: 'apikey_xxxxxx',
 *         questions: {
 *             category: {
 *                 type: 'choice',
 *                 instructions: '這則客房訊息屬於哪一類?',
 *                 criteria: {
 *                     '設備故障報修': '客人回報房間硬體設備損壞、水電問題或故障',
 *                     '索取備品': '客人需要毛巾、牙刷、礦泉水等客房備品',
 *                     '其他': null,
 *                 },
 *             },
 *             urgent: { type: 'noul', instructions: '客人是否表達急迫性?' },
 *         },
 *     })
 *     console.log(r.ok, r.answers.category.choice, r.answers.urgent.noul)
 *     // => true 設備故障報修 0.86 (2026-09-17實測; noul為機率, 每次可能差0.01)
 *
 *     let re = await dispatchApiTypesafeSystemone('abc', { key: 'apikey_bad', questions: { a: { type: 'noul', instructions: 'x?' } } })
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
async function dispatchApiTypesafeSystemone(prompt, opt = {}) {

    //check prompt, 不reject故以錯誤結果物件回報
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return getErrorResult('prompt must be a non-empty string')
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不送請求(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之baseURL、key、model等不再被讀到, 金鑰不會送往原型鏈上設定之端點)
    let ro = readOwnOpt('w-dispatch-ai dispatchApiTypesafeSystemone', opt, ['questions', 'baseURL', 'model', 'key', 'body'], [], { all: true })
    if (ro.err !== '') {
        return getErrorResult(ro.err)
    }
    opt = ro.o

    //questions必填且非空, 題型細節交伺服器驗證(回422); 呼叫端物件不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 可讀者取物化之淺層副本(同body)
    let rquestions = readCallerObj(get(opt, 'questions', null), 'questions')
    if (!rquestions.ok) {
        return getErrorResult(rquestions.msg)
    }
    let questions = rquestions.value
    if (!iseobj(questions)) {
        return getErrorResult('questions must be a non-empty object')
    }

    //baseURL, 未給(undefined、null)用官方端點; 給了而無效以params回報、不送請求(帳本R-SAFEOPT-1: 不退回官方端點, 否則金鑰改送官方)
    let rbase = readStrOpt(get(opt, 'baseURL', null), 'baseURL')
    if (rbase.err !== '') {
        return getErrorResult(rbase.err)
    }
    let baseURL = rbase.value === null ? DEFAULT_BASE_URL : rbase.value

    //model為影響計費之opt: 未給(undefined、null、'')用官方預設DEFAULT_MODEL; 給了而無效(非原始非空字串)以params回報、不送請求——修前無效時悄悄改用官方預設模型(帳本R-SAFEOPT-1規則11; 其餘三個REST轉接器之model為必填、本就拒絕)
    let rmodel = readNameOpt(get(opt, 'model', null), 'model')
    if (rmodel.err !== '') {
        return getErrorResult(rmodel.err)
    }
    let model = rmodel.value === null ? DEFAULT_MODEL : rmodel.value

    //key, 未給(undefined、null、'')代表不帶認證標頭; 給了而無效(非字串)以params回報、不送請求(帳本R-KEYOPT-1: 不靜默改送不帶認證之請求)
    let rkey = readKey(get(opt, 'key', null))
    if (rkey.err !== '') {
        return getErrorResult(rkey.err)
    }
    let key = rkey.key === '' ? null : rkey.key

    //redEarly, 啟動前params錯誤之外來例外訊息(body／headers之getter、toJSON、標頭值toString拋出者)可能夾帶key, 先遮蔽(key本身與其Bearer標頭值; 其餘標頭值此時尚未物化)
    let redEarly = (s) => redactApiKeyText(s, isestr(key) ? [key, `Bearer ${key}`] : [])

    //bodyExtra
    let rbody = readCallerObj(get(opt, 'body', null), 'body') //呼叫端物件不可讀(拋錯之getter、已撤銷之Proxy)以params回報, 可讀者取物化之淺層副本
    if (!rbody.ok) {
        return getErrorResult(redEarly(rbody.msg))
    }
    let bodyExtra = rbody.value

    //body為影響計費之opt(額外請求本體): 未給(undefined、null)為空物件; 給了而非一般物件(字串、數字、陣列、Map等)以params回報、不送請求(修前被略過而用預設請求本體; 帳本R-SAFEOPT-1規則11)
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

    //url, baseURL尾端斜線正規化後接上端點
    let url = baseURL.replace(/\/+$/, '') + '/systemone'

    //body, prompt即state; 額外鍵以bodyExtra為準
    let body = { model, state: prompt, questions, ...bodyExtra }

    //headers
    let headers = mergeHeaders(
        { 'Content-Type': 'application/json', 'Accept-Encoding': 'identity' },
        headersExtra,
        isestr(key) ? { 'Authorization': `Bearer ${key}` } : {}, //key有給者優先於headersExtra自帶之Authorization
    ) //Accept-Encoding預設identity, 見檔頭

    //body, 送出前序列化一次(BigInt、循環參照、toJSON或getter拋錯等以params回報; 此前於callOnce內拋錯而歸fetch, 逐把空耗),
    //重試共用同一字串, 不再執行呼叫端之toJSON/getter; ids取自實際送出之questions(body可覆寫), 同一try內判型
    let bodyText = ''
    let ids = []
    try {
        bodyText = JSON.stringify(body)
        ids = Object.keys(isobj(body.questions) ? body.questions : questions)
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
    return retryRestCall((tmo) => callOnce(url, headers, bodyText, ids, tmo, validator, secrets), {
        maxRetries,
        retryDelayMs,
        timeoutMs,
        hints: readAttemptHints(opt), //遞補層之期限提示(內部鍵attemptHints, 見attemptDeadline.mjs); 未給者無期限約束
        isFinal: (r) => {
            //4xx(429除外)為客戶端錯誤, 重試無意義
            let c = r.code
            return isnum(c) && c >= 400 && c < 500 && c !== 429
        },
    })
}


export default dispatchApiTypesafeSystemone
