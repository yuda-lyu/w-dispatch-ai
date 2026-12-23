import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import dispatchAi from '../src/dispatchAi.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { readArgsOpt, checkSafeOpts } from '../src/readSafeOpt.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-extraArgsReject.test.mjs — 四家CLI之extraArgs給了而非字串陣列即以params拒絕(2026-12-24; 帳本R-SAFEOPT-1規則13, sgud/rule/rulebook_safeoptbilling.md)
//
// 規格:
//   E1 未給(undefined、null)為無; 字串陣列(含空陣列、空字串元素)為合法, 各元素(含空字串)原樣依序轉傳;
//   E2 非陣列(含單一字串)、含任一非字串元素(含undefined、null)、不可讀、逾10000個: params、attempts 0、不起子行程, 不略過該元素;
//   E3 訊息為固定詞彙與個數, 不回顯輸入內容;
//   E4 遞補層以同源判定先擋, 不發try事件.


let KINDS = ['claude', 'codex', 'opencode', 'antigravity']
let SECRET = 'zz-secret-value'
let NOTE = '; an invalid extraArgs is rejected instead of silently falling back to the default'

let revoked = () => {
    let r = Proxy.revocable([], {})
    r.revoke()
    return r.proxy
}
let boom = () => Object.defineProperty(['--x'], 0, {
    get: () => {
        throw new Error(SECRET)
    },
})

//BAD, 給了而無效之各形狀與期望訊息
let BAD = [
    [() => `--${SECRET}`, `extraArgs must be an array when given (got string)${NOTE}`],
    [() => '', `extraArgs must be an array when given (got string)${NOTE}`],
    [() => 5, `extraArgs must be an array when given (got number)${NOTE}`],
    [() => ({ 0: SECRET, length: 1 }), `extraArgs must be an array when given (got object)${NOTE}`],
    [() => true, `extraArgs must be an array when given (got boolean)${NOTE}`],
    [() => ['--verbose', 5], `extraArgs must be an array of strings when given (1 element(s) are not strings)${NOTE}`],
    [() => ['--verbose', undefined, null], `extraArgs must be an array of strings when given (2 element(s) are not strings)${NOTE}`],
    [() => [['--verbose', SECRET]], `extraArgs must be an array of strings when given (1 element(s) are not strings)${NOTE}`],
    [() => [Object(SECRET)], `extraArgs must be an array of strings when given (1 element(s) are not strings)${NOTE}`],
]


describe('四家CLI: extraArgs給了而非字串陣列即拒絕(帳本R-SAFEOPT-1規則13)', function() {

    cliGuard()

    let fake = null
    let fpReport = ''

    before(function() {
        fake = createFakeCli(`fake-extra-args-${process.pid}`)
        fpReport = path.join(fake.fd, 'last-report.json')
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    beforeEach(function() {
        fs.rmSync(fpReport, { force: true })
    })

    let spawned = () => fs.existsSync(fpReport)

    it('E1／E2 readArgsOpt: 逐一比對整個回傳物件; 有效者回新陣列而不改動輸入', function() {
        let src = ['--a', '']
        let got = readArgsOpt(src, 'extraArgs')
        let long = Array.from({ length: 10000 }, () => 'a')
        assert.deepEqual(
            [undefined, null, [], ['--a', 'b']].map((v) => readArgsOpt(v, 'extraArgs')),
            [{ args: [], err: '' }, { args: [], err: '' }, { args: [], err: '' }, { args: ['--a', 'b'], err: '' }],
        )
        assert.deepEqual([got, got.args === src, src], [{ args: ['--a', ''], err: '' }, false, ['--a', '']])
        assert.deepEqual([readArgsOpt(long, 'extraArgs').args.length, readArgsOpt([...long, 'b'], 'extraArgs')], [10000, { args: [], err: `extraArgs has too many elements (more than 10000)${NOTE}` }])
        for (let [mk, err] of BAD) {
            assert.deepEqual(readArgsOpt(mk(), 'extraArgs'), { args: [], err })
        }
        assert.deepEqual(readArgsOpt(boom(), 'extraArgs'), { args: [], err: 'extraArgs is not readable: a property is unreadable' })
        assert.deepEqual([readArgsOpt(revoked(), 'extraArgs').args, readArgsOpt(revoked(), 'extraArgs').err !== ''], [[], true])
    })

    for (let kind of KINDS) {

        it(`E2／E3 ${kind}: 各種無效形狀皆params、attempts 0、不起子行程, 訊息固定且不回顯輸入`, async function() {
            let r = []
            for (let [mk] of BAD) {
                let t = await dispatchAi(kind, 'abc', { exe: fake.exe, timeoutMs: 60000, extraArgs: mk() })
                r.push([t.ok, t.errorType, t.attempts, spawned(), t.error])
            }
            assert.deepEqual(r, BAD.map(([, err]) => [false, 'params', 0, false, err]))
            for (let v of [boom(), revoked()]) {
                let t = await dispatchAi(kind, 'abc', { exe: fake.exe, timeoutMs: 60000, extraArgs: v })
                assert.deepEqual([t.ok, t.errorType, t.attempts, spawned(), t.error.includes(SECRET)], [false, 'params', 0, false, false])
            }
        })

        it(`E1 ${kind}: 未給、空陣列之引數相同; 有效陣列原樣依序轉傳, 空字串亦成為參數`, async function() {
            let run = async (extraArgs) => {
                fs.rmSync(fpReport, { force: true })
                let t = await dispatchAi(kind, 'abc', { exe: fake.exe, timeoutMs: 60000, promptVia: 'argv', spawnGate: false, extraArgs })
                assert.equal(t.ok, true, t.error)
                return fake.lastReport().args
            }
            let base = await run(undefined)
            assert.deepEqual([await run(null), await run([])], [base, base])
            let blank = await run([''])
            assert.deepEqual([blank.filter((s) => s !== ''), blank.length], [base, base.length + 1])
            let args = await run(['--xa', '', 'v1', '--xb'])
            let i = args.indexOf('--xa')
            assert.deepEqual([args.slice(i, i + 4), args.length], [['--xa', '', 'v1', '--xb'], base.length + 4])
        })

        it(`E4 ${kind}: checkSafeOpts與轉接器逐字相同; 遞補層不發try事件、不起子行程`, async function() {
            for (let [mk, err] of BAD) {
                assert.equal(checkSafeOpts(kind, { extraArgs: mk() }), err)
            }
            assert.deepEqual([undefined, null, [], ['--a', '']].map((v) => checkSafeOpts(kind, { extraArgs: v })), ['', '', '', ''])
            let tries = 0
            let r = await dispatchAiFallback('abc', {
                providers: [{ id: `${kind}:x`, kind, exe: fake.exe, extraArgs: '--single' }],
                timeoutMs: 60000,
                onEvent: (ev) => {
                    tries += ev.type === 'try' ? 1 : 0
                },
            })
            assert.deepEqual([r.ok, r.tried.map((t) => t.errorType), tries, spawned()], [false, ['params'], 0, false])
        })

    }

})
