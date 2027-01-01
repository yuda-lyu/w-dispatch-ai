import isestr from 'wsemi/src/isestr.mjs'
import stripVt from './stripVt.mjs'


// opencodeDeny.mjs — opencode之`ask`權限被自動拒絕(整個工作階段結束、離開碼仍為0)之判讀(2026-11-22 排程第454項; 帳本R-OCDENY-1)
//
// 【現象(2026-11-13實測, 技能dispatch-opencode〈ask被自動拒絕＝整個工作階段結束〉; opencode 1.19.5)】`opencode run`未加--auto時, 收到權限詢問(ask)即自動拒絕,
//   stderr印`permission requested: <類別> (<樣式>); auto-rejecting`, 工具端得`PermissionRejectedError`('The user rejected permission to use this specific tool call.');
//   工作階段處理器於該步驟結束後即停止(不再進下一步), 模型沒機會回最後一句話, 離開碼0——轉接器修前多半回ok:true(空回覆被validate:'nonempty'擋下者為validation),
//   與「權限不足是exit 0之假成功」同型。規則明訂deny者之錯誤為另一種(PermissionDeniedError, 訊息'The user has specified a rule…'), 不設blocked、工作階段續跑, 不屬此類。
//   `config.experimental.continue_loop_on_deny: true`可令被拒只把錯誤交回模型、工作階段續跑(本套件opt.continueLoopOnDeny併入注入之config, 預設不開)。
//
// 【兩種判讀來源(皆不執行任何外部程式、不讀日誌檔)】
//   ①事件流(`--format json`, opt.detectTruncation時由轉接器自加或呼叫端自給): 最後一筆事件為step_finish、其reason為tool-calls、該步內有status為error且訊息含`rejected permission`之tool_use——
//      精確(自行續跑者之最後一步為stop, 不誤判); 判讀見parseOpencodeEvents.mjs之denied欄。
//   ②stderr之簽章行(本檔createDenyWatch): 預設輸出格式下由stderr逐行判讀; 只在「stdout為空」時採信(模型沒機會回話)——stdout非空者可能是續跑(如使用者自己之opencode設定已開continue_loop_on_deny)而不誤判。
//
// 【處置】判定被拒結束者, 失敗結果改標errorType 'denied'(error以'PERMISSION_DENIED:'開頭, 另帶failureDetail與deniedTool／deniedRule): 屬規則決定(同規則下模型再發同樣之呼叫必被拒),
//   與金鑰無關、同一請求換金鑰必然再被拒——遞補層整組跳過、改派下一條目。唯讀條目(OC_READONLY: edit deny、bash ask)不加continueLoopOnDeny:
//   加了則被鎖擋下之回覆變成「看似成功」而遞補鏈不換家(技能所載之實測)。
//
// 【doom_loop: 離開碼非0之被拒(2026-12-15 da1221第3項; 帳本R-OCDENY-2)】opencode見同一工具以相同輸入連續3次即詢問類別doom_loop(預設規則為ask), 非互動時同樣自動拒絕,
//   stderr印同格式簽章行`permission requested: doom_loop (<工具名>); auto-rejecting`, 但此詢問發生在工作階段處理器(尚未進入工具執行), 拒絕即拋錯使工作階段以**離開碼1**結束
//   (使用端回報; 與上列「工具端得PermissionRejectedError、工作階段於該步結束後停止而離開碼0」之路徑不同)。修前只對「成功」與「僅驗證失敗」之結果判denied, 此情形回errorType 'exec'(`Exit code 1: …`), 使用者看不出成因;
//   `config.experimental.continue_loop_on_deny`管不到它(該旗標只管工具端被拒後續跑)。判定: 離開碼為非0之數值、errorType為exec(非逾時、非額度等已判明之原因)、stderr任一行為doom_loop之簽章行
//   (不論其前是否已有他類別之簽章行; createDenyWatch之doom())→ errorType 'denied'、deniedRule `doom_loop (<工具名>)`、error寫明成因與處置(config.permission加doom_loop: 'allow'; 真迴圈以timeoutMs收住)。
//   不要求stdout為空(離開碼非0已表示工作階段被拋錯中止, 非「被拒後續跑」)。
// 【其他類別於離開碼非0時不判denied(2026-12-15 da1221第3項之結論; 由簽章行格式與本套件既有判定推論, 未以真opencode實測)】其他類別之詢問發生在工具執行內, 被拒只使該工具呼叫失敗(模型可續跑或工作階段於該步後結束), 離開碼為0;
//   離開碼非0代表另有原因(額度、429、當機、使用者設定之逾時…), 簽章行只是同一輸出中先出現過之無關訊息——改標denied會遮蔽真因, 並令遞補層整組跳過(本應逐把換金鑰或另行處置之失敗被誤跳)。
//   既有案(unit-opencodeDeny.test.mjs 之 denied-exit1: external_directory簽章行加離開碼1 → exec)即釘住此判定; doom_loop為唯一之特例, 因其本身即「導致離開碼非0」之原因。
//
// 【簽章跨多行(2027-01-01, 回饋 #188; 帳本R-OCDENY-3)】opencode把被拒之樣式原樣印出: shell指令含換行者, 簽章之起首`permission requested: <類別> (`與結尾`); auto-rejecting`落在不同行,
//   逐行判讀認不出, 結果為validation而非denied。故起首行符合而同一行沒有結尾者, 續併其後各行至結尾出現; 樣式以\n連接(CRLF之\r去除)。
//   ①嚴格程度與單行相同: 起首與結尾之字樣皆須出現才算, 只有其一者不判。
//   ②併接中每一行仍先單獨判讀: 本身即完整簽章者照單行採用並放棄併接; 出現另一個起首者改由該行重新併接——前者不完整時, 不致把其後之正常簽章併掉。
//   ③上限為SPAN_LINES_MAX行或SPAN_CHARS_MAX字元, 逾限即放棄併接, 由下一行重新判讀。未見結尾而行程結束者不判。


