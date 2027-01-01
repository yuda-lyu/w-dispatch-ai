import get from 'lodash-es/get.js'
import isobj from 'wsemi/src/isobj.mjs'
import callAiWithFallback from './wkf/callAiWithFallback.mjs'
import runFanout from './wkf/runFanout.mjs'
import runRolePipeline from './wkf/runRolePipeline.mjs'
import runFanoutPipeline from './wkf/runFanoutPipeline.mjs'
import readOwnOpt from './readOwnOpt.mjs'
import { readCallerObj } from './callUserFn.mjs'
import { mergeOwn } from './ownObj.mjs'
import fixPaths from './fixPaths.mjs'
import { cwdNow } from './toAbsPath.mjs'


// dispatchAiWkf.mjs — 工作流工廠: 注入provider定義表與共用預設, 回傳綁定版API
//
// 【用途】專案端只需注入一次providers(名稱 → dispatchAiFallback條目)與共用設定
//   (cwd、store、onEvent、timeoutMs…), 之後以名稱宣告工作流即可, 不必每次傳定義表。
//
// 【並行與游標之說明】多名額並行且共用同一store時, 游標read-modify-write
//   可能交錯, 造成金鑰輪替不完全均攤——只影響公平性、不影響正確性(每把金鑰仍有效),
//   故不加鎖; 要求嚴格均攤者可注入自帶佇列的store。
//
// 【本函數為同步工廠會throw】providers無效(及defaults不可讀, 2026-10-16起)屬設定錯誤, 應於啟動期即失敗(fail fast),
//   與各dispatch函數「不reject」之約定不衝突——後者是執行期呼叫, 前者是組裝期設定。
//
// 【定義表之鍵名即條目id】該鍵名會成為dispatchAiFallback之條目id(游標鍵與日誌標籤),
//   須區分到「模型」而非只到「廠商」——鍵名取'claude'則日後無法同時掛sonnet與opus,
//   且日誌看不出實際用了哪個模型; 同一模型經不同路徑(REST／CLI／不同閘道)取得時,
//   額度池與故障域各自獨立而屬不同供應商, 鍵名須帶上路徑加以區分。
//   命名規則與取捨詳見dispatchAiFallback.mjs檔頭之「條目id之設計規則」。
//
// 【timeout速覽】(完整說明見README之「Timeout 總覽」)
//   單次AI嘗試: timeoutMs, 全套件統一預設300000(5分鐘, 單一來源dfTimeoutMs.mjs),
//     直接呼叫轉接器與工作流內皆同一數字;
//   單一名額(遞補鏈): budgetMs, 預設null不限; minAttemptMs開工門檻預設20000(無budget時不作用);
//   工作流總時長: 無獨立參數(刻意)——由結構推導: Fanout≈最慢名額+整合(並行),
//     RolePipeline≈Σ各階段(序列); 要上限就對每名額設budgetMs。
//   最壞情況公式: 名額≤K×timeoutMs(K=鏈組數, 逾時每組只燒一次即跳組)。
//   非同步之validate/parse/check計入單次嘗試(與子進程/HTTP共用timeoutMs); prompt函式(可為async)之耗時計入該段budgetMs。
//   調整四層(細者覆蓋粗者): defaults(此處) → 各工作流callOpt → 階段/名額規格 → provider條目。
//
// 【定義providers時如何選kind: CLI或API】判準是「該階段需不需要工具」:
//   需要讀本機檔案、grep、執行指令、抓網頁 → CLI類kind(opencode/claude/codex/antigravity);
//   純文字生成(素材皆已在prompt內) → API類kind(api-openai-compat), 免安裝免登入且較快。
//   工作流常態是混用: runFanout之候選生成與整合、runRolePipeline之審計修訂等
//   多屬純文字階段可走API; 唯獨需要實際翻閱專案檔案的階段必須走CLI。
//   API類不支援工具且不會自建工具迴圈, 理由詳見adapters.mjs檔頭之選型判準區塊。
//
// 【工具無法向上層轉送】工作流各名額(如runFanout之agents)只是同行程之async函數呼叫,
//   非獨立agent; 模型回傳之tool_calls受會話束縛而無法外傳給上層agent(如hermes)代跑,
//   故「讓外殼提供工具給工作流內的模型使用」在本架構下不成立——需要工具就選CLI類kind。


