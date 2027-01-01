import path from 'path'
import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import nowDay2str from 'wsemi/src/nowDay2str.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import dtpick from 'wsemi/src/dtpick.mjs'
import setOwnKey from 'wsemi/src/setOwnKey.mjs'
import castIntOr from '../castIntOr.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import { ownRead } from '../ownObj.mjs'
import toAbsPath from '../toAbsPath.mjs'
import stateFileOf from './stateFileOf.mjs'
import readStateJson from './readStateJson.mjs'
import writeStateJson from './writeStateJson.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import { callHookSync, asText } from '../callUserFn.mjs'


// createUsageCounter.mjs — 逐日、逐鍵之AI用量計帳(純觀測)
//
// 【純觀測, 絕不據以節流或阻擋——本檔最重要的警語】用量門檻是臆測值: 服務端額度視窗
//   形態多樣(逐日/逐時/5小時滾動/以token計而非以次數計), 呼叫端量得到的只有次數。
//   以臆測門檻擋自己的呼叫等同拿猜測當事實: 太保守則白白不用已有額度, 太寬鬆則毫無作用。
//   正確作法是「打下去、失敗了換下一家」(dispatchAiFallback之職責), 本計數器只提供
//   事後回答「那天各鍵各打了幾次」的本機證據——真要查「某家是不是被打爆了」時,
//   這是唯一的本機依據。
//
// 【於try事件記帳而非事後統計tried】即使行程被外部排程之時限中途砍掉,
//   已發出的請求仍會留下紀錄; 事後統計則會漏掉被砍那一輪的全部嘗試。
//   兩個消費端專案已各自寫過此接線(且各寫兩處), 故本函數直接提供onEvent。
//
// 【keyOf決定計帳粒度】預設記到金鑰(keyId如'agnes:agnes-2.5-flash#0'),
//   要記到條目改傳(ev)=>ev.providerId即可。
//
// 【本工廠為同步函數會throw】file與dir皆缺、keepDays給了而無效, 屬設定錯誤, 應於組裝期即失敗(fail fast),
//   與dispatchAiWkf工廠同一約定; 執行期之記帳與查詢則不throw。
// 【keepDays為何拒而不取預設】它決定寫檔時刪掉哪些較舊之日; 使用端想保留90天而寫錯格式時若默默改用14, 較舊之紀錄
//   於下次寫入即被刪除且無訊息(dspec〈輸入參數之檢測機制〉§11之K3例外: 決定刪除或保留量; 2026-12-22 rd1458)。
//
// 【檔案暫時讀不到或寫不進去時(帳本R-STATEREAD-1)】不得當成沒有資料而以「只有本次一筆」覆寫。本次之增量先留在行程內之待併紀錄(PENDING, 以檔案絕對路徑為鍵,
//   同一檔之各計數器共用), 其後任一次bump或today讀得到時併入檔案內容再寫, 寫成才移除, 故不遺失亦不重複計。today之回傳含尚未寫入者; 讀不到檔案時只含尚未寫入者(不含檔案內既有之數)。
//   keepDays之裁剪只由bump為之: today寫回時保留檔案內全部日期——查詢者之keepDays可能小於記帳者(如未給而為14), 查詢不得刪去記帳者要保留之舊日。
//   行程結束前一直讀不到或寫不進去者, 待併之增量隨行程消失。跨行程同時寫同一檔者, 後寫者仍會蓋掉先寫者之增量(既有限制)。
// 【日期與計帳鍵皆為外部給之字串】以自有屬性讀寫(ownRead、setOwnKey): '__proto__'等與原型成員同名者照一般鍵計數, 不寫到Object.prototype, 亦不把原型上之值當成既有之數。


