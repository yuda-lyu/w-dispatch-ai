// netGuardForTest.mjs — 測試期間之外連、家目錄與整機負載讀數守門(單一定義):
//   ①外連: 本測試行程只准連迴環位址與具名管道; 其餘連線不解析、不送出(直接以錯誤結束), 記下當時之測試名, 並於該測試檔收尾時使其失敗。
//   ②家目錄: 匯入當下即把本行程之家目錄與設定目錄變數(HOME_KEYS)指到自建之空夾; 參數寫錯或變異使選項失效時, 落到的是空夾, 而非本機之真實憑證。
//   ③整機負載: 匯入當下即把os.cpus、os.freemem換成固定讀數之替身(預設CPU 10%、RAM 30%已用、64核), 使以預設執行檔走到「負載高即等待」守門(cliSpawnGate)之案,
//     結果不隨跑測試當下之整機負載而變; 要測高負載者以withOsLoad({ cpu, ram }, fn)指定讀數, 不直接改寫os。
//
// 用法(test/下每個*.test.mjs之第一個import, 並於頂層呼叫; 由unit-netGuard.test.mjs盤點):
//   import netGuard from './tools/netGuardForTest.mjs'
//   netGuard()                              //一般測試檔
//   netGuard({ allow: ['opencode.ai'] })    //本檔另准列名之主機(僅供明示開啟之連網守門)
// 臨時探測腳本(非mocha)亦須以本檔為第一個import: 匯入即生效(①之攔截與②), 不必呼叫netGuard()。
//
// 攔截點為net.Socket.prototype.connect(net、tls、http、https與全域fetch皆經此)。
// 範圍與盲點: ①只管本mocha行程(含平行worker), 不管子行程——起真實CLI之測試須自行守(api-opencodeOutputCap以記錄用代理);
//   ②不攔直接呼叫dns.lookup與UDP; ③以globalThis.fetch替身之測試不會走到連線(本就不外連);
//   ④家目錄之隔離由子行程承接(承接process.env者), 但以opt明給真實路徑、或自組不含上述變數之env給子行程者不在此列;
//   ⑤整機負載之替身只及本行程, 且只對「呼叫當下才讀os.cpus、os.freemem」者有效(cliSpawnGate即是); os.totalmem照舊。
// 為何隔離家目錄(2026-12-23事故): 測試把設定物件誤放在額度讀者之第一引數, 假家目錄因而失效, 讀者讀到本機之真實憑證檔。
// 為何固定整機負載(2026-12-23全套實例): 同機多個套件同時測試而CPU逾90%時, 不給opt而直接呼叫dispatchOpencode之案於守門等待(預設上限10分鐘)而逾時。
//   替身放在守門而非各案: 守門之CPU取樣器為模組層狀態、首次使用時即記下當時之os.cpus, 平行之worker又逐檔重用同一模組, 只在個別檔替換會因檔案先後而失效。

import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'assert'
import { fileURLToPath } from 'node:url'


let violations = [] //{ target, test }
let allowed = new Map() //主機名→開放中之測試檔數
let current = ''
let currentFile = ''


//HOME_KEYS, 家目錄與設定目錄變數→空夾內之子夾名(各自分開, 供辨認走到哪一個); 於匯入時即設, 先於被測模組之載入
let HOME_KEYS = {
    HOME: 'home',
    USERPROFILE: 'home',
    CODEX_HOME: 'codex',
    CLAUDE_CONFIG_DIR: 'claude',
    XDG_CONFIG_HOME: 'xdg-config',
    XDG_DATA_HOME: 'xdg-data',
    APPDATA: 'appdata',
    LOCALAPPDATA: 'localappdata',
}
let FD_GUARD_HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '_tmp', `guard-home-${process.pid}`)
for (let [k, sub] of Object.entries(HOME_KEYS)) {
    fs.mkdirSync(path.join(FD_GUARD_HOME, sub), { recursive: true })
    process.env[k] = path.join(FD_GUARD_HOME, sub)
}
process.on('exit', () => {
    try {
        fs.rmSync(FD_GUARD_HOME, { recursive: true, force: true })
        fs.rmdirSync(path.dirname(FD_GUARD_HOME)) //_tmp內尚有他檔時不刪
    }
    catch {}
})


//OS_LOAD_DEFAULT, 替身之預設讀數(比例0~1); 核心數取64: 預設maxCli為核心數-1, 本機恰有數個opencode在執行時亦不致被行程數擋下
let OS_LOAD_DEFAULT = { cpu: 0.1, ram: 0.3 }
let OS_CORES = 64
let osLoad = { ...OS_LOAD_DEFAULT }
let osTimes = { busy: 0, idle: 0 } //各核心之累計時間: 每次讀取依當下之osLoad.cpu遞增, 相鄰兩次讀取之差值即為該使用率
let osReal = { cpus: os.cpus, freemem: os.freemem }
let osStub = {
    cpus: () => {
        osTimes.busy += osLoad.cpu * 1000
        osTimes.idle += (1 - osLoad.cpu) * 1000
        return Array.from({ length: OS_CORES }, () => ({ model: 'stub', speed: 0, times: { user: osTimes.busy, nice: 0, sys: 0, idle: osTimes.idle, irq: 0 } }))
    },
    freemem: () => {
        //盤點用: 設WDA_OSLOAD_TRACE=<檔>時記下「讀整機RAM」(守門預設取樣之第一項)發生於哪一檔哪一案
        if (process.env.WDA_OSLOAD_TRACE) {
            fs.appendFileSync(process.env.WDA_OSLOAD_TRACE, `${currentFile}\t${current}\n`)
        }
        return os.totalmem() * (1 - osLoad.ram)
    },
}
Object.assign(os, osStub)


//以指定之整機負載讀數執行fn(可為async), 結束即回復預設; fn收到set({ cpu, ram })供中途改變讀數。load為'real'者執行期間改讀本機實況(僅供驗預設取樣本身之api案)
export async function withOsLoad(load, fn) {
    let set = (o) => Object.assign(osLoad, o)
    if (load === 'real') {
        Object.assign(os, osReal)
    }
    else {
        set(load)
    }
    try {
        return await fn(set)
    }
    finally {
        set(OS_LOAD_DEFAULT)
        Object.assign(os, osStub)
    }
}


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
        currentFile = path.basename(this.currentTest?.file || '')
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


export { HOME_KEYS, FD_GUARD_HOME }
