import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { resolveQuotaGate, createQuotaGateState, checkGoQuota } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-goQuotaGateRejudge.test.mjs — Go用量快取只存查得之用量, 每次依該次之門檻判定(帳本 sgud/rule/rulebook_spawngate.md R-SPAWNGATE-2)
//
// 規格:
//   J1 快取期內改以另一組門檻(rollingMax／weeklyMax／monthlyMax, 含false關閉)查詢同一把金鑰: 不重查, 判定(blocked、windows、until)依該次之門檻; cached為true
//   J2 門檻不同之並行呼叫共用同一次查詢, 各依自己之門檻判定
//   J3 查詢失敗(逾時、拋錯、端點失敗、回應不可讀)照舊快取同長度且不擋, 不因門檻而異
//   J4 快取不含判定結果, 亦不含視窗之status、percent、resetsAt以外之回應內容; 使用端其後改動所回之物件不影響快取
//   J5 遞補層: 同一次呼叫內兩個條目同一把金鑰而門檻不同, 各依自己之門檻略過或派工


let KEY = 'oc_sk_test_AAAAAAAA'
let T1 = '2027-01-01T05:00:00.000Z'
let T2 = '2027-01-04T00:00:00.000Z'
let T3 = '2027-02-01T00:00:00.000Z'
let win = (percent, resetsAt, extra = {}) => ({ status: 'ok', percent, resetsAt, ...extra })
let usageOf = (r, w, m) => ({ ok: true, usage: { rolling: win(r, T1), weekly: win(w, T2), monthly: win(m, T3) } })


