import setOwnKey from 'wsemi/src/setOwnKey.mjs'


// mergeHeaders.mjs — 請求標頭之合併(內部模組; REST三家與Anthropic轉接器共用; 2026-12-23 da1472 G3)
//
// 【為何】標頭名不分大小寫, 而物件鍵分大小寫: 同名而大小寫不同之兩鍵交fetch時被併成一個逗號串
//   (例: 呼叫端給authorization而本層另加Authorization, 送出「Bearer X, Bearer <key>」), 與文件「同名鍵覆寫」不符。


/**
 * 由左而右合併標頭物件：同名(不分大小寫)者後者取代前者，值原樣保留
 *
 * @param {...Object} srcs 輸入標頭物件，優先者在後，只取自有可列舉鍵
 * @returns {Object} 回傳合併後之標頭物件(同名鍵只留一個，鍵名之大小寫依後者)
 * @example
 *
 * import mergeHeaders from './src/mergeHeaders.mjs'
 *
 * console.log(mergeHeaders({ 'Content-Type': 'a', 'X-A': '1' }, { 'content-type': 'b' }))
 * // => { 'X-A': '1', 'content-type': 'b' }
 *
 */
function mergeHeaders(...srcs) {
    let named = new Map()
    for (let src of srcs) {
        for (let k of Object.keys(src)) {
            named.set(k.toLowerCase(), [k, src[k]])
        }
    }
    let o = {}
    for (let [k, v] of named.values()) {
        setOwnKey(o, k, v)
    }
    return o
}


export default mergeHeaders
