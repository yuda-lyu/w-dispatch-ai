import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import createAiCaller from '../src/createAiCaller.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import { isCompactLine, createCompactWatch } from '../src/opencodeCompact.mjs'
import createFakeOpencodeEvents from './tools/fakeOpencodeEventsForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-opencodeCompact.test.mjs — 任務中途自動壓縮脈絡時, 結果加compacted: true(2026-12-31; 帳本R-OCCOMPACT-1)
//
// 對應規格句(opencodeCompact.mjs檔頭、dispatchOpencode.mjs檔頭【脈絡壓縮之旗標】):
//   C1 單行判讀: 只認事件流之text事件且part.synthetic與part.metadata.compaction_continue皆為true; 不比對文字;
//   C2 監看器: 跨區塊之行、末行無換行皆判得到; 超長之行只留尾端; reset後重新判讀;
//   C3 有事件流可讀者(detectTruncation為true, 或呼叫端自給--format json)且已壓縮 → 結果帶compacted: true; 成功與失敗結果皆同;
//   C4 沒有壓縮者不加此欄(含文字、工具輸出提到同樣字樣者); 沒有事件流(預設輸出格式)者不加此欄, 亦不自動加--format;
//   C5 其餘欄位(ok、errorType、stdout、error等)與沒有本功能時相同; 呼叫端之onStdout照收原始輸出;
//   C6 重試時每次嘗試重新判讀, 只看最後一次;
//   C7 經dispatchAiFallback、createAiCaller、工作流(每個名額之結果)帶出; 沒有壓縮者各層皆不加此欄。


let FD_TMP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'opencodeCompact')

//標示列(opencode 1.19.6實測之形狀); over: 覆寫part之欄位
let markOf = (over = {}, type = 'text') => JSON.stringify({ type, timestamp: 1, sessionID: 's', part: { id: 'p', messageID: 'm', sessionID: 's', type: 'text', metadata: { compaction_continue: true }, synthetic: true, text: 'Continue if you have next steps', time: { start: 1, end: 1 }, ...over } })
let MARK = markOf()


