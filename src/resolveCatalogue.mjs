import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import providersAll from './providers.mjs'
import resolveProviders from './resolveProviders.mjs'
import readEnvFile from './readEnvFile.mjs'
import castTimerMs from './castTimerMs.mjs'
import readTimerMs from './readTimerMs.mjs'
import { assertReadable } from './callUserFn.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { snapOwn, mergeOwn, ownRead } from './ownObj.mjs'
import { assertObjOpt, assertArrOpt, readExesOpt, readPatchOpt } from './readSafeOpt.mjs'


// resolveCatalogue.mjs — 目錄展開: 內建目錄＋安裝方自帶條目合併 → 逾時三層取值寫進patch → resolveProviders
//
// 【為何需要】消費端(呼叫器createAiCaller、批次AI任務層)都要做同一件事: 把「內建目錄＋安裝方自帶條目」合併、
//   把逾時三層取值寫進patch、再交resolveProviders展開(env/pick/exes/patch)。兩處各寫一份必然漂移——
//   殷鑑(使用端2026-08-14, 與resolveProviders檔頭同一類): 逐條timeout只加在陣列版、工作流走table版全部落回預設。
//   故收斂於此, 陣列版(resolved.providers)與table版(resolved.table)同源產出。
//
// 【extraProviders】安裝方不改套件即可接新模型: 新id追加於目錄末端, 同id逐欄覆蓋(淺合併)。
//
// 【逾時三層(細者覆蓋粗者)】providerTimeouts[id](逐條) → 條目自帶timeoutMs → 全域timeoutMs; 皆無則不寫入patch(落回轉接器預設)。
//
// 【env與envFile二擇一】env為物件則用之; 否則envFile有給才readEnvFile(envFile)(不污染process.env); 皆無交resolveProviders預設(process.env)。
//
// 【exes】逐kind注入CLI執行檔絕對路徑(Windows排程session 0之PATH不含npm全域目錄, 靠指令名會ENOENT)。
//
// 【訊息字樣】'ai.extraProviders 須為陣列'、'ai.extraProviders[i] 須為含 id 之條目物件'沿用自執行殼時代之字面,
//   使用端有測試以字樣比對, 移入本套件時不改字; 訊息只帶欄位名與索引, 不回顯輸入值。
//
// 【失敗通道】同步工廠性質: mergeCatalogue與timeoutPatch之必要參數不合規即throw(先於任何副作用),
//   resolveCatalogue隨mergeCatalogue之throw; opt之選填鍵不合規一律視為未給(不throw)。


/**
 * 合併目錄與安裝方自帶條目：新id追加於末端、同id逐欄覆蓋(淺合併)
 *
 * 特點：
 * 不改動輸入之陣列與條目(回傳新陣列，被覆蓋之條目為新物件)；
 * extraProviders為undefined或null視為空陣列，給了但非陣列即throw；
 * extraProviders之條目須為含id(非空字串)之物件，否則throw並於訊息附索引(不回顯值)；
 * catalogue非陣列時用內建目錄(providers.mjs)
 *
 * @param {Array} [catalogue=內建目錄] 輸入條目物件陣列，非陣列時用內建目錄
 * @param {Array} [extraProviders=[]] 輸入安裝方自帶條目物件陣列(各須含id)，預設[]
 * @returns {Array} 回傳合併後之新條目陣列
 * @example
 *
 * import { mergeCatalogue } from './src/resolveCatalogue.mjs'
 *
 * let base = [{ id: 'a', kind: 'claude', model: 'sonnet' }]
 * let r = mergeCatalogue(base, [{ id: 'a', model: 'opus' }, { id: 'b', kind: 'codex' }])
 * console.log(r)
 * // => [ { id: 'a', kind: 'claude', model: 'opus' }, { id: 'b', kind: 'codex' } ]
 * console.log(base)
 * // => [ { id: 'a', kind: 'claude', model: 'sonnet' } ] (輸入不被改動)
 *
 */
