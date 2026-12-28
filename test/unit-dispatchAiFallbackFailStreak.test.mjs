import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import fakeServerForDeadlineTest from './tools/fakeServerForDeadlineTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-dispatchAiFallbackFailStreak — 持久連敗coolAfterFails與環境歸因envDown
// (2026-11-11 di402; 設計 da402-審計報告 §4.2 DA-5、§5.2〈DA〉DA-5; 帳本 sgud/rule/rulebook_cooling.md R-COOL-3)
//
// 「三次各自獨立呼叫(同一持久store)」模擬每輪一個新行程之呼叫端: 連敗存於store而非行程記憶體。判定以store之failStreak／cooling與cooled事件為準。


let MIN = 60000
let H = 3600000

function memStore(init = { cursors: {}, cooling: {} }) {
    let st = init
    return {
        get: () => st,
        set: (s) => {
            st = s
        },
        peek: () => st,
    }
}


describe('dispatchAiFallback 持久連敗與環境歸因(da402 DA-5)', function() {

    cliGuard()

    let srv = null
    let fake = null
    before(async function() {
        srv = await fakeServerForDeadlineTest()
        fake = createFakeCli('fake-di402-failstreak')
    })
    after(async function() {
        await srv.close()
        fake.clean()
    })

    let rest = (id, model, extra = {}) => ({ id, kind: 'api-openai-compat', baseURL: srv.url, model, keys: [`sk-${id}`], ...extra })
    let base = { cooldownMs: 15 * MIN, coolAfterFails: 3 }

    it('三次各自獨立呼叫(同一store)皆驗證失敗 → 第三次cooled reason streak, 帶streak、errorType、error、keys、attempted', async function() {
        let store = memStore()
        let evs = []
        for (let i = 0; i < 3; i++) {
            let ev = []
            await dispatchAiFallback('abc', { ...base, store, validate: 'json', providers: [rest('s1:bad', 'bad:s1')], onEvent: (e) => ev.push(e) })
            evs.push(ev.filter((e) => e.type === 'cooled'))
        }
        assert.strict.deepEqual(evs.map((c) => c.length), [0, 0, 1])
        let c = evs[2][0]
        assert.strict.deepEqual([c.reason, c.streak, c.errorType, c.error, c.keys, c.attempted, c.n], ['streak', 3, 'validation', 'OUTPUT_VALIDATION_FAILED', 1, 1, 1])
        assert.strict.deepEqual([store.peek().failStreak['s1:bad'].k, store.peek().cooling['s1:bad'].reason], [3, 'streak'])
    })

    //帳本R-COUNT-1: coolAfterFails為次數類(1～4294967295), 1有效、超過上限視為未給(不計數)
    it('coolAfterFails之上下界: 1即一次組盡就計連敗並冷卻; 4294967296無效=不計數', async function() {
        let run = async (coolAfterFails) => {
            let store = memStore()
            await dispatchAiFallback('abc', { cooldownMs: 15 * MIN, coolAfterFails, store, validate: 'json', providers: [rest('s1b:bad', 'bad:s1b')] })
            return [store.peek().failStreak?.['s1b:bad']?.k, store.peek().cooling['s1b:bad']?.reason]
        }
        assert.strict.deepEqual([await run(1), await run(4294967296)], [[1, 'streak'], [undefined, undefined]])
    })

    //連敗只在冷卻啟用(cooldownMs為正整數)時計
    it('cooldownMs未給或為0(冷卻未啟用)時不計連敗; 1即啟用', async function() {
        let run = async (cooldownMs) => {
            let store = memStore()
            await dispatchAiFallback('abc', { cooldownMs, coolAfterFails: 1, store, validate: 'json', providers: [rest('s1c:bad', 'bad:s1c')] })
            return store.peek().failStreak?.['s1c:bad']?.k
        }
        assert.strict.deepEqual([await run(undefined), await run(0), await run(1)], [undefined, undefined, 1])
    })

    it('全部quota-skip(attempted 0)之組盡不計連敗', async function() {
        let store = memStore()
        for (let i = 0; i < 3; i++) {
            await dispatchAiFallback('abc', {
                ...base,
                store,
                providers: [{ id: 's2:go', kind: 'opencode', provider: 'opencode-go', model: 'opencode-go/x', exe: fake.exe, keys: [`go-key-di402-s2-${i}`], quotaGate: { usage: async () => ({ ok: true, usage: { rolling: { percent: 99, resetsAt: new Date(Date.now() + H).toISOString() } } }) } }],
            })
        }
        assert.strict.deepEqual([store.peek().failStreak, store.peek().cooling['s2:go'].reason], [undefined, 'quota'])
    })

    it('各次型別皆為params之組盡不計連敗', async function() {
        let store = memStore()
        for (let i = 0; i < 3; i++) {
            await dispatchAiFallback('abc', { ...base, store, providers: [{ id: 's3:params', kind: 'no-such-kind' }] })
        }
        assert.strict.deepEqual(store.peek().failStreak, undefined)
    })

    it('成交歸零; 觸發後不歸零(其後每次再敗皆重申streak)', async function() {
        let store = memStore()
        await dispatchAiFallback('abc', { ...base, store, validate: 'json', providers: [rest('s4:x', 'bad:s4')] })
        await dispatchAiFallback('abc', { ...base, store, validate: 'json', providers: [rest('s4:x', 'bad:s4')] })
        let k2 = store.peek().failStreak['s4:x'].k
        await dispatchAiFallback('abc', { ...base, store, providers: [rest('s4:x', 'ok:s4')] }) //成交
        let afterOk = store.peek().failStreak['s4:x']
        let cs = []
        for (let i = 0; i < 4; i++) {
            let ev = []
            await dispatchAiFallback('abc', { ...base, store, validate: 'json', providers: [rest('s4:x', 'bad:s4')], onEvent: (e) => ev.push(e) })
            cs.push(ev.filter((e) => e.type === 'cooled').map((e) => e.streak))
        }
        assert.strict.deepEqual([k2, afterOk, cs, store.peek().failStreak['s4:x'].k], [2, undefined, [[], [], [3], [4]], 4])
    })

    it('envDown回true: 本次之n遞增與連敗遞增不落定(冷卻時間戳保留), 結果帶envDown: true', async function() {
        let at0 = Date.now() - 2 * H
        let store = memStore({ cursors: {}, cooling: { 's5:429': { at: at0, n: 1, reason: 'timeout' } }, failStreak: { 's5:429': { k: 1, at: at0 } } })
        let r = await dispatchAiFallback('abc', { ...base, cooldownGrowth: 4, store, envDown: async () => true, providers: [rest('s5:429', '429:s5')] })
        let st = store.peek()
        assert.strict.deepEqual([r.envDown, st.cooling['s5:429'].n, st.cooling['s5:429'].at > at0, st.failStreak['s5:429'].k], [true, 1, true, 1])
    })

    it('envDown回false、拋錯或未給: 遞增照常落定, 結果不帶envDown', async function() {
        let mk = () => memStore({ cursors: {}, cooling: { 's6:429': { at: Date.now() - 2 * H, n: 1, reason: 'timeout' } } })
        let out = []
        for (let ed of [async () => false, () => {
            throw new Error('x')
        }, undefined]) {
            let store = mk()
            let r = await dispatchAiFallback('abc', { ...base, cooldownGrowth: 4, store, envDown: ed, providers: [rest('s6:429', '429:s6')] })
            out.push([r.envDown, store.peek().cooling['s6:429'].n, store.peek().failStreak['s6:429'].k])
        }
        assert.strict.deepEqual(out, [[undefined, 2, 1], [undefined, 2, 1], [undefined, 2, 1]])
    })

    it('同一次呼叫逾時＋連敗達門檻 → 只一則cooled(reason timeout; 內建觸發優先), 連敗照計', async function() {
        let store = memStore({ cursors: {}, cooling: {}, failStreak: { 's7:hang': { k: 2, at: Date.now() } } })
        let ev = []
        await dispatchAiFallback('abc', { ...base, store, providers: [rest('s7:hang', 'hang:s7', { timeoutMs: 300 })], onEvent: (e) => ev.push(e) })
        assert.strict.deepEqual([ev.filter((e) => e.type === 'cooled').map((e) => e.reason), store.peek().failStreak['s7:hang'].k], [['timeout'], 3])
    })

    //外審terra F08: 不落定時一併還原reason——過期之quota(n 3)紀錄遇限流(n 4、rate-limit), envDown為真 → n 3、reason quota(固定視窗)
    it('envDown回true: 本次寫入之reason一併還原(quota之n 3遇429後不落定 → 仍為quota、n 3)', async function() {
        let store = memStore({ cursors: {}, cooling: { 's8:429': { at: Date.now() - 2 * H, n: 3, reason: 'quota' } } })
        let r = await dispatchAiFallback('abc', { ...base, cooldownGrowth: 4, store, envDown: async () => true, providers: [rest('s8:429', '429:s8')] })
        let rec = store.peek().cooling['s8:429']
        assert.strict.deepEqual([r.envDown, rec.n, rec.reason], [true, 3, 'quota'])
    })

    //da1829: 固定視窗之原因(quota)於視窗外覆寫reason而n不動(R-COOL-2); 規格R-COOL-3③: 本次寫入之reason仍為現值時還原為寫入前之reason, 不以n有無變動為前提
    //(另一固定視窗原因budget於寫入後即以「預算用盡」返回, 不走整鏈皆敗之詢問)
    describe('envDown回true: 次數未變而原因被覆寫者亦還原原因', function() {

        let noCredit = async () => ({
            ok: false,
            status: 400,
            headers: { get: () => null },
            text: async () => JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }),
        })
        let quotaEntry = (id) => ({ id, kind: 'api-anthropic', model: 'm', keys: [`sk-ant-${id}`], fetch: noCredit })
        let old = (n, reason) => ({ at: Date.now() - 2 * H, n, reason })
        let run = async (id, provider, rec, opt = {}) => {
            let store = memStore({ cursors: {}, cooling: rec === null ? {} : { [id]: rec } })
            let r = await dispatchAiFallback('abc', { cooldownMs: 15 * MIN, cooldownGrowth: 4, store, envDown: async () => true, providers: [provider], ...opt })
            let c = store.peek().cooling[id]
            return { r, got: [r.envDown, c.n, c.reason, Date.now() - c.at < MIN] }
        }

        it('過期之timeout(n 2)遇整組沒額度 → n 2、reason timeout(時間戳保留本次)', async function() {
            let x = await run('q1', quotaEntry('q1'), old(2, 'timeout'))
            assert.strict.deepEqual([x.r.quotaExhausted, x.got], [['q1'], [true, 2, 'timeout', true]])
        })

        it('過期之streak(n 1)遇訂閱額度達門檻而整組略過、他條目實際嘗試而敗 → n 1、reason streak', async function() {
            let quotaGate = {
                state: createQuotaGateState(),
                readers: { antigravity: async () => ({ ok: true, windows: [{ label: '5小時', usedPercent: 99, resetAt: '2099-01-01T00:00:00.000Z', scope: '' }] }) },
            }
            let store = memStore({ cursors: {}, cooling: { q2: old(1, 'streak') } })
            let r = await dispatchAiFallback('abc', {
                cooldownMs: 15 * MIN,
                store,
                quotaGate,
                envDown: async () => true,
                providers: [{ id: 'q2', kind: 'antigravity', exe: 'agy' }, rest('q2b', '500:q2')],
            })
            let c = store.peek().cooling.q2
            assert.strict.deepEqual([r.envDown, r.tried.map((t) => t.outcome), c.n, c.reason], [true, ['quota-skip', 'next-key'], 1, 'streak'])
        })

        it('對照: envDown未給或回false時, 覆寫之原因照常落定', async function() {
            for (let envDown of [undefined, async () => false]) {
                let x = await run('q3', quotaEntry('q3'), old(2, 'timeout'), { envDown })
                assert.strict.deepEqual(x.got, [undefined, 2, 'quota', true])
            }
        })

        it('本次新建之紀錄(寫入前沒有)維持本次之原因與n 1', async function() {
            let x = await run('q4', quotaEntry('q4'), null)
            assert.strict.deepEqual(x.got, [true, 1, 'quota', true])
        })

        it('視窗內之重申(原因未變)不受影響', async function() {
            let x = await run('q5', quotaEntry('q5'), { at: Date.now() - 1000, n: 2, reason: 'timeout' })
            assert.strict.deepEqual(x.got, [true, 2, 'timeout', true])
        })

        it('等待期間他呼叫已改寫原因者, 不以寫入前之原因蓋掉', async function() {
            let store = memStore({ cursors: {}, cooling: { q6: old(2, 'timeout') } })
            let r = await dispatchAiFallback('abc', {
                cooldownMs: 15 * MIN,
                store,
                providers: [quotaEntry('q6')],
                envDown: async () => {
                    store.peek().cooling.q6 = { at: Date.now(), n: 2, reason: 'rate-limit' }
                    return true
                },
            })
            assert.strict.deepEqual([r.envDown, store.peek().cooling.q6.n, store.peek().cooling.q6.reason], [true, 2, 'rate-limit'])
        })

        //同一條目於同一次呼叫內可被寫兩次(鏈內重複列出同一id): 先被改寫原因(n不動), 後於視窗外再遞增者, 還原至呼叫前之n與原因
        it('同一次呼叫內先改寫原因、後又遞增者, 還原至呼叫前之n與原因', async function() {
            let store = memStore({ cursors: {}, cooling: { q7: old(2, 'timeout') } })
            let r = await dispatchAiFallback('abc', {
                cooldownMs: 1,
                store,
                envDown: async () => true,
                providers: [quotaEntry('q7'), rest('q7', 'hang:q7', { timeoutMs: 300 })],
            })
            let c = store.peek().cooling.q7
            assert.strict.deepEqual([r.envDown, r.tried.length, c.n, c.reason], [true, 2, 2, 'timeout'])
        })

        let limited = async () => {
            await new Promise((resolve) => setTimeout(resolve, 30)) //晚於前一次寫入之視窗(cooldownMs 1)
            return { ok: false, status: 429, headers: { get: () => null }, text: async () => JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'rate limited' } }) }
        }
        let limitedEntry = (id, key) => ({ id, kind: 'api-anthropic', model: 'm', keys: [key], fetch: limited })

        //規格R-COOL-3③「減去本次之增量」: 減幾級只看本次有無遞增, 與原因是否改變、寫入幾次無關
        it('減去之級數等於本次之增量: 遞增而原因相同者減1; 寫入兩次者至多減1; 兩次皆未遞增者不減', async function() {
            let cases = [
                ['遞增而原因相同', 'rate-limit', (id) => [limitedEntry(id, 'sk-ant-a')], [3, 'rate-limit'], [2, 'rate-limit']],
                ['先遞增, 後一次不再遞增', 'timeout', (id) => [limitedEntry(id, 'sk-ant-a'), limitedEntry(id, 'sk-ant-b')], [3, 'rate-limit'], [2, 'timeout']],
                ['兩次皆只改寫原因', 'timeout', (id) => [quotaEntry(id), { ...quotaEntry(id), keys: ['sk-ant-b'] }], [2, 'quota'], [2, 'timeout']],
            ]
            for (let [tag, reason, mkProviders, wantKept, wantBack] of cases) {
                let got = []
                for (let envDown of [undefined, async () => true]) {
                    let store = memStore({ cursors: {}, cooling: { q9: old(2, reason) } })
                    let r = await dispatchAiFallback('abc', { cooldownMs: 1, store, envDown, providers: mkProviders('q9') })
                    let c = store.peek().cooling.q9
                    got.push([r.tried.length, c.n, c.reason])
                }
                let n = mkProviders('q9').length
                assert.strict.deepEqual([tag, got], [tag, [[n, ...wantKept], [n, ...wantBack]]])
            }
        })

        //規格R-COOL-3③「本次新建者維持n 1」: 他呼叫其後自n 1遞增者為n 2, 與本次何時結算無關
        it('本次新建之紀錄於等待期間已被他呼叫遞增(n 2)者, 不減去', async function() {
            let store = memStore({ cursors: {}, cooling: {} })
            let seen = null
            let r = await dispatchAiFallback('abc', {
                cooldownMs: 1,
                store,
                providers: [limitedEntry('q10', 'sk-ant-a')],
                envDown: async () => {
                    seen = store.peek().cooling.q10.n
                    store.peek().cooling.q10 = { at: Date.now(), n: 2, reason: 'rate-limit' }
                    return true
                },
            })
            let c = store.peek().cooling.q10
            assert.strict.deepEqual([r.envDown, seen, c.n, c.reason], [true, 1, 2, 'rate-limit'])
        })

        //規格R-COOL-3③「n−1(下限1)」: 等待期間紀錄已被改為n 1, 或n非整數(狀態檔由外部改寫)者
        it('還原後之n下限為1: 等待期間紀錄已改為n 1或n非整數者皆得1', async function() {
            for (let n of [1, 'x', undefined, 2.5]) {
                let store = memStore({ cursors: {}, cooling: { q11: old(2, 'timeout') } })
                let r = await dispatchAiFallback('abc', {
                    cooldownMs: 1,
                    store,
                    providers: [limitedEntry('q11', 'sk-ant-a')],
                    envDown: async () => {
                        store.peek().cooling.q11 = { at: Date.now(), n, reason: 'rate-limit' }
                        return true
                    },
                })
                let c = store.peek().cooling.q11
                assert.strict.deepEqual([String(n), r.envDown, c.n, c.reason], [String(n), true, 1, 'timeout'])
            }
        })

        it('同一次呼叫內兩次寫入之原因不同(timeout → quota → rate-limit), 還原至呼叫前之n與原因; envDown未給者為最後一次之值', async function() {
            for (let [envDown, want] of [[undefined, [3, 'rate-limit']], [async () => true, [2, 'timeout']]]) {
                let store = memStore({ cursors: {}, cooling: { q8: old(2, 'timeout') } })
                await dispatchAiFallback('abc', {
                    cooldownMs: 1,
                    store,
                    envDown,
                    providers: [quotaEntry('q8'), limitedEntry('q8', 'sk-ant-q8-2')],
                })
                let c = store.peek().cooling.q8
                assert.strict.deepEqual([c.n, c.reason], want)
            }
        })
    })

    //外審terra F03: envDown等待期間另一呼叫成交而刪除同一條目之連敗與冷卻 → 不落定時不得以舊值復活
    it('envDown等待期間另一呼叫已成交(刪除連敗與冷卻) → 不落定時不復活已刪之紀錄', async function() {
        let store = memStore({ cursors: {}, cooling: { 's9:x': { at: Date.now() - 2 * H, n: 1, reason: 'timeout' } }, failStreak: { 's9:x': { k: 1, at: Date.now() } } })
        let gate = { release: null }
        let exhausted = null
        let gotExhausted = new Promise((resolve) => {
            exhausted = resolve
        })
        let pA = dispatchAiFallback('abc', {
            ...base,
            store,
            providers: [rest('s9:x', '429:s9')],
            envDown: () => new Promise((resolve) => {
                gate.release = resolve
            }),
            onEvent: (e) => {
                if (e.type === 'group-exhausted') {
                    exhausted()
                }
            },
        })
        await gotExhausted //A已組盡(連敗k 2、冷卻n 2), 並已同步進入envDown之等待(gate.release已就緒)
        let rB = await dispatchAiFallback('abc', { ...base, store, providers: [rest('s9:x', 'ok:s9')] }) //B成交: 刪除冷卻與連敗
        assert.strict.equal(typeof gate.release, 'function')
        gate.release(true)
        let rA = await pA
        let st = store.peek()
        assert.strict.deepEqual([rB.ok, rA.envDown, st.cooling['s9:x'], (st.failStreak || {})['s9:x']], [true, true, undefined, undefined])
    })

    //外審terra F05: 連敗不依時間過期——cooldownMaxMs為30分而前一次失敗在2小時前(每兩小時一輪), 連敗仍累計
    it('連敗不依cooldownMaxMs過期: 上限30分、前次失敗於2小時前(k 2) → 本次k 3、達門檻冷卻', async function() {
        let store = memStore({ cursors: {}, cooling: {}, failStreak: { 's13:bad': { k: 2, at: Date.now() - 2 * H } } })
        let ev = []
        await dispatchAiFallback('abc', { ...base, cooldownMaxMs: 30 * MIN, store, validate: 'json', providers: [rest('s13:bad', 'bad:s13')], onEvent: (e) => ev.push(e) })
        assert.strict.deepEqual([store.peek().failStreak['s13:bad'].k, ev.filter((e) => e.type === 'cooled').map((e) => [e.reason, e.streak])], [3, [['streak', 3]]])
    })

    //外審terra F06: 同一次呼叫內新建之紀錄亦算本次之一級, 其後之觸發不再+1(視窗極短而第二把金鑰之429落在視窗外時亦然)
    it('同一次呼叫內新建紀錄後, 第二把金鑰之429即使落在視窗外亦不+1(n維持1)', async function() {
        let store = memStore()
        await dispatchAiFallback('abc', { cooldownMs: 1, cooldownGrowth: 4, store, providers: [rest('s10:429', '429:s10', { keys: ['sk-a', 'sk-b'] })] })
        assert.strict.deepEqual(store.peek().cooling['s10:429'].n, 1)
    })

    //外審terra F04: 只有未送出之參數失敗時不詢問envDown(「有實際嘗試」)
    it('只有參數失敗(未送出)之全敗不詢問envDown', async function() {
        let asked = 0
        let envDown = async () => {
            asked++
            return true
        }
        let r = await dispatchAiFallback('abc', { ...base, store: memStore(), envDown, providers: [{ id: 's11:bad', kind: 'no-such-kind' }] })
        assert.strict.deepEqual([r.errorType, asked, r.envDown], ['params', 0, undefined])
    })

    //外審terra F17(以剩餘預算封頂envDown之等待)已於2026-11-11 di402b依主控裁示撤銷: 環境歸因屬整鏈結束後之記帳, 等待恆為5秒上限, 不以剩餘預算封頂;
    //有期限情境(剩餘 ≈ 0 仍等候探測)與上限5秒之案移至 unit-dispatchAiFallbackEnvDownWait.test.mjs(原本案以「永不落定之envDown於4秒內結束」釘住已撤銷之封頂)

})
