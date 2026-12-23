import assert from 'assert'
import codexLimitHitOf, { zoneOfChild } from '../src/codexLimitHit.mjs'
import createTail, { TAP_STDOUT_CHARS, TAP_STDERR_CHARS } from '../src/createTail.mjs'
import dispatchCodex from '../src/dispatchCodex.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-codexLimitHit.test.mjs — codex因ChatGPT訂閱額度用盡而失敗時, dispatchCodex回errorType 'quota'(排程第1488項, Gitea #394)
//
// 規格來源: src/codexLimitHit.mjs檔頭(官方字樣取自openai/codex之codex-rs/protocol/src/error.rs)。實遇輸出(codex exec, 離開碼1):
//   ①帶--json: thread.started、turn.started、error、turn.failed四事件, 後二者訊息相同;
//   ②不帶--json: stdout為空; stderr先回顯執行設定與整份提示詞, 末尾為同一`ERROR: …`列連印兩次; 同日只有時刻、跨日帶日期。
// 純函式之案以固定之「現在」與時區名給定, 不依執行當下之時刻與本機時區; 經dispatchCodex之案以本地時區之「3天後中午」組出訊息(任一時刻、時區皆在8天上限內, 中午不落夏令空窗或重疊)。
// 全部以假CLI驗證, 不呼叫任何AI服務。


let line = (o) => JSON.stringify(o)
let started = line({ type: 'thread.started', thread_id: '00000000-0000-4000-8000-000000000000' })
let failed = (message) => line({ type: 'turn.failed', error: { message } })
let errEv = (message) => line({ type: 'error', message })
let item = (text) => line({ type: 'item.completed', item: { type: 'command_execution', aggregated_output: text } })
let PRO = 'You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits'
let MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
let sfx = (d) => (d >= 11 && d <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[d % 10] || 'th'))
let clock = (d) => `${d.getHours() % 12 === 0 ? 12 : d.getHours() % 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`
let dated = (d) => `${MON[d.getMonth()]} ${d.getDate()}${sfx(d.getDate())}, ${d.getFullYear()} ${clock(d)}`

//本地時區之3天後中午(訊息用)與其應得之limitUntil
let soon = () => {
    let n = new Date()
    let at = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 3, 12, 0)
    return { msg: `${PRO} or try again at ${dated(at)}.`, until: new Date(at.getTime() + 60000).toISOString() }
}

//臺北時區之牆上時間(UTC+8, 無夏令)轉毫秒
let tpe = (d, h, mi, s = 0, ms = 0) => Date.UTC(2026, 11, d, h - 8, mi, s, ms)
let NOW = tpe(4, 14, 29, 25)


