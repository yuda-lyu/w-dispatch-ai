import assert from 'assert'
import dispatchApiOpenaiResponses, { extractOutputText } from '../src/dispatchApiOpenaiResponses.mjs'
import dispatchAi from '../src/dispatchAi.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import dispatchAiWkf from '../src/dispatchAiWkf.mjs'
import salvageTruncatedArray from '../src/wkf/salvageTruncatedArray.mjs'
import fakeServerForApiTest from './tools/fakeServerForApiTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


describe('dispatchApiOpenaiResponses', function() {

    cliGuard()

    let svr = null

    before(async function() {
        svr = await fakeServerForApiTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    it('extractOutputText只取message型之output_text, 略過reasoning且多段依序串接', function() {
        let r = [
            extractOutputText([
                { type: 'reasoning', content: [] },
                { type: 'message', content: [{ type: 'output_text', text: '完成' }] },
            ]),
            extractOutputText([
                { type: 'message', content: [{ type: 'output_text', text: 'AA' }] },
                { type: 'reasoning', content: [] },
                { type: 'message', content: [{ type: 'output_text', text: 'BB' }] },
            ]),
            extractOutputText([{ type: 'reasoning', content: [] }]), //僅思考
            extractOutputText(null),
            extractOutputText([]),
        ]
        let rr = ['完成', 'AABB', '', '', '']
        assert.strict.deepEqual(r, rr)
    })

    it('prompt/baseURL/model之必填檢核, 回傳錯誤結果物件且不reject', async function() {
        let t1 = await dispatchApiOpenaiResponses('')
        let t2 = await dispatchApiOpenaiResponses('abc', { model: 'echo' })
        let t3 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url })
        let r = [[t1.ok, t1.error], [t2.ok, t2.error], [t3.ok, t3.error, t3.errorType]]
        let rr = [
            [false, 'prompt must be a non-empty string'],
            [false, 'baseURL must be a non-empty string'],
            [false, 'model must be a non-empty string', 'params'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('請求打/responses端點, prompt置於input、system置於instructions', async function() {
        let t = await dispatchApiOpenaiResponses('中文prompt\n第二行', {
            baseURL: svr.url, key: 'sk-good-1', model: 'echo', system: '你是審計者', body: { max_output_tokens: 2048 },
        })
        let o = svr.lastRequest() //伺服器端取證通道(成功之stdout回聲之金鑰已遮蔽為***, 2026-11-25 t628; 不以回聲驗標頭)
        let r = [t.ok, t.code, t.attempts, o.auth, o.body.model, o.body.input, o.body.instructions, o.body.max_output_tokens, o.body.messages]
        let rr = [true, 200, 1, 'Bearer sk-good-1', 'echo', '中文prompt\n第二行', '你是審計者', 2048, undefined]
        assert.strict.deepEqual(r, rr)
    })

    it('baseURL尾端斜線正規化, 未給key時不帶Authorization標頭', async function() {
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url + '///', model: 'echo' })
        let o = svr.lastRequest() //伺服器端取證通道
        let r = [t.ok, t.code, o.auth, Object.keys(o.headers).includes('authorization')]
        let rr = [true, 200, '', false]
        assert.strict.deepEqual(r, rr)
    })

    it('多個message元素依序串接為stdout', async function() {
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'multi-message' })
        let r = [t.ok, t.stdout]
        let rr = [true, 'AABB']
        assert.strict.deepEqual(r, rr)
    })

    it('預設帶Accept-Encoding: identity——伺服器壓縮卻漏標Content-Encoding時仍可正確解析(同dispatchApiOpenaiCompat)', async function() {
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'br-noheader' })
        let r = [t.ok, t.code, t.stdout, t.error]
        let rr = [true, 200, '完成', '']
        assert.strict.deepEqual(r, rr)
    })

    it('status非completed預設失敗不回半截內容: incomplete(截斷, 無可見輸出另附說明)與failed(非截斷)', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'failed' })
        let r = [
            [t1.ok, t1.errorType, t1.error, t1.truncated, t1.finishReason],
            [t2.ok, t2.errorType, t2.error, t2.truncated],
        ]
        let rr = [
            [false, 'incomplete', 'INCOMPLETE_RESPONSE: status=incomplete (max_output_tokens); no visible output (reasoning may have used up the output token limit)', true, 'length'],
            [false, 'incomplete', 'INCOMPLETE_RESPONSE: status=failed (upstream blew up)', false],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('截斷(incomplete)帶部分文字預設失敗; acceptTruncated:true且validate通過則ok帶truncated; content_filter一律失敗; 重試遇截斷不重打', async function() {
        let salvage = (s) => salvageTruncatedArray(s) !== null
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete-partial' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete-partial', acceptTruncated: true, validate: salvage })
        let t3 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete-filter', acceptTruncated: true })
        let t4 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete-partial', maxRetries: 2, retryDelayMs: 10 })
        let r = [
            [t1.ok, t1.errorType, t1.truncated, t1.finishReason, t1.error],
            [t2.ok, t2.stdout, t2.truncated, t2.finishReason],
            [t3.ok, t3.errorType, t3.truncated, t3.finishReason],
            t4.attempts,
        ]
        let rr = [
            [false, 'incomplete', true, 'length', 'INCOMPLETE_RESPONSE: status=incomplete (max_output_tokens)'],
            [true, '[{"a":1},{"b":2},{"c":', true, 'length'],
            [false, 'incomplete', true, 'content_filter'],
            1,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('failed與缺status非截斷(truncated為false), 遞補鏈照舊逐把換金鑰; 完成時finishReason為stop', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'no-status' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'echo' })
        let tf = await dispatchAiFallback('abc', {
            providers: [{ id: 'g-failed', kind: 'api-openai-responses', baseURL: svr.url, model: 'failed', keys: ['sk-f0', 'sk-f1'] }],
        })
        let r = [
            [t1.ok, t1.errorType, t1.truncated, t1.error],
            [t2.ok, t2.truncated, t2.finishReason],
            tf.tried.map((x) => [x.keyId, x.outcome]),
        ]
        let rr = [
            [false, 'incomplete', false, 'INCOMPLETE_RESPONSE: status=missing (unknown)'],
            [true, false, 'stop'],
            [['g-failed#0', 'next-key'], ['g-failed#1', 'next-key']],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('INVALID_RESPONSE分拆: HTTP 200但本體非JSON另報body is not JSON(附原始位元組資訊), JSON缺output維持原訊息', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'garbage-200' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'no-output' })
        let r = [[t1.ok, t1.errorType, t1.error], [t2.ok, t2.errorType, t2.error]]
        let rr = [
            [false, 'invalid-response', 'INVALID_RESPONSE: body is not JSON (8 bytes, first bytes 8bef0200e4ff1122, content-encoding=none, content-type=application/json)'],
            [false, 'invalid-response', 'INVALID_RESPONSE: missing output array'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('validate拋錯視同驗證失敗, Promise照常resolve不reject', async function() {
        let boom = () => {
            throw new Error('boom-validate')
        }
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'echo', validate: boom })
        let r = [t.ok, t.errorType, t.error, t.stderr.includes('boom-validate')]
        let rr = [false, 'validation', 'OUTPUT_VALIDATION_FAILED', true]
        assert.strict.deepEqual(r, rr)
    })

    it('結構不合規之回應: 缺output陣列、非JSON、僅reasoning無message', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'no-output' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'not-json' })
        let t3 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'reasoning-only' })
        let r = [
            [t1.ok, t1.errorType, t1.error],
            [t2.ok, t2.errorType],
            [t3.ok, t3.errorType, t3.error],
        ]
        let rr = [
            [false, 'invalid-response', 'INVALID_RESPONSE: missing output array'],
            [false, 'invalid-response'],
            [false, 'invalid-response', 'INVALID_RESPONSE: no output_text in output messages'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('output含function_call時以TOOL_CALLS_UNSUPPORTED回報而不假裝成功', async function() {
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'tool-calls' })
        let r = [t.ok, t.errorType, t.error.indexOf('TOOL_CALLS_UNSUPPORTED') === 0, t.stdout]
        let rr = [false, 'tool-unsupported', true, '']
        assert.strict.deepEqual(r, rr)
    })

    it('validate未過為OUTPUT_VALIDATION_FAILED(令遞補層可統一分流)', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'echo', validate: 'min:100000' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'empty-content', validate: 'nonempty' })
        let r = [
            [t1.ok, t1.error, t1.errorType, t1.stdout.length > 0],
            [t2.ok, t2.errorType], //空內容於取值階段即判invalid-response
        ]
        let rr = [
            [false, 'OUTPUT_VALIDATION_FAILED', 'validation', true],
            [false, 'invalid-response'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('壞金鑰與未知model皆401(同Zen實測), 4xx不重試', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-bad', model: 'echo', maxRetries: 3 })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'no-such-model', maxRetries: 3 })
        let r = [
            [t1.ok, t1.code, t1.errorType, t1.attempts, t1.stderr.includes('AuthError')],
            [t2.ok, t2.code, t2.attempts, t2.stderr.includes('is not supported')],
        ]
        let rr = [
            [false, 401, 'http', 1, true],
            [false, 401, 1, true],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('429與5xx依maxRetries重試, 逾時error以TIMEOUT開頭', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-retry', model: 'flaky-429', maxRetries: 2, retryDelayMs: 10 })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'slow', timeoutMs: 500 })
        let r = [
            [t1.ok, t1.attempts, JSON.parse(t1.stdout).attempt],
            [t2.ok, t2.code, t2.errorType, t2.error.indexOf('TIMEOUT') === 0],
        ]
        let rr = [
            [true, 2, 2],
            [false, null, 'timeout', true],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('usage原樣透傳(欄位名為input_tokens/output_tokens, 與chat/completions不同)', async function() {
        let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'echo' })
        let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, key: 'sk-good-1', model: 'incomplete' })
        let r = [t1.usage, t2.usage] //失敗結果亦帶出已耗token
        let rr = [
            { input_tokens: 5, output_tokens: 11, total_tokens: 16 },
            { input_tokens: 5, output_tokens: 11, total_tokens: 16 },
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('可作為dispatchAi之kind與dispatchAiFallback之條目', async function() {
        let t1 = await dispatchAi('api-openai-responses', 'abc', { baseURL: svr.url, key: 'sk-good-1', model: 'echo' })
        //遞補: responses型條目失敗(未知model→401)後換chat/completions型條目成功, 兩kind混用於同一鏈
        let t2 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'r-bad', kind: 'api-openai-responses', baseURL: svr.url, model: 'no-such-model', keys: ['sk-good-a'] },
                { id: 'c-ok', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-good-b'] },
            ],
        })
        let r = [t1.ok, JSON.parse(t1.stdout).body.model, t2.ok, t2.providerId, t2.tried.map((x) => [x.providerId, x.outcome])]
        let rr = [true, 'echo', true, 'c-ok', [['r-bad', 'next-key'], ['c-ok', 'ok']]]
        assert.strict.deepEqual(r, rr)
    })

    it('可作為工作流provider, 回覆經解析與檢核', async function() {
        let wkf = dispatchAiWkf({
            providers: {
                'resp-echo': { kind: 'api-openai-responses', baseURL: svr.url, model: 'echo', keys: ['sk-good-w'] },
            },
            defaults: { promptPrefix: '' },
        })
        let t = await wkf.callAi('abc', { spec: { use: 'resp-echo' }, check: (j) => j.body.model === 'echo' })
        let r = [t.ok, t.providerId, t.keyId, svr.lastRequest().auth, t.json.body.input, t.usage.total_tokens] //auth改讀伺服器端取證通道(t.json為遮蔽後之stdout所解析)
        let rr = [true, 'resp-echo', 'resp-echo#0', 'Bearer sk-good-w', 'abc', 16]
        assert.strict.deepEqual(r, rr)
    })

    it('金鑰含換行等非法標頭字元(送出前失敗)時錯誤訊息遮蔽金鑰, errorType仍為fetch', async function() {
        //規格: README行為變更紀錄1.0.48(送出前錯誤訊息遮蔽標頭值, errorType仍為fetch; 帳本R-REDACT-1)
        let key = 'sk-LEAKTEST-0123456789\nX'
        let t = await dispatchApiOpenaiResponses('abc', { baseURL: svr.url, model: 'echo', key })
        let r = [t.ok, t.errorType, t.error.includes('LEAKTEST'), t.error.includes('***')]
        let rr = [false, 'fetch', false, true]
        assert.strict.deepEqual(r, rr)
    })

    it('回應之status、incomplete_details.reason、error.message／code為無法轉字串之值(toString非函數之物件或含之陣列)時不reject, 視為未給而回incomplete失敗結果(2026-12-16 da1221c)', async function() {
        //規格(本函數JSDoc: 回傳Promise, resolve回傳結果物件; README第134條): 伺服器任何回應值皆不得使本函數reject; 非字串、數值、布林者視為未給(同api-anthropic之category、finishReason之正規化)
        let H = { toString: 1, valueOf: 1 } //JSON可表達之值; 樣板字串轉型時拋TypeError
        let NV = '; no visible output (reasoning may have used up the output token limit)'
        let msg = (text) => ({ type: 'message', content: [{ type: 'output_text', text }] })
        //[案名, 回應本體, 期望之error, finishReason, truncated, stdout]
        let cases = [
            ['reason', { status: 'incomplete', incomplete_details: { reason: H }, output: [] }, `INCOMPLETE_RESPONSE: status=incomplete (incomplete)${NV}`, 'incomplete', true, ''],
            ['reason陣列', { status: 'incomplete', incomplete_details: { reason: [H] }, output: [] }, `INCOMPLETE_RESPONSE: status=incomplete (incomplete)${NV}`, 'incomplete', true, ''],
            ['reason有部分文字', { status: 'incomplete', incomplete_details: { reason: H }, output: [msg('半截')] }, 'INCOMPLETE_RESPONSE: status=incomplete (incomplete)', 'incomplete', true, '半截'],
            ['status', { status: H, output: [] }, 'INCOMPLETE_RESPONSE: status=missing (unknown)', '', false, ''],
            ['error.message', { status: 'failed', error: { message: H }, output: [] }, 'INCOMPLETE_RESPONSE: status=failed (failed)', 'failed', false, ''],
            ['message不可轉而code可', { status: 'failed', error: { message: H, code: 'server_error' }, output: [] }, 'INCOMPLETE_RESPONSE: status=failed (server_error)', 'failed', false, ''],
            ['error.code', { status: 'failed', error: { code: H }, output: [] }, 'INCOMPLETE_RESPONSE: status=failed (failed)', 'failed', false, ''],
            ['未截斷而reason', { status: 'failed', incomplete_details: { reason: H }, output: [] }, 'INCOMPLETE_RESPONSE: status=failed (failed)', 'failed', false, ''],
        ]
        let realFetch = globalThis.fetch
        let body = ''
        globalThis.fetch = async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
        try {
            for (let [name, j, error, finishReason, truncated, stdout] of cases) {
                body = JSON.stringify(j)
                let t = await dispatchApiOpenaiResponses('abc', { baseURL: 'http://127.0.0.1:9/v1', model: 'm', maxRetries: 0 })
                assert.strict.deepEqual(
                    [name, t.ok, t.errorType, t.error, t.finishReason, t.truncated, t.stdout, t.code],
                    [name, false, 'incomplete', error, finishReason, truncated, stdout, 200],
                )
            }
        }
        finally {
            globalThis.fetch = realFetch
        }
    })

    it('回應之error.code為數值、布林時仍列入訊息; 成功回應(status completed)之incomplete_details.reason為不可轉值者不受影響(2026-12-16 da1221c)', async function() {
        //規格(同上案): 僅物件與陣列視為未給; 數值與布林照舊呈現, 成功路徑行為不變
        let realFetch = globalThis.fetch
        let body = ''
        globalThis.fetch = async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
        try {
            body = JSON.stringify({ status: 'failed', error: { code: 500 }, output: [] })
            let t1 = await dispatchApiOpenaiResponses('abc', { baseURL: 'http://127.0.0.1:9/v1', model: 'm', maxRetries: 0 })
            body = JSON.stringify({ status: 'completed', incomplete_details: { reason: { toString: 1 } }, output: [{ type: 'message', content: [{ type: 'output_text', text: 'OK' }] }] })
            let t2 = await dispatchApiOpenaiResponses('abc', { baseURL: 'http://127.0.0.1:9/v1', model: 'm', maxRetries: 0 })
            body = JSON.stringify({ status: 'failed', error: { code: true }, output: [] })
            let t3 = await dispatchApiOpenaiResponses('abc', { baseURL: 'http://127.0.0.1:9/v1', model: 'm', maxRetries: 0 })
            assert.strict.deepEqual([t1.ok, t1.errorType, t1.error], [false, 'incomplete', 'INCOMPLETE_RESPONSE: status=failed (500)'])
            assert.strict.deepEqual([t2.ok, t2.stdout, t2.finishReason, t2.truncated], [true, 'OK', 'stop', false])
            assert.strict.deepEqual([t3.ok, t3.errorType, t3.error], [false, 'incomplete', 'INCOMPLETE_RESPONSE: status=failed (true)'])
        }
        finally {
            globalThis.fetch = realFetch
        }
    })

})
