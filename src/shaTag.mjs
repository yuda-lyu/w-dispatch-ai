import str2sha from 'wsemi/src/str2sha.mjs'


/**
 * 取字串SHA雜湊之十六進位前len碼(識別用指紋：金鑰指紋、帳號識別、目錄標記; 雜湊交wsemi str2sha, 不另用node:crypto)
 *
 * 與node:crypto之createHash(alg).update(str).digest('hex')同值, 差異只有兩處(2026-12-15 da1221 DA6; 對拍見test/unit-shaTag.test.mjs):
 * 1. 空字串: str2sha回''(舊寫法回空字串之雜湊), 本函數亦回''；呼叫端須保證輸入非空(各站：金鑰經readKeys只收非空字串, 目錄經isestr, 帳號識別經trim後非空)；輸入可為空者不得用本函數(cliSpawnGate之images為空時key為空字串, 故該站仍用createHash)
 * 2. 孤立代理碼元(畸形UTF-16, 如'\ud800'): str2sha內部轉UTF-8失敗而回''(多把畸形值會得到同一個''指紋而互相混淆), node:crypto則以U+FFFD取代；本函數先以toWellFormed()取代為U+FFFD，得與node:crypto相同之雜湊(toWellFormed為Node 20以上，本套件之fetch、structuredClone等用法亦屬此門檻)
 * 非字串輸入拋TypeError(同createHash之update)
 *
 * @param {String} str 輸入待雜湊之非空字串
 * @param {Number} n 輸入str2sha之演算法位數，1(SHA-1)或256(SHA-256)等
 * @param {Number} len 輸入取前幾碼之正整數
 * @returns {String} 回傳十六進位字串之前len碼(輸入為空字串時回傳空字串)
 * @example
 *
 * import shaTag from './src/shaTag.mjs'
 *
 * console.log(shaTag('sk-abc123', 256, 16))
 * // => 與 crypto.createHash('sha256').update('sk-abc123').digest('hex').slice(0, 16) 相同
 *
 */
function shaTag(str, n, len) {
    return str2sha(str.toWellFormed(), n).slice(0, len)
}


export default shaTag
