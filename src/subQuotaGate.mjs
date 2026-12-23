import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import shaTag from './shaTag.mjs'
import getQuotaClaude from './quota/getQuotaClaude.mjs'
import getQuotaCodex from './quota/getQuotaCodex.mjs'
import getQuotaAntigravity from './quota/getQuotaAntigravity.mjs'
import { KIND_CLI, exeStem } from './cliSpawnGate.mjs'
import { stateOf } from './goQuotaGate.mjs'
import { judgeWindowItems, cachedQuery } from './quotaJudge.mjs'
import { ledgerFind, ledgerPut, ledgerDrop, ledgerMark, toMs, clampUntilMs } from './quotaLedger.mjs'
import claudeLimitUntilOf from './claudeLimitUntil.mjs'
import { awaitUserFn, callHookSync, readCallerObj } from './callUserFn.mjs'
import { ownRead } from './ownObj.mjs'
import { baseErrorOf } from './failureDiag.mjs'
import { TIMER_RULE } from './castTimerMs.mjs'
import { envKeyOf } from './envOf.mjs'


// subQuotaGate.mjs — 訂閱類條目(claude無金鑰者、codex、antigravity)之用量門檻(內部模組, 由dispatchAiFallback於選到該條目、呼叫轉接器前使用; Gitea #93; 帳本R-SPAWNGATE-6)
//
// 【做什麼】與Go用量冷卻(goQuotaGate.mjs, R-SPAWNGATE-2)同語意、同一個quotaGate鍵: 訂閱類條目送出前先看額度——
//   ①額度帳(store.quota, 見quotaLedger.mjs): 該條目所屬家族或該條目本身在帳內且now<until → 直接略過(事件source 'ledger'), 不查、不派;
//   ②否則以三家既有讀者(getQuotaClaude／getQuotaCodex／getQuotaAntigravity, 統一windows[]{label,usedPercent,resetAt,windowSeconds,scope})查用量(唯讀、不耗額度),
//      任一視窗usedPercent為有效數字且≥門檻(預設95)即略過不派(事件source 'usage-api'), 並於重置時刻可解析時入帳(跨行程不再查詢直到重置);
//   ③條目失敗後(afterFailure): claude失敗結果帶轉接器判定之limitUntil、結果文字命中Claude Code官方額度訊息且帶重置時刻、或呼叫端注入之opt.quotaUntilOf回傳時刻 → 以entry:<id>入帳(事件source 'limit-text')。
//   為何不等撞額度才知道: 撞額度後的重試是空耗(Claude數秒、agy／codex可達逾時), 且滿額期間每輪每席皆重試; 用量讀者是唯讀的(OAuth usage API／codex app-server／agy -p "/usage")。
//
// 【帳號識別與定期重探(2026-11-09 Gitea #116)】帳(①)命中即略過、不查讀者, 使用端換訂閱帳號後新帳號之額度會被舊帳擋到重置時刻(最長8天), 故:
//   a. 入帳時記account(讀者回應之email, 其次account.email、字串account、accountId; 去空白、轉小寫後sha256取前16碼十六進位, 無則null; 不存email本文);
//   b. 讀帳命中後, 依下列「節流判準」到期才以讀者重探(沿用家族快取querySnapshot, 並行共用), 重探結果——
//      帳號改變(帳有account、讀者回應有account、兩者不同) → 作廢該帳(reason 'account-changed');
//      否則對本條目之適用視窗已有明確證據低於門檻(有效percent、門檻啟用、不擋) → 作廢(reason 'recheck-below');
//      否則維持(只更新rechecked); 作廢後同一次判定直接沿用已取得之讀者快照走②(不再多打一次);
//   c. 節流判準(不使每次派工都打讀者): 以帳項目之rechecked(無則at)為起點, 持久化於帳(跨行程有效):
//      有account者每accountCheckMs(預設30分鐘)重探一次; 無account而until−now>6小時之長視窗帳(舊格式、CLI文字入帳)每recheckEveryMs(預設6小時)重探一次; 兩者皆適用取較小者;
//      無account且until−now≤6小時者不重探(快到期); rechecked無法解析或在未來(時鐘回撥)視為到期;
//   d. 讀者失敗(逾時、拋錯、ok為false、windows缺漏)、取不到帳號、無明確用量證據者一律不作廢、維持帳(失敗不擋亦不解擋); 重探失敗亦記rechecked(下一個間隔才再試, 免對壞掉之讀者每次派工都打);
//   e. 帳號識別為null之舊項目不比對帳號, 維持舊行為, 只靠c之定期重探; 偵測帳號改變之延遲上限為accountCheckMs, 使用端不想等可呼叫forgetQuota明示清帳(forgetQuota.mjs)。
//   作廢時回傳之判定物件帶ledgerVoided([{ key, reason, until, source, accountFrom, accountTo }], accountFrom／accountTo為account雜湊前8碼或null, 不含email), 由dispatchAiFallback發quota-ledger-void事件。
//
// 【判定與Go共用】視窗判定與快取用quotaJudge.mjs之judgeWindowItems／cachedQuery(同一份實作), 本檔只把讀者回應轉成視窗項。
//
// 【不得誤判到頂(fail-open)】讀者失敗(逾時、拋錯、reject、未授權、ok為false、windows缺漏或非陣列)、percent缺漏或非數字 → 一律不擋, 失敗發quota-gate-error事件(快取同長度內只發一次);
//   視窗缺resetAt時仍擋但不入帳(until null), 回到逐次快取查詢。
//
// 【適用範圍】
//   claude: 無金鑰者(條目無keys、無key、env無ANTHROPIC_API_KEY有效字串)——訂閱登入態; 帶金鑰者為API計費, 行為不變(不適用)。條目env若指定CLAUDE_CONFIG_DIR, 讀者以該設定目錄查(快取與帳鍵含其雜湊)。
//   codex: 無keys者; 條目env之CODEX_HOME與本行程不同者不適用(app-server讀者繼承本行程環境, 查的會是別的帳號)。
//   antigravity: 無keys者; 依model對到/usage之群組scope(gemini-4-argon*→Gemini 4 Argon、gemini-*→Gemini Models、claude-*／gpt-oss-*→Claude and GPT models), 對不到取全部視窗。
//     群組候選(2026-11-30 da762): agy 1.5.20之`/usage`已無獨立之「Gemini 4 Argon」群組——「Gemini Models」群組之說明列「Models within this group: Gemini 4 Neon, Gemini 4 Carbon,
//     Gemini 4 Argon, Gemini 4 Hydrogen, …, Gemini 3.8 Flash」(本機實查); 故gemini-4-argon*之候選依序為[Gemini 4 Argon, Gemini Models], 取所判視窗清單中實際出現之第一個
//     (舊版有獨立群組者仍只看「Gemini 4 Argon」; 新版改看「Gemini Models」)。候選皆不出現時維持首選群組(該方案無此群組 → 無適用視窗, 不擋; 與修前同)。
//     修前固定對到「Gemini 4 Argon」, 於agy 1.5.20下Argon條目恆無適用視窗而永不被門檻擋下(fail-open失效, 額度滿時照派)。帳鍵(familyKey)仍以首選群組命名, 不變。
//     Gemini 4 Neon、Carbon(2026-11-30 da762b收為內建條目agy:gemini-4-neon-high、agy:gemini-4-carbon-high): 列於同一說明、無舊版獨立群組, 依gemini-*規則只對到「Gemini Models」(候選僅此一個;
//     到頂時擋下之正例見test/unit-providersCodexAgyNewEntries.test.mjs)。
//   claude／codex之model別視窗(scope非空, 如「7天(Fable)」)只在條目model含該scope(忽略大小寫與非英數)時計入: 他模型之週限額到頂不擋本條目; 無scope之視窗一律計入。
//   預設(未明給quotaGate)只作用於「真的該CLI」(exe去目錄與副檔名等於claude／codex／agy或未給exe), 同spawnGate之原則: 假CLI、包裝腳本不被預設查詢(它們用的未必是本機登入的那個帳號);
//   明給quotaGate: true或物件則不論exe皆作用。quotaGate: false(呼叫層或條目)全關(不查、不讀帳、不寫帳)。
//
// 【選項】沿用quotaGate物件: claudeMax／codexMax／antigravityMax(0~100之數字或false關閉該家, 預設各95)、windowMax(物件, 視窗label → 0~100之數字或false, 覆蓋該家門檻)、
//   cacheMs(claude／codex讀者家族快取, 預設60000)、timeoutMs(claude／codex讀者逾時, 預設15000)、antigravityCacheMs(預設300000; agy的/usage實測10～60秒, 不宜每呼叫查)、
//   antigravityTimeoutMs(預設60000)、accountCheckMs(有帳號識別之帳之重探間隔, 預設1800000)、recheckEveryMs(無帳號識別之長視窗帳之重探間隔, 預設21600000)、
//   readers({ claude, codex, antigravity }皆為(opt)=>Promise之讀者函數, 預設為三家既有讀者; 測試或自訂來源注入)、now、state(同Go)。


