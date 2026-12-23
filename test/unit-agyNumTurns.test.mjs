import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-agyNumTurns — agy把/usage當成prompt執行之判定(num_turns為正、或回應無指令名)(2026-12-23 da1472b; 帳本 sgud/rule/rulebook_wsemiswap.md R-QUOTATIME-1)
//   num_turns只認有限之正數(數值或十進位數字字串); 0、負數、'0x10'、'Infinity'、null、未給皆不視為已耗用回合。
//   以假agy依環境變數回應, 不起真的agy。


let code = `
process.stdout.write(process.env.WDA_AGY_REPLY + '\\n')
process.exit(0)
`


describe('unit-agyNumTurns', function() {

    cliGuard()

    let fake = null
    before(function() {
        fake = createFakeCli('fake-agy-numturns', code)
    })
    after(function() {
        delete process.env.WDA_AGY_REPLY
        fake.clean()
    })

    let ask = async (patch) => {
        let command = { name: 'usage', data: { description: 'd', groups: [] } }
        process.env.WDA_AGY_REPLY = JSON.stringify({ status: 'SUCCESS', command, ...patch })
        let r = await getQuotaAntigravity('', { exe: fake.exe, checkVersion: false, timeoutMs: 60000 })
        return r.errorType === 'unsupported'
    }

    it('有指令名時只看num_turns: 有限之正數 → unsupported; 其餘照常採用', async function() {
        let rows = [[1, true], [2.5, true], ['3', true], [0, false], [-1, false], ['0x10', false], ['Infinity', false], [null, false], [undefined, false]]
        let r = []
        for (let [v] of rows) {
            r.push([v, await ask({ num_turns: v })])
        }
        assert.strict.deepEqual(r, rows)
    })

    it('num_turns為0而回應無指令名(缺、空字串、非字串) → unsupported', async function() {
        let r = []
        for (let command of [undefined, {}, { name: '' }, { name: 5 }]) {
            r.push(await ask({ num_turns: 0, command }))
        }
        assert.strict.deepEqual(r, [true, true, true, true])
    })

})
