import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import path from 'path'
import createLatePathWorld, { refsOf } from './tools/latePathWorldForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-latePath.test.mjs — 相對路徑於呼叫當時定案: 各CLI轉接器、守門、refs清除與額度讀者(帳本R-LATEPATH-1; dspec〈輸入參數之檢測機制〉V25)
//
// 規格來源: 主控派工單——收路徑之函數於檢測之後、任何等待之前轉為絕對路徑, 其後只用該值:
//   L1 使用端呼叫後切換工作目錄, 子行程、刪除、讀寫皆仍在呼叫當時之處(甲夾), 乙夾內同名之項目不變。
//   L2 回傳值與訊息維持使用端所給之原字串; 給絕對路徑者行為不變。
//   L3 建構函數(createAiCaller、dispatchAiWkf、createFileStore、createUsageCounter)以建構當時為準; 未給cwd者為呼叫當時之工作目錄。
// 切換工作目錄影響整個行程, 故全部於子行程內做(tools/latePathProbeForTest.mjs), 本測試行程不切換。
// 遞補層、工作流與狀態檔見unit-latePathFlow.test.mjs; 轉換函數本身(L4 先檢測再轉)見unit-toAbsPath.test.mjs。


describe('相對路徑於呼叫當時定案(R-LATEPATH-1)', function() {

    cliGuard()

    this.timeout(120000)

    let world = createLatePathWorld('latePath')
    let { A, B } = world
    let wA = path.join(A, 'w')
    let rs = {}

    before(async function() {
        world.setup()
        rs = await world.run([ //同時跑; 會讀同一假CLI之last-report.json者置於同一批
            ['runExecCli', 'runExecCliNoCwd', 'runExecCliRetry', 'ticketDir', 'ticketDirGate', 'opencodeLog', 'dispatchOpencodePwd'],
            ['removeNewCodexRefs', 'dispatchCodex', 'dispatchCodexNoCwd', 'dispatchAntigravity', 'dispatchAntigravityAbs', 'getQuotaCodex', 'getQuotaCodexMsg', 'getQuotaAntigravity'],
        ])
    })
    after(function() {
        world.clean()
    })

    it('L1 runExecCli: 子行程與其重試皆於甲夾之w執行; L3 未給cwd者為呼叫當時之工作目錄', function() {
        assert.deepEqual([rs.runExecCli, rs.runExecCliRetry, rs.runExecCliNoCwd], [wA, { attempts: 2, cwd: wA }, A])
    })

    it('L1 spawnGate.ticketDir: 預約票寫於甲夾(經runExecCli與直接呼叫守門皆然)', function() {
        assert.deepEqual([rs.ticketDir, rs.ticketDirGate], [{ ok: true, A: 1, B: 0 }, { outcome: 'pass', A: 1, B: 0 }])
    })

    it('L1 removeNewCodexRefs: 刪甲夾repo之ref, 乙夾同名repo之ref不變', function() {
        assert.deepEqual([rs.removeNewCodexRefs, refsOf(path.join(A, 'repo')), refsOf(path.join(B, 'repo'))], [{ removed: 1 }, [], ['refs/codex/x']])
    })

    it('L1 dispatchCodex: 列舉、派工、收尾皆於甲夾; 兩夾派工前即有之ref皆不變', function() {
        assert.deepEqual([rs.dispatchCodex, rs.dispatchCodexNoCwd], [{ cwd: path.join(A, 'repo2') }, A])
        assert.deepEqual([refsOf(path.join(A, 'repo2')), refsOf(path.join(B, 'repo2'))], [['refs/codex/x'], ['refs/codex/x']])
    })

    it('L1 dispatchAntigravity: 版本探測之後仍於甲夾派工, --add-dir預設值為同一絕對路徑; L2 給絕對路徑者引數原樣', function() {
        assert.deepEqual(rs.dispatchAntigravity, { ran: 1, cwd: wA, addDir: wA })
        assert.deepEqual(rs.dispatchAntigravityAbs, { cwd: wA, addDir: `${A.replaceAll('\\', '/')}/w` })
    })

    it('L1 dispatchOpencode: 執行後讀甲夾之日誌檔; 守門等待後子行程之工作目錄與PWD同為甲夾之w', function() {
        assert.deepEqual([rs.opencodeLog, rs.dispatchOpencodePwd], ['FROM-A', { cwd: wA, pwd: wA }])
    })

    it('L1 getQuotaCodex、getQuotaAntigravity: 等待之後仍讀甲夾之憑證檔、於甲夾執行; L2 訊息內之路徑為原字串', function() {
        assert.deepEqual([rs.getQuotaCodex, rs.getQuotaCodexMsg, rs.getQuotaAntigravity], ['unsupported', { errorType: 'notfound', raw: true }, wA])
    })

})
