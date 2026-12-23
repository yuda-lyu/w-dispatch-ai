import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import strFindSimilar from 'wsemi/src/strFindSimilar.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import splitKeys from './splitKeys.mjs'
import { readKeys } from './readKeyOpt.mjs'
import { envKeyOf } from './envOf.mjs'
import { assertReadable } from './callUserFn.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { snapOwn, mergeOwn, omitOwn, ownRead } from './ownObj.mjs'
import { assertObjOpt, assertArrOpt, readExesOpt, readPatchOpt, readStrOpt } from './readSafeOpt.mjs'


// resolveProviders.mjs — 把providers定義檔展開為可直接使用的條目
//
// 【為何需要】providers.mjs之條目以envVar間接引用金鑰(機密不落設定檔, 只寫變數名),
//   而dispatchAiFallback只認keys陣列——本函數負責envVar → keys之展開,
//   缺對應環境變數者停用該條目並列入skipped回報(不中斷、不throw),
//   訂閱登入態條目(claude/codex等無envVar)原樣通過。
//
// 【自選】opt.pick給id陣列即可只取用部分條目, 且依pick之順序回傳
//   (順序即dispatchAiFallback之優先序); 查無之id列入missing回報。
//
// 【後處理單一入口: opt.exes與opt.patch】消費端常需於展開後對條目做兩類覆寫:
//   ①逐kind注入CLI執行檔絕對路徑(Windows排程於session 0執行時PATH可能不含npm
//     全域目錄, 靠指令名會ENOENT); ②逐id覆寫任意欄位(如各家實測耗時相差近10倍,
//     timeoutMs須逐條指定)。此前只能於呼叫端自行map, 而陣列版(providers)與表格版
//     (table)若各自後處理, 極易只套用其一——使用端殷鑑(2026-08-14): 逐條timeout
//     只加在陣列版, 工作流走表格版全部落回全域預設而不自知。後處理收進本函數,
//     兩種輸出同源產出, 結構性杜絕單邊套用。


