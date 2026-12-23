import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import claudeLimitUntilOf from '../src/claudeLimitUntil.mjs'
import { classifyRestFailure } from '../src/failureKind.mjs'
import probeAnthropicKeys from '../src/probeAnthropicKeys.mjs'
import opencodeGoUsage from '../src/opencodeGoUsage.mjs'
import fetchQuotaJson from '../src/quota/fetchQuotaJson.mjs'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'
import createFileStore from '../src/wkf/createFileStore.mjs'
import makeArrayCoverageValidator from '../src/wkf/makeArrayCoverageValidator.mjs'
import parseIndexList from '../src/wkf/parseIndexList.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import filterOpencodeFree from '../src/filterOpencodeFree.mjs'
import splitKeys from '../src/splitKeys.mjs'
import retryRestCall from '../src/retryRestCall.mjs'
import cliSpawnGate, { resolveSpawnGate, createGateState } from '../src/cliSpawnGate.mjs'
import toQuotaWindow from '../src/quota/toQuotaWindow.mjs'
import { awaitUserFn } from '../src/callUserFn.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { mock } from 'node:test'
import { tailOf } from '../src/failureDiag.mjs'
import { readOpencodeUpstream } from '../src/opencodeUpstream.mjs'
import { upstreamFromLines } from '../src/opencodeLimit.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-wsemiSwap.test.mjs — 自寫寫法改用wsemi後之可觀察行為(2026-12-04排程第896項; 帳本rulebook_wsemiswap.md、rulebook_ownopt.md)
//
// spec(出處: README〈Breaking changes〉第115條以後、各函數JSDoc):
//   W1 數值之字串／非有限值: 只採有效數字(isenum); claudeLimitUntil之now為null視為無效、capMs數字字串照收; classifyRestFailure之status非有效數字視為無; 限額標頭'0x1F'視為無;
//   W2 例外之message讀取拋錯不使「不reject」函數reject(opencodeGoUsage、fetchQuotaJson);
//   W3 agy之remaining_fraction'1e-400'視為未知(修前下溢為0而假造已用100%); --version之CRLF行尾\r不留在版本字串;
//   W4 用量檔之''鍵略過; 累加時非有效數字(true)視為0;
//   W5 對外入口之opt只讀一般物件之自有屬性: 非一般物件(類別實例、Object.create之物件)於含安全／寫入目標鍵之入口回params或throw, parseIndexList視為未給; 繼承鍵不再讀;
//   W6 spawnGate之debug警告同一鍵每行程一次, 經log(level, msg)出口, 訊息格式同前;
//   W7 splitKeys經wsemi sep: 切分、修剪、去空項(含分號視同逗號)結果同前;
//   W8 REST重試(retryRestCall, wsemi pmRetry): 至多maxRetries+1次、isFinal即停、callAt之拒絕不重試原樣拋出、第2次起逾時以期限封頂。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'da896-swap')


class Opts {
    constructor(o) {
        Object.assign(this, o)
    }
}


