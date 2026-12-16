import isestr from 'wsemi/src/isestr.mjs'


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


//簽章行: `permission requested: <類別> (<樣式>); auto-rejecting`(類別為英數與底線; 樣式可含括號)
let RE_DENY_LINE = /permission requested:\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\((.*)\)\s*;\s*auto-rejecting/

//ANSI色碼(刻意比對控制字元ESC以去除色碼)
// eslint-disable-next-line no-control-regex
let RE_ANSI = /\u001b\[[0-9;]*m/g

//單行與緩衝上限(逐行判讀, 超長行不判)
let LINE_MAX = 4000

//doom_loop: opencode對「同一工具以相同輸入連續3次」之詢問類別(見檔頭【doom_loop】)
let DOOM_LOOP = 'doom_loop'


/**
 * 判讀單一行是否為「ask被自動拒絕」之簽章行
 *
 * @param {String} line 輸入一行文字(可含ANSI色碼)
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
    let m = RE_DENY_LINE.exec(line.replace(RE_ANSI, ''))
    if (m === null) {
        return null
    }
    return { category: m[1], pattern: m[2].trim() }
}


/**
 * 建立stderr簽章監看器：逐區塊餵入(push)，跨區塊之行於收到換行時才判；結束時(hit、doom)並判殘留之末行
 *
 * hit只記第一個簽章行；doom另記第一個類別為doom_loop之簽章行(不論其前是否已有他類別之簽章行: 他類被拒後續跑、其後才遇doom_loop者仍須辨識)；reset於每次嘗試(spawn)前呼叫
 *
 * @returns {Object} 回傳物件，內含push(str)、reset()、hit()(回傳第一個簽章行{ category, pattern }或null)、doom()(回傳第一個doom_loop簽章行{ category, pattern }或null)
 */
function createDenyWatch() {
    let buf = ''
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
    let flushTail = () => {
        if (buf !== '' && doom === null) {
            take(parseDenyLine(buf))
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
                take(parseDenyLine(buf.slice(0, i)))
                buf = buf.slice(buf.indexOf('\n', i) + 1)
                if (doom !== null) {
                    break
                }
                i = buf.search(/\r?\n/)
            }
            if (buf.length > LINE_MAX) {
                buf = buf.slice(-LINE_MAX) //未換行之超長殘留只留尾端, 不無限累積
            }
        },
        reset: () => {
            buf = ''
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


export { parseDenyLine, createDenyWatch, DOOM_LOOP }
