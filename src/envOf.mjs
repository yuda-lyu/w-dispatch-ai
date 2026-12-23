import getEnvValue from 'wsemi/src/getEnvValue.mjs'


// envOf.mjs — 自環境變數物件依平台規則找變數(內部模組; 2026-12-23 da1472 DA22、DA23; 帳本R-CALLWSEMI-1)
//
// 【為何】Windows之環境變數名不分大小寫, 而呼叫端給之{ ...process.env }副本分大小寫: 以完全同名取值會漏掉寫成其他大小寫者,
//   與子行程實際取得之值不一致。規則(win32不分大小寫且取字典序第一個相符者, 其他平台分大小寫)由wsemi getEnvValue負責。


/**
 * 取環境變數物件內相符之實際鍵名：只看自有可列舉鍵之名稱，不讀其值(不執行存取器)
 *
 * @param {*} env 輸入環境變數物件(非物件視為無相符)
 * @param {String} name 輸入變數名稱字串
 * @returns {String|null} 回傳env內實際之鍵名，無相符回null
 * @example
 *
 * import { envKeyOf } from './src/envOf.mjs'
 *
 * console.log(envKeyOf({ A_KEYS: 'x' }, 'A_KEYS'), envKeyOf({ A_KEYS: 'x' }, 'B_KEYS'))
 * // => A_KEYS null
 *
 */
function envKeyOf(env, name) {
    if (env === null || typeof env !== 'object') {
        return null
    }
    let m = getEnvValue(Object.fromEntries(Object.keys(env).map((k) => [k, k])), name)
    return m === null ? null : m.value
}


/**
 * 取環境變數物件內相符變數之值(供已物化之快照與process.env)
 *
 * @param {*} env 輸入環境變數物件
 * @param {String} name 輸入變數名稱字串
 * @returns {*} 回傳變數之值，無相符或值為undefined者回undefined
 * @example
 *
 * import { envValueOf } from './src/envOf.mjs'
 *
 * console.log(envValueOf({ CODEX_HOME: '/h' }, 'CODEX_HOME'), envValueOf({}, 'CODEX_HOME'))
 * // => /h undefined
 *
 */
function envValueOf(env, name) {
    let m = getEnvValue(env, name)
    return m === null ? undefined : m.value
}


export { envKeyOf, envValueOf }