describe('Go用量門檻: 快取存用量, 每次依該次之門檻判定', function() {

    cliGuard()

    //mk, 共用同一狀態物件與用量查詢替身之設定產生器
    let mk = (reply) => {
        let state = createQuotaGateState()
        let n = { calls: 0 }
        let usage = async (o) => {
            n.calls++
            return typeof reply === 'function' ? reply(o) : reply
        }
        let raw = (max = {}) => ({ state, usage, now: () => 1000, ...max })
        let cfg = (max = {}) => resolveQuotaGate(raw(max))
        return { state, n, raw, cfg }
    }

    it('J1 調低門檻立即生效, 再調高立即解除: 只查一次, 後兩次cached為true', async function() {
        let m = mk(usageOf(10, 60, 20))
        let a = await checkGoQuota(m.cfg(), KEY)
        let b = await checkGoQuota(m.cfg({ weeklyMax: 50 }), KEY)
        let c = await checkGoQuota(m.cfg({ weeklyMax: 61 }), KEY)
        assert.deepEqual([a.blocked, a.reason, a.cached], [false, 'ok', false])
        assert.deepEqual([b.blocked, b.reason, b.windows, b.until, b.cached], [true, 'limit', [{ name: 'weekly', percent: 60, resetsAt: T2, limited: false }], T2, true])
        assert.deepEqual([c.blocked, c.reason, c.windows, c.until, c.cached], [false, 'ok', [], null, true])
        assert.equal(m.n.calls, 1)
    })

    it('J1 三個視窗之門檻各自依該次之值: 首次以嚴格門檻查得(擋), 其後逐一放寬或以false關閉', async function() {
        let m = mk(usageOf(70, 70, 70))
        let names = async (max) => (await checkGoQuota(m.cfg(max), KEY)).windows.map((w) => w.name)
        assert.deepEqual(await names({ rollingMax: 50, weeklyMax: 50, monthlyMax: 50 }), ['rolling', 'weekly', 'monthly'])
        assert.deepEqual(await names({ rollingMax: 80, weeklyMax: 50, monthlyMax: 50 }), ['weekly', 'monthly'])
        assert.deepEqual(await names({ rollingMax: 50, weeklyMax: false, monthlyMax: 50 }), ['rolling', 'monthly'])
        assert.deepEqual(await names({ rollingMax: 50, weeklyMax: 50, monthlyMax: 71 }), ['rolling', 'weekly'])
        assert.deepEqual(await names({}), [])
        assert.equal(m.n.calls, 1)
    })

    it('J1 端點明說被限之視窗, 取自快取時仍擋(含門檻關閉者); 月視窗之重置時刻每次皆帶', async function() {
        let u = usageOf(10, 10, 10)
        u.usage.rolling = win(100, T1, { status: 'rate-limited' })
        let m = mk(u)
        let a = await checkGoQuota(m.cfg(), KEY)
        let b = await checkGoQuota(m.cfg({ rollingMax: false }), KEY)
        assert.deepEqual([a, b].map((d) => [d.blocked, d.windows, d.monthlyResetsAt, d.cached]), [
            [true, [{ name: 'rolling', percent: 100, resetsAt: T1, limited: true }], T3, false],
            [true, [{ name: 'rolling', percent: 100, resetsAt: T1, limited: true }], T3, true],
        ])
    })

    it('J2 並行而門檻不同: 共用同一次查詢, 各依自己之門檻判定', async function() {
        let release = null
        let m = mk(() => new Promise((resolve) => {
            release = () => resolve(usageOf(60, 10, 10))
        }))
        let ps = [50, 95, 60, 61].map((rollingMax) => checkGoQuota(m.cfg({ rollingMax }), KEY))
        await new Promise((resolve) => setImmediate(resolve))
        release()
        let ds = await Promise.all(ps)
        assert.deepEqual(ds.map((d) => [d.blocked, d.cached]), [[true, false], [false, true], [true, true], [false, true]])
        assert.equal(m.n.calls, 1)
    })

    it('J3 查詢失敗: 任何門檻皆不擋, 失敗亦快取而不重查, errorType與code每次相同', async function() {
        let cases = [
            ['端點失敗', () => ({ ok: false, errorType: 'http', code: 503, error: 'x' }), 'http', 503],
            ['拋錯', () => {
                throw new Error('boom')
            }, 'other', null],
            ['回應不可讀', () => ({
                ok: true,
                get usage() {
                    throw new Error('boom')
                },
            }), 'other', null],
            ['視窗不可讀', () => ({
                ok: true,
                usage: {
                    get weekly() {
                        throw new Error('boom')
                    },
                },
            }), 'other', null],
            ['非物件', () => 'x', 'other', null],
            ['缺usage', () => ({ ok: true }), 'other', null],
            ['端點失敗而仍帶達門檻之用量', () => ({ ok: false, errorType: 'http', code: 500, usage: usageOf(99, 99, 99).usage }), 'http', 500],
        ]
        for (let [tag, reply, errorType, code] of cases) {
            let m = mk(reply)
            let ds = []
            for (let rollingMax of [95, 1, false]) {
                ds.push(await checkGoQuota(m.cfg({ rollingMax }), KEY))
            }
            let want = (cached) => ({ blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType, code, cached })
            assert.deepEqual([tag, ds, m.n.calls], [tag, [want(false), want(true), want(true)], 1])
        }
    })

    it('J3 查詢懸置: 逾時亦快取, 換門檻不重查', async function() {
        let m = mk(() => new Promise(() => {}))
        let a = await checkGoQuota(m.cfg({ timeoutMs: 10 }), KEY)
        let b = await checkGoQuota(m.cfg({ timeoutMs: 10, rollingMax: 1 }), KEY)
        assert.deepEqual([...m.state.cache.values()].map((e) => e.value), [{ ok: false, errorType: 'timeout', code: null }])
        assert.deepEqual([a, b].map((d) => [d.blocked, d.reason, d.errorType, d.code, d.cached]), [[false, 'error', 'timeout', null, false], [false, 'error', 'timeout', null, true]])
        assert.equal(m.n.calls, 1)
    })

    it('J4 快取只有各視窗之status、percent、resetsAt: 無判定結果、無其他回應內容; 使用端其後改動所回之物件不影響', async function() {
        let u = usageOf(10, 20, 30)
        u.note = 'EXTRA-TOP'
        u.usage.rolling.note = 'EXTRA-WIN'
        u.usage.other = { note: 'EXTRA-OTHER' }
        let m = mk(u)
        await checkGoQuota(m.cfg(), KEY)
        let entries = [...m.state.cache.values()]
        let dump = JSON.stringify(entries)
        assert.equal(entries.length, 1)
        for (let s of ['"percent":10', '"percent":20', '"percent":30', T1, T2, T3]) { //先證明確實傾印到用量, 下列之「不含」才有意義
            assert.ok(dump.includes(s), s)
        }
        for (let s of ['blocked', 'windows', 'EXTRA', KEY]) {
            assert.ok(!dump.includes(s), s)
        }
        u.usage.rolling.percent = 99
        u.usage.weekly = null
        u.ok = false
        let d = await checkGoQuota(m.cfg({ weeklyMax: 20 }), KEY)
        assert.deepEqual([d.blocked, d.windows.map((w) => [w.name, w.percent]), d.cached], [true, [['weekly', 20]], true])
    })

    it('J4 快取之值逐鍵: 型別不符之欄位為null, 非物件或缺漏之視窗不列; 失敗者只有ok、errorType、code, 缺漏為null', async function() {
        let cases = [
            ['成功', () => usageOf(10, 20, 30), usageOf(10, 20, 30)],
            ['欄位型別不符', () => ({ ok: true, usage: { rolling: { status: 1, percent: 'abc', resetsAt: 5 }, weekly: 'x', monthly: {} } }), { ok: true, usage: { rolling: { status: null, percent: null, resetsAt: null }, monthly: { status: null, percent: null, resetsAt: null } } }],
            ['端點失敗', () => ({ ok: false, errorType: 'http', code: 503, usage: usageOf(99, 99, 99).usage }), { ok: false, errorType: 'http', code: 503 }],
            ['缺usage', () => ({ ok: true }), { ok: false, errorType: null, code: null }],
            ['回傳非物件', () => 'x', { ok: false, errorType: null, code: null }],
            ['拋錯', () => {
                throw new Error('boom')
            }, { ok: false, errorType: 'other', code: null }],
            ['回應不可讀', () => ({
                ok: true,
                get usage() {
                    throw new Error('boom')
                },
            }), { ok: false, errorType: 'other', code: null }],
        ]
        for (let [tag, reply, want] of cases) {
            let m = mk(reply)
            await checkGoQuota(m.cfg(), KEY)
            assert.deepEqual([tag, [...m.state.cache.values()].map((e) => e.value)], [tag, [want]])
        }
    })

    describe('J5 遞補層', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('fake-go-rejudge')
        })
        after(function() {
            fake.clean()
        })

        let entry = (id, quotaGate) => ({ id, kind: 'opencode', provider: 'opencode-go', model: 'opencode-go/x', exe: fake.exe, keys: [KEY], quotaGate })

        it('同一次呼叫內前一條目因較低門檻略過, 後一條目門檻較高即派工; 只查一次用量', async function() {
            let m = mk(usageOf(10, 10, 60))
            let r = await dispatchAiFallback('abc', { providers: [entry('g1', m.raw({ monthlyMax: 50 })), entry('g2', m.raw({ monthlyMax: 95 }))] })
            assert.deepEqual([r.ok, r.providerId, r.tried.map((t) => [t.providerId, t.outcome])], [true, 'g2', [['g1', 'quota-skip'], ['g2', 'ok']]])
            assert.equal(m.n.calls, 1)
        })

        it('反向: 前一次呼叫照派(門檻較高), 其後以較低門檻呼叫即略過', async function() {
            let m = mk(usageOf(10, 10, 60))
            let r1 = await dispatchAiFallback('abc', { providers: [entry('g1', m.raw())] })
            let r2 = await dispatchAiFallback('abc', { providers: [entry('g1', m.raw({ monthlyMax: 50 }))] })
            assert.deepEqual([r1.ok, r2.ok, r2.errorType, r2.tried.map((t) => t.outcome)], [true, false, 'quota', ['quota-skip']])
            assert.equal(m.n.calls, 1)
        })
    })
})
