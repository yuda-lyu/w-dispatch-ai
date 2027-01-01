// toAbsPath.mjs — 相對路徑於呼叫當時定案為絕對路徑(內部模組, 不由index匯出; 帳本R-LATEPATH-1, 2027-01-01)
//
// 【為何需要】相對路徑於使用當下才由系統解析: 收路徑之函數在等待(守門、版本探測、前一次嘗試、額度查詢等)之後才用原字串者,
//   使用端於其間切換工作目錄, 就會指到另一處之同名項目(在他處執行CLI、刪除他處之ref、覆寫他處之狀態檔)。
//   故於檢測之後、任何等待之前轉為絕對路徑, 其後只用該值; 回傳值與訊息維持使用端所給之原字串。
// 【轉法】已為完整路徑者原樣交回(不改分隔字元、不消去'..');
//   Windows之其餘者以path.resolve: 只給根或磁碟代號者(\a、C:a)亦須定案, 而系統本即依字面消去'..';
//   其他平台只接上工作目錄而不消去'..': 其前為目錄連結者, 系統由連結所指之處往上, 依字面消去會指到另一處(與改前由系統解析者相同)。
// 【呼叫端須先檢測】空字串經解析即為工作目錄, 會使無效輸入變成有效; 本函數對非字串與空字串原樣交回, 由其後之檢測處置。


import path from 'path'


//reFull, Windows之完整路徑: 磁碟代號加分隔字元, 或以兩個分隔字元起首(網路分享與\\?\)
let reFull = /^(?:[A-Za-z]:[\\/]|[\\/]{2})/


/**
 * 取呼叫當時之工作目錄；取不到(如posix之工作目錄已被刪除)回null，不拋錯
 *
 * @returns {String|null} 回傳工作目錄字串或null
 */
function cwdNow() {
    try {
        return process.cwd()
    }
    catch {
        return null
    }
}


/**
 * 將路徑字串轉為以指定基準解析之絕對路徑；已為完整路徑、非字串、空字串、基準無效者原樣交回，不拋錯
 *
 * @param {String} f 輸入路徑字串(須已檢測有效)
 * @param {String|null} [base=cwdNow()] 輸入基準資料夾之絕對路徑字串，預設為呼叫當時之工作目錄
 * @param {Object} [p=path] 輸入路徑模組，只供測試指定平台，預設為執行平台之path
 * @returns {String} 回傳絕對路徑字串
 */
function toAbsPath(f, base = cwdNow(), p = path) {
    if (typeof f !== 'string' || f === '' || typeof base !== 'string' || base === '') {
        return f
    }
    if (p.sep === '\\') {
        return reFull.test(f) ? f : p.resolve(base, f)
    }
    if (p.isAbsolute(f)) {
        return f
    }
    return base.endsWith('/') ? `${base}${f}` : `${base}/${f}`
}


export default toAbsPath
export { cwdNow }