/**
 * 展開providers定義條目：envVar → keys，並可依id自選子集
 *
 * 特點：
 * 條目之envVar依env來源(預設process.env)展開為keys陣列(變數值以逗號分隔多把)，envVar欄位自輸出移除；
 * 缺對應環境變數(或值為空)之條目停用並列入skipped，不中斷不throw；
 * 無envVar之條目(訂閱登入態CLI)原樣通過；條目已自帶有效keys者以keys為準；
 * opt.pick可依id自選子集並以pick順序回傳(順序即遞補優先序)；
 * opt.exes依kind注入CLI執行檔路徑、opt.patch依id淺合併覆寫欄位——皆於展開後施作，
 * providers與table同源產出故必然一致；
 * 輸入陣列與條目皆不被改動(輸出為淺拷貝)
 *
 * @param {Array} providers 輸入providers條目物件陣列(如providers.mjs之預設匯出)
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀同步throw)，預設{}
 * @param {Object} [opt.env=process.env] 輸入金鑰來源物件(變數名 → 逗號分隔之金鑰字串)，未給(undefined、null)用process.env；給了而非物件(字串、數字、陣列、Map等)或不可讀者同步throw(不改用process.env)；各變數之值須為字串(undefined視為該變數缺值)，值為null、數字、布林、物件等同步throw(不轉成字串當金鑰、不當缺值而停用條目)。建議以readEnvFile('./.env')讀成物件傳入，不污染process.env
 * @param {Boolean} [opt.splitSemicolon=true] 輸入名稱以_KEYS結尾之環境變數遇分號時是否視同逗號拆開布林值，預設true(拆開並於warnings回報)；false代表分號保留於金鑰內(仍回報warning)。使用者曾以分號分隔多把金鑰致整串被當成一把(送出後為401金鑰無效而非明顯的設定錯誤)；已知內建供應商之金鑰字元皆為英數、底線與連字號，不含分號。其他變數名(如單數形FOO_KEY)只認逗號
 * @param {Array} [opt.pick=null] 輸入自選id字串陣列，依此順序回傳對應條目，查無之id列入missing，預設null代表全取(依原順序)；空陣列亦全取；給了而非陣列(字串、數字、物件等)或不可讀者同步throw(不視為未給而全取，含付費條目)
 * @param {Object} [opt.exes=null] 輸入kind對執行檔絕對路徑之物件(如{claude:'C:/.../claude.exe'})，命中kind之條目補上exe欄位(條目已自帶exe者不覆寫——條目層設定優先)，未給(undefined、null)代表不注入；給了而非物件(字串、數字、陣列等)或不可讀者同步throw(不略過)；各kind之值須為非空字串(undefined、null視為未給該kind)，值為空字串、數字、物件等同步throw(不略過而改用PATH上之預設執行檔)
 * @param {Object} [opt.patch=null] 輸入id對部分欄位之物件(如{'claude:sonnet':{timeoutMs:360000}})，命中id之條目淺合併覆寫，於exes之後施作故可覆寫exe，預設null代表不覆寫；給了而非物件(字串、數字、陣列等)或不可讀者同步throw(不略過)；各id之值須為一般物件(undefined、null視為未給該id)，值為字串、數字、陣列、Map等同步throw(不略過而丟掉覆寫之欄位如model)；覆寫內之鍵給undefined視為未給，防寫鎖readOnly給null亦視為未給(保留條目原值，要關閉須明給false)
 * @returns {Object} 回傳物件，內含providers(可直接餵dispatchAiFallback之條目陣列)、table(id對條目之物件，可直接餵dispatchAiWkf)、skipped(缺環境變數而停用之{id,envVar}陣列)、missing(pick查無之id字串陣列)、hints(missing id對最接近可用id之拼寫提示物件，pick查無多半是打錯字，附最接近id供直接定位；僅為相似度最高者非保證正解，無missing時為空物件)，warnings(設定疑慮之陣列，目前只有'KEYS_SEMICOLON'：各項含envVar、code、message與ids(受影響之條目id)，不含金鑰值；無疑慮時為空陣列)
 * @example
 *
 * import resolveProviders from './src/resolveProviders.mjs'
 * import readEnvFile from './src/readEnvFile.mjs'
 * import providersAll from './src/providers.mjs'
 *
 * //金鑰放.env(變數值以逗號分隔多把), 以readEnvFile讀成物件, 不污染process.env
 * let env = readEnvFile('./.env')
 *
 * //全取: envVar展開為keys, 缺環境變數者列入skipped
 * let { providers, table, skipped } = resolveProviders(providersAll, { env })
 * console.log(providers.length, skipped)
 * // => 42 [] (設.env已備齊各條目之envVar; 內建條目共42條〔含5條OpenCode Go之ocgo:,其金鑰變數為OPENCODE_GO_KEYS〕, 缺變數者改列於skipped且不計入providers)
 *
 * //pick打錯字時, missing附拼寫提示hints(最接近之可用id)
 * let rm = resolveProviders(providersAll, { env, pick: ['agnes/agnes-3.0-flash'] })
 * console.log(rm.missing, rm.hints)
 * // => [ 'agnes/agnes-3.0-flash' ] { 'agnes/agnes-3.0-flash': 'agnes:agnes-3.0-flash' }
 *
 * //自選: 依pick順序回傳(順序即遞補優先序), 可直接餵dispatchAiFallback
 * let r2 = resolveProviders(providersAll, { env, pick: ['agnes:agnes-3.0-flash', 'claude:sonnet'] })
 * console.log(r2.providers.map((p) => p.id))
 * // => [ 'agnes:agnes-3.0-flash', 'claude:sonnet' ]
 *
 * //後處理: exes逐kind注入執行檔、patch逐id覆寫欄位, 陣列與table同步生效
 * let r3 = resolveProviders(providersAll, {
 *     env,
 *     pick: ['agnes:agnes-3.0-flash', 'claude:sonnet'],
 *     exes: { claude: 'C:/Users/x/.local/bin/claude.exe' },
 *     patch: { 'claude:sonnet': { timeoutMs: 360000 } },
 * })
 * console.log(r3.table['claude:sonnet'].exe, r3.table['claude:sonnet'].timeoutMs)
 * // => 'C:/Users/x/.local/bin/claude.exe' 360000
 *
 * //table可直接餵dispatchAiWkf之providers定義表
 * //let wkf = dispatchAiWkf({ providers: r2.table, defaults: { timeoutMs: 1200000 } })
 *
 */
