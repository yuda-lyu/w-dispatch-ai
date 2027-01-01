import './netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import runExecCli from '../../src/runExecCli.mjs'
import cliSpawnGate, { createGateState } from '../../src/cliSpawnGate.mjs'
import { removeNewCodexRefs } from '../../src/cleanCodexRefs.mjs'
import dispatchCodex from '../../src/dispatchCodex.mjs'
import dispatchAntigravity from '../../src/dispatchAntigravity.mjs'
import dispatchOpencode from '../../src/dispatchOpencode.mjs'
import dispatchAiFallback from '../../src/dispatchAiFallback.mjs'
import createAiCaller from '../../src/createAiCaller.mjs'
import dispatchAiWkf from '../../src/dispatchAiWkf.mjs'
import runFanout from '../../src/wkf/runFanout.mjs'
import runRolePipeline from '../../src/wkf/runRolePipeline.mjs'
import runFanoutPipeline from '../../src/wkf/runFanoutPipeline.mjs'
import createFileStore from '../../src/wkf/createFileStore.mjs'
import createUsageCounter from '../../src/wkf/createUsageCounter.mjs'
import getQuotaCodex from '../../src/quota/getQuotaCodex.mjs'
import getQuotaAntigravity from '../../src/quota/getQuotaAntigravity.mjs'


// latePathProbeForTest.mjs — unit-latePath.test.mjs、unit-latePathFlow.test.mjs用之子行程(由latePathWorldForTest.mjs起): 於甲夾呼叫各入口後立即切換到乙夾, 印出各入口實際使用之路徑(JSON)
//
// 切換工作目錄影響整個行程, 故只在本子行程內做。用法: node latePathProbeForTest.mjs <甲夾> <乙夾> <假CLI執行檔> <一律失敗之執行檔> <假agy執行檔> <情境名,…>
// 每個情境開始前回到甲夾; 情境拋錯者記為{ threw: 訊息 }。假CLI為回聲腳本(createFakeCli預設者), 其stdout含子行程之工作目錄與參數; 假agy另對--version回版本號。


let [dirA, dirB, exe, exeFail, exeAgy, names] = process.argv.slice(2)

//goB, 呼叫已送出(函數已同步返回promise)後切到乙夾, 再等結果
let goB = async (p) => {
    process.chdir(dirB)
    return p
}

let echoOf = (r) => JSON.parse(r.stdout)
let gate = (more = {}) => ({ maxCli: 50, countCli: async () => 0, ramUsedMax: false, cpuMax: false, minGapMs: false, ticketDir: 'tick', state: createGateState(), ...more })
let tickets = (d) => (fs.existsSync(path.join(d, 'tick')) ? fs.readdirSync(path.join(d, 'tick')).length : 0)
let oc = (more = {}) => ({ kind: 'opencode', exe, stopOnLimit: false, opencodeLog: false, ...more })
let jsonOk = ['--fake-exit=0']
let plain = { spawnGate: false, rawText: true }
let lastOf = (f) => JSON.parse(fs.readFileSync(path.join(path.dirname(f), 'last-report.json'), 'utf8'))
let cwdOf = (r) => echoOf({ stdout: typeof r.json === 'string' ? r.json : r.stdout }).cwd

