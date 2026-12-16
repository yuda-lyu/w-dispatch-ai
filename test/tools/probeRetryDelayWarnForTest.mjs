import runExecCli from '../../src/runExecCli.mjs'


// probeRetryDelayWarnForTest.mjs — 子行程探針: runExecCli交給wsemi execCli之retryDelayMs, 是否為本層判定之值(2026-12-16 da1221 mutcheck補案, 對應src/runExecCli.mjs「接縫路徑之間隔以本層判定之retryDelayMs交execCli」)
//
// 呼叫端給了無效之retryDelayMs('x')且debug為true時: 本層已把它判定為預設5000並交給execCli(接縫路徑與有驗證路徑), execCli因而不再對原值印警告;
// 未走接縫與有驗證之路徑(無驗證且無stopRetryIf)則交原值, execCli會印一則retryDelayMs之警告(對照組, 證明警告之收集確實有效)。
// execCli之警告「同一參數每個行程只警告一次」, 故每個情境各以一個行程執行(由單元測試以spawnSync啟動: node <本檔> <情境>)。
//
// 情境: seam(無驗證且有stopRetryIf、maxRetries 1 → 接縫路徑) | plain(無驗證且無stopRetryIf → 非接縫路徑, 對照組) | validate(有驗證路徑) |
//       hints(有驗證且有遞補層期限: 每次交execCli之maxRetries為有效值0) | transient(暫時性錯誤之單獨再跑一次: 交execCli之maxRetries為有效值0)
// 結果以單行JSON印到stdout: { scenario, ok, attempts, keys: [funLog收到之警告所指之參數鍵...] }; 本檔不斷言。子行程為node本身(離開碼1或0), 不連網。


let scenario = process.argv[2]
let keys = []
let opt = {
    timeoutMs: 20000,
    retryDelayMs: 'x',
    debug: true,
    funLog: (msg, info) => {
        keys.push(info !== null && typeof info === 'object' ? String(info.key) : '?')
    },
}
let args = ['-e', 'process.exit(1)']
if (scenario === 'seam') {
    opt.maxRetries = 1
    opt.stopRetryIf = () => true
}
else if (scenario === 'plain') {
    opt.maxRetries = 0
}
else if (scenario === 'validate') {
    opt.maxRetries = 0
    opt.validate = () => true
    args = ['-e', 'process.stdout.write("GOOD")']
}
else if (scenario === 'hints') {
    //有驗證且有遞補層期限: 本層接管重試, 每次交execCli之maxRetries為0(有效值, execCli不警告); 對應「(trPending || hints !== null) ? 0 : maxRetries - used」
    delete opt.retryDelayMs
    opt.maxRetries = 2
    opt.validate = () => true
    opt.attemptHints = { deadlineAt: Date.now() + 60000, minAttemptMs: 100, entryTimeoutMs: 20000 }
    args = ['-e', 'process.stdout.write("GOOD")']
}
else if (scenario === 'transient') {
    //暫時性錯誤之單獨再跑一次: 失敗很快且stderr含暫時性字樣 → 再跑一次, 該次交execCli之maxRetries為0(有效值, execCli不警告); 對應「{ maxRetries: 0, timeoutMs: tmo1 }」
    delete opt.retryDelayMs
    opt.maxRetries = 0
    opt.spawnGate = false
    opt.spawnGateKind = 'opencode'
    opt.transientRetry = { delayMs: 1, fastMs: 60000 }
    args = ['-e', 'process.stderr.write("database is locked"); process.exit(1)']
}
else {
    throw new Error('unknown scenario')
}

let r = await runExecCli(process.execPath, args, opt)
console.log(JSON.stringify({ scenario, ok: r.ok, attempts: r.attempts, keys }))
