import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import delay from 'wsemi/src/delay.mjs'
import fsReadJson from 'wsemi/src/fsReadJson.mjs'


// readStateJson.mjs — 跨行程狀態檔(createFileStore、createUsageCounter)之讀檔(內部模組; 帳本R-STATEREAD-1)
//
// 【為何分三類】狀態檔讀出後會整份寫回。把「暫時讀不到」(被他行程占用、權限)當成「沒有資料」, 下一次寫入即以空內容蓋掉原檔, 冷卻、游標與多日用量遺失而無訊息。
//   沒有資料: 檔案不存在(ENOENT)、上層路徑是檔案(ENOTDIR) → 空物件, readable為true。
//   內容毀損: 讀得到而不是合法JSON, 或不是物件 → 空物件, readable為true(下一次寫入會取代)。
//   讀不到: 其餘一切讀取失敗(EBUSY、EPERM、EACCES、EISDIR、UNKNOWN、沒有錯誤碼者等) → readable為false, 使用端不得以之寫檔。
// 【重試】讀不到者先同步短暫等待再讀(wsemi delay之useSync, 不占CPU), 等待合計不超過約100毫秒; 仍讀不到才回readable為false。


//NO_DATA_CODES, 代表「沒有資料」之錯誤碼
let NO_DATA_CODES = ['ENOENT', 'ENOTDIR']


//WAITS, 每次重試前之等待毫秒; Windows之等待以約15.6毫秒為單位進位, 名目合計60毫秒者實測最短約76毫秒, 整機忙碌時可達數百毫秒
let WAITS = [10, 20, 30]


/**
 * 讀取狀態檔，並分辨「沒有資料」與「讀不到」(不拋錯)
 *
 * @param {String} file 輸入檔案路徑字串
 * @returns {Object} 回傳物件，內含readable(布林值，讀不到者為false，不得當成沒有資料)與state(物件，沒有資料、內容毀損、讀不到者皆為空物件)
 * @example
 *
 * import readStateJson from './src/wkf/readStateJson.mjs'
 *
 * console.log(readStateJson('./state/not-exist.json'))
 * // => { readable: true, state: {} }
 *
 */
function readStateJson(file) {
    for (let i = 0; ; i++) {
        let r = fsReadJson(file)
        let err = get(r, 'error', undefined)
        if (err === undefined) {
            let j = get(r, 'success', null)
            return { readable: true, state: isobj(j) ? j : {} }
        }
        if (err instanceof SyntaxError || NO_DATA_CODES.includes(get(err, 'code', ''))) { //SyntaxError: fsReadJson之解析失敗(已讀到內容)
            return { readable: true, state: {} }
        }
        if (i >= WAITS.length) {
            return { readable: false, state: {} }
        }
        try {
            delay(WAITS[i], { useSync: true })
        }
        catch {
            return { readable: false, state: {} } //執行環境不能同步等待, 不重試
        }
    }
}


export { NO_DATA_CODES }
export default readStateJson
