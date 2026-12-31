import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-budgetEqualsMinAttempt.test.mjs — budgetMs等於minAttemptMs時之行為與文件(2026-12-31; 帳本R-COOL-1〈budgetMs等於minAttemptMs〉)
//
// 對應規格句(dispatchAiFallback之opt.budgetMs、opt.minAttemptMs之JSDoc, README同二列):
//   E1 恰等於者仍開工: 判定為「剩餘 < minAttemptMs」才停, 起算後時鐘未動時剩餘恰等於門檻, 照常送出;
//   E2 起算後過1毫秒即低於門檻: 不送出, 回budget exhausted;
//   E3 第一次失敗後剩餘必低於門檻: 不再試下一把金鑰與下一條目; 預算明顯大於門檻者(對照)會換到下一條;
//   E4 JSDoc與README載明上列結果。
// 時鐘以替身固定(Date.now), 不依賴機器快慢。


describe('budgetMs等於minAttemptMs', function() {

    cliGuard()

    let fake = null
    let real = Date.now

    before(function() {
        fake = createFakeCli('fake-budget-equal')
    })

    afterEach(function() {
        Date.now = real
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    let MS = 60000
    let entry = (id, extra = {}) => ({ id, kind: 'opencode', exe: fake.exe, model: 'fake/m', stopOnLimit: false, spawnGate: false, ...extra })
    let brief = (r) => [r.ok, r.errorType, r.tried.map((t) => [t.providerId, t.keyIndex, t.outcome])]

    it('E1 時鐘未動(剩餘恰等於門檻): 照常開工', async function() {
        let t0 = real()
        Date.now = () => t0
        let r = await dispatchAiFallback('hi', { providers: [entry('a')], budgetMs: MS, minAttemptMs: MS })
        assert.deepEqual(brief(r), [true, undefined, [['a', null, 'ok']]])
    })

    it('E2 起算後過1毫秒: 一次都不送出, 回budget exhausted', async function() {
        let t0 = real()
        let n = 0
        Date.now = () => t0 + (n++ === 0 ? 0 : 1)
        let r = await dispatchAiFallback('hi', { providers: [entry('a')], budgetMs: MS, minAttemptMs: MS })
        assert.deepEqual([r.ok, r.errorType, r.error.startsWith('budget exhausted'), r.tried.map((t) => t.outcome)], [false, 'budget', true, ['budget-out']])
    })

    it('E3 第一次失敗後不再試: 同條目之下一把金鑰與下一條目皆不送出; 預算為門檻之2倍者(對照)換到下一條而成功', async function() {
        //時鐘: 首次嘗試開工前不動, 其後每讀一次進1毫秒(以事件'try'為界, 模擬一次嘗試之耗時)
        let run = async (budgetMs, first) => {
            let t0 = real()
            let n = 0
            let started = false
            Date.now = () => t0 + (started ? ++n : 0)
            let r = await dispatchAiFallback('hi', {
                providers: [entry('a', { extraArgs: ['--fake-exit=1'], ...first }), entry('b')],
                budgetMs,
                minAttemptMs: MS,
                onEvent: (ev) => {
                    if (ev.type === 'try') {
                        started = true
                    }
                },
            })
            Date.now = real
            return r.tried.map((t) => [t.providerId, t.keyIndex, t.outcome])
        }
        let keys = { provider: 'fake', keys: ['k-synthetic-1', 'k-synthetic-2'] }
        assert.deepEqual(
            [await run(MS, {}), await run(MS, keys), (await run(MS * 2, {})).map((x) => x[2])],
            [[['a', null, 'next-key'], ['b', null, 'budget-out']], [['a', 0, 'next-key'], ['a', 1, 'budget-out']], ['next-key', 'ok']],
        )
    })

    it('E4 JSDoc與README載明: 應明顯大於、至多開工一次、恰等於者仍開工', function() {
        let read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').split('\n')
        let src = read('src/dispatchAiFallback.mjs')
        let readme = read('README.md')
        let b = src.find((l) => l.includes('@param {Number} [opt.budgetMs=null]')) || ''
        let m = src.find((l) => l.includes('@param {Number} [opt.minAttemptMs=20000]')) || ''
        let rb = readme.find((l) => l.startsWith('| `budgetMs` | Integer |')) || ''
        let rm = readme.find((l) => l.startsWith('| `minAttemptMs` | Integer |')) || ''
        let r = [
            b.includes('應明顯大於minAttemptMs') && b.includes('至多開工一次') && b.includes('已過1毫秒'),
            m.includes('恰等於者仍開工'),
            rb.includes('應明顯大於 `minAttemptMs`') && rb.includes('至多開工一次') && rb.includes('已過 1 毫秒'),
            rm.includes('恰等於者仍開工'),
        ]
        assert.deepEqual(r, [true, true, true, true])
    })

})
