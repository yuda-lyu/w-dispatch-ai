//探針: 對「原型鏈走不到盡頭」之Proxy呼叫snapChain與runExecCli, 回報結果(unit-ownObj之O9組用)
//
//須另起子行程: 修正前snapChain之走訪迴圈不止(同步迴圈, mocha之逾時攔不住), 由呼叫端以spawnSync之timeout終止本行程而現形
//
//用法: node probeSnapChainForTest.mjs <形狀> <函數>
//  形狀 self(getPrototypeOf陷阱回自身)、pair(兩個Proxy互指)、fresh(每次回新Proxy)
//  函數 snapChain、runExecCli
//輸出(stdout一行JSON): snapChain為{ threw, message }或{ threw: false, keys }; runExecCli為{ ok, errorType, error }
import { snapChain } from '../../src/ownObj.mjs'
import runExecCli from '../../src/runExecCli.mjs'


let shapes = {
    self: () => {
        let p
        p = new Proxy({ timeoutMs: 1000 }, { getPrototypeOf: () => p })
        return p
    },
    pair: () => {
        let a
        let b
        a = new Proxy({ timeoutMs: 1000 }, { getPrototypeOf: () => b })
        b = new Proxy({ cwd: '.' }, { getPrototypeOf: () => a })
        return a
    },
    fresh: () => {
        let h = { getPrototypeOf: () => new Proxy({}, h) }
        return new Proxy({ timeoutMs: 1000 }, h)
    },
}

let shape = process.argv[2]
let target = process.argv[3]
let v = shapes[shape]()
let out
if (target === 'snapChain') {
    try {
        out = { threw: false, keys: Object.keys(snapChain(v)) }
    }
    catch (err) {
        out = { threw: true, message: String(err.message) }
    }
}
else {
    let r = await runExecCli('no-such-exe-da1221b', [], v)
    out = { ok: r.ok, errorType: r.errorType, error: r.error }
}
process.stdout.write(JSON.stringify(out))
