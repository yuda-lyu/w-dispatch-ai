import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import opencodeGoUsage from './opencodeGoUsage.mjs'
import { judgeWindowItems, cachedQuery } from './quotaJudge.mjs'
import { awaitUserFn, readCallerObj } from './callUserFn.mjs'
import { ownRead } from './ownObj.mjs'
import shaTag from './shaTag.mjs'
import { TIMER_RULE } from './castTimerMs.mjs'


// goQuotaGate.mjs — OpenCode Go用量冷卻之判定(內部模組, 由dispatchAiFallback於選到Go條目之某把金鑰前呼叫; Gitea #67第2節; 帳本R-SPAWNGATE-2)
//
// 【做什麼】遞補層選到 provider 'opencode-go' 之條目(kind 'opencode', 即providers.mjs之`ocgo:`條目)之某把金鑰前, 查一次opencodeGoUsage(該金鑰所屬工作區之三視窗用量):
//   任一視窗percent ≥ 該視窗門檻(rollingMax／weeklyMax／monthlyMax, 預設各95), 或端點明說該視窗被限(status 'rate-limited'), 本輪略過該把金鑰、不派;
//   為何不等到頂: Go額度到頂時 `opencode run` 不結束(2026-11-16使用端實測; 本建立時〔2026-11-04〕尚未查明, 見dispatchOpencode.mjs檔頭【OpenCode Go】段; 現由dispatchOpencode讀到錯誤列即終止並回quota,
//   但仍須等錯誤列出現〔約數秒至25秒〕且只救「該次呼叫」), 整批派下去仍是每個呼叫各耗一次到頂之偵測時間與token,
//   「到頂才知道」之代價高於「提前一點停」。
//
// 【用量端點之限制(2026-11-07 Gitea #92補記; 不改行為)】用量端點只回「整把金鑰」之三視窗(rolling／weekly／monthly)百分比, 沒有逐模型分項。
//   2026-12-09依Console Go頁更正: 全部Go模型共用同一組5小時／週／月額度(「All Go models draw on the same limits」; 各模型所列月額為只用該模型時之上限, 見providers.mjs檔頭【OpenCode Go】段之官方月額表),
//   原寫之「而官方各模型月額獨立」與官方現載不符; 據此整把金鑰之單一百分比應即該共用額度之用量(推論)。故本層以單一百分比(任一視窗≥門檻)擋該把金鑰之「全部」ocgo:條目:
//   與額度共用相符, 非各模型獨立之額度被誤擋(行為不變); 仍無從得知是哪個模型用掉額度(端點無逐模型分項), 也無法讓Unlimited之免費期模型(iceman-contributor-free; 原另有beam-free, 2026-12-02因上游下架自內建目錄移除)免於被一併略過。此項不依賴額度是否共用。
//   使用端若以為「其他模型仍有額度」卻整組被略過, 應先確認額度為全部Go模型共用(官方載共用); 需要單獨放行者以條目或呼叫層的`quotaGate: false`(或調高門檻)處理。
//
// 【Unlimited免費期條目之連坐(2026-11-07 ke340評估, Gitea #93; 不改行為)】被擋的是「整把金鑰」, 故該金鑰因付費模型用量達門檻時, 免費期條目(iceman-contributor-free; 原另有beam-free, 2026-12-02已自內建目錄移除)亦被略過。
//   曾評估「內建之免費期條目不受該金鑰用量門檻約束」而不採(2026-11-07當時之理由: 缺證據——金鑰用量達門檻或到頂時, 免費期模型是否仍可呼叫尚未實測, 且當時不得以真模型呼叫驗證)。
//   2026-11-30 da762c已取得一次實證(只該次、該模型、該視窗): 月視窗已到頂(rate-limited, 100%; 5小時、週視窗0%)之一把金鑰上, 以quotaGate: false對ocgo:opencode-go/beam-free(當時之Unlimited免費期條目, 已於2026-12-02因上游下架自內建目錄移除)簡答1次(逾時60秒), 6.9秒成功。
//   仍未實證: ①5小時視窗或週視窗到頂時, 免費期模型是否仍可呼叫; ②現存之Unlimited免費期條目iceman-contributor-free於到頂金鑰上是否可呼叫(上列實證之對象beam-free已下架); ③Unlimited模型是否計入該共用額度; ④多次呼叫或長提示是否同樣成功。
//   故行為不改: 繞過門檻在未實證之視窗與模型上, 仍可能把「略過一次」換成「整個逾時(預設300秒)」(本層建立時之前提「Go額度到頂時run之行為與字樣未查明」於2026-11-16已有使用端實例〔run不結束, 見上〕;
//   免費池〔Console方案〕到頂時run不結束只到逾時, 免費期模型於到頂金鑰上若亦如此即只到逾時; 上列月視窗之一次實證未出現此情形), 與本層目的相反;
//   要放行者以條目或呼叫層的quotaGate: false逐條處理、自擔風險; 是否內建「免費期條目免於整把金鑰之門檻」待裁示(須另加條目標記, 並隨免費期結束下架或改標), 見規則帳本R-OCGO-5。
//
// 【與訂閱類門檻共用判定件(2026-11-07 Gitea #93)】視窗判定(judgeWindowItems)與快取(cachedQuery)抽至quotaJudge.mjs, Go只負責把rolling／weekly／monthly三視窗轉成視窗項;
//   行為(判定、快取、事件)逐案不變。同一個quotaGate鍵亦作用於訂閱類條目(claude無金鑰者、codex、antigravity), 見subQuotaGate.mjs。
//
// 【不得誤判到頂(用量端點已載於官方Go頁〈Usage〉節, 但形狀曾變過、撞限後恢復時刻未實測, 見opencodeGoUsage.mjs檔頭)】只有「端點成功回應且該視窗之percent為有效數字且 ≥ 門檻」或「該視窗status明確為'rate-limited'」才擋:
//   端點失敗(逾時、網路、401／403／429／其他非2xx、非JSON、形狀不符)、視窗缺漏、percent缺漏或非數字 → 一律不擋(fail-open), 另以結果之reason:'error'讓呼叫端記WARN;
//   未知之status字樣不當作被限。門檻本身無效(非0~100之數字)改用預設95, 給false關閉該視窗之判定。
//
// 【冷卻語意】被擋之判定以「查詢時刻」為準, 快取cacheMs(預設60000)內不重打(同一把金鑰並行之多個呼叫共用同一次查詢; 失敗亦快取同長度, 免對壞掉之端點每個呼叫都打);
//   快取到期後重查, 用量降回門檻以下即恢復派工(滾動視窗會逐步下降, 且使用者可能升級方案), 故不盲信resetsAt而直接冷卻到該時刻——
//   until(被擋視窗之resetsAt之最晚者, 任一缺漏或無法解析為null)僅供日誌與事件顯示「預計何時全部解除」。快取以金鑰指紋(sha256前16碼, 不存金鑰本體)為鍵。
//   快取只存查得之各視窗用量(status、percent、resetsAt)或失敗之類別, 不存判定: 門檻可逐條目、逐次呼叫不同, 每次皆以該次之門檻重判, 故調整門檻立即生效而不重查(同訂閱類)。


