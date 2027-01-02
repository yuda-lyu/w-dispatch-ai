import fs from 'fs'
import path from 'path'
import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import setOwnKey from 'wsemi/src/setOwnKey.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import { ownRead } from '../ownObj.mjs'
import toAbsPath from '../toAbsPath.mjs'
import stateFileOf from './stateFileOf.mjs'
import readStateJson from './readStateJson.mjs'
import writeStateJson from './writeStateJson.mjs'
import { callHookSync } from '../callUserFn.mjs'


// createFileStore.mjs — dispatchAiFallback之store的檔案持久化實作
//
// 【為何需要】dispatchAiFallback只定義store契約{get,set}, 預設用行程內記憶體——
//   排程任務每次執行都是獨立行程, 記憶體狀態每次歸零: 金鑰輪替游標永遠從第一把開始,
//   跨次輪替形同失效、額度無法均攤; 供應商冷卻亦然(上一輪已測得失效者, 本輪照樣先踩)。
//   每個跨行程消費端都得重寫這份檔案實作, 收斂於此。
//
// 【採排除式而非白名單式——本設計最重要的一條】本函數只負責「把套件給的state
//   原封不動存下、再原封不動拿回來」, 不理解state內有哪些欄位。使用端殷鑑:
//   曾以白名單只取cursors, 於套件1.0.7新增cooling(供應商冷卻)時被靜默丟棄,
//   cooldownMs形同未啟用——且不會有任何錯誤訊息, 只會「功能沒作用」。
//   排除式(僅剔除本層自用欄位)使日後state再擴充欄位即自動相容。
//
// 【併發假定】與dispatchAiFallback之store文件一致: 假定單行程序列調用,
//   並行執行同一任務請自行加鎖, 否則兩行程互相覆蓋游標。
//
// 【同一行程同一檔案共用一個狀態物件(2026-11-11 da402 DA-10)】修前每次get皆讀檔回新物件, 同一行程內並行之呼叫(如runFanout之各席位、
//   多個createAiCaller共用同一狀態檔)各持舊快照整份寫回: 冷卻加長之n、持久連敗會遺失, 已刪之紀錄會被後寫者復活。
//   改為以檔案絕對路徑為鍵之行程內共用物件: get恆回同一物件(並行之呼叫就地修改), set把外來副本之鍵併入該物件(不整份取代)後寫檔。
//   檔案於本行程之外被改動或刪除(以最後一次讀寫後之mtime與大小比對)時, 下一次get重讀並就地換掉該物件之內容(持有者看到新內容)。
//   跨行程仍為上述之「單行程」假設(兩行程同時寫同一檔仍互相覆蓋)。已知限制: 行程外之改寫若恰與本行程最後一次寫入之mtime與大小皆相同則察覺不到;
//   set收到「非get所回之物件」(呼叫端自行複製之副本)時以其頂層鍵併入共用物件, 副本缺少之頂層鍵不刪除, 副本若帶舊之巢狀物件(如整份cooling)則以之取代該鍵;
//   首次get因檔案讀不到而回空物件時, 由其複製之副本亦屬此情形: 其間同一行程之他處已讀到檔案者, set(副本)以幾乎空白之cursors、cooling整鍵取代檔案原有之內容。
//   呼叫端應就地修改get所回之物件再set, 不另作副本(dispatchAiFallback即如此)。
//   未曾get即以不可擴充(凍結、密封)之物件set者, 共用物件為其淺層複本, 其後get所回者不是該物件。
//
// 【同一檔案之多個實例】各實例之opt.ownKeys可不同, 而共用物件只有一份: 自用欄位以本行程對該檔建立過之各實例之聯集為準, 任一實例之get皆不含、set皆自檔案補回。
//   建立於共用物件已有內容之後而使聯集變大者, 該欄位即自共用物件剔除, 下次get或set先重讀檔案併入, 其間未落檔之改動保留。
//
// 【檔案暫時讀不到或寫不進去時(帳本R-STATEREAD-1)】不得當成沒有資料: 修前回空物件而下一次set整份寫回, 既有之冷卻與游標遺失。改為:
//   get讀不到 → 保留共用物件之內容(首次即讀不到者為空物件), 不更新簽章, 下次再讀。
//   set時若先前有讀不到或寫入失敗, 而檔案又不是本行程所知之版本 → 先再讀一次: 讀得到即以檔案內容為底, 只併上本行程改過者(mergeOnDisk)再寫; 仍讀不到則只留在記憶體、不寫檔。
//   寫入失敗 → 不更新簽章, 本行程之改動留在共用物件, 下次寫入時補上; 其間檔案被他行程改寫者, 以同一方式併入。
//   給了at以外之自用欄位(opt.ownKeys)者, set須自檔案取其當下之值補回: 該次讀不到時同樣只留在記憶體、不寫檔, 免把檔案內之自用欄位寫掉。
//   行程結束前一直讀不到或寫不進去者, 該次改動隨行程消失。跨行程同時寫同一檔者, 後寫者仍會蓋掉先寫者(既有限制, 見上述【併發假定】)。
//
// 【本工廠為同步函數會throw】file與dir皆缺屬設定錯誤, 應於組裝期即失敗(fail fast),
//   與dispatchAiWkf工廠同一約定; 執行期之get/set則不throw(內容毀損回空、讀不到與寫失敗見上段)。


