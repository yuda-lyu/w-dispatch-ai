import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import path from 'path'
import { fileURLToPath } from 'url'
import execCli from 'wsemi/src/execCli.mjs'
import runExecCli from '../src/runExecCli.mjs'
import checkAgyStdinSupport, { clearAgyStdinSupportCache } from '../src/checkAgyStdinSupport.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'

netGuard()


// unit-execCliOptRetired.test.mjs — execCliOpt退場後, 交wsemi execCli之設定物件於Object.prototype被污染時各呼叫處仍不受影響(da1221第1項; 帳本R-OWNOPT-1)
//
// 背景: 原ownObj.execCliOpt(與EXEC_CLI_READ_KEYS)把execCli逐鍵讀取而未給之鍵宣告為自有null, 以遮蔽被污染之Object.prototype;
//   wsemi 1.9.114起execCli以getOptReader只讀opt之自有屬性, 該宣告自此多餘, 各呼叫處改以mergeOwn(無原型之自有鍵物件)組成設定物件。
// 規格句(每案註解標明):
//   E1 鑑別力(前提): 污染之validate、env、cwd、input若被讀到(同鍵為自有鍵時)會改變子行程所見或結果——污染案才有意義(直接以execCli自有鍵驗證)。
//   E2 六個呼叫處(checkAgyStdinSupport 1處; getQuotaAntigravity之/usage與版本檢查2處; runExecCli之無validate首次呼叫、暫時性重試之第二次呼叫、有validate之迴圈呼叫3處):
//      Object.prototype被污染validate、env、cwd、input時, 結果與子行程所見之cwd、stdin、環境變數皆與未污染時相同。
//   E3 污染於finally還原並回驗(afterEach再補一道)。
//   E4 自有cwd送達(mutcheck補案): checkAgyStdinSupport之opt.cwd(自有鍵)交給execCli、子行程之工作目錄即該目錄; 非字串視為未給。
//
// 觀察法: 假CLI把「子行程實際收到之stdin、cwd、環境變數FAKE_ENV」寫入其資料夾之last-report.json(側通道, 不依賴stdout), 測試比對污染前後之該報告與呼叫結果。
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔, PATH換為移除真CLI者, netGuard拒絕外連。


let HERE = path.dirname(fileURLToPath(import.meta.url))
let NOPE = path.join(HERE, 'no-such-dir-da1221')

//污染之四鍵(若被讀到各自會改變行為): validate恆判失敗、env改變子行程之FAKE_ENV、cwd指向不存在之目錄(子行程無法啟動)、input改變stdin
let POLLUTED = () => ({ validate: () => false, env: { FAKE_ENV: 'POISON' }, cwd: NOPE, input: 'POLLUTED-STDIN' })

//假CLI共用之記錄片段: 子行程結束前把stdin、cwd、FAKE_ENV寫入<資料夾>/last-report.json(entry置於<fd>/node_modules/<name>/, 故fd為其上兩層; 與createFakeCli預設腳本同法)
let REC = `
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
let args = process.argv.slice(2)
let chunks = []
let rec = (extra) => {
    try {
        fs.writeFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'last-report.json'), JSON.stringify({ args, stdin: Buffer.concat(chunks).toString('utf8'), cwd: process.cwd(), env: process.env.FAKE_ENV || '', ...extra }), 'utf8')
    }
    catch {}
}
`

//版本探測用(checkAgyStdinSupport): 輸出1.5.2; FAKE_ENV為POISON時以離開碼7失敗
let VER_CODE = `${REC}
process.stdin.on('data', (c) => chunks.push(c))
process.stdin.on('end', () => {
    rec({})
    if (process.env.FAKE_ENV === 'POISON') {
        process.stderr.write('poisoned')
        process.exit(7)
    }
    process.stdout.write('1.5.2\\n')
    process.exit(0)
})
`

//agy用(getQuotaAntigravity): --version輸出1.1.27, -p輸出usage JSON; FAKE_ENV為POISON時以離開碼7失敗
let AGY_CODE = `${REC}
process.stdin.on('data', (c) => chunks.push(c))
process.stdin.on('end', () => {
    rec({})
    if (process.env.FAKE_ENV === 'POISON') {
        process.stderr.write('poisoned')
        process.exit(7)
    }
    let say = (o) => process.stdout.write((typeof o === 'string' ? o : JSON.stringify(o)) + '\\n')
    if (args.includes('--version')) {
        say('1.1.27')
        process.exit(0)
    }
    say({ status: 'SUCCESS', num_turns: 0, usage: {}, command: { name: 'usage', data: { description: 'd', groups: [
        { name: 'Gemini Models', buckets: [ { id: 'gemini-5h', window: '5h', remaining_fraction: 0.5, reset_time: '2099-01-01T05:00:00Z' } ] },
    ] } } })
    process.exit(0)
})
`

