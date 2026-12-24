import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import { readDirsOpt, checkSafeOpts } from '../src/readSafeOpt.mjs'
import { readKeys } from '../src/readKeyOpt.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import probeAnthropicKeys from '../src/probeAnthropicKeys.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import callAiWithFallback from '../src/wkf/callAiWithFallback.mjs'
import runFanout from '../src/wkf/runFanout.mjs'
import dispatchAi from '../src/dispatchAi.mjs'
import logAiOutcome from '../src/wkf/logAiOutcome.mjs'
import filterOpencodeFree from '../src/filterOpencodeFree.mjs'
import cliSpawnGate, { createGateState } from '../src/cliSpawnGate.mjs'
import { redactApiKeyText } from '../src/redactText.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-echoFixedVocab.test.mjs — 外來例外文字不回顯、改固定詞彙之殘留站點(2026-12-15 da1221第7項; dspec〈輸入參數之檢測機制〉V20／K9)
//
// 規格: 呼叫端之getter、toJSON、toString、Proxy陷阱拋出之例外, 其訊息可能含值或金鑰; 站點以params回報「不可讀、不可序列化」時只寫固定詞彙、不轉述例外文字。
// 四家REST之body(toJSON)與headers(標頭值toString)之案在unit-dispatchApiAnthropic與unit-dispatchApiRestRedact(S5)釘字面; 本檔涵蓋其餘站點:
//   E1 readDirsOpt(元素、length之讀取拋錯)  E2 checkSafeOpts(取值之getter拋錯)  E3 readKeys(元素之getter拋錯)  E4 dispatchOpencode之config(toJSON拋錯)
//   E5 probeAnthropicKeys之keys(元素之讀取拋錯)  E6 dispatchAiFallback之providers(元素之讀取拋錯)  E7 callAiWithFallback之spec.fallback與定義表條目(讀取拋錯)
//   E8 記錄接收函數(logAiOutcome)之成員查找: 不取Object.prototype上之同名成員、成員只讀一次
//   E9 filterOpencodeFree之最後防線  E10 filterOpencodeFree注入query之拋錯訊息先遮蔽  E11、E11b cliSpawnGate之最後防線與探針(2026-12-16 da1221b)
//   E12 dispatchAi之種類  E13 callAiWithFallback之spec與其內名稱  E14 runFanout之名額規格(2026-12-24; 所給之「值」亦不得進入訊息, V20)
// 例外文字內含「LEAK」字樣與假金鑰, 斷言結果任何位置皆不含。


let LEAK = 'LEAK-sk-ant-api03-ZZZZZZZZZZZZZZZZZZZZ'

let boom = () => {
    throw new Error(`threw ${LEAK}`)
}

//arrBoom, 讀指定索引或length時拋錯之陣列Proxy(Array.isArray為true)
let arrBoom = (target, key) => new Proxy(target, {
    get(t, k, r) {
        if (k === key) {
            boom()
        }
        return Reflect.get(t, k, r)
    },
})

let noLeak = (v) => !JSON.stringify(v).includes('LEAK')


