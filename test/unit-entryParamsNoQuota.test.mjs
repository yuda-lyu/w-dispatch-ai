import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import dispatchAiFallback, { keyFingerprint } from '../src/dispatchAiFallback.mjs'
import dispatchAntigravity from '../src/dispatchAntigravity.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import { checkSafeOpts, readMergeableConfig } from '../src/readSafeOpt.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-entryParamsNoQuota.test.mjs — 條目之選項無效者: 不起用量查詢、不起子行程、不送請求, 錯誤類別維持params(帳本 sgud/rule/rulebook_safeopt.md R-SAFEOPT-1 規則14)
//
// 規格(條目層已判params失敗者, 於遞補層之每個分支皆照params處置):
//   N1 Go條目(單把與多把金鑰): 不論用量是否達門檻, 用量查詢0次、無try／quota-skip／quota-gate-error／key-order事件、結果errorType為params、不帶quotaExhausted
//   N2 訂閱類條目(claude無金鑰、codex、antigravity): 同上, 額度讀者0次, 不寫額度帳
//   N3 金鑰為本次呼叫已知沒額度者: 選項無效之條目仍以params失敗(不改記為skip-key), quotaExhausted不含它
//   N4 金鑰冷卻(沒額度)之重排不作用於選項無效之條目(不改寫狀態)
//   N5 選項之間互相衝突而轉接器必以params拒絕者(agy之readOnly與--settings、stdin傳法與其衝突旗標、argv傳法與過長提示詞; opencode之continueLoopOnDeny與非JSON物件之config字串)同N1、N2,
//      訊息與直接呼叫轉接器者逐字相同
//   N6 對照: 選項有效之條目照舊查用量並依門檻略過
//   N7 checkSafeOpts對opt之各鍵、extraArgs之長度與各元素皆只讀一次, 衝突之判定用已檢查之同一份值


let KEY1 = 'oc_sk_test_AAAAAAAA'
let KEY2 = 'oc_sk_test_BBBBBBBB'
let AK = 'sk-ant-test-000000000001'
let RESET = '2099-01-01T00:00:00.000Z'
let QUOTA_EVENTS = ['try', 'quota-skip', 'quota-gate-error', 'key-order', 'quota-ledger-void', 'skip-key']


//mkGate, 用量查詢與三家額度讀者之替身(計次), 用量一律為pct
let mkGate = (pct) => {
    let n = { go: 0, sub: 0 }
    let w = { status: 'ok', percent: pct, resetsAt: RESET }
    let reader = async () => {
        n.sub++
        return { ok: true, windows: [{ label: '5小時', usedPercent: pct, resetAt: RESET, scope: '' }] }
    }
    let quotaGate = {
        state: createQuotaGateState(),
        usage: async () => {
            n.go++
            return { ok: true, usage: { rolling: w, weekly: w, monthly: w } }
        },
        readers: { claude: reader, codex: reader, antigravity: reader },
    }
    return { n, quotaGate }
}


