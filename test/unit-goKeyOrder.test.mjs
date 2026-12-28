import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import dispatchAiFallbackRaw from '../src/dispatchAiFallback.mjs'
import * as gate from '../src/goQuotaGate.mjs' //命名空間匯入: 修前版無新匯出時為undefined(測試轉紅), 而非整檔載入失敗
import createAiCaller from '../src/createAiCaller.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// 規格來源: 排程第977項(使用者2026-12-07裁示: 使用者訂閱兩個Go方案, 月額度重置較近之金鑰應優先使用; 帳本R-GOKEYORDER-1)。規格表逐列對應之案以【規格r1】~【規格r5】標示:
//   r1 'monthlyReset'(預設): Go條目有2把以上金鑰, 嘗試前先查各把用量(沿用快取, 同把60秒內不重查), 依usage.monthly.resetsAt由早到晚排序; 'given'照給定順序(現行)
//   r2 某把查不到重置時刻或用量查詢失敗: 排在有值者之後; 同時刻或皆缺漏者維持給定順序(穩定排序)
//   r3 某把用量達門檻或rate-limited: 照舊被quotaGate略過, 換下一把
//   r4 只有1把金鑰、非Go條目、quotaGate:false: 不查、不排(quotaGate:false不額外發用量查詢)
//   r5 goKeyOrder給了無效值: 視為未給, 用預設(K3); 條目層優先於呼叫層
// 用量以注入函數代替端點(quotaGate.usage), 不打真端點、不用真金鑰(金鑰一律為測試用假字串)。


let KA = 'oc_sk_AAAAAAAA'
let KB = 'oc_sk_BBBBBBBB'
let KC = 'oc_sk_CCCCCCCC'
let KD = 'oc_sk_DDDDDDDD'
let KE = 'oc_sk_EEEEEEEE'

//時刻: 2026-12-07實查之形狀(第1把重置較遠、第2把較近)
let T_NEAR = '2026-12-21T00:00:00.000Z'
let T_MID = '2027-01-03T00:00:00.000Z'
let T_FAR = '2027-01-20T00:00:00.000Z'