function mergeCatalogue(catalogue, extraProviders) {

    //base, 非陣列用內建目錄
    let base = isarr(catalogue) ? catalogue : providersAll

    //extra, undefined與null視為空陣列, 給了但非陣列為設定錯誤
    let extra = (extraProviders === undefined || extraProviders === null) ? [] : extraProviders
    if (!isarr(extra)) {
        throw new Error('ai.extraProviders 須為陣列')
    }

    //先全數檢核再合併, 不合規時不留任何半成品;
    //各條目物化為「只含自有鍵、無原型」之快照(dai1158: 條目為呼叫端物件, id只認自有鍵、不讀被污染之Object.prototype.id; 每鍵只讀一次)
    let snaps = []
    for (let i = 0; i < extra.length; i++) {
        let x = extra[i]
        let s = isobj(x) ? snapOwn(x) : null
        if (s === null || !isstr(s.id) || s.id === '') {
            throw new Error(`ai.extraProviders[${i}] 須為含 id 之條目物件`)
        }
        snaps.push(s)
    }

    //merge, 新id追加、同id逐欄覆蓋(輸入陣列與條目皆不改動); 覆蓋之值為undefined者視為未給(不蓋掉目錄原值, K3/R-OWNOPT-1延伸); 輸出為一般物件
    let out = [...base]
    for (let s of snaps) {
        let k = out.findIndex((p) => isobj(p) && ownRead(p, 'id') === s.id)
        if (k >= 0) {
            out[k] = { ...mergeOwn(out[k], s) } //防寫鎖之鍵給null亦視為未給(見ownObj.mjs之LOCK_KEYS)
        }
        else {
            out.push({ ...s })
        }
    }

    return out
}


/**
 * 逾時三層取值：逐id取providerTimeouts[id]、條目自帶timeoutMs、全域timeoutMs之第一個有效值，寫成可餵resolveProviders之patch
 *
 * 特點：
 * 只收1～2147483647之整數(數字字串轉為數字; 判定同轉接器之timeoutMs, 見castTimerMs; 超過計時器上限者無效、不夾上限)，某層無效視為未給而落到下一層，三層皆無效之id不寫入；
 * pick省略或為空陣列時對全目錄，給了則只取pick內之id；
 * merged非陣列即throw；opt非物件或各鍵無效時只用條目自帶值
 *
 * @param {Array} merged 輸入合併後條目物件陣列(如mergeCatalogue之回傳)
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {Array} [opt.pick=null] 輸入自選id字串陣列，預設null代表對全目錄
 * @param {Object} [opt.providerTimeouts=null] 輸入逐id逾時毫秒物件(如{'claude:sonnet':360000})，最優先，預設null
 * @param {Number} [opt.timeoutMs=null] 輸入全域逾時毫秒正整數，最後備援，預設null
 * @returns {Object} 回傳patch物件，形如{ [id]: { timeoutMs } }
 * @example
 *
 * import { timeoutPatch } from './src/resolveCatalogue.mjs'
 *
 * let merged = [{ id: 'a', timeoutMs: 1000 }, { id: 'b' }, { id: 'c' }]
 * console.log(timeoutPatch(merged, { providerTimeouts: { a: 5000 }, timeoutMs: 300000 }))
 * // => { a: { timeoutMs: 5000 }, b: { timeoutMs: 300000 }, c: { timeoutMs: 300000 } }
 *
 * console.log(timeoutPatch(merged, { pick: ['a', 'b'] }))
 * // => { a: { timeoutMs: 1000 } }
 *
 */
function timeoutPatch(merged, opt = {}) {
    if (!isarr(merged)) {
        throw new Error('timeoutPatch 需要 merged（條目陣列）')
    }

    //opt與各條目皆只讀自有屬性(dai1158: 公開函數之opt預設{}、條目為一般物件, 其上未給之pick、providerTimeouts、timeoutMs、id不得讀到被污染之Object.prototype同名鍵)
    let pick = ownRead(opt, 'pick', null)
    let ids = isearr(pick) ? new Set(pick) : null
    let pts = ownRead(opt, 'providerTimeouts', null)
    let tm = readTimerMs(opt, 'timeoutMs', null)

    let out = {}
    for (let p of merged) {
        if (!isobj(p)) {
            continue
        }
        let pid = ownRead(p, 'id')
        if (!isstr(pid) || pid === '') {
            continue
        }
        if (ids !== null && !ids.has(pid)) {
            continue
        }
        let v1 = (isobj(pts) && Object.prototype.hasOwnProperty.call(pts, pid)) ? castTimerMs(pts[pid], null) : null
        let v2 = castTimerMs(ownRead(p, 'timeoutMs'), null)
        let v = v1 ?? v2 ?? tm
        if (v !== null) {
            out[pid] = { timeoutMs: v }
        }
    }

    return out
}


