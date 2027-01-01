import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import createAiCaller from '../src/createAiCaller.mjs'
import callAiWithFallback from '../src/wkf/callAiWithFallback.mjs'
import { isContextText, createContextWatch } from '../src/opencodeContext.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import { mainErrorText } from '../src/opencodeLimit.mjs'
import createFakeEvents from './tools/fakeOpencodeEventsForTest.mjs'
import createPlayCli from './tools/fakePlayCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-opencodeContext.test.mjs — opencode因提示詞逾模型脈絡而被伺服器拒收之判讀與遞補(回饋 #189; 帳本R-OCCONTEXT-1)
//
// 規格來源: 使用端回報#189與主控派工單——
//   C1 伺服器拒收者結果標failureKind 'context-too-long'(errorType維持'exec')並帶failureDetail; 字樣見opencodeContext.mjs檔頭【字樣之來源】。
//   C2 判讀只取CLI之錯誤輸出(事件流之error事件、stderr之`Error: `行、主要請求之ERROR日誌列), 不取模型之回覆文字; 只看最後一則錯誤。
//   C3 限流、逾時、一般失敗不標。同一請求不重試。
//   C4 遞補: 出自opencode條目者只跳過該條目(不換金鑰)並續試後續條目; 出自claude、api-anthropic者立即結束; tried與onEvent照記該次。
//   C5 全部條目皆失敗時, 頂層結果看得出是脈絡超限(failureKind、error之CONTEXT_TOO_LONG、contextTooLong)。
//   C6 與「輸出被截斷」(truncated)、「執行途中壓縮脈絡」(compacted)三者互不混淆。


//伺服器實際回過之三種訊息(使用端回報與內建條目之實測註解)
let REAL = [
    'Total tokens of multi-modal content and text exceed max message tokens',
    'The input (1065827 tokens) exceeds the model\'s context window of 1048570 tokens',
    'This request exceeds the model\'s maximum context length. Please shorten the prompt',
]

//opencode 1.19.6樣式表各款之例
let TABLE = [
    'prompt is too long: 250000 tokens > 200000 maximum',
    'request_too_large',
    'Input is too long for requested model.',
    'Your input exceeds the context window of this model',
    'The request exceeds the maximum context length of 131,072 tokens',
    'exceeds maximum context length (131072)',
    'The input token count (1200000) exceeds the maximum number of tokens allowed (1048576)',
    'tokens in request more than max tokens allowed',
    'This model\'s maximum prompt length is 131072 but the request contains 150000 tokens',
    'Please reduce the length of the messages or completion',
    'This endpoint\'s maximum context length is 40000 tokens',
    'Input length exceeds the maximum allowed input length of 30,000 tokens',
    'Input (90000 tokens) is longer than the model\'s context length (65536 tokens)',
    'the request exceeds the available context size, try increasing it',
    'tokens to keep from the initial prompt is greater than the context length',
    'invalid params, context window exceeds limit',
    'Your request exceeded model token limit: 262144',
    'context_length_exceeded',
    'Request Entity Too Large',
    'request body too large',
    'multimodal data size is too large',
    'context length is only 4096 tokens',
    'input length and `max_tokens` exceeds context length',
    'prompt too long; exceeded max context length by 5 tokens',
    'too large for model with 32768 maximum context length',
    'The prompt has 9,000 tokens, but the configured context size is 8,192 tokens',
    'model_context_window_exceeded',
    'Input exceeds context window of this model',
    'Context overflow: prompt is over the limit',
    'Session too large to compact - context exceeds model limit even after stripping media',
]

let evError = (message, name = 'APIError') => `${JSON.stringify({ type: 'error', sessionID: 's', error: { name, data: { message } } })}\n`
let evText = (text) => `${JSON.stringify({ type: 'text', sessionID: 's', part: { type: 'text', text, time: { start: 1, end: 2 } } })}\n`
let evStep = (reason) => `${JSON.stringify({ type: 'step_finish', sessionID: 's', part: { type: 'step-finish', reason, tokens: { total: 1 } } })}\n`
let logRow = (text, { agent = 'build', small = 'false', mode = 'primary' } = {}) => `timestamp=2027-01-01T00:00:00.000Z level=ERROR run=a1 message="stream error" providerID=opencode modelID=m session.id=s small=${small} agent=${agent} mode=${mode} error.error="${text}"\n`