//usageOf, 組opencodeGoUsage成功結果: monthly為[percent, resetsAt]或null(月視窗缺漏); resetsAt為undefined時視窗存在但無resetsAt鍵; rolling／weekly預設10%
let usageOf = (monthly, o = {}) => ({
    ok: true,
    provider: 'opencode-go',
    code: 200,
    usage: {
        rolling: { status: o.rollingStatus || 'ok', percent: o.rolling ?? 10, resetsAt: '2026-12-07T17:00:00.000Z' },
        weekly: { status: 'ok', percent: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
        monthly: monthly === null ? null : { status: o.monthlyStatus || 'ok', percent: monthly[0], ...(monthly[1] === undefined ? {} : { resetsAt: monthly[1] }) },
    },
    limited: false,
    limitedWindows: [],
    unknownStatus: [],
    available: true,
    nextResetAt: null,
})

let failUsage = () => ({ ok: false, errorType: 'http', code: 500, error: 'x' })

let mkStore = () => {
    let s = null
    return {
        get: () => s,
        set: (x) => {
            s = x
        },
    }
}


//mkGate, 用量讀者之注入: map為金鑰→用量結果(或回傳之函數), calls記錄每次實際查詢之金鑰, clock為可前進之假時鐘(快取以此計時)
let mkGate = (map, extra = {}) => {
    let calls = []
    let clock = { t: 1000000 }
    let qg = {
        state: gate.createQuotaGateState(),
        now: () => clock.t,
        usage: async (o) => {
            calls.push(o.key)
            let v = map[o.key]
            return typeof v === 'function' ? v() : v
        },
        ...extra,
    }
    return { qg, calls, clock }
}


//oracle: 使用端既有之取法(獨立於被測實作之參考寫法): 全部金鑰皆查, 未達門檻且未被限流者之中取月額度重置較早者; 同時刻或皆缺漏者維持清單順序(先出現者留用); 無可用者回null
let refMonthlyMs = (u) => {
    let m = u && u.ok && u.usage && typeof u.usage === 'object' && u.usage.monthly && typeof u.usage.monthly === 'object' ? u.usage.monthly : null
    let s = m ? m.resetsAt : null
    let ms = typeof s === 'string' ? Date.parse(s) : NaN
    return Number.isFinite(ms) ? ms : null
}
let refPick = (usages, mx = 95) => {
    let best = null
    usages.forEach((u, i) => {
        let ws = u && u.ok && u.usage ? Object.values(u.usage) : []
        let hot = ws.some((w) => w && typeof w.percent === 'number' && w.percent >= mx) || (u && u.limited === true)
        if (!hot) {
            let ms = refMonthlyMs(u)
            if (best === null || (ms !== null && (best.ms === null || ms < best.ms))) {
                best = { i, ms }
            }
        }
    })
    return best ? best.i : null
}


describe('goKeyOrder: OpenCode Go多把金鑰依月額度重置時刻排序(排程第977項; 帳本R-GOKEYORDER-1)', function() {

    cliGuard()

    describe('resolveGoKeyOrder: 值域、預設與條目層優先(r5)', function() {

        it('【規格r5】未給用預設monthlyReset; 兩個有效值各自成立; 條目層優先於呼叫層', function() {
            assert.strict.deepEqual(gate.resolveGoKeyOrder(undefined, undefined), 'monthlyReset')
            assert.strict.deepEqual(gate.resolveGoKeyOrder('given', undefined), 'given')
            assert.strict.deepEqual(gate.resolveGoKeyOrder(undefined, 'given'), 'given')
            assert.strict.deepEqual(gate.resolveGoKeyOrder('monthlyReset', undefined), 'monthlyReset')
            assert.strict.deepEqual(gate.resolveGoKeyOrder(undefined, 'monthlyReset'), 'monthlyReset')
            assert.strict.deepEqual(gate.resolveGoKeyOrder('monthlyReset', 'given'), 'monthlyReset')
            assert.strict.deepEqual(gate.resolveGoKeyOrder('given', 'monthlyReset'), 'given')
        })

        it('【規格r5】無效值(任何非兩個有效字串之值, 含大小寫不同、前後空白、包裝物件、陣列、已撤銷之Proxy)視為該層未給: 落到下一層, 皆無效用預設', function() {
            let revoked = Proxy.revocable({}, {})
            revoked.revoke()
            let bad = ['', 'bogus', 'MonthlyReset', 'GIVEN', ' given', 'given ', 'monthly', 1, 0, NaN, null, true, false, {}, [], ['given'], Object('given'), Symbol('given'), () => 'given', revoked.proxy]
            for (let v of bad) {
                let tag = typeof v === 'symbol'
                    ? 'symbol'
                    : typeof v === 'function'
                        ? 'function'
                        : (() => {
                            try {
                                return JSON.stringify(v)
                            }
                            catch {
                                return 'unprintable'
                            }
                        })()
                assert.strict.deepEqual([tag, gate.resolveGoKeyOrder(v, undefined)], [tag, 'monthlyReset'])
                assert.strict.deepEqual([tag, gate.resolveGoKeyOrder(undefined, v)], [tag, 'monthlyReset'])
                assert.strict.deepEqual([tag, gate.resolveGoKeyOrder(v, v)], [tag, 'monthlyReset'])
                assert.strict.deepEqual([tag, gate.resolveGoKeyOrder(v, 'given')], [tag, 'given']) //條目層無效 → 落到呼叫層
                assert.strict.deepEqual([tag, gate.resolveGoKeyOrder(v, 'monthlyReset')], [tag, 'monthlyReset'])
            }
        })
    })

    describe('judgeGoUsage／checkGoQuota: 判定結果帶月視窗重置時刻(排序之資料來源)', function() {
        let MAX95 = { rolling: 95, weekly: 95, monthly: 95 }

        it('不論是否被擋皆帶monthlyResetsAt(原字串); 月視窗缺漏、resetsAt缺漏或非字串、查詢失敗為null', function() {
            assert.strict.deepEqual(gate.judgeGoUsage(usageOf([10, T_NEAR]), MAX95).monthlyResetsAt, T_NEAR)
            let blocked = gate.judgeGoUsage(usageOf([97, T_NEAR]), MAX95)
            assert.strict.deepEqual([blocked.blocked, blocked.monthlyResetsAt], [true, T_NEAR])
            assert.strict.deepEqual(gate.judgeGoUsage(usageOf([10, undefined]), MAX95).monthlyResetsAt, null)
            assert.strict.deepEqual(gate.judgeGoUsage(usageOf(null), MAX95).monthlyResetsAt, null)
            assert.strict.deepEqual(gate.judgeGoUsage(usageOf([10, 12345]), MAX95).monthlyResetsAt, null)
            assert.strict.deepEqual(gate.judgeGoUsage(usageOf([10, '']), MAX95).monthlyResetsAt, null)
            assert.strict.deepEqual(gate.judgeGoUsage(failUsage(), MAX95).monthlyResetsAt, null)
            assert.strict.deepEqual(gate.judgeGoUsage(undefined, MAX95).monthlyResetsAt, null)
        })

        it('只取月視窗之重置時刻(rolling、weekly之resetsAt不計)', function() {
            let u = usageOf([10, undefined])
            assert.strict.deepEqual(u.usage.rolling.resetsAt !== undefined && u.usage.weekly.resetsAt !== undefined, true)
            assert.strict.deepEqual(gate.judgeGoUsage(u, MAX95).monthlyResetsAt, null)
        })

        it('查詢失敗之判定物件全欄位(新增monthlyResetsAt之外, 既有欄位不變): 不擋、reason error、無視窗、until與monthlyResetsAt為null、errorType缺漏或非字串為other、code缺漏為null', function() {
            assert.strict.deepEqual(gate.judgeGoUsage(failUsage(), MAX95), { blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType: 'http', code: 500 })
            assert.strict.deepEqual(gate.judgeGoUsage({ ok: false }, MAX95), { blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType: 'other', code: null })
            assert.strict.deepEqual(gate.judgeGoUsage({ ok: false, errorType: 7, code: 0 }, MAX95), { blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType: 'other', code: 0 })
            assert.strict.deepEqual(gate.judgeGoUsage(undefined, MAX95), { blocked: false, reason: 'error', windows: [], until: null, monthlyResetsAt: null, errorType: 'other', code: null })
        })

        it('checkGoQuota之判定(含取自快取者)保留monthlyResetsAt', async function() {
            let m = mkGate({ [KA]: usageOf([10, T_NEAR]) })
            let cfg = gate.resolveQuotaGate(m.qg)
            let d1 = await gate.checkGoQuota(cfg, KA)
            let d2 = await gate.checkGoQuota(cfg, KA)
            assert.strict.deepEqual([d1.cached, d1.monthlyResetsAt, d2.cached, d2.monthlyResetsAt, m.calls.length], [false, T_NEAR, true, T_NEAR, 1])
        })
    })

    describe('monthlyResetMsOf／orderGoKeys: 排序純函數(r1、r2)', function() {
        let D = (s) => ({ monthlyResetsAt: s })

        it('monthlyResetMsOf: 可解析之字串回毫秒; 缺漏、null判定、非字串、無法解析回null', function() {
            assert.strict.deepEqual(gate.monthlyResetMsOf(D(T_NEAR)), Date.parse(T_NEAR))
            assert.strict.deepEqual(gate.monthlyResetMsOf(D('2026-12-21T08:00:00+08:00')), Date.parse(T_NEAR))
            for (let d of [null, undefined, {}, D(null), D(''), D('not-a-date'), D(123), D({}), D(NaN), 'x', 5]) {
                assert.strict.deepEqual([String(d), gate.monthlyResetMsOf(d)], [String(d), null])
            }
        })

        it('【規格r1】由早到晚排序(索引即金鑰索引)', function() {
            assert.strict.deepEqual(gate.orderGoKeys([D(T_MID), D(T_NEAR)]), [1, 0])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_FAR), D(T_MID), D(T_NEAR)]), [2, 1, 0])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_NEAR), D(T_MID), D(T_FAR)]), [0, 1, 2])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_MID), D(T_FAR), D(T_NEAR)]), [2, 0, 1])
            assert.strict.deepEqual(gate.orderGoKeys([]), [])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_NEAR)]), [0])
        })

        it('【規格r2】查不到重置時刻(null、查詢失敗、缺漏、無法解析)排在有值者之後, 彼此維持給定順序', function() {
            assert.strict.deepEqual(gate.orderGoKeys([null, D(T_FAR), D('bad'), D(T_NEAR), D(null)]), [3, 1, 0, 2, 4])
            assert.strict.deepEqual(gate.orderGoKeys([null, null, D(T_MID)]), [2, 0, 1])
            assert.strict.deepEqual(gate.orderGoKeys([D('x'), {}, null]), [0, 1, 2])
        })

        it('【規格r2】同時刻(含同一時刻之不同字串寫法)維持給定順序(穩定排序); 與較早者混排時各組內仍維持', function() {
            assert.strict.deepEqual(gate.orderGoKeys([D(T_MID), D(T_MID), D(T_MID)]), [0, 1, 2])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_NEAR), D('2026-12-21T08:00:00+08:00'), D('2026-12-21T00:00:00Z')]), [0, 1, 2])
            assert.strict.deepEqual(gate.orderGoKeys([D(T_FAR), D(T_NEAR), D(T_MID), D(T_NEAR), D(T_MID)]), [1, 3, 2, 4, 0])
        })

        it('不改輸入; 回傳為0至n-1之排列', function() {
            let ds = [D(T_FAR), null, D(T_NEAR), D('bad')]
            let snap = JSON.stringify(ds)
            let o = gate.orderGoKeys(ds)
            assert.strict.deepEqual(JSON.stringify(ds), snap)
            assert.strict.deepEqual([...o].sort(), [0, 1, 2, 3])
        })

        it('隨機對拍獨立之參考寫法(以(時刻,索引)為鍵之全序; 缺漏視為無限大): 5000組一致', function() {
            let seed = 20261207
            let rnd = () => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return seed / 2147483648
            }
            let pool = [T_NEAR, T_MID, T_FAR, '2026-12-21T08:00:00+08:00', '2027-01-03T00:00:00Z', 'bad', '', null, undefined, 5]
            for (let c = 0; c < 5000; c++) {
                let n = 1 + Math.floor(rnd() * 6)
                let ds = Array.from({ length: n }, () => (rnd() < 0.15 ? null : D(pool[Math.floor(rnd() * pool.length)])))
                let keyOf = (d) => {
                    let ms = gate.monthlyResetMsOf(d)
                    return ms === null ? Infinity : ms
                }
                let exp = ds.map((d, i) => [keyOf(d), i]).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1)).map((x) => x[1])
                assert.strict.deepEqual([c, gate.orderGoKeys(ds)], [c, exp])
            }
        })

        it('大量金鑰(33～150把, 含大量並列與缺漏)仍與(時刻,索引)全序一致: 並列依穩定排序維持給定順序, 比較器不偏向一側(並列回1或缺漏回0之寫法僅在大陣列之合併階段才現形)', function() {
            let seed = 977
            let rnd = () => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return seed / 2147483648
            }
            let pool = [T_NEAR, T_MID, T_FAR, '2026-12-21T08:00:00+08:00', 'bad', null]
            for (let c = 0; c < 300; c++) {
                let n = 33 + Math.floor(rnd() * 118)
                let ds = Array.from({ length: n }, () => (rnd() < 0.3 ? null : D(pool[Math.floor(rnd() * pool.length)])))
                let keyOf = (d) => {
                    let ms = gate.monthlyResetMsOf(d)
                    return ms === null ? Infinity : ms
                }
                let exp = ds.map((d, i) => [keyOf(d), i]).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1)).map((x) => x[1])
                assert.strict.deepEqual([c, n, gate.orderGoKeys(ds)], [c, n, exp])
            }
        })
    })

    describe('orderWaitMsOf: 排序階段用量查詢之等候上限(預算檢查先於額度閘; 外審da977#1、#2)', function() {

        it('剩餘不足minAttemptMs回null(不排序); 恰等於minAttemptMs仍排序(等候上限至少1毫秒)', function() {
            assert.strict.deepEqual(gate.orderWaitMsOf(99, 100), null)
            assert.strict.deepEqual(gate.orderWaitMsOf(0, 100), null)
            assert.strict.deepEqual(gate.orderWaitMsOf(-5, 100), null)
            assert.strict.deepEqual(gate.orderWaitMsOf(100, 100), 1)
            assert.strict.deepEqual(gate.orderWaitMsOf(NaN, 100), null)
        })

        it('有盈餘時為「剩餘扣minAttemptMs」之半(向下取整, 至少1毫秒)', function() {
            assert.strict.deepEqual(gate.orderWaitMsOf(1000, 100), 450)
            assert.strict.deepEqual(gate.orderWaitMsOf(400, 100), 150)
            assert.strict.deepEqual(gate.orderWaitMsOf(4200, 200), 2000)
            assert.strict.deepEqual(gate.orderWaitMsOf(105, 100), 2) //盈餘5之半向下取整為2
            assert.strict.deepEqual(gate.orderWaitMsOf(103, 100), 1) //盈餘3之半向下取整為1
            assert.strict.deepEqual(gate.orderWaitMsOf(101, 100), 1) //盈餘1之半為0, 取下限1
            assert.strict.deepEqual(gate.orderWaitMsOf(60000, 20000), 20000)
        })

        it('保證排序後仍剩至少minAttemptMs: 剩餘 − 等候上限 ≥ minAttemptMs(隨機核對)', function() {
            let seed = 954
            let rnd = () => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return seed / 2147483648
            }
            for (let c = 0; c < 2000; c++) {
                let min = 1 + Math.floor(rnd() * 30000)
                let rem = min + Math.floor(rnd() * 100000)
                let w = gate.orderWaitMsOf(rem, min)
                assert.strict.deepEqual([c, Number.isInteger(w) && w >= 1, rem - w >= min || w === 1], [c, true, true])
            }
        })
    })

    describe('dispatchAiFallback整合(假CLI; 用量以注入函數代替端點)', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('fake-gokeyorder')
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        let dispatchAiFallback = (prompt, opt) => dispatchAiFallbackRaw(prompt, { store: mkStore(), ...opt })

        //goEntry, 預設2把金鑰之Go條目(假CLI)
        let goEntry = (extra = {}) => ({ id: 'ocgo:fake', kind: 'opencode', provider: 'opencode-go', model: 'opencode-go/deepseek-v4.1-flash', exe: fake.exe, keys: [KA, KB], ...extra })
        let keyUsed = () => JSON.parse(fake.lastReport().env.OPENCODE_AUTH_CONTENT)['opencode-go'].key

        //allFail, 令每把金鑰皆失敗(假CLI於注入之金鑰含此子字串時回Invalid API key): 逐把嘗試完, 由tried得完整嘗試順序
        let allFail = { extraArgs: ['--fake-fail-key=oc_sk_'] }
        let seqOf = (r) => r.tried.filter((t) => t.outcome !== 'quota-skip').map((t) => t.keyIndex)
        let types = (events) => events.map((e) => e.type)

        it('【規格r1】預設(未給goKeyOrder): 嘗試前查全部金鑰之用量(每把恰一次), 月額度重置較近者優先使用; 2026-12-07 實查之形狀(第1把8%/2027-01-03、第2把37%/2026-12-21)用第2把', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_MID]), [KB]: usageOf([37, T_NEAR]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([r.ok, r.keyIndex, keyUsed(), r.tried.map((t) => [t.keyIndex, t.outcome])], [true, 1, KB, [[1, 'ok']]])
            assert.strict.deepEqual([...calls].sort(), [KA, KB])
        })

        it('【規格r1】3把金鑰全部失敗時之完整嘗試順序為重置時刻由早到晚(中間者先於較晚者); 明給goKeyOrder: monthlyReset同預設', async function() {
            for (let explicit of [false, true]) {
                let { qg } = mkGate({ [KA]: usageOf([8, T_MID]), [KB]: usageOf([37, T_NEAR]), [KC]: usageOf([50, T_FAR]) })
                let r = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC], ...allFail })], quotaGate: qg, ...(explicit ? { goKeyOrder: 'monthlyReset' } : {}) })
                assert.strict.deepEqual([explicit, r.ok, seqOf(r)], [explicit, false, [1, 0, 2]])
            }
        })

        it('【規格r1】事件key-order: 該組首個try之前發出一次, 只帶金鑰序號與月重置時刻(ISO), 不帶金鑰; 事件、tried、結果皆不含金鑰字串', async function() {
            let { qg } = mkGate({ [KA]: usageOf([8, T_MID]), [KB]: usageOf([37, T_NEAR]), [KC]: usageOf([50, undefined]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC] })], quotaGate: qg, onEvent: (e) => events.push(e) })
            let ko = events.filter((e) => e.type === 'key-order')
            assert.strict.deepEqual(ko.length, 1)
            assert.strict.deepEqual(ko[0], { type: 'key-order', providerId: 'ocgo:fake', mode: 'monthlyReset', order: [{ keyIndex: 1, resetsAt: T_NEAR }, { keyIndex: 0, resetsAt: T_MID }, { keyIndex: 2, resetsAt: null }] })
            assert.strict.deepEqual(types(events).indexOf('key-order') < types(events).indexOf('try'), true)
            assert.strict.deepEqual(JSON.stringify([events, r.tried]).includes('oc_sk_'), false)
            assert.strict.deepEqual(JSON.stringify(r).includes('oc_sk_'), false)
        })

        it('【規格r2】查不到重置時刻者排在有值者之後: 用量查詢失敗(回失敗、reject、回undefined)、月視窗缺漏、resetsAt缺漏、無法解析; 彼此維持給定順序', async function() {
            let { qg } = mkGate({
                [KA]: () => Promise.reject(new Error('boom')),
                [KB]: usageOf(null),
                [KC]: usageOf([5, T_FAR]),
                [KD]: usageOf([5, 'not-a-date']),
                [KE]: () => undefined,
            })
            let r = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC, KD, KE], ...allFail })], quotaGate: qg })
            assert.strict.deepEqual(seqOf(r), [2, 0, 1, 3, 4])
            let m2 = mkGate({ [KA]: failUsage, [KB]: failUsage, [KC]: usageOf([5, T_MID]) })
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC] })], quotaGate: m2.qg })
            assert.strict.deepEqual([r2.ok, r2.keyIndex], [true, 2])
        })

        it('【規格r2】同時刻(含同一時刻之不同寫法)或皆缺漏者維持給定順序(穩定排序)', async function() {
            let m1 = mkGate({ [KA]: usageOf([5, T_MID]), [KB]: usageOf([5, '2027-01-03T08:00:00+08:00']), [KC]: usageOf([5, '2027-01-03T00:00:00Z']) })
            let r1 = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC], ...allFail })], quotaGate: m1.qg })
            assert.strict.deepEqual(seqOf(r1), [0, 1, 2])
            let m2 = mkGate({ [KA]: usageOf([5, T_MID]), [KB]: usageOf([5, T_NEAR]), [KC]: usageOf([5, T_NEAR]) })
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC], ...allFail })], quotaGate: m2.qg })
            assert.strict.deepEqual(seqOf(r2), [1, 2, 0])
            let m3 = mkGate({ [KA]: failUsage, [KB]: failUsage, [KC]: failUsage })
            let r3 = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC], ...allFail })], quotaGate: m3.qg })
            assert.strict.deepEqual(seqOf(r3), [0, 1, 2])
        })

        it('【規格r3】重置最近之金鑰月用量達門檻(97%)或視窗被限(rate-limited)時照舊被quotaGate略過, 換下一把(依序之次近者)', async function() {
            let m1 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([97, T_NEAR]), [KC]: usageOf([30, T_MID]) })
            let ev1 = []
            let r1 = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KB, KC] })], quotaGate: m1.qg, onEvent: (e) => ev1.push(e) })
            assert.strict.deepEqual([r1.ok, r1.keyIndex, r1.tried.map((t) => [t.keyIndex, t.outcome])], [true, 2, [[1, 'quota-skip'], [2, 'ok']]])
            let skip = ev1.find((e) => e.type === 'quota-skip')
            assert.strict.deepEqual([skip.keyIndex, skip.windows.map((w) => [w.name, w.percent]), skip.source], [1, [['monthly', 97]], 'usage-api'])
            assert.strict.deepEqual(JSON.stringify([ev1, r1.tried]).includes('oc_sk_'), false)

            let m2 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([3, T_NEAR], { monthlyStatus: 'rate-limited' }) })
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m2.qg })
            assert.strict.deepEqual([r2.ok, r2.keyIndex, r2.tried.map((t) => [t.keyIndex, t.outcome])], [true, 0, [[1, 'quota-skip'], [0, 'ok']]])

            //其他視窗(rolling)達門檻亦略過; 排序仍以月視窗為準
            let m3 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([3, T_NEAR], { rolling: 96 }) })
            let r3 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m3.qg })
            assert.strict.deepEqual([r3.ok, r3.tried.map((t) => [t.keyIndex, t.outcome])], [true, [[1, 'quota-skip'], [0, 'ok']]])

            //全部金鑰皆達門檻: 不派任何請求, quota失敗(同修前)
            let m4 = mkGate({ [KA]: usageOf([99, T_FAR]), [KB]: usageOf([98, T_NEAR]) })
            let r4 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m4.qg })
            assert.strict.deepEqual([r4.ok, r4.errorType, r4.attempts, r4.quotaExhausted, r4.tried.map((t) => [t.keyIndex, t.outcome])], [false, 'quota', 0, ['ocgo:fake'], [[1, 'quota-skip'], [0, 'quota-skip']]])
        })

        it('【規格r3】事件quota-skip之cached仍標false(本次呼叫親自查詢; 排序階段之查詢填快取、迴圈內取自快取不改變此語意)', async function() {
            let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([97, T_NEAR]) })
            let events = []
            await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual(events.filter((e) => e.type === 'quota-skip').map((e) => [e.keyIndex, e.cached]), [[1, false]])
        })

        it('【規格r1】快取共用: 單次呼叫每把金鑰只查一次(排序階段與逐把判定共用); 60秒內之第二次呼叫不重查, 滿60秒才重查', async function() {
            let { qg, calls, clock } = mkGate({ [KA]: usageOf([8, T_MID]), [KB]: usageOf([37, T_NEAR]), [KC]: usageOf([50, T_FAR]) })
            let entry = goEntry({ keys: [KA, KB, KC] })
            let store = mkStore()
            let r1 = await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store })
            assert.strict.deepEqual([r1.ok, r1.keyIndex, [...calls].sort()], [true, 1, [KA, KB, KC]])
            clock.t += 59999
            let r2 = await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store })
            assert.strict.deepEqual([r2.ok, r2.keyIndex, calls.length], [true, 1, 3]) //快取內: 仍照重置時刻排序、無新查詢
            clock.t += 1
            let r3 = await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store })
            assert.strict.deepEqual([r3.ok, r3.keyIndex, calls.length], [true, 1, 6])
        })

        it('排序之查詢失敗: quota-gate-error事件於排序階段每把只發一次(含未輪到之金鑰), 快取期間內不重發、到期重查後再發; 輪到時不重複發', async function() {
            let { qg, clock } = mkGate({ [KA]: failUsage, [KB]: usageOf([37, T_NEAR]), [KC]: failUsage })
            let entry = goEntry({ keys: [KA, KB, KC] })
            let store = mkStore()
            let ev1 = []
            let r1 = await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store, onEvent: (e) => ev1.push(e) })
            assert.strict.deepEqual([r1.ok, r1.keyIndex], [true, 1]) //B有值排第一而成交, A、C不會輪到
            assert.strict.deepEqual(ev1.filter((e) => e.type === 'quota-gate-error').map((e) => [e.providerId, e.keyIndex, e.keyId, e.errorType, e.code]), [['ocgo:fake', 0, 'ocgo:fake#0', 'http', 500], ['ocgo:fake', 2, 'ocgo:fake#2', 'http', 500]])
            let ev2 = []
            await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store, onEvent: (e) => ev2.push(e) })
            assert.strict.deepEqual(ev2.filter((e) => e.type === 'quota-gate-error').length, 0)
            clock.t += 60000
            let ev3 = []
            await dispatchAiFallback('abc', { providers: [entry], quotaGate: qg, store, onEvent: (e) => ev3.push(e) })
            assert.strict.deepEqual(ev3.filter((e) => e.type === 'quota-gate-error').map((e) => e.keyIndex), [0, 2])

            //輪到者(皆失敗之金鑰全數嘗試)亦不重複發: 2把皆查詢失敗而皆被嘗試, 事件各一
            let m2 = mkGate({ [KA]: failUsage, [KB]: failUsage })
            let ev4 = []
            await dispatchAiFallback('abc', { providers: [goEntry({ ...allFail })], quotaGate: m2.qg, onEvent: (e) => ev4.push(e) })
            assert.strict.deepEqual(ev4.filter((e) => e.type === 'quota-gate-error').map((e) => e.keyIndex), [0, 1])
            assert.strict.deepEqual(ev4.filter((e) => e.type === 'try').map((e) => e.keyIndex), [0, 1])
        })

        it('【規格r1】monthlyReset不套游標輪替(排序結果即嘗試順序): 游標在第2把時, 皆查不到重置時刻者仍自第1把起; 有重置時刻者依時刻', async function() {
            let id = 'ocgo:fake'
            let mkS = () => {
                let st = { cursors: { [id]: 1 } }
                return {
                    get: () => st,
                    set: (x) => {
                        st = x
                    }
                }
            }
            let m1 = mkGate({ [KA]: failUsage, [KB]: failUsage })
            let r1 = await dispatchAiFallback('abc', { providers: [goEntry({ ...allFail })], quotaGate: m1.qg, store: mkS() })
            assert.strict.deepEqual(seqOf(r1), [0, 1])
            let m2 = mkGate({ [KA]: failUsage, [KB]: failUsage })
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry({ ...allFail })], quotaGate: m2.qg, store: mkS(), goKeyOrder: 'given' })
            assert.strict.deepEqual(seqOf(r2), [1, 0]) //'given': 照舊自游標(第2把)起輪替
        })

        it('【規格r1】goKeyOrder: \'given\' 照給定順序(自游標起輪替)、只查實際輪到之金鑰、不發key-order; 與修前行為相同', async function() {
            let m = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let store = mkStore()
            let ev1 = []
            let r1 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m.qg, store, goKeyOrder: 'given', onEvent: (e) => ev1.push(e) })
            assert.strict.deepEqual([r1.ok, r1.keyIndex, m.calls], [true, 0, [KA]]) //第1把(重置較遠)照樣先用, 第2把不查
            assert.strict.deepEqual(ev1.filter((e) => e.type === 'key-order').length, 0)
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m.qg, store, goKeyOrder: 'given' })
            assert.strict.deepEqual([r2.ok, r2.keyIndex, m.calls], [true, 1, [KA, KB]]) //游標已推進至第2把
            //'given'下達門檻者照舊略過、換下一把
            let m3 = mkGate({ [KA]: usageOf([97, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let r3 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m3.qg, goKeyOrder: 'given' })
            assert.strict.deepEqual([r3.ok, r3.tried.map((t) => [t.keyIndex, t.outcome])], [true, [[0, 'quota-skip'], [1, 'ok']]])
        })

        it('【規格r5】條目層優先於呼叫層: 條目given壓過呼叫層monthlyReset、條目monthlyReset壓過呼叫層given; 條目無效值落到呼叫層', async function() {
            let first = async (entryVal, callVal) => {
                let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
                let r = await dispatchAiFallback('abc', { providers: [goEntry(entryVal === undefined ? {} : { goKeyOrder: entryVal })], quotaGate: qg, ...(callVal === undefined ? {} : { goKeyOrder: callVal }) })
                return r.keyIndex
            }
            assert.strict.deepEqual(await first('given', 'monthlyReset'), 0)
            assert.strict.deepEqual(await first('monthlyReset', 'given'), 1)
            assert.strict.deepEqual(await first('bogus', 'given'), 0)
            assert.strict.deepEqual(await first('bogus', 'monthlyReset'), 1)
            assert.strict.deepEqual(await first(undefined, 'given'), 0)
        })

        it('【規格r5】無效值(呼叫層與條目層)視為未給, 用預設monthlyReset', async function() {
            let revoked = Proxy.revocable({}, {})
            revoked.revoke()
            for (let v of ['', 'bogus', 'MonthlyReset', 'GIVEN', 1, 0, null, true, false, {}, [], ['given'], Object('given'), revoked.proxy]) {
                let tag = (() => {
                    try {
                        return JSON.stringify(v)
                    }
                    catch {
                        return 'unprintable'
                    }
                })()
                let m1 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
                let r1 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m1.qg, goKeyOrder: v })
                assert.strict.deepEqual(['call', tag, r1.ok, r1.keyIndex], ['call', tag, true, 1])
                let m2 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
                let r2 = await dispatchAiFallback('abc', { providers: [goEntry({ goKeyOrder: v })], quotaGate: m2.qg })
                assert.strict.deepEqual(['entry', tag, r2.ok, r2.keyIndex], ['entry', tag, true, 1])
            }
        })

        it('【規格r4】只有1把金鑰: 不排(無key-order)、不額外查詢(僅逐把判定之1次)', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_FAR]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA] })], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([r.ok, r.keyIndex, calls, events.filter((e) => e.type === 'key-order').length], [true, 0, [KA], 0])
        })

        it('【規格r4】非Go條目(provider不是opencode-go、kind不是opencode): 不查、不排、照舊游標輪替', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let events = []
            let store = mkStore()
            let p1 = { id: 'oc:plain', kind: 'opencode', provider: 'opencode', exe: fake.exe, keys: [KA, KB], ...allFail }
            let p2 = { id: 'cl:plain', kind: 'claude', provider: 'opencode-go', exe: fake.exe, keys: [KA, KB], extraArgs: ['--fake-exit=1'] }
            let r = await dispatchAiFallback('abc', { providers: [p1, p2], quotaGate: qg, store, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([calls, events.filter((e) => e.type === 'key-order' || e.type === 'quota-skip').length], [[], 0])
            assert.strict.deepEqual(r.tried.filter((t) => t.providerId === 'oc:plain').map((t) => t.keyIndex), [0, 1])
        })

        it('【規格r4】quotaGate: false(呼叫層或條目層): 不查(用量讀者零呼叫)、不排(給定順序、無key-order)', async function() {
            let m = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let ev1 = []
            let r1 = await dispatchAiFallback('abc', { providers: [goEntry({ ...allFail })], quotaGate: false, onEvent: (e) => ev1.push(e) })
            assert.strict.deepEqual([seqOf(r1), ev1.filter((e) => e.type === 'key-order').length], [[0, 1], 0])
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry({ ...allFail, quotaGate: false })], quotaGate: m.qg })
            assert.strict.deepEqual([seqOf(r2), m.calls], [[0, 1], []])
        })

        it('條目已判params失敗(如exe給了無效值): 不查用量, 不排序(R-SAFEOPT-1 規則14)', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry({ exe: 123 })], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([r.ok, r.errorType, calls.length, events.filter((e) => e.type === 'key-order').length], [false, 'params', 0, 0])
        })

        it('用量讀者之時鐘注入拋錯(判定函數reject)時不拋出: 該把視同查不到重置時刻, 照給定順序嘗試', async function() {
            let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) }, {
                now: () => {
                    throw new Error('clock boom')
                }
            })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([r.ok, r.keyIndex], [true, 0])
            //注入函數拋錯無errorType可報, 同修前不發quota-gate-error(該事件只對「用量端點失敗」之金鑰發); key-order照發(兩把皆查不到重置時刻)(外審da977#3)
            assert.strict.deepEqual(events.filter((e) => e.type === 'quota-gate-error').length, 0)
            assert.strict.deepEqual(events.filter((e) => e.type === 'key-order').map((e) => e.order), [[{ keyIndex: 0, resetsAt: null }, { keyIndex: 1, resetsAt: null }]])
        })

        it('有budgetMs時排序之查詢受預算約束且為首次嘗試留預算: 一把用量讀者懸置不致拖到讀者自身之逾時, 亦不餓死另一把健康之金鑰(排序等候上限為剩餘扣最低嘗試之盈餘之半; 外審da977#2)', async function() {
            //讀者逾時58000(閘門之等候為其加2000, 即60秒); 預算20000、最低嘗試10000: 排序等候上限(20000 − 10000)/2 = 5000毫秒, 其後假CLI之一次嘗試可用約15000毫秒
            let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: () => new Promise(() => {}) }, { timeoutMs: 58000 })
            let events = []
            let t0 = Date.now()
            let dtOrder = null //排序階段結束(發key-order)之時點: 其前只有同進程之查詢與計時器, 不含子行程
            let onEvent = (e) => {
                if (e.type === 'key-order') {
                    dtOrder = Date.now() - t0
                }
                events.push(e)
            }
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, budgetMs: 20000, minAttemptMs: 10000, onEvent })
            assert.strict.deepEqual([r.ok, r.keyIndex, r.tried.map((t) => [t.keyIndex, t.outcome])], [true, 0, [[0, 'ok']]], `error=${r.error}`) //懸置之那把(查不到重置時刻)排後, 健康之第1把照樣被試而成交; 修前版: 排序等滿預算後回budget而零嘗試
            assert.strict.deepEqual(dtOrder !== null && dtOrder < 7500, true, `dtOrder=${dtOrder}`) //排序只等了盈餘之半(5000毫秒, 餘裕2500); 多等4000毫秒或用盡盈餘者即超出
            let dt = Date.now() - t0
            assert.strict.deepEqual(dt < 18000, true, `dt=${dt}`) //未拖到讀者自身之逾時(60秒)亦未用盡預算(20秒)
            assert.strict.deepEqual(events.filter((e) => e.type === 'key-order').map((e) => e.order), [[{ keyIndex: 0, resetsAt: T_FAR }, { keyIndex: 1, resetsAt: null }]])
        })

        it('有budgetMs且查詢有耗時(各約30毫秒)但在等候上限內者仍參與排序(等候上限不是1毫秒): 重置較近之第2把先用, key-order帶出重置時刻', async function() {
            let slow = (u) => () => new Promise((resolve) => setTimeout(() => resolve(u), 30))
            let { qg } = mkGate({ [KA]: slow(usageOf([8, T_FAR])), [KB]: slow(usageOf([37, T_NEAR])) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, budgetMs: 60000, minAttemptMs: 1000, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([r.ok, r.keyIndex], [true, 1])
            assert.strict.deepEqual(events.filter((e) => e.type === 'key-order').map((e) => e.order), [[{ keyIndex: 1, resetsAt: T_NEAR }, { keyIndex: 0, resetsAt: T_FAR }]])
        })

        it('【DA-3】預算不足一次最低嘗試(預算100、minAttemptMs 5000)而Go條目有2把金鑰: 預算檢查先於額度閘, 為排序之用量查詢0次、不發key-order、直接budget-out(外審da977#1)', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, budgetMs: 100, minAttemptMs: 5000, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([calls, r.ok, r.errorType, r.tried.map((t) => t.outcome), events.filter((e) => e.type === 'key-order').length], [[], false, 'budget', ['budget-out'], 0])
            let m0 = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let r0 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: m0.qg, budgetMs: 0 })
            assert.strict.deepEqual([m0.calls, r0.ok, r0.errorType, r0.tried.map((t) => t.outcome)], [[], false, 'budget', ['budget-out']])
        })

        it('中止(shouldStop已為true)時不為排序而查用量: 用量查詢0次、不發key-order、於首個嘗試邊界回aborted(外審da977#7)', async function() {
            let { qg, calls } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let events = []
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, shouldStop: () => true, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual([calls, r.ok, r.errorType, r.tried.map((t) => t.outcome), events.filter((e) => e.type === 'key-order').length], [[], false, 'aborted', ['aborted'], 0])
        })

        it('key-order於全部查不到重置時刻(順序不變)時仍發出一次: order為給定順序、resetsAt全為null(外審da977#4)', async function() {
            let { qg } = mkGate({ [KA]: failUsage, [KB]: failUsage })
            let events = []
            await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, onEvent: (e) => events.push(e) })
            assert.strict.deepEqual(events.filter((e) => e.type === 'key-order').map((e) => e.order), [[{ keyIndex: 0, resetsAt: null }, { keyIndex: 1, resetsAt: null }]])
        })

        it('同一金鑰字串重複給兩次: quota-skip之cached語意與given相同(首把親自查詢為false、次把共用快取為true), 不因排序而改變(外審da977#6)', async function() {
            let seen = {}
            for (let mode of ['monthlyReset', 'given']) {
                let { qg } = mkGate({ [KA]: usageOf([97, T_NEAR]) })
                let events = []
                await dispatchAiFallback('abc', { providers: [goEntry({ keys: [KA, KA] })], quotaGate: qg, goKeyOrder: mode, onEvent: (e) => events.push(e) })
                seen[mode] = events.filter((e) => e.type === 'quota-skip').map((e) => [e.keyIndex, e.cached])
            }
            assert.strict.deepEqual(seen, { monthlyReset: [[0, false], [1, true]], given: [[0, false], [1, true]] })
        })

        it('成交後游標照舊前進(排序結果不套游標, 但成交之金鑰索引+1仍寫入store; README第121條②): 第2把成交 → 游標回第1把(取模)', async function() {
            let id = 'ocgo:fake'
            let st = { cursors: {} }
            let store = {
                get: () => st,
                set: (x) => {
                    st = x
                }
            }
            let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            let r = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg, store })
            assert.strict.deepEqual([r.ok, r.keyIndex, st.cursors[id]], [true, 1, 0])
            let { qg: qg2 } = mkGate({ [KA]: usageOf([8, T_NEAR]), [KB]: usageOf([37, T_FAR]) })
            let r2 = await dispatchAiFallback('abc', { providers: [goEntry()], quotaGate: qg2, store })
            assert.strict.deepEqual([r2.ok, r2.keyIndex, st.cursors[id]], [true, 0, 1])
        })

        it('與使用端既有取法對拍(獨立參考寫法): 隨機用量組(2~4把金鑰, 含達門檻、被限、失敗、缺漏)所選金鑰一致; 全部達門檻者皆不派', async function() {
            let seed = 977
            let rnd = () => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return seed / 2147483648
            }
            let resets = [T_NEAR, T_MID, T_FAR, '2027-01-03T08:00:00+08:00', undefined, 'bad']
            let keysAll = [KA, KB, KC, KD]
            let genOne = () => {
                let c = rnd()
                if (c < 0.1) {
                    return failUsage()
                }
                if (c < 0.2) {
                    return usageOf(null)
                }
                let pct = rnd() < 0.25 ? 96 + Math.floor(rnd() * 5) : Math.floor(rnd() * 90)
                let rs = resets[Math.floor(rnd() * resets.length)]
                let o = {}
                if (rnd() < 0.08) {
                    o.monthlyStatus = 'rate-limited'
                }
                let u = usageOf([pct, rs], o)
                if (o.monthlyStatus) {
                    u.limited = true
                }
                return u
            }
            let picked = 0
            let none = 0
            for (let c = 0; c < 40; c++) {
                let n = 2 + Math.floor(rnd() * 3)
                let ks = keysAll.slice(0, n)
                let us = ks.map(() => genOne())
                let exp = refPick(us)
                let { qg } = mkGate(Object.fromEntries(ks.map((k, i) => [k, us[i]])))
                let r = await dispatchAiFallback('abc', { providers: [goEntry({ keys: ks })], quotaGate: qg })
                if (exp === null) {
                    none++
                    assert.strict.deepEqual([c, r.ok, r.errorType, r.attempts], [c, false, 'quota', 0])
                }
                else {
                    picked++
                    assert.strict.deepEqual([c, r.ok, r.keyIndex], [c, true, exp])
                }
            }
            assert.strict.deepEqual([picked >= 10, none >= 1], [true, true]) //語料鑑別力: 兩種結局皆出現
        })
    })

    describe('createAiCaller轉傳goKeyOrder', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('fake-gokeyorder-caller')
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        let mkCaller = (extra) => {
            let { qg } = mkGate({ [KA]: usageOf([8, T_FAR]), [KB]: usageOf([37, T_NEAR]) })
            return createAiCaller({
                env: { OPENCODE_GO_KEYS: `${KA},${KB}` },
                pick: ['ocgo:opencode-go/deepseek-v4.1-flash'],
                exes: { opencode: fake.exe },
                store: mkStore(),
                quotaGate: qg,
                ...extra,
            })
        }

        it('預設(未給)與明給monthlyReset: 重置較近之第2把先用; given: 第1把先用; 無效值用預設', async function() {
            let keyIdx = async (extra) => {
                let c = mkCaller(extra)
                let r = await c.callAI('abc')
                assert.strict.deepEqual(r.ok, true)
                return r.keyIndex
            }
            assert.strict.deepEqual(await keyIdx({}), 1)
            assert.strict.deepEqual(await keyIdx({ goKeyOrder: 'monthlyReset' }), 1)
            assert.strict.deepEqual(await keyIdx({ goKeyOrder: 'given' }), 0)
            assert.strict.deepEqual(await keyIdx({ goKeyOrder: 'bogus' }), 1)
            assert.strict.deepEqual(await keyIdx({ goKeyOrder: null }), 1)
        })
    })
})
