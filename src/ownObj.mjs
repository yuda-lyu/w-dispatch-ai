// ownObj.mjs — 內部交接選項物件之「只含自有鍵、無原型」快照與合併(內部模組; 帳本R-OWNOPT-1之2026-12-14延伸[dai1158])
//
// 【為何需要】對外入口之opt已於入口以readOwnOpt取自有屬性快照(dai911), 但其後內部交接用之選項物件仍以展開(`{ ...a, ...b }`)、lodash omit、物件字面值組成——
//   這些都是以Object.prototype為原型之一般物件, 其後以lodash get或屬性存取讀「未給之鍵」時會沿原型鏈讀到Object.prototype上之同名鍵(原型污染時,
//   如被塞入validate、env、spawnGate、keys、quotaGate等), 令行為改變(換帳號、換端點、略過驗證、解除守門)。
//   dspec〈輸入參數之檢測機制〉V4/V11: 只讀自有屬性、每鍵一次。故內部交接物件一律以無原型之快照承載: 沒有原型就沒有可被污染之繼承鍵。
// 【六個函數】(snapOwn、snapChain、mergeOwn、omitOwn、ownGet、ownRead)
//   snapOwn(v): 取一個物件之自有可列舉字串鍵之快照(無原型; 每鍵只讀一次, getter只被呼叫一次); 值原樣保留(含undefined, 供env、headers、body等「資料對映」使用, 不改其語意)
//   mergeOwn(...srcs): 由左而右合併多個物件之自有可列舉字串鍵(無原型); 值為undefined者視為未給、不蓋掉前者(K3: 「給了undefined」＝未給; 展開語法會以undefined蓋掉預設);
//     防寫鎖之鍵(LOCK_KEYS)另將null視為未給: 轉接器把這些鍵之null當「未給」而用預設(不防寫), 覆寫寫了null(例如自設定檔讀得之空值)時, 前者所帶之防寫即悄悄消失(2026-12-24; 帳本R-CLAUDE-LOCK-1第5點)
//   omitOwn(obj, keys): 取obj之自有可列舉字串鍵、剔除keys者(無原型; 取代lodash omit, 其會連繼承之可列舉鍵一併複製)
//   ownGet(v, k, dflt): 單鍵之自有讀取(每次重讀呼叫端物件之站點用); undefined、null視為未給回dflt
//   ownRead(v, k, dflt): 單鍵之自有讀取、原值交回(含null; 供須分辨「給了null」與「未給」之站點, 如env變數值之型別判定);
//     取值方式同ownGet(只取一次描述子, 不經Proxy之get陷阱; 2026-12-16 da1221b)
//   snapChain(v): 沿原型鏈至Object.prototype之前之可列舉鍵快照(只供runExecCli直接呼叫入口, 見該函數註解); 走訪上限1000個物件, 超過即拋錯
//   交wsemi execCli之設定物件一律以mergeOwn組成(2026-12-15 da1221第1項: wsemi 1.9.114起execCli以getOptReader只讀opt之自有屬性, 不再沿原型鏈讀未給之鍵,
//   原execCliOpt與EXEC_CLI_READ_KEYS〔把execCli逐鍵讀取而未給之鍵宣告為自有null以遮蔽被污染之Object.prototype〕自此多餘, 已刪除)
// 【不處理】Symbol鍵與不可列舉鍵不取(同readOwnOpt; 六個函數一致, 含單鍵讀取之ownGet、ownRead: 2026-12-15 da1221第6項起不可列舉之自有鍵視為未給, 修前此二者會讀到);
//   本檔不判型(判型與可讀性由readOwnOpt、probeReadable負責), 傳入null、undefined、原始值者視為空物件。
// 【與wsemi之關係】本檔函數於wsemi無公開之對應者(wsemi內部有_pickOpt、_setOwnKey、_mergeInject, 皆不對外匯出且語意不同);
//   單一使用端(本套件), 依wsemi收錄原則留在本庫; 第二個自有套件需相同語意時再提。


//ownKeysOf, 物件之自有可列舉字串鍵; 非物件(含null、undefined)回[]
let ownKeysOf = (v) => (v !== null && (typeof v === 'object' || typeof v === 'function') ? Object.keys(v) : [])