function resolveProviders(providers, opt = {}) {

    //呼叫端給的物件／陣列(providers與其條目、opt.env／pick／exes／patch)不可讀(已撤銷之Proxy、內部標籤或ownKeys拋錯)一律同步throw(本函數無params結果通道):
    //修前判斷函數(isobj、isarr、isearr)對其拋錯而throw; wsemi 1.9.69起判斷函數不拋而回false, 會靜默改用process.env(換掉金鑰來源)、
    //pick視同未給而全取(含付費條目)、patch／exes略過、條目濾除——故先以明確探針斷言可讀(帳本R-USERFN-4); 可讀而型別不符者照舊視同未給(K3)
    assertReadable(providers, 'providers')
    if (isarr(providers)) {
        for (let i = 0; i < providers.length; i++) {
            assertReadable(providers[i], `providers[${i}]`)
        }
    }
    //opt, 只讀一般物件之自有屬性(帳本R-OWNOPT-1); 非一般物件或不可讀同步throw
    let ro = readOwnOpt('w-dispatch-ai resolveProviders', opt, ['env', 'pick', 'exes', 'patch', 'splitSemicolon'])
    if (ro.err !== '') {
        throw new Error(ro.err)
    }
    opt = ro.o
    for (let k of ['env', 'pick', 'exes', 'patch']) {
        assertReadable(get(opt, k, null), k)
    }

    //env、exes給了而非物件(字串、數字、陣列、Map等; 含空字串)一律同步throw, 不視為未給(帳本R-SAFEOPT-1規則10; 與四家CLI、額度讀者之env同一判定readEnvOpt):
    //env非物件而改用process.env即悄悄換掉金鑰來源, exes非物件而略過即悄悄改用PATH上之預設執行檔; 未給(undefined、null)照舊。
    //env只驗形狀與資料屬性之值(須為字串, undefined為合法; 不執行getter, 由下方取值處再判所取之值; 規則11), 仍以呼叫端原物件使用;
    //exes須為物件且各kind之值為非空字串(undefined、null為未給該kind; 規則11)——物化一次(getter只讀一次, 檢查之值即使用之值, K4), 其後用副本
    assertObjOpt(get(opt, 'env', null), 'env', 'env')
    let rexes = readExesOpt(get(opt, 'exes', null), 'exes')
    if (rexes.err !== '') {
        throw new Error(rexes.err)
    }

    //pick給了而非陣列(字串、數字、物件等)同步throw: 修前視同未給而全取(含付費條目); patch給了而非物件同步throw: 修前略過(逐id覆寫之意圖被丟棄; 規則11)。空陣列pick照舊(全取)
    //patch內逐id之值(給了而非一般物件亦同步throw, undefined、null為未給該id; tdai2b/規則11)與exes同源物化一次(getter只讀一次, 檢查之值即套用之值, K4), 其後用副本
    assertArrOpt(get(opt, 'pick', null), 'pick')
    let rpatch = readPatchOpt(get(opt, 'patch', null), 'patch')
    if (rpatch.err !== '') {
        throw new Error(rpatch.err)
    }

    //env, 未給回退process.env(瀏覽器環境無process則空物件)
    let env = get(opt, 'env', null)
    if (!isobj(env)) {
        env = (typeof process !== 'undefined' && process && isobj(process.env)) ? process.env : {}
    }

    //providersRaw, 各條目物化為「只含自有鍵、無原型」之快照(dai1158: 條目為呼叫端物件, 其後以get讀id、envVar、keys、kind、exe時不得讀到被污染之繼承鍵; 每鍵只讀一次, getter不重複執行)
    let providersRaw = isarr(providers) ? providers.filter(isobj).map(snapOwn) : []
    let rawIndex = isarr(providers) ? providers.flatMap((p, i) => (isobj(p) ? [i] : [])) : [] //各快照於providers之原索引(錯誤訊息用)

    //pick, 依id自選並依pick順序回傳
    let pick = get(opt, 'pick', null)
    let missing = []
    let selected = providersRaw
    if (isearr(pick)) {
        selected = []
        for (let id of pick) {
            let entry = providersRaw.find((p) => get(p, 'id', null) === id)
            if (entry) {
                selected.push(entry)
            }
            else {
                missing.push(String(id))
            }
        }
    }

    //hints, missing之拼寫提示: 自全部條目id中找最接近者——實務上pick查無多半是打錯字
    //(如'agnes/agnes-3.0-flash'誤作分隔符), 附上最接近id可直接定位; 僅為相似度最高者, 非保證正解
    let hints = {}
    if (missing.length > 0) {
        let ids = providersRaw.map((p) => get(p, 'id', null)).filter(isestr)
        for (let mid of missing) {
            hints[mid] = (ids.length > 0) ? get(strFindSimilar(mid, ids), 'bestMatch.target', null) : null
        }
    }

    //展開envVar → keys
    let splitSemicolon = get(opt, 'splitSemicolon', null) !== false
    let warnMap = new Map()
    let out = []
    let skipped = []
    for (let entry of selected) {
        let envVar = get(entry, 'envVar', null)

        //無envVar(訂閱登入態CLI)、已自帶有效keys、或自帶keys而給了無效(帳本R-KEYOPT-1／R-SAFEOPT-1, B2): 原樣通過(僅移除envVar欄位);
        //keys判定與dispatchAiFallback同源(readKeys): 未給(undefined、null、[]、元素全為空)才依envVar展開; 給了而無效者不以環境變數之金鑰取代
        //(修前isearr判「已自帶」: 字串、物件等非陣列之無效keys被環境變數靜默取代, 原指定之金鑰意圖遭換掉), 留待遞補層以params拒絕
        let rk = readKeys(get(entry, 'keys', null))

        //keys未給而envVar給了無效(數字、空字串等)同步throw: 修前視同未給而無金鑰通過, CLI類即改用登入態(帳本R-TARGETOPT-1); 已自帶keys者envVar不被使用, 不判
        if (rk.err === '' && rk.keys.length === 0 && readStrOpt(envVar, 'envVar').err !== '') {
            throw new Error(`invalid providers[${rawIndex[providersRaw.indexOf(entry)]}].envVar: must be a non-empty string`)
        }
        if (!isestr(envVar) || rk.err !== '' || rk.keys.length > 0) {
            out.push(omitOwn(entry, ['envVar']))
            continue
        }

        //envVar → keys, 變數值以逗號分隔多把; 名稱以_KEYS結尾者(複數形＝清單)遇分號時視同逗號並發warning(見splitKeys.mjs檔頭), 其餘變數名只認逗號
        let isList = /_KEYS$/i.test(envVar)
        let raw = ownRead(env, envKeyOf(env, envVar) ?? envVar, '') //只讀env自有之變數(dai1158: env為呼叫端物件, 未設之變數不得讀到Object.prototype上被污染之同名鍵而換掉金鑰來源); getter只讀一次
        if (raw !== undefined && !isstr(raw)) {

            //所取之變數值須為字串(undefined為缺值): 數字等修前被String()轉成金鑰、null被當缺值而停用條目(規則11); 存取器(getter)於此才讀(讀一次), 訊息不含值與變數名
            throw new Error(`env values must be strings when given (1 invalid, first got ${typeof raw}); an invalid env is rejected instead of silently coerced or skipped`)
        }
        let sk = splitKeys(String(raw || ''), { splitSemicolon: isList && splitSemicolon })
        let keys = sk.keys
        if (isList && sk.hasSemicolon) {

            //同一變數只發一則warning(多個條目共用同一變數，如ANTHROPIC_KEYS對六條)，ids累加受影響之條目
            if (!warnMap.has(envVar)) {
                warnMap.set(envVar, {
                    envVar,
                    code: 'KEYS_SEMICOLON',
                    message: splitSemicolon
                        ? `${envVar} contains ";": treated as a separator like "," (${keys.length} key(s)); use "," to separate keys`
                        : `${envVar} contains ";": kept inside the key (opt.splitSemicolon is false); use "," to separate keys`,
                    ids: [],
                })
            }
            warnMap.get(envVar).ids.push(get(entry, 'id', ''))
        }
        if (keys.length === 0) {

            //缺環境變數: 停用該條目並回報, 不中斷(設計providers原則§四.4)
            skipped.push({ id: get(entry, 'id', ''), envVar })
            continue
        }
        let expanded = omitOwn(entry, ['envVar'])
        expanded.keys = keys
        out.push(expanded)
    }

    //後處理: exes(逐kind)與patch(逐id), 於table組建「之前」施作——
    //providers與table由同一份out產出, 兩種輸出必然一致(檔頭之單邊套用殷鑑)
    let exes = rexes.exes //物化之副本(已驗各值為非空字串或未給)
    let patch = rpatch.patch //物化之副本(已驗各id之值為一般物件或未給)
    if (isobj(exes) || isobj(patch)) {
        out = out.map((entry) => {
            let e = entry //無原型之快照(上方展開所得), get只讀自有鍵

            //exes: 條目已自帶exe者不覆寫(條目層設定優先於全域注入)
            let exe = isobj(exes) ? get(exes, get(e, 'kind', ''), null) : null
            if (isestr(exe) && !isestr(get(e, 'exe', null))) {
                e = mergeOwn(e, { exe })
            }

            //patch: 依id淺合併, 於exes之後施作故可覆寫exe; patch內值為undefined之鍵視為未給(不蓋掉條目原值, K3/R-OWNOPT-1延伸); 防寫鎖之鍵給null亦視為未給(見ownObj.mjs之LOCK_KEYS)
            let pt = isobj(patch) ? get(patch, get(e, 'id', ''), null) : null
            if (isobj(pt)) {
                e = mergeOwn(e, pt)
            }

            return e
        })
    }

    //輸出轉為一般物件(Object.prototype; 對外輸出形狀不變, 呼叫端可照舊以toString、hasOwnProperty等使用); 內部處理期間一律無原型
    out = out.map((entry) => ({ ...entry }))

    //table, id → 條目, 可直接作dispatchAiWkf之providers定義表
    let table = {}
    for (let entry of out) {
        table[entry.id] = entry
    }

    return { providers: out, table, skipped, missing, hints, warnings: [...warnMap.values()] }
}


export default resolveProviders
