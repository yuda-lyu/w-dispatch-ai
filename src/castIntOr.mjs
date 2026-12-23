import iseint from 'wsemi/src/iseint.mjs'
import isstr from 'wsemi/src/isstr.mjs'


// castIntOr.mjs — 不是設定鍵之整數純量之正規化(單一份; 2026-12-22 rd1458: 併原castPintOr與castCountOr, 二者只差iseint之選項; 帳本R-COUNT-1、R-TIMEOUT-1)
//
// 【適用】兩來源minAttemptMs取大(gateHints)、模型之輸出token上限(outputTokenMax)、用量累加量(createUsageCounter之bump)、逐欄字數上限(makeArrayCoverageValidator之maxLengths各欄)。
// 【不適用】讀設定鍵(opt、其快照、內部提示物件之鍵)一律用wsemi getOptReader之rd.int(readOwnOpt.mjs之quietReader, 或該函數自有之讀取器), 不用本函數
//   (使用者2026-12-22: rd.int能做到之事不再以自寫函數重複); 計時毫秒(timeoutMs)見castTimerMs; 索引類(游標)與時間戳以iseint之index／timestamp用途就地判定。
// 【規則】iseint(v, spec)為真才採用, 回Number(trim後之值)(K4: 檢測之值即使用之值); 其餘一律回df(K3: 非預期之值視為未給), 不夾上限、不報錯。
//   spec即iseint之選項: { min: 1 }為正整數(安全整數), { use: 'count', min }為次數類(min至4294967295)。
// 【為何不用舊判定(isp0int／ispint／isint通過後cint)】舊判定為數學定義之「是否整數」: Infinity為真且cint得1.7976931348623157e308(次數類即近乎無限重試, 外審terra #4)、
//   '0x10'為真且得16、超過4294967295者原樣通過。帳本G17: opt之數值以ise*判定「可計算」, 不以is*通過後cint。


/**
 * 整數純量之正規化：依iseint之範圍設定判定，有效(整數或其十進位數字字串)回該數值，其餘回預設值
 *
 * @param {*} v 輸入待正規化之值
 * @param {*} df 輸入無效時之預設值(可為null)
 * @param {Object} spec 輸入iseint之範圍設定物件，例如{ min: 1 }或{ use: 'count', min: 0 }
 * @returns {Number|*} 回傳有效時之整數，v無效時回傳df
 * @example
 *
 * import castIntOr from './src/castIntOr.mjs'
 *
 * console.log(castIntOr(5000, null, { min: 1 }), castIntOr(' 2 ', 0, { use: 'count', min: 0 }), castIntOr(0, 14, { use: 'count', min: 1 }))
 * // => 5000 2 14
 *
 * console.log(castIntOr(Infinity, 0, { use: 'count', min: 0 }), castIntOr('0x2', 0, { min: 1 }), castIntOr(4294967296, 0, { use: 'count' }), castIntOr(1.5, 0, { min: 1 }))
 * // => 0 0 0 0
 *
 */
function castIntOr(v, df, spec) {
    if (!iseint(v, spec)) {
        return df
    }
    return Number(isstr(v) ? v.trim() : v)
}


export default castIntOr