//回聲用(runExecCli): 首次呼叫(以--counter=檔計次, 僅在--once-fail時)可令暫時性失敗(database is locked)後第二次成功; 無--once-fail者一次成功
let ECHO_CODE = `${REC}
process.stdin.on('data', (c) => chunks.push(c))
process.stdin.on('end', () => {
    let counter = (args.find((x) => x.startsWith('--counter=')) || '').slice(10)
    let n = 0
    if (counter !== '') {
        try {
            n = Number(fs.readFileSync(counter, 'utf8'))
        }
        catch {}
        fs.writeFileSync(counter, String(n + 1))
    }
    rec({ n })
    if (counter !== '' && n === 0) {
        process.stderr.write('Error: Unexpected error database is locked')
        process.exit(1)
    }
    process.stdout.write(JSON.stringify({ ok: 1 }))
    process.exit(0)
})
`


describe('execCliOpt退場: 交execCli之設定物件於Object.prototype被污染時各呼叫處不受影響(da1221第1項; 帳本R-OWNOPT-1)', function() {

    this.timeout(60000)

    let fakeVer = null
    let fakeAgy = null
    let fakeEcho = null
    let savedPath = null
    let seq = 0

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
        fakeVer = createFakeCli('fake-execcli-retired-ver', VER_CODE)
        fakeAgy = createFakeCli('fake-execcli-retired-agy', AGY_CODE)
        fakeEcho = createFakeCli('fake-execcli-retired-echo', ECHO_CODE)
    })

    after(function() {
        restorePolluted()
        if (savedPath !== null) {
            process.env.PATH = savedPath
        }
        for (let f of [fakeVer, fakeAgy, fakeEcho]) {
            if (f) {
                f.clean()
            }
        }
    })

    afterEach(function() {
        restorePolluted() //E3: 測試中途失敗時之保險(withPolluted已於finally還原)
    })

    //子行程所見之摘要(去掉隨呼叫而異之args與計次)
    let seen = (fake) => {
        let rep = fake.lastReport()
        return rep === null ? null : { stdin: rep.stdin, cwd: rep.cwd, env: rep.env }
    }

    //E1 鑑別力: 同樣之鍵為自有鍵時, 結果或子行程所見不同(污染案若被讀到會改變行為)
    it('E1 前提: validate、env、cwd、input為execCli之自有鍵時分別改變結果或子行程所見(污染案才有鑑別力)', async function() {
        let r0 = await execCli(fakeEcho.exe, ['hello'], { timeoutMs: 20000 })
        assert.strict.equal(r0.ok, true)
        let s0 = seen(fakeEcho)
        assert.strict.deepEqual(s0, { stdin: '', cwd: process.cwd(), env: '' })
        let p = POLLUTED()
        let rv = await execCli(fakeEcho.exe, ['hello'], { timeoutMs: 20000, validate: p.validate })
        assert.strict.deepEqual([rv.ok, rv.error], [false, 'OUTPUT_VALIDATION_FAILED'])
        await execCli(fakeEcho.exe, ['hello'], { timeoutMs: 20000, env: p.env })
        assert.strict.equal(seen(fakeEcho).env, 'POISON')
        let rc = await execCli(fakeEcho.exe, ['hello'], { timeoutMs: 20000, cwd: p.cwd })
        assert.strict.equal(rc.ok, false)
        await execCli(fakeEcho.exe, ['hello'], { timeoutMs: 20000, input: p.input })
        assert.strict.equal(seen(fakeEcho).stdin, 'POLLUTED-STDIN')
    })

    //E2 checkAgyStdinSupport(1處)
    it('E2 checkAgyStdinSupport: 污染validate、env、cwd、input時結果與子行程所見(stdin、cwd、FAKE_ENV)皆同未污染', async function() {
        let run = async () => {
            clearAgyStdinSupportCache()
            let r = await checkAgyStdinSupport(fakeVer.exe)
            clearAgyStdinSupportCache()
            return { r, seen: seen(fakeVer) }
        }
        let clean = await run()
        assert.strict.equal(clean.r.supported, true, '前提: 未污染時探測成功')
        assert.strict.deepEqual(clean.seen, { stdin: '', cwd: process.cwd(), env: '' })
        let polluted = await withPolluted(POLLUTED(), run)
        assert.strict.deepEqual(polluted, clean, '污染之鍵被讀到')
    })

    //E4 自有cwd送達(mutcheck補案: 刪除cwd自設定物件之變異存活): 呼叫端給之opt.cwd(自有鍵)須交給execCli、子行程之工作目錄即該目錄; 非字串視為未給
    it('E4 checkAgyStdinSupport: 自有之opt.cwd送達子行程(子行程工作目錄為該目錄); 非字串之cwd視為未給(同process.cwd())', async function() {
        let same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
        clearAgyStdinSupportCache()
        let r1 = await checkAgyStdinSupport(fakeVer.exe, { cwd: HERE })
        let s1 = seen(fakeVer)
        clearAgyStdinSupportCache()
        let r2 = await checkAgyStdinSupport(fakeVer.exe, { cwd: 123 })
        let s2 = seen(fakeVer)
        clearAgyStdinSupportCache()
        assert.strict.equal(r1.supported, true)
        assert.strict.equal(r2.supported, true)
        assert.ok(same(s1.cwd, HERE), `自有cwd未送達: ${s1.cwd}`)
        assert.ok(same(s2.cwd, process.cwd()), `非字串cwd應視為未給: ${s2.cwd}`)
        assert.ok(!same(HERE, process.cwd()), '前提: 測試目錄不同於process.cwd()(案才有鑑別力)')
    })

    //E2 getQuotaAntigravity(2處: 版本檢查與/usage)
    it('E2 getQuotaAntigravity: 版本檢查與/usage兩次execCli呼叫, 污染validate、env、cwd、input時結果與子行程所見皆同未污染', async function() {
        let run = async () => {
            let r = await getQuotaAntigravity('', { exe: fakeAgy.exe, timeoutMs: 20000 })
            return { ok: r.ok, errorType: r.errorType, windows: r.windows.length, seen: seen(fakeAgy) }
        }
        let clean = await run()
        assert.strict.equal(clean.ok, true, `前提: 未污染時查詢成功(${JSON.stringify(clean)})`)
        assert.strict.equal(clean.windows, 1)
        assert.strict.equal(clean.seen.stdin, '')
        assert.strict.equal(clean.seen.env, '')
        let polluted = await withPolluted(POLLUTED(), run)
        assert.strict.deepEqual(polluted, clean, '污染之鍵被讀到')
    })

    //E2 runExecCli三處
    let one = async (opt, extraArgs = []) => {
        let counter = path.join(fakeEcho.fd, `counter-${++seq}.txt`)
        let r = await runExecCli(fakeEcho.exe, ['hello', ...extraArgs.map((a) => (a === '--counter' ? `--counter=${counter}` : a))], { spawnGateKind: 'opencode', spawnGate: false, timeoutMs: 20000, ...opt })
        return { ok: r.ok, errorType: r.errorType || '', error: String(r.error || ''), attempts: r.attempts, stdout: r.stdout, seen: seen(fakeEcho) }
    }

    it('E2 runExecCli無validate之首次呼叫(第一處): 污染validate、env、cwd、input時同未污染', async function() {
        let clean = await one({})
        assert.strict.equal(clean.ok, true)
        assert.strict.deepEqual(clean.seen, { stdin: '', cwd: process.cwd(), env: '' })
        let polluted = await withPolluted(POLLUTED(), () => one({}))
        assert.strict.deepEqual(polluted, clean, '污染之鍵被讀到')
    })

    it('E2 runExecCli暫時性重試之第二次呼叫(第二處): 污染validate、env、cwd、input時同未污染(經過兩次呼叫)', async function() {
        let clean = await one({ transientRetry: { delayMs: 1 } }, ['--counter'])
        assert.strict.equal(clean.ok, true)
        assert.strict.equal(clean.attempts, 2, '前提: 經過暫時性重試(第二次execCli呼叫)')
        assert.strict.deepEqual(clean.seen, { stdin: '', cwd: process.cwd(), env: '' })
        let polluted = await withPolluted(POLLUTED(), () => one({ transientRetry: { delayMs: 1 } }, ['--counter']))
        assert.strict.deepEqual(polluted, clean, '第二次呼叫讀到被污染之鍵')
    })

    it('E2 runExecCli有validate之迴圈呼叫(第三處; 含其暫時性重試輪): 污染validate、env、cwd、input時同未污染', async function() {
        let validate = (s) => String(s).includes('"ok":1')
        let clean = await one({ validate })
        assert.strict.equal(clean.ok, true)
        assert.strict.deepEqual(clean.seen, { stdin: '', cwd: process.cwd(), env: '' })
        let polluted = await withPolluted(POLLUTED(), () => one({ validate }))
        assert.strict.deepEqual(polluted, clean, '污染之鍵被讀到(迴圈內之execCli呼叫)')
        let clean2 = await one({ validate, transientRetry: { delayMs: 1 } }, ['--counter'])
        assert.strict.equal(clean2.ok, true)
        assert.strict.equal(clean2.attempts, 2, '前提: 暫時性重試輪(trPending)亦走第三處')
        let polluted2 = await withPolluted(POLLUTED(), () => one({ validate, transientRetry: { delayMs: 1 } }, ['--counter']))
        assert.strict.deepEqual(polluted2, clean2, '暫時性重試輪讀到被污染之鍵')
    })
})
