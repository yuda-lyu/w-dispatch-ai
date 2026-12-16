import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard, { findRealCli, pathWithoutRealCli } from './tools/cliGuardForTest.mjs'

netGuard()


// unit-cliGuard.test.mjs — 單元測試不得起用本機之真實AI CLI(帳本R-TESTGUARD-1)
//   S1 匯入圖到達「依名稱起CLI」模組之unit-*.test.mjs, 其每個頂層describe皆掛守門
//   S2 src/內會起子行程之模組皆已歸類(依名稱起CLI者／不依名稱者), 新增者須在此登記
//   S3 守門本身: PATH上之CLI(以只占名、從不執行之假檔代之)查得到, 移除後查不到且PATH照舊
//api-*.test.mjs不在此列: 其中須呼叫真實CLI或外部端點者各以環境變數或可用性自行略過


let FD_TEST = path.dirname(fileURLToPath(import.meta.url))
let FD_ROOT = path.dirname(FD_TEST)

//依預設名稱起claude、codex、opencode、agy之模組
let SPAWNERS = [
    'src/checkAgyStdinSupport.mjs',
    'src/dispatchAntigravity.mjs',
    'src/dispatchClaude.mjs',
    'src/dispatchCodex.mjs',
    'src/dispatchOpencode.mjs',
    'src/filterOpencodeFree.mjs',
    'src/quota/getQuotaAntigravity.mjs',
    'src/quota/getQuotaCodex.mjs',
]

//會起子行程但不依名稱起上述CLI: runExecCli之執行檔由呼叫端給、cliSpawnGate列行程用系統指令、cleanCodexRefs起git
let OTHER_SPAWNING = [
    'src/cleanCodexRefs.mjs',
    'src/cliSpawnGate.mjs',
    'src/runExecCli.mjs',
]

let SPAWNING = /from\s+['"](?:node:)?child_process['"]|from\s+['"]wsemi\/src\/execCli(?:JsonRpc)?\.mjs['"]|from\s+['"][./]*runExecCli\.mjs['"]/

let rel = (p) => path.relative(FD_ROOT, p).split(path.sep).join('/')

//depsOf, 靜態與動態import之相對路徑, 以及test/內以字串給出之src路徑與探針腳本名(子行程承接本行程之env)
let cache = new Map()
let depsOf = (fp) => {
    if (cache.has(fp)) {
        return cache.get(fp)
    }
    let txt = fs.readFileSync(fp, 'utf8')
    let found = []
    let res = [
        /\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]/g,
        /\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]/g,
        /\bimport\s+['"](\.{1,2}\/[^'"]+)['"]/g,
    ]
    for (let re of res) {
        for (let m of txt.matchAll(re)) {
            found.push(path.resolve(path.dirname(fp), m[1]))
        }
    }
    if (rel(fp).startsWith('test/')) {
        for (let m of txt.matchAll(/['"`/\\]((?:probe|recordExecCli|dateTzRunner|spawnGateTrueRunner)[A-Za-z0-9]*ForTest\.mjs)/g)) {
            found.push(path.join(FD_TEST, 'tools', m[1]))
        }
        for (let m of txt.matchAll(/['"`](?:\.{1,2}\/)*(src\/[A-Za-z0-9_/]+\.mjs)['"`]/g)) {
            found.push(path.join(FD_ROOT, m[1]))
        }
    }
    let out = found.filter((t) => fs.existsSync(t) && fs.statSync(t).isFile())
    cache.set(fp, out)
    return out
}

let reachesSpawner = (fp) => {
    let seen = new Set()
    let st = [fp]
    while (st.length > 0) {
        let c = st.pop()
        if (seen.has(c)) {
            continue
        }
        seen.add(c)
        if (SPAWNERS.includes(rel(c))) {
            return true
        }
        st.push(...depsOf(c))
    }
    return false
}

//guarded, 每個頂層describe之本體內有未被註解之cliGuard()或pathWithoutRealCli()呼叫
let guarded = (txt) => {
    let segs = txt.replace(/\r\n/g, '\n').split(/^describe\(/m).slice(1)
    return segs.length > 0 && segs.every((s) => /^[ \t]+(?:cliGuard\(\)|(?![ \t/*])[^\n]*\bpathWithoutRealCli\(\))/m.test(s))
}

let listSrc = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    let p = path.join(dir, d.name)
    return d.isDirectory() ? listSrc(p) : (d.name.endsWith('.mjs') ? [p] : [])
})


describe('單元測試之外部AI CLI守門', function() {
    cliGuard()

    this.timeout(60000)

    it('盤點器自測: 每個頂層describe皆有未註解之守門呼叫才算; 缺呼叫、註解掉、只掛第一個者不算', function() {
        let d = (body) => `describe('x', function() {\n${body}\n})\n`
        let got = [
            guarded(d('    cliGuard()')),
            guarded(d('    before(function() {\n        process.env.PATH = pathWithoutRealCli()\n    })')),
            guarded(d('    cliGuard()') + d('    cliGuard()')),
            guarded(d('    it(1)')),
            guarded(d('    //cliGuard()')),
            guarded(d('    //    process.env.PATH = pathWithoutRealCli()')),
            guarded(d('    cliGuard()') + d('    it(1)')),
            guarded('cliGuard()\n'),
        ]
        assert.strict.deepEqual(got, [true, true, true, false, false, false, false, false])
    })

    it('S1: 匯入圖到達依名稱起CLI之模組者, 每個頂層describe皆掛守門(到達檔數須逾80, 防範圍被縮空而空過)', function() {
        let files = fs.readdirSync(FD_TEST).filter((f) => f.startsWith('unit-') && f.endsWith('.test.mjs'))
        let reach = files.filter((f) => reachesSpawner(path.join(FD_TEST, f)))
        let missing = reach.filter((f) => !guarded(fs.readFileSync(path.join(FD_TEST, f), 'utf8')))
        assert.strict.deepEqual([reach.length > 80, missing], [true, []])
    })

    it('S2: src/內會起子行程之模組恰為已歸類之清單(新增起子行程之模組而未登記即紅)', function() {
        let got = listSrc(path.join(FD_ROOT, 'src')).filter((p) => SPAWNING.test(fs.readFileSync(p, 'utf8'))).map(rel).sort()
        let want = [...SPAWNERS, ...OTHER_SPAWNING].sort()
        assert.strict.deepEqual(got, want)
    })

    it('S3: PATH上之CLI名查得到, 守門移除後查不到, 且不改動呼叫前之PATH', function() {
        let fdFake = path.join(FD_TEST, '_tmp', 'cliGuard', `bin-${process.pid}`)
        let fpFake = path.join(fdFake, process.platform === 'win32' ? 'agy.cmd' : 'agy')
        fs.mkdirSync(fdFake, { recursive: true })
        fs.writeFileSync(fpFake, process.platform === 'win32' ? '@exit /b 1\r\n' : '#!/bin/sh\nexit 1\n') //只占名, 本案不執行它
        fs.chmodSync(fpFake, 0o755)
        let saved = process.env.PATH
        try {
            process.env.PATH = `${fdFake}${path.delimiter}${saved}`
            let found = findRealCli()
            let stripped = pathWithoutRealCli()
            assert.strict.deepEqual(
                [found, stripped.split(path.delimiter).includes(fdFake), process.env.PATH === `${fdFake}${path.delimiter}${saved}`],
                [['agy'], false, true],
            )
        }
        finally {
            process.env.PATH = saved
            fs.rmSync(path.dirname(fdFake), { recursive: true, force: true })
        }
    })

})