describe('外來例外文字不回顯、改固定詞彙之殘留站點(E1～E7)', function() {

    cliGuard()

    it('E1 readDirsOpt: 元素或length之讀取拋錯 → \'addDirs is not readable: a property is unreadable\'(不含例外文字)', function() {
        let r1 = readDirsOpt(arrBoom(['/a'], '0'), 'addDirs')
        let r2 = readDirsOpt(arrBoom(['/a'], 'length'), 'addDirs')
        assert.strict.deepEqual([r1, r2], [
            { dirs: null, err: 'addDirs is not readable: a property is unreadable' },
            { dirs: null, err: 'addDirs is not readable: a property is unreadable' },
        ])
        assert.ok(noLeak([r1, r2]), '訊息不得含例外文字')
    })

    it('E2 checkSafeOpts: 取值之getter拋錯 → \'safe opt is not readable: a property is unreadable\'(不含例外文字)', function() {
        let opt = {}
        Object.defineProperty(opt, 'sandbox', { get: boom, enumerable: true })
        let e = checkSafeOpts('codex', opt)
        assert.strict.equal(e, 'safe opt is not readable: a property is unreadable')
        assert.ok(noLeak(e), '訊息不得含例外文字')
    })

    it('E3 readKeys: 元素之getter拋錯(訊息可能夾帶金鑰) → \'keys is not readable: a property is unreadable\'(不含例外文字)', function() {
        let r = readKeys(arrBoom(['sk-a'], '0'))
        assert.strict.deepEqual(r, { keys: [], err: 'keys is not readable: a property is unreadable' })
        assert.ok(noLeak(r), '訊息不得含例外文字')
    })

    it('E4 dispatchOpencode之config: toJSON拋錯 → params且訊息為固定詞彙(不含例外文字), 不起子行程', async function() {
        let r = await dispatchOpencode('p', { exe: 'no-such-exe-da1221', spawnGate: false, config: { toJSON: boom } })
        assert.strict.deepEqual([r.ok, r.errorType, r.attempts, r.error], [false, 'params', 0, 'config is not JSON-serializable: serialization threw (a toJSON, a getter, a BigInt or a circular reference)'])
        assert.ok(noLeak(r), '結果不得含例外文字')
    })

    it('E5 probeAnthropicKeys之keys: 元素之讀取拋錯 → params且訊息為\'keys is not readable: a property is unreadable\'(不含例外文字), 不送請求', async function() {
        let r = await probeAnthropicKeys(arrBoom(['sk-ant-api03-aaaaaaaaaaaaaaaaaaaa'], '0'), { baseURL: 'http://127.0.0.1:9' })
        assert.strict.deepEqual([r.errorType, r.error, r.results.length], ['params', 'keys is not readable: a property is unreadable', 0])
        assert.ok(noLeak(r), '結果不得含例外文字')
    })

    it('E6 dispatchAiFallback之providers: 元素之讀取拋錯 → params且訊息為\'providers is not readable: a property is unreadable\'(不含例外文字)', async function() {
        let r = await dispatchAiFallback('p', { providers: arrBoom([{ id: 'c', kind: 'claude', exe: 'x', spawnGate: false }], '0'), quotaGate: false })
        assert.strict.deepEqual([r.ok, r.errorType, r.error], [false, 'params', 'providers is not readable: a property is unreadable'])
        assert.strict.deepEqual(r.tried, []) //啟動前之params錯誤不起任何嘗試, tried為空陣列(契約欄位; mutcheck補案)
        assert.ok(noLeak(r), '結果不得含例外文字')
    })

    it('E7 callAiWithFallback: spec之fallback取值拋錯、定義表條目之getter拋錯 → params且訊息為固定詞彙(不含例外文字)', async function() {
        let entry = { kind: 'claude', exe: 'x', spawnGate: false }
        let sp = { use: 'a' }
        Object.defineProperty(sp, 'fallback', { get: boom, enumerable: true })
        let r1 = await callAiWithFallback('p', { providers: { a: entry, b: entry }, spec: sp })
        let bad = {}
        Object.defineProperty(bad, 'kind', { get: boom, enumerable: true })
        let r2 = await callAiWithFallback('p', { providers: { a: bad }, spec: { use: 'a' } })
        //整個結果形狀(mutcheck補案: json、ms、tried 亦為契約, 啟動前之params錯誤不起任何嘗試)
        assert.strict.deepEqual(r1, { ok: false, json: null, error: 'spec is not readable: a property is unreadable', errorType: 'params', ms: 0, tried: [] })
        assert.strict.deepEqual(r2, { ok: false, json: null, error: 'provider entry is not readable: a property is unreadable', errorType: 'params', ms: 0, tried: [] })
        assert.ok(noLeak([r1, r2]), '結果不得含例外文字')
    })

    it('E7b callAiWithFallback: spec.fallback陣列於展開(Symbol.iterator取得)時才拋錯(探針與isearr皆讀不到之時點) → params、固定詞彙、整個結果形狀同上、不起嘗試(mutcheck補案: 令spec之catch可達)', async function() {
        let entry = { kind: 'claude', exe: 'da1221-no-such-exe', spawnGate: false }
        let reads = []
        let fb = new Proxy(['b'], {
            get(t, k, rc) {
                if (k === Symbol.iterator) {
                    reads.push('iterator')
                    boom()
                }
                return Reflect.get(t, k, rc)
            },
        })
        let r = await callAiWithFallback('p', { providers: { a: entry, b: entry }, spec: { use: 'a', fallback: fb } })
        assert.strict.deepEqual(reads, ['iterator'], '前提: 展開時才讀到Symbol.iterator(陷阱確實觸發)')
        assert.strict.deepEqual(r, { ok: false, json: null, error: 'spec is not readable: a property is unreadable', errorType: 'params', ms: 0, tried: [] })
        assert.ok(noLeak(r), '結果不得含例外文字')
    })

})


