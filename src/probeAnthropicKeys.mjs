import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import strTruncate from 'wsemi/src/strTruncate.mjs'
import readTimerMs from './readTimerMs.mjs'
import splitKeys from './splitKeys.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { errField, errMsg, probeReadable, REASON_UNREADABLE } from './callUserFn.mjs'
import { readStrOpt, readFunOpt } from './readSafeOpt.mjs'
import { redactApiKeyText } from './redactText.mjs'
import snapArr from './snapArr.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { classifyRestFailure, classifyFetchError } from './failureKind.mjs'


// probeAnthropicKeys.mjs — 對每把Anthropic金鑰送一個極小請求, 回報「此刻能否呼叫」與每分鐘限額標頭
//
// 【只判斷「此刻能否呼叫」, 不查餘額】Anthropic一般API金鑰沒有查詢餘額(剩餘額度)的端點(Admin API之用量與費用報告須Admin金鑰, 屬組織層, 不在本函數範圍);
//   本函數只送POST /v1/messages { max_tokens: 1 }並依回應分類。費用極小(輸入約8個token＋輸出1個token, 預設claude-haiku-5-5約0.000001美元量級)。
//   「ok」不代表額度充足, 只代表此刻這一次呼叫成功; 沒額度時(餘額歸零或達花費上限)才會轉為'no-credit'。
//
// 【分類(kind)】'ok'｜'no-credit'｜'key-invalid'｜'no-permission'｜'rate-limit'｜'overloaded'｜'network'｜'other'
//   分類規則與遞補層共用failureKind.mjs之classifyRestFailure(HTTP狀態碼、error.type、訊息); 'other'含404(模型不存在或無權使用)、400(非額度類)、500, 以及回應本體逾上限(10 MB)之HTTP 2xx(不判為可用; 見readBodyCapped.mjs)。
//
// 【每分鐘限額標頭(limits)】取自回應之anthropic-ratelimit-{requests|tokens|input-tokens|output-tokens}-{limit|remaining|reset}與retry-after
//   (platform.claude.com/docs/en/api/rate-limits「Response headers」, 2026-10-25查證): limit與remaining為數值，reset為RFC 3339字串；缺席之組為null。
//   成功回應與429皆可能帶；401/402/403通常不帶。
//
// 【金鑰不外洩】回傳只含序號(index)與長度(length)，不含金鑰本體、不含其任何片段；錯誤訊息(detail)先經redactApiKeyText(精確遮蔽該把金鑰＋sk-ant-樣式)；
//   不寫log、不印出。fetch可注入以利測試(不發真實請求)。
//
// 【不reject】任何失敗(含fetch拋錯、非JSON本體)皆以該把之kind回報。


//預設值
let DEFAULT_BASE_URL = 'https://api.anthropic.com'
let DEFAULT_MODEL = 'claude-haiku-5-5'
let ANTHROPIC_VERSION = '2023-06-01'
let DEFAULT_TIMEOUT_MS = 20000

//keys陣列元素數上限(超過視為給了而無效, 避免巨大／稀疏陣列卡住事件迴圈; 同readKeyOpt之MAX_KEYS)
let MAX_PROBE_KEYS = 10000

//每分鐘限額標頭之組名 → 標頭名中段
let LIMIT_GROUPS = {
    requests: 'requests',
    tokens: 'tokens',
    inputTokens: 'input-tokens',
    outputTokens: 'output-tokens',
}


/**
 * 由回應標頭取每分鐘限額資訊
 *
 * @param {Object} headers 輸入Headers物件(具get方法)，缺席或不可讀時回傳全null
 * @returns {Object} 回傳物件，內含limits(各組{limit,remaining,reset}或null)與retryAfterSec(數值或null)
 */
function readLimitHeaders(headers) {
    let hget = (name) => {
        try {
            let v = headers.get(name)
            return isestr(v) ? v : null
        }
        catch {
            return null
        }
    }
    //只採有效數字(isenum: 十進位; '0x1F'、'Infinity'、空字串視為無)
    let toNum = (s) => (isenum(s) ? cdbl(s) : null)
    let limits = {}
    for (let [k, mid] of Object.entries(LIMIT_GROUPS)) {
        let limit = toNum(hget(`anthropic-ratelimit-${mid}-limit`))
        let remaining = toNum(hget(`anthropic-ratelimit-${mid}-remaining`))
        let reset = hget(`anthropic-ratelimit-${mid}-reset`)
        limits[k] = (limit === null && remaining === null && reset === null) ? null : { limit, remaining, reset }
    }
    return { limits, retryAfterSec: toNum(hget('retry-after')) }
}


