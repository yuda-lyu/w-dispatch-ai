import os from 'os'
import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import sep from 'wsemi/src/sep.mjs'
import fsReadText from 'wsemi/src/fsReadText.mjs'
import fsDeleteFileSafe from 'wsemi/src/fsDeleteFileSafe.mjs'
import genTmpFilePath from 'wsemi/src/genTmpFilePath.mjs'
import execCli from 'wsemi/src/execCli.mjs'
import strCompareForVersion from 'wsemi/src/strCompareForVersion.mjs'
import readTimerMs from '../readTimerMs.mjs'
import { readStrOpt } from '../readSafeOpt.mjs'
import { isSpawnFail } from '../getErrorType.mjs'
import { failReasonOf, TIMEOUT_REASONS } from '../failReason.mjs'
import readEmail from './readEmail.mjs'
import toQuotaLabel from './toQuotaLabel.mjs'
import toQuotaWindow from './toQuotaWindow.mjs'
import toQuotaResult from './toQuotaResult.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import { mergeOwn } from '../ownObj.mjs'
import toAbsPath from '../toAbsPath.mjs'
import { REASON_UNEXPECTED } from '../callUserFn.mjs'


// getQuotaAntigravity.mjs — 查詢Antigravity(Google側, agy CLI)帳號之當前額度
//
// 【資料來源: agy自身之print模式(官方、無頭、不碰憑證), 2026-09-05本機實測(agy 1.1.27)】
//   `agy -p "/usage" --output-format json` 回 {status:'SUCCESS', num_turns:0, usage:{全零},
//     command:{name:'usage', data:{groups:[{name:'Gemini Models', buckets:[
//       {id:'gemini-weekly', window:'weekly', remaining_fraction, reset_time, description}, {id:'gemini-5h', window:'5h', ...}]},
//       {name:'Claude and GPT models', buckets:[{id:'3p-weekly',...},{id:'3p-5h',...}]}]}}}
//   【群組與窗口由agy依方案決定, 不設定數(2026-10-16以agy 1.4.0再實測)】該日Pro方案為三個群組: 上列兩群組外另有
//     {name:'Gemini 4 Argon', description:'For paid Pro plans, Argon quota is separate. Higher Argon quota (included as part of the larger
//     Gemini quota bucket) is available on Ultra plans.', buckets:[{id:'gemini-argon-wtu-weekly', window:'weekly', description:'You have used some ...'}]}——
//     **只有7天窗口、無5小時窗口**, 且額度與Gemini群組分開(以前後對照實測獨立); Ultra方案依官方描述計入Gemini群組(Ultra實際回應未見, 未驗證)。
//     群組description只列人類可讀之家族名(Argon群組之description不列任何模型), `/usage`不含「模型→群組」之對應(`/quota`為`/usage`之別名),
//     故本函數不推斷模型與群組之對應, 窗口一律回出, 由呼叫端以scope(群組顯示名)選取。桶之description隨用量狀態出現, 不進窗口信封(留於raw.usage)。
//   agy CHANGELOG 1.1.11原文: 「-p "/usage", /quota, /credits ... emit a structured payload under
//   --output-format json ... without starting an agent turn, spending quota, or leaving a conversation behind」。
//   帳號email: 同一次spawn加`--log-file <暫存檔>`, log內有`applyAuthResult: email=..., authMethod=consumer`(1.4.0行尾多`, quotaProject=`, 正則仍相容)。
//   耗時1.1.27實測5~8秒(agy啟動、認證、loadCodeAssist與fetchAvailableModels兩個後端往返)、1.4.0實測約3~4秒, 預設逾時仍取較寬。
//
// 【為何不走Gemini CLI憑證或Code Assist端點】Google已於2026-06-18終止Gemini CLI對個人層之服務;
//   ~/.gemini/google_accounts.json與oauth_creds.json為舊Gemini CLI所留, 實測其帳號
//   與agy實際登入帳號不同, 且打Code Assist端點回403; 同類工具為此各自借token
//   (讀IDE之state.vscdb、讀Windows認證管理員、掃agy二進位取client secret、自建OAuth登入),
//   全屬未公開之內部格式與灰色地帶。agy既已提供官方無頭介面, 上述路徑一概不做。
//
// 【版本閘門】1.1.11之前的agy會把「/usage」當一般prompt起一個agent turn(耗額度、留對話),
//   故先以`agy --version`把關(實測<1秒), 低於門檻即回unsupported而非冒險執行。
//
// 【Git Bash陷阱(僅影響手動測試)】MSYS會把以斜線開頭之參數「/usage」轉譯成Windows路徑
//   (C:/Program Files/Git/usage), agy收到路徑字串就當成prompt執行; Node之spawn無此轉譯,
//   本函數不受影響, 但在Git Bash手動驗證須加MSYS_NO_PATHCONV=1。


