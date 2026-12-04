import isestr from 'wsemi/src/isestr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import addDay from 'wsemi/src/addDay.mjs'
import time2msTZ from 'wsemi/src/time2msTZ.mjs'


// claudeLimitUntil.mjs — 由Claude Code官方額度訊息解析重置時刻(內部模組; Gitea #93; 帳本R-SPAWNGATE-6)
//
// 【只認實見字樣, 不猜】Claude Code訂閱撞額度時回: `You've hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)`
//   (使用端2026-11-06日誌實見; 分隔符為U+00B7, 日期為`月縮寫 日`, 時間為`h(am|pm)`或`h:mm(am|pm)`, 括號內為IANA時區名)。
//   本檔只解析這一形式(含`hit your <任意詞> limit`之詞變化); 無時區、無resets、無日期、無法解析之時區名一律回null(不入帳、回到逐次查詢)。
//   codex／antigravity之額度字樣本套件未見過, 不內建(由呼叫端經opt.quotaUntilOf注入, 見dispatchAiFallback.mjs)。
//   此為與failureKind.mjs「對claude官方字樣之例外」同理之唯一內建字樣: 官方字串、版本間穩定度未知, 解析不到時只是少一次入帳。
//
// 【時間推算】括號內時區之牆上時間以wsemi time2msTZ換算為絕對時刻(含夏令時間; 本檔不自寫偏移推算與曆法; 帳本R-DATE-1)。
//   不存在之本地時刻(夏令空窗、整日被跳過之日)回null: time2msTZ之'reject'回null而'compatible'與'later'同值(皆往後推)即空窗。
//   夏令重疊(同一牆上時間出現兩次)時回其中之一: 撥慢後之UTC偏移為負之時區(America/*等)取較早之時刻, 零或正者(歐洲、澳洲等)取較晚之時刻
//   (帳本R-DATE-1)。
//   無效時區名、不存在之日期(如2月30日)、所載日期之年份超出0000～9999者, time2msTZ回null, 本檔亦回null。
//   年份未載: 在{本年前一年, 本年, 次年}中取「不早於現在(減約兩天寬限)」之最近年份, 以跨年(12月底讀到1月初)正確; 年份只憑日期粗算選定, 不因該年該時刻不存在(夏令間隙)而改推次年;
//   若所載時刻精確換算後落在現在之前(剛過去約兩天內的過時文字或時鐘誤差)或不存在, 回null(不往次年推, 免把已過期的訊息變成封鎖約一年再被截斷為8天的帳)。
//   現在之年份小於1者回null(前一年不可表示, 略過之會誤取次年)。
// 【上限】回傳值最晚為現在加capMs(預設8天; 週額度重置最遠7天), 逾者截斷。


//月縮寫(取前3碼小寫)對照月份(1起)
let MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }

//實見字樣: hit your <詞> limit · resets <Mon D>, <h[:mm]am|pm> (<IANA tz>)
let LIMIT_RE = /hit your [^·∙\n]*?limit[^·∙\n]*[·∙]\s*resets\s+([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{1,2})(?::(\d{2}))?\s*([ap]m)\s*\(([^)\n]+)\)/i

//預設上限與過時容忍(粗算選年時對「牆上時間當UTC」之寬限: 36小時加時區最大偏移14小時, 約兩天)
let DEFAULT_CAP_MS = 8 * 86400000
let STALE_MS = 50 * 3600000


//兩位補零(月、日、時、分)
let pad2 = (v) => String(v).padStart(2, '0')

//年、月欄位組日字串; 年超出0000～9999者組出之字串不合格式, 由wsemi函數判無效
let dayStr = (y, mo, d) => `${String(y).padStart(4, '0')}-${pad2(mo)}-${pad2(d)}`


/**
 * 某時區之牆上時間轉絕對時刻(不存在之本地時刻回null; 夏令重疊時取其一, 見檔頭【時間推算】)
 *
 * @param {String} wall 輸入牆上時間字串'YYYY-MM-DDTHH:mm:ss'
 * @param {String} tz 輸入IANA時區名
 * @returns {Number|null} 回傳絕對時刻毫秒，日期或時區無效、時刻不存在回傳null
 */