/**
 * 對單一金鑰送極小請求並分類(內部使用；dispatchClaude之「沒額度」交叉確認亦用本函數)
 *
 * @param {String} key 輸入Anthropic API金鑰字串
 * @param {Object} [opt={}] 輸入設定物件
 * @param {Function} [opt.fetch=globalThis.fetch] 輸入fetch函數，可注入以利測試，預設全域fetch
 * @param {String} [opt.baseURL='https://api.anthropic.com'] 輸入API基底網址字串(尾端/v1與斜線會去除)，未給(undefined、null)用官方端點，給了而非非空字串(含'')不送請求(該把回kind 'other'、detail載明；不退回官方端點使金鑰改送官方；排程第553項)
 * @param {String} [opt.model='claude-haiku-5-5'] 輸入模型ID字串，預設claude-haiku-5-5(最便宜)
 * @param {Number} [opt.timeoutMs=20000] 輸入逾時毫秒正整數，預設20000
 * @returns {Promise} 回傳Promise，resolve回傳物件，內含kind(分類字串)、ok(kind是否為'ok')、status(HTTP狀態碼，無回應為null)、apiErrorType(錯誤本體error.type，無為'')、detail(錯誤訊息，已遮蔽金鑰，截斷至200字元，成功為'')、limits(每分鐘限額標頭)、retryAfterSec(retry-after秒數，無為null)、durationMs(耗時毫秒)，本函數不會reject
 */
async function probeAnthropicKey(key, opt = {}) {
    let t0 = Date.now()
    try {
        return await probeOnce(key, opt)
    }
    catch (err) {

        //最後防線: 注入之fetch回傳畸形物件(res.ok／headers／text拋錯)等, 一律以該把other回報, 不reject
        return {
            kind: 'other',
            ok: false,
            status: null,
            apiErrorType: '',
            detail: strTruncate(redactApiKeyText(errMsg(err), [key]), 200),
            limits: null,
            retryAfterSec: null,
            durationMs: Date.now() - t0,
        }
    }
}


/**
 * probeAnthropicKey之實作(可能拋錯，由外層攔截)
 *
 * @param {String} key 輸入Anthropic API金鑰字串
 * @param {Object} opt 輸入設定物件，同probeAnthropicKey
 * @returns {Promise} 回傳Promise，resolve回傳結果物件
 */
