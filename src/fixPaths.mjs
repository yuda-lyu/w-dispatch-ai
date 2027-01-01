// fixPaths.mjs — 派工選項內之相對路徑於呼叫當時定案(內部模組, 不由index匯出; 帳本R-LATEPATH-1, 2027-01-01)
//
// 【涵蓋之鍵】cwd、opencodeLog、spawnGate.ticketDir(派工選項中由本套件自己使用之路徑)。
//   無效值(非字串、空字串)原樣留著, 由轉接器照舊以params回報或用預設, 不因轉換而變成有效。
// 【不涵蓋】addDirs、extraArgs、env內之路徑: 原樣交給CLI, 由CLI依子行程之工作目錄解讀(該工作目錄已定案); exe含相對路徑者亦依子行程之工作目錄。
// 【spawnGate】使用端物件於每次守門前重讀(可為動態getter, 如deadlineAt), 故只有ticketDir為相對路徑時才換成讀取轉交之物件: ticketDir為定案值,
//   其餘自有鍵仍於每次讀取時取自原物件。


import toAbsPath, { cwdNow } from './toAbsPath.mjs'
import { snapOwn, ownGet } from './ownObj.mjs'


//PATH_KEYS, 派工選項頂層之路徑鍵
let PATH_KEYS = ['cwd', 'opencodeLog']


/**
 * 守門設定之ticketDir為相對路徑者，回傳以絕對路徑取代ticketDir而其餘鍵轉讀原物件之物件；其餘情形(含false、未給、不可讀)原樣交回
 *
 * @param {*} sg 輸入守門設定
 * @param {String|null} [base=cwdNow()] 輸入基準資料夾之絕對路徑字串，預設為呼叫當時之工作目錄
 * @returns {*} 回傳守門設定
 */
function fixGatePath(sg, base = cwdNow()) {
    try {
        let v = ownGet(sg, 'ticketDir', null)
        let abs = toAbsPath(v, base)
        if (abs === v) {
            return sg
        }
        let o = {}
        for (let k of Object.keys(sg)) {
            Object.defineProperty(o, k, k === 'ticketDir' ? { value: abs, enumerable: true } : { get: () => sg[k], enumerable: true })
        }
        return o
    }
    catch {
        return sg //不可讀: 交守門照舊處置
    }
}


/**
 * 取派工選項之無原型副本，其中有效之相對路徑(cwd、opencodeLog、spawnGate.ticketDir)以指定基準轉為絕對路徑
 *
 * @param {Object} opt 輸入派工選項物件(自有鍵之快照)
 * @param {String|null} [base=cwdNow()] 輸入基準資料夾之絕對路徑字串，預設為呼叫當時之工作目錄
 * @returns {Object} 回傳無原型之副本
 */
function fixPaths(opt, base = cwdNow()) {
    let o = snapOwn(opt)
    for (let k of PATH_KEYS) {
        if (Object.hasOwn(o, k)) {
            o[k] = toAbsPath(o[k], base)
        }
    }
    if (Object.hasOwn(o, 'spawnGate')) {
        o.spawnGate = fixGatePath(o.spawnGate, base)
    }
    return o
}


export default fixPaths
export { fixGatePath }
