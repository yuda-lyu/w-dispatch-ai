// isoOfMs.mjs — 毫秒時刻轉ISO字串, 超出可表示範圍回空字串(不拋錯)(內部模組; 2026-12-04排程第896項H5)
//
// 【為何獨立成檔】額度資料之時刻值出自供應商回應或本機憑證檔, 可能為任意數值; ECMAScript之Date只能表示±8.64e15毫秒,
//   逾此範圍(或非有限數)者`new Date(ms).toISOString()`拋RangeError, 而查詢額度之函數文件載明不reject。
//   toQuotaWindow與getQuotaClaude皆須同一判定, 故抽出。


//時刻之上界: ECMAScript Date可表示之範圍(毫秒)
let TIME_MS_MAX = 8.64e15


/**
 * 毫秒時刻轉ISO字串
 *
 * @param {Number} ms 輸入自1970-01-01起之毫秒時刻
 * @returns {String} 回傳ISO字串，非有限數或超出Date可表示範圍(±8.64e15)回傳空字串
 * @example
 *
 * import isoOfMs from './src/quota/isoOfMs.mjs'
 *
 * console.log(isoOfMs(0))
 * // => 1970-01-01T00:00:00.000Z
 *
 * console.log(isoOfMs(1e16))
 * // => (空字串)
 *
 */
function isoOfMs(ms) {
    return Math.abs(ms) <= TIME_MS_MAX ? new Date(ms).toISOString() : ''
}


export default isoOfMs
