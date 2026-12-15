// ownObj.mjs — 內部交接選項物件之「只含自有鍵、無原型」快照與合併(內部模組; 帳本R-OWNOPT-1之2026-12-14延伸[dai1158])
//
// 【為何需要】對外入口之opt已於入口以readOwnOpt取自有屬性快照(dai911), 但其後內部交接用之選項物件仍以展開(`{ ...a, ...b }`)、lodash omit、物件字面值組成——
//   這些都是以Object.prototype為原型之一般物件, 其後以lodash get或屬性存取讀「未給之鍵」時會沿原型鏈讀到Object.prototype上之同名鍵(原型污染時,
//   如被塞入validate、env、spawnGate、keys、quotaGate等), 令行為改變(換帳號、換端點、略過驗證、解除守門)。
//   dspec〈輸入參數之檢測機制〉V4/V11: 只讀自有屬性、每鍵一次。故內部交接物件一律以無原型之快照承載: 沒有原型就沒有可被污染之繼承鍵。
// 【七個函數與常數】(snapOwn、snapChain、mergeOwn、omitOwn、ownGet、ownRead、execCliOpt＋EXEC_CLI_READ_KEYS)
//   snapOwn(v): 取一個物件之自有可列舉字串鍵之快照(無原型; 每鍵只讀一次, getter只被呼叫一次); 值原樣保留(含undefined, 供env、headers、body等「資料對映」使用, 不改其語意)
//   mergeOwn(...srcs): 由左而右合併多個物件之自有可列舉字串鍵(無原型); 值為undefined者視為未給、不蓋掉前者(K3: 「給了undefined」＝未給; 展開語法會以undefined蓋掉預設)
//   omitOwn(obj, keys): 取obj之自有可列舉字串鍵、剔除keys者(無原型; 取代lodash omit, 其會連繼承之可列舉鍵一併複製)
//   ownGet(v, k, dflt): 單鍵之自有讀取(每次重讀呼叫端物件之站點用); undefined、null視為未給回dflt
//   ownRead(v, k, dflt): 單鍵之自有讀取、原值交回(含null; 供須分辨「給了null」與「未給」之站點, 如env變數值之型別判定)
//   snapChain(v): 沿原型鏈至Object.prototype之前之可列舉鍵快照(只供runExecCli直接呼叫入口, 見該函數註解)
//   execCliOpt(...srcs): mergeOwn並把wsemi execCli逐鍵讀取而未給之鍵宣告為自有null(遮蔽被污染之Object.prototype; 見該函數註解)
// 【不處理】Symbol鍵與不可列舉鍵不取(同readOwnOpt); 本檔不判型(判型與可讀性由readOwnOpt、probeReadable負責), 傳入null、undefined、原始值者視為空物件。
// 【wsemi】本檔函數於wsemi 1.9.113無公開之對應者(wsemi內部有_pickOpt、_setOwnKey、_mergeInject, 皆不對外匯出且語意不同), 見sgud回饋之擴充提案。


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


/**
 * 取物件之可列舉字串鍵之快照，沿原型鏈至Object.prototype之前為止(無原型; 每鍵只讀一次)
 *
 * 只供runExecCli之直接呼叫入口: 其測試釘住「呼叫端以Object.create(自訂原型)給之retryDelayMs亦採用」(unit-runExecCliRetrySeam S1, 外審neon #3);
 * 對外入口之opt仍一律只讀自有屬性(readOwnOpt)。鏈上之Object.prototype(與Function.prototype、Array.prototype等內建原型)不取，故其被污染時不影響結果；
 * 同名鍵以最近者為準。
 *
 * @param {*} v 輸入物件(null、undefined、原始值回空快照)；讀取拋錯照拋，由呼叫端之try接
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
    while (p !== null && p !== Object.prototype && p !== Function.prototype && p !== Array.prototype) {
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


/**
 * 由左而右合併多個物件之自有可列舉字串鍵(無原型)；值為undefined者視為未給，不蓋掉前者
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
 */