/**
 * 取物件之自有可列舉字串鍵之快照(無原型; 每鍵只讀一次)
 *
 * @param {*} v 輸入物件(null、undefined、原始值回空快照)；讀取拋錯(getter拋錯、Proxy陷阱拋錯)時照拋，由呼叫端之try接
 * @returns {Object} 回傳無原型物件，內含v之自有可列舉字串鍵與其值(值原樣，含undefined)
 * @example
 *
 * import snapOwn from './src/ownObj.mjs'
 *
 * let s = snapOwn({ a: 1 })
 * console.log(Object.getPrototypeOf(s), s.a, s.constructor)
 * // => null 1 undefined
 *
 */
function snapOwn(v) {
    let o = Object.create(null)
    for (let k of ownKeysOf(v)) {
        o[k] = v[k]
    }
    return o
}


//CHAIN_MAX, snapChain沿原型鏈走訪之物件數上限(同wsemi chkReadable與logAiOutcome之上限): Proxy之getPrototypeOf陷阱可回循環或每次回新物件,
//不設上限即永不返回(同步迴圈, 行程懸置且無錯誤)
let CHAIN_MAX = 1000


/**
 * 取物件之可列舉字串鍵之快照，沿原型鏈至Object.prototype之前為止(無原型; 每鍵只讀一次)
 *
 * 只供runExecCli之直接呼叫入口: 其測試釘住「呼叫端以Object.create(自訂原型)給之retryDelayMs亦採用」(unit-runExecCliRetrySeam S1, 外審neon #3);
 * 對外入口之opt仍一律只讀自有屬性(readOwnOpt)。鏈上之Object.prototype(與Function.prototype、Array.prototype等內建原型)不取，故其被污染時不影響結果；
 * 同名鍵以最近者為準。走訪之物件數上限1000個(含v本身)，超過者視為異常而拋錯。
 *
 * @param {*} v 輸入物件(null、undefined、原始值回空快照)；讀取拋錯照拋，由呼叫端之try接；原型鏈超過上限(含Proxy造成之循環)拋Error('prototype chain is too deep or cyclic')
 * @returns {Object} 回傳無原型物件
 * @example
 *
 * import { snapChain } from './src/ownObj.mjs'
 *
 * console.log(snapChain(Object.assign(Object.create({ a: 1, b: 2 }), { b: 3 })))
 * // => [Object: null prototype] { b: 3, a: 1 }
 *
 */
function snapChain(v) {
    let o = Object.create(null)
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
        return o
    }
    let seen = new Set()
    let p = v
    let n = 0
    while (p !== null && p !== Object.prototype && p !== Function.prototype && p !== Array.prototype) {
        n++
        if (n > CHAIN_MAX) {
            throw new Error('prototype chain is too deep or cyclic')
        }
        for (let k of Object.keys(p)) {
            if (!seen.has(k)) {
                seen.add(k)
                o[k] = v[k] //以v為接收者讀取(存取器之this為v)，每鍵一次
            }
        }
        p = Object.getPrototypeOf(p)
    }
    return o
}


//LOCK_KEYS, 載有防寫設定之鍵(claude與antigravity之readOnly、codex之sandbox、opencode之config): 合併時null亦視為未給, 不蓋掉前者; 要關閉須明給值(readOnly: false等)
let LOCK_KEYS = ['readOnly', 'sandbox', 'config']


/**
 * 由左而右合併多個物件之自有可列舉字串鍵(無原型)；值為undefined者視為未給，不蓋掉前者；防寫鎖之鍵(readOnly、sandbox、config)之null亦同
 *
 * @param {...*} srcs 輸入多個物件(null、undefined、原始值略過)
 * @returns {Object} 回傳無原型物件
 * @example
 *
 * import { mergeOwn } from './src/ownObj.mjs'
 *
 * console.log(mergeOwn({ a: 1, b: 2 }, { a: undefined, b: 3, c: 4 }))
 * // => [Object: null prototype] { a: 1, b: 3, c: 4 }
 *
 * console.log(mergeOwn({ readOnly: true, model: 'm' }, { readOnly: null, model: null }))
 * // => [Object: null prototype] { readOnly: true, model: null }
 *
 */
