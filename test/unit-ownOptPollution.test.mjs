import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createRequire } from 'module'
import execCli from 'wsemi/src/execCli.mjs'
import runExecCli from '../src/runExecCli.mjs'
import logAiOutcome, { createAiEventLogger, resetLedgerNotice } from '../src/wkf/logAiOutcome.mjs'
import { coolEntry, coolingOf } from '../src/cooling.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-ownOptPollution.test.mjs — 內部交接選項物件於Object.prototype被污染時不得讀到繼承鍵(排程第1159項; 帳本R-OWNOPT-1之2026-12-14延伸[dai1158]; dspec〈輸入參數之檢測機制〉V4、V11、O1)
//
// 規格句(每案註解標明):
//   P1 內部交接點(runExecCli、logAiOutcome、createAiEventLogger、coolEntry、coolingOf、與經其交給wsemi execCli之設定物件)只讀自有屬性:
//      Object.prototype上之同名鍵(validate、env、cwd、input、timeoutMs、onTrace、tag、log、reason、now……)被污染時, 呼叫結果與未污染時相同。
//   P2 鑑別力(前提): 同樣之鍵若為「自有」鍵則結果不同——污染案才證明了「被讀到」會改變行為。
//   P3 getter型之自有鍵只被讀一次(每鍵一次快照)。
//   P4 wsemi execCli(1.9.114起)以getOptReader只讀opt之自有屬性: 未給之鍵不讀到被污染之Object.prototype(行為案), 且EXEC_CLI_READ_KEYS皆仍為execCli讀取之鍵(原始碼核對; wsemi改回逐鍵get讀取或移除鍵時紅燈)。
//   P5 污染於finally還原並回驗(afterEach再補一道), 污染期間只呼叫單一入口。
//
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔(echo args、stdin、env、cwd), 守門內含netGuard; PATH換為移除真CLI者。


let HERE = path.dirname(fileURLToPath(import.meta.url))
let TEST_DIR = HERE
let require = createRequire(import.meta.url)


