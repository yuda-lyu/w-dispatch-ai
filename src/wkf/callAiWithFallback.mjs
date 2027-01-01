import get from 'lodash-es/get.js'
import isearr from 'wsemi/src/isearr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import dispatchAiFallback from '../dispatchAiFallback.mjs'
import dfTimeoutMs from '../dfTimeoutMs.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import { mergeOwn, omitOwn } from '../ownObj.mjs'
import buildOutputValidator from 'wsemi/src/buildOutputValidator.mjs'
import readTimerMs from '../readTimerMs.mjs'
import { awaitUserFn, settleUserValue, readCallerObj, probeReadable, asText, REASON_UNREADABLE } from '../callUserFn.mjs'
import extractJsonLoose from './extractJsonLoose.mjs'
import NO_SIDE_EFFECT from './noSideEffectPrefix.mjs'


// callAiWithFallback.mjs — 工作流的最小呼叫單元: 一個「AI名額」＝主模型＋自帶遞補鏈
//
// 【設計】呼叫端以名稱宣告主模型與遞補(use:'agnes', fallback:['muse-spark','sonnet']),
//   本函數依providers定義表把名稱展開成dispatchAiFallback的providers陣列
//   (順序即優先序), 故「各AI名額可各自指定fallback」天然成立。
//   名稱查無定義時視為設定錯誤直接回報(fail fast), 不靜默略過——
//   否則fallback名稱打錯字只會讓遞補鏈無感知地短一截, 事後無從察覺。
//
// 【JSON驗證接進遞補層】parse＋check包成dispatchAiFallback的validate:
//   回覆非法(空回、缺欄位)時為OUTPUT_VALIDATION_FAILED, 遞補層視為
//   與金鑰無關之失敗而「整組跳過換下一家」(不換組內金鑰——同模型換金鑰仍是
//   同樣的產出習慣); 端點不穩而偶發空回的模型, 以maxRetries調高令同鍵重試。
//   parse或check拋錯視同非法(不reject); 條目自帶validate時與本層validate取交集(兩者皆過才算過)——
//   遞補層之「條目覆寫共用預設」會讓條目validate取代本層validate, 曾致非法回覆通過轉接器、
//   本層重解析失敗而回ok:false且error為空(不再遞補), 2026-09-24由複審指出後修正。
//   2026-10-16起(帳本R-USERFN-2): parse與check可為async(與該次嘗試共用timeoutMs, 拋錯/reject/逾時視同非法並由轉接器於stderr註記);
//   呼叫層validate(opt.validate, 此前被本層靜默覆蓋)亦與本層取交集; 條目validate鍵為無效值時剔除該鍵(此前以undefined蓋掉本層而繞過parse＋check);
//   成果json取驗證通過時記下之解析結果(不重解析, check就地修改之物件會帶出)。
//
// 【截斷(2026-09-24起)】REST文字類轉接器於validate之前判定截斷, 預設回INCOMPLETE_RESPONSE(errorType
//   incomplete, 遞補層整組跳過且不重試), 不再經驗證失敗路徑。本層之acceptTruncated預設為「有自訂parse且非
//   rawText」: README明文之策略②(組成自訂parse注入搶救截斷前段, 見salvageTruncatedArray.mjs)本身即同意訊號,
//   本層之既有使用者不必改任何東西; 預設parse(extractJsonLoose)與rawText遇截斷一律判失敗換家。可顯式覆寫。
//   注意此自動同意只在本層: 直接呼叫dispatchAiFallback或轉接器、把搶救寫在validate裡者須自給acceptTruncated:true。
//   CLI類轉接器拿不到終止訊號, 截斷不可判(已知限制)。
//
// 【防寫檔前綴】agentic CLI之cwd不是隔離邊界(可用絕對路徑寫到cwd外),
//   故預設在prompt前掛「禁止建檔」約束(實測有效); 不需要時傳promptPrefix:''關閉。
//   措辭已移至獨立模組wkf/noSideEffectPrefix.mjs(單一來源)——不經本層、
//   直接呼叫dispatchAiFallback的呼叫端亦應引用同一份, 措辭修正時全體同步;
//   措辭本身的殷鑑(孤兒檔、codex唯讀豁免之A/B實測)詳見該檔檔頭。