/**
 * 目錄展開：合併安裝方自帶條目、逾時三層取值寫進patch、交resolveProviders展開(envVar → keys、pick、exes、patch)
 *
 * 特點：
 * 回傳之resolved即resolveProviders原始回傳(providers陣列版、table物件版同源，另含skipped、missing、hints、warnings)；
 * env為物件則用之，否則envFile有給才readEnvFile(envFile)，皆無交resolveProviders預設(process.env，此時回傳之env為null)；
 * 逾時patch與呼叫端opt.patch逐id淺合併且呼叫端優先(故opt.patch可覆寫逾時三層之結果)；
 * extraProviders不合規時throw(見mergeCatalogue)；opt給了而非一般物件(原始值、陣列等)或鍵不可讀同步throw
 *
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀同步throw)，預設{}
 * @param {Array} [opt.catalogue=內建目錄] 輸入條目物件陣列，未給(undefined、null)用內建目錄；給了而非陣列(字串、數字、物件等)或不可讀者同步throw(不改用含付費條目之內建目錄；空陣列為合法之空目錄)
 * @param {Array} [opt.extraProviders=[]] 輸入安裝方自帶條目物件陣列(各須含id；新id追加、同id逐欄覆蓋；覆寫內之鍵給undefined視為未給，防寫鎖readOnly給null亦視為未給(保留條目原值，要關閉須明給false))，預設[]
 * @param {Array} [opt.pick=null] 輸入自選id字串陣列(順序即遞補優先序)，查無之id列入resolved.missing，預設null代表全取；空陣列亦全取；給了而非陣列(字串、數字、物件等)或不可讀者同步throw(不視為未給而全取，含付費條目)
 * @param {Object} [opt.env=null] 輸入金鑰來源物件(變數名 → 逗號分隔之金鑰字串)，與envFile二擇一，預設null；給了而非物件(字串、數字、陣列等)或不可讀者同步throw(不改讀envFile或process.env)；各變數之值須為字串(undefined視為缺值)，值為null、數字、布林、物件等同步throw
 * @param {String} [opt.envFile=null] 輸入.env檔路徑字串，env未給時以readEnvFile讀入(不污染process.env)，預設null；給了而非非空字串或含NUL字元者同步throw(不改用process.env之金鑰)
 * @param {Object} [opt.exes=null] 輸入kind對執行檔絕對路徑之物件，預設null；給了而非物件(字串、數字、陣列等)或不可讀者同步throw(不略過)；各kind之值須為非空字串(undefined、null視為未給該kind)，值為空字串、數字、物件等同步throw
 * @param {Object} [opt.patch=null] 輸入id對部分欄位之物件，淺合併覆寫且優先於逾時三層，預設null；給了而非物件(字串、數字、陣列等)或不可讀者同步throw(不略過)；各id之值須為一般物件(undefined、null視為未給該id)，值為字串、數字、陣列、Map等同步throw(不略過而丟掉覆寫之欄位如model)；覆寫內之鍵給undefined視為未給，防寫鎖readOnly給null亦視為未給(保留條目原值，要關閉須明給false)
 * @param {Object} [opt.providerTimeouts=null] 輸入逐id逾時毫秒物件，逾時三層之最優先層，預設null
 * @param {Number} [opt.timeoutMs=null] 輸入全域逾時毫秒正整數，逾時三層之最後備援，預設null
 * @returns {Object} 回傳物件，內含merged(合併後條目陣列)、env(實際使用之金鑰來源物件，交resolveProviders預設時為null)、resolved(resolveProviders之原始回傳：providers、table、skipped、missing、hints、warnings)
 * @example
 * //need .env with AGNES_KEYS
 *
 * import resolveCatalogue from './src/resolveCatalogue.mjs'
 *
 * let { merged, resolved } = resolveCatalogue({
 *     envFile: './.env',
 *     extraProviders: [{ id: 'my:model', kind: 'api-openai-compat', baseURL: 'https://example.com/v1', model: 'm1', envVar: 'MY_KEYS' }],
 *     pick: ['agnes:agnes-3.0-flash', 'my:model', 'claude:sonnet'],
 *     exes: { claude: 'C:/Users/x/.local/bin/claude.exe' },
 *     providerTimeouts: { 'claude:sonnet': 360000 },
 *     timeoutMs: 300000,
 * })
 * console.log(resolved.providers.map((p) => p.id), resolved.skipped, resolved.missing)
 * // => [ 'agnes:agnes-3.0-flash', 'claude:sonnet' ] [ { id: 'my:model', envVar: 'MY_KEYS' } ] [] (MY_KEYS未設而停用)
 * console.log(resolved.table['claude:sonnet'].timeoutMs, resolved.table['agnes:agnes-3.0-flash'].timeoutMs)
 * // => 360000 300000
 *
 * //逐條優先於條目自帶: extra條目自帶timeoutMs: 1, providerTimeouts給360000, 以後者為準
 * let r2 = resolveCatalogue({ extraProviders: [{ id: 'claude:sonnet', timeoutMs: 1 }], pick: ['claude:sonnet'], providerTimeouts: { 'claude:sonnet': 360000 } })
 * console.log(r2.resolved.table['claude:sonnet'].timeoutMs)
 * // => 360000
 *
 * //pick打錯字: 列入missing並附最接近id之hints, 不throw
 * let r3 = resolveCatalogue({ pick: ['claude/sonnet'] })
 * console.log(r3.resolved.missing, r3.resolved.hints)
 * // => [ 'claude/sonnet' ] { 'claude/sonnet': 'claude:sonnet' }
 *
 */