let SCENARIOS = {

    runExecCli: async () => echoOf(await goB(runExecCli(exe, ['--fake-exit=0'], { cwd: 'w', timeoutMs: 20000 }))).cwd,

    runExecCliNoCwd: async () => echoOf(await goB(runExecCli(exe, ['--fake-exit=0'], { timeoutMs: 20000 }))).cwd,

    //重試: 第一次失敗後才切換
    runExecCliRetry: async () => {
        let p = runExecCli(exe, ['--fake-exit=1', '--fake-sleep=50'], { cwd: 'w', timeoutMs: 20000, maxRetries: 1, retryDelayMs: 5, validate: 'nonempty', reshapeResult: (r) => ({ ...r, stdout: r.stdout.slice(0, 400) }) })
        let r = await goB(p)
        return { attempts: r.attempts, cwd: lastOf(exe).cwd }
    },

    ticketDir: async () => {
        let r = await goB(runExecCli(exe, [], { cwd: 'w', timeoutMs: 20000, spawnGateKind: 'opencode', spawnGate: gate() }))
        return { ok: r.ok, A: tickets(dirA), B: tickets(dirB) }
    },

    //直接呼叫守門: ticketDir於解析設定當時定案
    ticketDirGate: async () => {
        fs.rmSync(path.join(dirA, 'tick'), { recursive: true, force: true })
        let r = await goB(cliSpawnGate({ kind: 'opencode', spawnGate: gate() }))
        return { outcome: r.outcome, A: tickets(dirA), B: tickets(dirB) }
    },

    removeNewCodexRefs: async () => goB(removeNewCodexRefs('repo', new Set())),

    dispatchCodex: async () => {
        let r = await goB(dispatchCodex('abc', { exe, cwd: 'repo2', timeoutMs: 20000 }))
        return { cwd: echoOf(r).cwd }
    },

    dispatchCodexNoCwd: async () => echoOf(await goB(dispatchCodex('abc', { exe, timeoutMs: 20000 }))).cwd,

    dispatchAntigravity: async () => {
        let r = await goB(dispatchAntigravity('abc', { exe: exeAgy, cwd: 'w', promptVia: 'stdin', timeoutMs: 20000 }))
        let e = lastOf(exeAgy)
        return { ran: r.attempts, cwd: e.cwd, addDir: e.args[e.args.indexOf('--add-dir') + 1] }
    },

    //絕對路徑(以正斜線給): 引數原樣
    dispatchAntigravityAbs: async () => {
        let r = await goB(dispatchAntigravity('abc', { exe, cwd: `${dirA.replaceAll('\\', '/')}/w`, promptVia: 'argv', timeoutMs: 20000 }))
        let e = echoOf(r)
        return { cwd: e.cwd, addDir: e.args[e.args.indexOf('--add-dir') + 1] }
    },

    opencodeLog: async () => {
        let r = await goB(dispatchOpencode('abc', { exe: exeFail, model: 'opencode-go/m', opencodeLog: 'oc.log', cwd: 'w', stopOnLimit: false, spawnGate: false, timeoutMs: 20000 }))
        return r.errorDetail.upstream
    },

    dispatchOpencodePwd: async () => {
        let e = echoOf(await goB(dispatchOpencode('abc', { exe, cwd: 'w', opencodeLog: false, spawnGate: gate(), timeoutMs: 20000 })))
        return { cwd: e.cwd, pwd: e.env.PWD }
    },

    //第2個條目於第1個失敗之後才起: 條目自帶、呼叫層共用、皆未給
    fallbackEntry: async () => echoOf(await goB(dispatchAiFallback('abc', { spawnGate: false, providers: [oc({ id: 'a', exe: exeFail }), oc({ id: 'b', cwd: 'w' })] }))).cwd,
    fallbackShared: async () => echoOf(await goB(dispatchAiFallback('abc', { spawnGate: false, cwd: 'w', providers: [oc({ id: 'a', exe: exeFail }), oc({ id: 'b' })] }))).cwd,
    fallbackNoCwd: async () => echoOf(await goB(dispatchAiFallback('abc', { spawnGate: false, providers: [oc({ id: 'a', exe: exeFail }), oc({ id: 'b' })] }))).cwd,

    //建構於甲夾、呼叫時已在乙夾: 建構設定與條目自帶之相對路徑以甲夾為準; 皆未給者為呼叫當時之工作目錄(乙夾)
    createAiCaller: async () => {
        let shared = createAiCaller({ catalogue: [], extraProviders: [oc({ id: 'x' })], env: {}, spawnGate: false, cwd: 'w' })
        let entry = createAiCaller({ catalogue: [], extraProviders: [oc({ id: 'x', cwd: 'w' })], env: {}, spawnGate: false })
        let none = createAiCaller({ catalogue: [], extraProviders: [oc({ id: 'x' })], env: {}, spawnGate: false })
        process.chdir(dirB)
        return [cwdOf(await shared.callAI('abc')), cwdOf(await entry.callAI('abc')), cwdOf(await none.callAI('abc'))]
    },
    dispatchAiWkf: async () => {
        let shared = dispatchAiWkf({ providers: { x: oc() }, defaults: { ...plain, cwd: 'w' } })
        let entry = dispatchAiWkf({ providers: { x: oc({ cwd: 'w' }) }, defaults: plain })
        let none = dispatchAiWkf({ providers: { x: oc() }, defaults: plain })
        process.chdir(dirB)
        return [cwdOf(await shared.callAi('abc', { spec: { use: 'x' } })), cwdOf(await entry.callAi('abc', { spec: { use: 'x' } })), cwdOf(await none.callAi('abc', { spec: { use: 'x' } })), cwdOf(await none.callAi('abc', { spec: { use: 'x' }, cwd: 'w' }))]
    },

    //工作流之後段在前段完成之後才起
    runFanout: async () => {
        let r = await goB(runFanout({ providers: { x: oc() }, task: 't', agents: [{ use: 'x', cwd: 'w' }, { use: 'x' }], integrate: { use: 'x', prompt: () => 'p', cwd: 'w' }, callOpt: plain }))
        return { agents: r.agents.map(cwdOf), integrate: cwdOf(r.integrateDetail) }
    },
    runRolePipeline: async () => {
        let r = await goB(runRolePipeline({ providers: { x: oc() }, input: 'i', stages: [{ id: 's1', use: 'x', prompt: () => 'p', extraArgs: jsonOk }, { id: 's2', use: 'x', prompt: () => 'p', cwd: 'w' }, { id: 's3', use: 'x', prompt: () => 'p' }], callOpt: plain }))
        return ['s1', 's2', 's3'].map((k) => cwdOf(r.stages[k]))
    },
    runFanoutPipeline: async () => {
        let r = await goB(runFanoutPipeline({ providers: { x: oc() }, task: 't', agents: [{ use: 'x' }], stages: [{ id: 's1', use: 'x', prompt: () => 'p', cwd: 'w' }, { id: 's2', use: 'x', prompt: () => 'p' }], callOpt: plain }))
        return ['s1', 's2'].map((k) => cwdOf(r.B.stages[k]))
    },

    createFileStore: async () => {
        let s = createFileStore({ file: 'state.json', ownKeys: ['at', 'keep'] })
        process.chdir(dirB)
        let got = s.get()
        got.cursors = { a: 2 }
        s.set(got)
        return { file: s.file, from: got.from }
    },
    createUsageCounter: async () => {
        let c = createUsageCounter({ dir: '.', name: 'usage.json', getDate: () => '2027-01-01' })
        process.chdir(dirB)
        c.bump('k', 3)
        return { file: c.file, today: c.today() }
    },

    getQuotaCodex: async () => {
        let r = await goB(getQuotaCodex('', { exe: exeFail, codexHome: 'ch', env: {}, timeoutMs: 20000 }))
        return r.errorType
    },
    getQuotaCodexMsg: async () => {
        let r = await goB(getQuotaCodex('', { exe: exeFail, codexHome: 'none', env: {}, timeoutMs: 20000 }))
        return { errorType: r.errorType, raw: r.error.includes(`(${path.join('none', 'auth.json')})`) }
    },
    getQuotaAntigravity: async () => {
        await goB(getQuotaAntigravity('', { exe: exeAgy, cwd: 'w', timeoutMs: 20000 }))
        return lastOf(exeAgy).cwd
    },
}


let out = {}
for (let name of names.split(',')) {
    process.chdir(dirA)
    try {
        out[name] = await SCENARIOS[name]()
    }
    catch (err) {
        out[name] = { threw: String(err && err.stack) }
    }
}
process.stdout.write(JSON.stringify(out))