//簽章行: `permission requested: <類別> (<樣式>); auto-rejecting`(類別為英數與底線; 樣式可含括號; 樣式以[\s\S]而非.比對: 後者不收\r、U+2028、U+2029, 指令含此等換行字元時即認不出)
let RE_DENY_LINE = /permission requested:\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\(([\s\S]*)\)\s*;\s*auto-rejecting/

//跨多行之簽章(見檔頭【簽章跨多行】): 起首行(取類別與該行之樣式部分)與結尾行(取結尾前之樣式部分)
let RE_DENY_HEAD = /permission requested:\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\(([\s\S]*)$/
let RE_DENY_TAIL = /^([\s\S]*)\)\s*;\s*auto-rejecting/

//單行與緩衝上限(逐行判讀, 超長行不判)
let LINE_MAX = 4000

//跨多行之併接上限: 行數與總字元數(後者同Linux單一命令列參數之上限128 KB; Windows之命令列上限32767字元更小)
let SPAN_LINES_MAX = 2000
let SPAN_CHARS_MAX = 131072

//doom_loop: opencode對「同一工具以相同輸入連續3次」之詢問類別(見檔頭【doom_loop】)
let DOOM_LOOP = 'doom_loop'


/**
 * 判讀單一行是否為「ask被自動拒絕」之簽章行
 *
 * @param {String} line 輸入一行文字(可含色碼、清行、游標移動等終端控制序列)
 * @returns {Object|null} 回傳{ category, pattern }(類別與樣式字串)，非簽章行回傳null
 * @example
 *
 * import { parseDenyLine } from './src/opencodeDeny.mjs'
 *
 * console.log(parseDenyLine('permission requested: external_directory (C:/x/*); auto-rejecting'))
 * // => { category: 'external_directory', pattern: 'C:/x/*' }
 *
 * console.log(parseDenyLine('Error: something else'))
 * // => null
 *
 */
function parseDenyLine(line) {
    if (!isestr(line) || line.length > LINE_MAX) {
        return null
    }
    let m = RE_DENY_LINE.exec(stripVt(line)) //去終端控制序列而非只去色碼: 清行、游標移動等控制碼夾在簽章字樣之間時, 只去色碼即認不出(見stripVt.mjs)
    if (m === null) {
        return null
    }
    return { category: m[1], pattern: m[2].trim() }
}


/**
 * 判讀單一行是否為跨多行簽章之起首(`permission requested: <類別> (<樣式之前段>`)
 *
 * @param {String} line 輸入一行文字，須已確認其本身不是完整之簽章行
 * @returns {Object|null} 回傳併接狀態{ category, segs(各行之樣式部分字串陣列), size(已併字元數) }，非起首回傳null
 */
