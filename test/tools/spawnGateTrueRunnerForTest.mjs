// spawnGateTrueRunnerForTest.mjs — 於獨立子行程驗spawnGate: true(取預設門檻且不比對exe; unit-cliSpawnGateAdapters)
//
// true無法帶注入鍵(countCli／sampleCpu／sampleRam), 故在載入被測碼之前, 把本行程之os.cpus／os.totalmem／os.freemem／os.tmpdir
// 與child_process.execFile(tasklist／ps)換成固定值之替身: 使結果不隨本機實際CPU、記憶體與行程數而變。
// 用法: node spawnGateTrueRunnerForTest.mjs <假CLI路徑> <暫存資料夾>; 結果以一行JSON輸出
import os from 'node:os'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'


let [exe, fdTmp] = process.argv.slice(2)
let calls = { ram: 0, cpu: 0, count: 0 }
let tick = 0
//8核, 使用率恆為10%(每次取樣累計值各增100, 其中閒置90)
os.cpus = () => {
    tick++
    return Array.from({ length: 8 }, () => ({ times: { user: tick * 10, nice: 0, sys: 0, idle: tick * 90, irq: 0 } }))
}
os.totalmem = () => 100
os.freemem = () => {
    calls.ram++
    return 90 //已用10%
}
os.tmpdir = () => fdTmp //跨行程預約票不落真實暫存夾、不讀他行程之票
let orgExecFile = cp.execFile
cp.execFile = (file, args, opt, cb) => {
    if (file === 'tasklist' || file === 'ps') {
        calls.count++
        process.nextTick(() => cb(null, Buffer.from('')))
        return null
    }
    return orgExecFile(file, args, opt, cb)
}
syncBuiltinESMExports()

//cpuSampled: 一次呼叫內os.cpus被叫3次以上(讀核心數1次＋CPU取樣器取兩次累計值)
let adapters = {
    opencode: (await import('../../src/dispatchOpencode.mjs')).default,
    claude: (await import('../../src/dispatchClaude.mjs')).default,
    codex: (await import('../../src/dispatchCodex.mjs')).default,
    antigravity: (await import('../../src/dispatchAntigravity.mjs')).default,
}
let out = []
let run = async (kind, spawnGate) => {
    let before = { ...calls, tick }
    let r = await adapters[kind]('abc', spawnGate === undefined ? { exe } : { exe, spawnGate })
    //不看gateWaitedMs: 首次CPU取樣固定付約1秒, 守門耗時即非0(非被擋)
    out.push({ kind, given: spawnGate === undefined ? 'none' : spawnGate, ok: r.ok, failOpen: 'gateFailOpen' in r, counted: calls.count > before.count, ramSampled: calls.ram > before.ram, cpuSampled: tick - before.tick >= 3 })
}
await run('opencode', undefined)
for (let kind of Object.keys(adapters)) {
    await run(kind, true)
}
process.stdout.write(JSON.stringify(out))