/**
 * 建立dispatchAiFallback之store的檔案持久化(游標與冷卻跨行程有效)
 *
 * 特點：
 * 採排除式passthrough——state原封存還，僅剔除本層自用欄位(預設只有at：人讀的最後更新時間戳)，
 * 日後套件擴充state欄位(如cooling)即自動相容，不需改本函數；
 * 檔案不存在或非法JSON時get回空物件(套件視為全新狀態)；
 * 檔案暫時無法讀取或寫入時，更新先留在記憶體，可讀寫後再併入檔案，既有之游標與冷卻不變；
 * stamp可注入時間戳函數(排程環境建議注入時區錨定者)，寫入時補進at欄位供人工debug
 *
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀同步throw)，預設{}
 * @param {String} [opt.file=null] 輸入狀態檔完整路徑字串，與dir/name二擇一，並給時以file為準；file、dir、name給了而非非空字串或含NUL字元者同步throw(不改寫到別處)
 * @param {String} [opt.dir=null] 輸入狀態目錄字串，與name組成檔案路徑
 * @param {String} [opt.name='ai-cursor.json'] 輸入狀態檔名字串，預設'ai-cursor.json'
 * @param {Array} [opt.ownKeys=['at']] 輸入本層自用、不屬於套件狀態之欄位名字串陣列，get時剔除，set時以寫入當下檔案內之值補回(檔案沒有者不新增，傳入之狀態自帶同名鍵者不採用)，at則恆為本次之時間戳；同一行程對同一檔案建立多個store者，以各store所列者之聯集為準，預設['at']
 * @param {Function} [opt.stamp=ISO時間戳] 輸入時間戳函數()=>String，寫入at欄位用，須為同步函數且回傳可JSON序列化之值(拋錯、回傳Promise或不可序列化時退用預設，不外拋)，預設回傳new Date().toISOString()
 * @returns {Object} 回傳store物件，內含get、set(可直接餵dispatchAiFallback之store)與file(狀態檔路徑)
 * @example
 *
 * import createFileStore from './src/wkf/createFileStore.mjs'
 * import dispatchAiFallback from './src/dispatchAiFallback.mjs'
 *
 * let store = createFileStore({ dir: './state' })
 * //let r = await dispatchAiFallback(prompt, { providers, store, cooldownMs: 3600000 })
 *
 */
