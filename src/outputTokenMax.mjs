import isobj from 'wsemi/src/isobj.mjs'
import getEnvValue from 'wsemi/src/getEnvValue.mjs'
import castIntOr from './castIntOr.mjs'


// outputTokenMax.mjs — opencode單次回應輸出上限(OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX)之決定與注入(2026-11-04 da78, Gitea #78; 帳本R-OCGO-4)
//
// 【根因(本機opencode 1.19.5, 假OpenAI相容服務攔截請求實測)】opencode run送出的輸出上限欄位為`max_tokens`(chat/completions),
//   值 = min(模型型錄之limit.output, 環境變數OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX 或預設32000):
//     未設環境變數: limit.output 384000 → 32000; 131072 → 32000; 8000 → 8000;
//     設64000: limit.output 384000 → 64000; 131072 → 64000; 8000 → 8000; 設200000且limit.output 131072 → 131072。
//   即「單次輸出32,000 token」是opencode CLI端之預設上限(源碼常數OUTPUT_TOKEN_MAX), 不是閘道限制; 推理模型之reasoning與output共用此額度
//   (OpenAI相容協定之max_tokens含推理token), 檔位越高推理越長、正文越易被擠光。真實Go模型驗證見sgud/rule/rulebook_ocoutputcap.md R-OCGO-4。
//   環境變數之解析: 正整數(含科學記號'1e5'、頭尾空白)有效; '0'、'-5'、''、'abc'、'64000.5'皆被CLI靜默忽略而回預設32000。
//
// 【取值優先序(高→低)】
//   ① opt.outputTokenMax: 有效正整數(數字或數字字串)即採用, 蓋過下列呼叫端環境;
//   ② 子進程環境中呼叫端已設之有效值: opt.env內之同名變數(Windows不分大小寫; 大小寫變體並存時取字典序第一個, 即Node傳給子進程者, 查找交wsemi getEnvValue), 無則本行程process.env之同名變數(execCli會把process.env併入子進程環境) → 原樣保留不改;
//      需注入時(有效值不在子進程所見處), opt.env內同名之全部大小寫變體一併移除(Windows; 其他平台只移除名稱完全相同者), 注入之全大寫名稱於字典序亦居首, 子進程必取注入值;
//   ③ 套件預設DEFAULT_OUTPUT_TOKEN_MAX。
//   無效值(非正整數、0、負數、小數、空字串、Infinity、超出安全整數、包裝物件、布林)一律視為未給(依dspec輸入參數之檢測機制 K3), 不報錯、不回顯值;
//   呼叫端環境內之無效值等同CLI本就忽略之值, 故以第③項覆蓋。
//   要回到CLI原本之32000: 給opt.outputTokenMax: 32000(或在環境設OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=32000)。
//
// 【調高之代價(寫給選預設與覆寫的人)】
//   ① 輸入餘裕: 多數OpenAI相容伺服器以「輸入 + max_tokens ≤ context上限」驗請求, 且opencode本機壓縮門檻亦扣除輸出保留量,
//      故上限每調高N token, 可用輸入約少N token。context 1M之模型影響可忽略; 但context 26萬級者從32000調到128000, 單則可用輸入約少96K token
//      (providers.mjs各條「脈絡長度」註記之約23萬token輸入上限即以32000預留計算)。因此目錄內context 262144且型錄輸出上限逾32000之條目
//      (現為oc:opencode/nemotron-3.5-lightning-free、oc:opencode/flint-v1.1-free、oc:opencode/iceman-free、ocgo:opencode-go/iceman-contributor-free四條)明給outputTokenMax: 32000維持原輸入餘裕; 需長輸出者以resolveProviders之patch覆寫。
//      (沿革: 2026-11-04立時為三條〔含其後已下架之oc:opencode/flint-40b-free〕; 2026-11-30 da762新增oc:opencode/iceman-free後為四條; 2026-12-10 dai1063下架flint-40b-free後為三條; 2026-12-13 dai1139新增oc:opencode/flint-v1.1-free〔另一個id〕後為四條)
//   ② 逾時: 上限本身不延長timeoutMs; 回應若真的長到用滿上限, 耗時隨之增加(實測速度見R-OCGO-4), 超過timeoutMs者改以TIMEOUT失敗(確定性逾時, 仍不重試同檔位);
//      本套件預設timeoutMs 300000, 呼叫端跑長提示詞+高檔位者應自行加大。
//   ③ 額度: 只在模型「實際產出」時計費, 調高上限本身不扣額度; 以前被32000截掉的長推理現在會完整產出, 單次呼叫之token用量因此上升(Go計入5小時/週/月視窗)。


//環境變數名稱
let OUTPUT_TOKEN_MAX_ENV = 'OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX'


//套件預設輸出上限(token)。選值依據(2026-11-04 Go真實模型實測, 3萬字元提示詞、--variant high、需大量算術推理之合成任務, 證據見帳本R-OCGO-4):
//   glm-5.3-flash 於上限128000下finish=stop, reasoning 32768＋output 1137(合計33905, 僅略超CLI預設32000);
//   deepseek-v4.1-flash 於上限128000下finish=stop, reasoning 70358＋output 964(合計71322, 為CLI預設之2.2倍; 64000不夠);
//   二者於預設32000下皆finish=length、reasoning恰32000、output 0。故取128000(deepseek實測最大量之1.8倍餘裕),
//   實際上限仍受模型型錄limit.output約束(取較小者, 例glm型錄131072 → 128000; 型錄僅32000或8000者不變)。
let DEFAULT_OUTPUT_TOKEN_MAX = 128000


