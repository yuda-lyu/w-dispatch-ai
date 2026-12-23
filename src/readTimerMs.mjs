import { quietReader } from './readOwnOpt.mjs'
import { TIMER_RULE } from './castTimerMs.mjs'


// readTimerMs.mjs — 自設定物件讀計時毫秒之鍵(timeoutMs類)之單一來源(內部模組; 2026-12-23 da1472; 帳本R-TIMEOUT-1)
//
// 讀取交wsemi getOptReader之rd.int, 判定與castTimerMs同一規則(TIMER_RULE); 值不在設定物件之鍵上者(內部結果值、條目自帶之值)才用castTimerMs。
// 已有帶名稱之讀取器者(goQuotaGate、subQuotaGate)直接以該讀取器之rd.int(鍵, 預設, TIMER_RULE)讀, 令opt.debug之提示帶完整路徑。


/**
 * 自設定物件讀計時毫秒：有效(1～2147483647之整數或其十進位數字字串)回該數值，未給或無效回預設值，不夾上限、不提示
 *
 * @param {Object} values 輸入自有屬性快照(readOwnOpt之o、mergeOwn之結果等)，只讀其自有可列舉鍵
 * @param {String} key 輸入鍵名字串
 * @param {*} df 輸入未給或無效時之預設值(可為null代表未給)
 * @returns {Number|*} 回傳整數毫秒或df
 * @example
 *
 * import readTimerMs from './src/readTimerMs.mjs'
 *
 * console.log(readTimerMs({ timeoutMs: '5000' }, 'timeoutMs', 300000), readTimerMs({ timeoutMs: Infinity }, 'timeoutMs', 300000), readTimerMs({}, 'timeoutMs', null))
 * // => 5000 300000 null
 *
 */
function readTimerMs(values, key, df) {
    return quietReader(values).int(key, df, TIMER_RULE)
}


export default readTimerMs