describe('自寫寫法改用wsemi後之行為(排程第896項)', function() {

    cliGuard()

    before(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        fs.mkdirSync(FD, { recursive: true })
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
    })

    describe('W1 有效數字', function() {

        let MSG = 'You\'ve hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)'
        let NOW = Date.UTC(2026, 10, 6, 4, 0, 0)

        it('claudeLimitUntil: now為null／\'abc\'回null(不當成0); capMs為數字字串照收', function() {
            assert.strictEqual(claudeLimitUntilOf(MSG, null), null)
            assert.strictEqual(claudeLimitUntilOf(MSG, 'abc'), null)
            assert.strictEqual(claudeLimitUntilOf(MSG, NOW), '2026-11-09T09:00:00.000Z')
            assert.strictEqual(claudeLimitUntilOf(MSG, String(NOW)), '2026-11-09T09:00:00.000Z')
            assert.strictEqual(claudeLimitUntilOf(MSG, NOW, { capMs: '60000' }), new Date(NOW + 60000).toISOString()) //修前: 忽略字串而用8天上限
        })

        it('classifyRestFailure: status為true或\'0x1AD\'視為無狀態碼(修前\'0x1AD\'當429)', function() {
            assert.strictEqual(classifyRestFailure({ status: '0x1AD' }), 'other')
            assert.strictEqual(classifyRestFailure({ status: true }), 'other')
            assert.strictEqual(classifyRestFailure({ status: '429' }), 'rate-limit')
            assert.strictEqual(classifyRestFailure({ status: 429 }), 'rate-limit')
        })

        it('限額標頭: 非十進位(\'0x1F\'、\'Infinity\')視為無(修前\'0x1F\'得31)', async function() {
            let key = 'sk-ant-api03-SWAP-0000111122223333'
            let fetchFn = async () => new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', content: [], stop_reason: 'max_tokens', usage: {} }), {
                status: 200,
                headers: {
                    'content-type': 'application/json',
                    'anthropic-ratelimit-requests-limit': '0x1F',
                    'anthropic-ratelimit-requests-remaining': '7',
                    'retry-after': 'Infinity',
                },
            })
            let r = await probeAnthropicKeys([key], { fetch: fetchFn })
            let k = r.results[0]
            assert.strictEqual(k.limits.requests.limit, null)
            assert.strictEqual(k.limits.requests.remaining, 7)
            assert.strictEqual(k.retryAfterSec, null)
        })

    })

    describe('W2 例外訊息讀取拋錯不使函數reject', function() {

        let badErr = () => ({
            get message() {
                throw new Error('msg-getter-boom')
            },
        })

        //opencodeGoUsage無fetch注入, 以暫換globalThis.fetch(只在本案內), baseURL用迴環位址, 不連外
        it('opencodeGoUsage: fetch拒絕之值其message取用拋錯 → resolve ok:false(修前reject)', async function() {
            let realFetch = globalThis.fetch
            globalThis.fetch = async () => {
                throw badErr()
            }
            try {
                let r = await opencodeGoUsage({ key: 'sk-go-swap-test-0123456789', baseURL: 'http://127.0.0.1:9/go/v1' })
                assert.deepStrictEqual([r.ok, r.errorType], [false, 'network'])
            }
            finally {
                globalThis.fetch = realFetch
            }
        })

        it('fetchQuotaJson: 讀本文時拒絕之值其message取用拋錯 → resolve ok:false(修前reject)', async function() {
            let realFetch = globalThis.fetch
            globalThis.fetch = async () => ({
                status: 200,
                ok: true,
                headers: { get: () => null },
                body: null,
                text: async () => {
                    throw badErr()
                },
            })
            try {
                let r = await fetchQuotaJson('http://127.0.0.1:9/x', {})
                assert.deepStrictEqual([r.ok, r.errorType, r.error], [false, 'network', 'read body error: unknown'])
            }
            finally {
                globalThis.fetch = realFetch
            }
        })

    })

    describe('W3 agy讀者', function() {

        let fakes = []
        let n = 0
        let query = async (rf, versionOut) => {
            let data = { groups: [{ name: 'G', buckets: [{ id: 'b', name: 'B', window: 'weekly', remaining_fraction: rf, reset_time: '2099-01-03T00:00:00Z' }] }] }
            let code = `
let args = process.argv.slice(2)
if (args.includes('--version')) {
    process.stdout.write(${JSON.stringify(versionOut)})
    process.exit(0)
}
process.stdout.write(JSON.stringify({ status: 'SUCCESS', num_turns: 0, command: { name: 'usage', data: ${JSON.stringify(data)} } }) + '\\n')
process.exit(0)
`
            let f = createFakeCli(`fake-agy-swap-${process.pid}-${n++}`, code)
            fakes.push(f)
            return getQuotaAntigravity('', { exe: f.exe, timeoutMs: 20000 })
        }

        after(function() {
            for (let f of fakes) {
                f.clean()
            }
        })

        it('remaining_fraction \'1e-400\' → usedPercent null(修前下溢為0而假造100%已用)', async function() {
            let r = await query('1e-400', '1.4.0\n')
            assert.deepStrictEqual([r.ok, r.windows[0].usedPercent, r.windows[0].severity], [true, null, ''])
            let r2 = await query('0.25', '1.4.0\n')
            assert.deepStrictEqual([r2.windows[0].usedPercent, r2.windows[0].remainingPercent], [75, 25])
        })

        it('--version輸出CRLF: 版本字串不帶\\r', async function() {
            let r = await query('1', '1.4.0\r\nbuild x\r\n')
            assert.strictEqual(r.raw.version, '1.4.0')
        })

    })

    describe('W4 用量計帳', function() {

        it('檔內之\'\'鍵於修剪時略過; true於累加時視為0(修前當1)', function() {
            let file = path.join(FD, 'usage.json')
            fs.writeFileSync(file, JSON.stringify({ '': { x: 1 }, '2026-12-01': { k: true } }), 'utf8')
            let c = createUsageCounter({ file, getDate: () => '2026-12-01' })
            c.bump('k')
            let j = JSON.parse(fs.readFileSync(file, 'utf8'))
            assert.deepStrictEqual(Object.keys(j), ['2026-12-01'])
            assert.strictEqual(j['2026-12-01'].k, 1) //true視為0再加1(修前為2)
            assert.strictEqual(c.today().total, 1)
        })

    })

    describe('W5 對外入口之opt: 只讀一般物件之自有屬性', function() {

        let MSG = 'invalid opt: must be a readable object'

        it('額度查詢: opt為類別實例或Object.create之物件 → ok:false、errorType params, 不讀憑證檔(不改用預設帳號)', async function() {
            let base = { configDir: path.join(FD, 'nocred'), homeDir: FD, codexHome: path.join(FD, 'nocodex'), exe: path.join(FD, 'no-exe') }
            for (let opt of [new Opts(base), Object.create(base)]) {
                let rs = await Promise.all([getQuotaClaude('', opt), getQuotaCodex('', opt), getQuotaAntigravity('', opt)])
                for (let r of rs) {
                    assert.deepStrictEqual([r.ok, r.errorType, r.error], [false, 'params', MSG], r.provider)
                }
            }
        })

        it('filterOpencodeFree: 非一般物件之opt → params, 不查詢', async function() {
            let called = 0
            let r = await filterOpencodeFree([], new Opts({
                query: () => {
                    called++
                    return ''
                }
            }))
            assert.deepStrictEqual([r.ok, r.errorType, r.error, called], [false, 'params', MSG, 0])
        })

        it('同步函數: 類別實例與Object.create之物件throw(不靜默改用process.env或預設目錄)', function() {
            let opt = new Opts({ env: { A_KEYS: 'x' } })
            assert.throws(() => resolveProviders([], opt), { message: MSG })
            assert.throws(() => resolveCatalogue(Object.create({ pick: ['claude:sonnet'] })), { message: MSG })
            assert.throws(() => createFileStore(new Opts({ dir: FD })), { message: `createFileStore: ${MSG}` })
            assert.throws(() => createUsageCounter(new Opts({ dir: FD })), { message: `createUsageCounter: ${MSG}` })
            assert.throws(() => makeArrayCoverageValidator(new Opts({ indices: [1] })), { name: 'TypeError', message: `makeArrayCoverageValidator 之 ${MSG}` })
        })

        it('鍵層: 一般鍵(逾時等)讀取拋錯取預設, 嚴格鍵(安全、寫入目標)讀取拋錯即拒', async function() {
            let boom = (base, key) => Object.defineProperty({ ...base }, key, {
                enumerable: true,
                get: () => {
                    throw new Error('msg-getter-boom')
                },
            })
            let query = async () => 'opencode/big-pickle\n'
            let r = await filterOpencodeFree([], boom({ query }, 'timeoutMs'))
            assert.deepStrictEqual([r.ok, r.error], [true, ''])
            let r2 = await filterOpencodeFree([], boom({ query }, 'env'))
            assert.deepStrictEqual([r2.ok, r2.errorType, r2.error], [false, 'other', 'invalid opt.env: must be readable']) //讀取拋錯歸other(同修前)
            assert.strictEqual(createFileStore(boom({ dir: FD }, 'stamp')).file.startsWith(FD), true)
            assert.throws(() => createFileStore(boom({}, 'dir')), { message: 'createFileStore: invalid opt.dir: must be readable' })
            let base = { configDir: path.join(FD, 'nocred'), homeDir: FD, codexHome: path.join(FD, 'nocodex'), exe: path.join(FD, 'no-exe') }
            let rc = await getQuotaClaude('', boom(base, 'userAgent'))
            assert.notStrictEqual(rc.errorType, 'params', rc.error)
            let rh = await getQuotaClaude('', boom(base, 'homeDir'))
            assert.deepStrictEqual([rh.errorType, rh.error], ['params', 'invalid opt.homeDir: must be readable'])
        })

        it('parseIndexList: 非一般物件之opt與繼承鍵視為未給(預設不限)', function() {
            assert.deepStrictEqual(parseIndexList('1,2,3', new Opts({ topN: 1 })).indices, [1, 2, 3])
            assert.deepStrictEqual(parseIndexList('1,2,3', Object.create({ topN: 1 })).indices, [1, 2, 3])
            assert.deepStrictEqual(parseIndexList('1,2,3', { topN: 1 }).indices, [1])
            assert.deepStrictEqual(parseIndexList('5,6', { min: '6', max: 6 }).indices, [6])
        })

        //(2026-12-13第911項改寫, dspec V4、帳本R-OWNOPT-1: 修前斷言「原始值與陣列視為{}」, 即resolveCatalogue('x')照常展開、createFileStore([])回「file or dir is required」;
        // 現只有undefined、null為未給, 原始值與陣列(給了而非一般物件)同步throw、訊息不回顯其值; 案例未刪)
        it('opt之鍵只讀一次(getter呼叫1次), 一般物件照舊; 未給(undefined、null)照舊; 原始值與陣列(給了而非一般物件)throw', function() {
            let reads = 0
            let opt = {}
            Object.defineProperty(opt, 'dir', {
                enumerable: true,
                get: () => {
                    reads++
                    return FD
                },
            })
            let c = createUsageCounter(opt)
            assert.deepStrictEqual([reads, c.file], [1, path.join(FD, 'ai-usage.json')])
            assert.ok(Array.isArray(resolveCatalogue(undefined).merged))
            assert.ok(Array.isArray(resolveCatalogue(null).merged))
            assert.throws(() => resolveCatalogue('x'), { message: MSG })
            assert.throws(() => createFileStore([]), { message: `createFileStore: ${MSG}` })
            assert.throws(() => createFileStore(null), { message: 'createFileStore: file or dir is required' }) //未給: 照舊
        })

    })

    describe('外審(2026-12-05 sol)屬實項之回歸', function() {

        it('#1 偽造toStringTag為\'Array\'之一般物件: 其設定不得丟棄(呼叫注入之query, 不起CLI)', async function() {
            let calls = 0
            let opt = {
                [Symbol.toStringTag]: 'Array',
                query: async () => {
                    calls++
                    return 'opencode/big-pickle\n'
                },
            }
            let r = await filterOpencodeFree([], opt)
            assert.deepStrictEqual([calls, r.ok], [1, true])
        })

        it('#2 快照不讀Object.prototype之鍵(無原型之opt讀不到者, 快照亦讀不到)', async function() {
            Object.prototype.refresh = true // eslint-disable-line no-extend-native
            try {
                let seen = null
                let opt = Object.create(null)
                opt.query = async (q) => {
                    seen = q
                    return 'opencode/big-pickle\n'
                }
                let r = await filterOpencodeFree([], opt)
                assert.deepStrictEqual([r.ok, r.refreshed, seen.refresh, seen.args], [true, false, false, ['models']])
            }
            finally {
                delete Object.prototype.refresh
            }
        })

        it('#3 共用狀態之兩呼叫: 被擋者之wait事件先於後者之探針(鎖交接不插隊)', async function() {
            let state = createGateState()
            let order = []
            let release = null
            let first = true
            let sgA = {
                maxCli: false,
                cpuMax: false,
                minGapMs: false,
                ramUsedMax: 0.5,
                ticketDir: false,
                state,
                sleep: async () => {},
                onTrace: (e) => order.push(`A:${e.type}`),
                sampleRam: () => {
                    if (first) {
                        first = false
                        return new Promise((resolve) => {
                            release = () => resolve(0.9)
                        })
                    }
                    return 0.1
                },
            }
            let sgB = {
                ...sgA,
                onTrace: (e) => order.push(`B:${e.type}`),
                sampleRam: () => {
                    order.push('B:probe')
                    return 0.1
                }
            }
            let a = cliSpawnGate({ kind: 'opencode', spawnGate: sgA })
            await new Promise((resolve) => setImmediate(resolve))
            let b = cliSpawnGate({ kind: 'opencode', spawnGate: sgB })
            await new Promise((resolve) => setImmediate(resolve))
            release()
            await Promise.all([a, b])
            assert.ok(order.indexOf('A:wait') >= 0 && order.indexOf('A:wait') < order.indexOf('B:probe'), order.join(' '))
        })

        it('#6 fetch拒絕值之name、cause取用拋錯: fetchQuotaJson照樣resolve network', async function() {
            let realFetch = globalThis.fetch
            let bad = {
                get name() {
                    throw new Error('name-boom')
                },
                get cause() {
                    throw new Error('cause-boom')
                },
                message: 'x',
            }
            try {
                globalThis.fetch = async () => {
                    throw bad
                }
                let r = await fetchQuotaJson('http://127.0.0.1:9/x', {})
                assert.deepStrictEqual([r.ok, r.errorType], [false, 'network'])
                globalThis.fetch = async () => ({
                    status: 200,
                    ok: true,
                    headers: { get: () => null },
                    body: null,
                    text: async () => {
                        throw bad
                    }
                })
                let r2 = await fetchQuotaJson('http://127.0.0.1:9/x', {})
                assert.deepStrictEqual([r2.ok, r2.errorType], [false, 'network'])
            }
            finally {
                globalThis.fetch = realFetch
            }
        })

        it('#8 小數毫秒之等待上限沿用Node計時器之捨去(10.5 → 10)', async function() {
            let v = await awaitUserFn(() => new Promise(() => {}), 10.5)
            assert.deepStrictEqual([v.state, v.msg], ['timeout', 'did not settle within 0.01s'])
        })

        it('#9 resetAt為\'0\'／\'-5\'與數字0同視為未提供; 倒數與絕對時刻取同一個現在', function() {
            for (let v of ['0', 0, '-5', -5]) {
                assert.strictEqual(toQuotaWindow({ resetAt: v }).resetAt, '', String(v))
            }
            let realNow = Date.now
            let ticks = [1000, 2000, 3000]
            Date.now = () => (ticks.length > 1 ? ticks.shift() : ticks[0])
            try {
                let w = toQuotaWindow({ resetAfterSeconds: 8639999999999 })
                assert.deepStrictEqual([w.resetAfterSeconds !== null, w.resetAt !== ''], [true, true])
            }
            finally {
                Date.now = realNow
            }
        })

    })

    describe('W6 spawnGate之debug警告', function() {

        it('同一鍵每行程一次、鍵名印完整路徑、經log(level, msg)出口; debug非true不警告', function() {
            getOptReader.resetWarned()
            let logs = []
            let sg = { maxCli: 'lots', debug: true, log: (level, msg) => logs.push([level, msg]) }
            for (let i = 0; i < 3; i++) {
                resolveSpawnGate({ kind: 'opencode', spawnGate: sg, cores: 4, platform: 'win32' })
            }
            assert.deepStrictEqual(logs, [['warn', '[w-dispatch-ai] invalid opt.spawnGate.maxCli: must be a positive integer or false, using default 3']])
            logs.length = 0
            resolveSpawnGate({ kind: 'opencode', spawnGate: { ...sg, debug: 'true', maxCli: 'other' }, cores: 4, platform: 'win32' })
            assert.deepStrictEqual(logs, [])
        })

        it('ticketDir含NUL → 預設資料夾並警告; images全不合格 → 預設images並警告', function() {
            getOptReader.resetWarned()
            let logs = []
            let cfg = resolveSpawnGate({ kind: 'opencode', spawnGate: { debug: true, log: (level, msg) => logs.push(msg), ticketDir: 'a\u0000b', images: ['??'] }, cores: 4, platform: 'win32' })
            assert.ok(cfg.ticketDir.endsWith('w-dispatch-ai-spawngate'), cfg.ticketDir)
            assert.deepStrictEqual(cfg.images, ['opencode.exe'])
            assert.deepStrictEqual(logs.map((m) => /opt\.spawnGate\.(\w+):/.exec(m)[1]).sort(), ['images', 'ticketDir'])
        })

    })

    describe('W7 splitKeys', function() {

        it('切分、修剪、去空項; _KEYS之分號視同逗號', function() {
            assert.deepStrictEqual(splitKeys(' a , ,b,\n'), { keys: ['a', 'b'], hasSemicolon: false })
            assert.deepStrictEqual(splitKeys('a; b ;;c,d'), { keys: ['a', 'b', 'c', 'd'], hasSemicolon: true })
            assert.deepStrictEqual(splitKeys('a;b', { splitSemicolon: false }), { keys: ['a;b'], hasSemicolon: true })
            assert.deepStrictEqual(splitKeys(''), { keys: [], hasSemicolon: false })
            assert.deepStrictEqual(splitKeys(null), { keys: [], hasSemicolon: false })
        })

    })

    describe('W9 含刪節號之截斷(strTruncate之ellipsis／inclusive／from)', function() {

        it('上游原因超過300字元: 截至總長300且以…結尾(日誌檔與stderr列兩路)', async function() {
            let T = Date.now()
            let msg = 'x'.repeat(500)
            let line = `timestamp=${new Date(T).toISOString()} level=ERROR providerID=opencode-go modelID=m message="${msg}"`
            let file = path.join(FD, 'up.log')
            fs.writeFileSync(file, `${line}\n`, 'utf8')
            let r = await readOpencodeUpstream({ model: 'opencode-go/m', tFailMs: T, durationMs: 1000, file, secrets: [] })
            assert.deepStrictEqual([r.upstream.length, r.upstream], [300, `${'x'.repeat(299)}…`])
            let u = upstreamFromLines([line], { model: 'opencode-go/m', secrets: [] })
            assert.deepStrictEqual([u.upstream.length, u.upstream], [300, `${'x'.repeat(299)}…`])
        })

        it('dispatchOpencode判中之原因過長: failureDetail截至200、errorDetail.upstream截至300, 皆以…結尾(假CLI)', async function() {
            let code = `
let long = 'Free usage limit reached. ' + 'y'.repeat(500)
process.stdin.resume()
process.stdin.on('end', () => {
    if (process.argv.includes('--print-logs')) {
        process.stderr.write('timestamp=' + new Date().toISOString() + ' level=ERROR run=a message="stream error" providerID=opencode modelID=beam-free session.id=ses_x small=false agent=build mode=primary error.error="' + long + '"\\n')
    }
    process.exit(1)
})
`
            let fake = createFakeCli(`fake-oc-long-${process.pid}`, code)
            try {
                let r = await dispatchOpencode('abc', { exe: fake.exe, model: 'opencode/beam-free', timeoutMs: 20000 })
                assert.deepStrictEqual([r.ok, r.errorType, r.failureDetail.length, r.failureDetail.endsWith('…'), r.errorDetail.upstream.length, r.errorDetail.upstream.endsWith('…')], [false, 'quota', 200, true, 300, true])
            }
            finally {
                fake.clean()
            }
        })

        it('診斷尾段切到代理對中間時去掉該半個字元(max為偶數時才會切到)', function() {
            let t = tailOf('\ud83d\ude00'.repeat(400), { max: 10 })
            assert.deepStrictEqual([t, t.length], [`…${'\ud83d\ude00'.repeat(4)}`, 9])
        })

    })

    describe('W8 retryRestCall', function() {

        it('間隔隨次數遞增 min(retryDelayMs×已嘗試次數, 15000)(假計時器)', async function() {
            let tick = () => new Promise((resolve) => setImmediate(resolve))
            mock.timers.enable({ apis: ['setTimeout'] })
            try {
                let calls = 0
                let p = retryRestCall(async () => {
                    calls++
                    return { ok: false }
                }, { maxRetries: 3, retryDelayMs: 6000, timeoutMs: 5000, hints: null, isFinal: () => false })
                await tick()
                assert.strictEqual(calls, 1)
                for (let [wait, n] of [[6000, 2], [12000, 3], [15000, 4]]) { //第3次之18000封頂為15000
                    mock.timers.tick(wait - 1)
                    await tick()
                    assert.strictEqual(calls, n - 1, `before ${wait}`)
                    mock.timers.tick(1)
                    await tick()
                    assert.strictEqual(calls, n, `after ${wait}`)
                }
                let r = await p
                assert.deepStrictEqual([r.attempts, r.ok], [4, false])
            }
            finally {
                mock.timers.reset()
            }
        })

        let run = async (results, extra = {}) => {
            let tmos = []
            let n = 0
            let out = await retryRestCall(async (tmo) => {
                tmos.push(tmo)
                let r = results[Math.min(n++, results.length - 1)]
                if (r instanceof Error) {
                    throw r
                }
                return { ...r }
            }, { maxRetries: 3, retryDelayMs: 1, timeoutMs: 5000, hints: null, isFinal: (r) => r.final === true, ...extra })
            return { out, tmos }
        }

        it('成功即止並帶attempts; 失敗至多maxRetries+1次', async function() {
            let a = await run([{ ok: false }, { ok: true }])
            assert.deepStrictEqual([a.out, a.tmos.length], [{ ok: true, attempts: 2 }, 2])
            let b = await run([{ ok: false }])
            assert.deepStrictEqual([b.out.ok, b.out.attempts, b.tmos.length], [false, 4, 4])
            let c = await run([{ ok: false }], { maxRetries: 0 })
            assert.deepStrictEqual([c.out.attempts, c.tmos.length], [1, 1])
        })

        it('isFinal之失敗不再重試', async function() {
            let a = await run([{ ok: false, final: true }, { ok: true }])
            assert.deepStrictEqual([a.out.ok, a.out.attempts, a.tmos.length], [false, 1, 1])
        })

        it('callAt拒絕: 不重試, 原樣拋出', async function() {
            let e = new Error('boom-once')
            let calls = 0
            await assert.rejects(() => retryRestCall(async () => {
                calls++
                throw e
            }, { maxRetries: 3, retryDelayMs: 1, timeoutMs: 5000, hints: null, isFinal: () => false }), (x) => x === e)
            assert.strictEqual(calls, 1)
        })

        it('期限: 剩餘−退避<minAttemptMs即不重試; 第2次起逾時以期限封頂', async function() {
            let hints = { deadlineAt: Date.now() + 3000, minAttemptMs: 100, entryTimeoutMs: 5000 }
            let a = await run([{ ok: false }], { hints, maxRetries: 1 })
            assert.strictEqual(a.tmos[0], 5000) //首次由遞補層已封頂, 照用
            assert.ok(a.tmos[1] <= 3000 && a.tmos[1] > 100, String(a.tmos[1]))
            let tight = { deadlineAt: Date.now() + 50, minAttemptMs: 100, entryTimeoutMs: 5000 }
            let b = await run([{ ok: false }], { hints: tight })
            assert.strictEqual(b.tmos.length, 1)
            //剩餘本身足夠(2000ms)、扣掉退避(3000ms)才不足(外審#13)
            let backoff = { deadlineAt: Date.now() + 2000, minAttemptMs: 100, entryTimeoutMs: 5000 }
            let c = await run([{ ok: false }], { hints: backoff, retryDelayMs: 3000 })
            assert.strictEqual(c.tmos.length, 1)
        })

    })

})