/**
 * 建立逐日、逐鍵之用量計數器(純觀測, 不參與任何判斷)
 *
 * 特點：
 * onEvent可直接掛進dispatchAiFallback/dispatchAiWkf，於type為'try'時依keyOf取鍵累加——
 * 嘗試時即記帳，行程被外部時限中途砍掉已發出的請求仍有紀錄；
 * 檔案暫時無法讀取或寫入時，更新先留在記憶體(today之回傳已含；讀不到檔案時today只含尚未寫入之增量)，可讀寫後再併入檔案，既有紀錄不變；
 * 逐日分桶並僅保留最近keepDays天(記帳時裁剪，today不刪舊日)，避免檔案無限成長；
 * getDate可注入時區錨定之日期函數——預設隨系統時區，排程session之系統時區可能為UTC+0
 * 而使日界錯8小時，排程環境務必注入
 *
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀同步throw)，預設{}
 * @param {String} [opt.file=null] 輸入用量檔完整路徑字串，與dir/name二擇一，並給時以file為準；file、dir、name給了而非非空字串或含NUL字元者同步throw(不改寫到別處)
 * @param {String} [opt.dir=null] 輸入狀態目錄字串
 * @param {String} [opt.name='ai-usage.json'] 輸入用量檔名字串，預設'ai-usage.json'
 * @param {Function} [opt.getDate=系統日期] 輸入日期函數()=>'YYYY-MM-DD'，預設隨系統時區(排程環境建議注入時區錨定者)；須為同步函數且回傳非空字串或數值(拋錯、回傳Promise或其他型別時退用預設，不外拋)
 * @param {Number} [opt.keepDays=14] 輸入保留天數正整數(1至4294967295之整數或其十進位數字字串)，預設14；undefined、null為未給；給了而無效(0、負數、小數、Infinity、'0x10'、空字串、布林、物件、超過上限、讀取拋錯等)同步throw 'invalid opt.keepDays: must be an integer between 1 and 4294967295'(它決定刪除哪些舊日，不靜默改用預設)
 * @param {Function} [opt.keyOf=(ev)=>ev.keyId||ev.providerId] 輸入計帳鍵函數(ev)=>String，決定粒度(金鑰或條目)，須為同步函數(拋錯或回傳Promise時退用預設，不外拋；同步回傳非字串或空字串者不計數)，預設優先keyId
 * @returns {Object} 回傳計數器物件，內含onEvent(可直接餵dispatch之onEvent)、bump(手動累加)、today(今日統計)與file(用量檔路徑)
 * @example
 *
 * import createUsageCounter from './src/wkf/createUsageCounter.mjs'
 *
 * let usage = createUsageCounter({ dir: './state' })
 * //let r = await dispatchAiFallback(prompt, { providers, onEvent: usage.onEvent })
 * //console.log(usage.today())
 * // => { today: '2026-08-18', byKey: { 'agnes:agnes-2.5-flash#0': 3 }, total: 3 }
 *
 * try {
 *     createUsageCounter({ dir: './state', keepDays: '90d' })
 * }
 * catch (err) {
 *     console.log(err.message)
 * }
 * // => invalid opt.keepDays: must be an integer between 1 and 4294967295
 *
 */
