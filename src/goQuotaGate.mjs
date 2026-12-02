import crypto from 'node:crypto'
import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import opencodeGoUsage from './opencodeGoUsage.mjs'
import { judgeWindowItems, cachedQuery } from './quotaJudge.mjs'
import { awaitUserFn, readCallerObj } from './callUserFn.mjs'
import castTimerMs from './castTimerMs.mjs'


// goQuotaGate.mjs — OpenCode Go用量冷卻之判定(內部模組, 由dispatchAiFallback於選到Go條目之某把金鑰前呼叫; Gitea #67第2節; 帳本R-SPAWNGATE-2)
//
// 【做什麼】遞補層選到 provider 'opencode-go' 之條目(kind 'opencode', 即providers.mjs之`ocgo:`條目)之某把金鑰前, 查一次opencodeGoUsage(該金鑰所屬工作區之三視窗用量):
//   任一視窗percent ≥ 該視窗門檻(rollingMax／weeklyMax／monthlyMax, 預設各95), 或端點明說該視窗被限(status 'rate-limited'), 本輪略過該把金鑰、不派;
//   為何不等到頂: Go額度到頂時 `opencode run` 不結束(2026-11-16使用端實測; 本建立時〔2026-11-04〕尚未查明, 見dispatchOpencode.mjs檔頭【OpenCode Go】段; 現由dispatchOpencode讀到錯誤列即終止並回quota,
//   但仍須等錯誤列出現〔約數秒至25秒〕且只救「該次呼叫」), 整批派下去仍是每個呼叫各耗一次到頂之偵測時間與token,
//   「到頂才知道」之代價高於「提前一點停」。
//
// 【用量端點之限制(2026-11-07 Gitea #92補記; 不改行為)】用量端點只回「整把金鑰」之三視窗(rolling／weekly／monthly)百分比, 沒有逐模型分項,
//   而官方各模型月額獨立(見providers.mjs檔頭【OpenCode Go】段之官方月額表)。故本層以單一百分比(任一視窗≥門檻)擋該把金鑰之「全部」ocgo:條目:
//   無從得知是哪個模型用掉額度, 也無法讓Unlimited之免費期模型(iceman-contributor-free; 原另有beam-free, 2026-12-02因上游下架自內建目錄移除)免於被一併略過。
//   使用端若以為「其他模型仍有額度」卻整組被略過, 即此限制所致; 需要單獨放行者以條目或呼叫層的`quotaGate: false`(或調高門檻)處理。
//
// 【Unlimited免費期條目之連坐(2026-11-07 ke340評估, Gitea #93; 不改行為)】被擋的是「整把金鑰」, 故該金鑰因付費模型用量達門檻時, 免費期條目(iceman-contributor-free; 原另有beam-free, 2026-12-02已自內建目錄移除)亦被略過。
//   曾評估「內建之免費期條目不受該金鑰用量門檻約束」而不採: 缺證據——金鑰用量達門檻或到頂時, 免費期模型是否仍可呼叫從未實測(本層建立時之前提「Go額度到頂時run之行為與字樣未查明」於2026-11-16已有使用端實例〔run不結束, 見上〕, 但免費期模型於到頂金鑰上是否仍可呼叫仍未實測,
//   免費池到頂時run不結束只到逾時), 繞過門檻會把「略過一次」換成「可能整個逾時(預設300秒)」, 與本層目的相反; 且此項不得以真模型呼叫驗證。要放行者以條目或呼叫層的quotaGate: false逐條處理、自擔風險;
//   待實證(在用量≥門檻之金鑰上以quotaGate: false對一條免費期條目做一次短逾時呼叫)後再決定是否內建, 見規則帳本R-OCGO-5。
//
// 【與訂閱類門檻共用判定件(2026-11-07 Gitea #93)】視窗判定(judgeWindowItems)與快取(cachedQuery)抽至quotaJudge.mjs, Go只負責把rolling／weekly／monthly三視窗轉成視窗項;
//   行為(判定、快取、事件)逐案不變。同一個quotaGate鍵亦作用於訂閱類條目(claude無金鑰者、codex、antigravity), 見subQuotaGate.mjs。
//
// 【不得誤判到頂(用量端點官方文件未載, 為實測所得, 見opencodeGoUsage.mjs檔頭)】只有「端點成功回應且該視窗之percent為有效數字且 ≥ 門檻」或「該視窗status明確為'rate-limited'」才擋:
//   端點失敗(逾時、網路、401／403／429／其他非2xx、非JSON、形狀不符)、視窗缺漏、percent缺漏或非數字 → 一律不擋(fail-open), 另以結果之reason:'error'讓呼叫端記WARN;
//   未知之status字樣不當作被限。門檻本身無效(非0~100之數字)改用預設95, 給false關閉該視窗之判定。
//
// 【冷卻語意】被擋之判定以「查詢時刻」為準, 快取cacheMs(預設60000)內不重打(同一把金鑰並行之多個呼叫共用同一次查詢; 失敗亦快取同長度, 免對壞掉之端點每個呼叫都打);
//   快取到期後重查, 用量降回門檻以下即恢復派工(滾動視窗會逐步下降, 且使用者可能升級方案), 故不盲信resetsAt而直接冷卻到該時刻——
//   until(被擋視窗之resetsAt之最晚者, 任一缺漏或無法解析為null)僅供日誌與事件顯示「預計何時全部解除」。判定以金鑰指紋(sha256前16碼, 不存金鑰本體)為鍵。