/**
 * 將輸入轉為有效之輸出上限(正整數), 無效回傳null
 *
 * 有效: 數字或數字字串(頭尾空白、科學記號'1e5'可)轉換後為正之安全整數; 無效(含Infinity、'0x10'、包裝物件、布林、null)回傳null, 不拋錯
 *
 * @param {*} v 輸入待檢測之值
 * @returns {Number|null} 回傳正整數, 無效為null
 * @example
 *
 * import { castOutputTokenMax } from './src/outputTokenMax.mjs'
 *
 * console.log(castOutputTokenMax('64000'), castOutputTokenMax(' 1e5 '), castOutputTokenMax('abc'), castOutputTokenMax(0))
 * // => 64000 100000 null null
 *
 */
function castOutputTokenMax(v) {

    //判定即本套件之正整數正規化(castIntOr; iseint以安全整數判定且字串須無精度遺失, 故回傳值必為正之安全整數; 2026-12-15 da1221 DA5, 與舊自寫版對拍無差異)
    return castIntOr(v, null, { min: 1 })
}


/**
 * 自環境物件取某變數之鍵名與值(查找規則交wsemi getEnvValue: Windows不分大小寫, 其他平台區分; 大小寫變體並存時取字典序第一個, 同Node傳給子進程者)
 * 鍵在而值為undefined者仍回{ key, value: undefined }(execCli併入時該鍵之undefined代表自子進程環境移除, 與「無此鍵」不同: 前者不再看本行程之同名變數)
 *
 * @param {Object} env 輸入環境物件
 * @param {String} name 輸入變數名
 * @returns {Object|null} 回傳{ key, value }，無則null
 */
function lookupEnv(env, name) {
    return isobj(env) ? getEnvValue(env, name, { keepUndefined: true }) : null
}


/**
 * 某鍵是否與變數名為同一環境變數(同樣交getEnvValue判定，不另寫大小寫規則)
 *
 * @param {String} k 輸入待判定之鍵名
 * @param {String} name 輸入變數名
 * @returns {Boolean} 回傳是否同名布林值
 */
function isSameEnvName(k, name) {
    return getEnvValue({ [k]: 0 }, name, { keepUndefined: true }) !== null
}


/**
 * 決定本次子進程環境之輸出上限, 回傳應注入之環境物件(不改寫輸入, 呼叫端已設之有效值不覆蓋; 優先序見檔頭)
 *
 * @param {Object} env 輸入呼叫端欲傳入子進程之env物件(可為undefined)
 * @param {*} optValue 輸入opt.outputTokenMax(有效正整數時蓋過呼叫端環境)
 * @param {Object} [procEnv=process.env] 輸入本行程環境(子進程會繼承), 供測試注入
 * @returns {Object} 回傳物件，內含env(新的env物件，必要時已寫入OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX)、value(生效之上限正整數)、source('opt'、'env'、'default'三者之一，指出取值來源)
 * @example
 *
 * import { applyOutputTokenMax } from './src/outputTokenMax.mjs'
 *
 * console.log(applyOutputTokenMax({}, undefined, {}).value)
 * // => 128000
 *
 * console.log(applyOutputTokenMax({}, 32000, {}).value)
 * // => 32000
 *
 */
function applyOutputTokenMax(env, optValue, procEnv = process.env) {
    let base = isobj(env) ? env : {}
    let hitUser = lookupEnv(base, OUTPUT_TOKEN_MAX_ENV)

    //① opt.outputTokenMax
    let nOpt = castOutputTokenMax(optValue)
    //② 呼叫端環境: opt.env有該鍵(不論值)即以它為準(execCli併入時它蓋過process.env), 否則看本行程環境
    //   大小寫變體並存(Windows)時檢測之值取子進程實際所見者(字典序第一個), 不取插入序第一個(2026-12-15 da1221 DA2)
    let nEnv = null
    if (hitUser !== null) {
        nEnv = castOutputTokenMax(hitUser.value)
    }
    else {
        let hitProc = lookupEnv(procEnv, OUTPUT_TOKEN_MAX_ENV)
        nEnv = hitProc !== null ? castOutputTokenMax(hitProc.value) : null
    }

    if (nOpt === null && nEnv !== null) {
        return { env: base, value: nEnv, source: 'env' }
    }
    let n = nOpt !== null ? nOpt : DEFAULT_OUTPUT_TOKEN_MAX
    let out = { ...base }

    //同名(依平台之大小寫規則)之全部舊鍵移除, 避免子進程環境同名重複而取到舊值(只刪一個時, 另一個大小寫變體仍可能因字典序在前而勝過注入值; 2026-12-15 da1221 DA2)
    for (let k of Object.keys(out)) {
        if (isSameEnvName(k, OUTPUT_TOKEN_MAX_ENV)) {
            delete out[k]
        }
    }
    out[OUTPUT_TOKEN_MAX_ENV] = String(n)
    return { env: out, value: n, source: nOpt !== null ? 'opt' : 'default' }
}


export { OUTPUT_TOKEN_MAX_ENV, DEFAULT_OUTPUT_TOKEN_MAX, castOutputTokenMax, applyOutputTokenMax }