describe('E12～E14 參數不合法之訊息不含所給之值(2026-12-24; dspec V20)', function() {

    cliGuard()

    //規格(rulebook_da1221.md R-ECHO-1第8點): 值不合法者只說明應為何、位於何處; 呼叫端把金鑰或整段文字放錯參數時, 不隨訊息進入日誌
    let entry = { kind: 'claude', exe: 'da1594-no-such-exe', spawnGate: false }

    it('E12 dispatchAi: 種類不存在(字串、數值、陣列、toString回傳機密之物件) → 訊息只列可用種類', async function() {
        let rs = []
        for (let kind of [LEAK, 1234567890123, [LEAK], { toString: () => LEAK }, Symbol(LEAK), () => LEAK]) {
            let r = await dispatchAi(kind, 'p')
            rs.push(r)
            assert.strict.deepEqual([r.ok, r.errorType, r.attempts], [false, 'params', 0])
            assert.match(r.error, /^unknown ai kind \(available: opencode, claude, codex, antigravity, [a-z0-9, -]+\)$/)
        }
        assert.strict.equal(new Set(rs.map((r) => r.error)).size, 1, '訊息不得因所給之值而異')
        assert.ok(noLeak(rs) && !JSON.stringify(rs).includes('1234567890123'), '結果不得含所給之值')
    })

    it('E13 callAiWithFallback: spec非物件、名稱查無定義 → 固定文字或只報位置, 整個結果不含所給之值', async function() {
        let run = (providers, spec) => callAiWithFallback('p', { providers, spec })
        let mk = (error) => ({ ok: false, json: null, error, errorType: 'params', ms: 0, tried: [] })
        let rs = [
            await run({ a: entry }, LEAK),
            await run({ a: entry }, [LEAK]),
            await run(LEAK, { use: LEAK }),
            await run({ a: entry }, { use: LEAK }),
            await run({ a: entry }, { use: 'a', fallback: [LEAK, 'a', LEAK] }),
            await run({ a: entry }, { fallback: [LEAK] }),
            await run({ a: LEAK }, { use: 'a' }),
        ]
        assert.strict.deepEqual(rs, [
            mk('no valid provider for spec'),
            mk('no valid provider for spec'),
            mk('no valid provider for spec'),
            mk('unknown provider name(s) in spec: use'),
            mk('unknown provider name(s) in spec: fallback[0], fallback[2]'),
            mk('unknown provider name(s) in spec: use, fallback[0]'),
            mk('unknown provider name(s) in spec: use'),
        ])
        assert.ok(noLeak(rs), '結果不得含所給之值')
    })

    it('E14 runFanout: 名額規格非物件(字串、陣列、數值、null) → 固定文字, 整個結果不含所給之值', async function() {
        let r = await runFanout({ providers: { a: entry }, task: 't', agents: [LEAK, [LEAK], 1234567890123, null] })
        assert.strict.deepEqual(r.agents, Array.from({ length: 4 }, () => ({ ok: false, json: null, error: 'agent spec must be an object', errorType: 'params', ms: 0, tried: [] })))
        assert.strict.deepEqual([r.ok, r.error], [false, 'all agents failed'])
        assert.ok(noLeak(r) && !JSON.stringify(r).includes('1234567890123'), '結果不得含所給之值')
    })

})