describe('條目之選項無效: 不查用量、不改判為額度用盡', function() {

    cliGuard()

    let fake = null
    before(function() {
        fake = createFakeCli('fake-entry-params')
    })
    after(function() {
        fake.clean()
    })

    let go = (extra) => ({ id: 'g', kind: 'opencode', provider: 'opencode-go', model: 'opencode-go/x', exe: fake.exe, keys: [KEY1], ...extra })

    //run, 以用量pct派一個條目, 回傳判定所需各項
    let run = async (entry, pct, prompt = 'abc') => {
        let m = mkGate(pct)
        let state = { cursors: {}, cooling: {} }
        let evs = []
        let r = await dispatchAiFallback(prompt, {
            providers: [entry],
            quotaGate: m.quotaGate,
            cooldownMs: 60000,
            store: { get: () => state, set: () => {} },
            onEvent: (e) => evs.push(e.type),
        })
        return { r, calls: m.n.go + m.n.sub, evs: evs.filter((t) => QUOTA_EVENTS.includes(t)), state }
    }

    //same, 兩種用量下皆為params且未查用量
    let same = async (tag, entry, prompt) => {
        for (let pct of [0, 99]) {
            let x = await run(entry, pct, prompt)
            assert.deepEqual(
                [tag, pct, x.calls, x.r.ok, x.r.errorType, x.r.quotaExhausted, x.evs, x.r.tried.map((t) => [t.outcome, t.errorType]), x.state.quota, x.state.cooling],
                [tag, pct, 0, false, 'params', undefined, [], [['skip-group', 'params']], undefined, {}],
            )
        }
    }

    let BAD_GO = [
        ['extraArgs非陣列', { extraArgs: 123 }],
        ['exe空字串', { exe: '' }],
        ['cwd非字串', { cwd: 5 }],
        ['env非物件', { env: 'x' }],
        ['model非字串', { model: 5 }],
        ['config非字串非物件', { config: 5 }],
        ['useStoredAuth非布林', { useStoredAuth: 'false' }],
        ['outputTokenMax非正整數', { outputTokenMax: -1 }],
    ]

    it('N1 Go條目之各選項無效: 用量0%與99%皆不查用量, 結果為params', async function() {
        for (let [tag, bad] of BAD_GO) {
            await same(tag, go(bad))
        }
    })

    it('N1 多把金鑰之Go條目(會先排序者)亦不查用量', async function() {
        await same('兩把', go({ keys: [KEY1, KEY2], extraArgs: 123 }))
        await same('兩把given', go({ keys: [KEY1, KEY2], extraArgs: 123, goKeyOrder: 'given' }))
    })

    it('N1 keys含不可用之值而無有效金鑰: 同上', async function() {
        await same('keys無效', go({ keys: [123] }))
    })

    it('N2 訂閱類條目之選項無效: 不呼叫額度讀者、不寫額度帳', async function() {
        await same('claude', { id: 'c', kind: 'claude', exe: 'claude', readOnly: 'yes' })
        await same('codex', { id: 'x', kind: 'codex', exe: 'codex', sandbox: 5 })
        await same('antigravity', { id: 'a', kind: 'antigravity', exe: 'agy', addDirs: 'x' })
    })

    describe('N3、N4 Anthropic官方端點之金鑰(已知沒額度者)', function() {

        let noCredit = async () => ({
            ok: false,
            status: 400,
            headers: { get: () => null },
            text: async () => JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }),
        })
        let entry = (id, extra = {}) => ({ id, kind: 'api-anthropic', model: 'm', keys: [AK], fetch: noCredit, ...extra })

        it('N3 前一條目證實該把沒額度, 後一條目選項無效: 後者為params失敗, quotaExhausted只含前者', async function() {
            let evs = []
            let r = await dispatchAiFallback('abc', { providers: [entry('a'), entry('b', { effort: 'bad' })], onEvent: (e) => evs.push([e.providerId, e.type]) })
            assert.deepEqual(r.tried.map((t) => [t.providerId, t.outcome, t.errorType]), [['a', 'next-key', 'http'], ['b', 'skip-group', 'params']])
            assert.deepEqual([r.ok, r.providerId, r.errorType, r.error, r.quotaExhausted], [false, 'b', 'params', checkSafeOpts('api-anthropic', { effort: 'bad' }), ['a']])
            assert.ok(!evs.some(([id, type]) => id === 'b' && ['try', 'skip-key'].includes(type)))
        })

        it('N3 對照: 後一條目選項有效者照舊略過該把(skip-key)', async function() {
            let r = await dispatchAiFallback('abc', { providers: [entry('a'), entry('b')] })
            assert.deepEqual([r.tried.map((t) => [t.providerId, t.outcome]), r.quotaExhausted], [[['a', 'next-key'], ['b', 'skip-key']], ['a', 'b']])
        })

        it('N4 金鑰冷卻紀錄: 選項無效之條目不重排金鑰、不改寫過期之紀錄; 選項有效者照舊清除過期紀錄', async function() {
            let one = async (extra) => {
                let sets = 0
                let fp = keyFingerprint(AK)
                let state = { cursors: {}, cooling: {}, keyCooling: { [fp]: 1 } } //1970年起算, 早已過期
                let r = await dispatchAiFallback('abc', {
                    providers: [entry('b', { keys: [AK, 'sk-ant-test-000000000002'], ...extra })],
                    cooldownMs: 60000,
                    store: {
                        get: () => state,
                        set: () => {
                            sets++
                        },
                    },
                })
                return [r.errorType, state.keyCooling[fp] === 1, sets > 0]
            }
            assert.deepEqual([await one({ effort: 'bad' }), await one({})], [['params', true, false], ['http', false, true]])
        })
    })

    describe('N5 選項互相衝突', function() {

        let LONG = 'x'.repeat(30001)

        it('agy: 三種衝突皆不呼叫額度讀者, 訊息同直接呼叫轉接器', async function() {
            let cases = [
                ['readOnly與--settings', { readOnly: true, extraArgs: ['--settings', '{}'] }, 'abc', /^extraArgs contains --settings, which conflicts with readOnly/],
                ['stdin與--print', { promptVia: 'stdin', extraArgs: ['--print'] }, 'abc', /^extraArgs contains a flag that conflicts with the stdin prompt path .*promptVia 'stdin'/],
                ['auto過長走stdin與--output-format', { extraArgs: ['--output-format=json'] }, LONG, /^extraArgs contains a flag that conflicts with the stdin prompt path .*promptVia 'auto'/],
                ['promptVia無效視同auto', { promptVia: 'pipe', extraArgs: ['-p'] }, LONG, /^extraArgs contains a flag that conflicts with the stdin prompt path .*promptVia 'auto'/],
                ['argv與過長提示詞', { promptVia: 'argv' }, LONG, /^prompt too long \(30001 chars > 30000\)/],
            ]
            for (let [tag, o, prompt, re] of cases) {
                let entry = { id: 'a', kind: 'antigravity', exe: 'agy', ...o }
                await same(tag, entry, prompt)
                let direct = await dispatchAntigravity(prompt, { ...o, exe: fake.exe })
                let r = (await run(entry, 99, prompt)).r
                assert.match(direct.error, re)
                assert.deepEqual([tag, r.error, r.errorType, r.attempts], [tag, direct.error, direct.errorType, direct.attempts])
            }
        })

        it('agy: 不衝突者照舊(短提示詞之auto可帶--print以外之旗標, readOnly為false可自帶--settings; 上限內之argv)', async function() {
            let ok = [
                [{ extraArgs: ['--output-format=json'] }, 'abc'],
                [{ readOnly: false, extraArgs: ['--settings', '{}'] }, 'abc'],
                [{ readOnly: true, extraArgs: ['--verbose'] }, 'abc'],
                [{ promptVia: 'argv' }, 'x'.repeat(30000)],
                [{ promptVia: 'stdin' }, LONG],
            ]
            assert.deepEqual(ok.map(([o, prompt]) => checkSafeOpts('antigravity', o, { promptLength: prompt.length })), ok.map(() => ''))
        })

        it('opencode: continueLoopOnDeny而config字串不是JSON物件者不查用量, 訊息同直接呼叫轉接器; 未開該選項者照舊原樣傳入', async function() {
            for (let config of ['not json', '[1]', '5', 'null']) {
                let o = { config, continueLoopOnDeny: true }
                await same(config, go(o))
                let direct = await dispatchOpencode('abc', { ...o, exe: fake.exe })
                assert.deepEqual([checkSafeOpts('opencode', o), direct.errorType], [direct.error, 'params'])
            }
            let ok = [{ config: 'not json' }, { config: '{"a":1}', continueLoopOnDeny: true }, { config: '', continueLoopOnDeny: true }, { config: {}, continueLoopOnDeny: true }, { continueLoopOnDeny: true }, { config: 'not json', continueLoopOnDeny: 'true' }]
            assert.deepEqual(ok.map((o) => checkSafeOpts('opencode', o)), ok.map(() => ''))
        })

        it('opencode: 可併入設定之config取得之物件: 物件原樣、JSON物件字串為解析結果、未給或空字串為空物件; 不可用者base為null', function() {
            let o = { a: 1 }
            let err = 'config must be a JSON object (string) when continueLoopOnDeny is true'
            assert.deepEqual([o, '{"a":{"b":2}}', undefined, '', 'not json', '[1]', 'null'].map((v) => readMergeableConfig(v)), [
                { base: { a: 1 }, err: '' },
                { base: { a: { b: 2 } }, err: '' },
                { base: {}, err: '' },
                { base: {}, err: '' },
                { base: null, err },
                { base: null, err },
                { base: null, err },
            ])
            assert.ok(readMergeableConfig(o).base === o)
        })
    })

    describe('N7 各鍵只讀一次', function() {

        //countArr, 陣列之各元素與長度以Proxy計次(陣列以索引讀取, 經get陷阱); later為各鍵第2次起所回之值(未列者同第1次)
        let countArr = (target, later = {}) => {
            let n = {}
            let p = new Proxy(target, {
                get: (t, k, rcv) => {
                    n[k] = (n[k] ?? 0) + 1
                    return n[k] > 1 && Object.hasOwn(later, k) ? later[k] : Reflect.get(t, k, rcv)
                },
            })
            return { p, n }
        }

        //countObj, 物件之各鍵以自有可列舉之存取器計次(ownRead取屬性描述子而不經Proxy之get陷阱, 以Proxy量不到); later同上
        let countObj = (src, later = {}) => {
            let n = {}
            let p = {}
            for (let k of Object.keys(src)) {
                n[k] = 0
                Object.defineProperty(p, k, {
                    enumerable: true,
                    get: () => {
                        n[k]++
                        return n[k] > 1 && Object.hasOwn(later, k) ? later[k] : src[k]
                    },
                })
            }
            return { p, n }
        }

        let kinds = {
            antigravity: { readOnly: true, promptVia: 'argv', effort: 'high' },
            claude: { readOnly: true, effort: 'high' },
            opencode: { continueLoopOnDeny: true, config: '{"a":1}', key: 'k', provider: 'p' },
            codex: { sandbox: 'read-only' },
        }
        for (let kind of Object.keys(kinds)) {
            it(`${kind}: opt之各鍵與extraArgs之長度、各元素各讀一次`, function() {
                let args = countArr(['--a', '--b'])
                let opt = countObj({ ...kinds[kind], extraArgs: args.p })
                assert.equal(checkSafeOpts(kind, opt.p), '')
                assert.deepEqual(opt.n, Object.fromEntries([...Object.keys(kinds[kind]), 'extraArgs'].map((k) => [k, 1])))
                assert.deepEqual([args.n.length, args.n[0], args.n[1]], [1, 1, 1])
            })
        }

        it('再次讀取時會改變之值不影響判定: 以第一次讀得之值判出衝突', function() {
            let msg = (kind, o) => checkSafeOpts(kind, o)
            let agy = countArr(['--settings={}'], { 0: 123 })
            assert.equal(msg('antigravity', { readOnly: true, extraArgs: agy.p }), msg('antigravity', { readOnly: true, extraArgs: ['--settings={}'] }))
            assert.notEqual(msg('antigravity', { readOnly: true, extraArgs: ['--settings={}'] }), '')
            let cla = countArr(['--tools'], { 0: 123 })
            assert.equal(msg('claude', { readOnly: true, extraArgs: cla.p }), msg('claude', { readOnly: true, extraArgs: ['--tools'] }))
            assert.notEqual(msg('claude', { readOnly: true, extraArgs: ['--tools'] }), '')
            let eff = countObj({ effort: 'high', extraArgs: ['--effort'] }, { effort: '' })
            assert.equal(msg('claude', eff.p), msg('claude', { effort: 'high', extraArgs: ['--effort'] }))
            assert.notEqual(msg('claude', { effort: 'high', extraArgs: ['--effort'] }), '')
            let cfg = countObj({ continueLoopOnDeny: true, config: 'not json' }, { config: '{}' })
            assert.equal(msg('opencode', cfg.p), msg('opencode', { continueLoopOnDeny: true, config: 'not json' }))
            assert.notEqual(msg('opencode', { continueLoopOnDeny: true, config: 'not json' }), '')
        })
    })

    it('N6 對照: 選項有效之Go條目達門檻照舊查用量並略過, 未達者照派', async function() {
        let hi = await run(go({}), 99)
        let lo = await run(go({}), 0)
        assert.deepEqual([hi.calls, hi.r.errorType, hi.evs, hi.r.quotaExhausted], [1, 'quota', ['quota-skip'], ['g']])
        assert.deepEqual([lo.calls, lo.r.ok, lo.evs], [1, true, ['try']])
        let sub = await run({ id: 'a', kind: 'antigravity', exe: 'agy' }, 99)
        assert.deepEqual([sub.calls, sub.r.errorType, sub.evs], [1, 'quota', ['quota-skip']])
    })
})