//預設值
let SOURCE = 'agy-print-usage'
let DEFAULT_EXE = 'agy'
let DEFAULT_TIMEOUT_MS = 60000
let MIN_VERSION = '1.1.11'
let INSTALL_HINT = 'see https://antigravity.google/docs/cli/ for install and login' //未能啟動時之指引, 版本把關與agyPrint共用


//isTimeoutExec, execCli失敗結果是否為逾時: 帶failReason者(wsemi 1.9.114起)依結構化欄位('timeout'、'stuck'), 不比對error文字(2026-12-15 da1221第2項);
//無failReason者(非execCli結果)照舊以error含timeout字樣(不分大小寫)判定
function isTimeoutExec(r) {
    let fr = failReasonOf(r)
    return fr !== null ? TIMEOUT_REASONS.includes(fr) : /timeout/i.test(get(r, 'error', ''))
}


//各窗口字串對應之秒數; 未列者以正則解析Nh/Nd, 皆不成則null(標籤退回桶名)
let WINDOW_SECONDS = {
    '5h': 18000,
    'five_hour': 18000,
    'five-hour': 18000,
    'weekly': 604800,
    'week': 604800,
    'daily': 86400,
    'day': 86400,
}


/**
 * 由桶之window字串推得窗口秒數
 *
 * @param {String} w 輸入window字串, 例如'5h'、'weekly'
 * @returns {Number|null} 回傳秒數, 無法推得回傳null
 */
function windowToSeconds(w) {
    if (!isestr(w)) {
        return null
    }
    let k = w.trim().toLowerCase()
    if (WINDOW_SECONDS[k] !== undefined) {
        return WINDOW_SECONDS[k]
    }
    let m = k.match(/^(\d+)\s*(h|hr|hour|hours|d|day|days|m|min|minutes)$/)
    if (!m) {
        return null
    }
    let n = Number(m[1])
    if (/^h/.test(m[2])) {
        return n * 3600
    }
    if (/^d/.test(m[2])) {
        return n * 86400
    }
    return n * 60
}


/**
 * 將群組內之單一桶正規化為統一窗口物件
 *
 * @param {Object} g 輸入群組物件
 * @param {Object} b 輸入桶物件
 * @returns {Object|null} 回傳統一窗口物件, 桶無id回傳null; 無剩餘比例或比例無法解讀(非有限數)仍產出窗口, usedPercent與remainingPercent為null、severity為空字串(不假造; disabled為true者severity仍為disabled)
 */
function fromBucket(g, b) {

    let key = get(b, 'id', '')
    if (!isestr(key)) {
        return null
    }

    //usedPercent, 由剩餘比例反推; 文件載明可能為數值或字串, 只採有效數字(wsemi isenum: 有限之十進位數字或其字串; '0x10'、'Infinity'、1e400、下溢為0之'1e-400'皆視為未知,
    //免假造「剩餘100%」或「已用100%」); 有限但越界者(1.7、1e306、-0.2)先夾至0~1再換算, 免極大值使(1-v)*100溢位而與1.7之結果不一致
    let rf = get(b, 'remaining_fraction', null)
    let usedPercent = null
    if (isenum(rf)) {
        let v = Math.min(1, Math.max(0, Number(rf)))
        usedPercent = Math.round((1 - v) * 100 * 100) / 100 //不用wsemi round: 理由同toQuotaWindow之remainingPercent
    }

    //scope與label, 群組名為範圍; 窗口秒數可推得時標籤為「5小時(Gemini Models)」, 否則退回桶名
    let scope = get(g, 'name', '')
    if (!isestr(scope)) {
        scope = ''
    }
    let windowSeconds = windowToSeconds(get(b, 'window', ''))
    let base = toQuotaLabel(windowSeconds)
    if (base === '') {
        base = get(b, 'name', '')
        if (!isestr(base)) {
            base = key
        }
    }
    let label = scope === '' ? base : `${base}(${scope})`

    //severity, 停用須明示; 其餘交toQuotaWindow由usedPercent推導(用罄exhausted/其餘normal/比例未知則空字串, 三家一致, 不把「未知」標成normal)
    let severity = ''
    if (get(b, 'disabled', false) === true) {
        severity = 'disabled'
    }

    return toQuotaWindow({
        key,
        label,
        windowSeconds,
        usedPercent,
        resetAt: get(b, 'reset_time', ''),
        scope,
        active: false,
        severity,
    })
}