async function probeOnce(key, opt) {
    let t0 = Date.now()
    let mk = (patch) => ({
        kind: 'other',
        ok: false,
        status: null,
        apiErrorType: '',
        detail: '',
        limits: null,
        retryAfterSec: null,
        durationMs: Date.now() - t0,
        ...patch,
    })

    //fetch, 未給用全域fetch; 給了而非函數不送請求(帳本R-TARGETOPT-1: 不改走全域fetch而真的送出金鑰)
    let rfetch = readFunOpt(get(opt, 'fetch', null), 'fetch')
    if (rfetch.err !== '') {
        return mk({ detail: rfetch.err })
    }
    let fetchFn = rfetch.value
    if (fetchFn === null) {
        fetchFn = (isfun(fetch)) ? fetch : null
    }
    if (fetchFn === null) {
        return mk({ detail: 'fetch is not available' })
    }
    //baseURL, 未給(undefined、null)用官方端點; 給了而無效不送請求(帳本R-SAFEOPT-1: 不退回官方端點, 否則金鑰改送官方)
    let rbase = readStrOpt(get(opt, 'baseURL', null), 'baseURL')
    if (rbase.err !== '') {
        return mk({ detail: rbase.err })
    }
    let baseURL = rbase.value === null ? DEFAULT_BASE_URL : rbase.value
    let url = baseURL.replace(/\/+$/, '').replace(/\/v1$/, '') + '/v1/messages'
    let model = get(opt, 'model', null)
    if (!isestr(model)) {
        model = DEFAULT_MODEL
    }
    let timeoutMs = readTimerMs(opt, 'timeoutMs', DEFAULT_TIMEOUT_MS)
    let red = (s) => strTruncate(redactApiKeyText(s, [key]), 200)

    let controller = new AbortController()
    let timer = setTimeout(() => {
        controller.abort()
    }, timeoutMs)
    let res = null
    let txt = ''
    let tooLarge = false //本體是否逾上限(MAX_REST_BODY_BYTES; 見readBodyCapped.mjs)
    try {
        res = await fetchFn(url, {
            method: 'POST',
            headers: {
                'x-api-key': key,
                'anthropic-version': ANTHROPIC_VERSION,
                'Content-Type': 'application/json',
                'Accept-Encoding': 'identity',
            },
            body: JSON.stringify({ model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
            signal: controller.signal,
        })
        let rb = await readBodyCapped(res, MAX_REST_BODY_BYTES)
        tooLarge = !rb.ok
        if (tooLarge) {
            controller.abort() //不再收其餘本體
        }
        txt = new TextDecoder('utf-8').decode(rb.raw)
    }
    catch (err) {
        clearTimeout(timer)

        //例外之讀取一律防禦(帶拋錯getter之物件不得使本函數reject; 2026-10-25外審#10): 逾時＝network; 其餘依classifyFetchError(有cause.code＝network、標頭值非法＝key-invalid、其餘other)
        let isAbort = errField(err, 'name') === 'AbortError'
        let cause = errField(err, 'cause.code')
        let msg = isAbort ? `TIMEOUT after ${timeoutMs / 1000}s` : (cause !== '' ? cause : errMsg(err))
        return mk({ kind: isAbort ? 'network' : classifyFetchError(err), detail: red(msg) })
    }
    clearTimeout(timer)

    let { limits, retryAfterSec } = readLimitHeaders(res.headers)
    let hasLimits = Object.values(limits).some((v) => v !== null)

    //限額標頭之文字欄位(reset)來自伺服器, 一律遮蔽金鑰並截斷(2026-10-25外審#1: 不得因伺服器回顯而經limits回傳金鑰)
    for (let k of Object.keys(limits)) {
        if (limits[k] !== null && isestr(limits[k].reset)) {
            limits[k].reset = strTruncate(redactApiKeyText(limits[k].reset, [key]), 64)
        }
    }
    let base = { status: res.status, limits: hasLimits ? limits : null, retryAfterSec }

    //本體逾上限: 內容已捨棄, 不判為可用; HTTP 2xx回other(與金鑰無關之異常回應), 非2xx照狀態碼分類(無本體可讀)
    if (!tooLarge && res.ok) {
        return mk({ ...base, kind: 'ok', ok: true })
    }

    //錯誤本體
    let apiErrorType = ''
    let message = ''
    let errorCode = ''
    try {
        let ej = JSON.parse(txt)
        apiErrorType = String(get(ej, 'error.type', '') || '')
        message = String(get(ej, 'error.message', '') || '')
        errorCode = String(get(ej, 'error.details.error_code', '') || '')
    }
    catch {}
    let kind = classifyRestFailure({ status: res.status, apiErrorType, message, errorCode })
    if (kind === 'context-too-long') {
        kind = 'other' //探測之極小請求不會脈絡過長(僅閘道之413等), 值域不納入此類
    }
    return mk({ ...base, kind, apiErrorType: strTruncate(redactApiKeyText(apiErrorType, [key]), 80), detail: tooLarge ? BODY_TOO_LARGE : red(message) })
}


/**
 * 對每把Anthropic API金鑰送極小請求(max_tokens: 1)，回報每把「此刻能否呼叫」之分類與每分鐘限額標頭
 *
 * 特點：
 * 只判斷「此刻能否呼叫」——Anthropic一般API金鑰沒有查詢餘額之端點，本函數無法回報剩餘額度；
 * 每把一個請求(預設claude-haiku-5-5，費用極小)，依序執行不並行；
 * 回傳只含序號與長度，不含金鑰本體或任何片段，錯誤訊息遮蔽金鑰；
 * 分類與遞補層共用同一規則(HTTP狀態碼、error.type與訊息)，'no-credit'含餘額不足與花費上限；
 * fetch可注入(測試不發真實請求)；
 * 本函數不會reject
 *
 * @param {Array|String} keys 輸入金鑰字串陣列；亦可直接給`ANTHROPIC_KEYS`之原始字串(以逗號分隔，分號視同逗號，同resolveProviders)
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)
 * @param {Function} [opt.fetch=globalThis.fetch] 輸入fetch函數，可注入以利測試，預設全域fetch
 * @param {String} [opt.baseURL='https://api.anthropic.com'] 輸入API基底網址字串，未給(undefined、null)用官方端點，給了而非非空字串(含'')整體以params回報(results為空、不送請求；排程第553項)
 * @param {String} [opt.model='claude-haiku-5-5'] 輸入探測用模型ID字串，預設claude-haiku-5-5
 * @param {Number} [opt.timeoutMs=20000] 輸入單把逾時毫秒正整數，預設20000
 * @returns {Promise} 回傳Promise，resolve回傳物件，內含model(探測用模型)、results(逐把結果陣列，各項含index、length、kind、ok、status、apiErrorType、detail、limits、retryAfterSec、durationMs；kind為'ok'｜'no-credit'｜'key-invalid'｜'no-permission'｜'rate-limit'｜'overloaded'｜'network'｜'other')、summary(各kind之把數物件，另含total)；keys或opt不可讀、陣列length讀取拋錯、opt.baseURL給了而無效時不探測任何金鑰，results為空陣列、summary.total為0並另帶error與errorType 'params'(排程第553項)，本函數不會reject
 * @example
 * //need network
 *
 * import wdi from 'w-dispatch-ai'
 *
 * let test = async () => {
 *
 *     //金鑰自.env的ANTHROPIC_KEYS取得(readEnvFile不污染process.env)
 *     let env = wdi.readEnvFile('./.env')
 *     let r = await wdi.probeAnthropicKeys(env.ANTHROPIC_KEYS)
 *     console.log(r.summary)
 *     // => { total: 2, ok: 1, 'no-credit': 1 }
 *     console.log(r.results.map((x) => [x.index, x.length, x.kind]))
 *     // => [ [ 0, 108, 'ok' ], [ 1, 108, 'no-credit' ] ]
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function probeAnthropicKeys(keys, opt = {}) {

    //params, 給了而無效之設定(keys或opt不可讀、opt.baseURL無效)不探測任何金鑰、不送請求、不reject: 修前keys不可讀(已撤銷之Proxy等)回空結果(靜默探測0把)、
    //陣列之length讀取拋錯時reject、baseURL無效退回官方端點(金鑰改送官方); 帳本R-SAFEOPT-1(A5)
    let paramsFail = (error) => ({ model: DEFAULT_MODEL, results: [], summary: { total: 0 }, error, errorType: 'params' })
    let pk = probeReadable(keys, 'keys')
    if (!pk.ok) {
        return paramsFail(pk.msg)
    }
    let po = probeReadable(opt, 'opt')
    if (!po.ok) {
        return paramsFail(po.msg)
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件以params回報、不送請求(訊息不回顯其值):
    //baseURL(金鑰送往之端點)、model(計費)、fetch(實際發請求者)不得讀自原型鏈; 四鍵皆為嚴格鍵(讀取拋錯即params, 同修前; 主控裁示: 嚴格僅及讀取, timeoutMs給了而值無效仍照舊取預設)
    let rown = readOwnOpt('w-dispatch-ai probeAnthropicKeys', opt, ['baseURL', 'model', 'fetch', 'timeoutMs'])
    if (rown.err !== '') {
        return paramsFail(rown.err)
    }
    opt = rown.o
    let rbase = null
    let rmodel = null
    try {
        rbase = readStrOpt(get(opt, 'baseURL', null), 'baseURL')
        rmodel = get(opt, 'model', null)
    }
    catch {
        return paramsFail(`opt is not readable: ${REASON_UNREADABLE}`) //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項)
    }
    if (rbase.err !== '') {
        return paramsFail(rbase.err)
    }
    let rfetch = readFunOpt(get(opt, 'fetch', null), 'fetch') //同probeAnthropicKey: 給了而非函數不改走全域fetch
    if (rfetch.err !== '') {
        return paramsFail(rfetch.err)
    }
    let list = []
    if (isestr(keys)) {
        list = splitKeys(keys).keys
    }
    else if (isarr(keys)) {
        let r = snapArr(keys, 'keys', MAX_PROBE_KEYS)
        if (r.err !== '') {
            return paramsFail(r.err)
        }
        list = r.list
    }
    let model = rmodel
    if (!isestr(model)) {
        model = DEFAULT_MODEL
    }
    let popt = opt //已為上方之自有鍵快照(無原型物件)

    let results = []
    for (let i = 0; i < list.length; i++) {
        let key = list[i]
        if (!isestr(key)) {
            results.push({ index: i, length: 0, kind: 'other', ok: false, status: null, apiErrorType: '', detail: 'invalid key (not a non-empty string)', limits: null, retryAfterSec: null, durationMs: 0 })
            continue
        }
        let p = await probeAnthropicKey(key, popt)
        results.push({ index: i, length: key.length, ...p })
    }

    let summary = { total: results.length }
    for (let r of results) {
        summary[r.kind] = (summary[r.kind] || 0) + 1
    }
    return { model, results, summary }
}


export default probeAnthropicKeys
export { probeAnthropicKey, readLimitHeaders }
