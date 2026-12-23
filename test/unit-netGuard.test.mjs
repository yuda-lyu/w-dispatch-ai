import netGuard, { takeViolations, withOsLoad, HOME_KEYS, FD_GUARD_HOME } from './tools/netGuardForTest.mjs'
import fs from 'fs'
import os from 'os'
import path from 'path'
import net from 'net'
import http from 'http'
import assert from 'assert'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
import importHeader from './tools/importHeaderForTest.mjs'
import { pathWithoutRealCli } from './tools/cliGuardForTest.mjs'

netGuard()


// unit-netGuard.test.mjs — 全套測試不對外部端點發請求, 且不落到本機之真實家目錄(帳本R-TESTHYG-1)
//   S1 test/下每個*.test.mjs以守門(test/tools/netGuardForTest.mjs)為第一個import並於頂層呼叫; 新增之測試檔未接即紅
//   S2 守門攔下非迴環連線(不解析、不送出)並記錄; 迴環照常
//   S3 需對外之守門檔(api-providers*)只在明示WDA_ONLINE_TESTS=1時執行
//   S4 家目錄隔離: 匯入守門即把家目錄與設定目錄變數指到自建空夾; 不傳homeDir、env之額度讀者因而讀不到本機憑證(附拿掉守門之對照)
//   S5 整機負載讀數固定: 以預設執行檔走到「負載高即等待」守門之案, 結果不隨跑測試當下之整機負載而變(守門本身之等待由unit-cliSpawnGate、unit-cliSpawnGateAdapters以withOsLoad驗)


