import get from 'lodash-es/get.js'
import { omitOwn, mergeOwn } from '../ownObj.mjs'
import { cwdNow } from '../toAbsPath.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import callAiWithFallback from './callAiWithFallback.mjs'
import readOwnOpt from '../readOwnOpt.mjs'
import readTimerMs from '../readTimerMs.mjs'
import castBudgetMs from '../castBudgetMs.mjs'
import dfTimeoutMs from '../dfTimeoutMs.mjs'
import { awaitUserFn, readCallerObj, asText } from '../callUserFn.mjs'


// runRolePipeline.mjs — RolePipeline工作流: 多角色串行鏈(stage1 → … → stageN)
//
// 【結構】各階段可各自指定AI(use)、遞補鏈(fallback)、提示詞(角色與任務)與檢核;
//   前一階段的成果傳給下一階段、一路傳到最末階段, 其成果即工作流成果。
//
// 【提示詞為函數】stage.prompt收ctx = { input, prev, results, index }:
//   input＝工作流輸入(如原始任務或Fanout的整合稿)、prev＝上一階段成果、
//   results＝已完成各階段成果(依id查詢, 例如修訂階段要同時引用初稿與審計意見)。
//
// 【部分接受】某階段(含遞補全敗)失敗即中止後續, 但已完成階段之成果完整回傳
//   (failedStage標明斷點), 呼叫端可據此只重跑失敗段而非整條鏈。
//
// 【實測依據(2026-08-10評比)】審計類角色鏈曾出現「審計刪過頭」——
//   修訂／終審提示詞應包含護欄「意見未涉及的內容不可刪除」; 此屬提示詞設計,
//   本函數不代寫角色提示詞, 由呼叫端(或上層預設模板)自理。


//各階段規格自用之鍵, 其餘鍵覆寫該階段之呼叫設定
//meta為保留鍵: 呼叫端於階段規格掛自有資訊(如draft/audit分類)用, 保證永不轉傳下層
let STAGE_KEYS = ['id', 'use', 'fallback', 'prompt', 'check', 'meta']