//預設值
let DEFAULT_MAX_PERCENT = 95
let DEFAULT_CACHE_MS = 60000
let DEFAULT_AGY_CACHE_MS = 300000
let DEFAULT_TIMEOUT_MS = 15000
let DEFAULT_AGY_TIMEOUT_MS = 60000
let DEFAULT_ACCOUNT_CHECK_MS = 1800000 //有帳號識別之帳, 每30分鐘比對一次帳號(以讀者重探)
let DEFAULT_RECHECK_EVERY_MS = 21600000 //無帳號識別之長視窗帳, 每6小時重探一次
let LONG_WINDOW_MS = 21600000 //長視窗: until − now 超過6小時

//家族顯示名
let LABELS = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' }


/**
 * 由agy的model對到/usage之群組顯示名(隨方案與型錄變動, 對不到回null代表取全部視窗)
 *
 * @param {*} model 輸入條目model
 * @returns {String|null} 回傳群組顯示名，對不到回傳null
 */
function agyGroupOf(model) {
    if (!isestr(model)) {
        return null
    }
    if (/^gemini-4-argon/i.test(model)) {
        return 'Gemini 4 Argon'
    }
    if (/^gemini-/i.test(model)) {
        return 'Gemini Models'
    }
    if (/^(claude|gpt-oss)-/i.test(model)) {
        return 'Claude and GPT models'
    }
    return null
}