function mergeOwn(...srcs) {
    let o = Object.create(null)
    for (let s of srcs) {
        for (let k of ownKeysOf(s)) {
            let v = s[k]
            if (v !== undefined) {
                o[k] = v
            }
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


/**
 * 讀物件之一個自有屬性(單鍵; 供「每次重讀呼叫端物件」之站點用，不讀原型鏈)
 *
 * 資料屬性取其值，存取器以v為this呼叫getter一次；v非物件、無此自有屬性、值為undefined或null者回dflt；取描述子或getter拋錯照拋，由呼叫端之try接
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
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
        return dflt
    }
    let d = Object.getOwnPropertyDescriptor(v, k)
    if (d === undefined) {
        return dflt
    }
    let x = Object.prototype.hasOwnProperty.call(d, 'value') ? d.value : (typeof d.get === 'function' ? d.get.call(v) : undefined)
    return x === undefined || x === null ? dflt : x
}


/**
 * 讀物件之一個自有屬性並原值交回(單鍵; 不讀原型鏈)
 *
 * 與ownGet之差別：值為null、undefined時原樣交回(只有「無此自有屬性」才回dflt)；資料屬性取其值，存取器以v為this呼叫getter一次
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
    if (v === null || (typeof v !== 'object' && typeof v !== 'function')) {
        return dflt
    }
    if (!Object.prototype.hasOwnProperty.call(v, k)) {
        return dflt
    }
    return v[k]
}


//EXEC_CLI_READ_KEYS, wsemi execCli(1.9.113)入口對其opt副本(rest解構所得, 原型為Object.prototype)逐鍵以get讀取之鍵(execCli.mjs: cwd、input、env、validate、onStdout、onStderr、maxBuffer、exitGraceMs、
//stopRetryIf、beforeRetry、onTrace); timeoutMs由呼叫端恆給、maxRetries與retryDelayMs取自解構預設(本檔之無原型物件不受影響)、keepFailOutput與debug、funLog經getOptReader為只讀自有屬性。
//以execCliOpt宣告其中未給者為自有鍵(null; execCli對null一律視為未給), 遮蔽被污染之Object.prototype; 清單以execCli原始碼逐一核對(unit-ownOptPollution之盤點案守住)
//wsemi 1.9.114起execCli改以getOptReader只讀opt之自有屬性(R-EXEC-OWNOPT-01), 上述遮蔽自此為多餘而無害; execCliOpt退回mergeOwn之簡化另案處理
let EXEC_CLI_READ_KEYS = ['cwd', 'input', 'env', 'validate', 'onStdout', 'onStderr', 'maxBuffer', 'exitGraceMs', 'stopRetryIf', 'beforeRetry', 'onTrace']


/**
 * 組成交wsemi execCli之設定物件(無原型; 同mergeOwn之合併語意，並把execCli逐鍵讀取而呼叫端未給之鍵宣告為自有null)
 *
 * mergeOwn不蓋undefined(K3)，故上游以undefined表示「未給」之鍵不會留在結果；而execCli入口以rest解構複製opt後逐鍵以get讀取，未給之鍵會沿原型鏈讀到
 * 被污染之Object.prototype同名鍵(例: 污染validate使成功結果變驗證失敗，污染env、cwd、input則改變子行程之環境、工作目錄與stdin)。
 * 此為wsemi execCli尚無「只讀自有屬性」之入口快照(同getOptReader)之權宜，待wsemi擴充後本函數可退回mergeOwn(見sgud回饋之擴充提案)。
 *
 * @param {...*} srcs 輸入多個物件(同mergeOwn)
 * @returns {Object} 回傳無原型物件，EXEC_CLI_READ_KEYS中呼叫端未給者為null
 * @example
 *
 * import { execCliOpt } from './src/ownObj.mjs'
 *
 * console.log(execCliOpt({ timeoutMs: 1000 }, { cwd: undefined }).cwd)
 * // => null
 *
 */
function execCliOpt(...srcs) {
    let o = mergeOwn(...srcs)
    for (let k of EXEC_CLI_READ_KEYS) {
        if (!(k in o)) {
            o[k] = null
        }
    }
    return o
}


export default snapOwn
export { snapOwn, snapChain, mergeOwn, omitOwn, ownGet, ownRead, execCliOpt, EXEC_CLI_READ_KEYS }
