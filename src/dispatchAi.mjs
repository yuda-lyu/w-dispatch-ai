import keys from 'lodash-es/keys.js'
import includes from 'lodash-es/includes.js'
import adapters from './adapters.mjs'
import getErrorResult from './getErrorResult.mjs'
import { withOutputInfo } from './failureDiag.mjs'
import isstr from 'wsemi/src/isstr.mjs'


/**
 * 依供應商種類(kind)分派至對應之轉接器
 *
 * kind清單以adapters.mjs對照表為唯一來源(目前為'opencode'、'claude'、'codex'、'antigravity'、
 * 'api-openai-compat'、'api-openai-responses'、'api-anthropic'、'api-typesafe-systemone'，CLI或API之選型判準見adapters.mjs檔頭)。
 * 各家金鑰模式不同(2026-08-08起於本機實測確認)：opencode、api-openai-compat與api-anthropic支援逐次注入金鑰，
 * 故可多把金鑰輪替；claude預設沿用CLI既有登入狀態(訂閱額度)，2026-10-24起可給key改以Anthropic API金鑰計費(逐次注入子進程環境)；
 * codex/antigravity沿用CLI既有登入狀態，無逐次金鑰概念。
 * 故「輪替」的單位是「供應商條目」而非單純的金鑰：一個條目即一組(kind, model, 可選的key／provider)，
 * 輪到誰就用誰的轉接器與模型
 *
 * @param {String} kind 輸入供應商種類字串，須為adapters.mjs對照表之鍵名，目前可選'opencode'、'claude'、'codex'、'antigravity'、'api-openai-compat'、'api-openai-responses'、'api-anthropic'、'api-typesafe-systemone'
 * @param {String} prompt 輸入提示詞字串
 * @param {Object} [opt={}] 輸入設定物件(同各轉接器: 只讀自有屬性; 給了而非一般物件回ok: false、errorType 'params')，原樣轉傳對應轉接器，各轉接器可用設定詳見dispatchOpencode、dispatchClaude、dispatchCodex、dispatchAntigravity、dispatchApiOpenaiCompat、dispatchApiOpenaiResponses、dispatchApiAnthropic、dispatchApiTypesafeSystemone，預設{}
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，內含ok(是否成功布林值)、stdout(標準輸出字串)、stderr(標準錯誤字串)、code(離開碼)、error(錯誤訊息字串，成功時為空字串)、errorType(僅失敗時，機器可讀錯誤類別字串)、durationMs(耗時毫秒)、attempts(實際嘗試次數)，本函數不會reject
 * @example
 * //need claude, codex or opencode cli in system PATH
 *
 * import dispatchAi from './src/dispatchAi.mjs'
 *
 * let test = async () => {
 *
 *     let r = await dispatchAi('claude', '請只回覆兩個字：完成', { model: 'sonnet' })
 *     console.log(r.ok, r.stdout.trim())
 *     // => true '完成'
 *
 *     let re = await dispatchAi('gemini', 'abc')
 *     console.log(re.ok, re.error.indexOf('unknown ai kind: "gemini"') === 0)
 *     // => false true
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchAi(kind, prompt, opt = {}) {

    //ks
    let ks = keys(adapters)

    //check kind, 須為對照表既有鍵名, 不可用物件取值判斷, 否則'constructor'等原型鍵會誤判為有效
    //kind以typeof判型、訊息不對物件類呼叫String(toString拋錯或已撤銷之Proxy會再拋而reject)
    if (!isstr(kind) || kind === '' || !includes(ks, kind)) {
        let shown = (kind === null || (typeof kind !== 'object' && typeof kind !== 'function')) ? String(kind) : `[${typeof kind}]`
        return getErrorResult(`unknown ai kind: "${shown}" (available: ${ks.join(', ')})`)
    }

    //fn
    let fn = adapters[kind]

    //dispatch, prompt與opt之檢核由各轉接器自行負責;
    //成功結果補finish／outputChars(2026-11-08 da110): CLI類轉接器已於runExecCli補齊(此處原樣通過), REST類在此依finishReason與stdout補(已有者不覆寫, 失敗結果不動)
    return withOutputInfo(await fn(prompt, opt))
}


export default dispatchAi
