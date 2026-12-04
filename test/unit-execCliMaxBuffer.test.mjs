import assert from 'assert'
import runExecCli from '../src/runExecCli.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-execCliMaxBuffer.test.mjs — 子進程輸出超過maxBuffer時, 派工結果形狀同wsemi 1.9.98(2026-12-04升版核對)
//
// spec: wsemi 1.9.99起execCli於輸出超過maxBuffer時, 結果另帶truncated:true; 本套件之truncated專指「模型輸出被輸出上限截斷」(checkTruncation.mjs; REST與opencode),
//   二者不可混用——runExecCli須不採用execCli之此旗標: 超過maxBuffer之結果與升版前相同(成功仍ok、不帶truncated、errorType不變incomplete)。
//   M1 無validate、成功;M2 有validate(本層判定);M3 非零離開之失敗(errorType仍exec)。


let run = (code, opt = {}) => runExecCli(process.execPath, ['-e', code], { maxBuffer: 100, timeoutMs: 20000, ...opt })


describe('execCli之maxBuffer超出旗標不影響派工結果(2026-12-04升版核對)', function() {

    this.timeout(60000)

    it('M1 成功而輸出超過maxBuffer: ok、不帶truncated、不改判incomplete', async function() {
        let r = await run('process.stdout.write("x".repeat(100000))')
        assert.strictEqual(r.ok, true) //升版前: execCli靜默保留前段而ok
        assert.strictEqual(r.errorType, undefined)
        assert.ok(!('truncated' in r)) //不帶wsemi之旗標
        assert.ok(r.stdout.length >= 100 && r.stdout.length < 100000) //保留前段(wsemi行為)
    })

    it('M2 有validate: 照常驗證(驗證器收到保留之前段), 通過即ok、不過即validation', async function() {
        let seen = []
        let r = await run('process.stdout.write("x".repeat(100000))', {
            validate: (s) => {
                seen.push(s.length)
                return true
            }
        })
        assert.strictEqual(r.ok, true)
        assert.ok(!('truncated' in r))
        assert.ok(seen.length === 1 && seen[0] >= 100 && seen[0] < 100000, String(seen))
        let r2 = await run('process.stdout.write("x".repeat(100000))', { validate: () => false })
        assert.deepStrictEqual([r2.ok, r2.errorType, 'truncated' in r2], [false, 'validation', false])
    })

    it('M3 非零離開而stderr超過maxBuffer: errorType仍為exec', async function() {
        let r = await run('process.stderr.write("e".repeat(100000)); process.exitCode = 1')
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.errorType, 'exec')
        assert.ok(!('truncated' in r))
    })

})