// 【多把金鑰之嘗試順序 goKeyOrder(2026-12-07 排程第977項; 使用者裁示「月額度重置較近之金鑰應優先使用」; 帳本R-GOKEYORDER-1)】
//   Go條目有2把以上金鑰時, 嘗試前先查各把用量(沿用本檔之快取: 同一把金鑰cacheMs內不重查, 與逐把之用量門檻判定共用同一次查詢),
//   依usage.monthly.resetsAt由早到晚排序(將重置之月額度先用完): 查不到重置時刻(用量查詢失敗、月視窗缺漏、resetsAt缺漏或無法解析)者排在有值者之後; 同時刻或皆缺漏者維持給定順序(穩定排序)。
//   排序只決定「先試哪一把」, 達門檻或被限之金鑰照舊由上列判定略過、換下一把; 'given'為舊行為(照給定順序, 自游標起輪替), 'monthlyReset'(預設)不再套游標輪替(排序結果即嘗試順序)。
//   只作用於Go條目(provider 'opencode-go')且有2把以上金鑰且未關閉quotaGate者: 單把金鑰、非Go條目、quotaGate為false皆不排(亦不額外發用量查詢)。
let GO_KEY_ORDERS = ['monthlyReset', 'given']
let DEFAULT_GO_KEY_ORDER = 'monthlyReset'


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
    let o = Object.create(null) //無原型(dai1158: 未給時o.timeoutMs、o.usage、o.now、o.state不得讀到被污染之Object.prototype同名鍵——usage／now為函數, 污染即換掉用量讀者與時鐘)
    if (raw !== undefined && raw !== null && raw !== true) {
        let r = readCallerObj(raw, 'quotaGate')
        if (r.ok && isobj(r.value)) {
            o = r.value
        }
    }
    //o為使用端物件之淺層副本(或{}), 以wsemi getOptReader讀數值鍵: 非有效數字(含超出範圍)取預設, 有效者轉為數值(opt.debug為true時另警告)
    let rd = getOptReader('w-dispatch-ai', o, { name: 'opt.quotaGate' })

    //門檻: false關閉該視窗; 0~100之有效數字(不含0); 其餘取預設
    let max = {}
    for (let w of WINDOWS) {
        max[w.name] = rd.read(w.key) === false ? null : rd.num(w.key, DEFAULT_MAX_PERCENT, { gt: 0, max: 100 })
    }
    return {
        max,
        cacheMs: rd.num('cacheMs', DEFAULT_CACHE_MS, { use: 'timer', gt: 0 }),
        timeoutMs: rd.int('timeoutMs', DEFAULT_TIMEOUT_MS, TIMER_RULE), //讀者逾時: 與讀者(opencodeGoUsage)同判定(1～2147483647之整數), 免閘門採小數而讀者改用自己之預設(帳本R-TIMEOUT-1)
        usage: isfun(o.usage) ? o.usage : null,
        now: isfun(o.now) ? o.now : Date.now,
        state: isobj(o.state) && ownRead(o.state, 'cache', null) instanceof Map ? o.state : null, //state為呼叫端物件: cache只認自有鍵
    }
}