//預設值
let DEFAULT_MAX_PERCENT = 95
let DEFAULT_CACHE_MS = 60000
let DEFAULT_TIMEOUT_MS = 5000

//視窗名(對應opencodeGoUsage結果usage之鍵)與其門檻設定鍵
let WINDOWS = [
    { name: 'rolling', key: 'rollingMax' },
    { name: 'weekly', key: 'weeklyMax' },
    { name: 'monthly', key: 'monthlyMax' },
]


/**
 * 建立Go用量判定之狀態物件(快取與進行中之查詢)
 *
 * 預設使用模組層單一狀態物件(整個行程共用)；測試或需隔離者可另建並以opt.quotaGate.state傳入
 *
 * @returns {Object} 回傳狀態物件(內部結構不對外承諾)
 */
function createQuotaGateState() {
    return { cache: new Map() }
}
let moduleState = createQuotaGateState()


/**
 * 解析quotaGate設定(不拋錯)：回傳正規化設定物件，或null(關閉)
 *
 * @param {*} raw 輸入使用端之quotaGate設定：false關閉；undefined／null／true取預設；物件逐鍵覆寫(rollingMax／weeklyMax／monthlyMax為0~100之數字或false、cacheMs／timeoutMs為正數毫秒、usage／now為函數、state為createQuotaGateState()之回傳)；非預期之型別視為未給(取預設)
 * @returns {Object|null} 回傳正規化設定物件，關閉時回傳null
 */
function resolveQuotaGate(raw) {
    if (raw === false) {
        return null
    }
    let o = {}
    if (raw !== undefined && raw !== null && raw !== true) {
        let r = readCallerObj(raw, 'quotaGate')
        if (r.ok && isobj(r.value)) {
            o = r.value
        }
    }
    let num = (v) => (typeof v === 'string' ? Number(v.trim()) : v)

    //門檻: false關閉該視窗; 0~100之有效數字(不含0); 其餘取預設
    let max = {}
    for (let w of WINDOWS) {
        let v = o[w.key]
        if (v === false) {
            max[w.name] = null
        }
        else if (v !== undefined && v !== null && isenum(v, { gt: 0, max: 100 })) {
            max[w.name] = num(v)
        }
        else {
            max[w.name] = DEFAULT_MAX_PERCENT
        }
    }
    let ms = (v, d) => (v !== undefined && v !== null && isenum(v, { use: 'timer', gt: 0 }) ? num(v) : d)
    return {
        max,
        cacheMs: ms(o.cacheMs, DEFAULT_CACHE_MS),
        timeoutMs: castTimerMs(o.timeoutMs, DEFAULT_TIMEOUT_MS), //讀者逾時: 與讀者(opencodeGoUsage)同判定(1～2147483647之整數), 免閘門採小數而讀者改用自己之預設(帳本R-TIMEOUT-1)
        usage: isfun(o.usage) ? o.usage : null,
        now: isfun(o.now) ? o.now : Date.now,
        state: isobj(o.state) && get(o.state, 'cache', null) instanceof Map ? o.state : null,
    }
}


