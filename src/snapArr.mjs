import isestr from 'wsemi/src/isestr.mjs'
import { REASON_UNREADABLE } from './callUserFn.mjs'


// snapArr.mjs — 呼叫端所給陣列之物化與字串元素之取用(內部模組; 2026-12-23 da1472; 帳本R-STRARR-1)
//
// 使用者: readKeyOpt.readKeys、readSafeOpt.readDirsOpt、probeAnthropicKeys(只用snapArr: 其逐元素回報無效者, 不濾除)。
// 陣列與否由使用者先判(不在此判): 各站之拒收訊息不同。


/**
 * 物化陣列(每個元素只讀一次；長度無效、超過上限、讀取拋錯者回錯誤訊息，訊息不含值)
 *
 * @param {Array} v 輸入陣列(須已判為陣列)
 * @param {String} name 輸入名稱字串，用於錯誤訊息
 * @param {Number} max 輸入元素數上限(巨大或稀疏陣列逐元素讀取會卡住事件迴圈)
 * @param {String} [overNote=''] 輸入超過上限時接於訊息後之說明字串，預設''
 * @returns {Object} 回傳物件，內含list(元素陣列，有錯誤時為空陣列)、err(錯誤訊息，無則空字串)
 * @example
 *
 * import snapArr from './src/snapArr.mjs'
 *
 * console.log(snapArr(['a', 1], 'keys', 10), snapArr(['a', 1], 'keys', 1))
 * // => { list: [ 'a', 1 ], err: '' } { list: [], err: 'keys has too many elements (more than 1)' }
 *
 */
function snapArr(v, name, max, overNote = '') {
    try {
        let n = v.length
        if (!Number.isInteger(n) || n < 0) { //陣列Proxy之length可讀出非整數／負數: 無法逐元素判定, 視為不可讀(不可當成空陣列)
            return { list: [], err: `${name} is not readable: length is not a valid array length` }
        }
        if (n > max) {
            return { list: [], err: `${name} has too many elements (more than ${max})${overNote}` }
        }
        return { list: Array.from({ length: n }, (_, i) => v[i]), err: '' }
    }
    catch {
        return { list: [], err: `${name} is not readable: ${REASON_UNREADABLE}` } //固定詞彙, 不轉述例外文字(元素之getter拋出之訊息可能夾帶金鑰; V20/K9)
    }
}


/**
 * 自陣列取出非空字串元素，並計數無效元素(undefined、null、''視為未給，不計)
 *
 * @param {Array} list 輸入已物化之陣列
 * @returns {Object} 回傳物件，內含strs(非空字串陣列)、nbad(無效元素個數)
 * @example
 *
 * import { pickStrs } from './src/snapArr.mjs'
 *
 * console.log(pickStrs(['a', '', null, 1]))
 * // => { strs: [ 'a' ], nbad: 1 }
 *
 */
function pickStrs(list) {
    return {
        strs: list.filter((v) => isestr(v)),
        nbad: list.filter((v) => !isestr(v) && v !== undefined && v !== null && v !== '').length,
    }
}


export default snapArr
export { pickStrs }