/**
 * 由agy的model名稱對到/usage之額度群組候選名稱陣列(依序，判定時取視窗清單中實際出現之第一個)，對不到回傳null
 *
 * 候選之依據見檔頭【適用範圍】之群組候選
 *
 * 自主入口匯出(WDispatchAi.agyGroupsOf; Gitea #320)：查表函數，不拋錯；model非字串(含包裝物件)、空字串或對不到者回null；每次回傳新陣列(改動回傳值不影響其後之呼叫)
 *
 * @param {*} model 輸入agy之model名稱字串(如'gemini-4-argon-high')
 * @returns {Array|null} 回傳群組顯示名陣列(首項同agyGroupOf)，對不到回傳null
 * @example
 * console.log(agyGroupsOf('gemini-4-argon-high'))
 * // => [ 'Gemini 4 Argon', 'Gemini Models' ]
 *
 * console.log(agyGroupsOf('gemini-4-hydrogen-high'))
 * // => [ 'Gemini Models' ]
 *
 * console.log(agyGroupsOf('x'))
 * // => null
 */
function agyGroupsOf(model) {
    let g = agyGroupOf(model)
    if (g === null) {
        return null
    }
    //agy 1.5.20起Gemini 4 Argon併入「Gemini Models」群組(2026-11-30本機實查/usage之群組說明); 舊版仍有獨立之「Gemini 4 Argon」群組
    return g === 'Gemini 4 Argon' ? ['Gemini 4 Argon', 'Gemini Models'] : [g]
}


/**
 * 去大小寫與非英數字元(視窗scope與model比對用)
 *
 * @param {*} s 輸入字串
 * @returns {String} 回傳正規化字串
 */
function norm(s) {
    return String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
}


/**
 * 讀條目env內某鍵之值——只以屬性描述子判讀資料屬性，不執行getter、不展開整個env物件
 * （env為呼叫端物件，由轉接器物化讀一次，本層不得多讀；同isOfficialAnthropicEntry之作法）。不可讀、非資料屬性、非字串皆回傳null
 *
 * @param {*} env 輸入條目env物件
 * @param {String} key 輸入鍵名
 * @returns {String|null} 回傳字串值或null
 */
function envStrOf(env, key) {
    try {
        if (env === null || typeof env !== 'object') {
            return null
        }
        let d = Object.getOwnPropertyDescriptor(env, envKeyOf(env, key) ?? key)
        return (d !== undefined && Object.hasOwn(d, 'value') && isestr(d.value)) ? d.value : null
    }
    catch {
        return null
    }
}


/**
 * 判斷條目是否屬訂閱類並回傳家族名
 *
 * @param {Object} attemptOpt 輸入該次嘗試之opt(條目與共用設定合併後)
 * @param {Number} nk 輸入條目有效金鑰數
 * @param {*} env 輸入條目env物件(原樣，不物化)
 * @returns {String|null} 回傳'claude'、'codex'、'antigravity'，不適用回傳null
 */
function subFamilyOf(attemptOpt, nk, env) {
    if (nk > 0) {
        return null
    }
    //attemptOpt只讀自有屬性(dai1158: 條目與共用設定合併後之物件, 其上未給之kind、key不得讀到被污染之Object.prototype同名鍵——key在場會使訂閱類門檻被關閉)
    let kind = ownRead(attemptOpt, 'kind', null)
    if (kind === 'claude') {
        if (isestr(ownRead(attemptOpt, 'key', null)) || envStrOf(env, 'ANTHROPIC_API_KEY') !== null) {
            return null //API金鑰在場: API計費, 不適用
        }
        return 'claude'
    }
    if (kind === 'codex' || kind === 'antigravity') {
        return kind
    }
    return null
}


/**
 * 解析訂閱類用量門檻設定與該條目之查詢目標(不拋錯)：回傳null代表此條目不適用或已關閉
 *
 * @param {*} raw 輸入使用端之quotaGate設定(條目同名鍵優先於呼叫層後之值)：false關閉；true或物件為明給；其餘視為未給
 * @param {Object} attemptOpt 輸入該次嘗試之opt(條目與共用設定合併後；取kind、model、exe、key、env)
 * @param {Number} nk 輸入條目有效金鑰數
 * @param {*} id 輸入條目id(僅idExplicit為真時用於帳鍵)
 * @param {Boolean} idExplicit 輸入id是否為使用端明給(索引式id不入entry帳)
 * @returns {Object|null} 回傳設定與目標物件，不適用或關閉回傳null
 */
