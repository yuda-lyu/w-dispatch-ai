// netGuardForTest.mjs — 測試期間之外連守門: 本測試行程只准連迴環位址與具名管道; 其餘連線不解析、不送出(直接以錯誤結束),
//   記下當時之測試名, 並於該測試檔收尾時使其失敗。
//
// 用法(test/下每個*.test.mjs之頂層; 由unit-netGuard.test.mjs盤點):
//   import netGuard from './tools/netGuardForTest.mjs'
//   netGuard()                              //一般測試檔
//   netGuard({ allow: ['opencode.ai'] })    //本檔另准列名之主機(僅供明示開啟之連網守門)
//
// 攔截點為net.Socket.prototype.connect(net、tls、http、https與全域fetch皆經此)。
// 範圍與盲點: ①只管本mocha行程(含平行worker), 不管子行程——起真實CLI之測試須自行守(api-opencodeOutputCap以記錄用代理);
//   ②不攔直接呼叫dns.lookup與UDP; ③以globalThis.fetch替身之測試不會走到連線(本就不外連)。

import net from 'node:net'
import assert from 'assert'


let violations = [] //{ target, test }
let allowed = new Map() //主機名→開放中之測試檔數
let current = ''


let isLoopback = (host) => {
    let h = String(host).toLowerCase().replace(/^\[|\]$/g, '')
    return h === 'localhost' || h === '::1' || h === '0.0.0.0' || h === '::' || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) || /^::ffff:127\./.test(h)
}


//由connect之各種呼叫形式取目標; 具名管道(path)回null
let targetOf = (args) => {
    let a = Array.isArray(args[0]) ? args[0][0] : args[0]
    if (a !== null && typeof a === 'object') {
        return a.path ? null : { host: a.host || 'localhost', port: a.port }
    }
    if (typeof a === 'string' && !/^\d+$/.test(a)) {
        return null //connect(path)
    }
    return { host: typeof args[1] === 'string' ? args[1] : 'localhost', port: a }
}


let orgConnect = net.Socket.prototype.connect
net.Socket.prototype.connect = function netGuardConnect(...args) {
    let t = targetOf(args)
    if (t !== null && !isLoopback(t.host) && !allowed.has(String(t.host).toLowerCase())) {
        let target = `${t.host}:${t.port}`
        violations.push({ target, test: current })
        let err = new Error(`netGuard: blocked non-loopback connection to ${target}`)
        err.code = 'ENETGUARD'
        process.nextTick(() => this.destroy(err))
        return this
    }
    return orgConnect.apply(this, args)
}


//取出並清空已記錄之違規(供守門本身之測試)
export function takeViolations() {
    return violations.splice(0)
}


//於呼叫端測試檔掛根層鉤子
export default function netGuard(opt = {}) {
    let hosts = Array.isArray(opt.allow) ? opt.allow.map((h) => String(h).toLowerCase()) : []
    before(function netGuardOpen() {
        for (let h of hosts) {
            allowed.set(h, (allowed.get(h) || 0) + 1)
        }
    })
    beforeEach(function netGuardMark() {
        current = this.currentTest ? this.currentTest.fullTitle() : ''
    })
    after(function netGuardCheck() {
        for (let h of hosts) {
            let n = (allowed.get(h) || 0) - 1
            if (n > 0) {
                allowed.set(h, n)
            }
            else {
                allowed.delete(h)
            }
        }
        let v = takeViolations()
        current = ''
        assert.ok(v.length === 0, `netGuard: 本檔測試期間有非迴環連線(已攔下、未送出): ${JSON.stringify(v)}`)
    })
}
