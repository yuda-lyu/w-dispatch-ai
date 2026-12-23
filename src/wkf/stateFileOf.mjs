import path from 'path'


// stateFileOf.mjs — 檔案型狀態(createFileStore、createUsageCounter)之寫入檔路徑判定(內部模組; 2026-12-23 da1472; 帳本R-TARGETOPT-1)
//
// file、dir、name決定寫到哪裡, 屬K3之例外: 給了而無效(非字串、空字串、含NUL)即拒, 不改寫到別處; undefined、null為未給。
// file與dir並給時以file為準, 但三鍵皆先判(無效者不因用不到而放行)。


/**
 * 由設定讀取器取得狀態檔路徑
 *
 * @param {String} fn 輸入函數名字串，作為錯誤訊息前綴
 * @param {Function} rd 輸入wsemi getOptReader之讀取器(readOwnOpt之src)
 * @param {String} dfName 輸入未給name時之檔名字串
 * @returns {String} 回傳檔案路徑字串；file、dir、name給了而無效，或file與dir皆未給時同步throw，訊息不含輸入值
 * @example
 *
 * import getOptReader from 'wsemi/src/getOptReader.mjs'
 * import stateFileOf from './src/wkf/stateFileOf.mjs'
 *
 * console.log(stateFileOf('demo', getOptReader('demo', { file: './state/a.json', dir: './other' }), 'df.json'))
 * // => ./state/a.json
 *
 * try {
 *     stateFileOf('demo', getOptReader('demo', { file: 123, dir: './state' }), 'df.json')
 * }
 * catch (err) {
 *     console.log(err.message)
 * }
 * // => demo: invalid opt.file: must be a non-empty string
 *
 */
function stateFileOf(fn, rd, dfName) {
    let file = null
    let dir = null
    let name = null
    try {
        file = rd.strictPath('file', null)
        dir = rd.strictPath('dir', null)
        name = rd.strictPath('name', dfName)
    }
    catch (err) {
        throw new Error(`${fn}: ${err.message}`)
    }
    if (file !== null) {
        return file
    }
    if (dir === null) {
        throw new Error(`${fn}: file or dir is required`)
    }
    return path.join(dir, name)
}


export default stateFileOf