function resolveSubQuotaGate(raw, attemptOpt, nk, id, idExplicit) {
    if (raw === false) {
        return null
    }
    let kind0 = ownRead(attemptOpt, 'kind', null)
    if (kind0 !== 'claude' && kind0 !== 'codex' && kind0 !== 'antigravity') {
        return null
    }

    //env, 原樣取用(不展開、不執行getter: 由轉接器物化讀一次, 本層只以屬性描述子讀所需之三個鍵)
    let env = ownRead(attemptOpt, 'env', null)
    let family = subFamilyOf(attemptOpt, nk, env)
    if (family === null) {
        return null
    }

    //明給(true或可讀物件)與否; o為無原型物件(dai1158: 未給時其後o.windowMax、o.readers、o.now等不得讀到被污染之Object.prototype同名鍵; 給了者readCallerObj已物化為無原型快照)
    let o = Object.create(null)
    let given = false
    if (raw === true) {
        given = true
    }
    else if (raw !== undefined && raw !== null) {
        let r = readCallerObj(raw, 'quotaGate')
        if (r.ok && isobj(r.value)) {
            o = r.value
            given = true
        }
    }

    //預設只作用於「真的該CLI」
    let exe = ownRead(attemptOpt, 'exe', null)
    let realExe = !isestr(exe) || exeStem(exe) === KIND_CLI[family]
    if (!given && !realExe) {
        return null
    }

    //codex的CODEX_HOME與本行程不同: app-server讀者查的是本行程環境所指之帳號, 不適用
    let envHome = envStrOf(env, 'CODEX_HOME')
    if (family === 'codex' && envHome !== null && envHome !== process.env.CODEX_HOME) {
        return null
    }

    //claude的CLAUDE_CONFIG_DIR: 讀者改以該目錄查, 快取與帳鍵含其雜湊
    let cfgDir = family === 'claude' ? envStrOf(env, 'CLAUDE_CONFIG_DIR') : null
    let dirTag = cfgDir !== null ? `@${shaTag(cfgDir, 256, 8)}` : '' //cfgDir經envStrOf(isestr)恆非空

    //o與windowMax皆為使用端物件之淺層副本, 數值鍵以wsemi getOptReader讀取: 非有效數字(含超出範圍)取預設, 有效者轉為數值(opt.debug為true時另警告)
    let ro = getOptReader('w-dispatch-ai', o, { name: 'opt.quotaGate' })
    let maxOf = (key) => (ro.read(key) === false ? null : ro.num(key, DEFAULT_MAX_PERCENT, { gt: 0, max: 100 }))
    let ms = (key, d) => ro.num(key, d, { use: 'timer', gt: 0 })

    //windowMax: label → 0~100之數字或false(關閉該視窗); 非預期之值略過(沿用該家門檻)
    let windowMax = Object.create(null) //無原型(查某視窗label之門檻以Object.hasOwn判, 不讀繼承鍵)
    let wm = readCallerObj(o.windowMax, 'windowMax')
    if (wm.ok && isobj(wm.value)) {
        let rw = getOptReader('w-dispatch-ai', wm.value, { name: 'opt.quotaGate.windowMax' })
        for (let k of Object.keys(wm.value)) {
            if (rw.read(k) === false) {
                windowMax[k] = null
                continue
            }
            let v = rw.num(k, null, { gt: 0, max: 100 })
            if (v !== null) {
                windowMax[k] = v
            }
        }
    }

    //readers, 注入者優先, 預設為三家既有讀者(email一律不比對)
    let rd = readCallerObj(o.readers, 'readers')
    let injected = (rd.ok && isobj(rd.value) && isfun(rd.value[family])) ? rd.value[family] : null
    let defaults = {
        claude: (opt) => getQuotaClaude('', opt),
        codex: (opt) => getQuotaCodex('', opt),
        antigravity: (opt) => getQuotaAntigravity('', opt),
    }
    let reader = injected || defaults[family]

    //讀者選項
    let isAgy = family === 'antigravity'
    //讀者逾時: 與讀者(getQuotaClaude／Codex／Antigravity)同判定(1～2147483647之整數), 免閘門採小數而讀者改用自己之預設(帳本R-TIMEOUT-1)
    let timeoutMs = isAgy ? ro.int('antigravityTimeoutMs', DEFAULT_AGY_TIMEOUT_MS, TIMER_RULE) : ro.int('timeoutMs', DEFAULT_TIMEOUT_MS, TIMER_RULE)
    let readerOpt = { timeoutMs }
    if (family === 'claude') {
        readerOpt.profileFallback = false //只要額度, 不多打profile端點
        if (cfgDir !== null) {
            readerOpt.env = { ...process.env, CLAUDE_CONFIG_DIR: cfgDir }
        }
    }
    else if (isestr(exe) && exeStem(exe) === KIND_CLI[family]) {
        readerOpt.exe = exe
    }

    //帳鍵: 讀者家族(agy含群組)與條目(僅明給id者)
    let model = ownRead(attemptOpt, 'model', null)
    let group = isAgy ? agyGroupOf(model) : null
    let familyKey = isAgy ? `antigravity:${group || '*'}` : `${family}${dirTag}`
    let entryKey = (idExplicit && isestr(id)) ? `entry:${id}` : null

    return {
        family,
        label: LABELS[family],
        kind: ownRead(attemptOpt, 'kind', null),
        model,
        group,
        groups: isAgy ? agyGroupsOf(model) : null,
        max: maxOf(isAgy ? 'antigravityMax' : `${family}Max`),
        windowMax,
        cacheMs: isAgy ? ms('antigravityCacheMs', DEFAULT_AGY_CACHE_MS) : ms('cacheMs', DEFAULT_CACHE_MS),
        accountCheckMs: ms('accountCheckMs', DEFAULT_ACCOUNT_CHECK_MS),
        recheckEveryMs: ms('recheckEveryMs', DEFAULT_RECHECK_EVERY_MS),
        timeoutMs,
        reader,
        readerOpt,
        now: isfun(o.now) ? o.now : Date.now,
        state: isobj(o.state) && ownRead(o.state, 'cache', null) instanceof Map ? o.state : null, //state為呼叫端物件: cache只認自有鍵
        cacheKey: `sub:${family}${dirTag}`,
        familyKey,
        entryKey,
    }
}


