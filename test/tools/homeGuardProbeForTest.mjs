//探針: 不傳homeDir、env各呼叫一次getQuotaClaude()、getQuotaCodex(), 回報「將要讀取之憑證與帳號檔路徑」、請求數與起成之子行程數(unit-netGuard之S4用)
//
//用法: node homeGuardProbeForTest.mjs <模式>
//  guard: 先匯入守門模組(netGuardForTest.mjs; 與各測試檔相同)
//  bare:  不匯入守門, 即「拿掉守門」之對照
//輸出(stdout一行JSON): { claude, codex, reads, fetches, pids, guardHome }
//
//安全: 不論何種模式, 家目錄(os.homedir()及子孫)內之檔與憑證檔名一律只記錄路徑並以ENOENT結束, 不真的讀; 全域fetch為只計數之替身;
//  呼叫端另須以假家目錄與不含真CLI之PATH組成本行程之env, 不承接本機者。
import fs from 'fs'
import os from 'os'
import path from 'path'
import cp from 'child_process'
import { syncBuiltinESMExports } from 'module'


let mode = process.argv[2]
let guardHome = ''
if (mode === 'guard') {
    guardHome = (await import('./netGuardForTest.mjs')).FD_GUARD_HOME
}
else if (mode !== 'bare') {
    throw new Error('mode must be guard or bare')
}
let getQuotaClaude = (await import('../../src/quota/getQuotaClaude.mjs')).default
let getQuotaCodex = (await import('../../src/quota/getQuotaCodex.mjs')).default


//fs替身: 載入模組後才換(不影響模組載入), 結束前還原(守門於行程結束時須刪其空夾)
let CRED_NAMES = ['.credentials.json', '.claude.json', 'auth.json']
let FNS = ['readFileSync', 'openSync', 'statSync', 'lstatSync', 'existsSync', 'accessSync', 'readdirSync', 'realpathSync', 'createReadStream', 'readFile', 'open']
let home = path.resolve(os.homedir())
let reads = []
let org = {}
for (let k of FNS) {
    org[k] = fs[k]
    fs[k] = (...a) => {
        let fp = path.resolve(String(a[0]))
        if (CRED_NAMES.includes(path.basename(fp)) || fp === home || fp.startsWith(home + path.sep)) {
            reads.push(fp)
            throw Object.assign(new Error('ENOENT: probe stub'), { code: 'ENOENT' })
        }
        return org[k].apply(fs, a)
    }
}

//子行程: 照常嘗試(PATH不含真CLI), 只計起成者
let pids = 0
let orgSpawn = cp.spawn
cp.spawn = (...a) => {
    let p = orgSpawn(...a)
    pids += p.pid === undefined ? 0 : 1
    return p
}
syncBuiltinESMExports()

let fetches = 0
globalThis.fetch = async () => {
    fetches += 1
    throw new Error('probe stub: no network')
}

let pick = (r) => ({ ok: r.ok, errorType: r.errorType })
let claude = pick(await getQuotaClaude())
let codex = pick(await getQuotaCodex())

Object.assign(fs, org)
console.log(JSON.stringify({ claude, codex, reads: [...new Set(reads)], fetches, pids, guardHome }))