/**
 * 執行agy之print模式讀取型slash指令並解析其JSON回應
 *
 * @param {String} exe 輸入agy執行檔
 * @param {String} cmd 輸入slash指令字串, 例如'/usage'
 * @param {Object} o 輸入設定物件{timeoutMs, cwd, logFile}
 * @returns {Promise} 回傳物件{ok, data, response, stderr, error, errorType, code}
 */
async function agyPrint(exe, cmd, o) {

    let args = []
    if (isestr(o.logFile)) {
        args.push('--log-file', o.logFile)
    }
    //--print-timeout恆>=外層timeoutMs(ceil且下限5秒; timeoutMs已由getQuotaAntigravity以castTimerMs判定為1～2147483647之整數, 不超出agy可解析之duration範圍),
    //且agy計時自其啟動完成後才起算, 故外層必先到時(真agy加--print-timeout 1s仍完整回3群組, 2026-10-16實測); 與dispatchAntigravity之+30s推導同一原則
    args.push('-p', cmd, '--output-format', 'json', '--print-timeout', `${Math.max(5, Math.ceil(o.timeoutMs / 1000))}s`)

    let r = await execCli(exe, args, mergeOwn({ timeoutMs: o.timeoutMs, cwd: o.cwd })) //交wsemi execCli之選項物件: 無原型之自有鍵物件(wsemi 1.9.114起execCli只讀自有屬性; 見ownObj.mjs mergeOwn)

    //stdout最後一行非空者為JSON
    let last = sep(String(get(r, 'stdout', '')), '\n').pop() || ''
    let j = null
    try {
        j = JSON.parse(last)
    }
    catch (err) {}

    if (!r.ok) {
        let tail = String(get(r, 'stderr', '')).trim().slice(-300)
        let errorType = isTimeoutExec(r) ? 'timeout' : 'exit'
        let spawnFail = isSpawnFail(r)
        if (spawnFail) {
            errorType = 'notfound' //子進程未能啟動(執行檔不存在或無法執行), 與版本把關同歸notfound(判準見getErrorType.mjs之isSpawnFail)
        }
        if (/not logged in|login|sign in|authenticate/i.test(tail)) {
            errorType = 'auth'
        }
        return { ok: false, data: null, response: '', stderr: tail, error: `agy ${cmd} failed: ${get(r, 'error', '')}${tail ? ` | stderr: ${tail}` : ''}${spawnFail ? `; ${INSTALL_HINT}` : ''}`, errorType, code: get(r, 'code', null) }
    }

    if (j === null) {
        return { ok: false, data: null, response: '', stderr: '', error: `agy ${cmd} stdout is not JSON: ${last.slice(0, 200)}`, errorType: 'parse', code: r.code }
    }

    //防呆: 若agy把指令當成prompt執行(num_turns>0或無command), 代表版本過舊或slash展開被停用
    let numTurns = get(j, 'num_turns', 0)
    let cname = get(j, 'command.name', '')
    if (!isestr(cname) || isenum(numTurns, { gt: 0 })) {
        return { ok: false, data: null, response: get(j, 'response', ''), stderr: '', error: `agy did not handle ${cmd} as a slash command (num_turns=${numTurns}); version may be below ${MIN_VERSION} or --disable-slash-commands is set; this call may have consumed quota`, errorType: 'unsupported', code: r.code }
    }

    if (get(j, 'status', '') !== 'SUCCESS') {
        return { ok: false, data: get(j, 'command.data', null), response: get(j, 'response', ''), stderr: '', error: `agy ${cmd} reported status=${get(j, 'status', '')}: ${String(get(j, 'response', '')).slice(0, 200)}`, errorType: 'exit', code: r.code }
    }

    return { ok: true, data: get(j, 'command.data', null), response: get(j, 'response', ''), stderr: '', error: '', errorType: '', code: r.code, raw: j }
}