/**
 * 將讀者回應正規化為可快取之快照(永不拋錯)
 *
 * @param {*} r 輸入讀者回應(toQuotaResult之形狀)
 * @returns {Object} 回傳快照物件{ ok, windows([{ label, scope, usedPercent, resetAt }]), errorType }
 */
function toSnapshot(r) {
    try {
        if (!isobj(r)) {
            return { ok: false, windows: [], errorType: 'other' }
        }
        if (r.ok !== true) {
            return { ok: false, windows: [], errorType: isestr(r.errorType) ? r.errorType : 'other' }
        }
        if (!Array.isArray(r.windows)) {
            return { ok: false, windows: [], errorType: 'shape' }
        }
        let windows = r.windows.filter((w) => isobj(w)).map((w) => ({
            label: isestr(w.label) ? w.label : (isestr(w.key) ? w.key : ''),
            scope: isestr(w.scope) ? w.scope : '',
            usedPercent: w.usedPercent,
            resetAt: isestr(w.resetAt) ? w.resetAt : null,
        }))
        return { ok: true, windows, errorType: '' }
    }
    catch {
        return { ok: false, windows: [], errorType: 'other' } //回應物件不可讀(拋錯之getter等): 不擋
    }
}


/**
 * 由讀者回應取帳號識別(永不拋錯)：依序取email、account.email、字串account、accountId之第一個非空字串，去空白、轉小寫後以sha256取前16碼十六進位；
 * 不存email本文(帳與事件皆只用此雜湊或其前8碼)；無則回傳null
 *
 * @param {*} r 輸入讀者回應(toQuotaResult之形狀)
 * @returns {String|null} 回傳16碼十六進位帳號識別，無法取得回傳null
 */
function accountIdOf(r) {
    try {
        for (let k of ['email', 'account.email', 'account', 'accountId']) {
            let v = get(r, k, null)
            if (isestr(v) && v.trim() !== '') {
                return shaTag(v.trim().toLowerCase(), 256, 16) //上方已判trim後非空
            }
        }
    }
    catch {
        //回應物件不可讀(拋錯之getter等): 視為取不到帳號
    }
    return null
}


/**
 * 帳號識別之事件用短形式(前8碼；非字串回傳null)
 *
 * @param {*} id 輸入帳號識別
 * @returns {String|null} 回傳前8碼或null
 */
function accountTagOf(id) {
    return isestr(id) ? id.slice(0, 8) : null
}


/**
 * 取某視窗label適用之門檻(windowMax優先於該家門檻；null代表不判)
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @param {String} label 輸入視窗label
 * @returns {Number|null} 回傳門檻
 */
function maxFor(sq, label) {
    return Object.hasOwn(sq.windowMax, label) ? sq.windowMax[label] : sq.max
}


/**
 * 視窗之群組判讀文字(scope優先, 無scope時看label; 小寫)
 *
 * @param {Object} w 輸入視窗{ label, scope }
 * @returns {String} 回傳小寫文字
 */
function groupTextOf(w) {
    return (w.scope !== '' ? w.scope : w.label).toLowerCase()
}


/**
 * antigravity條目於某視窗清單下實際適用之群組(群組候選中於清單出現之第一個; 候選皆不出現時為首選群組; 對不到群組回null代表全部適用)
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @param {Array} windows 輸入視窗陣列[{ label, scope }]
 * @returns {String|null} 回傳群組顯示名或null
 */
function agyGroupIn(sq, windows) {
    if (sq.group === null) {
        return null
    }
    let cands = Array.isArray(sq.groups) && sq.groups.length > 0 ? sq.groups : [sq.group]
    let texts = windows.map(groupTextOf)
    for (let g of cands) {
        if (texts.some((t) => t.includes(g.toLowerCase()))) {
            return g
        }
    }
    return sq.group
}


