import fs from 'fs'
import path from 'path'
import net from 'net'
import http from 'http'
import assert from 'assert'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import importHeader from './tools/importHeaderForTest.mjs'
import netGuard, { takeViolations } from './tools/netGuardForTest.mjs'

netGuard()


// unit-netGuard.test.mjs — 全套測試不對外部端點發請求(帳本R-TESTHYG-1)
//   S1 test/下每個*.test.mjs於匯入區接上外連守門(test/tools/netGuardForTest.mjs)
//   S2 守門攔下非迴環連線(不解析、不送出)並記錄; 迴環照常
//   S3 需對外之守門檔(api-providers*)只在明示WDA_ONLINE_TESTS=1時執行


let FD_TEST = path.dirname(fileURLToPath(import.meta.url))
let IMP = /^import netGuard(, \{ takeViolations \})? from '\.\/tools\/netGuardForTest\.mjs'$/
let CALL = /^netGuard\(/


//wired: 匯入區(見importHeaderForTest.mjs)內須有守門之import與行首之netGuard呼叫
let wired = (src) => {
    let { lines } = importHeader(src)
    return lines.some((l) => IMP.test(l)) && lines.some((l) => CALL.test(l))
}


describe('全套測試之外連守門', function() {

    it('盤點器自測: 匯入區內有import且行首呼叫者算已接; 缺import、缺呼叫、註解掉、區塊註解內、describe內呼叫、字串樣板內者不算', function() {
        let imp = 'import netGuard from \'./tools/netGuardForTest.mjs\''
        let got = [
            wired(`import fs from 'fs'\n${imp}\n\nnetGuard()\n\nlet a = 1\n`),
            wired(`//說明\r\nimport {\r\n    a,\r\n} from './x.mjs'\r\n${imp}\r\n\r\nnetGuard({ allow: [] })\r\n`),
            wired('netGuard()\n'),
            wired(`${imp}\n`),
            wired(`${imp}\n//netGuard()\n`),
            wired(`${imp}\n/*\nnetGuard()\n*/\n`),
            wired(`${imp}\ndescribe('x', function() {\n    netGuard()\n})\n`),
            wired(`//${imp}\nnetGuard()\n`),
            wired(`import fs from 'fs'\nlet CODE = \`\n${imp}\nnetGuard()\n\`\n`),
        ]
        assert.strict.deepEqual(got, [true, true, false, false, false, false, false, false, false])
    })

    it('S1: test/下每個*.test.mjs皆已接上守門(掃描檔數須逾100, 防範圍被縮空而空過)', function() {
        let files = fs.readdirSync(FD_TEST).filter((f) => f.endsWith('.test.mjs'))
        let missing = files.filter((f) => !wired(fs.readFileSync(path.join(FD_TEST, f), 'utf8')))
        assert.strict.deepEqual([files.length > 100, missing], [true, []])
    })

    it('S2: 非迴環之fetch(IP與主機名、https)與net連線皆以ENETGUARD結束並記錄目標; 迴環照常', async function() {
        let codeOf = async (p) => {
            try {
                await p
                return 'ok'
            }
            catch (e) {
                return e.cause?.code || e.code || e.message
            }
        }
        let connect = (opt) => new Promise((resolve, reject) => {
            let s = net.connect(opt)
            s.once('connect', () => {
                s.destroy()
                resolve()
            })
            s.once('error', reject)
        })
        let srv = http.createServer((q, r) => r.end('ok'))
        await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
        let port = srv.address().port
        takeViolations() //排除本案之前者
        //192.0.2.0/24(TEST-NET-1)與.invalid為保留位址: 守門失效時亦到不了任何真實主機
        let got = [
            await codeOf(fetch('http://192.0.2.1/')),
            await codeOf(fetch('https://netguard.invalid/x')),
            await codeOf(connect({ host: '192.0.2.2', port: 443 })),
            await (await fetch(`http://127.0.0.1:${port}/`)).text(),
            await codeOf(connect({ host: 'localhost', port })),
        ]
        let seen = takeViolations().map((v) => v.target)
        srv.closeAllConnections()
        await new Promise((resolve) => srv.close(resolve))
        assert.strict.deepEqual(got, ['ENETGUARD', 'ENETGUARD', 'ENETGUARD', 'ok', 'ok'])
        assert.strict.deepEqual(seen, ['192.0.2.1:80', 'netguard.invalid:443', '192.0.2.2:443'])
    })

    it('S2: 違規即使被測試吞掉, 該檔收尾仍失敗並列出目標與當時之測試名(以子行程跑夾具)', function() {
        this.timeout(60000)
        let mocha = path.join(path.dirname(createRequire(import.meta.url).resolve('mocha/package.json')), 'bin', 'mocha.js')
        let r = spawnSync(process.execPath, [mocha, path.join(FD_TEST, 'tools', 'netGuardFixtureForTest.mjs'), '--reporter', 'json'], { encoding: 'utf8', windowsHide: true, timeout: 50000 })
        let j = JSON.parse(r.stdout)
        let msg = j.failures.map((f) => f.err.message).join('\n')
        assert.strict.deepEqual([r.status !== 0, j.stats.passes, j.failures.length, msg.includes('192.0.2.9:80'), msg.includes('吞掉錯誤之非迴環請求')], [true, 1, 1, true, true])
    })

    it('S3: 需對外之守門檔(api-providers*)以WDA_ONLINE_TESTS明示開啟, 未開啟即於before略過', function() {
        let files = ['api-providersOpencodeGo.test.mjs', 'api-providersConsoleEndpoint.test.mjs', 'api-providersOpencodeFree.test.mjs']
        let got = files.map((f) => {
            let s = fs.readFileSync(path.join(FD_TEST, f), 'utf8')
            return [f, /process\.env\.WDA_ONLINE_TESTS === '1'/.test(s), /if \(!ONLINE\) \{[\s\S]{0,300}?this\.skip\(\)/.test(s)]
        })
        assert.strict.deepEqual(got, files.map((f) => [f, true, true]))
    })

})
