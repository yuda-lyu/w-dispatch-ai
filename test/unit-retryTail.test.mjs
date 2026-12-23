import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import assert from 'assert'
import dispatchClaude from '../src/dispatchClaude.mjs'
import dispatchCodex from '../src/dispatchCodex.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAntigravity from '../src/dispatchAntigravity.mjs'
import runExecCli from '../src/runExecCli.mjs'
import onAttemptStart from '../src/onAttemptStart.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-retryTail.test.mjs — 重試時, 前一次嘗試之輸出不得用於判讀最後一次之失敗(2026-12-23 da1472; 帳本R-CLI-RETRYTAIL-1)
//
// 規格: 凡用於判讀errorType、limitUntil、failureKind、failureDetail之累積值, 每次嘗試開始時清空; 最後一次嘗試決定結果。
//   兩個方向皆驗: 先A類後B類得B, 先B類後A類得A。
// 全部以假CLI驗證(每次被呼叫依序取一則輸出), 不呼叫任何AI服務。


let line = (o) => JSON.stringify(o)


describe('unit-retryTail', function() {
    cliGuard()

    let fakes = []
    let savedKey = null
    before(function() {
        savedKey = process.env.ANTHROPIC_API_KEY
        delete process.env.ANTHROPIC_API_KEY
    })
    after(function() {
        if (savedKey !== undefined) {
            process.env.ANTHROPIC_API_KEY = savedKey
        }
        fakes.forEach((f) => f.clean())
    })

    //每次嘗試依序輸出steps之一(超過者沿用末一則); --version(agy之前置探測)不計次
    let seqFake = (steps) => {
        let f = createFakeCli(`fake-retry-tail-${fakes.length}`, [
            'import fs from \'fs\'',
            'import path from \'path\'',
            'import { fileURLToPath } from \'url\'',
            'if (process.argv[2] === \'--version\') {',
            '    process.stdout.write(\'9.9.9\')',
            '    process.exit(0)',
            '}',
            'let p = path.join(path.dirname(fileURLToPath(import.meta.url)), \'n.txt\')',
            'let n = fs.existsSync(p) ? Number(fs.readFileSync(p, \'utf8\')) : 0',
            'fs.writeFileSync(p, String(n + 1))',
            `let steps = ${JSON.stringify(steps)}`,
            'let s = steps[Math.min(n, steps.length - 1)]',
            'process.stdin.resume()',
            'process.stdin.on(\'end\', () => {',
            '    process.stdout.write(s.out || \'\')',
            '    process.stderr.write(s.err || \'\')',
            '    process.exitCode = s.code === undefined ? 1 : s.code',
            '})',
        ].join('\n'))
        fakes.push(f)
        return f
    }
    let twice = { maxRetries: 1, retryDelayMs: 1 }

    describe('dispatchClaude', function() {
        let init = line({ type: 'system', subtype: 'init', session_id: 's', tools: 'x'.repeat(900) })
        //重置時刻由現在推算(約2～3小時後之整點; 台北為UTC+8且無夏令時間): 寫死時刻者, 每天該時刻起10分鐘內依規格解析為null(claudeLimitUntil.mjs)而轉紅
        let h = (Math.floor(Date.now() / 3600000) + 3 + 8) % 24
        let limitText = `You've hit your weekly limit · resets ${h % 12 === 0 ? 12 : h % 12}${h >= 12 ? 'pm' : 'am'} (Asia/Taipei)`
        let quota = { out: line({ type: 'result', is_error: true, api_error_status: 429, api_error: 'usage_limit_reached', result: limitText }) }
        let quotaText = { out: limitText }
        let boom = { out: '', err: 'Error: boom\n' }

        let judge = async (list) => {
            let r = []
            for (let steps of list) {
                let x = await dispatchClaude('abc', { exe: seqFake(steps).exe, ...twice })
                r.push([x.ok, x.attempts, x.errorType, x.failureDetail !== undefined, x.limitUntil !== undefined])
            }
            return r
        }

        it('訂閱登入: 先額度用盡、重試後他因失敗 → exec且不帶limitUntil與failureDetail', async function() {
            let r = await judge([[quota, boom], [quotaText, boom]])
            assert.strict.deepEqual(r, [[false, 2, 'exec', false, false], [false, 2, 'exec', false, false]])
        })

        it('訂閱登入: 先他因失敗(含已印出結果事件者)、重試後額度用盡 → quota且帶limitUntil與failureDetail', async function() {
            //前次之結果事件(401)留著時, 後次之純文字額度訊息會被略過而判成exec
            let auth = { out: `${line({ type: 'result', is_error: true, api_error_status: 401, result: 'Please run /login' })}\n` }
            let r = await judge([[boom, quota], [boom, quotaText], [auth, quotaText]])
            assert.strict.deepEqual(r, [[false, 2, 'quota', true, true], [false, 2, 'quota', true, true], [false, 2, 'quota', true, true]])
        })

        it('訂閱登入: 額度訊息印在stderr者同樣只看最後一次嘗試(兩方向)', async function() {
            let errQuota = { out: '', err: `${limitText}\n` }
            let silent = { out: '' }
            let r = await judge([[errQuota, silent], [silent, errQuota]])
            assert.strict.deepEqual(r, [[false, 2, 'exec', false, false], [false, 2, 'quota', true, true]])
        })

        let kinds = async (list) => {
            let r = []
            for (let steps of list) {
                let x = await dispatchClaude('abc', { exe: seqFake(steps).exe, key: 'sk-ant-fake-000000', crossCheck: false, ...twice })
                r.push([x.ok, x.attempts, x.errorType, x.failureKind])
            }
            return r
        }

        it('API金鑰: 先沒額度、重試後他因失敗(長輸出, 以尾段分類) → other', async function() {
            let credit = { out: `${[init, line({ type: 'result', is_error: true, api_error_status: 400, result: 'Credit balance is too low' })].join('\n')}\n` }
            let long = { out: 'z'.repeat(900) }
            assert.strict.deepEqual(await kinds([[credit, long]]), [[false, 2, 'exec', 'other']])
        })

        it('API金鑰: 先他因失敗(529過載)、重試後沒額度 → no-credit', async function() {
            let over = { out: `${[init, line({ type: 'result', is_error: true, api_error_status: 529, result: 'Overloaded' })].join('\n')}\n` }
            let text = { out: 'Credit balance is too low' }
            assert.strict.deepEqual(await kinds([[over, text]]), [[false, 2, 'exec', 'no-credit']])
        })

        it('呼叫端之onTrace照常收到全部事件', async function() {
            let types = []
            await dispatchClaude('abc', { exe: seqFake([boom]).exe, ...twice, onTrace: (ev) => types.push(ev.type) })
            assert.strict.deepEqual(types.filter((t) => ['attempt', 'spawn', 'retry', 'done'].includes(t)), ['attempt', 'spawn', 'retry', 'attempt', 'spawn', 'done'])
        })
    })

    describe('dispatchCodex', function() {
        let limit = line({ type: 'turn.failed', error: { message: 'You’ve hit your usage limit. Try again later.' } })
        let other = line({ type: 'turn.failed', error: { message: 'stream disconnected' } })

        it('先額度用盡、重試後他因失敗 → exec; 反向 → quota', async function() {
            let r = []
            for (let steps of [[{ out: limit }, { out: other }], [{ out: other }, { out: limit }]]) {
                let x = await dispatchCodex('abc', { exe: seqFake(steps).exe, extraArgs: ['--json'], cleanCodexRefs: false, ...twice })
                r.push([x.ok, x.attempts, x.errorType, x.failureDetail !== undefined])
            }
            assert.strict.deepEqual(r, [[false, 2, 'exec', false], [false, 2, 'quota', true]])
        })

        it('不帶--json(訊息印在stderr末列)者同樣只看最後一次嘗試(兩方向)', async function() {
            let errLimit = { out: '', err: 'ERROR: You’ve hit your usage limit. Try again later.\n' }
            let r = []
            for (let steps of [[errLimit, { out: '' }], [{ out: '' }, errLimit]]) {
                let x = await dispatchCodex('abc', { exe: seqFake(steps).exe, cleanCodexRefs: false, ...twice })
                r.push([x.ok, x.attempts, x.errorType, x.failureDetail !== undefined])
            }
            assert.strict.deepEqual(r, [[false, 2, 'exec', false], [false, 2, 'quota', true]])
        })
    })

    describe('dispatchOpencode', function() {
        let ev = (type, extra = {}) => line({ type, timestamp: 1, sessionID: 's1', ...extra })
        let start = ev('step_start', { part: { type: 'step-start' } })
        let denied = [
            start,
            ev('tool_use', { part: { type: 'tool', tool: 'write', state: { status: 'error', error: 'The user rejected permission to use this specific tool call.' } } }),
            ev('step_finish', { part: { type: 'step-finish', reason: 'tool-calls' } }),
        ].join('\n')
        let errEv = [start, ev('error', { error: { name: 'APIError', data: { message: 'first failure' } } })].join('\n')
        let run = (steps) => dispatchOpencode('abc', { exe: seqFake(steps).exe, detectTruncation: true, stopOnLimit: false, spawnGate: false, opencodeLog: false, ...twice })

        it('先ask被拒(離開碼1)、重試後結束而無事件 → 不得標denied; 反向 → denied', async function() {
            let a = await run([{ out: denied, code: 1 }, { out: 'plain', code: 0 }])
            let b = await run([{ out: 'plain', code: 1 }, { out: denied, code: 0 }])
            assert.strict.deepEqual([a.ok, a.attempts, a.errorType, a.stdout], [true, 2, undefined, 'plain'])
            assert.strict.deepEqual([b.ok, b.attempts, b.errorType], [false, 2, 'denied'])
        })

        it('預設輸出格式(無事件流): 先印被拒簽章行而離開碼1、重試後無輸出而離開碼0 → 成功, 不得標denied; 反向 → denied', async function() {
            let sign = { out: '', err: 'permission requested: external_directory (x); auto-rejecting\n' }
            let plain = (steps) => dispatchOpencode('abc', { exe: seqFake(steps).exe, detectTruncation: false, stopOnLimit: false, spawnGate: false, opencodeLog: false, ...twice })
            let a = await plain([{ ...sign, code: 1 }, { out: '', code: 0 }])
            let b = await plain([{ out: '', code: 1 }, { ...sign, code: 0 }])
            assert.strict.deepEqual([[a.ok, a.attempts, a.errorType], [b.ok, b.attempts, b.errorType]], [[true, 2, undefined], [false, 2, 'denied']])
        })

        it('先錯誤事件、重試後他因失敗 → 結果之stderr與errorDetail只有最後一次; 反向 → 為錯誤事件之訊息', async function() {
            let a = await run([{ out: errEv }, { out: 'plain', err: 'Error: second failure\n' }])
            let b = await run([{ out: 'plain', err: 'Error: second failure\n' }, { out: errEv }])
            let has = (x) => ['first failure', 'second failure'].map((s) => [x.stderr.includes(s), JSON.stringify(x.errorDetail).includes(s), x.error.includes(s)])
            assert.strict.deepEqual([a.errorType, b.errorType], ['exec', 'exec'])
            assert.strict.deepEqual(has(a), [[false, false, false], [true, true, true]])
            assert.strict.deepEqual(has(b), [[true, true, true], [false, false, false]])
        })
    })

    describe('dispatchAntigravity(stdin路徑)', function() {
        let result = (status, response, error = '') => line({ event: 'result', result: { status, response, error } })
        let init = line({ event: 'init' })
        let run = (steps) => dispatchAntigravity('abc', { exe: seqFake(steps).exe, promptVia: 'stdin', ...twice })

        it('先額度錯誤、重試後他因失敗 → error不含前次原因; 反向 → 含', async function() {
            let quota = { out: [init, result('ERROR', '', 'quota exceeded')].join('\n') }
            let a = await run([quota, { err: 'boom\n' }])
            let b = await run([{ err: 'boom\n' }, quota])
            assert.strict.deepEqual([a.attempts, a.errorType, a.error.includes('quota exceeded')], [2, 'exec', false])
            assert.strict.deepEqual([b.attempts, b.errorType, b.error.includes('quota exceeded')], [2, 'exec', true])
        })

        it('先有SUCCESS事件而離開碼1、重試後離開碼0而無result事件 → 失敗(不得以前次之回覆當成功); 反向 → 成功; raw仍為累積全文', async function() {
            let good = [init, result('SUCCESS', 'old reply')].join('\n') + '\n'
            let a = await run([{ out: good, code: 1 }, { out: '', code: 0 }])
            let b = await run([{ out: 'noise\n', code: 1 }, { out: good, code: 0 }])
            assert.strict.deepEqual([a.ok, a.attempts, a.errorType, a.stdout, a.raw], [false, 2, 'exec', '', good])
            assert.strict.deepEqual([b.ok, b.attempts, b.stdout, b.raw], [true, 2, 'old reply', 'noise\n' + good])
        })

        it('每次重新呼叫執行器(有validate)時累積亦歸零: raw只含最後一次呼叫', async function() {
            let one = [init, result('SUCCESS', 'one')].join('\n') + '\n'
            let two = [init, result('SUCCESS', 'two')].join('\n') + '\n'
            let x = await dispatchAntigravity('abc', { exe: seqFake([{ out: one, code: 0 }, { out: two, code: 0 }]).exe, promptVia: 'stdin', ...twice, validate: (s) => s === 'two' })
            assert.strict.deepEqual([x.ok, x.attempts, x.stdout, x.raw], [true, 2, 'two', two])
        })
    })

    describe('runExecCli', function() {

        it('最後一次嘗試起不來(執行檔已不在)時, errorDetail不帶前次嘗試之輸出', async function() {
            let f = seqFake([{ out: 'x', err: 'You have hit your usage limit\n', code: 0 }])
            let validate = () => {
                fs.rmSync(f.exe) //第一次之後移除執行檔: 第二次嘗試無法啟動
                return false
            }
            let x = await runExecCli(f.exe, [], { input: 'abc', validate, ...twice })
            assert.strict.deepEqual([x.ok, x.errorType, JSON.stringify(x).includes('usage limit')], [false, 'spawn', false])
        })
    })

    describe('onAttemptStart', function() {

        it('只於attempt事件重設, 且先重設再轉交; 全部事件與回傳值照轉原回調; 未給或非函數之onTrace可用', function() {
            let log = []
            let o = {
                onTrace: (ev) => {
                    log.push(ev.type)
                    return `ret ${ev.type}`
                },
            }
            onAttemptStart(o, () => log.push('reset'))
            let ret = ['retry', 'attempt', 'spawn', 'done'].map((type) => o.onTrace({ type }))
            assert.strict.deepEqual(log, ['retry', 'reset', 'attempt', 'spawn', 'done'])
            assert.strict.deepEqual(ret, ['ret retry', 'ret attempt', 'ret spawn', 'ret done'])

            let n = 0
            for (let onTrace of [undefined, null, 'x']) {
                let p = { onTrace }
                onAttemptStart(p, () => {
                    n += 1
                })
                assert.strict.deepEqual(p.onTrace({ type: 'attempt' }), undefined)
            }
            assert.strict.deepEqual(n, 3)
        })
    })
})