/**
 * 某視窗是否適用於該條目(讀者快照與額度帳內之視窗共用同一判定)
 *
 * antigravity: model對得到群組時，視窗之scope(無scope時看label)須含該群組名(群組取agyGroupIn之結果)，對不到群組則全部適用；
 * claude／codex: scope為空之視窗一律適用，scope非空者(模型別視窗，如「7天(Fable)」)只在條目model含該scope(忽略大小寫與非英數)時適用，model未給則不適用
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @param {Object} w 輸入視窗{ label, scope }
 * @param {String|null} group 輸入antigravity條目於本視窗清單下適用之群組(agyGroupIn之結果)，非antigravity不用
 * @returns {Boolean} 回傳是否適用
 */
function windowApplies(sq, w, group) {
    if (sq.family === 'antigravity') {
        if (group === null) {
            return true
        }
        return groupTextOf(w).includes(group.toLowerCase())
    }
    if (w.scope === '') {
        return true
    }
    let m = norm(sq.model)
    return m !== '' && m.includes(norm(w.scope))
}


/**
 * 由快照視窗挑出該條目適用者並轉為視窗項
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @param {Array} windows 輸入快照視窗陣列
 * @returns {Array} 回傳視窗項陣列(同quotaJudge.mjs)
 */
function itemsOf(sq, windows) {
    let group = sq.family === 'antigravity' ? agyGroupIn(sq, windows) : null
    return windows
        .filter((w) => windowApplies(sq, w, group))
        .map((w) => ({ name: w.label !== '' ? w.label : w.scope, percent: w.usedPercent, max: maxFor(sq, w.label), limited: false, resetsAt: w.resetAt }))
}


/**
 * 描述被擋視窗(事件與錯誤訊息用)
 *
 * @param {Array} windows 輸入被擋視窗陣列[{ name, percent }]
 * @returns {String} 回傳描述字串
 */
function descOf(windows) {
    return windows.map((w) => `${w.name} ${w.percent === null ? 'rate-limited' : `${w.percent}%`}`).join(', ')
}


/**
 * 以現行門檻重判帳內之視窗(只計適用於該條目者；重置時刻已過者不計；用於讀帳)
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @param {Array} windows 輸入帳內視窗[{ name, percent, resetsAt, scope }]
 * @param {Number} nowMs 輸入現在毫秒
 * @returns {Object} 回傳判定物件{ blocked, until }
 */
function recheck(sq, windows, nowMs) {
    let lw = (w) => ({ label: isestr(w.name) ? w.name : '', scope: isestr(w.scope) ? w.scope : '' })
    let live = windows.filter((w) => Number.isFinite(toMs(w.resetsAt)) && toMs(w.resetsAt) > nowMs)
    let group = sq.family === 'antigravity' ? agyGroupIn(sq, live.map(lw)) : null
    let items = live
        .filter((w) => windowApplies(sq, lw(w), group))
        .map((w) => ({ name: w.name, percent: w.percent, max: maxFor(sq, w.name), limited: false, resetsAt: w.resetsAt }))
    let j = judgeWindowItems(items)
    return { blocked: j.blocked, until: j.until }
}


/**
 * 查詢並快取讀者回應(永不reject；失敗亦快取同長度)
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果
 * @returns {Promise} 回傳Promise，resolve回傳快照(同toSnapshot，成功時另帶account〔帳號識別或null，見accountIdOf〕，另帶cached)
 */
async function querySnapshot(sq) {
    return cachedQuery(stateOf(sq), sq.cacheKey, sq, async () => {
        let r = await awaitUserFn(() => sq.reader({ ...sq.readerOpt }), sq.timeoutMs + 2000)
        if (r.state !== 'value') {
            return { ok: false, windows: [], errorType: r.state === 'timeout' ? 'timeout' : 'other' }
        }
        let s = toSnapshot(r.value)
        return s.ok ? { ...s, account: accountIdOf(r.value) } : s
    })
}


/**
 * 帳命中後之帳號比對與定期重探(永不reject；節流判準見檔頭【帳號識別與定期重探】)
 *
 * 到期才呼叫讀者(沿用家族快取querySnapshot)：帳號改變或對本條目已有明確證據低於門檻 → 作廢該帳；其餘(含讀者失敗)維持並記rechecked
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果(非null)
 * @param {Object} state 輸入遞補層狀態物件(取其quota)
 * @param {Function} saveState 輸入狀態寫回函數
 * @param {Object} hit 輸入ledgerFind命中之帳{ key, until, source, account, at, rechecked }
 * @param {Number} nowMs 輸入現在毫秒
 * @returns {Promise} 回傳Promise，resolve回傳{ keep: true }(維持，不需重探或重探後仍有效)，或{ keep: false, snap(重探取得之讀者快照), event(作廢資訊，帳已被他呼叫先刪或不可寫時為null) }
 */