/**
 * 執行RolePipeline工作流：多角色串行鏈
 *
 * 特點：
 * 各階段可各自指定use／fallback／prompt／check(含rawText純文字階段)；
 * 階段成果依序傳遞，最末階段成果即工作流成果；
 * 失敗即止但已完成成果完整回傳(部分接受、便於接續重跑失敗段)；
 * 本函數不會reject
 *
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回失敗結果，帶errorType 'params'，不起任何嘗試)，預設{}
 * @param {Object} opt.providers 輸入provider定義表物件(名稱 → 條目)
 * @param {*} [opt.input=null] 輸入工作流輸入(原始任務字串或前一工作流之成果物件)，提供給各階段ctx.input，預設null
 * @param {Array} opt.stages 輸入階段規格陣列，各元素{ id, use, fallback, prompt:(ctx)=>String, check?, rawText?, maxRetries?, timeoutMs? }等，prompt可為async(等待上限為該階段timeoutMs與budgetMs取小，耗時自budgetMs扣除；拋錯、reject、逾時以該階段失敗回報)；meta為保留鍵，呼叫端自有資訊(分類、標籤)掛此鍵保證永不轉傳下層
 * @param {Object} [opt.callOpt={}] 輸入透傳callAiWithFallback之共用設定，預設{}
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(布林值)、result(最末階段成果)、stages(id對階段完整呼叫結果之物件)、results(id對階段成果之物件)、order(階段id順序陣列)、failedStage(失敗階段id，無失敗為null)、totalMs(總耗時毫秒)、error(錯誤訊息字串)，本函數不會reject
 * @example
 * //need cli in system PATH
 *
 * import runRolePipeline from './src/wkf/runRolePipeline.mjs'
 *
 * let providers = {
 *     'claude:sonnet': { kind: 'claude', model: 'sonnet' },
 *     'codex:gpt-5.6-luna': { kind: 'codex', model: 'gpt-5.6-luna' },
 * }
 *
 * let test = async () => {
 *
 *     let r = await runRolePipeline({
 *         providers,
 *         input: '原始任務',
 *         stages: [
 *             { id: 'draft', use: 'claude:sonnet', prompt: (ctx) => `就「${ctx.input}」寫初稿, 只回覆JSON: {"text":"..."}` },
 *             { id: 'review', use: 'codex:gpt-5.6-luna', prompt: (ctx) => `審閱並修訂, 只回覆同格式JSON: ${JSON.stringify(ctx.prev)}` },
 *         ],
 *     })
 *     console.log(r.ok, r.order, r.failedStage)
 *     // => true [ 'draft', 'review' ] null
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function runRolePipeline(opt = {}) {
    let t0 = Date.now()

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以失敗結果回報(errorType 'params')、不起任何嘗試(訊息不回顯其值);
    //其後之get只見此自有鍵之快照(原型鏈上之providers、stages、callOpt等不再被讀到)
    let rown = readOwnOpt('w-dispatch-ai runRolePipeline', opt, ['providers', 'input', 'stages', 'callOpt'], [], { all: true })
    if (rown.err !== '') {
        return { ok: false, result: null, stages: {}, results: {}, order: [], failedStage: null, totalMs: 0, error: rown.err, errorType: 'params' }
    }
    opt = rown.o
    let providers = get(opt, 'providers', null)
    let input = get(opt, 'input', null)
    let stages = get(opt, 'stages', null)

    //callOpt, 呼叫端物件: 物化(只讀一次), 不可讀以失敗結果回報(不reject)
    let rcallOpt = readCallerObj(get(opt, 'callOpt', {}), 'callOpt')
    if (!rcallOpt.ok) {
        return { ok: false, result: null, stages: {}, results: {}, order: [], failedStage: null, totalMs: 0, error: rcallOpt.msg }
    }
    let callOpt = mergeOwn({ pathBase: get(opt, 'pathBase', null) ?? cwdNow() }, rcallOpt.value) //pathBase: 遞補層解析相對路徑之基準, 於呼叫當時定案(第2階段起在前一階段完成之後; 帳本R-LATEPATH-1); runFanoutPipeline傳入其自身被呼叫時者

    if (!isarr(stages) || stages.length === 0) { //不用isearr: 其於長度恰為1時會判型第0個元素(wsemi 1.9.68以前敵意元素即拋; 1.9.69起回false, 整個陣列被判無效而掩蓋逐元素之params), 元素交下方readCallerObj(經probeReadable)逐一防護
        return { ok: false, result: null, stages: {}, results: {}, order: [], failedStage: null, totalMs: 0, error: 'stages must be a non-empty array' }
    }

    let results = {} //id → 成果(json或文字)
    let details = {} //id → 完整呼叫結果
    let order = []
    let prev = null

    for (let i = 0; i < stages.length; i++) {
        //stage, 呼叫端物件: 物化(只讀一次), 不可讀以該階段失敗回報並保留已完成成果(同prompt函式拋錯), 不reject
        let rstage = readCallerObj(stages[i], `stages[${i}]`)
        if (!rstage.ok) {
            let sid = `stage${i + 1}`
            order.push(sid)
            details[sid] = { ok: false, error: rstage.msg }
            return { ok: false, result: null, stages: details, results, order, failedStage: sid, totalMs: Date.now() - t0, error: rstage.msg }
        }
        let stage = rstage.value
        let id = isestr(get(stage, 'id', '')) ? stage.id : `stage${i + 1}`
        order.push(id)

        let promptFn = get(stage, 'prompt', null)
        if (!isfun(promptFn)) {
            details[id] = { ok: false, error: `stage[${id}].prompt must be a function` }
            return { ok: false, result: null, stages: details, results, order, failedStage: id, totalMs: Date.now() - t0, error: details[id].error }
        }
        //overrides, 剔除階段自用鍵後其餘鍵覆寫該階段呼叫設定(rawText、maxRetries、timeoutMs等)
        let overrides = omitOwn(stage, STAGE_KEYS)

        //prompt函式拋錯(如讀上一階段成果之欄位而TypeError)以該階段失敗回報並保留已完成成果, 不reject;
        //prompt函式可為async(帳本R-USERFN-1): 等待上限為該階段timeoutMs與budgetMs取小, 其耗時自budgetMs扣除後交下層(階段≤budgetMs),
        //拋錯、reject以'stage[id].prompt threw: 訊息'、逾時以'stage[id].prompt did not settle within Ns'回報
        let stageOpt = mergeOwn(callOpt, overrides) //2026-12-14 dai1158 第1158項②: 階段規格之undefined視為未給、不蓋掉callOpt(含defaults)之值; 無原型
        let stageBudget = castBudgetMs(get(stageOpt, 'budgetMs', null)) //執行期之剩餘時間(主控裁示D11甲): ≤0為已無時間、小數向下取整, 未給或非數值為不限
        let stageTo = readTimerMs(stageOpt, 'timeoutMs', dfTimeoutMs)
        let tp = Date.now()
        let pr = await awaitUserFn(() => promptFn({ input, prev, results, index: i }), stageBudget === null ? stageTo : Math.min(stageTo, stageBudget))
        if (pr.state !== 'value') {
            details[id] = { ok: false, error: pr.state === 'timeout' ? `stage[${id}].prompt ${pr.msg}` : `stage[${id}].prompt threw: ${pr.msg}` }
            return { ok: false, result: null, stages: details, results, order, failedStage: id, totalMs: Date.now() - t0, error: details[id].error }
        }
        let prompt = asText(pr.value) //以asText取文字(不經isestr, 不拋錯); String包裝物件取其原始字串
        if (prompt === '') {
            details[id] = { ok: false, error: `stage[${id}].prompt returned empty` }
            return { ok: false, result: null, stages: details, results, order, failedStage: id, totalMs: Date.now() - t0, error: details[id].error }
        }
        if (stageBudget !== null) {
            stageOpt.budgetMs = Math.max(stageBudget - (Date.now() - tp), 0) //扣prompt等待後之剩餘; 0即已無時間, 遞補層不送出、回budget exhausted(修前夾至≥1以避開「0＝不限」)
        }
        let r = await callAiWithFallback(prompt, mergeOwn(stageOpt, { providers, spec: { use: get(stage, 'use', ''), fallback: get(stage, 'fallback', null) }, check: get(stage, 'check', null) }))
        details[id] = r
        if (!r.ok) {
            //失敗即止: 已完成階段成果保留於results, 供呼叫端接續重跑
            return { ok: false, result: null, stages: details, results, order, failedStage: id, totalMs: Date.now() - t0, error: `stage[${id}] failed: ${r.error}` }
        }
        results[id] = r.json
        prev = r.json
    }

    return { ok: true, result: prev, stages: details, results, order, failedStage: null, totalMs: Date.now() - t0, error: '' }
}


export default runRolePipeline