function wallToUtc(wall, tz) {
    let u = time2msTZ(wall, tz, { disambiguation: 'reject' })
    if (u !== null) {
        return u //唯一
    }
    //以下為夏令空窗、夏令重疊或日期／時區無效
    let c = time2msTZ(wall, tz) //未給disambiguation即'compatible'
    let l = time2msTZ(wall, tz, { disambiguation: 'later' })
    if (c === l) {
        return null //空窗('compatible'與'later'同為往後推)或無效(兩者皆null)
    }
    //夏令重疊: c較早、l較晚; l之UTC偏移 = 牆上時間當UTC - l, 零或正取l, 負取c
    return l <= time2msTZ(wall, 'UTC') ? l : c
}


/**
 * 由Claude Code官方額度訊息文字解析重置時刻
 *
 * @param {String} text 輸入文字(失敗結果之error／stderr／stdout串接)
 * @param {Number|Date} [now=Date.now()] 輸入「現在」(毫秒或Date)，供年份推定與上限截斷
 * @param {Object} [opt={}] 輸入設定物件
 * @param {Number} [opt.capMs=691200000] 輸入上限毫秒(8天)，逾者截斷為現在加上限
 * @returns {String|null} 回傳重置時刻ISO字串；不符實見字樣、日期或時區無效、時刻不存在、所載時刻剛過去(約兩天內，見檔頭【時間推算】)時回傳null
 * @example
 *
 * import claudeLimitUntilOf from './src/claudeLimitUntil.mjs'
 *
 * console.log(claudeLimitUntilOf('You\'ve hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)', Date.UTC(2026, 10, 6, 4, 0, 0)))
 * // => 2026-11-09T09:00:00.000Z
 *
 */
function claudeLimitUntilOf(text, now = Date.now(), opt = {}) {
    if (!isestr(text)) {
        return null
    }
    //now須為Date或有效數字(isenum; null等視為無效, 不當成0), capMs須為有效正數(數字字串亦可)
    let nowRaw = now instanceof Date ? now.getTime() : now
    if (!isenum(nowRaw)) {
        return null
    }
    let nowMs = Number(nowRaw)
    let capMs = isenum(opt?.capMs, { gt: 0 }) ? Number(opt.capMs) : DEFAULT_CAP_MS

    let m = LIMIT_RE.exec(text)
    if (!m) {
        return null
    }
    let mo = MONTHS[m[1].slice(0, 3).toLowerCase()]
    let d = Number(m[2])
    let h12 = Number(m[3])
    let mi = m[4] === undefined ? 0 : Number(m[4])
    if (mo === undefined || h12 < 1 || h12 > 12 || mi > 59) {
        return null
    }
    let h = (h12 % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0)
    let tz = m[6].trim()
    let hms = `T${pad2(h)}:${pad2(mi)}:00`

    //年份: 先以「牆上時間當UTC」粗算選年(不依賴時區換算是否成功, 免因夏令間隙等使該年失效而被推到次年), 取不早於「現在減容忍」之最近年份, 再精確換算
    let y0 = new Date(nowMs).getUTCFullYear()
    if (!(y0 >= 1)) {
        return null //前一年不可表示(超出Date範圍之now為NaN)
    }
    //粗算: 自當月1日加(d - 1)日, 日超出當月者依曆法進位(如平年之2月29日以3月1日比較, 其後精確換算判不存在); 超出9999年者不入選
    let y = [y0 - 1, y0, y0 + 1].find((yy) => {
        let rough = time2msTZ(`${addDay(dayStr(yy, mo, 1), d - 1)}${hms}`, 'UTC')
        return rough !== null && rough >= nowMs - STALE_MS
    })
    if (y === undefined) {
        return null
    }
    let t = wallToUtc(`${dayStr(y, mo, d)}${hms}`, tz)
    if (t === null || t < nowMs) {
        return null //日期、時區無效或時刻不存在, 或落在剛過去(過時文字／時鐘誤差): 不猜
    }
    return new Date(Math.min(t, nowMs + capMs)).toISOString()
}


export default claudeLimitUntilOf
export { LIMIT_RE, DEFAULT_CAP_MS }