async function verifyLedgerHit(sq, state, saveState, hit, nowMs) {
    //重探間隔: 有帳號識別者依accountCheckMs; 無帳號識別而長視窗者依recheckEveryMs; 兩者皆適用取較小者; 皆不適用者不重探
    let intervals = []
    if (hit.account !== null) {
        intervals.push(sq.accountCheckMs)
    }
    if (toMs(hit.until) - nowMs > LONG_WINDOW_MS) {
        intervals.push(sq.recheckEveryMs)
    }
    if (intervals.length === 0) {
        return { keep: true }
    }

    //到期判定: 以rechecked(無法解析則at)為起點; 起點無法解析或在未來(時鐘回撥)視為到期
    let base = toMs(hit.rechecked)
    if (!Number.isFinite(base)) {
        base = toMs(hit.at)
    }
    let age = nowMs - base
    if (Number.isFinite(age) && age >= 0 && age < Math.min(...intervals)) {
        return { keep: true }
    }

    //重探(家族快取、並行共用); 讀者失敗不作廢, 亦記rechecked(下一個間隔才再試)
    let mark = () => {
        if (ledgerMark(state, hit.key, nowMs)) {
            saveState()
        }
    }
    let snap = await querySnapshot(sq)
    if (snap.ok !== true) {
        mark()
        return { keep: true }
    }

    //判定: 帳號改變優先; 其次對本條目已有明確證據(有效percent且門檻啟用)全未達門檻
    let cur = isestr(snap.account) ? snap.account : null
    let reason = null
    if (hit.account !== null && cur !== null && cur !== hit.account) {
        reason = 'account-changed'
    }
    else {
        let items = itemsOf(sq, snap.windows)
        let evidence = items.some((it) => it.max !== null && it.percent !== null && it.percent !== undefined && isenum(it.percent))
        if (evidence && !judgeWindowItems(items).blocked) {
            reason = 'recheck-below'
        }
    }
    if (reason === null) {
        mark()
        return { keep: true }
    }
    let dropped = ledgerDrop(state, hit.key)
    if (dropped) {
        saveState()
    }
    return {
        keep: false,
        snap,
        event: dropped ? { key: hit.key, reason, until: hit.until, source: hit.source, accountFrom: accountTagOf(hit.account), accountTo: accountTagOf(cur) } : null,
    }
}


/**
 * 判定某訂閱類條目此刻是否該略過(含額度帳與用量讀者；永不reject；失敗不擋)
 *
 * 流程: 先查帳(命中且now<until → 依節流判準到期才以讀者比對帳號／重探〔見檔頭【帳號識別與定期重探】〕，仍有效則blocked, source 'ledger'，不到期不查讀者；
 * 帳號改變或重探時用量已低於門檻即作廢該帳，改走②)；否則查讀者(家族快取)→視窗判定→blocked且until可解析即入帳(含account)；帳有清除、作廢、標記時呼叫saveState
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果(非null)
 * @param {Object} state 輸入遞補層狀態物件(取其quota)
 * @param {Function} saveState 輸入狀態寫回函數
 * @returns {Promise} 回傳Promise，resolve回傳判定物件，內含blocked、reason('limit'、'ok'、'error')、source('ledger'或'usage-api'，僅blocked)、windows、until(ISO或null)、cached、error(blocked時之略過訊息)、errorType與code(reason為error時)、ledgerVoided(僅本次有帳被作廢時才有：[{ key, reason('account-changed'或'recheck-below'), until, source, accountFrom, accountTo }]，帳號欄為雜湊前8碼或null，不含email)
 */
async function subGateDecide(sq, state, saveState) {
    let nowMs = sq.now()
    let voided = []
    let snap = null //帳重探後作廢者已取得之讀者快照, 直接沿用於②(不再多查)
    let extra = () => (voided.length > 0 ? { ledgerVoided: voided } : {})

    //①額度帳(鍵序: 家族帳、條目帳; 帳經重探作廢者改看下一筆, 最多兩筆)
    for (let i = 0; i < 2; i++) {
        let f = ledgerFind(state, [sq.familyKey, sq.entryKey], nowMs, (windows, t) => recheck(sq, windows, t))
        if (f.dirty) {
            saveState()
        }
        if (f.hit === null) {
            break
        }
        let v = { keep: true }
        try {
            v = await verifyLedgerHit(sq, state, saveState, f.hit, nowMs)
        }
        catch {
            v = { keep: true } //verifyLedgerHit不reject, 此為最後防線: 失敗維持帳(失敗不擋亦不解擋)
        }
        if (v.keep) {
            let ws = f.hit.windows.map((w) => ({ name: isestr(w.name) ? w.name : '', percent: isnbr(w.percent) ? w.percent : null, resetsAt: isestr(w.resetsAt) ? w.resetsAt : null, limited: false }))
            let why = ws.length > 0 ? `: ${descOf(ws)}` : ''
            return {
                blocked: true,
                reason: 'limit',
                source: 'ledger',
                windows: ws,
                until: f.hit.until,
                cached: true,
                error: `QUOTA_COOLDOWN: ${sq.label} subscription quota recorded as exhausted until ${f.hit.until} (${f.hit.source || 'ledger'}${why}); entry skipped`,
                ...extra(),
            }
        }
        snap = v.snap
        if (v.event !== null) {
            voided.push(v.event)
        }
    }

    //②用量讀者(家族快取、並行共用)
    if (snap === null) {
        snap = await querySnapshot(sq)
    }
    if (snap.ok !== true) {
        return { blocked: false, reason: 'error', windows: [], until: null, errorType: snap.errorType, code: null, cached: snap.cached, ...extra() }
    }
    let j = judgeWindowItems(itemsOf(sq, snap.windows))
    if (!j.blocked) {
        return { blocked: false, reason: 'ok', windows: [], until: null, cached: snap.cached, ...extra() }
    }

    //blocked: until可解析即入帳(截斷於8天)
    let until = null
    if (j.until !== null) {
        let u = clampUntilMs(toMs(j.until), nowMs)
        until = new Date(u).toISOString()
        let scopeOf = new Map(snap.windows.map((x) => [x.label !== '' ? x.label : x.scope, x.scope]))
        let wins = j.windows.map((w) => ({ name: w.name, percent: w.percent, resetsAt: w.resetsAt, scope: scopeOf.get(w.name) ?? '' }))
        if (ledgerPut(state, sq.familyKey, { until, at: new Date(nowMs).toISOString(), source: 'usage-api', windows: wins, account: isestr(snap.account) ? snap.account : null })) {
            saveState()
        }
    }
    return {
        blocked: true,
        reason: 'limit',
        source: 'usage-api',
        windows: j.windows,
        until,
        cached: snap.cached,
        error: `QUOTA_COOLDOWN: ${sq.label} subscription usage at or above the limit (${descOf(j.windows)}${until !== null ? `; resets at ${until}` : ''}); entry skipped`,
        ...extra(),
    }
}