/**
 * 判斷某條目是否為OpenCode Go條目(kind 'opencode'且provider為'opencode-go')
 *
 * @param {Object} attemptOpt 輸入該次嘗試之opt(條目與共用設定合併後)
 * @returns {Boolean} 回傳是否為Go條目
 */
function isGoEntry(attemptOpt) {
    return ownRead(attemptOpt, 'kind', null) === 'opencode' && ownRead(attemptOpt, 'provider', null) === 'opencode-go'
}


/**
 * 依opencodeGoUsage之結果判定是否該擋(純函數)
 *
 * 只有成功回應且視窗percent為有效數字並≥門檻、或視窗status明確為'rate-limited'才擋；其餘(失敗、缺漏、非數字、未知狀態)一律不擋
 *
 * @param {Object} usage 輸入opencodeGoUsage之結果物件
 * @param {Object} max 輸入各視窗門檻物件{ rolling, weekly, monthly }，null代表不判該視窗
 * @returns {Object} 回傳判定物件，內含blocked(是否該擋)、reason('limit'超過門檻或被限、'ok'未超過、'error'查詢失敗或回應不可用)、windows(被擋視窗陣列[{ name, percent, resetsAt, limited }])、until(被擋視窗resetsAt之最晚者ISO字串，任一缺漏或無法解析為null)、monthlyResetsAt(月視窗之重置時刻原字串，缺漏、非字串、查詢失敗為null；供goKeyOrder排序，不論是否被擋)、errorType、code(失敗時)
 */
