import assert from 'assert'
import dispatchClaude from '../src/dispatchClaude.mjs'
import { baseErrorOf } from '../src/failureDiag.mjs'
import createFakeCli, { createUnstartableExe } from './tools/fakeCliForTest.mjs'
import spawnFailCases, { envUnreadableOpt } from './tools/spawnFailCasesForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


describe('dispatchClaude', function() {

    cliGuard()

    let fake = null
    let bad = null

    before(function() {
        fake = createFakeCli('fake-claude')
        bad = createUnstartableExe('bad-claude')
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
            let t = await dispatchClaude(prompt)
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

    it('固定帶-p與--dangerously-skip-permissions旗標', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe })
        let o = JSON.parse(t.stdout)
        let r = [t.ok, o.args]
        let rr = [true, ['-p', '--dangerously-skip-permissions']]
        assert.strict.deepEqual(r, rr)
    })

    it('有給model時帶--model旗標', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, model: 'sonnet' })
        let o = JSON.parse(t.stdout)
        let r = o.args
        let rr = ['-p', '--dangerously-skip-permissions', '--model', 'sonnet']
        assert.strict.deepEqual(r, rr)
    })

    //(2026-11-23 tdai2 改寫: 修前斷言「非有效字串時整段--model旗標不出現」而改用CLI預設模型; model為影響計費之opt, 給了而無效改以params拒絕、不起子行程——帳本R-SAFEOPT-1規則11; 未給(undefined、null)與''照舊不帶旗標)
    it('model未給(null、undefined、\'\')時整段--model旗標不出現; 給了而無效(123、{})以params拒絕、不起子行程', async function() {
        let r = []
        for (let model of [null, undefined, '']) {
            let t = await dispatchClaude('abc', { exe: fake.exe, model })
            let o = JSON.parse(t.stdout)
            r.push(o.args.includes('--model'))
        }
        assert.strict.deepEqual(r, [false, false, false])
        let bad = []
        for (let model of [123, {}]) {
            let t = await dispatchClaude('abc', { exe: fake.exe, model })
            bad.push([t.ok, t.errorType, t.attempts, t.stdout === undefined || t.stdout === ''])
        }
        assert.strict.deepEqual(bad, [[false, 'params', 0, true], [false, 'params', 0, true]])
    })

    it('skipPermissions為false時不帶--dangerously-skip-permissions旗標', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, model: 'sonnet', skipPermissions: false })
        let o = JSON.parse(t.stdout)
        let r = [t.ok, o.args]
        let rr = [true, ['-p', '--model', 'sonnet']]
        assert.strict.deepEqual(r, rr)
    })

    it('skipPermissions未給(null、undefined)用預設true; 給了而非布林(1、\'false\'、{})以params拒絕、不起子行程、不退回true關掉權限閘門(排程第553項: 安全相關opt給了而無效即拒絕, 帳本R-SAFEOPT-1; 修前此案斷言「非布林值回退預設true」)', async function() {
        let r = []
        for (let skipPermissions of [null, undefined]) {
            let t = await dispatchClaude('abc', { exe: fake.exe, skipPermissions })
            let o = JSON.parse(t.stdout)
            r.push(o.args.includes('--dangerously-skip-permissions'))
        }
        for (let skipPermissions of [1, 'false', {}]) {
            let t = await dispatchClaude('abc', { exe: fake.exe, skipPermissions })
            r.push([t.ok, t.errorType, t.attempts])
        }
        let rr = [true, true, [false, 'params', 0], [false, 'params', 0], [false, 'params', 0]]
        assert.strict.deepEqual(r, rr)
    })

    it('extraArgs接於固定旗標之後', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, model: 'sonnet', extraArgs: ['--verbose', '--fake-stderr=warn'] })
        let o = JSON.parse(t.stdout)
        let r = o.args
        let rr = ['-p', '--dangerously-skip-permissions', '--model', 'sonnet', '--verbose', '--fake-stderr=warn']
        assert.strict.deepEqual(r, rr)
    })

    it('prompt以stdin傳入, 中文與多行皆完整保留', async function() {
        let prompt = '第一行中文\n第二行 with "quote" & <sym>\n第三行'
        let t = await dispatchClaude(prompt, { exe: fake.exe })
        let o = JSON.parse(t.stdout)
        let r = [o.stdin === prompt, o.args.includes(prompt)]
        let rr = [true, false]
        assert.strict.deepEqual(r, rr)
    })

    it('執行檔不存在時回傳ENOENT且不重試', async function() {
        let t = await dispatchClaude('abc', { exe: 'claude-not-exist-for-test', maxRetries: 3 })
        let r = [t.ok, t.error.includes('ENOENT'), t.attempts]
        let rr = [false, true, 1]
        assert.strict.deepEqual(r, rr)
    })

    it('離開碼非0時回傳失敗', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, extraArgs: ['--fake-exit=1'] })
        //da110: 非零離開之error帶尾段(此假CLI的stderr空、把args等印在stdout, 故尾段取自stdout); 原始部分(baseErrorOf)與離開碼、errorType不變
        let r = [t.ok, t.code, baseErrorOf(t.error), t.errorType, t.errorDetail.exitCode]
        let rr = [false, 1, 'Exit code 1', 'exec', 1]
        assert.strict.deepEqual(r, rr)
    })

    it('validate驗證失敗時回傳OUTPUT_VALIDATION_FAILED', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, validate: 'min:100000' })
        let r = [t.ok, t.code, t.error]
        let rr = [false, 0, 'OUTPUT_VALIDATION_FAILED']
        assert.strict.deepEqual(r, rr)
    })

    it('逾時時強制關閉子進程並回傳TIMEOUT', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, extraArgs: ['--fake-sleep=10000'], timeoutMs: 1000 })
        let r = [t.ok, t.error.includes('TIMEOUT')]
        let rr = [false, true]
        assert.strict.deepEqual(r, rr)
    })

    it('cwd等execCli設定原樣轉傳', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, cwd: process.cwd() })
        let o = JSON.parse(t.stdout)
        let r = [t.ok, o.cwd === process.cwd()]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('給予key與provider時不注入OPENCODE_AUTH_CONTENT(key改為注入子進程之ANTHROPIC_API_KEY, 見unit-dispatchClaudeKey)', async function() {
        let t = await dispatchClaude('abc', { exe: fake.exe, key: 'sk-abc', provider: 'opencode' })
        let o = JSON.parse(t.stdout)
        let r = [t.ok, o.env.OPENCODE_AUTH_CONTENT]
        let rr = [true, '']
        assert.strict.deepEqual(r, rr)
    })

    it('子進程未能啟動(存在但無法執行之執行檔、參數或環境變數含空字元、cwd不存在、不存在之.cmd、入口缺失之npm shim[Windows])時不reject, errorType為spawn、code為null且attempts為1', async function() {
        //規格: README errorType表之spawn列(子進程未能啟動, 不論錯誤碼)與「All functions never reject」; attempts為實際嘗試次數(帳本R-SPAWN-1、R-SPAWN-3); 不存在之.cmd與入口缺失之npm shim不重試(帳本R-USERFN-3, wsemi>=1.9.17; 1.9.16下shim入口缺失為Exit code 1、attempts隨maxRetries而歸exec)
        let cases = spawnFailCases({ kind: 'claude', okExe: fake.exe, badExe: bad.exe, shimNoEntryExe: bad.shimNoEntryExe })
        let r = []
        for (let c of cases) {
            let t = await dispatchClaude(c.prompt, c.opt)
            r.push([c.label, t.ok, t.errorType, t.code, t.attempts])
        }
        let rr = cases.map((c) => [c.label, false, 'spawn', null, 1])
        assert.strict.deepEqual(r, rr)
    })

    it('自訂validate拋錯時視同驗證失敗(OUTPUT_VALIDATION_FAILED, errorType為validation)且stderr前綴validate threw訊息(同REST類), 不成為未捕捉例外', async function() {
        //規格: README行為變更紀錄1.0.37第3條與1.0.48(validate拋錯改回驗證失敗, stderr前綴validate threw, 與REST類同規則; 帳本R-VALIDATE-1)
        let t = await dispatchClaude('abc', {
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
        let t = await dispatchClaude('abc', envUnreadableOpt(fake.exe))
        //dspec〈輸入參數之檢測機制〉V20: 訊息為固定詞彙, 不回顯getter拋出之例外文字('env getter boom')
        let r = [t.ok, t.errorType, t.error, t.attempts]
        let rr = [false, 'params', 'env is not readable: a property is unreadable', 0]
        assert.strict.deepEqual(r, rr)
    })
})