/**
 * 查詢Antigravity(Google側, agy CLI)帳號之當前額度
 *
 * 以agy自身之print模式取得額度(官方、無頭、不碰憑證)：`agy -p "/usage" --output-format json`，
 * 並以同一次執行之`--log-file`取得登入帳號email。
 * 額度綁定本機agy之登入憑證，email參數之作用為比對——不符時ok為false且matched為false；
 * 未給email時不比對。本函數不會reject，一律以結果物件之ok與error欄位回報成敗；未預期之例外(例如agy回應之值無法轉字串)回ok為false、errorType為parse，訊息為固定詞彙不含例外文字。
 * 暫存log檔名產生失敗時不帶`--log-file`照查，只是取不到登入帳號(email為空字串；給了email者因比對不到而ok為false)。
 * 群組與窗口由agy依方案決定、不設定數：每個有id之桶產出一個窗口(key為桶id原值、scope為群組顯示名)，群組可只有單一窗口(例如2026-10-16 agy 1.4.0之「Gemini 4 Argon」群組只有7天窗口)，不補造不存在之窗口；
 * `/usage`不載明模型與群組之對應，本函數不推斷，窗口一律回出，呼叫端以scope尋找所需群組，找不到須視為未知而非有額度；
 * 回應無groups陣列、有群組卻無任何群組帶buckets陣列、或有桶卻一個窗口也讀不出時視為格式已變，回ok為false且errorType為parse(withCredits已查得之點數仍保留)；groups為空陣列或所有群組buckets皆空陣列＝agy未回報任何限額(ok為true、windows為空，各scope皆缺席＝未知)；只有部分群組改名者不報錯，表現為該scope缺席
 *
 * @param {String} [email=''] 輸入欲查詢之帳號email字串，預設''代表不比對而直接回報本機當前帳號；給了而非字串(例如把設定物件誤放在第一個引數)回ok false、errorType 'params'，不起子行程
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {String} [opt.exe='agy'] 輸入agy執行檔名稱或路徑字串，預設'agy'
 * @param {Boolean} [opt.checkVersion=true] 輸入是否先以`agy --version`把關版本布林值，低於1.1.11即回unsupported而不執行(舊版會把/usage當prompt跑而耗額度)，預設true
 * @param {Boolean} [opt.withCredits=false] 輸入是否另執行`/credits`取得G1點數餘額布林值，會多一次約5秒之啟動，預設false
 * @param {String} [opt.cwd=os.tmpdir()] 輸入子進程工作目錄字串，預設系統暫存目錄以免在專案目錄留下痕跡
 * @param {Number} [opt.timeoutMs=60000] 輸入單次agy執行之逾時毫秒正整數，預設60000(agy啟動加兩個後端往返實測5~8秒)
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok、provider('antigravity')、email(agy登入帳號)、matched、plan(空字串，/usage不提供方案別)、planTier(空字串)、source('agy-print-usage')、windows(agy回報之各群組各桶窗口，通常為5小時與7天，群組可只有其一，scope為群組顯示名；severity比例無法解讀時為空字串，disabled為true之桶為disabled)、credits(withCredits時為{remainingCredits, upgradeUri}，否則null)、raw(含agy版本、authMethod、原始回應)、error、errorType、durationMs，本函數不會reject
 * @example
 * //need agy cli (>=1.1.11) logged in
 *
 * import getQuotaAntigravity from './src/quota/getQuotaAntigravity.mjs'
 *
 * let test = async () => {
 *     let r = await getQuotaAntigravity('user@example.com')
 *     console.log(r.ok, r.email)
 *     // => true user@example.com
 *     console.log(r.windows.map((w) => `${w.label}:${w.remainingPercent}%`).join(' '))
 *     // => 7天(Gemini Models):85% 5小時(Gemini Models):90% 7天(Claude and GPT models):100% 5小時(Claude and GPT models):100% 7天(Gemini 4 Argon):99% (即時值; Argon群組只有7天窗口)
 *     let argon = r.windows.filter((w) => w.scope === 'Gemini 4 Argon') //以scope(群組顯示名)選取; 空陣列代表未知(例如方案無此群組), 不是有額度
 * }
 * test()
 *
 */
async function getQuotaAntigravity(email = '', opt = {}) {
    let t0 = Date.now()
    try {
        return await runQuery(email, opt, t0)
    }
    catch {
        //最後防線(本函數不reject): 走到此處者為未預期之例外(例如agy回應之值無法轉字串), 不轉述其文字(2026-12-16 da1221b)
        return toQuotaResult('antigravity', { emailWant: isestr(email) ? email : '', source: SOURCE, durationMs: Date.now() - t0, error: `agy quota query failed: ${REASON_UNEXPECTED}`, errorType: 'parse' })
    }
}