//本層自用之設定鍵, 其餘鍵(timeoutMs/budgetMs/minAttemptMs/maxRetries/cwd/store/onEvent/
//retryDelayMs/maxBuffer等)一律原樣轉傳dispatchAiFallback——與各轉接器「剔除自用鍵後
//原樣轉傳」同一約定; 曾因白名單式轉送漏掉minAttemptMs, 令README教學之工作流層
//budget保護靜默失效(2026-08-14使用端實測回報), 故改採omit式轉傳杜絕同類漏鍵;
//meta為保留鍵: 呼叫端自有資訊掛此鍵保證永不轉傳(全套件同約定, 見dispatchAiFallback檔頭)
let OWN_KEYS = ['providers', 'spec', 'check', 'parse', 'rawText', 'promptPrefix', 'meta']


/**
 * 依providers定義表把「名稱規格」展開成dispatchAiFallback的providers陣列
 *
 * @param {Object} providers 輸入定義表物件(名稱 → 條目)
 * @param {Object} spec 輸入名額規格物件{ use, fallback }
 * @returns {Object} 回傳物件，內含chain(條目物件陣列，id一律用名稱)、missing(查無定義之名稱字串陣列)與missingAt(各該名稱於spec之位置字串陣列，為'use'或'fallback[i]'，順序同missing；供組錯誤訊息，訊息不含名稱本身)
 * @example
 *
 * import { buildChain } from './src/wkf/callAiWithFallback.mjs'
 *
 * let providers = { a: { kind: 'claude' }, b: { kind: 'codex' } }
 * console.log(buildChain(providers, { use: 'a', fallback: ['b', 'c'] }))
 * // => { chain: [ { id: 'a', kind: 'claude' }, { id: 'b', kind: 'codex' } ], missing: [ 'c' ], missingAt: [ 'fallback[1]' ] }
 *
 */
function buildChain(providers, spec) {
    let names = [get(spec, 'use', '')]
    let fallback = get(spec, 'fallback', null)
    if (isearr(fallback)) {
        names = [...names, ...fallback]
    }
    let chain = []
    let missing = []
    let missingAt = []
    for (let [i, name] of names.entries()) {
        let entry = get(providers, name, null)
        let pe = probeReadable(entry, 'provider entry') //可讀性先經探針(帳本R-USERFN-4): isobj對已撤銷之Proxy不再拋錯而回false, 會使不可讀之條目被誤報為「查無定義」; 不可讀者拋出(由呼叫端轉params)
        if (!pe.ok) {
            throw new Error(pe.reason)
        }
        if (isobj(entry)) {
            //id一律用名稱, 令游標與事件可讀; 無原型之自有鍵快照(條目之undefined值視為未給; 2026-12-14 dai1158 第1158、1159項);
            //條目有拋錯之getter者拋出固定詞彙(由呼叫端轉params; 不轉述例外文字, V20)
            let snap = null
            try {
                snap = mergeOwn({ id: name }, entry)
            }
            catch {
                throw new Error('a property is unreadable')
            }
            chain.push(snap)
        }
        else {
            missing.push(String(name))
            missingAt.push(i === 0 ? 'use' : `fallback[${i - 1}]`)
        }
    }
    return { chain, missing, missingAt }
}