function createFileStore(opt = {}) {
    //opt, 只讀一般物件之自有屬性(帳本R-OWNOPT-1; file、dir為寫入目標, 非一般物件或不可讀即throw)
    let ro = readOwnOpt('w-dispatch-ai createFileStore', opt, ['file', 'dir', 'name', 'ownKeys', 'stamp'], ['stamp'])
    if (ro.err !== '') {
        throw new Error(`createFileStore: ${ro.err}`)
    }
    opt = ro.o

    let file = stateFileOf('createFileStore', ro.src, 'ai-cursor.json')

    let ownKeys = get(opt, 'ownKeys', null)
    if (!isearr(ownKeys)) {
        ownKeys = ['at']
    }

    let stamp = get(opt, 'stamp', null)
    if (!isfun(stamp)) {
        stamp = () => new Date().toISOString()
    }

    //shared, 本行程內同一檔案(絕對路徑)之共用狀態(見檔頭【同一行程同一檔案共用一個狀態物件】)
    let fileKey = path.resolve(file)

    //fileAbs, 讀寫與取簽章皆用建立當時定案之絕對路徑(帳本R-LATEPATH-1): 建立後切換工作目錄者, 不得改讀寫他處之同名檔; 回傳之file維持原字串
    let fileAbs = toAbsPath(file)
    if (!SHARED.has(fileKey)) {
        SHARED.set(fileKey, { state: null, sig: '', base: '{}', behind: false, ownKeys: new Set() })
    }
    let shared = SHARED.get(fileKey)

    //自用欄位以各實例之聯集為準(見檔頭【同一檔案之多個實例】); 共用物件已有內容而聯集變大者, 剔除新列入之欄位, 並於下次讀寫時先重讀檔案併入(保留未落檔之改動)
    for (let k of ownKeys) {
        if (shared.ownKeys.has(k)) {
            continue
        }
        shared.ownKeys.add(k)
        if (shared.state !== null) {
            delete shared.state[k]
            shared.sig = ''
            shared.behind = true
        }
    }

    //load, 讀檔(剔除本層自用欄位; 檔案不存在或非法JSON為空物件)並就地更新共用物件, sig為讀檔前取得之簽章。讀不到者不動內容與簽章並回false
    let load = (sig) => {
        let r = readStateJson(fileAbs)
        if (!r.readable) {
            if (shared.state === null) {
                shared.state = {}
            }
            shared.behind = true
            return false
        }
        let fresh = { ...r.state }
        for (let k of shared.ownKeys) {
            delete fresh[k]
        }
        let base = JSON.stringify(fresh)
        if (shared.state === null) {
            shared.state = fresh
        }
        else if (shared.behind) {
            mergeOnDisk(shared.state, JSON.parse(shared.base), fresh, true) //先前讀不到或寫入失敗: 保留本行程之改動
        }
        else {
            for (let k of Object.keys(shared.state)) {
                delete shared.state[k]
            }
            Object.assign(shared.state, fresh)
        }
        shared.base = base
        shared.sig = sig
        return true
    }

    return {

        file,

        get: () => {
            //首次讀取, 或檔案於本行程之外被改動或刪除: 重讀並就地換掉共用物件之內容(持有者看到新內容); 讀不到者照舊回共用物件, 下次再讀
            let sig = sigOf(fileAbs)
            if (shared.state === null || !isSameSig(sig, shared.sig)) {
                load(sig)
            }
            return shared.state
        },

        set: (state) => {
            if (shared.state === null) {
                shared.state = isobj(state) ? state : {}
                if (!Object.isExtensible(shared.state)) {
                    shared.state = { ...shared.state } //凍結、密封者不能就地更新, 取淺層複本; 否則其後剔除自用欄位或併入檔案內容時拋錯
                }
                shared.sig = sigOf(fileAbs) //未曾get即set者, 以傳入者為全部內容寫出(不先讀檔); 記下此時之檔案版本, 供寫入失敗時判斷檔案其後有無被改動
            }
            else if (isobj(state) && state !== shared.state) {
                Object.assign(shared.state, state) //外來副本之頂層鍵併入共用物件, 不整份取代(副本缺少之頂層鍵不刪除; 同知識管線之共享store作法)
            }
            for (let k of shared.ownKeys) {
                delete shared.state[k] //本層自用欄位不留在共用物件(get之契約: 不含自用欄位——外審terra F14)
            }

            //先前讀不到或寫入失敗, 而檔案不是本行程所知之版本: 先再讀一次併入檔案內容; 仍讀不到者只留在記憶體, 不寫檔
            if (shared.behind) {
                let sig = sigOf(fileAbs)
                if (!isSameSig(sig, shared.sig) && !load(sig)) {
                    return
                }
            }

            //自用欄位: 取檔案當下之值; 讀不到者不寫檔(寫了即遺失), 改動留在共用物件待下次寫入。at由本層每次寫入, 不補回
            let keepKeys = [...shared.ownKeys].filter((k) => typeof k === 'string' && k !== 'at')
            let disk = {}
            if (keepKeys.length > 0) {
                let r = readStateJson(fileAbs)
                if (!r.readable) {
                    shared.behind = true
                    return
                }
                disk = r.state
            }

            state = shared.state
            //stamp為同步契約: 拋錯或回傳Promise(承接其rejection)皆退用預設時間戳——檔頭「執行期之get/set不throw」;
            //回傳值不可序列化(BigInt、循環參照、已撤銷之Proxy)者亦退用預設, 否則整份寫檔靜默失敗(游標與冷卻遺失)
            let h = callHookSync(() => stamp())
            let at = new Date().toISOString()
            if (h.state === 'value') {
                try {
                    if (JSON.stringify(h.value) !== undefined) {
                        at = h.value
                    }
                }
                catch {}
            }
            let out = { ...(isobj(state) ? state : {}) }
            for (let k of keepKeys) {
                if (Object.hasOwn(disk, k)) {
                    setOwnKey(out, k, disk[k])
                }
            }
            out.at = at
            let w = writeStateJson(fileAbs, out)
            if (get(w, 'error', undefined) !== undefined) {
                shared.behind = true //寫入失敗: 不更新簽章, 改動留在共用物件待下次寫入
                return
            }
            shared.base = jsonOf(shared.state) ?? '{}'
            shared.sig = sigOf(fileAbs) //本行程自己之寫入不觸發重讀
            shared.behind = false
        },

    }
}


