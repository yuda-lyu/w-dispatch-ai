import getOptReader from 'wsemi/src/getOptReader.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import { errMsg } from './callUserFn.mjs'


// readOwnOpt.mjs — 對外入口之opt快照: 只讀一般物件之自有屬性、每鍵一次(內部模組; 2026-12-04排程第896項D23; 帳本R-OWNOPT-1; 2026-12-13排程第911項擴及全部派工入口與原始值、陣列)
//
// 【為何需要】對外入口(額度查詢、目錄展開、檔案型store、驗證器工廠、免費條目過濾、各家派工)原以lodash get逐鍵讀opt, 會讀到原型鏈上之鍵、同一鍵可能讀多次。
//   dspec〈輸入參數之檢測機制〉V4/V11: opt須為一般物件、只讀自有屬性、同一函數單一讀法。判定與讀取交wsemi getOptReader。
// 【為何不靜默忽略】這些入口之opt含安全、寫入目標與憑證去向之鍵(env、exe、cwd、key、baseURL、homeDir、usageUrl、file、dir等): 非一般物件(原始值、陣列、類別實例、Object.create之物件、Map)
//   若視為未給, 會改用預設帳號／預設端點而不自知, 故回錯誤訊息由呼叫端以其失敗通道回報(rd.strict之判準; 訊息不回顯該值)。
//   只有undefined、null為未給(V4); 2026-12-13起原始值(字串、數字、布林)與陣列亦拒收(修前視為{})。唯makeArrayCoverageValidator之鍵不涉安全而留寬鬆(options.lenient, 帳本R-OWNOPT-1之例外)。
//【鍵層(V4)】嚴格鍵(未列於general者)讀取拋錯即回錯誤; general列名之一般鍵(只影響逾時、識別字串與回呼之類)讀取拋錯視為未給、由呼叫端取預設。新增鍵時預設為嚴格。
//【全部自有鍵模式(options.all)】派工入口會把未列名之鍵原樣轉傳execCli(onStdout、maxBuffer、spawnGate等), 故除keys外另取opt之全部自有可列舉字串鍵(Object.keys), 一律為嚴格鍵(讀取拋錯即回錯誤;
//   修前該類getter拋錯使async函數reject); 快照為無原型物件, 其後lodash get與omit只見自有鍵。Symbol鍵與不可列舉鍵不取。


//以Array.isArray判陣列(不用內部標籤: 偽造Symbol.toStringTag為'Array'之一般物件不是陣列, 不得丟棄其設定); 已撤銷之Proxy拋錯者回false, 交下方判為不可讀
let isRealArray = (v) => {
    try {
        return Array.isArray(v)
    }
    catch {
        return false
    }
}


/**
 * 取opt之自有屬性快照
 *
 * @param {String} tag 輸入來源標籤字串
 * @param {*} opt 輸入呼叫端之設定物件(undefined、null為未給; 其餘須為一般物件)
 * @param {Array} keys 輸入本函數會讀取之鍵名字串陣列
 * @param {Array} [general=[]] 輸入keys之中屬一般鍵者之字串陣列(讀取拋錯時視為未給)，其餘為嚴格鍵，預設[]
 * @param {Object} [options={}] 輸入選項物件，預設{}。options.all為true時另取opt之全部自有可列舉字串鍵(皆為嚴格鍵，general列名者除外)，且opt非一般物件即回錯誤(不論keys);options.lenient為true時原始值與陣列視為未給(舊行為，只給鍵不涉安全之入口)
 * @returns {Object} 回傳物件，內含o(無原型物件，只含有值(非undefined)之自有鍵)、err(opt給了而非一般物件、opt讀取拋錯、或任一嚴格鍵讀取拋錯時之訊息；否則空字串)與bad(''、'invalid'為opt非一般物件、'unreadable'為opt或嚴格鍵讀取拋錯)
 * @example
 *
 * import readOwnOpt from './src/readOwnOpt.mjs'
 *
 * console.log(readOwnOpt('demo', { a: 1 }, ['a', 'b']))
 * // => { o: [Object: null prototype] { a: 1 }, err: '', bad: '' }
 *
 * console.log(readOwnOpt('demo', Object.create({ a: 1 }), ['a']).err)
 * // => 'invalid opt: must be a readable object'
 *
 * console.log(readOwnOpt('demo', 'abc', ['a']).err)
 * // => 'invalid opt: must be a readable object'
 *
 * console.log(readOwnOpt('demo', { x: 1 }, ['a'], [], { all: true }).o)
 * // => [Object: null prototype] { x: 1 }
 *
 */
function readOwnOpt(tag, opt, keys, general = [], options = {}) {
    let all = options.all === true
    let lenient = options.lenient === true

    //undefined、null為未給(V4); lenient時原始值與陣列亦視為未給(只留給不涉安全之入口)
    if (opt === undefined || opt === null) {
        return { o: Object.create(null), err: '', bad: '' }
    }
    if (lenient && ((!isfun(opt) && typeof opt !== 'object') || isRealArray(opt))) {
        return { o: Object.create(null), err: '', bad: '' }
    }

    let rd = getOptReader(tag, opt)
    let o = Object.create(null) //無原型: 其後以lodash get讀快照時, 不讀到Object.prototype之鍵
    try {
        let list = keys

        //全部自有鍵模式: opt非一般物件即回錯誤(不論keys內有無嚴格鍵); 一般物件另取其全部自有可列舉字串鍵(列舉拋錯者如ownKeys陷阱拋錯之Proxy, 視為不可讀)
        if (all) {
            if (rd.opt !== 'object') {
                rd.strict(keys.length > 0 ? keys[0] : 'opt', undefined, () => true, 'readable') //非一般物件即拋(訊息同wsemi, 不回顯其值)
            }
            let own = null
            try {
                own = Object.keys(opt)
            }
            catch {
                own = null
            }
            if (own === null) {
                throw new Error('invalid opt: must be a readable object') //固定訊息(不轉述陷阱拋出之文字)
            }
            list = [...new Set([...keys, ...own])]
        }
        for (let k of list) {
            if (!general.includes(k)) {
                rd.strict(k, undefined, () => true, 'readable') //opt非一般物件或該鍵讀取拋錯即拋
            }
            let v = rd.read(k) //讀取拋錯者回undefined(一般鍵取預設)
            if (v !== undefined) {
                o[k] = v
            }
        }
    }
    catch (err) {
        return { o: Object.create(null), err: errMsg(err), bad: rd.opt === 'invalid' ? 'invalid' : 'unreadable' }
    }
    return { o, err: '', bad: '' }
}


export default readOwnOpt
