import get from 'lodash-es/get.js'
import isarr from 'wsemi/src/isarr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import castCountOr from '../castCountOr.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import { mergeOwn } from '../ownObj.mjs'
import callAiWithFallback from './callAiWithFallback.mjs'
import castTimerMs from '../castTimerMs.mjs'
import castBudgetMs from '../castBudgetMs.mjs'
import dfTimeoutMs from '../dfTimeoutMs.mjs'
import { awaitUserFn, readCallerObj, asText } from '../callUserFn.mjs'


// runFanout.mjs — Fanout工作流: 多開執行＋單點整合收斂
//
// 【結構】前段(fanout)並行開N個AI名額執行同一任務, 各名額可指定主模型與自帶fallback;
//   後段開單一AI名額把成功候選整合成最終版; 整合成果即工作流成果。
//
// 【部分接受】個別名額失敗不炸整輪: 成功候選達minCandidates才進整合;
//   未達門檻(含恰為1份)時不硬整合, 直接以首位成功候選為成果(integrated:false)——
//   單稿無從「整合」, 硬呼叫整合者只是空耗一次額度。
//   全部失敗才回ok:false, 且已成功候選仍完整回傳(便於接續重試)。
//
// 【實測依據(2026-08-10評比)】整合者是本流程的單點故障——端點不穩的模型
//   (如偶發靜默空回者)當整合者時, 靠spec.fallback遞補或maxRetries調高才能保住整條鏈。
//   注意推理模型之空回常是推理耗盡輸出上限(REST類以截斷回報且不重試, 見checkTruncation.mjs),
//   該調的是max_tokens而非maxRetries。


/**
 * 預設整合提示詞模板：把成功候選JSON併入整合任務
 *
 * @param {Array} candidates 輸入成功候選物件陣列
 * @param {Object} [opt={}] 輸入設定物件(取schema作為輸出格式示意)，預設{}
 * @returns {String} 回傳整合提示詞字串
 */
function defaultIntegratePrompt(candidates, opt = {}) {
    let schema = get(opt, 'schema', '')
    let schemaLine = isestr(schema) ? `\n只回覆 JSON 物件，不要任何其他說明文字，格式與候選相同：\n${schema}\n` : '\n只回覆 JSON 物件，不要任何其他說明文字，格式與候選相同。\n'
    return `你是整合者。以下是同一任務由 ${candidates.length} 個獨立執行產生的候選結果（JSON），請整合成單一最佳版本：擇優合併、去重、保留最完整的證據標注與爭議呈現，不可加入候選中沒有的數字或結論。
${schemaLine}
${candidates.map((c, i) => `【候選 ${i + 1}】\n${JSON.stringify(c)}`).join('\n\n')}`
}


