import findFlagArg from './findFlagArg.mjs'


// agyArgs.mjs — dispatchAntigravity之提示詞傳法與extraArgs衝突之判定(內部模組; 帳本R-AGY-4、R-SAFEOPT-1規則14)
//
// 使用者: dispatchAntigravity(起子行程前之判定)、readSafeOpt之checkSafeOpts(遞補層於查用量與發出try事件之前之同源判定)。
// 只含「不必起子行程即可判定」者; agy版本是否支援stdin傳法須先執行`agy --version`, 不在此列(見checkAgyStdinSupport.mjs)。
// 各規則之理由見dispatchAntigravity.mjs檔頭【提示詞兩種傳法】【命令列長度上限】【真防寫】。


let MAX_PROMPT_LENGTH = 30000 //命令列上限32767扣除exe路徑與旗標後之保守值
let PROMPT_VIA_LIST = ['argv', 'stdin', 'auto'] //promptVia可用值
let DEFAULT_PROMPT_VIA = 'auto'
let STDIN_CONFLICT_FLAGS = ['output-format', 'input-format', 'print', 'p', 'prompt', 'i', 'prompt-interactive'] //stdin路徑下extraArgs不得出現之旗標名(不分單雙橫線、不分`=值`)
let STDIN_CONFLICT_SHOW = STDIN_CONFLICT_FLAGS.map((k) => `${k.length === 1 ? '-' : '--'}${k}`).join(', ') //上列旗標於錯誤訊息之寫法(訊息只列此固定清單, 不寫入extraArgs之內容: `--旗標=值`之值可能為機密)
let READ_ONLY_CONFLICT_FLAGS = ['settings'] //readOnly為true時extraArgs不得出現之旗標名(同上不分單雙橫線與`=值`)


/**
 * 決定提示詞之傳法，並檢查命令列傳法之長度上限
 *
 * @param {*} promptVia 輸入傳法設定，'argv'、'stdin'、'auto'以外視為未給而用'auto'
 * @param {Number} promptLength 輸入提示詞字元數
 * @returns {Object} 回傳物件，內含promptVia(採用之設定字串)、viaStdin(是否走stdin布林值：明給'stdin'，或'auto'且超過命令列上限)、err(走命令列而超過上限時之錯誤訊息，否則為空字串)
 * @example
 *
 * import { readPromptRoute } from './src/agyArgs.mjs'
 *
 * console.log(readPromptRoute('auto', 100))
 * // => { promptVia: 'auto', viaStdin: false, err: '' }
 *
 */
function readPromptRoute(promptVia, promptLength) {
    if (!PROMPT_VIA_LIST.includes(promptVia)) {
        promptVia = DEFAULT_PROMPT_VIA
    }
    let over = promptLength > MAX_PROMPT_LENGTH
    let viaStdin = promptVia === 'stdin' || (promptVia === 'auto' && over)
    let err = ''
    if (!viaStdin && over) {
        err = `prompt too long (${promptLength} chars > ${MAX_PROMPT_LENGTH}), agy passes prompt via --print flag and Windows command line is capped at 32767 chars`
    }
    return { promptVia, viaStdin, err }
}


/**
 * 判定extraArgs是否含與readOnly或stdin傳法衝突之旗標
 *
 * 訊息為固定文字：只列本套件之旗標清單，不寫入extraArgs之內容
 *
 * @param {Object} o 輸入已判定有效之選項物件
 * @param {Boolean} o.readOnly 輸入是否防寫布林值
 * @param {Array} o.extraArgs 輸入額外命令列旗標字串陣列
 * @param {String} o.promptVia 輸入採用之傳法設定字串(readPromptRoute之結果)
 * @param {Boolean} o.viaStdin 輸入是否走stdin布林值(同上)
 * @returns {String} 回傳錯誤訊息字串，無衝突為空字串
 * @example
 *
 * import { checkAgyArgs } from './src/agyArgs.mjs'
 *
 * console.log(checkAgyArgs({ readOnly: true, extraArgs: ['--mode', 'plan'], promptVia: 'auto', viaStdin: false }) === '')
 * // => true
 *
 */
function checkAgyArgs(o) {
    let { readOnly, extraArgs, promptVia, viaStdin } = o
    if (readOnly === true && findFlagArg(extraArgs, READ_ONLY_CONFLICT_FLAGS) !== '') {
        return 'extraArgs contains --settings, which conflicts with readOnly (readOnly passes its own --settings with the deny rules); merge your settings into extraArgs yourself and leave readOnly off, or remove it'
    }
    if (viaStdin === true && findFlagArg(extraArgs, STDIN_CONFLICT_FLAGS) !== '') {
        return `extraArgs contains a flag that conflicts with the stdin prompt path (one of ${STDIN_CONFLICT_SHOW}); promptVia '${promptVia}' uses --input-format stream-json --output-format stream-json and no --print; remove it, or use promptVia 'argv' for prompts within ${MAX_PROMPT_LENGTH} chars`
    }
    return ''
}


export default checkAgyArgs
export { checkAgyArgs, readPromptRoute, MAX_PROMPT_LENGTH }