describe('E9～E11 最後防線與注入函數之拋錯訊息(2026-12-16 da1221b)', function() {

    cliGuard()

    //規格(README第133條之後續、rulebook_da1221.md R-ECHO-1): 最後防線之catch不轉述例外文字(其內可能為呼叫端物件之值); 回報呼叫端注入函數之失敗(filterOpencodeFree之query)者先經單一遮罩來源之診斷家族遮蔽
    let FIXED = 'unexpected error (exception text withheld)'
    let KEY = 'sk-ant-api03-ZZZZZZZZZZZZZZZZZZZZ'

    it('E9 filterOpencodeFree之最後防線: query回傳物件之ok、stdout、error、stderr取值拋錯 → errorType other、訊息為固定詞彙(不含例外文字)', async function() {
        let mk = (key, base) => {
            let o = { ...base }
            Object.defineProperty(o, key, { get: boom, enumerable: true })
            return o
        }
        let forms = [['ok', {}], ['stdout', { ok: true }], ['error', { ok: false }], ['stderr', { ok: false }]]
        for (let [key, base] of forms) {
            let r = await filterOpencodeFree([], { query: () => mk(key, base) })
            assert.strict.deepEqual([key, r.ok, r.errorType, r.error], [key, false, 'other', FIXED])
            assert.ok(noLeak(r), `結果不得含例外文字(${key})`)
        }
    })

    it('E10 filterOpencodeFree注入之query拋錯／reject: error保留診斷文字而金鑰與Bearer先遮蔽(與四家REST之validate註記同一遮罩來源)', async function() {
        let msg = `upstream refused: bad key ${KEY} (Authorization: Bearer abcdefghij0123456789)`
        let throwers = [
            () => {
                throw new Error(msg)
            },
            async () => {
                throw new Error(msg)
            },
        ]
        for (let fn of throwers) {
            let r = await filterOpencodeFree([], { query: fn })
            assert.strict.deepEqual([r.ok, r.errorType, r.error], [false, 'query', `query threw: ${redactApiKeyText(msg, [])}`])
            assert.ok(!r.error.includes(KEY) && !r.error.includes('abcdefghij0123456789'), '金鑰與Bearer值須遮蔽')
            assert.ok(r.error.includes('upstream refused: bad key '), '診斷文字保留')
        }
    })

    it('E11 cliSpawnGate之最後防線: 注入之now、sleep、state.mutex拋錯 → fail-open且error欄為固定詞彙(不含例外文字)', async function() {
        let gate = (extra) => cliSpawnGate({
            kind: 'opencode',
            exe: 'opencode',
            spawnGate: {
                maxCli: 1,
                countCli: async () => 5,
                sampleRam: () => 0.1,
                sampleCpu: async () => 0.1,
                ticketDir: false,
                minGapMs: false,
                pollMs: 10,
                gateWaitMaxMs: 1000,
                state: createGateState(),
                ...extra,
            },
        })
        let want = { outcome: 'fail-open', gated: false, waitedMs: 0, snapshot: { cli: null, cpu: null, ram: null }, failOpen: true, aborted: false, error: FIXED }
        let forms = { now: { now: boom }, sleep: { sleep: boom }, mutex: { state: { ...createGateState(), mutex: boom } } }
        for (let [name, extra] of Object.entries(forms)) {
            let r = await gate(extra)
            assert.strict.deepEqual([name, r], [name, want])
            assert.ok(noLeak(r), `結果不得含例外文字(${name})`)
        }
    })

    it('E11b count／sampler之例外由探針接住(fail-open), 本就不經最後防線(外審所稱路徑之查證): outcome pass、無error欄、不含例外文字; 前提: 三個探針皆有被呼叫', async function() {
        let calls = []
        let thrower = (name) => () => {
            calls.push(name)
            boom()
        }
        let r = await cliSpawnGate({
            kind: 'opencode',
            exe: 'opencode',
            spawnGate: {
                maxCli: 1,
                ramUsedMax: 0.5,
                cpuMax: 0.5,
                countCli: thrower('count'),
                sampleRam: thrower('ram'),
                sampleCpu: thrower('cpu'),
                ticketDir: false,
                minGapMs: false,
                state: createGateState(),
            },
        })
        assert.strict.deepEqual(calls.sort(), ['count', 'cpu', 'ram'])
        assert.strict.deepEqual([r.outcome, Object.hasOwn(r, 'error'), noLeak(r)], ['pass', false, true])
    })

})


