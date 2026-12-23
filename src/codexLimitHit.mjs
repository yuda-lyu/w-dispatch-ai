import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import sep from 'wsemi/src/sep.mjs'
import date2dayTZ from 'wsemi/src/date2dayTZ.mjs'
import getEnvValue from 'wsemi/src/getEnvValue.mjs'
import { parseJsonLines } from './failureKind.mjs'
import { DEFAULT_CAP_MS, MONTHS, dayStr, hmsOf, wallToUtc } from './claudeLimitUntil.mjs'


// codexLimitHit.mjs — 由codex失敗之輸出判定「訂閱額度用盡」(內部模組; 2026-12-23 排程第1488項, Gitea #394)
//
// 【為何需要】ChatGPT訂閱額度用盡時dispatchCodex原只回errorType 'exec', 直接呼叫者無從區分「額度用盡」與一般失敗
//   (dispatchOpencode、dispatchClaude已於同情形回errorType 'quota')。
//
// 【官方字樣】openai/codex之codex-rs/protocol/src/error.rs(UsageLimitReachedError之Display):
//   `You’ve hit your usage limit…`(撇號為U+2019; 後接方案別之建議, 或` for <限額名>`)、
//   `Your workspace is out of credits. …`、`You hit your spend cap set in your workspace. …`、`You hit your spend cap set by the owner of your workspace. …`。
//   前者之末尾為` or try again at <時刻>.`、` Try again at <時刻>.`或`… try again later.`(無時刻)。
//
// 【判定(只用於errorType為'exec'之失敗)】一律要求錯誤訊息「以官方字樣起頭」:
//   ①有頂層JSON事件(extraArgs帶`--json`; 帶字串type之行): 只看最後一次嘗試(最後一個thread.started起)之末一則turn.failed之error.message, 無turn.failed者看末一則error之message。
//     agent讀過之檔案或命令輸出在item.*事件內, 可含同一字樣, 不看。
//   ②沒有JSON事件: 只看stderr末一個非空列, 且須為`ERROR: <官方字樣>`(event_processor_with_human_output.rs之格式)。
//     stderr先回顯執行設定與整份提示詞、命令輸出亦印於stderr, 故不以全文比對。
//   多次嘗試(maxRetries): dispatchCodex之尾段記錄於每次spawn重置, 本檔所見即最後一次嘗試。
//
// 【是否用盡與重置時刻分開判定】時刻不可得者仍為額度用盡, until回null(呼叫端不帶limitUntil)。
//
// 【重置時刻】官方以子進程之本地時區格式化: 與印出當下同一日者`2:51 PM`, 否則`Dec 25th, 2026 7:00 AM`(月份為英文縮寫)。
//   ①訊息不帶時區名, 以傳入之tz(本行程之本地時區)解讀; tz為null(子行程之TZ與本行程不同, 見zoneOfChild)者until回null, 不嘗試換算他時區。
//   ②只到分, 秒被截去 ⇒ 取該分鐘之末(加60秒), 免於重置前數十秒又重派。已過者、日期無效者回null; 逾8天上限截斷。
//   ③只有時刻之形為印出當日之時刻: 解析時跨過午夜者會取到「新的一天」之同一時刻, 故推得之時刻距現在逾23小時50分者回null。
//   ④牆上時間之換算沿用claudeLimitUntil.mjs(wsemi time2msTZ): 夏令空窗(該日無此時刻)回null; 重疊者同該檔取其一。


let MINUTE_MS = 60000
let CLOCK_AHEAD_MAX_MS = 23 * 60 * MINUTE_MS + 50 * MINUTE_MS

