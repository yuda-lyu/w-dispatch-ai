// cliGuardForTest.mjs — 測試期間之外部AI CLI守門(單一定義): 本測試行程之PATH移除含真CLI之資料夾, 並以系統之查詢指令驗證各CLI名稱已查不到
//
// 用法(匯入鏈會到達「依名稱起外部AI CLI」之模組的unit-*.test.mjs, 於每個頂層describe之第一行):
//   import cliGuard from './tools/cliGuardForTest.mjs'
//   describe('…', function() {
//       cliGuard()
//       …
//   })
//
// 為何: 派工、額度查詢與免費清單查詢之預設執行檔為agy、claude、codex、opencode; 修前版或變異若使opt.exe退回預設,
//   即以名稱自PATH起真CLI(2026-12-16事故: 機械變異使額度查詢退回預設而啟動本機agy)。netGuard只管本行程之連線, 不管子行程。
//
// 要點: ①守門在測試內、自包含, 不依賴外部包裝; ②不以「PATH上有真CLI即拋錯」守門(開發機本就有), 而是先移除再驗證;
//   ③驗證不過(查得到, 或查詢指令本身起不來)即拋錯, 該describe整組紅, 不略過。
// 範圍與盲點: 只改本行程之process.env.PATH(子行程承接); 以opt.env自帶PATH、或以絕對路徑給exe者不在此列。
//   需要真CLI之api-*.test.mjs不掛本守門。

import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'


let CLI_NAMES = ['agy', 'claude', 'codex', 'opencode', 'gemini']


//extsOf, 命令名可能之副檔名: 固定者加PATHEXT所列者(wsemi execCli依PATHEXT補副檔名)
function extsOf() {
    let more = String(process.env.PATHEXT || '').split(';').filter((e) => e !== '').map((e) => e.toLowerCase())
    return [...new Set(['', '.exe', '.cmd', '.bat', '.com', '.ps1', ...more])]
}


//hasCli, 資料夾內是否有任一真CLI
function hasCli(d) {
    for (let n of CLI_NAMES) {
        for (let e of extsOf()) {
            try {
                if (fs.existsSync(path.join(d, n + e))) {
                    return true
                }
            }
            catch {}
        }
    }
    return false
}


//findRealCli, 以系統之查詢指令(win32為where.exe, 其餘為sh之command -v)查各CLI名稱, 回傳仍解析得到者
function findRealCli() {
    let found = []
    for (let n of CLI_NAMES) {
        let r = null
        if (process.platform === 'win32') {
            r = spawnSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'where.exe'), [n], { encoding: 'utf8', windowsHide: true })
        }
        else {
            r = spawnSync('/bin/sh', ['-c', 'command -v "$1"', 'sh', n], { encoding: 'utf8' })
        }
        //查詢指令本身起不來或回錯誤(where之離開碼2), 不得當成「查不到」
        assert.ok(!r.error && r.status !== null && (process.platform !== 'win32' || r.status === 0 || r.status === 1), `cliGuard: cannot verify CLI "${n}" is unresolvable (lookup failed)`)
        if (r.status === 0) {
            found.push(n)
        }
    }
    return found
}


/**
 * 取得「移除含真CLI之資料夾」後之PATH字串, 並驗證以該PATH確已查不到任何真CLI(查得到即拋錯)
 *
 * @returns {String} 回傳PATH字串; 呼叫後process.env.PATH維持原值, 由呼叫端自行指派與還原
 */
function pathWithoutRealCli() {
    let keep = String(process.env.PATH || '').split(path.delimiter).filter((d) => d !== '' && !hasCli(d))
    let stripped = keep.join(path.delimiter)

    //verify, 暫以stripped為PATH查詢, 查畢還原
    let had = process.env.PATH
    let found = []
    try {
        process.env.PATH = stripped
        found = findRealCli()
    }
    finally {
        if (had === undefined) {
            delete process.env.PATH
        }
        else {
            process.env.PATH = had
        }
    }
    assert.ok(found.length === 0, `cliGuard: real CLI still resolvable after stripping PATH: ${found.join(', ')}`)

    return stripped
}


/**
 * 於呼叫端describe掛before與after鉤子: 執行期間之PATH不含真CLI
 */
export default function cliGuard() {
    let saved = null
    before(function cliGuardOpen() {
        saved = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
    })
    after(function cliGuardClose() {
        if (saved !== null) {
            process.env.PATH = saved
        }
    })
}


export { CLI_NAMES, pathWithoutRealCli, findRealCli }
