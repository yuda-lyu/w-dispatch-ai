import isstr from 'wsemi/src/isstr.mjs'


// createTail.mjs — 保留子進程輸出尾段之記錄器(內部模組; dispatchClaude與dispatchCodex共用; 2026-12-23 排程第1488項由dispatchClaude.mjs移出)
//
// execCli失敗結果之stdout只留前500字元, 事件流之錯誤事件在尾端會被截掉, 故另錄尾段供失敗分類與額度用盡判定(不外送)。


//保留之最大字元數(stdout、stderr)
let TAP_STDOUT_CHARS = 65536
let TAP_STDERR_CHARS = 16384


/**
 * 建立保留輸出尾段之記錄器(僅供失敗分類，不外送)
 *
 * @param {Number} cap 輸入保留之最大字元數
 * @returns {Object} 回傳物件，內含push(接收一塊輸出)、text(取目前保留之尾段)與reset(清空)
 * @example
 *
 * import createTail from './src/createTail.mjs'
 *
 * let t = createTail(3)
 * t.push('ab')
 * t.push('cd')
 * console.log(t.text())
 * // => 'bcd'
 *
 */
function createTail(cap) {
    let s = ''
    return {
        push: (chunk) => {
            if (isstr(chunk) && chunk !== '') {
                s += chunk
                if (s.length > cap) {
                    s = s.slice(s.length - cap)
                }
            }
        },
        text: () => s,
        reset: () => {
            s = ''
        },
    }
}


export default createTail
export { TAP_STDOUT_CHARS, TAP_STDERR_CHARS }