let FD_TEST = path.dirname(fileURLToPath(import.meta.url))
let IMP = /^import netGuard(, \{ [\w, ]+ \})? from '\.\/tools\/netGuardForTest\.mjs'$/
let CALL = /^netGuard\(/


//wired: 匯入區(見importHeaderForTest.mjs)之第一個import須為守門(家目錄變數於匯入當下即設, 須先於被測模組之載入), 且有行首之netGuard呼叫
let wired = (src) => {
    let { lines } = importHeader(src)
    return lines.length > 0 && IMP.test(lines[0]) && lines.some((l) => CALL.test(l))
}


describe('全套測試之外連守門', function() {

    it('盤點器自測: 第一個import為守門且行首呼叫者算已接; 守門非第一個import、缺import、缺呼叫、註解掉、區塊註解內、describe內呼叫、字串樣板內者不算', function() {
        let imp = 'import netGuard from \'./tools/netGuardForTest.mjs\''
        let got = [
            wired(`${imp}\nimport fs from 'fs'\n\nnetGuard()\n\nlet a = 1\n`),
            wired(`//說明\r\nimport netGuard, { HOME_KEYS } from './tools/netGuardForTest.mjs'\r\nimport {\r\n    a,\r\n} from './x.mjs'\r\n\r\nnetGuard({ allow: [] })\r\n`),
            wired(`import fs from 'fs'\n${imp}\n\nnetGuard()\n`),
            wired(`import {\n    a,\n} from './x.mjs'\n${imp}\n\nnetGuard()\n`),
            wired('import fs from \'fs\'\n\nlet a = 1\n'),
            wired(''),
            wired('netGuard()\n'),
            wired(`${imp}\n`),
            wired(`${imp}\n//netGuard()\n`),
            wired(`${imp}\n/*\nnetGuard()\n*/\n`),
            wired(`${imp}\ndescribe('x', function() {\n    netGuard()\n})\n`),
            wired(`//${imp}\nnetGuard()\n`),
            wired(`import fs from 'fs'\nlet CODE = \`\n${imp}\nnetGuard()\n\`\n`),
        ]
        assert.strict.deepEqual(got, [true, true, ...Array(11).fill(false)])
    })

    it('S1: test/下每個*.test.mjs皆以守門為第一個import並於頂層呼叫(掃描檔數須逾100, 防範圍被縮空而空過)', function() {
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

    it('S4: 匯入守門後, 本行程之家目錄與設定目錄變數皆在自建空夾內, os.homedir()亦同', function() {
        let inside = (p) => path.resolve(p).startsWith(FD_GUARD_HOME + path.sep)
        assert.strict.deepEqual(Object.keys(HOME_KEYS).sort(), ['APPDATA', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'HOME', 'LOCALAPPDATA', 'USERPROFILE', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME'])
        assert.strict.deepEqual(Object.keys(HOME_KEYS).filter((k) => !inside(process.env[k])), [])
        assert.strict.deepEqual([inside(os.homedir()), FD_GUARD_HOME.startsWith(path.join(FD_TEST, '_tmp') + path.sep)], [true, true])
    })

    it('S5: 匯入守門後整機負載為固定讀數(CPU 10%、RAM 30%已用); withOsLoad只在執行期間改變讀數, fn拋錯亦回復; real者讀到本機實況', async function() {
        //read, 依os.cpus兩次累計值之差與os.freemem算使用率(同cliSpawnGate預設取樣之算法)
        let read = () => {
            let sum = (cs) => cs.reduce((a, c) => [a[0] + c.times.idle, a[1] + c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq], [0, 0])
            let [a, b] = [sum(os.cpus()), sum(os.cpus())]
            return [Math.round((1 - (b[0] - a[0]) / (b[1] - a[1])) * 100), Math.round((1 - os.freemem() / os.totalmem()) * 100)]
        }
        let got = [read()]
        await withOsLoad({ cpu: 0.95, ram: 0.9 }, (set) => {
            got.push(read())
            set({ cpu: 0.2 })
            got.push(read())
        })
        got.push(read())
        await assert.rejects(withOsLoad({ cpu: 0.95 }, () => {
            throw new Error('boom')
        }), /boom/)
        got.push(read())
        assert.strict.deepEqual(got, [[10, 30], [95, 90], [20, 90], [10, 30], [10, 30]])
        let models = await withOsLoad('real', () => os.cpus().map((c) => c.model))
        assert.strict.deepEqual([models.length > 0, models.includes('stub'), os.cpus()[0].model], [true, false, 'stub'])
    })

    describe('S4: 不傳homeDir、env之getQuotaClaude()、getQuotaCodex()', function() {
        this.timeout(60000)
        let FD = path.join(FD_TEST, '_tmp', 'home-guard-probe')
        let HOME = path.join(FD, 'home') //代表本機家目錄之假家目錄(探針只記錄路徑, 不讀)

        //env自空物件組起, 不承接本機之金鑰、設定目錄與PATH上之真CLI
        let run = (mode) => {
            let env = { HOME, USERPROFILE: HOME, APPDATA: path.join(HOME, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(HOME, 'AppData', 'Local'), PATH: pathWithoutRealCli() }
            for (let k of ['SystemRoot', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP']) {
                if (process.env[k] !== undefined) {
                    env[k] = process.env[k]
                }
            }
            let r = spawnSync(process.execPath, [path.join(FD_TEST, 'tools', 'homeGuardProbeForTest.mjs'), mode], { env, encoding: 'utf8', windowsHide: true, timeout: 50000 })
            assert.strict.deepEqual([r.status, r.stderr], [0, ''])
            return JSON.parse(r.stdout)
        }
        beforeEach(function() {
            fs.mkdirSync(HOME, { recursive: true })
        })
        afterEach(function() {
            fs.rmSync(FD, { recursive: true, force: true })
        })

        it('匯入守門: 皆回notfound, 0個請求、未起成子行程, 將讀之路徑全在守門之空夾內; 行程結束後空夾已刪', function() {
            let o = run('guard')
            assert.strict.deepEqual([o.claude, o.codex, o.fetches, o.pids], [{ ok: false, errorType: 'notfound' }, { ok: false, errorType: 'notfound' }, 0, 0])
            assert.strict.deepEqual(o.reads.map((p) => path.relative(o.guardHome, p).split(path.sep).join('/')).sort(), ['claude/.claude.json', 'claude/.credentials.json', 'codex/auth.json'])
            assert.strict.deepEqual([path.dirname(o.guardHome) === path.join(FD_TEST, '_tmp'), fs.existsSync(o.guardHome)], [true, false])
        })

        it('對照, 拿掉守門: 將讀之路徑即為家目錄下之憑證與帳號檔', function() {
            let o = run('bare')
            assert.strict.deepEqual(o.reads.map((p) => path.relative(HOME, p).split(path.sep).join('/')).sort(), ['.claude.json', '.claude/.credentials.json', '.codex/auth.json'])
            assert.strict.deepEqual([o.guardHome, o.fetches, o.pids], ['', 0, 0])
        })
    })

})
