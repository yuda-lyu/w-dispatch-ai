import assert from 'assert'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import createAiCaller from '../src/createAiCaller.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import { coolEntry, coolingOf, readCoolMaxMs } from '../src/cooling.mjs'
import fakeServerForDeadlineTest from './tools/fakeServerForDeadlineTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-cooldownMaxMsReject — opt.cooldownMaxMs給了而無效即拒(2026-12-22 排程第1467項)
//
// 規格句: cooldownMaxMs決定冷卻紀錄何時被清掉(現在−at ≥ 有效視窗＋cooldownMaxMs即刪), 屬「決定刪除時機之opt」, 給了而無效(含讀取拋錯)即拒
//   (固定訊息'invalid opt.cooldownMaxMs: must be a positive integer', 不回顯輸入值); 未給(undefined、null)與有效值之行為不變;
//   不論cooldownMs有無給皆檢; 拒絕須在任何刪除或寫入之前(store不讀不寫, 既有紀錄不變)。
// 逐入口: dispatchAiFallback、coolEntry、coolingOf、createAiCaller(轉傳者)、dispatchAiWkf(經dispatchAiFallback)。


let MSG = 'invalid opt.cooldownMaxMs: must be a positive integer'

//無效值(皆非正整數; 數字字串'7d'、'0x10'亦非)
let BAD = [['\'7d\'', '7d'], ['0', 0], ['-1', -1], ['1.5', 1.5], ['Infinity', Infinity], ['NaN', NaN], ['空字串', ''], ['\'0x10\'', '0x10'], ['物件', {}], ['true', true], ['陣列', [1000]]]

//spyStore, 帶一筆遠古冷卻紀錄之store(有效設定且冷卻啟用時, 重排前之掃表會刪掉它), 並計get／set次數
function spyStore() {
    let st = { cursors: {}, cooling: { old: { at: 1000, n: 3, reason: 'timeout' } }, failStreak: {} }
    let calls = { get: 0, set: 0 }
    return {
        calls,
        get: () => {
            calls.get++
            return st
        },
        set: (s) => {
            calls.set++
            st = s
        },
        peek: () => JSON.parse(JSON.stringify(st)),
    }
}

let KEPT = { cursors: {}, cooling: { old: { at: 1000, n: 3, reason: 'timeout' } }, failStreak: {} }

//throwing, cooldownMaxMs為拋錯之存取器(訊息帶機密字樣, 不得外洩)
function throwing(base) {
    let o = { ...base }
    Object.defineProperty(o, 'cooldownMaxMs', {
        enumerable: true,
        get() {
            throw new Error('boom sk-secret-123')
        },
    })
    return o
}