/**
 * 判斷某條目是否為OpenCode Go條目(kind 'opencode'且provider為'opencode-go')
 *
 * @param {Object} attemptOpt 輸入該次嘗試之opt(條目與共用設定合併後)
 * @returns {Boolean} 回傳是否為Go條目
 */
function isGoEntry(attemptOpt) {
    return get(attemptOpt, 'kind', null) === 'opencode' && get(attemptOpt, 'provider', null) === 'opencode-go'
}


/**
 * 依opencodeGoUsage之結果判定是否該擋(純函數)
 *
 * 只有成功回應且視窗percent為有效數字並≥門檻、或視窗status明確為'rate-limited'才擋；其餘(失敗、缺漏、非數字、未知狀態)一律不擋
 *
 * @param {Object} usage 輸入opencodeGoUsage之結果物件
 * @param {Object} max 輸入各視窗門檻物件{ rolling, weekly, monthly }，null代表不判該視窗
 * @returns {Object} 回傳判定物件，內含blocked(是否該擋)、reason('limit'超過門檻或被限、'ok'未超過、'error'查詢失敗或回應不可用)、windows(被擋視窗陣列[{ name, percent, resetsAt, limited }])、until(被擋視窗resetsAt之最晚者ISO字串，任一缺漏或無法解析為null)、errorType、code(失敗時)
 */
function judgeGoUsage(usage, max) {
    if (!isobj(usage) || usage.ok !== true || !isobj(usage.usage)) {
        return { blocked: false, reason: 'error', windows: [], until: null, errorType: isestr(get(usage, 'errorType', null)) ? usage.errorType : 'other', code: get(usage, 'code', null) }
    }
    //視窗判定與訂閱類共用(quotaJudge.mjs): 此處只把Go三視窗轉成視窗項
    let items = []
    for (let w of WINDOWS) {
        let win = get(usage.usage, w.name, null)
        if (!isobj(win)) {
            continue
        }
        items.push({
            name: w.name,
            percent: get(win, 'percent', null),
            max: max[w.name],
            limited: get(win, 'status', null) === 'rate-limited',
            resetsAt: win.resetsAt,
        })
    }
    let j = judgeWindowItems(items)
    return { blocked: j.blocked, reason: j.blocked ? 'limit' : 'ok', windows: j.windows, until: j.until }
}


/**
 * 金鑰指紋(sha256前16碼十六進位，不存金鑰本體)
 *
 * @param {String} key 輸入金鑰
 * @returns {String} 回傳指紋字串
 */
function fingerprint(key) {
    return crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 16)
}


/**
 * 查詢並判定某把Go金鑰是否因用量過高而該略過(含快取；永不reject；查詢失敗不擋)
 *
 * @param {Object} cfg 輸入resolveQuotaGate之結果(非null)
 * @param {String} key 輸入Go工作區金鑰
 * @returns {Promise} 回傳Promise，resolve回傳判定物件(同judgeGoUsage，另帶cached：是否取自快取)
 */
async function checkGoQuota(cfg, key) {
    let st = stateOf(cfg)
    let fp = fingerprint(key)
    let usageFn = cfg.usage || ((o) => opencodeGoUsage(o))
    return cachedQuery(st, fp, cfg, async () => {
        let r = await awaitUserFn(() => usageFn({ key, timeoutMs: cfg.timeoutMs }), cfg.timeoutMs + 2000)
        if (r.state !== 'value') {
            return { blocked: false, reason: 'error', windows: [], until: null, errorType: r.state === 'timeout' ? 'timeout' : 'other', code: null }
        }
        try {
            return judgeGoUsage(r.value, cfg.max)
        }
        catch {
            return { blocked: false, reason: 'error', windows: [], until: null, errorType: 'other', code: null } //回應物件不可讀(拋錯之getter等): 不擋
        }
    })
}


/**
 * 取某設定所用之狀態物件(設定給了state即用之，否則為模組層單一狀態物件；訂閱類門檻subQuotaGate.mjs共用同一快取表)
 *
 * @param {Object} cfg 輸入resolveQuotaGate或resolveSubQuotaGate之結果(含state或null)
 * @returns {Object} 回傳狀態物件
 */
function stateOf(cfg) {
    return cfg.state || moduleState
}


export { resolveQuotaGate, createQuotaGateState, isGoEntry, judgeGoUsage, checkGoQuota, stateOf }
