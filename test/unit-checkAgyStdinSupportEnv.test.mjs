import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import checkAgyStdinSupport, { clearAgyStdinSupportCache } from '../src/checkAgyStdinSupport.mjs'
import dispatchAntigravity from '../src/dispatchAntigravity.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-checkAgyStdinSupportEnv.test.mjs — agy版本探測與實際呼叫用同一份環境(帳本 sgud/rule/rulebook_agy.md R-AGY-4)
//
// 規格:
//   V1 dispatchAntigravity之stdin路徑: 探測與實際呼叫起同一支執行檔(以opt.env之PATH找到者), 不以本行程PATH找到之另一版判定
//   V2 探測子行程取得opt.env所給之變數, 工作目錄為opt.cwd, 逾opt.timeoutMs即終止
//   V3 「已確認支援」之快取只用於同一執行檔與會找到同一支執行檔之環境: PATH、PATHEXT、工作目錄任一不同即重新探測; 兩組環境之結果互不沿用
//   V4 變數名稱之大小寫依平台規則(Windows不分): 同值而寫成Path者視為同一環境, 不重新探測
//   V5 未給opt.env者照舊(以本行程環境), 同環境只探測一次
//   V6 直接呼叫本模組而opt.cwd、opt.env讀取拋錯, 或影響快取鍵之變數值不可序列化者: 不reject, 回不確定(supported為null), 不起探測子行程、不寫快取
//
// 假執行檔: 三個資料夾各放一支同名之agy-env-x.cmd(版本各為新、舊、另一新版), 呼叫時各自記於calls.log


let WIN = process.platform === 'win32'
let NAME = WIN ? 'agy-env-x.cmd' : 'agy-env-x'

//codeAgy, --version印版本並記錄所見之FAKE_ENV; 其餘自stdin讀完即回一筆成功之結果事件
let codeAgy = (version) => `
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
let log = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'calls.log')
let args = process.argv.slice(2)
if (args[0] === '--version') {
    if (process.env.FAKE_LOG_CWD) {
        fs.appendFileSync(log, 'cwd:' + process.cwd() + '\\n')
    }
    fs.appendFileSync(log, 'version:' + (process.env.FAKE_ENV || '') + '\\n')
    process.stdout.write('${version}\\n')
    process.exit(0)
}
process.stdin.on('data', () => {})
process.stdin.on('end', () => {
    fs.appendFileSync(log, 'run:' + (process.env.FAKE_ENV || '') + '\\n')
    process.stdout.write(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'from ${version}' } }) + '\\n')
})
`

//codeHang, --version不回應, 5秒後自行記錄並結束(供辨別是被逾時終止或自行結束)
let codeHang = `
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
let log = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'calls.log')
setTimeout(() => {
    fs.appendFileSync(log, 'self-exit\\n')
    process.stdout.write('1.6.0\\n')
}, 5000)
`