//官方字樣(須於訊息起頭); 撇號兼收直式
let PHRASE_RE = /^(?:You[’']ve hit your usage limit\b|Your workspace is out of credits\b|You hit your spend cap set\b)/

let AT_RE = /try again at (?:([A-Z][a-z]{2}) (\d{1,2})(?:st|nd|rd|th), (\d{4}) )?(\d{1,2}):(\d{2}) ([AP]M)\.\s*$/i


//本行程之本地時區名(IANA); 取不到或非IANA名(如'Etc/Unknown')者time2msTZ回null
let localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone


/**
 * 取codex子行程格式化重置時刻所用之時區
 *
 * 子行程實際收到之TZ: opt.env含該名稱者以其值為準(undefined代表移除繼承值; 大小寫規則依平台, 同execCli與wsemi getEnvValue)，否則繼承本行程。
 * 與本行程相同時回本行程時區名；不同時無從確定訊息之時區，回null
 *
 * @param {Object|null} env 輸入呼叫端env物件(已物化; 未給為null)
 * @returns {String|null} 回傳時區名，無從確定回null
 * @example
 *
 * import { zoneOfChild } from './src/codexLimitHit.mjs'
 *
 * console.log(zoneOfChild(null) === Intl.DateTimeFormat().resolvedOptions().timeZone)
 * // => true
 *
 * console.log(zoneOfChild({ TZ: 'Antarctica/Troll-not-mine' }))
 * // => null
 *
 */
function zoneOfChild(env) {
    let parent = process.env.TZ === undefined ? '' : process.env.TZ
    let hit = env === null ? null : getEnvValue(env, 'TZ', { keepUndefined: true })
    let child = parent
    if (hit !== null) {
        child = hit.value === undefined ? '' : String(hit.value)
    }
    return child === parent ? localZone() : null
}


//由訊息末尾解析重置時刻, 不可得回null
function untilOf(msg, nowMs, tz) {
    let m = AT_RE.exec(msg)
    if (!m) {
        return null
    }
    let dated = m[1] !== undefined
    let day = dated ? dayStr(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2])) : date2dayTZ(nowMs, tz)
    let hms = hmsOf(m[4], m[5], m[6])
    //時分超出範圍、月份字樣或日期無效、時區無效、夏令空窗(該日無此時刻)者皆得null
    let t = hms === null ? null : wallToUtc(`${day}T${hms}`, tz)
    if (t === null || (!dated && t - nowMs > CLOCK_AHEAD_MAX_MS)) {
        return null
    }
    let ms = t + MINUTE_MS
    return ms > nowMs ? new Date(Math.min(ms, nowMs + DEFAULT_CAP_MS)).toISOString() : null
}


/**
 * 由codex失敗之輸出判定訂閱額度用盡
 *
 * @param {String} stdout 輸入失敗之stdout(帶`--json`者為其尾段)
 * @param {String} [stderr=''] 輸入失敗之stderr
 * @param {Number} [now=Date.now()] 輸入「現在」毫秒，供重置時刻之推定與上限
 * @param {String|null} [tz] 輸入訊息所用之時區名；預設本行程之本地時區，null代表無從確定(不推定重置時刻)
 * @returns {Object|null} 回傳{ until(重置時刻ISO字串，不可得為null), detail(官方訊息) }，非額度用盡回傳null
 * @example
 *
 * import codexLimitHitOf from './src/codexLimitHit.mjs'
 *
 * let line = JSON.stringify({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit. Try again at 2:51 PM.' } })
 * console.log(codexLimitHitOf(line, '', Date.UTC(2026, 11, 4, 6), 'Asia/Taipei'))
 * // => { until: '2026-12-04T06:52:00.000Z', detail: 'You’ve hit your usage limit. Try again at 2:51 PM.' }
 *
 * console.log(codexLimitHitOf('', 'ERROR: stream disconnected before completion'))
 * // => null
 *
 */
function codexLimitHitOf(stdout, stderr = '', now = Date.now(), tz = localZone()) {
    let evs = parseJsonLines(stdout).filter((e) => isestr(get(e, 'type', null)))
    let msg = null
    if (evs.length > 0) {
        evs = evs.slice(Math.max(evs.map((e) => e.type).lastIndexOf('thread.started'), 0))
        let failed = evs.filter((e) => e.type === 'turn.failed').pop()
        msg = failed !== undefined ? get(failed, 'error.message', null) : get(evs.filter((e) => e.type === 'error').pop(), 'message', null)
    }
    else {
        let last = sep(stderr, '\n').pop() //sep已修剪各列並去空列; 非字串或空字串得[]
        msg = isestr(last) && last.startsWith('ERROR: ') ? last.slice(7) : null
    }
    msg = isestr(msg) ? msg.trim() : ''
    return PHRASE_RE.test(msg) ? { until: untilOf(msg, now, tz), detail: msg } : null
}


export default codexLimitHitOf
export { zoneOfChild }
