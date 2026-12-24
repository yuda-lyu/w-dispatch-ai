import stripVt from '../stripVt.mjs'


// extractJsonLoose.mjs — 從AI回覆文字中寬鬆抽取JSON(工作流層預設解析器, 可被注入覆寫; 帳本R-LOOSEJSON-1)
//
// 【為何需要】各家CLI的回覆常帶code fence、前後說明文字、終端控制序列(色碼、清行、游標移動等);
//   直接JSON.parse必炸。本函數做清理後以「括號配對」找出第一個完整
//   物件或陣列再解析。呼叫端若有更強的解析器(如含截斷搶救), 以opt.parse注入即可。
//
// 【code fence標記只在字串外略過】不預先刪去全文之標記: 字串值內者會一併消失, 回覆之值含程式碼片段時內容被改動而解析照樣成功, 呼叫端看不出來。
//   改於括號配對時判斷: 標記在字串外者不列入片段(一段JSON被切成數個圍欄時, 夾在其間者因而不妨礙解析), 在字串內者為值之一部分, 原樣保留。
//   字串內外自第一個開括號起追蹤, 故其前之說明文字含未配對之引號者不影響判斷。


//FENCE, code fence標記; FENCE_LANG, 緊接其後而一併略過之語言名(只認json, 其他語言名留在片段內即不合法)
let FENCE = '```'
let FENCE_LANG = 'json'


/**
 * 從文字中抽取第一個完整的JSON物件或陣列
 *
 * 特點：
 * 先去除終端控制序列(色碼、清行、游標移動、標題等)後嘗試整段解析(最常見情境之最快路徑)；
 * 整段非法時自第一個`{`或`[`起以括號配對(跳過字串與跳脫)取得第一個完整片段再解析；
 * 配對時略過字串外之code fence標記(三個反引號，與緊接其後之json)，故包在圍欄內、或一段JSON被切成數個圍欄者皆可取得；
 * 字串值內之code fence標記為內容之一部分，原樣保留；
 * 僅接受物件與陣列，純量(字串/數字/布林)回傳null；
 * 括號未閉合(輸出被截斷)或片段非法一律回傳null，不throw
 *
 * @param {String} text 輸入AI回覆文字字串
 * @returns {Object|Array|null} 回傳解析成功之物件或陣列，失敗回傳null
 * @example
 *
 * import extractJsonLoose from './src/wkf/extractJsonLoose.mjs'
 *
 * console.log(extractJsonLoose('{"a":1}'))
 * // => { a: 1 }
 *
 * console.log(extractJsonLoose('說明文字\n```json\n{"a":1}\n```\n後記'))
 * // => { a: 1 }
 *
 * console.log(extractJsonLoose('```json\n{"a":"用 ```js 包起"}\n```')) //值內之標記原樣保留
 * // => { a: '用 ```js 包起' }
 *
 * console.log(extractJsonLoose('{"a":1')) //截斷
 * // => null
 *
 * console.log(extractJsonLoose('純文字回覆'))
 * // => null
 *
 */
function extractJsonLoose(text) {

    //去終端控制序列: 不只去色碼——清行、游標移動等控制碼本身含「[」, 留下者會被下方之括號配對當成陣列起首, 其後之JSON整段遺失(見stripVt.mjs)
    let s = stripVt(text).trim()
    if (s === '') {
        return null
    }

    //整段直接解析(最常見情境, 最快路徑)
    try {
        let j = JSON.parse(s)
        if (j !== null && typeof j === 'object') {
            return j
        }
    }
    catch (e) { /* 進入括號配對路徑 */ }

    //括號配對: 自第一個{或[起, 逐字元追蹤深度(跳過字串與跳脫), 取得第一個完整片段
    let start = -1
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '{' || s[i] === '[') {
            start = i
            break
        }
    }
    if (start < 0) {
        return null
    }
    let frag = '' //已確定列入片段之文字(字串外之code fence標記不列入)
    let from = start //尚未列入frag之起點
    let depth = 0
    let inStr = false
    let esc = false
    for (let i = start; i < s.length; i++) {
        let c = s[i]
        if (inStr) {
            if (esc) {
                esc = false
            }
            else if (c === '\\') {
                esc = true
            }
            else if (c === '"') {
                inStr = false
            }
            continue
        }
        if (c === '"') {
            inStr = true
        }
        else if (s.startsWith(FENCE, i)) {
            //字串外之code fence標記: 不列入片段(見檔頭)
            frag += s.slice(from, i)
            from = i + FENCE.length
            if (s.startsWith(FENCE_LANG, from)) {
                from += FENCE_LANG.length
            }
            i = from - 1
        }
        else if (c === '{' || c === '[') {
            depth++
        }
        else if (c === '}' || c === ']') {
            depth--
            if (depth === 0) {
                try {
                    let j = JSON.parse(frag + s.slice(from, i + 1))
                    if (j !== null && typeof j === 'object') {
                        return j
                    }
                }
                catch (e) { /* 片段仍非法, 視為失敗 */ }
                return null
            }
        }
    }
    return null //括號未閉合(輸出被截斷)
}


export default extractJsonLoose