function resolveCatalogue(opt = {}) {

    //呼叫端給的物件／陣列不可讀(已撤銷之Proxy等)一律同步throw(同resolveProviders; 修前由判斷函數拋錯而throw, wsemi 1.9.69起會被當成未給而靜默改用內建目錄、process.env、全取; 帳本R-USERFN-4)
    //opt, 只讀一般物件之自有屬性(帳本R-OWNOPT-1); 非一般物件或不可讀同步throw(原始值與陣列亦然, 2026-12-13第911項起不再視為{})
    let rown = readOwnOpt('w-dispatch-ai resolveCatalogue', opt, ['catalogue', 'extraProviders', 'env', 'envFile', 'pick', 'exes', 'patch', 'providerTimeouts', 'timeoutMs'], ['providerTimeouts', 'timeoutMs'])
    if (rown.err !== '') {
        throw new Error(rown.err)
    }
    opt = rown.o
    for (let k of ['catalogue', 'extraProviders', 'env', 'pick', 'exes', 'patch', 'providerTimeouts']) {
        assertReadable(get(opt, k, null), k)
    }

    //env、exes給了而非物件一律同步throw(帳本R-SAFEOPT-1規則10; 與resolveProviders、四家CLI同一判定readEnvOpt): 不視為未給而改讀envFile／process.env或略過exes; 未給(undefined、null)照舊;
    //env之資料屬性之值須為字串(undefined合法)、exes各kind之值須為非空字串(規則11; 與resolveProviders同一判定): exes物化一次(getter只讀一次), 其副本交resolveProviders;
    //catalogue、pick給了而非陣列、patch給了而非物件(或其內逐id之值給了而非一般物件)同步throw(規則11; catalogue與patch逐id之值為tdai2b): 先於讀envFile與合併(不留副作用), 且先於timeoutPatch對pick之使用;
    //catalogue未給(undefined、null)才用內建目錄(含付費條目), 給了而非陣列不再改用之; patch與exes同源物化一次(getter只讀一次, 檢查之值即套用之值, K4)
    assertArrOpt(get(opt, 'catalogue', null), 'catalogue')
    assertObjOpt(get(opt, 'env', null), 'env', 'env')
    let envFile = rown.src.strictPath('envFile', null) //金鑰來源: 給了而無效(非字串、空字串、含NUL)同步throw, 不改用process.env(帳本R-TARGETOPT-1); 與env並給時亦判
    let rexes = readExesOpt(get(opt, 'exes', null), 'exes')
    if (rexes.err !== '') {
        throw new Error(rexes.err)
    }
    assertArrOpt(get(opt, 'pick', null), 'pick')
    let rpatch = readPatchOpt(get(opt, 'patch', null), 'patch')
    if (rpatch.err !== '') {
        throw new Error(rpatch.err)
    }

    //merged
    let merged = mergeCatalogue(get(opt, 'catalogue', null), get(opt, 'extraProviders', null))

    //env, 物件則用之; 未給才看envFile(有給才讀); 皆無交resolveProviders預設(process.env)
    let pick = get(opt, 'pick', null)
    let env = get(opt, 'env', null)
    if (!isobj(env)) {
        env = envFile !== null ? readEnvFile(envFile) : null
    }

    //patch, 逾時三層之結果與呼叫端patch逐id淺合併, 呼叫端優先
    let tp = timeoutPatch(merged, {
        pick,
        providerTimeouts: get(opt, 'providerTimeouts', null),
        timeoutMs: get(opt, 'timeoutMs', null),
    })
    let patch = { ...tp }
    let pin = rpatch.patch //物化之副本(已驗各id之值為一般物件或未給)
    if (isobj(pin)) {
        for (let id of Object.keys(pin)) {
            if (isobj(pin[id])) {
                patch[id] = { ...mergeOwn(ownRead(tp, id, {}), pin[id]) } //呼叫端patch值為undefined之鍵視為未給, 不蓋掉逾時三層之結果(K3)
            }
        }
    }

    //resolveProviders, env為null時不傳(用其預設process.env)
    let ro = { pick, exes: rexes.exes, patch }
    if (env !== null) {
        ro.env = env
    }
    let resolved = resolveProviders(merged, ro)

    return { merged, env, resolved }
}


export default resolveCatalogue
export { mergeCatalogue, timeoutPatch }