function judgeGoUsage(usage, max) {
    if (!isobj(usage) || usage.ok !== true || !isobj(usage.usage)) {
        return { blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType: isestr(get(usage, 'errorType', null)) ? usage.errorType : 'other', code: get(usage, 'code', null) }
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
    let mr = get(usage.usage, ['monthly', 'resetsAt']) //月視窗之重置時刻(goKeyOrder排序用; 只認字串, 是否可解析由monthlyResetMsOf判)
    return { blocked: j.blocked, reason: j.blocked ? 'limit' : 'ok', windows: j.windows, until: j.until, monthlyResetsAt: isestr(mr) ? mr : null }
}


/**
 * 解析goKeyOrder(多把Go金鑰之嘗試順序；純函數，不拋錯)
 *
 * 條目層優先於呼叫層，各層之值須為'monthlyReset'或'given'(嚴格相等之字串)才採用，無效者視為該層未給(K3)而落到下一層，皆未給用預設'monthlyReset'
 *
 * @param {*} entryVal 輸入條目層之goKeyOrder值
 * @param {*} callVal 輸入呼叫層(opt.goKeyOrder)之值
 * @returns {String} 回傳'monthlyReset'或'given'
 * @example
 * resolveGoKeyOrder(undefined, undefined) // => 'monthlyReset'
 * resolveGoKeyOrder('given', 'monthlyReset') // => 'given'
 * resolveGoKeyOrder('bad', 'given') // => 'given'
 */
function resolveGoKeyOrder(entryVal, callVal) {
    for (let v of [entryVal, callVal]) {
        if (GO_KEY_ORDERS.includes(v)) {
            return v
        }
    }
    return DEFAULT_GO_KEY_ORDER
}


/**
 * 取某把金鑰判定結果之月視窗重置時刻(毫秒)
 *
 * @param {Object|null} decision 輸入checkGoQuota之判定物件(null為未取得判定)
 * @returns {Number|null} 回傳毫秒時刻，缺漏、非字串或無法解析為null
 */
function monthlyResetMsOf(decision) {
    let s = get(decision, 'monthlyResetsAt')
    let ms = isestr(s) ? Date.parse(s) : NaN
    return Number.isFinite(ms) ? ms : null
}


/**
 * 依月額度重置時刻由早到晚排序多把Go金鑰，回傳嘗試順序之索引陣列(穩定排序；純函數，不改輸入)
 *
 * 查不到重置時刻(判定為null或查詢失敗、月視窗缺漏、resetsAt缺漏或無法解析)者排在有值者之後；同時刻或皆缺漏者維持給定順序
 *
 * 自主入口匯出(WDispatchAi.orderGoKeys; Gitea #320)：decisions須為陣列(非陣列、類陣列物件，或不可讀〔已撤銷之Proxy、length讀取拋錯、length非0～2^32-1之整數〕者同步拋錯，訊息見下)；
 * 元素以索引逐一讀一次，空位、非物件與讀取拋錯之元素(拋錯之getter、已撤銷之Proxy)皆視同查不到重置時刻；只讀元素之monthlyResetsAt(其他欄位不參與)
 *
 * @param {Array} decisions 輸入各把金鑰之物件陣列(索引即金鑰索引)，元素為含monthlyResetsAt(月視窗重置時刻之ISO字串，取自opencodeGoUsage結果之usage.monthly.resetsAt)之物件，或null(查不到)
 * @returns {Array} 回傳金鑰索引陣列(嘗試順序)，為0至decisions.length-1之排列
 * @throws {Error} decisions非陣列時拋'invalid decisions: must be an array'，陣列不可讀時拋'invalid decisions: must be a readable array'
 * @example
 * orderGoKeys([{ monthlyResetsAt: '2027-01-03T00:00:00.000Z' }, { monthlyResetsAt: '2026-12-21T00:00:00.000Z' }, null]) // => [1, 0, 2]
 */
function orderGoKeys(decisions) {
    //輸入(對外入口; dspec V11、V19、V20): 先判陣列(已撤銷之Proxy於Array.isArray拋錯 ⇒ 不可讀), 長度只讀一次; 訊息不帶輸入值
    let isArr = false
    try {
        isArr = Array.isArray(decisions)
    }
    catch {
        throw new Error('invalid decisions: must be a readable array')
    }
    if (!isArr) {
        throw new Error('invalid decisions: must be an array')
    }
    let n = 0
    try {
        n = decisions.length
    }
    catch {
        throw new Error('invalid decisions: must be a readable array')
    }
    if (!(Number.isInteger(n) && n >= 0 && n <= 4294967295)) {
        throw new Error('invalid decisions: must be a readable array') //只有Proxy之get陷阱能回此類長度(真陣列之length恆為0～2^32-1之整數)
    }
    //排序鍵: 重置時刻毫秒(查不到者取最大安全整數, 大於任何可解析之Date時刻〔上限8.64e15〕); 比較器只比鍵(相減於極端值〔±8.64e15對最大安全整數〕雖不精確, 但不為0且正負號恆正確),
    //並列(差為0)依Array.prototype.sort之穩定性(ES2019起語言規格保證)維持給定順序; 比較器於並列與缺漏皆回0或一致之正負號(不回1之類偏向一側之值, 該類寫法僅在大陣列之合併階段才現形)
    //逐索引讀(不用map: map略過空位而使輸出缺項); 元素讀取拋錯視同查不到
    let items = []
    for (let i = 0; i < n; i++) {
        let ms = null
        try {
            ms = monthlyResetMsOf(decisions[i])
        }
        catch {
            ms = null
        }
        items.push({ i, k: ms === null ? Number.MAX_SAFE_INTEGER : ms })
    }
    items.sort((a, b) => a.k - b.k)
    return items.map((x) => x.i)
}


/**
 * 排序階段用量查詢之等候上限毫秒(純函數；有期限時使用，無期限者由呼叫端不設上限)
 *
 * 預算檢查先於額度閘(DA-3)：剩餘不足一次最低嘗試(minAttemptMs)回null(不排序、不查用量)；否則為「剩餘扣minAttemptMs之盈餘」之半(向下取整，至少1毫秒)，
 * 另一半與minAttemptMs留給首次嘗試與計時誤差，使一把懸置之查詢不致讓全部金鑰零嘗試即budget-out
 *
 * @param {Number} remainingMs 輸入剩餘預算毫秒(期限減現在)
 * @param {Number} minAttemptMs 輸入單次嘗試之最低剩餘預算毫秒
 * @returns {Number|null} 回傳等候上限毫秒(≥1之整數)，剩餘不足minAttemptMs為null
 * @example
 * orderWaitMsOf(1000, 100) // => 450
 * orderWaitMsOf(99, 100) // => null
 * orderWaitMsOf(100, 100) // => 1
 */
function orderWaitMsOf(remainingMs, minAttemptMs) {
    if (!(remainingMs >= minAttemptMs)) {
        return null
    }
    return Math.max(Math.floor((remainingMs - minAttemptMs) / 2), 1)
}


/**
 * 金鑰指紋(sha256前16碼十六進位，不存金鑰本體)
 *
 * @param {String} key 輸入金鑰
 * @returns {String} 回傳指紋字串
 */
function fingerprint(key) {
    return shaTag(String(key), 256, 16) //key為readKeys收下之非空字串(同值於舊createHash寫法; 見shaTag.mjs)
}


/**
 * 由opencodeGoUsage之結果取出與門檻無關之內容(供快取；形狀同該結果，可交judgeGoUsage判定)
 *
 * @param {Object} usage 輸入opencodeGoUsage之結果物件
 * @returns {Object} 回傳物件，成功為{ ok: true, usage: 各視窗之{ status, percent, resetsAt } }(缺漏之視窗不列)，失敗為{ ok: false, errorType, code }
 */
function snapshotOf(usage) {
    if (!isobj(usage) || usage.ok !== true || !isobj(usage.usage)) {
        return { ok: false, errorType: get(usage, 'errorType', null), code: get(usage, 'code', null) }
    }
    let us = {}
    for (let { name } of WINDOWS) {
        let win = get(usage.usage, name, null)
        if (!isobj(win)) {
            continue
        }
        let status = get(win, 'status', null)
        let percent = get(win, 'percent', null)
        let resetsAt = get(win, 'resetsAt', null)
        //只留原始值(判定所認之型別), 其餘為null: 其後之重判不再讀使用端之物件
        us[name] = { status: isestr(status) ? status : null, percent: isenum(percent) ? percent : null, resetsAt: isestr(resetsAt) ? resetsAt : null }
    }
    return { ok: true, usage: us }
}


/**
 * 查詢並判定某把Go金鑰是否因用量過高而該略過(含快取；永不reject；查詢失敗不擋)
 *
 * 快取內容為用量，每次依cfg.max重判：同一把金鑰於快取期間以不同門檻呼叫者，各得其門檻之判定
 *
 * @param {Object} cfg 輸入resolveQuotaGate之結果(非null)
 * @param {String} key 輸入Go工作區金鑰
 * @returns {Promise} 回傳Promise，resolve回傳判定物件(同judgeGoUsage，另帶cached：是否取自快取)
 */
async function checkGoQuota(cfg, key) {
    let st = stateOf(cfg)
    let fp = fingerprint(key)
    let usageFn = cfg.usage || ((o) => opencodeGoUsage(o))
    let { cached, ...snap } = await cachedQuery(st, fp, cfg, async () => {
        let r = await awaitUserFn(() => usageFn({ key, timeoutMs: cfg.timeoutMs }), cfg.timeoutMs + 2000)
        if (r.state !== 'value') {
            return { ok: false, errorType: r.state === 'timeout' ? 'timeout' : 'other', code: null }
        }
        try {
            return snapshotOf(r.value)
        }
        catch {
            return { ok: false, errorType: 'other', code: null } //回應物件不可讀(拋錯之getter等): 不擋
        }
    })
    return { ...judgeGoUsage(snap, cfg.max), cached }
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


export { resolveQuotaGate, createQuotaGateState, isGoEntry, judgeGoUsage, checkGoQuota, stateOf, resolveGoKeyOrder, monthlyResetMsOf, orderGoKeys, orderWaitMsOf, fingerprint } //fingerprint為內部函數, 匯出供單元測試直測(不列入套件匯出)