let hitOf = ({ events = [], stderr = [], log = [] }) => {
    let w = createContextWatch()
    events.forEach((s) => w.pushEvents(s))
    stderr.forEach((s) => w.pushStderr(s))
    return w.hit(log)
}


describe('opencode脈絡超限(回饋 #189)', function() {

    cliGuard()

    this.timeout(60000)

    describe('isContextText', function() {

        it('C1 伺服器實際回過之訊息與opencode樣式表各款: 皆判中(不分大小寫)', function() {
            assert.deepEqual([...REAL, ...TABLE].filter((s) => !isContextText(s) || !isContextText(s.toUpperCase())), [])
        })

        it('C1 各字樣各自獨立: 一則訊息只靠其中一款即判中(逐款取其最短之例)', function() {
            assert.deepEqual(['exceeds the models context window', 'exceeds the models maximum context length', 'exceeds maximum context length of 9 tokens', 'too large to compact - exceeds model context limit', 'prompt has 1 token, but the configured context size is 1 token', 'prompt too long; exceeded context length'].filter((s) => !isContextText(s)), [])
        })

        it('C3 限流、服務暫停、一般錯誤、額度、籠統之大小字樣、非字串: 不判', function() {
            let rs = [
                'Rate limit exceeded: too many tokens per minute',
                'Too many requests: maximum context length is 40000 tokens',
                'Throttling error: prompt is too long',
                'Service unavailable: prompt is too long',
                'rate limit reached, please reduce the length of the messages',
                'too many tokens',
                'token limit exceeded',
                'file exceeds the limit of 5242880',
                '413 status code (no body)',
                'Bad Request',
                'Free usage limit reached',
                'the context window of this model is large',
                '',
                null,
                { message: REAL[0] },
            ].filter((s) => isContextText(s))
            assert.deepEqual(rs, [])
        })

        it('C1 只比對訊息前段(至8000字元): 其後轉述之內容不算', function() {
            let of = (n) => `${'a'.repeat(n - REAL[0].length)}${REAL[0]}` //字樣之末字元恰為第n個字元
            assert.deepEqual([isContextText(of(8000)), isContextText(of(8001))], [true, false])
        })

    })

    describe('createContextWatch: 來源與先後', function() {

        it('C2 三種來源皆判, 回傳該則錯誤之訊息', function() {
            assert.equal(hitOf({ events: [evError(REAL[1])] }), REAL[1])
            assert.equal(hitOf({ stderr: [`Error: ${REAL[1]}\n`] }), REAL[1])
            assert.equal(hitOf({ stderr: [`Error:${REAL[1]}\n`] }), REAL[1]) //冒號後無空白
            assert.equal(hitOf({ log: [logRow(REAL[0]).trim()] }), REAL[0])
        })

        it('C2 事件流之錯誤類別為ContextOverflowError者不看字樣; 其他類別須字樣命中', function() {
            assert.equal(hitOf({ events: [evError('over', 'ContextOverflowError')] }), 'over')
            assert.equal(hitOf({ events: [evError('over')] }), null)
        })

        it('C2 模型之回覆文字、工具結果、stderr之其他行: 不看', function() {
            let tool = `${JSON.stringify({ type: 'tool_use', sessionID: 's', part: { tool: 'bash', state: { status: 'error', error: REAL[0] } } })}\n`
            assert.equal(hitOf({ events: [evText(`"error" ${REAL[0]}`), tool] }), null)
            assert.equal(hitOf({ events: [evError(REAL[1]), tool] }), REAL[1]) //錯誤之後之工具結果(內含"error"字樣)不取代該則錯誤
            assert.equal(hitOf({ stderr: [`${REAL[0]}\n`, `note Error: ${REAL[0]}\n`, `Error: boom\n${REAL[0]}\n`] }), null)
            assert.equal(hitOf({ stderr: [`Error: ${REAL[1]}\nnote Error: x\n`] }), REAL[1])
        })

        it('C2 只看最後一則錯誤: 先前之脈絡超限已排除而最後為他因者不判, 反之判中', function() {
            assert.equal(hitOf({ events: [evError(REAL[0]), evError('Unauthorized')] }), null)
            assert.equal(hitOf({ events: [evError('Unauthorized'), evError(REAL[0])] }), REAL[0])
            assert.equal(hitOf({ stderr: [`Error: ${REAL[0]}\nError: boom\n`] }), null)
            assert.equal(hitOf({ log: [logRow(REAL[0]), logRow('AI_APICallError: Unauthorized')] }), null)
        })

        it('C2 C6 事件流: 錯誤之後又有完成之步驟者(已壓縮脈絡而續跑)不判, 亦不退看日誌列; 其後再次拒收者判中; 錯誤之前完成之步驟不影響', function() {
            let e = evError(REAL[0], 'ContextOverflowError')
            assert.equal(hitOf({ events: [e, evText('x'), evStep('stop')], log: [logRow(REAL[0])] }), null)
            assert.equal(hitOf({ events: [e, evStep('tool-calls'), evError(REAL[1])] }), REAL[1])
            assert.equal(hitOf({ events: [evStep('tool-calls'), e] }), REAL[0])
            assert.equal(hitOf({ events: [e, evText('"step_finish"')] }), REAL[0])
            assert.equal(hitOf({ events: [evStep('tool-calls')], log: [logRow(REAL[0])] }), REAL[0])
        })

        it('C2 來源之優先序為事件流、stderr之Error行、日誌列: 前者有內容即不看後者', function() {
            assert.equal(hitOf({ events: [evError('Unauthorized')], stderr: [`Error: ${REAL[0]}\n`], log: [logRow(REAL[0])] }), null)
            assert.equal(hitOf({ stderr: ['Error: boom\n'], log: [logRow(REAL[0])] }), null)
            assert.equal(hitOf({ events: [evText('x')], stderr: ['noise\n'], log: [logRow(REAL[0])] }), REAL[0])
        })

        it('C2 日誌列: 標題用附帶請求、子代理、非ERROR級之列不看', function() {
            assert.equal(hitOf({ log: [logRow(REAL[0], { agent: 'title', small: 'true' })] }), null)
            assert.equal(hitOf({ log: [logRow(REAL[0], { mode: 'subagent' })] }), null)
            assert.equal(hitOf({ log: [logRow(REAL[0]).replace('level=ERROR', 'level=WARN')] }), null)
            assert.equal(mainErrorText([]), '')
        })

        it('C2 切在任一位置、CRLF、末行未換行、行首帶色碼: 結果皆同; 取結果不影響其後之判讀', function() {
            let s = `\x1b[91m\x1b[1mError: \x1b[0m${REAL[1]}\r\n`
            for (let i = 1; i < s.length; i++) {
                assert.equal(hitOf({ stderr: [s.slice(0, i), s.slice(i)] }), REAL[1], `切點${i}`)
            }
            let e = evError(REAL[1])
            for (let i = 1; i < e.length; i++) {
                assert.equal(hitOf({ events: [e.slice(0, i), e.slice(i)] }), REAL[1], `切點${i}`)
            }
            let w = createContextWatch()
            w.pushStderr(`Error: ${REAL[1]}`)
            assert.deepEqual([w.hit([]), w.hit([])], [REAL[1], REAL[1]])
            w.pushStderr(' more\nError: boom\n')
            assert.equal(w.hit([]), null)
        })

        it('C2 單行恰為1 MiB者照判, 多1字元即捨棄: 有無換行皆同', function() {
            let of = (n) => `Error: ${REAL[0]} `.padEnd(n, 'x')
            let max = 1024 * 1024
            assert.deepEqual([of(max), `${of(max)}\n`, of(max + 1), `${of(max + 1)}\n`].map((s) => hitOf({ stderr: [s] }) !== null), [true, true, false, false])
        })

        it('C2 單行逾1 MiB者整行捨棄(判定不隨切法而異), 其後之錯誤照判; reset後不留前次', function() {
            let big = `Error: ${REAL[0]} ${'x'.repeat(1024 * 1024)}`
            assert.equal(hitOf({ stderr: [`${big}\n`] }), null)
            assert.equal(hitOf({ stderr: [big, 'y'] }), null)
            assert.equal(hitOf({ stderr: [big, 'y', '\n', `Error: ${REAL[1]}\n`] }), REAL[1])
            assert.equal(hitOf({ stderr: [`Error: ${REAL[1]}\n${big}`] }), REAL[1])
            let w = createContextWatch()
            w.pushStderr(`Error: ${REAL[0]}\n${big}`)
            w.pushEvents(evError(REAL[0]))
            w.reset()
            assert.equal(w.hit([]), null)
            w.pushStderr(`Error: ${REAL[2]}\n`)
            assert.equal(w.hit([]), REAL[2])
        })

    })

    describe('dispatchOpencode與遞補層', function() {

        let fake = null
        before(function() {
            fake = createPlayCli('fake-oc-context')
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        let over = (text = REAL[1]) => fake.play([['err', `Error: ${text}\n`]], { code: 1 })
        let boom = () => fake.play([['err', 'Error: boom\n']], { code: 1 })
        let good = () => fake.play([['out', 'fine\n']])
        let call = (p, opt = {}) => dispatchOpencode('abc', { exe: fake.exe, extraArgs: p.args, opencodeLog: false, spawnGate: false, retryDelayMs: 1, ...opt })
        let sum = (r) => [r.ok, r.errorType, r.failureKind]
        let oc = (id, p, more = {}) => ({ id, kind: 'opencode', exe: fake.exe, extraArgs: p.args, ...more })
        let run = async (providers, opt = {}) => {
            let ev = []
            let r = await dispatchAiFallback('abc', { providers, spawnGate: false, opencodeLog: false, retryDelayMs: 1, onEvent: (e) => ev.push(e), ...opt })
            return { r, ev }
        }

        it('C1 三種訊息: ok:false、errorType exec、failureKind context-too-long、failureDetail為該訊息(修前無failureKind)', async function() {
            for (let text of REAL) {
                let r = await call(over(text))
                assert.deepEqual([...sum(r), r.failureDetail, r.code], [false, 'exec', 'context-too-long', text, 1])
            }
        })

        it('C1 事件流(detectTruncation)與日誌列之來源: 同樣標明', async function() {
            let a = await call(fake.play([['out', evError(REAL[0])]], { code: 1 }), { detectTruncation: true })
            let b = await call(fake.play([['err', logRow(REAL[0])]], { code: 1 }))
            assert.deepEqual([[...sum(a), a.failureDetail], [...sum(b), b.failureDetail]], [[false, 'exec', 'context-too-long', REAL[0]], [false, 'exec', 'context-too-long', REAL[0]]])
        })

        it('C2 模型之回覆談到脈絡超限而因他故失敗者不標: 預設格式之stdout與事件流之text皆然', async function() {
            let a = await call(fake.play([['out', `${REAL[0]}\nError: ${REAL[0]}\n`], ['err', 'Error: boom\n']], { code: 1 }))
            let b = await call(fake.play([['out', `${evText(`Error: ${REAL[0]}`)}${evError('Unauthorized')}`]], { code: 1 }), { detectTruncation: true })
            assert.deepEqual([sum(a), sum(b)], [[false, 'exec', undefined], [false, 'exec', undefined]])
        })

        it('C3 離開碼0、逾時、一般失敗、限流: 不標', async function() {
            let zero = await call(fake.play([['out', 'fine\n'], ['err', `Error: ${REAL[0]}\n`]]))
            let slow = await call(fake.play([['err', `Error: ${REAL[0]}\n`], ['out', 'x']], { code: 1, waitMs: 8000 }), { timeoutMs: 1500 })
            let other = await call(boom())
            let rate = await call(fake.play([['err', 'Error: Rate limit exceeded: too many tokens per minute\n']], { code: 1 }))
            assert.deepEqual([sum(zero), sum(slow), sum(other), sum(rate)], [[true, undefined, undefined], [false, 'timeout', undefined], [false, 'exec', undefined], [false, 'exec', undefined]])
        })

        it('C3 離開碼0而驗證不過者照舊為validation: 不因stderr之脈絡超限錯誤行而略過驗證', async function() {
            let r = await call(fake.play([['out', 'bad\n'], ['err', `Error: ${REAL[0]}\n`]]), { validate: () => false })
            assert.deepEqual(sum(r), [false, 'validation', undefined])
        })

        it('C3 離開碼0而輸出超過maxBuffer(failOnTruncated)者不標: errorType同為exec, 但行程正常結束, 不是伺服器拒收', async function() {
            let r = await call(fake.play([['err', `Error: ${REAL[0]}\n`], ['out', 'x'.repeat(300000)]]), { maxBuffer: 1000, failOnTruncated: true }) //遠大於管線一次可讀之量: 分數次到達, 後到者被丟棄
            assert.deepEqual([sum(r), r.code], [[false, 'exec', undefined], 0])
        })

        it('C3 已判明為他因者不改標: 免費層限流之日誌列、迴圈拒絕(doom_loop)與脈絡超限之錯誤行並存', async function() {
            let ctx = ['err', `Error: ${REAL[0]}\n`]
            let row = logRow('AI_APICallError: Rate limit exceeded. Please try again later.').replace('modelID=m', 'modelID=m-free')
            let rate = await call(fake.play([ctx, ['err', row]], { code: 1, waitMs: 300 }))
            let doom = await call(fake.play([ctx, ['err', 'permission requested: doom_loop (bash); auto-rejecting\n']], { code: 1 }))
            assert.deepEqual([sum(rate), sum(doom)], [[false, 'exec', 'rate-limit'], [false, 'denied', undefined]])
        })

        it('C2 每次嘗試重新判讀: 前次嘗試為脈絡超限、末次為他因而無錯誤訊息者不標', async function() {
            let p = fake.play([['err', `Error: ${REAL[0]}\n`]], { code: 1, later: [['err', 'noise\n']] })
            let r = await call(p, { stopOnLimit: false, maxRetries: 1 })
            assert.deepEqual([p.calls(), sum(r)], [2, [false, 'exec', undefined]])
        })

        it('C3 同一請求不重試(maxRetries 2亦只送1次); 對照: 一般失敗照重試', async function() {
            let p = over()
            let q = boom()
            let r = await call(p, { maxRetries: 2 })
            await call(q, { maxRetries: 2 })
            assert.deepEqual([p.calls(), q.calls(), r.failureKind], [1, 3, 'context-too-long'])
        })

        it('C1 failureDetail遮蔽金鑰、折為單行且至多200字元', async function() {
            let key = 'sk-secret-0123456789abcdef'
            let r = await call(over(`${REAL[0]} ${key} ${'z'.repeat(400)}`), { key, provider: 'p' })
            assert.deepEqual([r.failureKind, r.failureDetail.length, r.failureDetail.includes(key), r.failureDetail.startsWith(REAL[0]), r.failureDetail.endsWith('…')], ['context-too-long', 200, false, true, true])
            let own = 'plainvalue0123456789' //不合任何金鑰樣式之機密值: 只能靠本次注入之金鑰遮蔽
            let e = await call(fake.play([['out', evError(`${REAL[0]}\nkey ${own}`)]], { code: 1 }), { key: own, provider: 'p', detectTruncation: true })
            assert.deepEqual([e.failureKind, e.failureDetail], ['context-too-long', `${REAL[0]} key ***`])
        })

        it('C1 stopOnLimit為false者同樣標明', async function() {
            let r = await call(over(), { stopOnLimit: false })
            assert.deepEqual(sum(r), [false, 'exec', 'context-too-long'])
        })

        it('C6 三者互不混淆: 輸出被截斷、脈絡超限、執行途中壓縮(成功者與拒收後壓縮而續跑完成者)', async function() {
            let ev = createFakeEvents('fake-oc-context-ev')
            try {
                let of = (r) => [...sum(r), r.truncated, r.compacted]
                let cut = await call(fake.play([['out', `${evText('half')}${evStep('length')}`]]), { detectTruncation: true })
                let ctx = await call(fake.play([['out', evError(REAL[0])]], { code: 1 }), { detectTruncation: true })
                let comp = await call({ args: ['--fake-scenario=compacted'] }, { exe: ev.exe, detectTruncation: true })
                let compErr = await call({ args: ['--fake-scenario=compacted-error'] }, { exe: ev.exe, detectTruncation: true })
                assert.deepEqual([of(cut), of(ctx), of(comp), of(compErr)], [
                    [false, 'incomplete', undefined, true, undefined],
                    [false, 'exec', 'context-too-long', undefined, undefined],
                    [true, undefined, undefined, undefined, true],
                    [false, 'exec', undefined, undefined, true], //拒收後壓縮而續跑完成: 離開碼1, 失敗原因不是脈絡超限
                ])
            }
            finally {
                ev.clean()
            }
        })

        it('C4 有2把金鑰之opencode條目: 只送1次、以skip-group跳過、改由下一條目成交; tried與onEvent記錄該次', async function() {
            let p = over()
            let { r, ev } = await run([oc('oc:a', p, { keys: ['k1', 'k2'], provider: 'p' }), oc('oc:b', good())])
            assert.deepEqual([r.ok, r.providerId, r.stdout.trim(), p.calls()], [true, 'oc:b', 'fine', 1])
            assert.deepEqual(r.tried.map((t) => [t.providerId, t.outcome, t.errorType, t.failureKind]), [['oc:a', 'skip-group', 'exec', 'context-too-long'], ['oc:b', 'ok', undefined, undefined]])
            assert.deepEqual(ev.filter((e) => ['skip-group', 'next-key', 'context-too-long'].includes(e.type)).map((e) => [e.type, e.providerId, e.failureKind, e.failureDetail]), [['skip-group', 'oc:a', 'context-too-long', REAL[1]]])
            assert.equal('contextTooLong' in r, false)
        })

        it('C4 對照: 一般失敗之opencode條目照舊換下一把金鑰', async function() {
            let p = boom()
            let { r } = await run([oc('oc:a', p, { keys: ['k1', 'k2'], provider: 'p' })])
            assert.deepEqual([r.ok, p.calls(), r.tried.map((t) => t.outcome), 'contextTooLong' in r, r.error.startsWith('CONTEXT_TOO_LONG')], [false, 2, ['next-key', 'next-key'], false, false])
        })

        it('C5 全部opencode條目皆脈絡超限: failureKind、error以CONTEXT_TOO_LONG開頭並帶原訊息、contextTooLong列出各條目', async function() {
            let { r } = await run([oc('oc:a', over(REAL[0])), oc('oc:b', over(REAL[1]))])
            assert.deepEqual([r.ok, r.errorType, r.failureKind, r.contextTooLong, r.tried.length], [false, 'exec', 'context-too-long', ['oc:a', 'oc:b'], 2])
            assert.ok(r.error.startsWith(`CONTEXT_TOO_LONG: ${REAL[1]} (all entries failed`), r.error)
        })

        it('C5 先脈絡超限、最後一筆為他因: error照最後一筆, contextTooLong仍列出先前之條目', async function() {
            let { r } = await run([oc('oc:a', over()), oc('oc:b', boom())])
            assert.deepEqual([r.ok, r.failureKind, r.contextTooLong, r.error.includes('boom'), r.error.includes('CONTEXT_TOO_LONG')], [false, undefined, ['oc:a'], true, false])
        })

        it('C4 出自claude條目者照舊立即結束整個呼叫(不試後續條目); 先前之opencode條目仍列於contextTooLong', async function() {
            let after = good()
            let c = fake.play([['out', 'Prompt is too long\n']], { code: 1 })
            let { r, ev } = await run([oc('oc:a', over()), { id: 'cl', kind: 'claude', exe: fake.exe, extraArgs: c.args, keys: ['k1', 'k2'] }, oc('oc:b', after)])
            assert.deepEqual([r.ok, r.failureKind, r.contextTooLong, r.tried.map((t) => t.outcome), c.calls(), after.calls()], [false, 'context-too-long', ['oc:a'], ['skip-group', 'context-too-long'], 1, 0])
            assert.deepEqual([r.error.startsWith('CONTEXT_TOO_LONG: '), ev.filter((e) => e.type === 'context-too-long').map((e) => e.providerId)], [true, ['cl']])
        })

        it('C4 預算用盡而提前返回者亦帶contextTooLong', async function() {
            //第1個條目被跳過時才令時鐘前進至預算用盡: 與假CLI執行快慢無關
            let after = good()
            let now = Date.now
            let onEvent = (e) => {
                if (e.type === 'skip-group') {
                    Date.now = () => now() + 60000
                }
            }
            let r = null
            try {
                r = (await run([oc('oc:a', over()), oc('oc:b', after)], { budgetMs: 60000, onEvent })).r
            }
            finally {
                Date.now = now
            }
            assert.deepEqual([r.ok, r.errorType, r.contextTooLong], [false, 'budget', ['oc:a']])
            assert.deepEqual([r.tried.map((t) => t.outcome), after.calls()], [['skip-group', 'budget-out'], 0])
        })

        it('C4 預算於用量查詢期間用盡而提前返回者亦帶contextTooLong', async function() {
            //第2個條目之用量查詢內令時鐘前進: 查詢前之預算檢查通過, 查詢後之檢查才判用盡
            let after = good()
            let now = Date.now
            let usage = () => {
                Date.now = () => now() + 60000
                return { ok: false, errorType: 'network', code: null, error: 'x' }
            }
            let go = oc('ocgo:b', after, { provider: 'opencode-go', model: 'opencode-go/m', keys: ['k1'] })
            let r = null
            try {
                r = (await run([oc('oc:a', over()), go], { budgetMs: 60000, quotaGate: { state: createQuotaGateState(), usage } })).r
            }
            finally {
                Date.now = now
            }
            assert.deepEqual([r.ok, r.error, r.errorType, r.contextTooLong], [false, 'budget exhausted', 'budget', ['oc:a']])
            assert.deepEqual([r.tried.map((t) => t.outcome), after.calls()], [['skip-group', 'budget-out'], 0])
        })

        it('C4 冷卻不視為限流: cooldownMs開啟時該條目不因單次脈絡超限進入冷卻', async function() {
            let state = {}
            let store = {
                get: () => state,
                set: (s) => {
                    state = s
                },
            }
            await run([oc('oc:a', over()), oc('oc:b', good())], { cooldownMs: 60000, store })
            assert.deepEqual(Object.keys(state.cooling || {}), [])
        })

        it('C5 工作流與createAiCaller之失敗結果皆帶contextTooLong與failureKind', async function() {
            let p = over()
            let entry = { kind: 'opencode', exe: fake.exe, extraArgs: p.args }
            let base = { spawnGate: false, opencodeLog: false }
            let a = await callAiWithFallback('abc', { ...base, providers: { x: entry }, spec: { use: 'x' }, rawText: true })
            let b = await dispatchAiWkf({ providers: { x: entry }, defaults: base }).callAi('abc', { spec: { use: 'x' } })
            let c = await createAiCaller({ catalogue: [], extraProviders: [{ id: 'x', ...entry, opencodeLog: false }], env: {}, spawnGate: false }).callAI('abc')
            assert.deepEqual([a, b, c].map((r) => [r.ok, r.contextTooLong, r.error.startsWith('CONTEXT_TOO_LONG: ')]), [[false, ['x'], true], [false, ['x'], true], [false, ['x'], true]])
            assert.deepEqual([a.failureKind, b.failureKind, c.failureKind], ['context-too-long', 'context-too-long', 'context-too-long'])

            //對照: 因他故失敗者不帶此鍵(各僅有時才帶)
            let d = await callAiWithFallback('abc', { ...base, providers: { x: { ...entry, extraArgs: boom().args } }, spec: { use: 'x' }, rawText: true })
            assert.deepEqual([d.ok, d.errorType, 'contextTooLong' in d], [false, 'exec', false])
        })

    })

})