/**
 * 執行Fanout工作流：多開執行與單點整合
 *
 * 特點：
 * 前段各名額並行執行同一任務，各名額可指定主模型(use)與自帶遞補鏈(fallback)；
 * 後段為單一整合名額，同樣可帶遞補鏈；
 * 個別名額失敗不中斷整輪，成功候選未達minCandidates時以首位候選為成果(integrated:false)不硬整合；
 * 成功候選完整保留於回傳(部分接受、便於接續重試整合)；
 * 本函數不會reject
 *
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回失敗結果，帶errorType 'params'，不起任何嘗試)，預設{}
 * @param {Object} opt.providers 輸入provider定義表物件(名稱 → 條目)，透傳callAiWithFallback
 * @param {String} opt.task 輸入前段各名額共用之任務提示詞字串
 * @param {Array} opt.agents 輸入前段名額規格陣列，各元素{ use, fallback, check?, maxRetries?, timeoutMs? }等(check可覆寫頂層檢核；除use/fallback/check/meta外之鍵覆寫該名額呼叫設定；meta為保留鍵，呼叫端自有資訊掛此鍵保證永不轉傳下層)
 * @param {Object} opt.integrate 輸入整合名額規格物件{ use, fallback, prompt?, check?, ... }，prompt可為(candidates)=>String或回傳Promise之自訂整合提示詞(省略用預設模板；等待上限為整合名額timeoutMs與budgetMs取小，拋錯、reject、逾時以整合失敗回報並保留候選)；check為終稿專屬檢核(終稿判準常與候選不同，如須含固定段落)，未給則沿用頂層check；meta為保留鍵同agents
 * @param {Function} [opt.check=null] 輸入檢核函數(json)=>Boolean，作為候選與終稿之共用預設，名額規格與integrate可各自帶check覆寫，預設null
 * @param {String} [opt.schema=''] 輸入輸出格式示意字串，供預設整合模板嵌入，預設''
 * @param {Number} [opt.minCandidates=2] 輸入進入整合所需之最少成功候選數正整數(1至4294967295之整數或其十進位數字字串，Infinity與'0x3'等視為未給)，未達門檻以首位候選為成果，預設2
 * @param {Object} [opt.callOpt={}] 輸入透傳callAiWithFallback之共用設定(cwd、store、onEvent、timeoutMs、promptPrefix等)，預設{}
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(布林值)、result(工作流成果)、integrated(是否經過整合布林值)、agents(各名額完整結果陣列)、candidates(成功候選陣列)、integrateDetail(整合呼叫完整結果)、totalMs(總耗時毫秒)、error(錯誤訊息字串)，本函數不會reject
 * @example
 * //need cli in system PATH
 *
 * import runFanout from './src/wkf/runFanout.mjs'
 *
 * let providers = {
 *     'agnes:agnes-3.0-flash': { kind: 'api-openai-compat', baseURL: 'https://apihub.agnes-ai.com/v1', model: 'agnes-3.0-flash', keys: ['sk-xxx'] },
 *     'claude:sonnet': { kind: 'claude', model: 'sonnet' },
 * }
 *
 * let test = async () => {
 *
 *     let r = await runFanout({
 *         providers,
 *         task: '分析並只回覆JSON: {"essence":"..."}',
 *         agents: [
 *             { use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] },
 *             { use: 'claude:sonnet' },
 *         ],
 *         integrate: { use: 'claude:sonnet' },
 *         check: (j) => !!j.essence,
 *     })
 *     console.log(r.ok, r.integrated, r.candidates.length)
 *     // => true true 2
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function runFanout(opt = {}) {
    let t0 = Date.now()

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以失敗結果回報(errorType 'params')、不起任何嘗試(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之providers、agents、callOpt等不再被讀到)
    let rown = readOwnOpt('w-dispatch-ai runFanout', opt, ['providers', 'task', 'agents', 'integrate', 'check', 'schema', 'minCandidates', 'callOpt'], [], { all: true })
    if (rown.err !== '') {
        return { ok: false, result: null, integrated: false, agents: [], candidates: [], totalMs: 0, error: rown.err, errorType: 'params' }
    }
    opt = rown.o
    let providers = get(opt, 'providers', null)
    let task = get(opt, 'task', '')
    let agents = get(opt, 'agents', null)
    let integrate = get(opt, 'integrate', null)
    let check = get(opt, 'check', null)

    //callOpt, 呼叫端物件: 物化(只讀一次), 不可讀以失敗結果回報(不reject)
    let rcallOpt = readCallerObj(get(opt, 'callOpt', {}), 'callOpt')
    if (!rcallOpt.ok) {
        return { ok: false, result: null, integrated: false, agents: [], candidates: [], totalMs: 0, error: rcallOpt.msg }
    }
    let callOpt = rcallOpt.value

    task = asText(task) //同頂層prompt: String包裝物件取其原始字串, 判型不執行使用者程式碼
    if (task === '') {
        return { ok: false, result: null, integrated: false, agents: [], candidates: [], totalMs: 0, error: 'task must be a non-empty string' }
    }
    if (!isarr(agents) || agents.length === 0) { //不用isearr: 其於長度恰為1時會判型第0個元素(wsemi 1.9.68以前敵意元素即拋; 1.9.69起回false, 整個陣列被判無效而掩蓋逐元素之params), 元素交下方readCallerObj(經probeReadable)逐一防護
        return { ok: false, result: null, integrated: false, agents: [], candidates: [], totalMs: 0, error: 'agents must be a non-empty array' }
    }

    //minCandidates, 次數類: iseint count且至少1才採用(用轉換值), 其餘(Infinity、'0x3'、超過4294967295等)視為未給用2(帳本R-COUNT-1)
    let minCandidates = castCountOr(get(opt, 'minCandidates', null), 2, 1)

    //前段: 並行多開, 個別失敗不炸整輪
    //各名額可自帶check覆寫頂層(候選與終稿判準本可不同); 自spec抽出而非留在overrides,
    //否則會被後方明給之check靜默覆蓋(曾為死鍵); meta為保留鍵一併抽出, 保證永不轉傳
    //名額規格非物件(如null)或不可讀(拋錯之getter、已撤銷之Proxy)時該名額以params失敗回報, 其餘照跑, 不令解構拋錯而整輪reject;
    //規格先物化(只讀一次); 組訊息時不對物件呼叫String(spec)(toString拋錯之物件會再拋), 只報typeof
    let rsAgents = await Promise.all(agents.map((spec0, i) => {
        let rspec = readCallerObj(spec0, `agents[${i}]`)
        if (!rspec.ok) {
            return { ok: false, json: null, error: rspec.msg, errorType: 'params', ms: 0, tried: [] }
        }
        let spec = rspec.value
        if (!isobj(spec)) {
            let shown = (spec === null || (typeof spec !== 'object' && typeof spec !== 'function')) ? String(spec) : typeof spec //原始值照舊顯示其值, 物件類只報typeof
            return { ok: false, json: null, error: `agent spec must be an object: ${shown}`, errorType: 'params', ms: 0, tried: [] }
        }
        let { use, fallback, check: checkAgent, meta, ...overrides } = spec
        //合併(2026-12-14 dai1158 第1158項②): callOpt ← 名額規格之其餘鍵, 值為undefined者視為未給、不蓋掉callOpt(含defaults)之值; 結果無原型
        return callAiWithFallback(task, mergeOwn(callOpt, overrides, { providers, spec: { use, fallback }, check: isfun(checkAgent) ? checkAgent : check }))
    }))
    let candidates = rsAgents.filter((r) => r.ok).map((r) => r.json)

    //全部失敗
    if (candidates.length === 0) {
        return { ok: false, result: null, integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: 'all agents failed' }
    }

    //未達整合門檻(含恰為1份): 不硬整合, 以首位成功候選為成果
    if (candidates.length === 1 || candidates.length < minCandidates) {
        return { ok: true, result: candidates[0], integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: '' }
    }

    //後段: 整合; integrate為呼叫端物件: 物化(只讀一次), 不可讀以整合失敗回報並保留成功候選(不reject)
    let rint = readCallerObj(integrate, 'integrate')
    if (!rint.ok) {
        return { ok: false, result: null, integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: rint.msg }
    }
    integrate = rint.value
    if (!integrate || !isestr(get(integrate, 'use', ''))) {
        return { ok: false, result: null, integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: 'integrate spec (with use) is required' }
    }
    //整合可帶獨立check(終稿判準常較候選嚴, 如須含固定小標題), 未給則沿用頂層check; meta為保留鍵一併抽出
    let { use, fallback, prompt: intPromptFn, check: checkInt, meta, ...intOverrides } = integrate
    //整合prompt函式拋錯以整合失敗回報並保留成功候選(同整合失敗之既有回傳形狀), 不reject;
    //整合prompt函式可為async(帳本R-USERFN-1); 自訂與預設模板同走awaitUserFn(預設模板以JSON.stringify序列化呼叫端parse之產物亦可能拋錯, 如BigInt);
    //等待上限為整合名額之timeoutMs與budgetMs取小, 其耗時自budgetMs扣除後交下層(整合段≤budgetMs), 逾時以'integrate prompt did not settle within Ns'回報
    let intOpt = mergeOwn(callOpt, intOverrides) //同上: 整合規格之undefined視為未給, 無原型
    let intBudget = castBudgetMs(get(intOpt, 'budgetMs', null)) //執行期之剩餘時間(主控裁示D11甲): ≤0為已無時間、小數向下取整, 未給或非數值為不限
    let intTo = castTimerMs(get(intOpt, 'timeoutMs', null), dfTimeoutMs)
    let tp = Date.now()
    let pr = await awaitUserFn(() => (isfun(intPromptFn) ? intPromptFn(candidates) : defaultIntegratePrompt(candidates, opt)), intBudget === null ? intTo : Math.min(intTo, intBudget))
    if (pr.state !== 'value') {
        return { ok: false, result: null, integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: pr.state === 'timeout' ? `integrate prompt ${pr.msg}` : `integrate prompt threw: ${pr.msg}` }
    }
    let intPrompt = asText(pr.value) //以asText取文字(不經isestr, 不拋錯); String包裝物件取其原始字串; 字樣同callAi之prompt檢核
    if (intPrompt === '') {
        return { ok: false, result: null, integrated: false, agents: rsAgents, candidates, totalMs: Date.now() - t0, error: 'integrate failed: prompt must be a non-empty string' }
    }
    if (intBudget !== null) {
        intOpt.budgetMs = Math.max(intBudget - (Date.now() - tp), 0) //扣prompt等待後之剩餘; 0即已無時間, 遞補層不送出、回budget exhausted(修前夾至≥1以避開「0＝不限」)
    }
    let rInt = await callAiWithFallback(intPrompt, mergeOwn(intOpt, { providers, spec: { use, fallback }, check: isfun(checkInt) ? checkInt : check }))

    return {
        ok: rInt.ok,
        result: rInt.ok ? rInt.json : null,
        integrated: rInt.ok,
        agents: rsAgents,
        candidates, //即使整合失敗, 成功候選仍完整回傳, 供接續重試整合(只重跑整合段)
        integrateDetail: rInt,
        totalMs: Date.now() - t0,
        error: rInt.ok ? '' : `integrate failed: ${rInt.error}`,
    }
}


export default runFanout
export { defaultIntegratePrompt }
