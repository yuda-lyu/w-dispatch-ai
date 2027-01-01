import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import createLatePathWorld from './tools/latePathWorldForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-latePathFlow.test.mjs — 相對路徑於呼叫當時定案: 遞補層、工作流與狀態檔(帳本R-LATEPATH-1; dspec〈輸入參數之檢測機制〉V25)
//
// 規格來源同unit-latePath.test.mjs(L1～L3); 該檔測各CLI轉接器與額度讀者, 本檔測有前後段或跨多次呼叫者。


describe('相對路徑於呼叫當時定案: 遞補、工作流與狀態檔(R-LATEPATH-1)', function() {

    cliGuard()

    this.timeout(120000)

    let world = createLatePathWorld('latePathFlow')
    let { A, B } = world
    let wA = path.join(A, 'w')
    let rs = {}

    before(async function() {
        world.setup()
        rs = await world.run([
            ['fallbackEntry', 'fallbackShared', 'fallbackNoCwd', 'createAiCaller', 'createFileStore', 'createUsageCounter'],
            ['dispatchAiWkf', 'runFanout', 'runRolePipeline', 'runFanoutPipeline'],
        ])
    })
    after(function() {
        world.clean()
    })

    it('L1 dispatchAiFallback: 第2個條目之相對cwd(條目自帶、呼叫層共用)與未給cwd者, 皆以呼叫當時為準', function() {
        assert.deepEqual([rs.fallbackEntry, rs.fallbackShared, rs.fallbackNoCwd], [wA, wA, A])
    })

    it('L3 createAiCaller、dispatchAiWkf: 建構設定與條目自帶之相對cwd以建構當時為準; 未給者與逐次給者以呼叫當時為準', function() {
        assert.deepEqual([rs.createAiCaller, rs.dispatchAiWkf], [[wA, wA, B], [wA, wA, B, path.join(B, 'w')]])
    })

    it('L1 runFanout、runRolePipeline、runFanoutPipeline: 前段完成後才起之整合段、後續階段亦以呼叫當時為準', function() {
        assert.deepEqual([rs.runFanout, rs.runRolePipeline, rs.runFanoutPipeline], [{ agents: [wA, A], integrate: wA }, [A, wA, A], [wA, A]])
    })

    it('L1 createFileStore、createUsageCounter: 讀寫甲夾之檔(自用欄位亦取自甲夾), 乙夾同名檔不變; L2 回傳之file為原字串', function() {
        let read = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))
        let s = read(A, 'state.json')
        assert.deepEqual([rs.createFileStore, s.from, s.keep, s.cursors, read(B, 'state.json')], [{ file: 'state.json', from: 'A' }, 'A', 'A', { a: 2 }, { from: 'B', keep: 'B' }])
        assert.deepEqual([rs.createUsageCounter.file, rs.createUsageCounter.today.total, read(A, 'usage.json')['2027-01-01'], read(B, 'usage.json')['2027-01-01']], ['usage.json', 4, { k: 4 }, { k: 100 }])
    })

})
