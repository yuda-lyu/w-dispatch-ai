import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import sep from 'wsemi/src/sep.mjs'


// parseJsonLines.mjs — 逐行解析CLI之JSON事件流之單一來源(內部模組; 2026-12-23 da1472; 帳本R-JSONLINES-1)
//
// 使用者: failureKind(collectCliEvidence)、claudeLimitHit、codexLimitHit與parseCodexEvents、parseAgyStream用parseJsonLines(只要物件);
//   parseOpencodeEvents須保留非事件行之原文, 逐行用parseJsonLine。


/**
 * 解析單一行文字為JSON物件
 *
 * @param {String} s 輸入單行文字(不修剪)
 * @returns {Object|null} 回傳物件；不是JSON或不是物件(陣列、數字、字串等)回null
 * @example
 *
 * import { parseJsonLine } from './src/parseJsonLines.mjs'
 *
 * console.log(parseJsonLine('{"a":1}'), parseJsonLine('[1]'), parseJsonLine('x'))
 * // => { a: 1 } null null
 *
 */
function parseJsonLine(s) {
    try {
        let o = JSON.parse(s)
        return isobj(o) ? o : null
    }
    catch {
        return null
    }
}


/**
 * 逐行解析文字，依序取出各行之JSON物件(行首尾空白與空行略過；不是以{開頭或不可解析為物件之行略過)
 *
 * @param {String} text 輸入文字(非字串視為空)
 * @returns {Array} 回傳物件陣列
 * @example
 *
 * import parseJsonLines from './src/parseJsonLines.mjs'
 *
 * console.log(parseJsonLines('{"a":1}\r\nplain\n[1]\n{"b":2}'))
 * // => [ { a: 1 }, { b: 2 } ]
 *
 */
function parseJsonLines(text) {
    if (!isestr(text)) {
        return []
    }
    return sep(text, '\n').filter((s) => s[0] === '{').map(parseJsonLine).filter((o) => o !== null)
}


export default parseJsonLines
export { parseJsonLine }