describe('checkAgyStdinSupport與stdin路徑之環境', function() {

    cliGuard()

    let fakes = {}
    let mk = (key, version, code = codeAgy(version)) => {
        let f = createFakeCli(`fake-agy-env-${process.pid}-${key}`, code)
        fs.copyFileSync(f.exe, path.join(f.fd, NAME))
        if (!WIN) {
            fs.chmodSync(path.join(f.fd, NAME), 0o755)
        }
        fakes[key] = f
    }
    let log = (key) => {
        let fp = path.join(fakes[key].fd, 'calls.log')
        return fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8').split('\n').filter((s) => s !== '') : []
    }

    let orgPath = ''
    let orgPathext
    //pathOf, 以該支假執行檔之資料夾為首之PATH
    let pathOf = (key) => `${fakes[key].fd}${path.delimiter}${orgPath}`

    before(function() {
        mk('new', '1.6.0')
        mk('old', '1.0.0')
        mk('newer', '1.7.0')
        mk('hang', '', codeHang)
    })
    beforeEach(function() {
        orgPath = process.env.PATH
        orgPathext = process.env.PATHEXT
        clearAgyStdinSupportCache()
        for (let f of Object.values(fakes)) {
            fs.rmSync(path.join(f.fd, 'calls.log'), { force: true })
        }
    })
    afterEach(function() {
        process.env.PATH = orgPath
        if (orgPathext !== undefined) {
            process.env.PATHEXT = orgPathext
        }
    })
    after(function() {
        clearAgyStdinSupportCache()
        for (let f of Object.values(fakes)) {
            f.clean()
        }
    })

    let ver = async (opt) => {
        let r = await checkAgyStdinSupport(NAME, opt)
        return [r.supported, r.version]
    }

    it('V1、V2 本行程PATH為舊版而opt.env之PATH為新版: 照新版派出, 探測與呼叫皆為該支且皆見opt.env之變數', async function() {
        process.env.PATH = pathOf('old')
        let r = await dispatchAntigravity('abc', { exe: NAME, promptVia: 'stdin', env: { PATH: pathOf('new'), FAKE_ENV: 'e1' }, timeoutMs: 30000 })
        assert.deepEqual([r.ok, r.stdout, log('new'), log('old')], [true, 'from 1.6.0', ['version:e1', 'run:e1'], []])
    })

    it('V1 反向: 本行程PATH為新版而opt.env之PATH為舊版 → 回版本不足, 不送出', async function() {
        process.env.PATH = pathOf('new')
        let r = await dispatchAntigravity('abc', { exe: NAME, promptVia: 'stdin', env: { PATH: pathOf('old') }, timeoutMs: 30000 })
        assert.deepEqual([r.ok, r.errorType, r.error.includes('1.0.0'), log('old'), log('new')], [false, 'params', true, ['version:'], []])
    })

    it('V3 一組環境確認支援後, 另一組環境不沿用: 舊版仍判為不支援, 另一新版回其自己之版本', async function() {
        assert.deepEqual(await ver({ env: { PATH: pathOf('new') } }), [true, '1.6.0'])
        assert.deepEqual(await ver({ env: { PATH: pathOf('old') } }), [false, '1.0.0'])
        assert.deepEqual(await ver({ env: { PATH: pathOf('newer') } }), [true, '1.7.0'])
        assert.deepEqual(await ver({ env: { PATH: pathOf('new') } }), [true, '1.6.0'])
        assert.deepEqual([log('new').length, log('old').length, log('newer').length], [1, 1, 1])
    })

    it('V3 未給opt.env而本行程PATH於兩次呼叫間改變者, 重新探測', async function() {
        process.env.PATH = pathOf('new')
        assert.deepEqual(await ver(), [true, '1.6.0'])
        process.env.PATH = pathOf('old')
        assert.deepEqual(await ver(), [false, '1.0.0'])
    })

    it('V3 PATHEXT或工作目錄不同者重新探測; 其他變數不同者不重新探測', async function() {
        let env = { PATH: pathOf('new') }
        await ver({ env })
        await ver({ env: { ...env, FAKE_ENV: 'other' } })
        assert.equal(log('new').length, 1)
        await ver({ env: { ...env, PATHEXT: '.CMD' } })
        assert.equal(log('new').length, 2)
        await ver({ env, cwd: fakes.newer.fd })
        assert.equal(log('new').length + log('newer').length, 3)
        process.env.PATHEXT = '.CMD;.EXE'
        await ver({ env })
        assert.equal(log('new').length + log('newer').length, 4)
    })

    //無副檔名之命令於Windows依本行程之環境解析, 故opt.env已明給PATH、PATHEXT者仍須看本行程之值
    it('V3 opt.env相同而本行程之PATH或PATHEXT改變者, 重新探測', async function() {
        let env = { PATH: pathOf('new'), PATHEXT: '.CMD' }
        await ver({ env })
        await ver({ env })
        assert.equal(log('new').length, 1)
        process.env.PATH = pathOf('old')
        await ver({ env })
        assert.equal(log('new').length, 2)
        process.env.PATHEXT = '.CMD;.EXE'
        await ver({ env })
        assert.equal(log('new').length, 3)
    })

    it('V3 同一環境下不同執行檔之結果互不沿用', async function() {
        let of = async (key) => {
            let r = await checkAgyStdinSupport(path.join(fakes[key].fd, NAME))
            return [r.supported, r.version]
        }
        assert.deepEqual([await of('new'), await of('old'), await of('newer')], [[true, '1.6.0'], [false, '1.0.0'], [true, '1.7.0']])
    })

    it('V2 探測子行程之工作目錄為opt.cwd, 未給者為本行程之工作目錄', async function() {
        let env = { PATH: pathOf('new'), FAKE_LOG_CWD: '1' }
        let fd = path.dirname(fakes.new.fd)
        let norm = (p) => (WIN ? path.resolve(p).toLowerCase() : path.resolve(p))
        await ver({ env, cwd: fd })
        await ver({ env })
        assert.deepEqual(log('new').filter((x) => x.startsWith('cwd:')).map((x) => norm(x.slice(4))), [fd, process.cwd()].map(norm))
        clearAgyStdinSupportCache()
        await dispatchAntigravity('abc', { exe: NAME, promptVia: 'stdin', env, cwd: fd, timeoutMs: 30000 })
        assert.deepEqual(log('new').filter((x) => x.startsWith('cwd:')).slice(2).map((x) => norm(x.slice(4))), [norm(fd)])
    })

    it('V2 探測逾opt.timeoutMs即終止子行程, 回不確定(不快取)', async function() {
        let r = await checkAgyStdinSupport(path.join(fakes.hang.fd, NAME), { timeoutMs: 500 })
        assert.deepEqual([r.supported, r.version, log('hang')], [null, '', []])
        assert.equal(clearAgyStdinSupportCache(), 0)
        let d = await dispatchAntigravity('abc', { exe: path.join(fakes.hang.fd, NAME), promptVia: 'stdin', timeoutMs: 500, maxRetries: 0 })
        assert.deepEqual([d.ok, d.errorType, log('hang')], [false, 'timeout', []])
    })

    it('V4、V5 同一環境只探測一次(含並行); 工作目錄明給本行程之工作目錄者同未給', async function() {
        process.env.PATH = pathOf('new')
        await Promise.all([ver(), ver(), ver({ env: {} }), ver({ env: undefined })])
        await ver({ cwd: process.cwd() })
        await ver({ cwd: '.' })
        assert.equal(log('new').length, 1)
    })

    it('V4 Windows: 變數名寫成Path而值相同者視為同一環境', async function() {
        if (!WIN) {
            this.skip()
        }
        await ver({ env: { PATH: pathOf('new') } })
        await ver({ env: { Path: pathOf('new') } })
        await ver({ env: { path: pathOf('new'), pathext: process.env.PATHEXT } })
        assert.equal(log('new').length, 1)
        assert.deepEqual(await ver({ env: { Path: pathOf('old') } }), [false, '1.0.0'])
    })

    it('opt.env只讀自有屬性: 由原型得到之env不採用', async function() {
        process.env.PATH = pathOf('new')
        let opt = Object.create({ env: { PATH: pathOf('old') } })
        assert.deepEqual(await ver(opt), [true, '1.6.0'])
    })

    it('V6 cwd、env讀取拋錯或變數值不可序列化: 回不確定而不reject, 不起探測、不寫快取; 其後之有效呼叫照常探測', async function() {
        process.env.PATH = pathOf('new')
        let thrower = (k) => Object.defineProperty({}, k, {
            enumerable: true,
            get: () => {
                throw new Error('getter-text')
            },
        })
        let cases = [{ env: thrower('PATH') }, { env: { PATH: 1n } }, thrower('env'), thrower('cwd')]
        for (let opt of cases) {
            assert.deepEqual(await checkAgyStdinSupport(NAME, opt), { supported: null, version: '', minVersion: '1.1.15' })
        }
        assert.deepEqual([log('new'), clearAgyStdinSupportCache()], [[], 0])
        assert.deepEqual(await ver(), [true, '1.6.0'])
    })
})