function createUsageCounter(opt = {}) {
    //opt, 只讀一般物件之自有屬性(帳本R-OWNOPT-1; file、dir為寫入目標, 非一般物件或不可讀即throw)
    //keepDays列於general: 其讀取拋錯不在此回'must be readable', 改由下方strictInt以同一訊息拒收
    let ro = readOwnOpt('w-dispatch-ai createUsageCounter', opt, ['file', 'dir', 'name', 'getDate', 'keepDays', 'keyOf'], ['keepDays'])
    if (ro.err !== '') {
        throw new Error(`createUsageCounter: ${ro.err}`)
    }
    opt = ro.o

    let file = stateFileOf('createUsageCounter', ro.src, 'ai-usage.json')
    let fileKey = path.resolve(file)
    let fileAbs = toAbsPath(file) //讀寫用建立當時定案之絕對路徑(帳本R-LATEPATH-1); 回傳之file維持原字串

    //預設日期為wsemi nowDay2str: 主機本機時區之今日'YYYY-MM-DD'(帳本R-DATE-1)
    let getDateIn = get(opt, 'getDate', null)
    if (!isfun(getDateIn)) {
        getDateIn = nowDay2str
    }
    //getDate為同步契約: 拋錯或回傳Promise(承接其rejection)皆退用預設——檔頭「執行期之記帳與查詢則不throw」;
    //回傳值須為非空字串或有限數值(作為日期鍵), 其餘(物件、已撤銷之Proxy等轉鍵時會執行使用者程式碼者)亦退用預設
    let getDate = () => {
        let h = callHookSync(() => getDateIn())
        let v = h.value
        let usable = h.state === 'value' && ((isstr(v) && v !== '') || (isnbr(v) && isenum(v)))
        return usable ? v : nowDay2str()
    }

    //keepDays, 次數類且至少1; 決定刪除哪些舊日, 故給了而無效(含讀取拋錯)即拋錯, 未給取14(帳本R-COUNT-1); 與readOwnOpt共用同一份讀取, 不重讀
    let keepDays = ro.src.strictInt('keepDays', 14, { use: 'count', min: 1 }, 'an integer between 1 and 4294967295')

    let dfKeyOf = (ev) => get(ev, 'keyId', null) || get(ev, 'providerId', '')
    let keyOfIn = get(opt, 'keyOf', null)
    if (!isfun(keyOfIn)) {
        keyOfIn = dfKeyOf
    }
    //keyOf為同步契約: 拋錯或回傳Promise(承接其rejection)皆退用預設;
    //同步回傳非字串者照舊不計數(交bump以空字串略過), 改以asText取值令判型不執行使用者程式碼(已撤銷之Proxy等不再外拋)
    let keyOf = (ev) => {
        let h = callHookSync(() => keyOfIn(ev))
        return (h.state === 'value') ? asText(h.value) : dfKeyOf(ev)
    }

    //sync, 讀檔並併入待併紀錄; 有待併紀錄且讀得到檔案者寫回, 寫成才移除待併紀錄(讀不到或寫入失敗者留待下次)。回傳併入後之內容(讀不到者只含待併紀錄)
    //trim: 寫回時是否只留最近keepDays天; 記帳(bump)為true, 查詢(today)為false而保留檔案內全部日期(見檔頭)
    let sync = (trim) => {
        let { readable, state: raw } = readStateJson(fileAbs)
        let pend = PENDING.get(fileKey)
        if (pend === undefined) {
            return raw
        }
        for (let [day, incs] of pend) {
            let old = ownRead(raw, day)
            let cur = isobj(old) ? old : {}
            for (let [key, n] of incs) {
                let c = ownRead(cur, key)
                setOwnKey(cur, key, (isenum(c) ? Number(c) : 0) + n)
            }
            setOwnKey(raw, day, cur)
        }
        if (readable) {
            let out = raw
            if (trim) {
                out = dtpick(raw, Object.keys(raw).sort().slice(-keepDays)) //只留最近keepDays天; ''鍵(本函數不會寫出)略過
            }
            let w = writeStateJson(fileAbs, out)
            if (get(w, 'error', undefined) === undefined) {
                PENDING.delete(fileKey)
            }
        }
        return raw
    }

    let bump = (key, n = 1) => {
        if (!isestr(key)) {
            return
        }
        n = castIntOr(n, 1, { use: 'count', min: 0 }) //累加量為次數類: iseint count(0～4294967295)才採用(用轉換值), 其餘(Infinity、字串'2x'、小數、負數)視為未給用1(修前不判型: 數字字串串接成'02'、Infinity寫檔變null; 帳本R-COUNT-1)
        let day = String(getDate())

        //先記入待併紀錄, 再與檔案內容合併寫回
        if (!PENDING.has(fileKey)) {
            PENDING.set(fileKey, new Map())
        }
        let pend = PENDING.get(fileKey)
        if (!pend.has(day)) {
            pend.set(day, new Map())
        }
        let incs = pend.get(day)
        incs.set(key, (incs.get(key) ?? 0) + n)
        sync(true)
    }

    return {

        file,

        //可直接餵dispatch之onEvent: 於type為'try'時依keyOf記帳。要同時掛自有回調, 於自有onEvent內轉呼叫本函數即可
        onEvent: (ev) => {
            if (get(ev, 'type', null) === 'try') {
                bump(keyOf(ev))
            }
        },

        //手動累加(不經事件之呼叫路徑用)
        bump,

        //今日各鍵用量統計
        today: () => {
            let raw = sync(false)
            let today = getDate()
            let cur = ownRead(raw, today)
            let byKey = isobj(cur) ? cur : {}
            let total = Object.values(byKey).reduce((a, b) => a + (isenum(b) ? Number(b) : 0), 0)
            return { today, byKey, total }
        },

    }
}


//PENDING, 行程內各用量檔(絕對路徑)尚未寫入檔案之增量: 檔案 → 日期 → 鍵 → 增量
let PENDING = new Map()


export default createUsageCounter
