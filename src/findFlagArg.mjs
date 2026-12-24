import getCliArgs from './getCliArgs.mjs'


// findFlagArg.mjs — 於extraArgs中找指定名稱之旗標(內部模組; dispatchAntigravity與claudeArgs共用之單一來源)


//FLAG_NAME_RE, 自命令列字串取旗標名(單雙橫線皆可, `=值`寫法亦認)
let FLAG_NAME_RE = /^--?([^=\s]+)(?:=|$)/


/**
 * 找出extraArgs中旗標名在指定清單內之旗標(不分單雙橫線與`=值`寫法)
 *
 * @param {Array} extraArgs 輸入呼叫端額外命令列旗標，非陣列視為無
 * @param {Array} names 輸入旗標名字串陣列(不含橫線；大小寫須相符)
 * @returns {String} 回傳第一個命中之原字串，無命中為''(原字串為輸入內容，可能含機密值，不得寫入訊息)
 * @example
 *
 * import findFlagArg from './src/findFlagArg.mjs'
 *
 * console.log(findFlagArg(['--verbose', '--settings={}'], ['settings']))
 * // => '--settings={}'
 *
 * console.log(findFlagArg(['--setting-sources', 'user'], ['settings']))
 * // => ''
 *
 */
function findFlagArg(extraArgs, names) {
    for (let s of getCliArgs(extraArgs)) {
        let m = FLAG_NAME_RE.exec(s)
        if (m && names.includes(m[1])) {
            return s
        }
    }
    return ''
}


export default findFlagArg