/**
 * 條目失敗後學習重置時刻(CLI文字命中)：注入之quotaUntilOf優先，其次(僅claude)內建Claude Code官方額度字樣，再次(claude、codex)結果之limitUntil(dispatchClaude、dispatchCodex判定)；有值即以entry:<id>入帳
 *
 * validation失敗(stdout為模型輸出)與索引式id(entryKey為null)不處理；永不拋錯
 *
 * @param {Object} sq 輸入resolveSubQuotaGate之結果(非null)
 * @param {Object} state 輸入遞補層狀態物件
 * @param {Function} saveState 輸入狀態寫回函數
 * @param {Object} r 輸入該次失敗結果
 * @param {Function|null} quotaUntilOf 輸入呼叫端注入之(r)=>Date|ISO字串|毫秒數|null同步函數，拋錯或回傳Promise視同null
 * @returns {Object|null} 回傳{ until(ISO), error }，未入帳回傳null
 */
function learnQuotaFromFailure(sq, state, saveState, r, quotaUntilOf) {
    try {
        if (sq.entryKey === null || get(r, 'errorType', null) === 'validation') {
            return null
        }
        let nowMs = sq.now()
        let untilMs = NaN
        if (quotaUntilOf !== null) {
            let h = callHookSync(() => quotaUntilOf(r))
            if (h.state === 'value') {
                untilMs = toMs(h.value)
            }
        }
        if (!Number.isFinite(untilMs) && sq.kind === 'claude') {
            //error取原始部分(baseErrorOf): CLI失敗之error可能已補上`: <stderr尾段>`(2026-11-08 da110), 該尾段是新增資訊, 不另當額度證據(stderr／stdout欄位照舊)
            let text = [baseErrorOf(get(r, 'error', null)), get(r, 'stderr', null), get(r, 'stdout', null)].filter(isestr).join('\n')
            untilMs = toMs(claudeLimitUntilOf(text, nowMs))
        }
        if (!Number.isFinite(untilMs) && (sq.kind === 'claude' || sq.kind === 'codex')) {
            //轉接器已判定之重置時刻(dispatchClaude、dispatchCodex之limitUntil; 排程第1467、1488項): 訊息在輸出末尾(claude之result事件、codex之turn.failed), 不在error尾段與stdout前500字元內
            untilMs = toMs(get(r, 'limitUntil', null))
        }
        if (!Number.isFinite(untilMs) || untilMs <= nowMs) {
            return null
        }
        let until = new Date(clampUntilMs(untilMs, nowMs)).toISOString()
        //account為null: 此路徑只知CLI文字, 不查讀者(不加一次用量查詢於失敗路徑), 無從得知帳號; family供forgetQuota依家族清除; 依長視窗定期重探(檔頭【帳號識別與定期重探】)
        if (!ledgerPut(state, sq.entryKey, { until, at: new Date(nowMs).toISOString(), source: 'limit-text', account: null, family: sq.family })) {
            return null
        }
        saveState()
        return { until, error: `QUOTA_COOLDOWN: ${sq.label} reported its usage limit (resets at ${until}); recorded in the quota ledger, entry skipped until then` }
    }
    catch {
        return null
    }
}


export { resolveSubQuotaGate, subGateDecide, learnQuotaFromFailure, agyGroupOf, agyGroupsOf, itemsOf, toSnapshot, accountIdOf }