describe('cooldownMaxMs給了而無效即拒(第1467項)', function() {

    cliGuard()

    let srv = null
    before(async function() {
        srv = await fakeServerForDeadlineTest()
    })
    after(async function() {
        await srv.close()
    })
    beforeEach(function() {
        srv.reset()
    })

    let rest = (id) => ({ id, kind: 'api-openai-compat', baseURL: srv.url, model: `ok:${id}`, keys: [`sk-${id}`] })

    let sent = () => Object.values(srv.requests).reduce((a, b) => a + b, 0)

    //JSDoc: 回傳{ err, maxMs(有效之正整數; 未給或err非空時為null) }
    it('readCoolMaxMs: 未給時maxMs為null; 無效時帶固定訊息而maxMs亦為null', function() {
        let read = (o) => readCoolMaxMs(getOptReader('demo', o))
        assert.strict.deepEqual([read({}), read({ cooldownMaxMs: null }), read({ cooldownMaxMs: '7d' }), read({ cooldownMaxMs: 3000 })], [{ err: '', maxMs: null }, { err: '', maxMs: null }, { err: MSG, maxMs: null }, { err: '', maxMs: 3000 }])
    })

    describe('dispatchAiFallback(設定錯誤走params失敗通道)', function() {

        for (let [label, v] of BAD) {
            it(`${label}: 冷卻啟用或未啟用皆拒 → params、固定訊息、tried空; 不起條目、store不讀不寫`, async function() {
                for (let extra of [{ cooldownMs: 1000 }, {}, { cooldownMs: 0 }]) {
                    let store = spyStore()
                    let ev = []
                    let r = await dispatchAiFallback('abc', { ...extra, cooldownMaxMs: v, store, providers: [rest('a')], onEvent: (e) => ev.push(e) })
                    assert.strict.deepEqual([r.ok, r.errorType, r.error, r.tried], [false, 'params', MSG, []])
                    assert.strict.deepEqual([store.calls.get, store.calls.set, ev.length, sent()], [0, 0, 0, 0])
                    assert.strict.deepEqual(store.peek(), KEPT)
                }
            })
        }

        it('存取器拋錯 → 同一訊息(不帶拋出之文字); 不起條目、store不讀不寫', async function() {
            let store = spyStore()
            let r = await dispatchAiFallback('abc', throwing({ cooldownMs: 1000, store, providers: [rest('a')] }))
            assert.strict.deepEqual([r.ok, r.errorType, r.error, r.tried], [false, 'params', MSG, []])
            assert.strict.deepEqual([store.calls.get, store.calls.set, sent()], [0, 0, 0])
            assert.ok(!JSON.stringify(r).includes('sk-secret'), 'getter訊息外洩')
        })

        it('未給(undefined、null)與有效值(1、數字字串)照常送出; 冷卻啟用且上限有效時掃表照舊刪除遠古紀錄(前提: 拒絕案所護之物確會被刪)', async function() {
            for (let v of [undefined, null, 1, '3600000', ' 9000 ']) {
                srv.reset()
                let store = spyStore()
                let r = await dispatchAiFallback('abc', { cooldownMs: 1000, cooldownMaxMs: v, store, providers: [rest('a')] })
                assert.strict.deepEqual([r.ok, sent()], [true, 1], String(v))
                assert.strict.equal(store.peek().cooling.old, undefined, `上限${String(v)}: 遠古紀錄應已清掉`)
            }
        })

    })

    describe('coolEntry(同步throw, 前綴coolEntry:)', function() {

        for (let [label, v] of BAD) {
            it(`${label}: throw; store不讀不寫、紀錄不變`, function() {
                let store = spyStore()
                assert.throws(() => coolEntry(store, 'old', { cooldownMs: 1000, cooldownMaxMs: v }), { message: `coolEntry: ${MSG}` })
                assert.strict.deepEqual([store.calls.get, store.calls.set], [0, 0])
                assert.strict.deepEqual(store.peek(), KEPT)
            })
        }

        it('存取器拋錯 → 同一訊息(不帶拋出之文字); cooldownMs無效時仍先回cooldownMs之訊息(次序不變)', function() {
            let store = spyStore()
            assert.throws(() => coolEntry(store, 'old', throwing({ cooldownMs: 1000 })), { message: `coolEntry: ${MSG}` })
            assert.strict.deepEqual([store.calls.get, store.calls.set], [0, 0])
            assert.throws(() => coolEntry(store, 'old', { cooldownMs: 0, cooldownMaxMs: 'x' }), { message: 'coolEntry: invalid opt.cooldownMs: must be a positive integer' })
        })

        it('未給、null與有效值照常寫入(上限生效); 存取器每次呼叫只讀一次', function() {
            for (let [v, win] of [[undefined, 4000], [null, 4000], [3000, 3000], ['2500', 2500]]) {
                let st = { cooling: { a: { at: 1000, n: 2, reason: 'timeout' } } }
                let r = coolEntry(st, 'a', { cooldownMs: 1000, cooldownGrowth: 4, cooldownMaxMs: v, now: 1500 })
                assert.strict.equal(r.cooldownMs, win, String(v))
            }
            let n = 0
            let o = { cooldownMs: 1000, cooldownGrowth: 4 }
            Object.defineProperty(o, 'cooldownMaxMs', {
                enumerable: true,
                get() {
                    n++
                    return 3000
                },
            })
            assert.strict.equal(coolEntry({ cooling: { a: { at: 1000, n: 2, reason: 'timeout' } } }, 'a', { ...{ now: 1500 }, cooldownMs: 1000 }).cooldownMs, 1000) //對照: 未給上限且倍率1
            coolEntry({ cooling: {} }, 'a', o)
            assert.strict.equal(n, 1)
        })

    })

    describe('coolingOf(同步throw, 前綴coolingOf:; 與state、id無效同一通道)', function() {

        for (let [label, v] of BAD) {
            it(`${label}: 有無給cooldownMs皆throw; store不讀`, function() {
                for (let extra of [{ cooldownMs: 1000 }, {}]) {
                    let store = spyStore()
                    assert.throws(() => coolingOf(store, 'old', { ...extra, cooldownMaxMs: v }), { message: `coolingOf: ${MSG}` })
                    assert.strict.deepEqual([store.calls.get, store.calls.set], [0, 0])
                }
            })
        }

        it('存取器拋錯 → 同一訊息(不帶拋出之文字)', function() {
            let store = spyStore()
            assert.throws(() => coolingOf(store, 'old', throwing({})), { message: `coolingOf: ${MSG}` })
            assert.strict.equal(store.calls.get, 0)
        })

        it('cooldownMaxMs之存取器每次呼叫只讀一次(有紀錄、給cooldownMs時亦同)', function() {
            let n = 0
            let o = { cooldownMs: 1000, cooldownGrowth: 4, now: 2000 }
            Object.defineProperty(o, 'cooldownMaxMs', {
                enumerable: true,
                get() {
                    n++
                    return 3000
                },
            })
            assert.strict.equal(coolingOf({ cooling: { a: { at: 1000, n: 3, reason: 'timeout' } } }, 'a', o).cooldownMs, 3000)
            assert.strict.equal(n, 1)
        })

        it('未給、null與有效值: 回傳不變(未給cooldownMs只回紀錄; 給了另帶視窗)', function() {
            let st = { cooling: { a: { at: 1000, n: 3, reason: 'timeout' } } }
            let raw = { at: 1000, n: 3, reason: 'timeout' }
            assert.strict.deepEqual(coolingOf(st, 'a', { cooldownMaxMs: null }), raw)
            assert.strict.deepEqual(coolingOf(st, 'a', { cooldownMaxMs: 5000 }), raw)
            assert.strict.deepEqual(coolingOf(st, 'a', { cooldownMs: 1000, cooldownGrowth: 4, cooldownMaxMs: 3000, now: 2000 }), { ...raw, cooldownMs: 3000, until: 4000, cooling: true })
            assert.strict.deepEqual(coolingOf(st, 'a', { cooldownMs: 1000, cooldownGrowth: 4, cooldownMaxMs: '9000', now: 2000 }).cooldownMs, 9000)
        })

    })

    describe('createAiCaller與dispatchAiWkf(轉傳者, 同一訊息)', function() {

        let caller = (extra, id = 'a') => createAiCaller({ extraProviders: [rest(id)], pick: [id], ...extra })

        for (let [label, v] of BAD) {
            it(`createAiCaller ${label}: callAI回params與固定訊息, 不起條目、store不讀不寫`, async function() {
                for (let extra of [{ cooldownMs: 1000 }, {}]) {
                    let store = spyStore()
                    let r = await caller({ ...extra, cooldownMaxMs: v, store }).callAI('go')
                    assert.strict.deepEqual([r.ok, r.errorType, r.error, r.tried], [false, 'params', MSG, []])
                    assert.strict.deepEqual([store.calls.get, store.calls.set, sent()], [0, 0, 0])
                }
            })
        }

        it('createAiCaller存取器拋錯 → 建構時同一訊息(不帶拋出之文字); 不讀store', function() {
            let store = spyStore()
            assert.throws(() => createAiCaller(throwing({ extraProviders: [rest('a')], pick: ['a'], store })), { message: `createAiCaller: ${MSG}` })
            assert.strict.deepEqual([store.calls.get, store.calls.set], [0, 0])
        })

        it('createAiCaller未給、null、有效值: 照常送出', async function() {
            for (let v of [undefined, null, '3600000']) {
                srv.reset()
                let r = await caller({ cooldownMs: 1000, cooldownMaxMs: v, store: spyStore() }).callAI('go')
                assert.strict.deepEqual([r.ok, sent()], [true, 1], String(v))
            }
        })

        it('dispatchAiWkf.callAi(defaults帶無效值) → 同一訊息, 不起條目、store不讀不寫', async function() {
            let store = spyStore()
            let w = dispatchAiWkf({ providers: { m: rest('a') }, defaults: { cooldownMaxMs: '7d', cooldownMs: 1000, store, rawText: true } })
            let r = await w.callAi('go', { spec: { use: 'm' } })
            assert.strict.deepEqual([r.ok, r.error], [false, MSG])
            assert.strict.deepEqual([store.calls.get, store.calls.set, sent()], [0, 0, 0])
        })

    })

})
