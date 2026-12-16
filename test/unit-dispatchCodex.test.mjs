import assert from 'assert'
import dispatchCodex from '../src/dispatchCodex.mjs'
import createFakeCli, { createUnstartableExe } from './tools/fakeCliForTest.mjs'
import spawnFailCases, { envUnreadableOpt } from './tools/spawnFailCasesForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


describe('dispatchCodex', function() {

    cliGuard()

    let fake = null
    let bad = null

    before(function() {
        fake = createFakeCli('fake-codex')
        bad = createUnstartableExe('bad-codex')
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
        if (bad) {
            bad.clean()
        }
    })

    it('prompt非有效字串時回傳錯誤結果物件且不reject', async function() {
        let r = []
        for (let prompt of [null, undefined, '', 123, {}, []]) {
            let t = await dispatchCodex(prompt)
            r.push([t.ok, t.error, t.attempts])
        }
        let rr = [
            [false, 'prompt must be a non-empty string', 0],
            [false, 'prompt must be a non-empty string', 0],
            [false, 'prompt must be a non-empty string', 0],
            [false, 'prompt must be a non-empty string', 0],
            [false, 'prompt must be a non-empty string', 0],
            [false, 'prompt must be a non-empty string', 0],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('固定帶exec與--skip-git-repo-check旗標, sandbox預設workspace-write', async function() {
        let t = await dispatchCodex('abc', { exe: fake.exe })
        let o = JSON.parse(t.stdout)
        let r = [t.ok, o.args]
        let rr = [true, ['exec', '--sandbox', 'workspace-write', '--skip-git-repo-check']]
        assert.strict.deepEqual(r, rr)
    })

    it('有給model時帶-m旗標', async function() {
        let t = await dispatchCodex('abc', { exe: fake.exe, model: 'gpt-5.6-luna' })
        let o = JSON.parse(t.stdout)
        let r = o.args
        let rr = ['exec', '--sandbox', 'workspace-write', '--skip-git-repo-check', '-m', 'gpt-5.6-luna']
        assert.strict.deepEqual(r, rr)
    })

    //(2026-11-23 tdai2 改寫: 修前斷言「非有效字串時整段-m旗標不出現」而改用CLI預設模型; model為影響計費之opt, 給了而無效改以params拒絕、不起子行程——帳本R-SAFEOPT-1規則11; 未給(undefined、null)與''照舊不帶旗標)
    it('model未給(null、undefined、\'\')時整段-m旗標不出現; 給了而無效(123、{})以params拒絕、不起子行程', async function() {
        let r = []
        for (let model of [null, undefined, '']) {
            let t = await dispatchCodex('abc', { exe: fake.exe, model })
            let o = JSON.parse(t.stdout)
            r.push(o.args.includes('-m'))
        }
        assert.strict.deepEqual(r, [false, false, false])
        let bad = []
        for (let model of [123, {}]) {
            let t = await dispatchCodex('abc', { exe: fake.exe, model })
            bad.push([t.ok, t.errorType, t.attempts, t.stdout === undefined || t.stdout === ''])
        }
        assert.strict.deepEqual(bad, [[false, 'params', 0, true], [false, 'params', 0, true]])
    })

    it('sandbox可自訂, 未給(undefined、null)用workspace-write; 給了而無效(非字串)以params拒絕、不起子行程、不退回workspace-write(排程第553項: 安全相關opt給了而無效即拒絕, 帳本R-SAFEOPT-1; 修前此案斷言「非有效字串回退workspace-write」)', async function() {
        let t1 = await dispatchCodex('abc', { exe: fake.exe, sandbox: 'read-only' })
        let t2 = await dispatchCodex('abc', { exe: fake.exe, sandbox: 123 })
        let t3 = await dispatchCodex('abc', { exe: fake.exe, sandbox: null })
        let t4 = await dispatchCodex('abc', { exe: fake.exe })
        let r = [
            JSON.parse(t1.stdout).args[2],
            [t2.ok, t2.errorType, t2.attempts],
            JSON.parse(t3.stdout).args[2],
            JSON.parse(t4.stdout).args[2],
        ]
        let rr = ['read-only', [false, 'params', 0], 'workspace-write', 'workspace-write']
        assert.strict.deepEqual(r, rr)
    })

    it('extraArgs接於固定旗標之後', async function() {
        let t = await dispatchCodex('abc', { exe: fake.exe, model: 'gpt-5.6-luna', extraArgs: ['--config', 'model_reasoning_effort="max"'] })
        let o = JSON.parse(t.stdout)
        let r = o.args
        let rr = ['exec', '--sandbox', 'workspace-write', '--skip-git-repo-check', '-m', 'gpt-5.6-luna', '--config', 'model_reasoning_effort="max"']
        assert.strict.deepEqual(r, rr)
    })

    it('prompt以stdin傳入, 中文與多行皆完整保留', async function() {
        let prompt = '第一行中文\n第二行 with "quote" & <sym>\n第三行'
        let t = await dispatchCodex(prompt, { exe: fake.exe })
        let o = JSON.parse(t.stdout)
        let r = [o.stdin === prompt, o.args.includes(prompt)]
        let rr = [true, false]
        assert.strict.deepEqual(r, rr)
    })

    it('執行檔不存在時回傳ENOENT且不重試', async function() {
        let t = await dispatchCodex('abc', { exe: 'codex-not-exist-for-test', maxRetries: 3 })
        let r = [t.ok, t.error.includes('ENOENT'), t.attempts]
        let rr = [false, true, 1]
        assert.strict.deepEqual(r, rr)
    })

    it('失敗時依maxRetries重試, 重試次數含初始共maxRetries+1次', async function() {
        let t = await dispatchCodex('abc', { exe: fake.exe, extraArgs: ['--fake-exit=1'], maxRetries: 1, retryDelayMs: 100 })
        let r = [t.ok, t.code, t.attempts]
        let rr = [false, 1, 2]
        assert.strict.deepEqual(r, rr)
    })

    it('stderr內容原樣回傳', async function() {
        let t = await dispatchCodex('abc', { exe: fake.exe, extraArgs: ['--fake-stderr=some warning'] })
        let r = [t.ok, t.stderr]
        let rr = [true, 'some warning']
        assert.strict.deepEqual(r, rr)
    })

    it('子進程未能啟動(存在但無法執行之執行檔、參數或環境變數含空字元、cwd不存在、不存在之.cmd、入口缺失之npm shim[Windows])時不reject, errorType為spawn、code為null且attempts為1', async function() {
        //規格: README errorType表之spawn列(子進程未能啟動, 不論錯誤碼)與「All functions never reject」; attempts為實際嘗試次數(帳本R-SPAWN-1、R-SPAWN-3); 不存在之.cmd與入口缺失之npm shim不重試(帳本R-USERFN-3, wsemi>=1.9.17; 1.9.16下shim入口缺失為Exit code 1、attempts隨maxRetries而歸exec)
        let cases = spawnFailCases({ kind: 'codex', okExe: fake.exe, badExe: bad.exe, shimNoEntryExe: bad.shimNoEntryExe })
        let r = []
        for (let c of cases) {
            let t = await dispatchCodex(c.prompt, c.opt)
            r.push([c.label, t.ok, t.errorType, t.code, t.attempts])
        }
        let rr = cases.map((c) => [c.label, false, 'spawn', null, 1])
        assert.strict.deepEqual(r, rr)
    })

    it('自訂validate拋錯時視同驗證失敗(OUTPUT_VALIDATION_FAILED, errorType為validation)且stderr前綴validate threw訊息(同REST類), 不成為未捕捉例外', async function() {
        //規格: README行為變更紀錄1.0.37第3條與1.0.48(validate拋錯改回驗證失敗, stderr前綴validate threw, 與REST類同規則; 帳本R-VALIDATE-1)
        let t = await dispatchCodex('abc', {
            exe: fake.exe,
            validate: () => {
                throw new Error('validate boom')
            },
        })
        let r = [t.ok, t.error, t.errorType, t.stderr.indexOf('validate threw: validate boom') === 0]
        let rr = [false, 'OUTPUT_VALIDATION_FAILED', 'validation', true]
        assert.strict.deepEqual(r, rr)
    })


    it('env不可讀(getter拋錯)時不reject, 以params回報且訊息載明env is not readable(四家同)', async function() {
        //規格: README「All functions never reject」與行為變更紀錄1.0.49起之env不可讀改回params(改寫1.0.48第17條之已知例外); 帳本R-USERFN-1(readCallerObj)、R-SPAWN-3
        let t = await dispatchCodex('abc', envUnreadableOpt(fake.exe))
        //dspec〈輸入參數之檢測機制〉V20: 訊息為固定詞彙, 不回顯getter拋出之例外文字('env getter boom')
        let r = [t.ok, t.errorType, t.error, t.attempts]
        let rr = [false, 'params', 'env is not readable: a property is unreadable', 0]
        assert.strict.deepEqual(r, rr)
    })
})