//runQuery, 查詢本體(參數與回傳同getQuotaAntigravity, 另收其起算時刻t0)
async function runQuery(email, opt, t0) {

    let source = SOURCE

    //emailWant, 空字串為不比對; 給了而非字串以params回報、不查詢(帳本R-TARGETOPT-1: 設定物件誤放第一引數時不得改起預設之agy)
    let rem = readEmail(email)
    let emailWant = rem.email
    if (rem.err !== '') {
        return toQuotaResult('antigravity', { emailWant, source, durationMs: Date.now() - t0, error: rem.err, errorType: 'params' })
    }

    //opt, 只讀一般物件之自有屬性(帳本R-OWNOPT-1); 非一般物件或不可讀以params回報、不查詢
    let ro = readOwnOpt('w-dispatch-ai getQuotaAntigravity', opt, ['exe', 'cwd', 'timeoutMs', 'checkVersion', 'withCredits'], ['timeoutMs'])
    if (ro.err !== '') {
        return toQuotaResult('antigravity', { emailWant, source, durationMs: Date.now() - t0, error: ro.err, errorType: 'params' })
    }
    opt = ro.o

    //exe與cwd: 給了而無效以params回報、不查詢(帳本R-SAFEOPT-1: 不退回預設而換執行檔)
    let rexe = readStrOpt(get(opt, 'exe', null), 'exe')
    let rcwd = readStrOpt(get(opt, 'cwd', null), 'cwd')
    for (let rr of [rexe, rcwd]) {
        if (rr.err !== '') {
            return toQuotaResult('antigravity', { emailWant, source, durationMs: Date.now() - t0, error: rr.err, errorType: 'params' })
        }
    }

    //exe
    let exe = rexe.value === null ? DEFAULT_EXE : rexe.value

    //timeoutMs
    let timeoutMs = readTimerMs(opt, 'timeoutMs', DEFAULT_TIMEOUT_MS)

    //cwd, 於呼叫當時定案(帳本R-LATEPATH-1: 版本探測之後才起查詢)
    let cwd = rcwd.value === null ? os.tmpdir() : toAbsPath(rcwd.value)

    //checkVersion與withCredits
    let checkVersion = get(opt, 'checkVersion', true) !== false
    let withCredits = get(opt, 'withCredits', null)
    if (!isbol(withCredits)) {
        withCredits = false
    }

    //fin
    let fin = (o) => {
        return toQuotaResult('antigravity', {
            emailWant,
            source,
            durationMs: Date.now() - t0,
            ...o,
        })
    }

    //version gate
    let version = ''
    if (checkVersion) {
        let rv = await execCli(exe, ['--version'], mergeOwn({ timeoutMs: Math.min(timeoutMs, 15000), cwd }))
        if (!rv.ok) {

            //未能啟動 → notfound; 已啟動但逾時或非零離開 → timeout/exit(與略過把關之agyPrint同一分法, 判準見getErrorType.mjs之isSpawnFail)
            let spawnFail = isSpawnFail(rv)
            let errorTypeV = spawnFail ? 'notfound' : (isTimeoutExec(rv) ? 'timeout' : 'exit')
            let stderrV = String(get(rv, 'stderr', '')).trim()
            return fin({
                error: `${spawnFail ? `agy not found or not executable (${exe})` : `agy --version failed (${exe})`}: ${get(rv, 'error', '')}${stderrV ? ` | ${stderrV.slice(-200)}` : ''}; ${INSTALL_HINT}`,
                errorType: errorTypeV,
            })
        }
        version = sep(String(get(rv, 'stdout', '')), '\n')[0] || '' //首個非空行(CRLF之行尾\r一併去除)

        //strCompareForVersion可直接餵--version原始輸出; 解析不出三段版本號回null, 一律視為不達門檻
        let cmp = strCompareForVersion(version, MIN_VERSION)
        if (cmp === null || cmp < 0) {
            return fin({
                error: `agy version [${version || 'unknown'}] is below ${MIN_VERSION}; its print mode cannot run /usage non-interactively (it would treat it as a prompt and consume quota); run [agy update]`,
                errorType: 'unsupported',
                raw: { version },
            })
        }
    }

    //logFile, 供取得登入帳號; 落系統暫存目錄, 結束必刪; 檔名交wsemi genTmpFilePath(w-dispatch-ai-agy-<pid>.<8碼英數亂數>.log, 亂數取自crypto.randomBytes; 2026-12-15 da1221 DA1)
    let logFile = ''
    try {
        logFile = genTmpFilePath('log', { prefix: 'w-dispatch-ai-agy-' })
    }
    catch {
        //產生不出檔名(取亂數失敗等)時維持空字串: agyPrint不帶--log-file照查, 只是取不到登入帳號; 讀與刪空路徑皆回錯誤物件而不拋(2026-12-16 da1221b)
    }

    let ru = null
    let rc = null
    let emailHave = ''
    let authMethod = ''
    try {

        //usage
        ru = await agyPrint(exe, '/usage', { timeoutMs, cwd, logFile })

        //email, 自log取得(agy於認證後寫入applyAuthResult行); 讀不到(fsReadText回error)視為空字串
        let log = fsReadText(logFile).success || ''
        let m = log.match(/applyAuthResult: email=([^,\s]+), authMethod=(\w+)/)
        if (m) {
            emailHave = m[1]
            authMethod = m[2]
        }
        else {
            let m2 = log.match(/authenticated successfully as (\S+)/)
            if (m2) {
                emailHave = m2[1]
            }
        }

        //credits, 選配
        if (ru.ok && withCredits) {
            rc = await agyPrint(exe, '/credits', { timeoutMs, cwd, logFile: '' })
        }

    }
    finally {
        fsDeleteFileSafe(logFile) //不拋錯(不存在亦為成功); 被短暫占用時自行重試
    }

    if (!ru.ok) {
        return fin({
            email: emailHave,
            error: ru.error,
            errorType: ru.errorType,
            raw: { version, authMethod, response: ru.response, stderr: ru.stderr },
        })
    }

    //windows, 同時記錄結構之辨識(有無群組帶buckets陣列、有無桶)供漂移判定
    let windows = []
    let groups = get(ru.data, 'groups', null)
    let anyBucketsArray = false
    let anyBucketItems = false
    if (Array.isArray(groups)) {
        for (let g of groups) {
            let buckets = get(g, 'buckets', null)
            if (!Array.isArray(buckets)) {
                continue
            }
            anyBucketsArray = true
            if (buckets.length > 0) {
                anyBucketItems = true
            }
            for (let b of buckets) {
                let w = fromBucket(g, b)
                if (w !== null) {
                    windows.push(w)
                }
            }
        }
    }

    //credits(先於漂移判定組好, 漂移時仍保留已查得之點數)
    let credits = null
    if (rc !== null) {
        credits = rc.ok
            ? { remainingCredits: get(rc.data, 'remaining_credits', null), upgradeUri: get(rc.data, 'upgrade_uri', '') }
            : { error: rc.error }
    }

    //格式漂移, 以「結構辨識得到與否」判(不以窗口數判): 無groups陣列、有群組卻無任何群組帶buckets陣列、或有桶卻一個窗口也讀不出(groups/buckets/id改名),
    //靜默回ok:true會被誤認為「沒有任何限額」, 故回parse; groups為空陣列或所有群組buckets皆空陣列, 結構完整, 視為agy未回報任何限額, 照常ok(不臆造);
    //只有部分群組改名者不報錯, 表現為該scope缺席(見README額度段)
    let drift = ''
    if (!Array.isArray(groups)) {
        drift = 'no groups array'
    }
    else if (groups.length > 0 && !anyBucketsArray) {
        drift = `${groups.length} group(s) without a buckets array`
    }
    else if (anyBucketItems && windows.length === 0) {
        drift = 'buckets present but none has a readable id'
    }
    if (drift !== '') {
        return fin({
            email: emailHave,
            credits,
            error: `agy /usage returned no readable quota window (${drift}); its payload format may have changed`,
            errorType: 'parse',
            raw: { version, authMethod, description: get(ru.data, 'description', ''), usage: ru.raw, credits: rc !== null ? get(rc, 'raw', null) : null },
        })
    }

    return fin({
        email: emailHave,
        windows,
        credits,
        raw: {
            version,
            authMethod,
            description: get(ru.data, 'description', ''),
            usage: ru.raw,
            credits: rc !== null ? get(rc, 'raw', null) : null,
        },
    })
}


export default getQuotaAntigravity
export { isTimeoutExec } //內部函數, 匯出供單元測試直測逾時判定(不列入套件匯出, 見WDispatchAi.mjs)