describe('內部交接選項物件: 原型污染不得被讀到(排程第1159項; 帳本R-OWNOPT-1)', function() {

    let fake = null
    let fakeChunks = null //分三段(間隔60毫秒)輸出stdout之假CLI: maxBuffer只在「後續片段」才截斷, 單一片段之假CLI無法顯示其作用
    let savedPath = null
    let CHUNKS_CODE = `
process.stdin.on('data', () => {})
process.stdin.on('end', () => {
    let n = 0
    let t = setInterval(() => {
        n++
        process.stdout.write('CHUNK-' + n + '-0123456789')
        if (n >= 3) {
            clearInterval(t)
            process.exit(0)
        }
    }, 60)
})
`

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
        fake = createFakeCli('fake-own-opt-pollution')
        fakeChunks = createFakeCli('fake-own-opt-pollution-chunks', CHUNKS_CODE)
    })

    after(function() {
        restorePolluted()
        if (savedPath !== null) {
            process.env.PATH = savedPath
        }
        if (fake) {
            fake.clean()
        }
        if (fakeChunks) {
            fakeChunks.clean()
        }
    })

    afterEach(function() {
        restorePolluted() //測試中途失敗時之保險(withPolluted已於finally還原)
    })

    //summarizeExec, 呼叫runExecCli一次並取可比對之摘要(結果關鍵欄位與假CLI回聲之env、cwd、stdin)
    let summarizeExec = async (args, opt, exe = null) => {
        let r = await runExecCli(exe === null ? fake.exe : exe, args, opt)
        let rep = fake.lastReport()
        let j = null
        try {
            j = JSON.parse(r.stdout)
        }
        catch {}
        return {
            ok: r.ok,
            errorType: r.errorType || '',
            error: String(r.error || ''),
            attempts: r.attempts,
            stdoutLen: String(r.stdout === undefined ? '' : r.stdout).length,
            truncated: r.truncated === true,
            stderr: String(r.stderr === undefined ? '' : r.stderr),
            detail: String(r.errorDetail === undefined ? '' : (typeof r.errorDetail === 'string' ? r.errorDetail : JSON.stringify(r.errorDetail))),
            echoEnv: j ? j.env.FAKE_ENV : null,
            echoCwd: j ? j.cwd : null,
            echoStdin: j ? j.stdin : null,
            repEnv: rep ? rep.env.FAKE_ENV : null,
        }
    }

    //---------- P1~P2: runExecCli逐鍵 ----------
    describe('runExecCli: 呼叫端未給之鍵不讀Object.prototype(P1)', function() {

        let calls = []
        let rec = (tag) => () => {
            calls.push(tag)
        }
        beforeEach(function() {
            calls.length = 0
        })

        //args: 假CLI之引數(失敗路徑用--fake-exit); own: 同樣之鍵給為自有鍵(P2鑑別力); polluted: 污染之鍵值; probe: 另取之觀察(回傳值納入摘要)
        let cases = () => [
            { name: 'validate', own: { validate: () => false }, polluted: { validate: () => false } },
            { name: 'env', own: { env: { FAKE_ENV: 'POLLUTED' } }, polluted: { env: { FAKE_ENV: 'POLLUTED' } } },
            { name: 'cwd', own: { cwd: TEST_DIR }, polluted: { cwd: TEST_DIR } },
            { name: 'input', own: { input: 'POLLUTED-STDIN' }, polluted: { input: 'POLLUTED-STDIN' } },
            { name: 'maxBuffer', useChunks: true, own: { maxBuffer: 5 }, polluted: { maxBuffer: 5 } },
            { name: 'onStdout', own: { onStdout: rec('onStdout') }, polluted: { onStdout: rec('onStdout') }, probe: () => calls.length },
            { name: 'onStderr', args: ['hello', '--fake-stderr=ERR-TEXT'], own: { onStderr: rec('onStderr') }, polluted: { onStderr: rec('onStderr') }, probe: () => calls.length },
            { name: 'onTrace', own: { onTrace: rec('onTrace') }, polluted: { onTrace: rec('onTrace') }, probe: () => calls.length },
            { name: 'timeoutMs', own: { timeoutMs: 1 }, polluted: { timeoutMs: 1 } },
            { name: 'maxRetries+retryDelayMs', args: ['hello', '--fake-exit=3'], own: { maxRetries: 2, retryDelayMs: 1 }, polluted: { maxRetries: 2, retryDelayMs: 1 } },
            { name: 'diagSecrets', args: ['hello', '--fake-exit=3', '--fake-stderr=LEAK-SECRET-XYZ'], own: { diagSecrets: ['LEAK-SECRET-XYZ'] }, polluted: { diagSecrets: ['LEAK-SECRET-XYZ'] } },
            { name: 'reshapeResult', own: { reshapeResult: (r) => ({ ...r, ok: false, error: 'RESHAPED' }) }, polluted: { reshapeResult: (r) => ({ ...r, ok: false, error: 'RESHAPED' }) } },
        ]

        let names = ['validate', 'env', 'cwd', 'input', 'maxBuffer', 'onStdout', 'onStderr', 'onTrace', 'timeoutMs', 'maxRetries+retryDelayMs', 'diagSecrets', 'reshapeResult']

        it('盤點: 案例清單即上列全部', function() {
            assert.strict.deepEqual(cases().map((c) => c.name), names)
        })

        for (let name of names) {
            it(`${name}: 污染之同名鍵不被讀到(結果與未污染相同); 前提: 同鍵為自有鍵則結果不同`, async function() {
                let c = cases().find((x) => x.name === name)
                let args = c.args || ['hello']
                let probe = c.probe || (() => null)
                let base = name === 'timeoutMs' ? {} : { timeoutMs: 20000 } //timeoutMs案以「未給(用預設)」為基準, 其餘案給20000使逾時不干擾
                let exe = c.useChunks === true ? fakeChunks.exe : null
                calls.length = 0
                let clean = { ...(await summarizeExec(args, { ...base }, exe)), probe: probe() }
                calls.length = 0
                let own = { ...(await summarizeExec(args, { ...base, ...c.own }, exe)), probe: probe() }
                assert.notDeepStrictEqual(own, clean, `${name}: 前提不成立(此鍵為自有鍵時結果應與未給不同, 否則污染案無鑑別力)`)
                calls.length = 0
                let polluted = await withPolluted(c.polluted, async () => ({ ...(await summarizeExec(args, { ...base }, exe)), probe: probe() }))
                assert.strict.deepEqual(polluted, clean, `${name}: 污染之鍵被讀到`)
            })
        }

        it('污染全部鍵同時: 結果與未污染相同', async function() {
            let clean = await summarizeExec(['hello'], { timeoutMs: 20000 })
            let all = {}
            for (let c of cases()) {
                if (c.name === 'maxRetries+retryDelayMs' || c.name === 'diagSecrets') {
                    continue
                }
                Object.assign(all, c.polluted)
            }
            let polluted = await withPolluted(all, () => summarizeExec(['hello'], { timeoutMs: 20000 }))
            assert.strict.deepEqual(polluted, clean)
            assert.strict.equal(calls.length, 0, '污染之回呼被呼叫')
        })

        //P3: opt以getter給之自有鍵只被讀一次(快照)
        it('opt之自有鍵為getter: 每鍵只讀一次(P3)', async function() {
            let n = { validate: 0, env: 0, cwd: 0, input: 0, onTrace: 0 }
            let o = { timeoutMs: 20000 }
            let vals = { validate: () => true, env: { FAKE_ENV: 'G' }, cwd: TEST_DIR, input: 'G-IN', onTrace: () => {} }
            for (let k of Object.keys(n)) {
                Object.defineProperty(o, k, {
                    get() {
                        n[k]++
                        return vals[k]
                    },
                    enumerable: true,
                    configurable: true,
                })
            }
            let r = await summarizeExec(['hello'], o)
            assert.strict.equal(r.ok, true)
            assert.strict.equal(r.echoEnv, 'G')
            assert.strict.equal(r.echoStdin, 'G-IN')
            assert.strict.deepEqual(n, { validate: 1, env: 1, cwd: 1, input: 1, onTrace: 1 })
        })

        //自訂原型(Object.create(自訂原型))之直接呼叫: 沿鏈取至Object.prototype之前(unit-runExecCliRetrySeam S1釘住; 污染之Object.prototype仍不被讀到)
        it('opt為Object.create(自訂原型): 自訂原型之鍵採用、Object.prototype之污染不採用', async function() {
            let mk = () => Object.assign(Object.create({ env: { FAKE_ENV: 'FROM-CUSTOM-PROTO' } }), { timeoutMs: 20000 })
            let clean = await summarizeExec(['hello'], mk())
            assert.strict.equal(clean.echoEnv, 'FROM-CUSTOM-PROTO')
            let polluted = await withPolluted({ validate: () => false, input: 'POLLUTED-STDIN' }, () => summarizeExec(['hello'], mk()))
            assert.strict.deepEqual(polluted, clean)
        })

    })

    //---------- logAiOutcome / createAiEventLogger ----------
    describe('logAiOutcome、createAiEventLogger: 設定物件與事件物件只讀自有屬性(P1)', function() {

        //sink, 記錄各等級輸出之記錄器(成員為自有函數)
        let mkSink = () => {
            let lines = []
            return { lines, info: (m) => lines.push(['info', String(m)]), warn: (m) => lines.push(['warn', String(m)]), error: (m) => lines.push(['error', String(m)]) }
        }
        let RESULT = { ok: true, providerId: 'agnes:agnes-3.0-flash', keyIndex: 1, tried: [{ providerId: 'agnes:agnes-3.0-flash', keyIndex: 0, outcome: 'next-key', errorType: 'http', error: 'HTTP 429', durationMs: 1200 }], providersSkipped: ['my:model（無金鑰）'], providersMissing: ['claude/x'] }

        it('logAiOutcome: 未給tag時污染之Object.prototype.tag不接在行首; 前提: 給tag為自有鍵則接在行首', async function() {
            let a = mkSink()
            logAiOutcome({ log: a, result: RESULT })
            let b = mkSink()
            logAiOutcome({ log: b, result: RESULT, tag: 'POLLUTED>' })
            assert.notDeepStrictEqual(b.lines, a.lines)
            assert.ok(b.lines.every((l) => l[1].startsWith('POLLUTED>')), 'premise: own tag prefixes every line')
            let c = mkSink()
            await withPolluted({ tag: 'POLLUTED>' }, () => logAiOutcome({ log: c, result: RESULT }))
            assert.strict.deepEqual(c.lines, a.lines)
            assert.ok(a.lines.length >= 4)
        })

        it('logAiOutcome: 未給log時污染之Object.prototype.log不被採用(記錄器缺即throw、污染之記錄器不被呼叫); 未給result時污染之result不被採用', async function() {
            let polluted = mkSink()
            let threw = false
            await withPolluted({ log: polluted }, () => {
                try {
                    logAiOutcome({ result: RESULT })
                }
                catch {
                    threw = true
                }
            })
            assert.ok(threw, '未給log應throw')
            assert.ok(polluted.lines.length === 0, '污染之記錄器被呼叫')
            let own = mkSink()
            await withPolluted({ result: RESULT }, () => logAiOutcome({ log: own }))
            assert.ok(own.lines.length === 0, '污染之result被採用')
        })

        it('logAiOutcome: opt之自有鍵為getter時每鍵只讀一次', function() {
            let n = { log: 0, result: 0, tag: 0 }
            let s = mkSink()
            let vals = { log: s, result: RESULT, tag: 'T>' }
            let o = {}
            for (let k of Object.keys(n)) {
                Object.defineProperty(o, k, {
                    get() {
                        n[k]++
                        return vals[k]
                    },
                    enumerable: true,
                    configurable: true,
                })
            }
            logAiOutcome(o)
            assert.strict.deepEqual(n, { log: 1, result: 1, tag: 1 })
            assert.ok(s.lines.length >= 4)
        })

        it('createAiEventLogger: 設定物件與事件物件未給之鍵不讀污染值(tag、providerId、error、cooldownMs、scope、keyIndex); 前提: 自有鍵則出現在行內', async function() {
            let EV = { type: 'cooled' } //缺providerId、error、cooldownMs、scope、keyIndex
            let evOwn = { type: 'cooled', providerId: 'POLLUTED-ID', error: 'POLLUTED-ERR', cooldownMs: 600000, scope: 'key', keyIndex: 2 }
            let a = mkSink()
            createAiEventLogger({ log: a })(EV)
            let own = mkSink()
            createAiEventLogger({ log: own, tag: 'POLLUTED>' })(evOwn)
            let polluteProps = { tag: 'POLLUTED>', providerId: 'POLLUTED-ID', error: 'POLLUTED-ERR', cooldownMs: 600000, scope: 'key', keyIndex: 2 }
            assert.ok(own.lines.length === 1 && own.lines[0][1].includes('POLLUTED-ID') && own.lines[0][1].includes('POLLUTED-ERR') && own.lines[0][1].startsWith('POLLUTED>'), 'premise: own values appear')
            let c = mkSink()
            await withPolluted(polluteProps, () => createAiEventLogger({ log: c })(EV))
            assert.strict.deepEqual(c.lines, a.lines)
            assert.ok(a.lines.length === 1 && !a.lines[0][1].includes('POLLUTED'))
        })

        it('createAiEventLogger: quota-skip(ledger)與quota-ledger-void事件缺until、reason、accountFrom、accountTo時不讀污染值', async function() {
            let pollute = { until: 999, reason: 'account-changed', accountFrom: 'POLLUTED-FROM', accountTo: 'POLLUTED-TO', source: 'ledger' }
            let evs = [{ type: 'quota-ledger-void' }, { type: 'quota-skip', providerId: 'p:x' }, { type: 'quota-skip', source: 'ledger', providerId: 'p:y' }]
            resetLedgerNotice()
            let a = mkSink()
            let la = createAiEventLogger({ log: a })
            for (let ev of evs) {
                la(ev)
            }
            resetLedgerNotice()
            let c = mkSink()
            await withPolluted(pollute, () => {
                let lc = createAiEventLogger({ log: c })
                for (let ev of evs) {
                    lc(ev)
                }
            })
            assert.strict.deepEqual(c.lines, a.lines)
            assert.ok(!c.lines.some((l) => l[1].includes('POLLUTED')))
            resetLedgerNotice()
        })

    })

    //---------- coolEntry / coolingOf ----------
    describe('coolEntry、coolingOf: opt只讀自有屬性(P1)', function() {

        let mkState = () => ({ cursors: {}, cooling: {} })

        it('coolEntry: 未給reason、now、cooldownGrowth、cooldownMaxMs時不讀污染值; 前提: 為自有鍵則結果不同', async function() {
            let base = { cooldownMs: 900000 }
            let pol = { reason: 'quota', cooldownGrowth: 4, cooldownMaxMs: 1000000 }

            //視窗外連續兩次觸發(now自有以固定時間): reason為'quota'(固定視窗原因)時n不增、為預設'timeout'時n增為2; cooldownGrowth、cooldownMaxMs影響有效視窗
            let seq = (extra) => {
                let s = mkState()
                let a = coolEntry(s, 'a', { ...base, ...extra, now: 1000 })
                let b = coolEntry(s, 'a', { ...base, ...extra, now: 1000 + 900001 })
                return [a, b]
            }
            let clean = seq({})
            let own = seq(pol)
            assert.notDeepStrictEqual(own, clean, 'premise: own reason/cooldownGrowth/cooldownMaxMs change the result')
            let polluted = await withPolluted(pol, () => seq({}))
            assert.strict.deepEqual(polluted, clean)
            assert.strict.equal(polluted[1].reason, 'timeout')
            assert.strict.equal(polluted[1].n, 2)

            //污染之now: 未給now時以Date.now(), 不得為污染之7777; 前提: 自有now為7777則at為7777
            assert.strict.equal(coolEntry(mkState(), 'b', { ...base, now: 7777 }).at, 7777)
            let r = await withPolluted({ now: 7777 }, () => coolEntry(mkState(), 'b', base))
            assert.ok(r.at > 1e12, `at=${r.at}: 污染之now被採用`)
        })

        it('coolEntry: opt為null、undefined、原始值、類別實例、getter型: 無自有cooldownMs者throw; 類別實例只取自有屬性、getter只讀一次', function() {
            assert.throws(() => coolEntry(mkState(), 'a', null), /invalid opt\.cooldownMs/)
            assert.throws(() => coolEntry(mkState(), 'a', 'x'), /invalid opt\.cooldownMs/)
            class O {
                constructor() {
                    this.cooldownMs = 900000
                }

                get reason() {
                    return 'quota' //類別之原型存取器: 自有屬性快照不讀
                }
            }
            let r = coolEntry(mkState(), 'a', Object.assign(new O(), { now: 5000 }))
            assert.strict.equal(r.reason, 'timeout')
            assert.strict.equal(r.cooldownMs, 900000)
            let n = 0
            let o = { now: 5000 }
            Object.defineProperty(o, 'cooldownMs', {
                get() {
                    n++; return 900000
                },
                enumerable: true,
                configurable: true
            })
            coolEntry(mkState(), 'a', o)
            assert.strict.equal(n, 1)
        })

        it('coolingOf: 未給cooldownMs時污染之cooldownMs不使結果多出cooldownMs、until、cooling; 前提: 自有則多出', async function() {
            let st = { cooling: { a: { at: 1000, n: 2, reason: 'timeout' } } }
            let clean = coolingOf(st, 'a', { now: 2000 })
            assert.strict.deepEqual(Object.keys(clean).sort(), ['at', 'n', 'reason'])
            let own = coolingOf(st, 'a', { now: 2000, cooldownMs: 900000 })
            assert.ok('cooling' in own, 'premise')
            let polluted = await withPolluted({ cooldownMs: 900000, cooldownGrowth: 4 }, () => coolingOf(st, 'a', { now: 2000 }))
            assert.strict.deepEqual(polluted, clean)
        })

        it('coolingOf: 污染之now不被採用(未給now時以Date.now(), 遠晚於at者判不在視窗內); 前提: 自有now為1500則在視窗內', async function() {
            let st = { cooling: { a: { at: 1000, n: 1, reason: 'timeout' } } }
            let clean = coolingOf(st, 'a', { cooldownMs: 900000 })
            assert.strict.equal(clean.cooling, false)
            assert.strict.equal(coolingOf(st, 'a', { cooldownMs: 900000, now: 1500 }).cooling, true)
            let polluted = await withPolluted({ now: 1500 }, () => coolingOf(st, 'a', { cooldownMs: 900000 }))
            assert.strict.deepEqual(polluted, clean)
        })

    })

    //---------- P4: wsemi execCli讀鍵之盤點 ----------
    describe('wsemi execCli逐鍵讀取之鍵與本層宣告之清單一致(P4)', function() {

        //ownObj以動態匯入取得(修前樹無此模組時, 失敗只落在本組各案而非整檔載入失敗)
        let ownObj = null
        before(async function() {
            ownObj = await import('../src/ownObj.mjs')
        })

        it('execCli以getOptReader只讀opt之自有屬性, 其業務鍵清單涵蓋EXEC_CLI_READ_KEYS(wsemi改回逐鍵get讀取或移除鍵時此案紅燈)', function() {
            let fp = path.join(path.dirname(require.resolve('wsemi/package.json')), 'src', 'execCli.mjs')
            let src = fs.readFileSync(fp, 'utf8')
            let m0 = src.match(/getOptReader\('wsemi execCli', opt, \{ keys: \[([^\]]+)\] \}\)/) //2026-12-15 lh1252: wsemi 1.9.114起之讀法(原為get(onceOpt, 鍵))
            let got = new Set(m0 === null ? [] : [...m0[1].matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]))
            assert.ok(got.size >= 9, `掃描範圍壞了(只掃到${got.size}個鍵): ${[...got].join(',')}`) //已知正例: cwd、input、env、validate、onStdout、onStderr、timeoutMs、maxBuffer、exitGraceMs、stopRetryIf、beforeRetry
            assert.ok(!/\bget\(\w*[oO]pt\b/.test(src), 'execCli不得再以get逐鍵讀opt(會沿原型鏈)')
            for (let k of ['cwd', 'input', 'env', 'validate', 'onStdout', 'onStderr', 'timeoutMs', 'maxBuffer', 'exitGraceMs', 'stopRetryIf', 'beforeRetry']) {
                assert.ok(got.has(k), `掃描漏掉已知鍵${k}`)
            }
            for (let k of ownObj.EXEC_CLI_READ_KEYS) {
                assert.ok(got.has(k), `EXEC_CLI_READ_KEYS之${k}已非execCli讀取之鍵`)
            }
            for (let k of ['cwd', 'input', 'env', 'validate', 'onStdout', 'onStderr', 'maxBuffer', 'exitGraceMs', 'stopRetryIf', 'beforeRetry', 'onTrace']) {
                assert.ok(ownObj.EXEC_CLI_READ_KEYS.includes(k), `清單缺${k}`)
            }
        })

        it('execCli未給之鍵不讀到被污染之Object.prototype(不經execCliOpt之一般物件亦然); 前提: 同樣之鍵為自有鍵時結果為失敗', async function() {
            let args = ['-e', 'process.stdout.write(`a`); setTimeout(() => process.stdout.write(`b`), 60)']
            let bad = { validate: () => false, maxBuffer: 1, failOnTruncated: true }
            let own = await execCli(process.execPath, args, { timeoutMs: 30000, ...bad })
            assert.strict.deepEqual([own.ok, own.error], [false, 'OUTPUT_TRUNCATED'])
            let own2 = await execCli(process.execPath, args, { timeoutMs: 30000, validate: bad.validate })
            assert.strict.deepEqual([own2.ok, own2.error], [false, 'OUTPUT_VALIDATION_FAILED'])
            let r = await withPolluted(bad, () => execCli(process.execPath, args, { timeoutMs: 30000 }))
            assert.strict.deepEqual([r.ok, r.stdout], [true, 'ab'])
        })

        it('execCliOpt: 無原型、未給(含undefined)之讀取鍵為自有null、呼叫端給了者原樣、undefined不蓋前者', function() {
            let o = ownObj.execCliOpt({ timeoutMs: 1000, cwd: '/x' }, { cwd: undefined, env: { A: '1' } })
            assert.strict.equal(Object.getPrototypeOf(o), null)
            assert.strict.equal(o.cwd, '/x')
            assert.strict.deepEqual({ ...o.env }, { A: '1' })
            for (let k of ownObj.EXEC_CLI_READ_KEYS) {
                assert.ok(Object.prototype.hasOwnProperty.call(o, k), `${k}非自有鍵`)
            }
            assert.strict.equal(o.validate, null)
            assert.strict.equal(o.input, null)
        })

    })

    //---------- 公開入口經內部交接(轉接器 → runExecCli、遞補層 → 轉接器、工作流 → 遞補層)之端到端 ----------
    describe('公開入口之內部交接: 全部內部鍵被污染時結果不變(P1; 接線案不用替身, 走真實路徑至假CLI與fetch替身)', function() {

        let realFetch = null
        let fcalls = []
        let savedEnv = {}
        let HOME_FD = null
        let ENV_KEYS = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENCODE_GO_KEYS', 'AGNES_KEYS', 'CLAUDE_CODE_OAUTH_TOKEN']
        let ENV_HOME_KEYS = ['HOME', 'USERPROFILE', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME']
        let imports = null
        let calls = []
        let rec = (tag) => (...a) => {
            calls.push(tag)
        }

        before(async function() {
            HOME_FD = path.join(HERE, '_tmp', 'ownOptPollution-home')
            fs.mkdirSync(HOME_FD, { recursive: true })
            for (let k of [...ENV_KEYS, ...ENV_HOME_KEYS]) {
                savedEnv[k] = process.env[k] === undefined ? null : process.env[k]
            }
            for (let k of ENV_KEYS) {
                process.env[k] = ''
            }
            for (let k of ENV_HOME_KEYS) {
                process.env[k] = HOME_FD
            }
            realFetch = globalThis.fetch
            globalThis.fetch = async (url, init) => {
                fcalls.push({ url: String(url), headers: init && init.headers ? JSON.stringify(init.headers) : '', body: init && init.body ? String(init.body) : '' })
                return new Response(JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }], status: 'completed', answers: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } })
            }
            imports = {
                dispatchClaude: (await import('../src/dispatchClaude.mjs')).default,
                dispatchCodex: (await import('../src/dispatchCodex.mjs')).default,
                dispatchOpencode: (await import('../src/dispatchOpencode.mjs')).default,
                dispatchAntigravity: (await import('../src/dispatchAntigravity.mjs')).default,
                dispatchAi: (await import('../src/dispatchAi.mjs')).default,
                dispatchApiAnthropic: (await import('../src/dispatchApiAnthropic.mjs')).default,
                dispatchApiOpenaiCompat: (await import('../src/dispatchApiOpenaiCompat.mjs')).default,
                dispatchApiOpenaiResponses: (await import('../src/dispatchApiOpenaiResponses.mjs')).default,
                dispatchApiTypesafeSystemone: (await import('../src/dispatchApiTypesafeSystemone.mjs')).default,
                dispatchAiFallback: (await import('../src/dispatchAiFallback.mjs')).default,
                dispatchAiWkf: (await import('../src/dispatchAiWkf.mjs')).default,
                createAiCaller: (await import('../src/createAiCaller.mjs')).default,
            }
        })

        after(function() {
            restorePolluted()
            if (realFetch !== null) {
                globalThis.fetch = realFetch
            }
            for (let [k, v] of Object.entries(savedEnv)) {
                if (v === null) {
                    delete process.env[k]
                }
                else {
                    process.env[k] = v
                }
            }
            fs.rmSync(HOME_FD, { recursive: true, force: true })
            try {
                fs.rmdirSync(path.dirname(HOME_FD))
            }
            catch {}
        })

        //CLI類之污染鍵值(若被讀到會改變: 驗證結果、環境、工作目錄、stdin、逾時、重試、可執行檔、回呼、守門、結果重整)
        let cliPolluted = () => ({
            validate: () => false,
            env: { FAKE_ENV: 'POLLUTED' },
            cwd: TEST_DIR,
            input: 'POLLUTED-STDIN',
            timeoutMs: 1,
            maxRetries: 3,
            retryDelayMs: 1,
            exe: 'POLLUTED-EXE-NOT-EXIST',
            onTrace: rec('onTrace'),
            onStdout: rec('onStdout'),
            onStderr: rec('onStderr'),
            reshapeResult: (r) => ({ ...r, ok: false, error: 'RESHAPED' }),
            diagSecrets: ['abc'],
            spawnGate: { minGapMs: 1, maxCli: false, ramUsedMax: false, cpuMax: false, ticketDir: false, shouldStop: () => true },
            spawnGateKind: 'claude',
            spawnGateHints: { shouldStop: () => true },
            attemptHints: { deadlineAt: 1, minAttemptMs: 1 },
            budgetMs: 1,
            onEvent: rec('onEvent'),
            log: rec('log'),
            quotaGate: { rollingMax: 1, weeklyMax: 1, monthlyMax: 1 },
            store: { get: () => ({ cooling: { 'a:b': { at: Date.now(), n: 1, reason: 'timeout' } } }), set: rec('storeSet') },
            callOpt: { validate: () => false, timeoutMs: 1 },
            check: () => false,
            fallback: ['zz:none'],
            promptPrefix: 'POLLUTED-PREFIX:',
        })

        let summarize = async (call, proj) => {
            calls.length = 0
            fcalls.length = 0
            let out = null
            try {
                out = { ret: proj(await call()) }
            }
            catch (err) {
                out = { threw: String(err && err.message).slice(0, 100) }
            }
            let rep = fake.lastReport()
            return { out, repEnv: rep ? rep.env.FAKE_ENV : null, repStdin: rep ? rep.stdin : null, calls: [...calls], urls: fcalls.map((c) => c.url) }
        }
        let pr = (r) => ({ ok: r.ok, errorType: r.errorType || '', error: r.ok === true ? '' : String(r.error || '').slice(0, 60) })

        //cases: base為各入口之最小合法呼叫; own為「同為自有鍵時會改變結果」之鑑別鍵(validate恆使成功變驗證失敗)
        let cases = () => {
            let X = () => ({ exe: fake.exe, timeoutMs: 20000 })
            return [
                { name: 'dispatchClaude', call: (o) => imports.dispatchClaude('abc', { ...X(), ...o }), own: { validate: () => false } },
                { name: 'dispatchCodex', call: (o) => imports.dispatchCodex('abc', { ...X(), ...o }), own: { validate: () => false } },
                { name: 'dispatchOpencode', call: (o) => imports.dispatchOpencode('abc', { ...X(), ...o }), own: { validate: () => false } },
                { name: 'dispatchAntigravity', call: (o) => imports.dispatchAntigravity('abc', { ...X(), ...o }), own: { validate: () => false } },
                { name: 'dispatchAi(claude)', call: (o) => imports.dispatchAi('claude', 'abc', { ...X(), ...o }), own: { validate: () => false } },
                { name: 'dispatchAiFallback', call: (o) => imports.dispatchAiFallback('abc', { providers: [{ id: 'a:b', kind: 'claude', exe: fake.exe }], timeoutMs: 20000, spawnGate: false, ...o }), own: { validate: () => false } },
                { name: 'dispatchAiFallback(條目未給之鍵)', call: (o) => imports.dispatchAiFallback('abc', { providers: [{ id: 'a:b', kind: 'claude', exe: fake.exe, ...o }], timeoutMs: 20000, spawnGate: false }), own: { validate: () => false } },
                { name: 'dispatchAiWkf之callAi', call: (o) => imports.dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults: { timeoutMs: 20000 } }).callAi('abc', { spec: { use: 'p:one' }, ...o }), own: { validate: () => false } },
                { name: 'dispatchAiWkf之runFanout', call: (o) => imports.dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults: { timeoutMs: 20000 } }).runFanout({ task: 'abc', agents: [{ use: 'p:one' }], callOpt: { ...o } }), own: { validate: () => false } },
                { name: 'dispatchAiWkf之runRolePipeline', call: (o) => imports.dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults: { timeoutMs: 20000 } }).runRolePipeline({ input: 'abc', stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }], callOpt: { ...o } }), own: { validate: () => false } },
                { name: 'dispatchAiWkf之runFanoutPipeline', call: (o) => imports.dispatchAiWkf({ providers: { 'p:one': { kind: 'claude', exe: fake.exe } }, defaults: { timeoutMs: 20000 } }).runFanoutPipeline({ task: 'abc', agents: [{ use: 'p:one' }], stages: [{ id: 's1', use: 'p:one', prompt: () => 'abc' }], callOpt: { ...o } }), own: { validate: () => false } },
                { name: 'createAiCaller之callAI', call: (o) => imports.createAiCaller({ extraProviders: [{ id: 'ok:one', kind: 'claude', exe: fake.exe }], pick: ['ok:one'], catalogue: [] }).callAI('abc', { timeoutMs: 20000, ...o }), own: { validate: () => false } },
            ]
        }
        let caseNames = ['dispatchClaude', 'dispatchCodex', 'dispatchOpencode', 'dispatchAntigravity', 'dispatchAi(claude)', 'dispatchAiFallback', 'dispatchAiFallback(條目未給之鍵)', 'dispatchAiWkf之callAi', 'dispatchAiWkf之runFanout', 'dispatchAiWkf之runRolePipeline', 'dispatchAiWkf之runFanoutPipeline', 'createAiCaller之callAI']

        it('盤點: 案例清單即上列全部', function() {
            assert.strict.deepEqual(cases().map((c) => c.name), caseNames)
        })

        for (let name of caseNames) {
            it(`${name}: 內部鍵全被污染時結果與未污染相同; 前提: 自有validate則結果不同`, async function() {
                let c = cases().find((x) => x.name === name)
                let clean = await summarize(() => c.call({}), pr)
                assert.strict.equal(clean.out.ret ? clean.out.ret.ok : null, true, `${name}: 基準應為成功(${JSON.stringify(clean.out)})`)
                let own = await summarize(() => c.call({ ...c.own }), pr)
                assert.notDeepStrictEqual(own, clean, `${name}: 前提不成立`)
                let polluted = await withPolluted(cliPolluted(), () => summarize(() => c.call({}), pr))
                assert.strict.deepEqual(polluted, clean, `${name}: 污染之內部鍵被讀到`)
            })
        }

        //REST四家轉接器與遞補層之REST條目: 污染之headers、body、model、baseURL、key等不被採用
        let restPolluted = () => ({
            headers: { 'X-Polluted': '1' },
            body: { temperature: 9 },
            model: 'polluted-model',
            baseURL: 'http://polluted.invalid/v1',
            key: 'sk-polluted',
            keys: ['sk-polluted'],
            timeoutMs: 1,
            validate: () => false,
            effort: 'high',
            maxTokens: 1,
            log: rec('log'),
            onTrace: rec('onTrace'),
            onEvent: rec('onEvent'),
            quotaGate: false,
        })
        let Q = { category: { type: 'choice', instructions: '哪一類?', criteria: { '報修': '設備故障', '其他': null } } }
        let restBase = () => ({ key: 'sk-test-0001', model: 'm', baseURL: 'http://127.0.0.1:9/v1', questions: Q, timeoutMs: 20000 })
        let restCases = () => [
            { name: 'dispatchApiAnthropic', call: (o) => imports.dispatchApiAnthropic('abc', { ...restBase(), ...o }) },
            { name: 'dispatchApiOpenaiCompat', call: (o) => imports.dispatchApiOpenaiCompat('abc', { ...restBase(), ...o }) },
            { name: 'dispatchApiOpenaiResponses', call: (o) => imports.dispatchApiOpenaiResponses('abc', { ...restBase(), ...o }) },
            { name: 'dispatchApiTypesafeSystemone', call: (o) => imports.dispatchApiTypesafeSystemone('abc', { ...restBase(), ...o }) },
            { name: 'dispatchAiFallback之REST條目', call: (o) => imports.dispatchAiFallback('abc', { providers: [{ id: 'r:one', kind: 'api-openai-compat', ...restBase(), ...o }], spawnGate: false }) },
        ]
        let restNames = ['dispatchApiAnthropic', 'dispatchApiOpenaiCompat', 'dispatchApiOpenaiResponses', 'dispatchApiTypesafeSystemone', 'dispatchAiFallback之REST條目']

        it('盤點(REST): 案例清單即上列全部', function() {
            assert.strict.deepEqual(restCases().map((c) => c.name), restNames)
        })

        for (let name of restNames) {
            it(`${name}: 污染之headers、body、model、baseURL、key等不被採用(送出之請求不變); 前提: 自有headers則請求不同`, async function() {
                let c = restCases().find((x) => x.name === name)
                let clean = await summarize(() => c.call({}), (r) => ({ ok: r.ok, errorType: r.errorType || '' }))
                assert.ok(fcalls.length >= 0)
                let reqOf = async (o, pol) => {
                    let run = () => (async () => {
                        fcalls.length = 0
                        let r = await c.call(o)
                        return { ok: r.ok, errorType: r.errorType || '', reqs: fcalls.map((x) => ({ url: x.url, headers: x.headers, body: x.body })) }
                    })()
                    return pol ? await withPolluted(pol, run) : await run()
                }
                let cleanReq = await reqOf({}, null)
                assert.ok(cleanReq.reqs.length >= 1, `${name}: 基準應送出請求(${JSON.stringify(clean.out)})`)
                let ownReq = await reqOf({ headers: { 'X-Polluted': '1' } }, null)
                assert.notDeepStrictEqual(ownReq, cleanReq, `${name}: 前提不成立`)
                let pollutedReq = await reqOf({}, restPolluted())
                assert.strict.deepEqual(pollutedReq, cleanReq, `${name}: 污染之鍵被讀到`)
            })
        }

    })

})