/**
 * 建立AI工作流執行環境(工廠)，注入provider定義表與共用預設後回傳綁定版API
 *
 * 特點：
 * providers為名稱對dispatchAiFallback條目之定義表，之後各工作流以名稱宣告主模型與遞補鏈；
 * defaults為共用呼叫設定，各工作流之callOpt與名額規格可逐項覆寫；
 * 回傳之各函數皆不reject；本工廠為同步函數，providers無效或defaults不可讀(拋錯之getter、已撤銷之Proxy)時throw(設定錯誤應於啟動期即失敗)
 *
 * @param {Object} opt 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀同步throw)
 * @param {Object} opt.providers 輸入provider定義表物件(名稱 → dispatchAiFallback條目：{ kind, model, keys, exe, provider, config, sandbox, extraArgs... })
 * @param {Object} [opt.defaults={}] 輸入共用呼叫設定物件(cwd、store、onEvent、timeoutMs、budgetMs、maxRetries、promptPrefix、parse等)，預設{}
 * @returns {Object} 回傳綁定版API物件，內含callAi(單一名額呼叫)、runFanout(多開＋整合)、runRolePipeline(串行角色鏈)、runFanoutPipeline(多開＋整合＋角色鏈)、providers(定義表原樣)
 * @example
 * //need cli in system PATH
 *
 * import dispatchAiWkf from './src/dispatchAiWkf.mjs'
 *
 * //定義表之鍵名即dispatchAiFallback之條目id, 須區分到模型而非只到廠商,
 * //同一模型經不同路徑取得時須帶上路徑(REST與CLI屬兩個供應商, 能力與速度皆不同)
 * let wkf = dispatchAiWkf({
 *     providers: {
 *         'agnes:agnes-3.0-flash': { kind: 'api-openai-compat', baseURL: 'https://apihub.agnes-ai.com/v1', model: 'agnes-3.0-flash', keys: ['sk-xxx'] },
 *         'oc:opencode/deepseek-v4.1-flash-free': { kind: 'opencode', model: 'opencode/deepseek-v4.1-flash-free', useStoredAuth: false },
 *         'claude:sonnet': { kind: 'claude', model: 'sonnet' },
 *         'claude:opus': { kind: 'claude', model: 'opus' },
 *         'codex:gpt-5.6-luna': { kind: 'codex', model: 'gpt-5.6-luna' },
 *     },
 *     defaults: { timeoutMs: 300000 },
 * })
 *
 * let test = async () => {
 *
 *     //單一名額: 主模型＋遞補鏈
 *     let r1 = await wkf.callAi('只回覆JSON: {"a":1}', { spec: { use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] }, check: (j) => j.a === 1 })
 *     console.log(r1.ok, r1.json)
 *     // => true { a: 1 }
 *
 *     //Fanout工作流: 多開執行＋單點整合
 *     //純文字階段用REST(快), 需要讀專案檔案之階段才用CLI(有工具)
 *     let r2 = await wkf.runFanout({
 *         task: '分析並只回覆JSON: {"essence":"..."}',
 *         agents: [
 *             { use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] },
 *             { use: 'claude:sonnet' },
 *         ],
 *         integrate: { use: 'codex:gpt-5.6-luna' },
 *         check: (j) => !!j.essence,
 *     })
 *     console.log(r2.ok, r2.integrated)
 *     // => true true
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
function dispatchAiWkf(opt = {}) {

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者throw(同步工廠之組裝期設定錯誤, 訊息不回顯其值);
    //原型鏈上之providers(含金鑰之定義表)與defaults不再被讀到
    let rown = readOwnOpt('w-dispatch-ai dispatchAiWkf', opt, ['providers', 'defaults'])
    if (rown.err !== '') {
        throw new Error(`dispatchAiWkf: ${rown.err}`)
    }
    opt = rown.o
    let providers = get(opt, 'providers', null)
    if (!isobj(providers)) {
        throw new Error('dispatchAiWkf: opt.providers must be an object (name → provider entry)')
    }
    //defaults, 呼叫端物件: 於工廠內物化一次(各綁定函數之展開皆讀副本, 不於呼叫時同步拋錯); 不可讀(拋錯之getter、已撤銷之Proxy)屬設定錯誤, 同providers於組裝期throw
    let rdefaults = readCallerObj(get(opt, 'defaults', null), 'defaults')
    if (!rdefaults.ok) {
        throw new Error(`dispatchAiWkf: opt.${rdefaults.msg}`)
    }
    let defaults = isobj(rdefaults.value) ? rdefaults.value : Object.create(null) //readCallerObj之快照為無原型; 無效(非物件)視為未給

    //相對路徑於建立當時定案(帳本R-LATEPATH-1): defaults內之cwd等, 與providers各條目自帶者(entryPathBase: 遞補層解析條目相對路徑之基準; providers本身原樣保留)
    defaults = mergeOwn(fixPaths(defaults), { entryPathBase: cwdNow() })

    //合併語意(2026-12-14 dai1158 第1158項②, 帳本R-OWNOPT-1; 本工廠內單一規則): 以mergeOwn由左而右合併(defaults ← 逐次設定或callOpt),
    //「給了undefined」視為未給、不蓋掉defaults之值(K3; 修前之展開語法 `{ ...defaults, ...so }` 會以undefined蓋掉, 令預設悄悄失效); 函數與其他值照常覆寫;
    //結果為無原型之快照(其後讀未給之鍵不讀被污染之Object.prototype)。defaults ← callOpt(各工作流) ← 名額／階段規格 ← 條目, 各層同此規則(下層見wkf/runFanout、runRolePipeline、dispatchAiFallback)
    //mergeCallOpt, defaults併入各工作流之callOpt; callOpt不可讀(拋錯之getter、已撤銷之Proxy)時原樣交下層,
    //由各工作流以失敗結果回報(此處若展開會同步拋錯, 連Promise都不回); callOpt給了而非物件(原始值、陣列、函數)視為未給(只取defaults; 修前之展開會把字串攤成索引鍵)
    let mergeCallOpt = (o) => {
        let co = get(o, 'callOpt', {})
        let r = readCallerObj(co, 'callOpt')
        return r.ok ? mergeOwn(defaults, isobj(r.value) ? r.value : null) : co
    }

    //bound, 逐次設定物件o之入口判定(帳本R-OWNOPT-1, 2026-12-13第911項): 下方之展開(...o)會把原始值、陣列、類別實例攤平成一般物件, 交下層時已看不出其型別與原型鏈, 故須於此先判;
    //o不合(原始值、陣列、類別實例、Object.create之物件、不可讀)時原樣交下層函數, 由其依各自之失敗結構回報(errorType 'params'、不起任何嘗試; 下層與此處同用readOwnOpt判定);
    //合格者取自有鍵之快照(每鍵只讀一次)再展開
    let bound = (fn, o, build) => {
        let r = readOwnOpt('w-dispatch-ai dispatchAiWkf', o, ['providers'], [], { all: true })
        return fn(r.err !== '' ? o : build(r.o))
    }

    return {
        providers,

        //單一名額呼叫: callAi(prompt, { spec:{use,fallback}, check, ... })
        callAi: (prompt, o = {}) => bound((x) => callAiWithFallback(prompt, x), o, (so) => mergeOwn(defaults, so, { providers })),

        //Fanout工作流: runFanout({ task, agents, integrate, check, schema, minCandidates, callOpt? })
        runFanout: (o = {}) => bound(runFanout, o, (so) => mergeOwn(so, { providers, callOpt: mergeCallOpt(so) })),

        //RolePipeline工作流: runRolePipeline({ input, stages, callOpt? })
        runRolePipeline: (o = {}) => bound(runRolePipeline, o, (so) => mergeOwn(so, { providers, callOpt: mergeCallOpt(so) })),

        //FanoutPipeline工作流: runFanoutPipeline({ task, agents, integrate, stages, check, schema, callOpt? })
        runFanoutPipeline: (o = {}) => bound(runFanoutPipeline, o, (so) => mergeOwn(so, { providers, callOpt: mergeCallOpt(so) })),
    }
}


export default dispatchAiWkf