describe('E8 記錄接收函數之成員查找(logAiOutcome)', function() {

    cliGuard()

    //withPollution, 同步暫時於Object.prototype上加不可列舉(同defineProperty預設)之函數成員, 結束必還原
    let withPollution = (names, fn) => {
        let hits = []
        for (let n of names) {
            assert.ok(!Object.hasOwn(Object.prototype, n), `Object.prototype already has ${n}`)
            // eslint-disable-next-line no-extend-native -- 刻意污染原型以驗防護, finally內還原
            Object.defineProperty(Object.prototype, n, { value: (m) => hits.push([n, m]), configurable: true, writable: true, enumerable: false })
        }
        try {
            fn(hits)
        }
        finally {
            for (let n of names) {
                delete Object.prototype[n]
            }
        }
        for (let n of names) {
            assert.ok(!Object.hasOwn(Object.prototype, n), `Object.prototype still has ${n}`)
        }
        return hits
    }

    let RES = { providerId: 'p1' } //只產生「使用 AI」一行(INFO)
    let RES_WARN = { providerId: 'p1', tried: [{ providerId: 'p1', keyIndex: 0, outcome: 'next-key', errorType: 'http', error: 'e', durationMs: 1 }] } //INFO與WARN各一行

    it('Object.prototype上被污染之log、info、logWarn、warn、logError、error不是記錄器之成員: 記錄器無自有成員時不採用(修前被讀到而記錄轉給污染者)', function() {
        let hits = withPollution(['log', 'info', 'logWarn', 'warn', 'logError', 'error'], () => {
            logAiOutcome({ result: RES_WARN, log: {} })
        })
        assert.strict.deepEqual(hits, [])
    })

    it('記錄器自有之成員優先且照用; 污染之同名成員不被呼叫(WARN無專屬成員時退用自有之info, 亦不退用污染之warn)', function() {
        let lines = []
        let lg = { info: (m) => lines.push(['info', m]) }
        let hits = withPollution(['log', 'warn', 'logWarn'], () => {
            logAiOutcome({ result: RES_WARN, log: lg })
        })
        assert.strict.deepEqual(hits, [])
        assert.strict.deepEqual(lines.map((x) => x[0]), ['info', 'info']) //使用AI一行＋遞補歷程一行(WARN退用info)
    })

    it('class-based記錄器(成員在類別之原型上)、函數記錄器(成員為自有屬性)、console式(自有成員)皆照用, this維持為記錄器', function() {
        class Lg {
            constructor() {
                this.lines = []
            }

            info(m) {
                this.lines.push(m)
            }
        }
        let a = new Lg()
        logAiOutcome({ result: RES, log: a })
        let lines = []
        let f = function() {}
        f.info = (m) => lines.push(m)
        logAiOutcome({ result: RES, log: f })
        assert.strict.deepEqual([a.lines.length, lines.length], [1, 1])
    })

    it('成員只讀一次(有狀態之getter): 每行日誌讀取該成員1次(修前偵測與呼叫各讀一次, 共2次); getter之this為記錄器', function() {
        let reads = []
        let lg = {
            get info() {
                reads.push(this)
                return () => {}
            },
        }
        logAiOutcome({ result: RES, log: lg })
        assert.strict.deepEqual([reads.length, reads[0] === lg], [1, true])
    })

    it('以Proxy包成之記錄器(只設get陷阱、無自有鍵)仍可用(沿鏈查不到時退回log[n]讀取)', function() {
        let lines = []
        let lg = new Proxy({}, {
            get(t, k) {
                return k === 'info' ? (m) => lines.push(m) : undefined
            },
        })
        logAiOutcome({ result: RES, log: lg })
        assert.strict.equal(lines.length, 1)
    })

    it('以Proxy包成、目標為無原型物件(原型鏈止於null而非Object.prototype)之記錄器仍可用(沿鏈走到null即停, 不對null取描述子而拋錯、退回log[n]; mutcheck補案)', function() {
        let lines = []
        let lg = new Proxy(Object.create(null), {
            get(t, k) {
                return k === 'info' ? (m) => lines.push(m) : undefined
            },
        })
        logAiOutcome({ result: RES, log: lg })
        assert.strict.equal(lines.length, 1)
    })

    it('原型鏈深度上限1000層(防惡意之無窮原型鏈): 成員在第999層(自身為第0層)找得到、第1000層找不到(視為無此成員); Proxy之getPrototypeOf陷阱回無窮鏈者於上限後停止並退回log[n](mutcheck補案)', function() {
        let depth = (d) => {
            let hit = []
            let o = { info: (m) => hit.push(m) }
            for (let i = 0; i < d; i++) {
                o = Object.create(o) //外層為記錄器、成員在最內層(第d層)
            }
            logAiOutcome({ result: RES, log: o })
            return hit.length
        }
        assert.strict.deepEqual([depth(0), depth(999), depth(1000), depth(1001)], [1, 1, 0, 0])
        //無窮鏈: 每次取原型回新物件; 迴圈上限後結束, 因log為Proxy而退回log[n]
        let lines = []
        let calls = 0
        let inf = new Proxy({}, {
            getPrototypeOf() {
                calls++
                return new Proxy({}, inf2)
            },
            get(t, k) {
                return k === 'info' ? (m) => lines.push(m) : undefined
            },
        })
        let inf2 = {
            getPrototypeOf() {
                calls++
                return new Proxy({}, inf2)
            },
        }
        logAiOutcome({ result: RES, log: inf })
        assert.ok(calls >= 1000 && calls <= 5000, `前提: 迴圈有走訪原型鏈且有上限(每個成員名最多1000層, 共查數個成員名; 實得${calls})`)
        assert.strict.equal(lines.length, 1, '退回log[n]')
    })

    it('成員之getter拋錯、記錄器之方法拋錯: 吞掉, 不影響呼叫端(診斷輸出不得影響結果)', function() {
        let lg1 = {}
        Object.defineProperty(lg1, 'info', { get: boom, enumerable: true })
        let lg2 = { info: boom }
        logAiOutcome({ result: RES, log: lg1 })
        logAiOutcome({ result: RES, log: lg2 })
    })

})