//SHARED, 行程內各狀態檔(絕對路徑)之共用狀態:
//  state(共用物件, 未曾取得為null)、sig(與state相符之檔案簽章, ''為未知)、base(本行程最後一次與檔案一致時之內容, JSON文字)、
//  behind(先前讀不到或寫入失敗、或自用欄位之聯集變大而待重讀, state可能含未落檔之改動或缺檔案之內容; 寫入成功即解除)、
//  ownKeys(本行程對該檔建立過之各實例之自用欄位聯集, 只增不減)
let SHARED = new Map()


//NO_DATA_CODES, 代表檔案不存在之錯誤碼(上層路徑是檔案者亦同; 與readStateJson之「沒有資料」同一判準)
let NO_DATA_CODES = ['ENOENT', 'ENOTDIR']


/**
 * 檔案之簽章(mtime與大小; 不存在回'none'，取不到狀態回'')，供判斷檔案是否於本行程之外被改動
 *
 * @param {String} fp 輸入檔案絕對路徑
 * @returns {String} 回傳簽章字串
 */
function sigOf(fp) {
    try {
        let s = fs.statSync(fp)
        return `${s.mtimeMs}:${s.size}`
    }
    catch (err) {
        return NO_DATA_CODES.includes(get(err, 'code', '')) ? 'none' : ''
    }
}


//isSameSig, 兩簽章是否為同一檔案版本(''為未知, 恆不同)
let isSameSig = (a, b) => a !== '' && a === b


/**
 * 以檔案內容為底併上本行程之改動，就地更新mem：未改過之鍵取檔案之值，本行程新增或改過之鍵保留、刪除之鍵不復活
 *
 * 頂層鍵之值為物件者(如cursors、cooling各以條目id為鍵)再往下併一層，逐條目判定；條目本身整筆取用、不混合兩方之欄位。
 * 只比到這一層即足以不遺失：本行程沒讀到檔案時只寫了其中一個條目，若整個頂層鍵取代，檔案內其他條目即遺失
 *
 * @param {Object} mem 輸入本行程之內容物件(就地更新，持有其巢狀物件者亦看到新內容)
 * @param {Object} base 輸入本行程最後一次與檔案一致時之內容物件(未曾讀到檔案者為空物件)
 * @param {Object} disk 輸入檔案現在之內容物件
 * @param {Boolean} deep 輸入值為物件者是否再往下併一層
 */
function mergeOnDisk(mem, base, disk, deep) {
    for (let k of Object.keys(mem)) {
        let b = ownRead(base, k)
        let d = ownRead(disk, k)
        let changed = jsonOf(mem[k]) !== jsonOf(b)
        if (deep && isobj(mem[k]) && (isobj(d) || (changed && d === undefined))) {
            if (!Object.isExtensible(mem[k])) {
                setOwnKey(mem, k, { ...mem[k] })
            }
            mergeOnDisk(mem[k], isobj(b) ? b : {}, isobj(d) ? d : {}, false)
        }
        else if (!changed && d === undefined) {
            delete mem[k]
        }
        else if (!changed) {
            setOwnKey(mem, k, d)
        }
    }
    for (let k of Object.keys(disk)) {
        if (!Object.hasOwn(mem, k) && !Object.hasOwn(base, k)) {
            setOwnKey(mem, k, disk[k])
        }
    }
}


//jsonOf, 供比較用之JSON文字(與落檔後之內容同義); 不可序列化者回null(視為改過)
let jsonOf = (v) => {
    try {
        return JSON.stringify(v)
    }
    catch {
        return null
    }
}


export default createFileStore
