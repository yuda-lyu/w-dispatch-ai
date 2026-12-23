import getOptReader from 'wsemi/src/getOptReader.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import castTimerMs from './castTimerMs.mjs'
import { errMsg } from './callUserFn.mjs'
import { omitOwn } from './ownObj.mjs'


// readOwnOpt.mjs — 對外入口之opt快照: 只讀一般物件之自有屬性、每鍵一次(內部模組; 2026-12-04排程第896項D23; 帳本R-OWNOPT-1; 2026-12-13排程第911項擴及全部派工入口與原始值、陣列)
//
// 【為何需要】對外入口(額度查詢、目錄展開、檔案型store、驗證器工廠、免費條目過濾、各家派工)原以lodash get逐鍵讀opt, 會讀到原型鏈上之鍵、同一鍵可能讀多次。
//   dspec〈輸入參數之檢測機制〉V4/V11: opt須為一般物件、只讀自有屬性、同一函數單一讀法。判定與讀取交wsemi getOptReader。
// 【為何不靜默忽略】這些入口之opt含安全、寫入目標與憑證去向之鍵(env、exe、cwd、key、baseURL、homeDir、usageUrl、file、dir等): 非一般物件(原始值、陣列、類別實例、Object.create之物件、Map)
//   若視為未給, 會改用預設帳號／預設端點而不自知, 故回錯誤訊息由呼叫端以其失敗通道回報(rd.strict之判準; 訊息不回顯該值)。
//   只有undefined、null為未給(V4); 2026-12-13起原始值(字串、數字、布林)與陣列亦拒收(修前視為{})。唯makeArrayCoverageValidator之鍵不涉安全而留寬鬆(options.lenient, 帳本R-OWNOPT-1之例外)。
//【鍵層(V4)】嚴格鍵(未列於general者)讀取拋錯即回錯誤; general列名之一般鍵(只影響逾時、識別字串與回呼之類)讀取拋錯視為未給、由呼叫端取預設。新增鍵時預設為嚴格。
//   keys與general之差異(2026-12-15 da1221第8項①): 只列於keys者為嚴格鍵——讀取拋錯即回錯誤, 且不走opt.debug之除錯提示(嚴格鍵給了而無效由下游入口自行拒收); 同時列於keys與general者為一般鍵——
//   讀取拋錯視為未給, 且opt.debug恰為true時依GENERAL_FORMATS提示(列於general而未列於GENERAL_FORMATS者仍不提示); 只列於general而不在keys者, 非all模式不會被讀取, all模式下若為opt之自有鍵則照一般鍵讀取。
//【全部自有鍵模式(options.all)】派工入口會把未列名之鍵原樣轉傳execCli(onStdout、maxBuffer、spawnGate等), 故除keys外另取opt之全部自有可列舉字串鍵(Object.keys), 一律為嚴格鍵(讀取拋錯即回錯誤;
//   修前該類getter拋錯使async函數reject); 快照為無原型物件, 其後lodash get與omit只見自有鍵。Symbol鍵與不可列舉鍵不取。
//【一般鍵之除錯提示(dspec K3、V20、K9; 2026-12-14排程第989項)】opt.debug恰為true時, general列名之一般鍵若「給了(非undefined、null)而無效」(格式不符或讀取拋錯; 下游視為未給而取預設),
//   對每個鍵(每個tag一次, 去重由wsemi之同一出口負責)輸出一則'[tag] invalid opt.<鍵>: must be <格式>, ignored'; 訊息只含tag、鍵名與格式描述(程式常數), 不含值(V20);
//   出口為opt.funLog(以(msg, { fn, reason, key })呼叫), 未給則console.warn(wsemi getOptReader之rd.warn)。只提示、不改變回傳之快照(值照舊原樣進o, 其後由各入口之cast判定取預設);
//   嚴格鍵(未列於general者)之拒收訊息不變。GENERAL_FORMATS為一般鍵之格式表(鍵名 → 判定與格式描述); 一般鍵未列於表者不提示(無從得知其格式)。