describe('unit-codexLimitHit', function() {
    cliGuard()

    let fakes = []
    let fakeOf = (code) => {
        let f = createFakeCli(`fake-codex-limit-${fakes.length}`, code)
        fakes.push(f)
        return f
    }
    after(function() {
        fakes.forEach((f) => f.clean())
    })

    //每次嘗試依序輸出steps之一(超過者沿用末一則), 離開碼預設1
    let seqCli = (steps) => fakeOf([
        'import fs from \'fs\'',
        'import path from \'path\'',
        'import { fileURLToPath } from \'url\'',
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
    ].join('\n')).exe
    let cli = (out, err, code) => seqCli([{ out, err, code }])
    let run = (exe, o = {}) => dispatchCodex('abc', { exe, cleanCodexRefs: false, ...o })

    let atOf = (tail, now = NOW, tz = 'Asia/Taipei') => {
        let hit = codexLimitHitOf([started, failed(PRO + tail)].join('\n'), '', now, tz)
        return hit === null ? 'not-quota' : hit.until
    }

    it('重置時刻: 同日只有時刻、跨日帶日期, 取該分鐘之末; 已過、超限、無效與無時刻之處置', function() {
        let r = [
            atOf(' or try again at 2:51 PM.'),
            atOf(' Try again at 11:59 PM.'),
            atOf(' or try again at 2:51 pm.  '),
            atOf(' or try again at Dec 5th, 2026 12:05 AM.'),
            atOf(' or try again at Dec 11th, 2026 7:00 AM.'),
            atOf(' or try again at Dec 22nd, 2026 7:00 AM.'), //逾8天, 截斷
            atOf(' or try again at 12:05 AM.'), //同日已過
            atOf(' or try again at 12:05 PM.'), //中午後5分, 亦已過
            atOf(' or try again at Dec 3rd, 2026 7:00 AM.'), //已過
            atOf(' or try again at Foo 5th, 2026 7:00 AM.'),
            atOf(' or try again at Feb 30th, 2027 7:00 AM.'),
            atOf(' or try again at 13:05 PM.'),
            atOf(' or try again at 0:05 PM.'),
            atOf(' or try again at 1:60 PM.'),
            atOf(' or try again at 2:51 PM. Then retry.'), //時刻須在訊息末尾
            atOf(' or try again later.'),
        ]
        assert.strict.deepEqual(r, [
            '2026-12-04T06:52:00.000Z',
            '2026-12-04T16:00:00.000Z',
            '2026-12-04T06:52:00.000Z',
            '2026-12-04T16:06:00.000Z',
            '2026-12-10T23:01:00.000Z',
            new Date(NOW + 8 * 86400000).toISOString(),
            null, null, null, null, null, null, null, null, null, null,
        ])
    })

    it('重置時刻: 同一分鐘內仍封至該分鐘之末, 到點即視為已過', function() {
        assert.strict.deepEqual([atOf(' or try again at 2:51 PM.', tpe(4, 14, 51, 59, 999)), atOf(' or try again at 2:51 PM.', tpe(4, 14, 52, 0))], ['2026-12-04T06:52:00.000Z', null])
    })

    it('跨午夜: 只有時刻之形推得之時刻距現在逾23小時50分者不帶limitUntil; 帶日期之形不受此限', function() {
        let r = [
            atOf(' or try again at 11:59 PM.', tpe(4, 23, 59, 50)), //印出當下解析
            atOf(' or try again at 11:59 PM.', tpe(5, 0, 0, 5)), //跨過午夜才解析: 不得封到隔日
            atOf(' or try again at 11:59 PM.', tpe(4, 0, 9, 0)), //恰23小時50分
            atOf(' or try again at 11:59 PM.', tpe(4, 0, 8, 59, 999)), //逾23小時50分
            atOf(' or try again at Dec 4th, 2026 11:59 PM.', tpe(4, 0, 0, 5)),
        ]
        assert.strict.deepEqual(r, ['2026-12-04T16:00:00.000Z', null, '2026-12-04T16:00:00.000Z', null, '2026-12-04T16:00:00.000Z'])
    })

    it('時區: 以傳入之時區解讀; 時區null或無效者仍判用盡而不帶limitUntil; 夏令空窗回null, 重疊取較早者', function() {
        let ny = 'America/New_York'
        let r = [
            atOf(' or try again at 2:51 PM.', Date.UTC(2026, 11, 4, 17), ny), //紐約12:00(EST)
            atOf(' or try again at 2:51 PM.', NOW, null),
            atOf(' or try again at Dec 5th, 2026 7:00 AM.', NOW, null),
            atOf(' or try again at 2:51 PM.', NOW, 'No/Zone'),
            atOf(' or try again at 2:30 AM.', Date.UTC(2027, 2, 14, 5, 30), ny), //2027-03-14紐約跳過2時
            atOf(' or try again at Mar 14th, 2027 2:30 AM.', Date.UTC(2027, 2, 13), ny),
            atOf(' or try again at Nov 7th, 2027 1:30 AM.', Date.UTC(2027, 10, 6), ny), //出現兩次
        ]
        assert.strict.deepEqual(r, ['2026-12-04T19:52:00.000Z', null, null, null, null, null, '2027-11-07T05:31:00.000Z'])
    })

    it('時區預設為本行程之本地時區', function() {
        let { msg, until } = soon()
        assert.strict.deepEqual(codexLimitHitOf(failed(msg)).until, until)
    })

    it('官方各字樣皆判為額度用盡, 其他失敗不判', function() {
        let of = (m) => codexLimitHitOf([started, failed(m)].join('\n'), '', NOW) !== null
        let yes = ['You’ve hit your usage limit. Try again later.', 'You\'ve hit your usage limit. Try again later.', 'You’ve hit your usage limit for GPT-X. Switch to another model now, or try again later.',
            '  Your workspace is out of credits. Add credits to continue.', 'You hit your spend cap set in your workspace. Increase your spend cap to continue.', 'You hit your spend cap set by the owner of your workspace. Ask an owner to increase your spend cap to continue.']
        let no = ['stream disconnected before completion', 'exceeded retry limit, last status: 429 Too Many Requests', 'the file says: You’ve hit your usage limit.', 'You’ve hit your usage limits page', '', null, 123]
        assert.strict.deepEqual([yes.map(of), no.map(of)], [yes.map(() => true), no.map(() => false)])
    })

    it('判定依據為末一則turn.failed(無則末一則error)之訊息, detail為該訊息', function() {
        let q = PRO + ' or try again later.'
        let of = (lines) => {
            let hit = codexLimitHitOf(lines.join('\n'), '', NOW)
            return hit === null ? null : hit.detail
        }
        let r = [
            of([started, errEv(q)]),
            of([started, errEv('stream disconnected'), errEv(q)]),
            of([started, errEv(q), errEv('stream disconnected')]),
            of([started, errEv(q), failed('stream disconnected')]),
            of([started, failed('stream disconnected'), errEv(q)]),
            of([started, failed(q), failed('stream disconnected')]),
            of([failed(q), item('x')]), //無thread.started者全部事件皆看
            of([started, failed(q), started, failed('stream disconnected')]),
            of([started, failed('stream disconnected'), started, failed(q)]),
            of([started, failed(q), started, item('x')]), //末次嘗試未留下錯誤事件: 不取前次之錯誤
            of([started, item(`ERROR: ${q}`), failed('stream disconnected')]),
        ]
        assert.strict.deepEqual(r, [q, q, null, null, null, null, q, null, q, null, null])
    })

    it('沒有JSON事件時只看stderr末一個非空列且須為ERROR:開頭; 回顯之提示詞含官方字樣不算; 同列連印兩次照認', function() {
        let q = PRO + ' or try again later.'
        let of = (o, e) => codexLimitHitOf(o, e, NOW) !== null
        let prompt = `user\n請依下列紀錄處理:\nERROR: ${q}\n${q}\n--------\n`
        let r = [
            of('', `user\nabc\nERROR: ${q}\nERROR: ${q}\n\n`),
            of('', `ERROR: ${q}\r\n`),
            of('', `${prompt}ERROR: ${q}\n`),
            of('', `${prompt}ERROR: stream disconnected before completion\n`),
            of('', `ERROR: ${q}\nERROR: stream disconnected\n`),
            of('', `${q}\n`),
            of('', `ERROR:${q}\n`),
            of('', `WARNING: ${q}\n`),
            of(`ERROR: ${q}`, ''),
            of('not json', `ERROR: ${q}`),
            of(line({ note: 'no type' }), `ERROR: ${q}`),
            of(undefined, undefined),
            of(errEv('stream disconnected'), `ERROR: ${q}`), //有JSON事件者不看stderr
        ]
        assert.strict.deepEqual(r, [true, true, true, false, false, false, false, false, false, true, true, false, false])
    })

    it('zoneOfChild: 子行程收到之TZ與本行程相同才回時區名', function() {
        let local = () => Intl.DateTimeFormat().resolvedOptions().timeZone
        let had = process.env.TZ
        let win = process.platform === 'win32'
        try {
            delete process.env.TZ
            let a = [zoneOfChild(null), zoneOfChild({}), zoneOfChild({ OTHER: '1' }), zoneOfChild({ TZ: undefined }), zoneOfChild({ TZ: '' }), zoneOfChild({ TZ: 'Europe/Paris' }), zoneOfChild({ TZ: null }), zoneOfChild({ tz: 'Europe/Paris' })]
            let l = local()
            assert.strict.deepEqual(a, [l, l, l, l, l, null, null, win ? null : l])
            process.env.TZ = 'Asia/Tokyo'
            let b = [zoneOfChild(null), zoneOfChild({ TZ: 'Asia/Tokyo' }), zoneOfChild({ TZ: undefined }), zoneOfChild({ TZ: '' }), zoneOfChild({ TZ: 'Europe/Paris' })]
            assert.strict.deepEqual(b, ['Asia/Tokyo', 'Asia/Tokyo', null, null, null])
        }
        finally {
            if (had === undefined) {
                delete process.env.TZ
            }
            else {
                process.env.TZ = had
            }
        }
    })

    it('createTail: 保留尾段、忽略非字串, reset清空; 尾段上限', function() {
        let t = createTail(3)
        t.push('ab')
        let a0 = t.text() //未達上限者原樣
        t.push(123)
        t.push('cd')
        let a = t.text()
        t.reset()
        t.push('e')
        let b = t.text()
        t.push('fghij') //一次推入超過上限者只留尾段
        assert.strict.deepEqual([a0, a, b, t.text(), TAP_STDOUT_CHARS, TAP_STDERR_CHARS], ['ab', 'bcd', 'e', 'hij', 65536, 16384])
    })

    it('尾段記錄有上限(stdout 65536、stderr 16384字元): 超出上限之前段不保留, 不據以判定', async function() {
        let { msg } = soon()
        let big = line({ type: 'item.completed', item: { type: 'agent_message', text: 'x'.repeat(70000) } })
        let a = await run(cli(`${failed(msg)}\n${big}\n`, '', 1), { extraArgs: ['--json'] })
        let b = await run(cli('', `ERROR: ${msg}\n${' \n'.repeat(9000)}`, 1))
        assert.strict.deepEqual([a.errorType, b.errorType], ['exec', 'exec'])
    })

    it('dispatchCodex接線(--json): 額度用盡改標quota並帶failureDetail與limitUntil, 訊息在500字元之後亦然; 其餘欄位與回調所見不變', async function() {
        let { msg, until } = soon()
        let pad = line({ type: 'item.completed', item: { type: 'agent_message', text: 'x'.repeat(3000) } })
        let out = (m) => [started, pad, errEv(m), failed(m)].join('\n') + '\n'
        let seen = ''
        let types = []
        let a = await run(cli(out(msg), 'note\n', 1), {
            extraArgs: ['--json'],
            onStdout: (s) => {
                seen += s
            },
            onTrace: (ev) => {
                types.push(ev.type)
            },
        })
        let c = await run(cli(out('stream disconnected'), 'note\n', 1), { extraArgs: ['--json'] })
        assert.strict.deepEqual([a.ok, a.errorType, a.failureDetail, a.limitUntil, a.code, a.raw, seen], [false, 'quota', msg, until, 1, out(msg), out(msg)])
        //未改標者照舊; 改標者只多failureDetail與limitUntil, 不帶failureKind
        assert.strict.deepEqual([c.ok, c.errorType, c.failureDetail, c.limitUntil], [false, 'exec', undefined, undefined])
        assert.strict.deepEqual(Object.keys(a).sort(), [...Object.keys(c), 'failureDetail', 'limitUntil'].sort())
        assert.strict.deepEqual([a.stderr, a.error], [c.stderr, c.error])
        assert.ok(types.includes('spawn') && types.includes('done'), String(types))
    })

    it('dispatchCodex接線(不帶--json): stderr末列之官方訊息改標; 回顯提示詞含官方字樣而末列為他種錯誤者不改; 回調所見不變', async function() {
        let { msg, until } = soon()
        let echo = `user\n請依下列紀錄處理:\nERROR: ${msg}\n--------\n`
        let seen = ''
        let a = await run(cli('', `${echo}ERROR: ${msg}\nERROR: ${msg}\n`, 1), {
            onStderr: (s) => {
                seen += s
            }
        })
        let c = await run(cli('', `${echo}ERROR: stream disconnected before completion\n`, 1))
        let d = await run(cli('fine', `ERROR: ${msg}\n`, 0))
        let v = await run(cli('fine', `ERROR: ${msg}\n`, 0), { validate: () => false }) //驗證失敗者不改標
        let pick = (r) => [r.ok, r.errorType, r.failureDetail, r.limitUntil, Object.prototype.hasOwnProperty.call(r, 'failureKind')]
        assert.strict.deepEqual([a, c, d, v].map(pick), [
            [false, 'quota', msg, until, false],
            [false, 'exec', undefined, undefined, false],
            [true, undefined, undefined, undefined, false],
            [false, 'validation', undefined, undefined, false],
        ])
        assert.strict.deepEqual(seen, `${echo}ERROR: ${msg}\nERROR: ${msg}\n`)
    })

    it('failureDetail: 換行與連續空白併為一格; 逾400字元者截斷為400字元(含…)', async function() {
        let long = `${PRO}\n\n  ${'y'.repeat(600)}`
        let r = await run(cli(failed(long), '', 1), { extraArgs: ['--json'] })
        assert.strict.deepEqual([r.errorType, r.failureDetail.length, r.failureDetail.endsWith('…'), r.failureDetail.includes('credits yyy'), r.limitUntil], ['quota', 400, true, true, undefined])
    })

    it('opt.env之TZ與本行程不同者不帶limitUntil(仍為quota); 相同或未給TZ者帶', async function() {
        let { msg, until } = soon()
        let exe = cli(failed(msg), '', 1)
        let same = process.env.TZ === undefined ? {} : { TZ: process.env.TZ }
        let other = process.env.TZ === 'Pacific/Kiritimati' ? 'UTC' : 'Pacific/Kiritimati'
        let r = []
        for (let env of [{ TZ: other }, same, { W_DISPATCH_AI_TEST: '1' }]) {
            let x = await run(exe, { extraArgs: ['--json'], env })
            r.push([x.errorType, x.limitUntil])
        }
        assert.strict.deepEqual(r, [['quota', undefined], ['quota', until], ['quota', until]])
    })

    it('maxRetries: 只看最後一次嘗試, 前次嘗試之官方訊息不殘留', async function() {
        let { msg } = soon()
        let q = { out: [started, errEv(msg), failed(msg)].join('\n'), err: '' }
        let other = { out: [started, failed('stream disconnected')].join('\n'), err: '' }
        let qText = { out: '', err: `ERROR: ${msg}\n` }
        let otherText = { out: '', err: 'ERROR: stream disconnected\n' }
        let cases = [
            [[q, other], ['--json']],
            [[q, { out: '', err: 'boot failed\n' }], ['--json']], //末次嘗試未產生任何事件
            [[qText, otherText], []],
            [[qText, { out: '', err: '' }], []], //末次嘗試未寫任何stderr
            [[other, q], ['--json']],
            [[otherText, qText], []],
        ]
        let r = []
        for (let [steps, extraArgs] of cases) {
            let x = await run(seqCli(steps), { extraArgs, maxRetries: 1, retryDelayMs: 1 })
            r.push([x.errorType, x.attempts])
        }
        assert.strict.deepEqual(r, [['exec', 2], ['exec', 2], ['exec', 2], ['exec', 2], ['quota', 2], ['quota', 2]])
    })

    let fallbackOf = (limExe) => {
        let ok = cli('fine', '', 0)
        let state = null
        let store = {
            get: () => state,
            set: (v) => {
                state = JSON.parse(JSON.stringify(v))
            }
        }
        //守門之用量查詢以替身代之(不查真實帳號), 快取state每次獨立
        let quotaGate = { readers: { codex: async () => ({ ok: true, windows: [] }) }, state: createQuotaGateState() }
        let call = () => dispatchAiFallback('abc', {
            providers: [{ id: 'codex:lim', kind: 'codex', exe: limExe, extraArgs: ['--json'], cleanCodexRefs: false }, { id: 'codex:ok', kind: 'codex', exe: ok, cleanCodexRefs: false }],
            store,
            cooldownMs: 600000,
            coolAfterFails: 1,
            quotaGate,
        })
        return { call, state: () => state }
    }

    it('遞補層: 額度用盡之codex條目依limitUntil入帳, 不寫條目冷卻, 重置前不再派', async function() {
        let { msg, until } = soon()
        let pad = line({ type: 'item.completed', item: { type: 'agent_message', text: 'x'.repeat(3000) } })
        let f = fallbackOf(cli([started, pad, failed(msg)].join('\n'), '', 1))
        let r1 = await f.call()
        let q = f.state().quota['entry:codex:lim']
        let r2 = await f.call()
        assert.strict.deepEqual([r1.providerId, r1.tried[0].errorType, q.until, q.source, Object.keys(f.state().cooling || {})], ['codex:ok', 'quota', until, 'limit-text', []])
        assert.strict.deepEqual([r2.providerId, r2.tried[0].providerId, r2.tried[0].outcome], ['codex:ok', 'codex:lim', 'quota-skip'])
    })

    it('遞補層: 重置時刻不可得者不入帳, 照舊計持久連敗', async function() {
        let f = fallbackOf(cli([started, failed(`${PRO} or try again later.`)].join('\n'), '', 1))
        let r1 = await f.call()
        assert.strict.deepEqual([r1.providerId, r1.tried[0].errorType, Object.keys(f.state().quota || {}), Object.keys(f.state().cooling || {})], ['codex:ok', 'quota', [], ['codex:lim']])
        assert.strict.deepEqual(f.state().cooling['codex:lim'].reason, 'streak')
    })

})
