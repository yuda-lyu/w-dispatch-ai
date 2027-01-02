import fsWriteTextAtomic from 'wsemi/src/fsWriteTextAtomic.mjs'


// writeStateJson.mjs — 跨行程狀態檔(createFileStore、createUsageCounter)之寫檔(內部模組; 2026-12-23 da1472 DA26; 帳本R-STATEFILE-1)
//
// 【為何原子寫入】就地覆寫時, 他行程可能讀到寫了一半之JSON而當成空狀態, 其後寫回即把冷卻與計次歸零; 改為同夾暫存檔寫完再改名就位。
// 【格式】與修前wsemi fsWriteJson之useFormat:true逐位元相同(2格縮排、檔尾無換行), 舊檔照讀。
// 【連結】檔案為符號連結者寫到其指向之檔, 連結本身保留; 指向尚不存在者於該處建立(followLink)。連結循環或指向資料夾者回error。


/**
 * 以原子寫入將狀態物件寫成JSON檔(不拋錯)
 *
 * @param {String} file 輸入檔案路徑字串(上層資料夾不存在時自動建立)
 * @param {Object} state 輸入狀態物件
 * @returns {Object} 回傳結果物件，成功為{ success }，失敗(含無法序列化)為{ error }
 * @example
 *
 * import writeStateJson from './src/wkf/writeStateJson.mjs'
 *
 * console.log(writeStateJson('./state/ai-cursor.json', { cursor: 1 }))
 * // => { success: './state/ai-cursor.json' }
 *
 */
function writeStateJson(file, state) {
    try {
        return fsWriteTextAtomic(file, JSON.stringify(state, null, 2), { followLink: true })
    }
    catch (err) {
        return { error: err }
    }
}


export default writeStateJson