function mergeOwn(...srcs) {
    let o = Object.create(null)
    for (let s of srcs) {
        for (let k of ownKeysOf(s)) {
            let v = s[k]
            if (v === undefined || (v === null && o[k] !== undefined && LOCK_KEYS.includes(k))) {
                continue
            }
            o[k] = v
        }
    }
    return o
}


/**
 * 取物件之自有可列舉字串鍵、剔除指定鍵(無原型)
 *
 * @param {*} obj 輸入物件(null、undefined、原始值回空快照)
 * @param {Array} keys 輸入欲剔除之鍵名字串陣列(單一鍵名，不解析路徑)
 * @returns {Object} 回傳無原型物件
 * @example
 *
 * import { omitOwn } from './src/ownObj.mjs'
 *
 * console.log(omitOwn({ a: 1, b: 2 }, ['a']))
 * // => [Object: null prototype] { b: 2 }
 *
 */
function omitOwn(obj, keys) {
    let drop = new Set(keys)
    let o = Object.create(null)
    for (let k of ownKeysOf(obj)) {
        if (!drop.has(k)) {
            o[k] = obj[k]
        }
    }
    return o
}


//readOwnEnum, 讀一個自有可列舉屬性: 只取一次描述子, 資料屬性取其value、存取器以v為this呼叫getter一次(只有setter者為undefined);
//回{ value }, v非物件、無此自有屬性或不可列舉回null。ownGet與ownRead共用, 使兩者取值同一來源(判定與取值不分兩次存取)
function readOwnEnum(v, k) {
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
        return null
    }
    let d = Object.getOwnPropertyDescriptor(v, k)
    if (d === undefined || d.enumerable !== true) {
        return null
    }
    return { value: Object.prototype.hasOwnProperty.call(d, 'value') ? d.value : (typeof d.get === 'function' ? d.get.call(v) : undefined) }
}


/**
 * 讀物件之一個自有屬性(單鍵; 供「每次重讀呼叫端物件」之站點用，不讀原型鏈)
 *
 * 資料屬性取其值，存取器以v為this呼叫getter一次；v非物件、無此自有屬性、此自有屬性不可列舉(defineProperty之預設)、值為undefined或null者回dflt；
 * 取描述子或getter拋錯照拋，由呼叫端之try接。不可列舉之自有屬性視為未給(2026-12-15 da1221第6項; 同snapOwn、mergeOwn只取可列舉鍵, 本檔六函數一致)
 *
 * @param {*} v 輸入物件
 * @param {String} k 輸入鍵名字串
 * @param {*} [dflt=null] 輸入未給時回傳之預設值，預設null
 * @returns {*} 回傳自有屬性之值或dflt
 * @example
 *
 * import { ownGet } from './src/ownObj.mjs'
 *
 * console.log(ownGet(Object.create({ a: 1 }), 'a', 'none'), ownGet({ a: 2 }, 'a', 'none'))
 * // => none 2
 *
 */
function ownGet(v, k, dflt = null) {
    let h = readOwnEnum(v, k)
    return h === null || h.value === undefined || h.value === null ? dflt : h.value
}


/**
 * 讀物件之一個自有屬性並原值交回(單鍵; 不讀原型鏈)
 *
 * 與ownGet之差別：值為null、undefined時原樣交回(只有「無此自有可列舉屬性」才回dflt)；取值方式同ownGet(只取一次描述子: 資料屬性取其值，
 * 存取器以v為this呼叫getter一次，只有setter者回undefined)，不經Proxy之get陷阱；不可列舉之自有屬性視為無(2026-12-15 da1221第6項; 同ownGet)
 *
 * @param {*} v 輸入物件(非物件回dflt)
 * @param {String} k 輸入鍵名字串
 * @param {*} [dflt=undefined] 輸入無此自有屬性時回傳之預設值，預設undefined
 * @returns {*} 回傳自有屬性之值(原值)或dflt
 * @example
 *
 * import { ownRead } from './src/ownObj.mjs'
 *
 * console.log(ownRead(Object.create({ a: 1 }), 'a', 'none'), ownRead({ a: null }, 'a', 'none'))
 * // => none null
 *
 */
function ownRead(v, k, dflt = undefined) {
    let h = readOwnEnum(v, k)
    return h === null ? dflt : h.value
}


export default snapOwn
export { snapOwn, snapChain, mergeOwn, omitOwn, ownGet, ownRead }
