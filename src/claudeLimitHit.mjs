import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import sep from 'wsemi/src/sep.mjs'
import { parseJsonLines } from './failureKind.mjs'
import claudeLimitUntilOf, { DEFAULT_CAP_MS } from './claudeLimitUntil.mjs'


// claudeLimitHit.mjs — 由claude失敗之輸出判定「訂閱額度用盡」(內部模組; 2026-12-22 排程第1467項, Gitea #390)
//
// 【為何需要】訂閱登入派工而額度用盡時, dispatchClaude原只回errorType 'exec', 直接呼叫者無從區分「額度用盡」與一般失敗
//   (dispatchOpencode已於同情形回errorType 'quota')。遞補層雖以claudeLimitUntil.mjs入帳, 但只讀失敗結果之error尾段與stdout前500字元,
//   stream-json／json輸出時官方訊息在末尾之result事件, 該兩處皆看不到。
//
// 【判定(只用於訂閱路徑、errorType為'exec'之失敗; 依序, 先中先回)】
//   ①最後一則頂層rate_limit_event之rate_limit_info.status為'rejected'且isUsingOverage非true(確知被拒之訊號, 帳本R-QUOTAPREC-1 ④)。
//     重置時刻取resetsAt(秒); 不可得(缺、非數值、已過)者由末一則result事件之文字解析。
//   ②最後一則頂層result事件is_error為true且api_error為'usage_limit_reached': 重置時刻由result文字解析。
//   ③同上之result事件沒有api_error欄位(null亦同)而result文字合官方字樣: 同上。api_error為其他值者(如'overloaded')不算, 文字合字樣亦然。
//   ④輸出內沒有任何頂層JSON事件(帶字串type者)而全文(stdout與stderr)合官方字樣: 重置時刻由該列解析。
//   有JSON事件時不以全文比對字樣: agent讀過之檔案或工具輸出可含同一字樣(文件、紀錄檔), 其後因他故失敗會被誤判。
//   多次嘗試(maxRetries)時每次以system/init事件起頭, 只看最後一次嘗試(同failureKind.mjs之collectCliEvidence)。
//
// 【是否用盡與重置時刻分開判定】解析不到重置時刻者仍為額度用盡, until回null(呼叫端不帶limitUntil)。
//
// 【已知限制】`--output-format json`加`--verbose`輸出為單列JSON陣列, 本檔取其元素為事件; 該列逾尾段記錄上限(64KB)而首段被截去者解析不到,
//   落到④以全文比對。


//官方字樣(只判是否為額度用盡; 重置時刻另由claudeLimitUntil.mjs解析): hit your <詞> limit · resets …
let PHRASE_RE = /hit your [^·∙\n]*?limit[^·∙\n]*[·∙]\s*resets\b/i


//頂層事件(帶字串type之物件): 逐列之物件, 與單列陣列(--output-format json加--verbose)之元素
function eventsOf(stdout) {
    let evs = parseJsonLines(stdout)
    for (let s of sep(stdout, '\n')) {
        if (s[0] !== '[') {
            continue
        }
        try {
            let a = JSON.parse(s)
            if (isarr(a)) {
                evs.push(...a.filter((x) => isobj(x)))
            }
        }
        catch {}
    }
    evs = evs.filter((e) => isestr(get(e, 'type', null)))

    //多次嘗試: 只取最後一次嘗試(最後一個init起)之事件
    let lastInit = evs.map((e) => e.type === 'system' && get(e, 'subtype', null) === 'init').lastIndexOf(true)
    return lastInit > 0 ? evs.slice(lastInit) : evs
}


//rate_limit_event之resetsAt(秒)轉ISO; 非有限數值或已過者回null, 逾上限截斷
function untilOfSec(sec, nowMs) {
    let ms = Number.isFinite(sec) ? sec * 1000 : NaN
    if (!(ms > nowMs)) {
        return null
    }
    return new Date(Math.min(ms, nowMs + DEFAULT_CAP_MS)).toISOString()
}


/**
 * 由claude失敗之輸出判定訂閱額度用盡
 *
 * @param {String} stdout 輸入失敗之stdout(stream-json、json輸出者為其尾段)
 * @param {String} [stderr=''] 輸入失敗之stderr
 * @param {Number} [now=Date.now()] 輸入「現在」毫秒，供重置時刻之推定與上限
 * @returns {Object|null} 回傳{ until(重置時刻ISO字串，不可得為null), detail(判定依據之文字) }，非額度用盡回傳null
 * @example
 *
 * import claudeLimitHitOf from './src/claudeLimitHit.mjs'
 *
 * let line = JSON.stringify({ type: 'result', is_error: true, api_error: 'usage_limit_reached', result: 'You\'ve hit your weekly limit · resets 7am (Asia/Taipei)' })
 * console.log(claudeLimitHitOf(line, '', Date.UTC(2026, 11, 2, 19)))
 * // => { until: '2026-12-02T23:00:00.000Z', detail: 'You\'ve hit your weekly limit · resets 7am (Asia/Taipei)' }
 *
 * console.log(claudeLimitHitOf('Not logged in', '', Date.UTC(2026, 11, 2, 19)))
 * // => null
 *
 */
function claudeLimitHitOf(stdout, stderr = '', now = Date.now()) {
    let evs = eventsOf(stdout)
    let res = evs.filter((e) => e.type === 'result').pop()

    //末一則result事件之文字(非字串為'')
    let said = get(res, 'result', null)
    said = isestr(said) ? said : ''

    //①最後一則rate_limit_event
    let info = get(evs.filter((e) => e.type === 'rate_limit_event').pop(), 'rate_limit_info', null)
    if (get(info, 'status', null) === 'rejected' && get(info, 'isUsingOverage', null) !== true) {
        let type = get(info, 'rateLimitType', null)
        let until = untilOfSec(get(info, 'resetsAt', null), now)
        return {
            until: until !== null ? until : claudeLimitUntilOf(said, now),
            detail: `rate_limit_event status rejected${isestr(type) ? ` (${type})` : ''}`,
        }
    }

    //②③末一則result事件
    if (evs.length > 0) {
        if (get(res, 'is_error', null) !== true) {
            return null
        }
        let api = get(res, 'api_error', null)
        if (api === 'usage_limit_reached') {
            return { until: claudeLimitUntilOf(said, now), detail: said !== '' ? said : 'result is_error with api_error usage_limit_reached' }
        }
        return (api === null && PHRASE_RE.test(said)) ? { until: claudeLimitUntilOf(said, now), detail: said } : null
    }

    //④沒有任何頂層JSON事件: 全文比對, 取命中之列
    let hit = sep([stdout, stderr].filter(isestr).join('\n'), '\n').find((s) => PHRASE_RE.test(s))
    return hit === undefined ? null : { until: claudeLimitUntilOf(hit, now), detail: hit }
}


export default claudeLimitHitOf
