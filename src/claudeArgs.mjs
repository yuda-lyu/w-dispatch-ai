import findFlagArg from './findFlagArg.mjs'


// claudeArgs.mjs — dispatchClaude之防寫旗標、與extraArgs衝突之旗標清單、衝突判定(內部模組; 帳本R-CLAUDE-LOCK-1)
//
// 使用者: dispatchClaude(組旗標與起子行程前之判定)、readSafeOpt之checkSafeOpts(遞補層於發出try事件之前之同源判定)。
//
// 【為何以白名單防寫】readOnly為true時加`--tools Read,Glob,Grep --strict-mcp-config`:
//   --tools Read,Glob,Grep  只開放讀檔三工具(內建工具之白名單; 黑名單`--disallowedTools`每逢CLI新增工具即破);
//   --strict-mcp-config     排除所有MCP工具(--tools不管MCP, 單用時MCP連接器之寫入工具仍在)。
//   實測經過與邊界(資料夾未受信任時之hooks)見providers.mjs之〈claude條目共用之機械防寫〉段。
//
// 【為何拒絕而不合併】CLI對重複旗標之處置(後者取代、累加或報錯)未實測, 不依賴之; 且防寫鎖被extraArgs之旗標悄悄改掉時呼叫端無從得知。
//
// 【衝突清單之取捨】只收「改變可用工具集合、MCP來源、或略過權限檢查」者(名稱取自claude --help之既有紀錄; allowedTools另有連字號別名):
//   tools                                        本鎖自帶
//   allowedTools／allowed-tools                  預先核准工具, 與白名單之意圖相反
//   mcp-config／strict-mcp-config                前者加回MCP工具, 後者本鎖自帶
//   dangerously-skip-permissions／allow-dangerously-skip-permissions  權限閘門之開關由opt.skipPermissions表示, 不得由extraArgs另開
// 刻意不列(可與本鎖並用, 不改變工具白名單): --disallowedTools、--permission-mode、--permission-prompts、--restricted(須配skipPermissions: false)、
//   --setting-sources、--settings、--add-dir、--output-format等。
//   其中--permission-mode之值為bypassPermissions者與skipPermissions: true等效(略過權限詢問), 不擋: 白名單仍只有讀檔三工具, 不因此能寫檔。


//READ_ONLY_ARGS, readOnly為true時所加之旗標(見檔頭【為何以白名單防寫】)
let READ_ONLY_ARGS = ['--tools', 'Read,Glob,Grep', '--strict-mcp-config']

//READ_ONLY_CONFLICT_FLAGS, readOnly為true時extraArgs不得出現之旗標名(不分單雙橫線與`=值`; 見檔頭【衝突清單之取捨】)
let READ_ONLY_CONFLICT_FLAGS = [
    'tools',
    'allowedTools',
    'allowed-tools',
    'mcp-config',
    'strict-mcp-config',
    'dangerously-skip-permissions',
    'allow-dangerously-skip-permissions',
]


/**
 * 判定extraArgs是否含與readOnly或effort衝突之旗標
 *
 * 訊息為固定文字: 只列本套件之旗標清單，不寫入extraArgs之內容
 *
 * @param {Object} o 輸入已判定有效之選項物件
 * @param {Boolean} o.readOnly 輸入是否防寫布林值
 * @param {String|null} o.effort 輸入思考強度字串，未給為null
 * @param {Array} o.extraArgs 輸入額外命令列旗標字串陣列
 * @returns {String} 回傳錯誤訊息字串，無衝突為空字串
 * @example
 *
 * import { checkClaudeArgs } from './src/claudeArgs.mjs'
 *
 * console.log(checkClaudeArgs({ readOnly: true, effort: 'high', extraArgs: ['--output-format', 'json'] }) === '')
 * // => true
 *
 * console.log(checkClaudeArgs({ readOnly: false, effort: 'high', extraArgs: ['--effort', 'max'] }))
 * // => 'extraArgs contains --effort, which conflicts with the effort option; use only one of them'
 *
 */
function checkClaudeArgs(o) {
    let { readOnly, effort, extraArgs } = o
    if (readOnly === true && findFlagArg(extraArgs, READ_ONLY_CONFLICT_FLAGS) !== '') {
        return `extraArgs contains a flag that conflicts with readOnly (one of ${READ_ONLY_CONFLICT_FLAGS.map((k) => `--${k}`).join(', ')}); remove it, or set readOnly to false and pass your own restrictions`
    }
    if (typeof effort === 'string' && findFlagArg(extraArgs, ['effort']) !== '') {
        return 'extraArgs contains --effort, which conflicts with the effort option; use only one of them'
    }
    return ''
}


export default checkClaudeArgs
export { checkClaudeArgs, READ_ONLY_ARGS, READ_ONLY_CONFLICT_FLAGS }