describe('opencode任務中途壓縮脈絡之旗標compacted', function() {

    cliGuard()

    let fake = null

    before(function() {
        fake = createFakeOpencodeEvents('fake-oc-compact')
        fs.rmSync(FD_TMP, { recursive: true, force: true }) //先清: 前次執行被強制終止者會留下次數檔
        fs.mkdirSync(FD_TMP, { recursive: true })
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
        fs.rmSync(FD_TMP, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD_TMP))
        }
        catch {}
    })

    let run = (scen, opt = {}) => dispatchOpencode('say OK', {
        exe: fake.exe,
        model: 'fake/m',
        ...opt,
        extraArgs: [`--fake-scenario=${scen}`, ...(opt.extraArgs || [])],
    })
    let has = (r) => Object.prototype.hasOwnProperty.call(r, 'compacted')
    let EOL = os.EOL

    describe('C1 單行判讀isCompactLine', function() {

        it('實測形狀之標示列為true; 行尾帶CR者亦同', function() {
            assert.deepEqual([isCompactLine(MARK), isCompactLine(`${MARK}\r`)], [true, true])
        })

        it('任一欄不符即為false: 事件型別、synthetic、compaction_continue之值與位置', function() {
            let bad = {
                eventType: markOf({}, 'reasoning'),
                noSynthetic: markOf({ synthetic: undefined }),
                syntheticFalse: markOf({ synthetic: false }),
                syntheticText: markOf({ synthetic: 'true' }),
                continueFalse: markOf({ metadata: { compaction_continue: false } }),
                continueText: markOf({ metadata: { compaction_continue: 'true' } }),
                continueInPart: markOf({ metadata: {}, compaction_continue: true }),
            }
            let r = Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, isCompactLine(v)]))
            assert.deepEqual(r, Object.fromEntries(Object.keys(bad).map((k) => [k, false])))
        })

        it('只有文字提到者為false: 摘要標題、字串值內含整行標示、非JSON', function() {
            let r = [
                JSON.stringify({ type: 'text', part: { type: 'text', text: '## Objective' } }),
                JSON.stringify({ type: 'text', part: { type: 'text', synthetic: true, text: 'compaction_continue' } }),
                JSON.stringify({ type: 'tool_use', part: { type: 'tool', state: { output: MARK } } }),
                'compaction_continue true',
                `x${MARK}`,
            ].map(isCompactLine)
            assert.deepEqual(r, [false, false, false, false, false])
        })

        it('非字串、空字串與非物件之JSON回false而不拋錯', function() {
            let r = [undefined, null, '', 1, true, {}, [MARK], '"compaction_continue"', '["compaction_continue"]', 'null'].map(isCompactLine)
            assert.deepEqual(r, r.map(() => false))
        })

    })

    describe('C2 監看器createCompactWatch', function() {

        it('標示列之任一處斷成兩個區塊皆判得到', function() {
            let bad = []
            for (let i = 0; i <= MARK.length; i++) {
                let w = createCompactWatch()
                w.push(`{"type":"step_start"}\n${MARK.slice(0, i)}`)
                w.push(`${MARK.slice(i)}\n{"type":"step_start"}\n`)
                if (w.hit() !== true) {
                    bad.push(i)
                }
            }
            assert.deepEqual(bad, [])
        })

        it('末行沒有換行亦判得到; 其後補上換行與他行結果不變', function() {
            let w = createCompactWatch()
            w.push(MARK)
            let r1 = w.hit()
            w.push('\n{"type":"step_start"}\n')
            assert.deepEqual([r1, w.hit()], [true, true])
        })

        it('沒有標示者為false; 標示列尚未收完者為false', function() {
            let a = createCompactWatch()
            a.push('{"type":"step_start"}\n{"type":"text","part":{"text":"## Objective"}}\n')
            let b = createCompactWatch()
            b.push(MARK.slice(0, -1))
            assert.deepEqual([createCompactWatch().hit(), a.hit(), b.hit()], [false, false, false])
        })

        it('超長之行(逾20萬字元、分段到達)其後之標示仍判得到, 該長行本身不誤判', function() {
            let w = createCompactWatch()
            w.push('{"type":"tool_use","part":{"state":{"output":"')
            for (let i = 0; i < 25; i++) {
                w.push('x'.repeat(8192))
            }
            let r1 = w.hit()
            w.push(`"}}}\n${MARK}\n`)
            assert.deepEqual([r1, w.hit()], [false, true])
        })

        it('尚未換行之殘留只留尾端65,536字元(記憶體有上限): 標示列恰為此長度者判得到, 多1字元者開頭已被捨去而判不到; 先前內容不佔下一行之額度', function() {
            let sized = (n) => {
                let pad = n - markOf({ text: '' }).length
                return markOf({ text: 'x'.repeat(pad) })
            }
            let hitOf = (n) => {
                let line = sized(n)
                assert.equal(line.length, n)
                let w = createCompactWatch()
                w.push(`{"type":"step_start"}\n${line.slice(0, 100)}`)
                w.push(line.slice(100))
                return w.hit()
            }
            assert.deepEqual([65535, 65536, 65537].map(hitOf), [true, true, false])
        })

        it('reset後重新判讀: 先前判中者與尚未收完之半行皆不留', function() {
            let w = createCompactWatch()
            w.push(`${MARK}\n`)
            let r1 = w.hit()
            w.reset()
            let r2 = w.hit()
            w.push(MARK.slice(0, 40))
            w.reset()
            w.push(`${MARK.slice(40)}\n`)
            let r3 = w.hit()
            w.push(`${MARK}\n`)
            assert.deepEqual([r1, r2, r3, w.hit()], [true, false, false, true])
        })

        it('收到非字串者略過而不拋錯', function() {
            let w = createCompactWatch()
            for (let v of [undefined, null, 1, {}, '']) {
                w.push(v)
            }
            w.push(`${MARK}\n`)
            assert.equal(w.hit(), true)
        })

    })

    describe('C3 有事件流可讀且已壓縮 → compacted: true', function() {

        it('detectTruncation為true: 成功結果帶compacted, stdout照現行規則還原(摘要與續跑訊息皆在內)', async function() {
            let r = await run('compacted', { detectTruncation: true })
            let text = ['## Objective\n- synthetic summary', 'Continue if you have next steps, or stop and ask for clarification if you are unsure how to proceed.', 'final answer', ''].join(EOL)
            assert.deepEqual([r.compacted, r.ok, r.errorType, r.finish, r.stdout], [true, true, undefined, 'stop', text])
        })

        it('只由呼叫端自給--format json(未開detectTruncation; 兩種寫法): 亦帶compacted, stdout為原始事件流', async function() {
            for (let extraArgs of [['--format', 'json'], ['--format=json']]) {
                let r = await run('compacted', { extraArgs })
                assert.deepEqual([r.compacted, r.ok, r.stdout.split('\n').filter((s) => isCompactLine(s)).length], [true, true, 1], extraArgs.join(' '))
            }
        })

        it('失敗結果亦帶: 最後一步截斷(incomplete)、離開碼非0(exec)、驗證不過(validation)', async function() {
            let len = await run('compacted-length', { detectTruncation: true })
            let err = await run('compacted-error', { detectTruncation: true })
            let val = await run('compacted', { detectTruncation: true, validate: () => false })
            assert.deepEqual(
                [len, err, val].map((r) => [r.compacted, r.ok, r.errorType]),
                [[true, false, 'incomplete'], [true, false, 'exec'], [true, false, 'validation']],
            )
        })

    })

    describe('C4 不加此欄之情形', function() {

        it('沒有壓縮: detectTruncation為true與自給--format json皆不加(以鍵之有無判定)', async function() {
            let a = await run('tool-then-stop', { detectTruncation: true })
            let b = await run('tool-then-stop', { extraArgs: ['--format', 'json'] })
            assert.deepEqual([a.ok, has(a), b.ok, has(b)], [true, false, true, false])
        })

        it('回覆與工具輸出提到壓縮字樣而未壓縮者不加', async function() {
            let a = await run('compact-words', { detectTruncation: true })
            let b = await run('compact-words', { extraArgs: ['--format', 'json'] })
            assert.deepEqual([a.ok, a.stdout.includes('## Objective'), has(a), b.stdout.includes('compaction_continue'), has(b)], [true, true, false, true, false])
        })

        it('預設輸出格式(沒有事件流): 不加, 且不自動加--format', async function() {
            let r = await run('compacted', {})
            let args = JSON.parse((await run('echo-args', {})).stdout.trim())
            assert.deepEqual([r.ok, r.stdout.includes('## Objective'), has(r), args.some((a) => a.startsWith('--format'))], [true, true, false, false])
        })

        it('呼叫端自給--format default而開detectTruncation: 沒有事件流, 不加', async function() {
            let r = await run('compacted', { detectTruncation: true, extraArgs: ['--format', 'default'] })
            assert.deepEqual([r.ok, has(r)], [true, false])
        })

    })

    describe('C5 其餘欄位與回調不變', function() {

        it('compacted以外之欄位名與未壓縮之成功結果相同', async function() {
            let keys = (r) => Object.keys(r).filter((k) => k !== 'compacted').sort()
            let a = await run('compacted', { detectTruncation: true })
            let b = await run('tool-then-stop', { detectTruncation: true })
            let c = await run('compacted', { extraArgs: ['--format', 'json'] })
            let d = await run('tool-then-stop', { extraArgs: ['--format', 'json'] })
            assert.deepEqual([keys(a), keys(c)], [keys(b), keys(d)])
        })

        it('呼叫端之onStdout照收全部原始輸出(自給--format json者與結果之stdout相同)', async function() {
            for (let extra of [{ detectTruncation: true }, { extraArgs: ['--format', 'json'] }]) {
                let got = ''
                let r = await run('compacted', {
                    ...extra,
                    onStdout: (s) => {
                        got += s
                    },
                })
                let raw = got.split('\n').filter((s) => s.trim() !== '').map((s) => JSON.parse(s).type)
                assert.deepEqual(
                    [r.compacted, raw, extra.detectTruncation === true || got === r.stdout],
                    [true, ['step_start', 'tool_use', 'step_finish', 'step_start', 'text', 'step_finish', 'text', 'step_start', 'text', 'step_finish'], true],
                )
            }
        })

        it('注入金鑰(輸出經遮蔽)者亦判得到', async function() {
            let r = await run('compacted', { detectTruncation: true, provider: 'opencode', key: 'k-synthetic-0001' })
            assert.deepEqual([r.compacted, r.ok], [true, true])
        })

    })

    describe('C6 重試時只看最後一次嘗試', function() {

        it('第一次壓縮後失敗、第二次未壓縮而成功: 不加; 兩次皆壓縮者帶', async function() {
            let once = path.join(FD_TMP, 'count-once.txt')
            let opt = { detectTruncation: true, validate: (s) => s.includes('hello'), maxRetries: 1, retryDelayMs: 10 }
            let a = await run('compacted-once', { ...opt, extraArgs: [`--fake-count-file=${once}`] })
            let b = await run('compacted', { ...opt })
            assert.deepEqual([a.ok, a.attempts, has(a), b.ok, b.attempts, b.compacted], [true, 2, false, false, 2, true])
        })

    })

    describe('C7 各層帶出', function() {

        let entry = (id, scen) => ({ id, kind: 'opencode', exe: fake.exe, model: 'fake/m', detectTruncation: true, extraArgs: [`--fake-scenario=${scen}`] })

        it('dispatchAiFallback: 成功與全數失敗之結果皆帶; 換到未壓縮之下一條而成功者不帶', async function() {
            let call = (providers) => dispatchAiFallback('say OK', { providers, validate: 'nonempty', spawnGate: false })
            let a = await call([entry('a', 'compacted')])
            let b = await call([entry('b', 'compacted-error')])
            let c = await call([entry('c1', 'compacted-error'), entry('c2', 'stop')])
            assert.deepEqual([a.ok, a.compacted, b.ok, b.compacted, c.ok, c.providerId, has(c)], [true, true, false, true, true, 'c2', false])
        })

        it('createAiCaller: 帶出; 未壓縮者不帶', async function() {
            let call = (scen) => createAiCaller({ catalogue: [entry('a', scen)], env: {}, spawnGate: false }).callAI('say OK', { validate: 'nonempty' })
            let a = await call('compacted')
            let b = await call('stop')
            assert.deepEqual([a.ok, a.compacted, b.ok, has(b)], [true, true, true, false])
        })

        it('工作流: 每個名額之結果帶出(callAi、runFanout之agents與integrateDetail、runRolePipeline之stages), 失敗名額亦同; 未壓縮者不帶', async function() {
            let of = (scen) => {
                let { id, ...e } = entry('x', scen)
                return e
            }
            let wkf = dispatchAiWkf({ providers: { yes: of('compacted'), no: of('stop'), bad: of('compacted-error') }, defaults: { rawText: true, spawnGate: false } })
            let one = await wkf.callAi('say OK', { spec: { use: 'yes' } })
            let fan = await wkf.runFanout({ task: 'say OK', agents: [{ use: 'yes' }, { use: 'no' }, { use: 'bad' }], integrate: { use: 'yes', prompt: () => 'merge' } })
            let role = await wkf.runRolePipeline({ input: 'x', stages: [{ id: 's1', use: 'yes', prompt: () => 'a' }, { id: 's2', use: 'no', prompt: () => 'b' }] })
            assert.deepEqual(
                [one.ok, one.compacted, fan.agents.map((r) => [r.ok, r.compacted, has(r)]), fan.integrateDetail.compacted, role.stages.s1.compacted, has(role.stages.s2)],
                [true, true, [[true, true, true], [true, undefined, false], [false, true, true]], true, true, false],
            )
        })

    })

})
