import { stripVTControlCharacters } from 'node:util'


// stripVt.mjs — 去除文字中之終端控制序列(內部模組; 單一來源; 帳本R-VT-1)
//   stripVt: extractJsonLoose、opencodeDeny、parseOpencodeEvents、filterOpencodeFree用; stripVtLine: 逐行之診斷文字用(failureDiag之尾段、opencodeLimit之日誌列)。
//
// 【為何不只去色碼】終端機輸出除色碼(ESC[…m)外另有游標移動、清行、顯隱游標、標題等控制序列。序列本身含「[」, 留下者會被當成JSON陣列之起首,
//   或使行首比對失敗。故改用node內建之util.stripVTControlCharacters。
//
// 【為何先以U+009B切段】內建函數亦把單一字元之C1起始符U+009B當成序列起首, 連同其後之英數字一起刪除; 而JSON字串值內可合法含該字元
//   (其後之「2026」即遺失)。該字元本身不含「[」、留下不礙取段, 故逐段處理後原樣接回: 只去ESC起頭者。
//
// 【已知限制(內建函數之行為, 不另補)】
//   ①不認得少數序列: 無參數或只帶中介字元之`ESC[!p`、`ESC[ q`、`ESC[X`、`ESC[d`、`ESC[@`留在原處(帶參數之`ESC[2X`則去掉`ESC[2`而留下字母);
//   ②未終止之標題序列(`ESC]0;…`)會一直去到其後第一個BEL或ST, 其間之文字一併遺失;
//   ③`ESC[1,2]`被當成序列之開頭而失去陣列起首(留下`,2]`)。


//C1, 單一字元之控制序列起始符(CSI), 只用於切段(見檔頭)
let C1 = '\u009b'

//ESC, 控制序列之起始字元
let ESC = '\u001b'

//RE_CSI, ESC[起頭且參數不含冒號之控制序列(刻意比對控制字元ESC), 供stripVtLine
// eslint-disable-next-line no-control-regex
let RE_CSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g


//stripSeg, 對不含U+009B之一段套用內建函數, 耗時與長度成正比。
//內建函數遇標題序列(ESC])時往後找終止符(BEL、ESC\、U+009C), 找不到就一路掃到結尾; 沒有終止符之標題序列有n個時即掃n次(實測400 KB約18秒, 且為同步)。
//最後一個終止符之後不可能再有「有終止者」之標題序列, 而其他序列不跨越下一個ESC, 故該處之後以ESC切開逐一處理, 結果與整段處理相同。
function stripSeg(s) {
    if (!s.includes(ESC)) {
        return s
    }
    let st = s.lastIndexOf(`${ESC}\\`)
    let end = Math.max(s.lastIndexOf('\u0007'), s.lastIndexOf('\u009c'), st < 0 ? -1 : st + 1) + 1
    let [plain, ...seqs] = s.slice(end).split(ESC)
    return stripVTControlCharacters(s.slice(0, end)) + plain + seqs.map((p) => stripVTControlCharacters(ESC + p)).join('')
}


/**
 * 去除文字中以ESC起頭之終端控制序列(色碼、游標移動、清行、標題等)，其餘文字逐字不變
 *
 * @param {*} text 輸入文字(非字串以String轉；undefined、null視為空字串)
 * @returns {String} 回傳去除後之字串
 * @example
 *
 * import stripVt from './src/stripVt.mjs'
 *
 * console.log(stripVt('\u001b[2K\u001b[31m{"a":1}\u001b[0m'))
 * // => {"a":1}
 *
 */
function stripVt(text) {
    return String(text ?? '').split(C1).map(stripSeg).join(C1)
}


/**
 * 去除單行診斷文字(日誌列、錯誤輸出之一行)內之終端控制序列
 *
 * 先去合於`ESC[參數 中介字元 終止字元`者(含stripVt不認得之`ESC[!p`、`ESC[ q`等)，再以stripVt去其餘(標題與連結、冒號參數之色碼、字元集切換)。
 * 逐行使用：未終止之標題序列會去到其後之終止符，整份文字一次處理者會吃掉其間各行。
 * 要取JSON者用stripVt：本函數會把緊接於ESC之`[1,2]`前段當成序列去除
 *
 * @param {String} line 輸入單行文字
 * @returns {String} 回傳去除後之字串
 * @example
 *
 * import { stripVtLine } from './src/stripVt.mjs'
 *
 * console.log(stripVtLine('\u001b]0;title\u0007\u001b[38:2::255:0:0mlevel=ERROR\u001b(B\u001b[!p'))
 * // => level=ERROR
 *
 */
function stripVtLine(line) {
    return stripVt(String(line ?? '').replace(RE_CSI, ''))
}


export default stripVt
export { stripVtLine }
