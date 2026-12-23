import netGuard, { withOsLoad } from './tools/netGuardForTest.mjs'
import assert from 'assert'
import cliSpawnGate, { createCountCli, createGateState } from '../src/cliSpawnGate.mjs'

netGuard()


// 規格來源: Gitea #67 §4(實機驗證: 數機器上實際存在之行程)、主控派工單〈必要之測試〉。
//   本檔不注入任何探針: 以本機真實之tasklist(Windows)或ps(其他)數「本測試行程自己(node)」, 驗預設實作確實能數到真實行程、RAM與CPU取樣在0~1之間。
//   為api-層(接縫: 真實外部指令); 環境無tasklist／ps時略過(守門本身於該情形為fail-open, 見unit-cliSpawnGate)。
//
// 【前提(真實環境整合; 帳本R-TESTHYG-1)】本機有tasklist／ps, 且於產品之探針逾時(8秒)內回應。高負載下tasklist逾8秒而被終止
//   (「Command failed: tasklist …」、err.killed為真)即前提不成立, 該案明確略過並印出原因, 不加長等待、不重試。


let NODE_IMAGE = process.platform === 'win32' ? 'node.exe' : 'node'

//unavailable, 前提不成立(指令不存在、或逾產品探針逾時被終止)時略過該案; 其他錯誤照拋
let unavailable = (ctx, err) => {
    if (err && (err.code === 'ENOENT' || err.killed === true)) {
        console.log(`[略過] tasklist／ps前提不成立: ${err.code === 'ENOENT' ? '指令不存在' : '逾8秒未回(本機負載)'}`)
        ctx.skip()
    }
    throw err
}


describe('cliSpawnGate之預設探針(真實tasklist／ps)', function() {

    this.timeout(60000)

    it('createCountCli預設實作: 數得到本測試行程自己(node image至少1個); 不存在之image為0', async function() {
        let count = createCountCli()
        let n = 0
        let none = 0
        try {
            n = await count([NODE_IMAGE])
            none = await count(['definitely-not-a-process-xyz'])
        }
        catch (err) {
            unavailable(this, err)
        }
        assert.strict.deepEqual([Number.isInteger(n) && n >= 1, none], [true, 0])
    })

    it('真實行程數達maxCli 1而被擋, 逾時fail-open放行(real timers小值; 以onTrace事件判定首次檢查之內容)', async function() {
        let events = []
        let r = await cliSpawnGate({
            kind: 'opencode',
            spawnGate: { images: [NODE_IMAGE], maxCli: 1, ramUsedMax: false, cpuMax: false, pollMs: 30, gateWaitMaxMs: 120, state: createGateState(), ticketDir: false, onTrace: (e) => events.push(e) },
        })
        let first = events.find((e) => e.type === 'check')
        if (events.some((e) => e.type === 'probe-fail')) {
            this.skip() //環境無tasklist／ps: 探針失敗已fail-open(見unit-cliSpawnGate)
        }
        assert.strict.deepEqual([first.pass, first.blockedBy, first.visible >= 1, r.outcome, r.failOpen], [false, 'count', true, 'fail-open', true])
    })

    it('image不存在時行程數為0, 直接放行', async function() {
        let events = []
        let r = await cliSpawnGate({
            kind: 'opencode',
            spawnGate: { images: ['definitely-not-a-process-xyz'], maxCli: 1, ramUsedMax: false, cpuMax: false, state: createGateState(), ticketDir: false, onTrace: (e) => events.push(e) },
        })
        if (events.some((e) => e.type === 'probe-fail')) {
            this.skip()
        }
        assert.strict.deepEqual([r.outcome, r.snapshot.cli], ['pass', 0])
    })

    it('預設RAM與CPU取樣皆回0~1之數值(門檻設為1使其不擋), 首次CPU取樣付約1秒', async function() {
        let events = []
        let r = await withOsLoad('real', () => cliSpawnGate({
            kind: 'opencode',
            spawnGate: { maxCli: false, ramUsedMax: 1, cpuMax: 1, state: createGateState(), onTrace: (e) => events.push(e) },
        }))
        if (events.some((e) => e.type === 'probe-fail' && e.reason === 'timeout')) {
            console.log('[略過] CPU／RAM取樣前提不成立: 逾8秒未回(本機負載)')
            this.skip()
        }
        let okRatio = (v) => typeof v === 'number' && v >= 0 && v <= 1
        assert.strict.deepEqual([r.outcome, okRatio(r.snapshot.ram), okRatio(r.snapshot.cpu)], ['pass', true, true])
    })
})