//GENERAL_FORMATS, 一般鍵之格式表: 判定須與各入口之下游取值一致(timeoutMs: castTimerMs; userAgent、originator: isestr; providerTimeouts: isobj; splitSemicolon: 布林; stamp、onReject: 函數)
let GENERAL_FORMATS = {
    timeoutMs: { check: (v) => castTimerMs(v, null) !== null, desc: 'an integer between 1 and 2147483647 (milliseconds)' },
    userAgent: { check: (v) => isestr(v), desc: 'a non-empty string' },
    originator: { check: (v) => isestr(v), desc: 'a non-empty string' },
    providerTimeouts: { check: (v) => isobj(v), desc: 'an object of id to timeout milliseconds' },
    splitSemicolon: { check: isbol, desc: 'a boolean' },
    stamp: { check: (v) => isfun(v), desc: 'a function' },
    onReject: { check: (v) => isfun(v), desc: 'a function' },
}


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
 * 取設定鍵之靜默讀取器：對已取得之自有屬性快照(或以其值組成之物件)取wsemi getOptReader，供rd.int讀次數與毫秒類之鍵
 *
 * 讀取器不帶debug，故不提示：本套件之除錯提示只由readOwnOpt依GENERAL_FORMATS發出，整數類之鍵維持原本不提示之行為；
 * 只讀快照，不重讀使用端之物件
 *
 * @param {Object} values 輸入自有屬性快照(readOwnOpt之o、snapOwn之結果或物件字面值)
 * @returns {Function} 回傳wsemi getOptReader之讀取函數rd
 * @example
 *
 * import { quietReader } from './src/readOwnOpt.mjs'
 *
 * console.log(quietReader({ a: ' 3 ', debug: true }).int('a', 0, { min: 1 }), quietReader({ a: 'x' }).int('a', 7, { min: 1 }))
 * // => 3 7
 *
 */
function quietReader(values) {
    return getOptReader('w-dispatch-ai', omitOwn(values, ['debug']))
}


/**
 * 取opt之自有屬性快照
 *
 * @param {String} tag 輸入來源標籤字串
 * @param {*} opt 輸入呼叫端之設定物件(undefined、null為未給; 其餘須為一般物件)
 * @param {Array} keys 輸入本函數會讀取之鍵名字串陣列；只列於keys者為嚴格鍵(讀取拋錯即回錯誤，且不走opt.debug之除錯提示)
 * @param {Array} [general=[]] 輸入keys之中屬一般鍵者之字串陣列(讀取拋錯時視為未給；opt.debug為true且該鍵列於GENERAL_FORMATS者，給了而無效時另提示一則)，其餘為嚴格鍵，預設[]；只列於general而不在keys者，非all模式不讀取、all模式下若為opt之自有鍵則照一般鍵讀取
 * @param {Object} [options={}] 輸入選項物件，預設{}。options.all為true時另取opt之全部自有可列舉字串鍵(皆為嚴格鍵，general列名者除外)，且opt非一般物件即回錯誤(不論keys);options.lenient為true時原始值與陣列視為未給(舊行為，只給鍵不涉安全之入口)
 * @returns {Object} 回傳物件，內含o(無原型物件，只含有值(非undefined)之自有鍵)、err(opt給了而非一般物件、opt讀取拋錯、或任一嚴格鍵讀取拋錯時之訊息；否則空字串)與bad(''、'invalid'為opt非一般物件、'unreadable'為opt或嚴格鍵讀取拋錯)；
 *   另帶不可列舉之src(本次讀取所用之wsemi getOptReader讀取器，與本函數之讀取共用同一份快取、不重讀opt)，供須以嚴格讀取判定之鍵(如createUsageCounter之keepDays)使用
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

    //done, 組回傳物件: src(原讀取器)設為不可列舉, 不改回傳物件之列舉形狀(o、err、bad)
    let done = (r, src) => Object.defineProperty(r, 'src', { value: src })

    //undefined、null為未給(V4); lenient時原始值與陣列亦視為未給(只留給不涉安全之入口)
    if (opt === undefined || opt === null) {
        return done({ o: Object.create(null), err: '', bad: '' }, getOptReader(tag))
    }
    if (lenient && ((!isfun(opt) && typeof opt !== 'object') || isRealArray(opt))) {
        return done({ o: Object.create(null), err: '', bad: '' }, getOptReader(tag))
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

            //一般鍵給了而無效(格式不符或讀取拋錯)且opt.debug為true: 提示一則(不含值); 未給(undefined、null)不提示
            if (rd.debug === true && general.includes(k) && Object.hasOwn(GENERAL_FORMATS, k)) {
                let st = rd.status(k)
                let fmt = GENERAL_FORMATS[k]
                if (st === 'unreadable' || (st === 'given' && !fmt.check(v))) {
                    rd.warn(k, fmt.desc)
                }
            }
            if (v !== undefined) {
                o[k] = v
            }
        }
    }
    catch (err) {
        return done({ o: Object.create(null), err: errMsg(err), bad: rd.opt === 'invalid' ? 'invalid' : 'unreadable' }, rd)
    }
    return done({ o, err: '', bad: '' }, rd)
}


export default readOwnOpt
export { quietReader }
