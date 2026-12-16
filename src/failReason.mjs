import isestr from 'wsemi/src/isestr.mjs'


// failReason.mjs — execCli(wsemi 1.9.114起)失敗結果之機器可判讀欄位failReason之讀取與「逾時類」判定(單一來源; 2026-12-15 da1221第2項)
//
// 【為何需要】CLI類結果(wsemi execCli之失敗結果)原本只能靠error文字分類(`TIMEOUT`開頭、含`ENOENT`):文字是人讀之訊息, 會被診斷尾段、遮蔽、重整函數或日後之措辭改變影響,
//   錯誤文字恰含該字樣而實際非該類者(離開碼非零之輸出文字含ENOENT、重整函數改寫之error)會被誤判。wsemi 1.9.114起失敗結果帶failReason(固定詞彙, 供程式分流而不解析error文字)
//   與errorCode(未能啟動時之作業系統／node錯誤碼), 本套件之CLI類分類改依結構化欄位; api類結果(REST轉接器, 無failReason)與合成之失敗結果照舊依error文字與errorType。
// 【詞彙(wsemi execCli之JSDoc; 成功結果不帶)】'error'子進程未能啟動(另帶errorCode如'ENOENT'、'EPERM', 取不到時不帶) | 'params'輸入無效而未啟動 | 'timeout'逾時而樹殺後收到close |
//   'stuck'逾時而樹殺後3秒仍未結束 | 'exit'非零離開碼 | 'signal'被訊號終止 | 'validate'離開碼0而驗證失敗 | 'truncated'離開碼0而輸出被丟棄且failOnTruncated為true。
// 【errorCode不參與分類】'spawn'(子進程未能啟動)之判定與錯誤碼種類無關(列舉必漏, 見getErrorType.mjs檔頭),故只讀failReason; errorCode隨結果原樣交給呼叫端(診斷用)。
// 【只讀自有屬性】結果物件之failReason以自有屬性讀取(繼承鍵不採用, 同dspec輸入參數之檢測機制V4); 讀取拋錯(getter拋錯、已撤銷之Proxy)視為無。


//failReason之逾時類詞彙
let TIMEOUT_REASONS = ['timeout', 'stuck']


/**
 * 取execCli失敗結果之failReason(自有屬性, 非空字串)；無者(成功結果、api類結果、合成結果、讀取拋錯)回null
 *
 * @param {*} r 輸入結果物件
 * @returns {String|null} 回傳failReason字串，無則null
 * @example
 *
 * import { failReasonOf } from './src/failReason.mjs'
 *
 * console.log(failReasonOf({ ok: false, failReason: 'timeout', error: 'TIMEOUT after 5s' }))
 * // => 'timeout'
 *
 * console.log(failReasonOf({ ok: false, error: 'FETCH_ERROR: x' }))
 * // => null
 *
 */
function failReasonOf(r) {
    try {
        if (r === null || typeof r !== 'object' || !Object.prototype.hasOwnProperty.call(r, 'failReason')) {
            return null
        }
        let v = r.failReason
        return isestr(v) ? v : null
    }
    catch {
        return null
    }
}


/**
 * 判斷失敗結果是否為逾時類：有failReason者依結構化欄位('timeout'、'stuck')，不比對error文字；無failReason者(api類、合成結果)照舊以error以`TIMEOUT`開頭判定
 *
 * @param {*} r 輸入失敗結果物件(只看failReason與error欄位，不看ok，由呼叫端先排除成功結果；非物件回false)
 * @returns {Boolean} 回傳是否逾時類之布林值
 * @example
 *
 * import { isTimeoutFail } from './src/failReason.mjs'
 *
 * console.log(isTimeoutFail({ ok: false, failReason: 'exit', code: 1, error: 'TIMEOUT-handler crashed' }))
 * // => false (有failReason: 非逾時)
 *
 * console.log(isTimeoutFail({ ok: false, error: 'TIMEOUT after 10s' }))
 * // => true (無failReason: 照舊依error文字)
 *
 */
function isTimeoutFail(r) {
    try {
        if (r === null || typeof r !== 'object') {
            return false
        }
        let fr = failReasonOf(r)
        if (fr !== null) {
            return TIMEOUT_REASONS.includes(fr)
        }
        let e = r.error
        return isestr(e) && e.indexOf('TIMEOUT') === 0
    }
    catch {
        return false
    }
}


export { failReasonOf, isTimeoutFail, TIMEOUT_REASONS }