/**
 * 呼叫一個AI名額(主模型＋自帶遞補鏈)，回覆經parse＋check驗證後回傳結構化結果
 *
 * 特點：
 * spec.use為主模型名稱、spec.fallback為遞補名稱陣列，依序展開為遞補鏈，名稱查無定義即回報錯誤(fail fast)；
 * parse＋check接進遞補層之validate——非法回覆視為該家失敗而自動換下一家，不把壞結果帶回來；
 * 預設掛防寫檔前綴(promptPrefix傳空字串可關閉)；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {Object} opt.providers 輸入provider定義表物件(名稱 → dispatchAiFallback條目，條目內含kind、model、keys、exe、provider、config等)
 * @param {Object} opt.spec 輸入名額規格物件{ use:'主模型名稱', fallback:['遞補名稱', ...] }
 * @param {Function} [opt.check=null] 輸入結果檢核函數(json)=>Boolean或回傳Promise(以resolve值判定)，須恰為true才通過，拋錯、reject或逾時(與該次嘗試共用timeoutMs)視同不過，預設null代表只要能解析出JSON即通過
 * @param {Function} [opt.parse=extractJsonLoose] 輸入回覆解析函數(stdout)=>Object|null或回傳Promise，回null或undefined(含未回傳)為不過，其他值(含false、0、'')為解析結果，拋錯、reject或逾時視同不過，預設寬鬆JSON抽取
 * @param {String|Function} [opt.validate=null] 輸入額外之stdout驗證規則(同dispatch functions之validate)，與parse＋check及條目validate取交集(皆過才算過)，預設null
 * @param {Boolean} [opt.rawText=false] 輸入是否以純文字模式運作布林值，true代表不解析JSON(json欄位為修剪後文字、check收文字)，預設false
 * @param {Boolean} [opt.acceptTruncated] 輸入是否接受REST文字類轉接器回報之截斷內容(交parse＋check裁決)布林值，預設為「有給自訂parse且非rawText」(自訂parse即搶救策略之同意訊號，見salvageTruncatedArray.mjs)，其餘情況截斷一律判失敗換家
 * @param {String} [opt.promptPrefix=防寫檔約束] 輸入prompt前綴字串，預設為防寫檔約束(見wkf/noSideEffectPrefix.mjs)，傳''關閉
 * @param {Number} [opt.timeoutMs=300000] 輸入單次嘗試逾時毫秒正整數，全套件統一預設300000
 * @param {Number} [opt.budgetMs=null] 輸入整條遞補鏈之時間預算毫秒正整數，預設null代表不限
 * @param {Number} [opt.minAttemptMs=20000] 輸入搭配budgetMs之開工門檻毫秒正整數，剩餘預算低於此值即不再開工，預設20000
 * @param {Number} [opt.maxRetries=0] 輸入同家重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，預設0(韌性交給遞補；端點不穩偶發空回之模型可調高令同鍵重試；截斷不重試)
 * @param {String} [opt.cwd=process.cwd()] 輸入子進程工作目錄字串，預設process.cwd()
 * @param {Object} [opt.store=null] 輸入游標持久化物件{get,set}，預設null代表用行程內記憶體
 * @param {*} [opt.meta=undefined] 輸入呼叫端自有資訊(分類、標籤、註記)，保留鍵保證永不轉傳下層，預設undefined
 * @param {Function} [opt.onEvent=null] 輸入遞補層事件回調函數，預設null。除上列外之其餘鍵(retryDelayMs、maxBuffer、shouldStop、coolDetect、cooldownMs等)亦一律原樣轉傳dispatchAiFallback
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否取得可用結果布林值)、json(通過驗證時之解析結果物件，不重解析，rawText模式下為文字)、providerId(實際使用之名稱)、keyIndex、keyId、ms(總耗時毫秒)、tried(遞補嘗試歷程陣列)、usage(api類之token用量原樣透傳，CLI類為null)、finishReason(REST文字類之正規化終止原因字串，CLI類為'')、truncated(是否為截斷內容布林值，接受搶救時ok亦可能為true)、compacted(僅opencode於任務中途壓縮過脈絡時有此鍵且為true，見dispatchOpencode.mjs檔頭【脈絡壓縮之旗標】)、error(錯誤訊息字串)、errorType(僅失敗時，機器可讀錯誤類別字串，一覽見getErrorType.mjs檔頭)，api-anthropic與claude帶key之失敗另帶failureKind(最後一筆失敗之細分類：沒額度、脈絡過長等，見failureKind.mjs；脈絡過長時整條遞補鏈已提前結束，error為'CONTEXT_TOO_LONG: …')與quotaExhausted(組內每一把金鑰皆沒額度之供應商名稱陣列，僅有時)，opencode因脈絡超限而被跳過者(續試其後之供應商)另帶contextTooLong(供應商名稱陣列，僅有時)，呼叫端給opt.envDown(輸入環境歸因函數async()=>Boolean，原樣轉傳遞補層，見dispatchAiFallback之opt.envDown)且遞補層歸因為環境因素(如本機斷網)時另帶envDown: true(僅為true時有此鍵；該次之冷卻n與持久連敗遞增已不落定，上層不必另問)，本函數不會reject
 * @example
 * //need cli in system PATH
 *
 * import callAiWithFallback from './src/wkf/callAiWithFallback.mjs'
 *
 * //鍵名須區分到模型並帶上路徑, 詳見dispatchAiFallback.mjs檔頭之id設計規則
 * let providers = {
 *     'agnes:agnes-3.0-flash': { kind: 'api-openai-compat', baseURL: 'https://apihub.agnes-ai.com/v1', model: 'agnes-3.0-flash', keys: ['sk-xxx'] },
 *     'claude:sonnet': { kind: 'claude', model: 'sonnet' },
 * }
 *
 * let test = async () => {
 *
 *     let r = await callAiWithFallback('只回覆JSON: {"a":1}', {
 *         providers,
 *         spec: { use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] },
 *         check: (j) => j.a === 1,
 *     })
 *     console.log(r.ok, r.json, r.providerId)
 *     // => true { a: 1 } 'agnes:agnes-3.0-flash'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function callAiWithFallback(prompt, opt = {}) {
    let t0 = Date.now()

    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return { ok: false, json: null, error: 'prompt must be a non-empty string', errorType: 'params', ms: 0, tried: [] }
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不起任何嘗試(訊息不回顯其值);
    //其後之get與omit只見此自有鍵之快照(原型鏈上之providers、spec、validate、timeoutMs等不再被讀到; 未列名而轉傳遞補層之鍵亦取自有鍵, getter拋錯者同以params回報)
    let rown = readOwnOpt('w-dispatch-ai callAiWithFallback', opt, OWN_KEYS, [], { all: true })
    if (rown.err !== '') {
        return { ok: false, json: null, error: rown.err, errorType: 'params', ms: 0, tried: [] }
    }
    opt = rown.o

    //providers(定義表)與spec, 呼叫端物件: 物化(只讀一次), 不可讀(拋錯之getter、已撤銷之Proxy)以params回報並標明是哪一個, 不reject
    let rprov = readCallerObj(get(opt, 'providers', null), 'providers')
    let rspec = readCallerObj(get(opt, 'spec', null), 'spec')
    if (!rprov.ok || !rspec.ok) {
        return { ok: false, json: null, error: rprov.ok ? rspec.msg : rprov.msg, errorType: 'params', ms: 0, tried: [] }
    }
    let providers = rprov.value
    let spec = rspec.value
    if (!isobj(providers) || !isobj(spec)) {
        return { ok: false, json: null, error: 'no valid provider for spec', errorType: 'params', ms: 0, tried: [] }
    }

    //spec.fallback, 呼叫端陣列: 先複製名稱(不可讀以spec之params回報), 令下方buildChain之錯誤只可能來自定義表條目
    try {
        let fb = get(spec, 'fallback', null)
        let pf = probeReadable(fb, 'spec') //可讀性先經探針(帳本R-USERFN-4): isearr對已撤銷之Proxy不再拋錯而回false, 會使不可讀之fallback被靜默當成未給; 訊息同下方catch之'spec is not readable'
        if (!pf.ok) {
            return { ok: false, json: null, error: pf.msg, errorType: 'params', ms: 0, tried: [] }
        }
        spec = { use: get(spec, 'use', ''), fallback: isearr(fb) ? [...fb] : null }
    }
    catch {
        return { ok: false, json: null, error: `spec is not readable: ${REASON_UNREADABLE}`, errorType: 'params', ms: 0, tried: [] } //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項)
    }

    //buildChain, 名稱查無定義即回報(fail fast), 不讓打錯字的fallback靜默消失; 定義表之條目不可讀亦以params回報(不reject)
    let bc = null
    try {
        bc = buildChain(providers, spec)
    }
    catch {
        return { ok: false, json: null, error: `provider entry is not readable: ${REASON_UNREADABLE}`, errorType: 'params', ms: 0, tried: [] } //同上
    }
    let { chain, missingAt } = bc
    if (missingAt.length > 0) {
        //只報位置、不含所給之名稱(V20)
        return { ok: false, json: null, error: `unknown provider name(s) in spec: ${missingAt.join(', ')}`, errorType: 'params', ms: 0, tried: [] }
    }
    if (chain.length === 0) {
        return { ok: false, json: null, error: 'no valid provider for spec', errorType: 'params', ms: 0, tried: [] }
    }

    let rawText = get(opt, 'rawText', false) === true
    let parse = get(opt, 'parse', null)
    let parseGiven = isfun(parse)
    if (!parseGiven) {
        parse = extractJsonLoose
    }
    let check = get(opt, 'check', null)
    if (!isfun(check)) {
        check = null
    }

    //acceptTruncated, 顯式布林值優先; 預設「有自訂parse且非rawText」——自訂parse即搶救策略之同意訊號(見檔頭【截斷】)
    let acceptTruncated = get(opt, 'acceptTruncated', null)
    if (!isbol(acceptTruncated)) {
        acceptTruncated = parseGiven && !rawText
    }

    let promptPrefix = get(opt, 'promptPrefix', null)
    if (!isestr(promptPrefix)) {
        promptPrefix = (promptPrefix === '') ? '' : NO_SIDE_EFFECT
    }

    //validate接進遞補層: 非法回覆＝這一家失敗, 遞補層換下一家(parse/check可為async, 經轉接器之validate與該次嘗試共用timeoutMs;
    //拋錯與reject不在此吞掉, 交轉接器視同驗證失敗並於stderr註記'validate threw: 訊息'); 通過者之解析結果記於parsedOf供取出成果。
    //回傳值一律經settleUserValue承接(判型同轉接器: then只讀一次, 同步回傳then getter拋錯之物件以同步值論), 不以原生await直接讀then。
    //parsedOf依「開始驗證之序號」只留最晚開始者: 逾時而被遞補層淘汰之前一家, 其晚到之解析結果不得覆寫後一家(同stdout時)之成果——
    //各家嘗試為序列, 成交者必為最後一次開始驗證者
    let parsedOf = new Map()
    let seq = 0
    let wkfValidate = async (stdout) => {
        let my = ++seq
        if (rawText) {
            let s = String(stdout || '').trim()
            if (s === '') {
                return false
            }
            return check ? (await settleUserValue(check(s))).value === true : true
        }
        let j = (await settleUserValue(parse(stdout))).value
        if (j === null || j === undefined) {
            return false //undefined多為解析函數未回傳, 與null同為不過
        }
        if (check && (await settleUserValue(check(j))).value !== true) {
            return false
        }
        let cur = parsedOf.get(stdout)
        if (!cur || cur.seq < my) {
            parsedOf.set(stdout, { seq: my, j })
        }
        return true
    }

    //交集: 前者不過即不過, 皆過才算過(前者拋錯亦即失敗); 前者之回傳值同樣經settleUserValue(真值判定同轉接器)
    let both = (a, b) => async (s) => ((await settleUserValue(a(s))).value ? b(s) : false)

    //呼叫層validate(2026-10-16前被本層validate靜默覆蓋)與條目validate一律與本層取交集
    let uv = buildOutputValidator(get(opt, 'validate', null))
    let validate = (uv === null) ? wkfValidate : both(uv, wkfValidate)
    chain = chain.map((e) => {
        let ev = buildOutputValidator(get(e, 'validate', null)) //e為buildChain之無原型快照, get只見自有鍵
        if (ev === null) {
            //條目帶validate鍵而值無效(undefined、null、''、無規則字串)時須剔除該鍵, 否則遞補層之條目覆寫以無效值蓋掉本層validate而繞過parse＋check
            return omitOwn(e, ['validate'])
        }
        return mergeOwn(e, { validate: both(ev, validate) })
    })

    //剔除本層自用鍵後原樣轉傳(含minAttemptMs/retryDelayMs/maxBuffer等), providers、validate與acceptTruncated由本層給定
    let r = await dispatchAiFallback(promptPrefix + prompt, mergeOwn(omitOwn(opt, OWN_KEYS), {
        providers: chain,
        validate,
        acceptTruncated,
        timeoutMs: get(opt, 'timeoutMs', null) || dfTimeoutMs, //全套件統一預設300000
    }))

    //result, 取validate通過時記下之解析結果(不重解析: 免async parse回Promise、免非決定性parse前後不一); 防禦性退回再解析一次(有上限)
    let result = null
    if (r.ok) {
        if (rawText) {
            result = String(r.stdout || '').trim()
        }
        else if (parsedOf.has(r.stdout)) {
            result = parsedOf.get(r.stdout).j
        }
        else {
            //防禦性: 未經本層驗證即成功者, 補跑完整parse＋check(上限timeoutMs), 不過即判驗證失敗。
            //2026-11-25 t628起REST轉接器之成功stdout於回傳前遮蔽金鑰: 模型輸出含金鑰而被遮蔽時, 回傳文字(已遮蔽)不同於validate所收之原文, 即走此路(使用者check多呼叫一次, json取自遮蔽後文字; 遮蔽後文字不過則判驗證失敗, fail-closed)
            let p = await awaitUserFn(() => wkfValidate(r.stdout), readTimerMs(opt, 'timeoutMs', dfTimeoutMs))
            result = (p.state === 'value' && p.value === true && parsedOf.has(r.stdout)) ? parsedOf.get(r.stdout).j : null
        }
    }
    let ok = r.ok && result !== null
    let providerId = get(r, 'providerId', null)
    let keyIndex = get(r, 'keyIndex', null)
    return {
        ok,
        json: result, //rawText模式下此欄為文字
        providerId,
        keyIndex,
        keyId: (keyIndex === null) ? providerId : `${providerId}#${keyIndex}`,
        ms: Date.now() - t0,
        tried: get(r, 'tried', []),
        usage: get(r, 'usage', null), //api類轉接器之token用量原樣透傳, CLI類為null(無可靠來源)
        finishReason: get(r, 'finishReason', ''), //REST文字類之正規化終止原因, CLI類為''
        truncated: get(r, 'truncated', false) === true, //接受搶救之截斷內容時ok亦可能為true
        ...(get(r, 'compacted', false) === true ? { compacted: true } : {}), //opencode於任務中途壓縮過脈絡(見dispatchOpencode.mjs檔頭【脈絡壓縮之旗標】), 成功與失敗皆同, 僅為true時帶出
        error: ok ? '' : (r.ok ? 'OUTPUT_VALIDATION_FAILED' : get(r, 'error', 'unknown error')),
        ...(ok ? {} : { errorType: r.ok ? 'validation' : get(r, 'errorType', 'exec') }), //機器可讀錯誤類別, 僅失敗時
        ...(!ok && !r.ok && isestr(get(r, 'failureKind', null)) ? { failureKind: r.failureKind } : {}), //細分類(api-anthropic與claude帶key之最後一筆失敗才有, 見failureKind.mjs), 僅失敗時
        ...(!ok && !r.ok && isearr(get(r, 'quotaExhausted', null)) ? { quotaExhausted: r.quotaExhausted } : {}), //整組皆沒額度之供應商id, 僅有時
        ...(!ok && !r.ok && isearr(get(r, 'contextTooLong', null)) ? { contextTooLong: r.contextTooLong } : {}), //因提示詞逾模型脈絡而跳過之opencode條目id, 僅有時
        ...(!ok && !r.ok && get(r, 'envDown', false) === true ? { envDown: true } : {}), //遞補層之環境歸因為真(整鏈皆敗且呼叫端回報環境因素如本機斷網; n與連敗已不落定), 僅為true時帶出, 上層不必另問
    }
}


export default callAiWithFallback
export { buildChain, NO_SIDE_EFFECT }