function openSpan(line) {
    if (line.length > LINE_MAX) {
        return null
    }
    let m = RE_DENY_HEAD.exec(stripVt(line))
    return m === null ? null : { category: m[1], segs: [m[2]], size: line.length }
}


/**
 * 判斷併接再加一行是否逾上限
 *
 * @param {Object} span 輸入併接狀態
 * @param {String} line 輸入一行文字
 * @returns {Boolean} 回傳是否逾行數或總字元數上限布林值
 */
function isSpanFull(span, line) {
    return span.segs.length >= SPAN_LINES_MAX || span.size + line.length > SPAN_CHARS_MAX
}


/**
 * 判讀一行是否為併接中之簽章之結尾(`<樣式之後段>); auto-rejecting`)
 *
 * @param {Object|null} span 輸入併接狀態，null代表未在併接
 * @param {String} line 輸入一行文字
 * @returns {Object|null} 回傳{ category, pattern(各行以\n連接並去頭尾空白) }，未在併接、逾上限或非結尾回傳null
 */
function closeSpan(span, line) {
    if (span === null || isSpanFull(span, line)) {
        return null
    }
    let m = RE_DENY_TAIL.exec(stripVt(line))
    return m === null ? null : { category: span.category, pattern: [...span.segs, m[1]].join('\n').trim() }
}


/**
 * 建立stderr簽章監看器：逐區塊餵入(push)，跨區塊之行於收到換行時才判；結束時(hit、doom)並判殘留之末行；簽章本身跨多行者併接後判(見檔頭【簽章跨多行】)
 *
 * hit只記第一個簽章行；doom另記第一個類別為doom_loop之簽章行(不論其前是否已有他類別之簽章行: 他類被拒後續跑、其後才遇doom_loop者仍須辨識)；reset於每次嘗試(spawn)前呼叫
 *
 * @returns {Object} 回傳物件，內含push(str)、reset()、hit()(回傳第一個簽章行{ category, pattern }或null)、doom()(回傳第一個doom_loop簽章行{ category, pattern }或null)
 */
function createDenyWatch() {
    let buf = ''
    let span = null //併接中之跨多行簽章(openSpan之回傳), 未在併接為null
    let found = null
    let doom = null
    let take = (p) => {
        if (p === null) {
            return
        }
        if (found === null) {
            found = p
        }
        if (doom === null && p.category === DOOM_LOOP) {
            doom = p
        }
    }
    let takeLine = (line) => {
        let p = parseDenyLine(line) ?? closeSpan(span, line)
        if (p !== null) {
            span = null
            take(p)
            return
        }
        let head = openSpan(line)
        if (head !== null) {
            span = head
            return
        }
        if (span === null || isSpanFull(span, line)) {
            span = null //逾上限: 放棄併接, 由下一行重新判讀
            return
        }
        span.segs.push(stripVt(line))
        span.size += line.length
    }
    let flushTail = () => {
        if (buf !== '' && doom === null) {
            take(parseDenyLine(buf) ?? closeSpan(span, buf)) //只判不改併接狀態: hit、doom可重複呼叫
        }
    }
    return {
        push: (str) => {
            if (!isestr(str) || doom !== null) { //doom已記者(其必同為first)不再需要判讀; 只有first而無doom時續判, 以便其後之doom_loop
                return
            }
            buf += str
            let i = buf.search(/\r?\n/)
            while (i >= 0) {
                takeLine(buf.slice(0, i))
                buf = buf.slice(buf.indexOf('\n', i) + 1)
                if (doom !== null) {
                    break
                }
                i = buf.search(/\r?\n/)
            }
            if (span !== null && isSpanFull(span, buf)) {
                span = null //併接中之未完行已逾上限: 同上放棄併接
            }
            if (span === null && buf.length > LINE_MAX) {
                buf = buf.slice(-LINE_MAX) //未換行之超長殘留只留尾端, 不無限累積(併接中者不裁: 裁掉前段即得到殘缺之樣式, 總長另受SPAN_CHARS_MAX限制)
            }
        },
        reset: () => {
            buf = ''
            span = null
            found = null
            doom = null
        },
        hit: () => {
            flushTail()
            return found
        },
        doom: () => {
            flushTail()
            return doom
        },
    }
}


export { parseDenyLine, createDenyWatch, DOOM_LOOP, SPAN_LINES_MAX, SPAN_CHARS_MAX }
