import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fetchQuotaJson from '../src/quota/fetchQuotaJson.mjs'
import fakeServerForQuotaTest from './tools/fakeServerForQuotaTest.mjs'

netGuard()


describe('fetchQuotaJson', function() {

    let svr = null

    before(async function() {
        svr = await fakeServerForQuotaTest()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    let call = (tok, o = {}) => fetchQuotaJson(svr.usageUrlClaude, { headers: { Authorization: `Bearer ${tok}` }, ...o })

    it('url無效回params, 不reject', async function() {
        let r = await fetchQuotaJson('')
        let rr = [r.ok, r.status, r.data, r.errorType]
        assert.strict.deepEqual(rr, [false, 0, null, 'params'])
    })

    it('opt不可讀(拋錯之getter)→params, 固定訊息不回顯例外訊息, 不reject、不發出請求(dai1158; V20)', async function() {
        let bad = {
            get headers() {
                throw new Error('boom-sk-leak-123456')
            },
        }
        let r = await fetchQuotaJson(svr.usageUrlClaude, bad)
        let rr = [r.ok, r.status, r.data, r.errorType, r.error]
        assert.strict.deepEqual(rr, [false, 0, null, 'params', 'opt is not readable: a property is unreadable'])
    })

    it('200且JSON合法時回data; 物件body自動序列化並補Content-Type', async function() {
        let r1 = await call('tok-ok')
        let r2 = await fetchQuotaJson(svr.usageUrlClaude, { method: 'POST', headers: { Authorization: 'Bearer tok-echo' }, body: { a: 1 } })
        let rr = [r1.ok, r1.status, typeof r1.data.limits, r2.ok, r2.data.headers['content-type'], r2.data.headers['content-length']]
        assert.strict.deepEqual(rr, [true, 200, 'object', true, 'application/json', '7'])
    })

    it('狀態碼分類: 401→auth, 403→forbidden, 429→ratelimit, 500→http; 錯誤訊息含本文片段', async function() {
        let r1 = await call('tok-401')
        let r2 = await call('tok-403-org')
        let r3 = await call('tok-429')
        let r4 = await call('tok-500')
        let rr = [
            [r1.ok, r1.status, r1.errorType, r1.error.indexOf('unauthorized(401)') === 0],
            [r2.ok, r2.status, r2.errorType, /oauth_not_allowed_for_organization/.test(r2.error)],
            [r3.ok, r3.status, r3.errorType],
            [r4.ok, r4.status, r4.errorType],
        ]
        assert.strict.deepEqual(rr, [[false, 401, 'auth', true], [false, 403, 'forbidden', true], [false, 429, 'ratelimit'], [false, 500, 'http']])
    })

    //JSDoc之opt.endpoint: 所查端點之稱呼, 只用於429之訊息, 預設'usage'
    it('429之訊息載明所查端點: 未給、非字串、空字串稱usage, 給了用所給之稱呼; 其他狀態碼之訊息不受影響', async function() {
        let r = []
        for (let v of [undefined, 123, '', 'profile']) {
            let t = await call('tok-429', { endpoint: v })
            r.push([t.errorType, t.error.split(':')[0]])
        }
        let a = await call('tok-401', { endpoint: 'profile' })
        let b = await call('tok-401')
        assert.strict.deepEqual(r, [
            ['ratelimit', 'rate limited(429) by usage endpoint'],
            ['ratelimit', 'rate limited(429) by usage endpoint'],
            ['ratelimit', 'rate limited(429) by usage endpoint'],
            ['ratelimit', 'rate limited(429) by profile endpoint'],
        ])
        assert.strict.equal(a.error, b.error)
    })

    //帳本R-TIMEOUT-1: maxBodyBytes為正整數(1有效、0無效), 未給或無效取預設1048576
    it('maxBodyBytes之下界與預設: 1即超限, 0與未給取預設(小本文通過、超過1 MiB之本文超限)', async function() {
        let orig = globalThis.fetch
        let body = ''
        globalThis.fetch = async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
        let r = []
        try {
            let small = '{"a":1}'
            let big = `{"a":"${'x'.repeat(1048576)}"}`
            for (let [b, m] of [[small, 1], [small, 0], [small, undefined], [big, undefined]]) {
                body = b
                let t = await fetchQuotaJson('http://quota.invalid/usage', { maxBodyBytes: m })
                r.push([t.ok, t.errorType === 'toolarge'])
            }
        }
        finally {
            globalThis.fetch = orig
        }
        assert.strict.deepEqual(r, [[false, true], [true, false], [true, false], [false, true]])
    })

    it('200但非JSON→parse; 本文超過maxBodyBytes→toolarge; 逾時→timeout; 連線拒絕→network', async function() {
        let r1 = await call('tok-notjson')
        let r2 = await call('tok-big', { maxBodyBytes: 1024 })
        let r3 = await call('tok-slow', { timeoutMs: 300 })
        let r4 = await fetchQuotaJson('http://127.0.0.1:9/nothing', { timeoutMs: 3000 })
        let rr = [
            [r1.ok, r1.status, r1.errorType],
            [r2.ok, r2.errorType, /too large/.test(r2.error)],
            [r3.ok, r3.status, r3.errorType],
            [r4.ok, r4.status, r4.errorType],
        ]
        assert.strict.deepEqual(rr, [[false, 200, 'parse'], [false, 'toolarge', true], [false, 0, 'timeout'], [false, 0, 'network']])
    })

    it('redact: 錯誤訊息中之機密值被遮蔽(長度不足6者不處理, 避免誤遮常見短字串)', async function() {
        //tok-echo會把標頭回顯, 模擬對端把權杖夾進錯誤頁的情境: 以403路徑令本文含權杖字樣
        let r = await fetchQuotaJson(svr.usageUrlClaude, { headers: { 'Authorization': 'Bearer tok-403-org', 'X-Secret': 'my-secret-value' }, redact: ['oauth_not_allowed_for_organization', 'org'] })
        let rr = [r.errorType, /\*\*\*/.test(r.error), /oauth_not_allowed_for_organization/.test(r.error), /forbidden\(403\)/.test(r.error)]
        assert.strict.deepEqual(rr, ['forbidden', true, false, true])
    })

    it('2026-11-24 tdai4: 本文讀取失敗(串流讀取拋出夾帶機密值之例外)之訊息以***遮蔽機密值, errorType network, 不reject', async function() {
        //規格: 全庫遮罩字樣統一為***(單一入口redactText); 暫時以替身取代全域fetch(只此一案, finally還原), 令本文讀取拋出夾帶機密值之例外
        let orig = globalThis.fetch
        globalThis.fetch = async () => ({
            status: 200,
            ok: true,
            headers: { get: () => null },
            body: {
                getReader: () => ({
                    read: async () => {
                        throw new Error('socket reset while reading, token=tok-secret-0123 echoed')
                    },
                    cancel: async () => {},
                }),
            },
        })
        let r = null
        try {
            r = await fetchQuotaJson('http://quota.invalid/usage', { redact: ['tok-secret-0123'], timeoutMs: 3000 })
        }
        finally {
            globalThis.fetch = orig
        }
        assert.strict.deepEqual([r.ok, r.errorType, r.error], [false, 'network', 'read body error: socket reset while reading, token=*** echoed'])
    })

    it('network錯誤訊息附cause.code(連線拒絕→ECONNREFUSED); 無cause.code者(fetch禁用埠、送出前之標頭錯誤)不附, 整句照舊先經redact', async function() {
        //規格: README行為變更紀錄1.0.48(額度查詢之網路錯誤附cause.code, 整句先經redact; 帳本R-REDACT-1)
        //8651落在本套件測試保留埠段(8650–8699)且無任何測試監聽, 用作連線拒絕之目標(只連線不監聽);
        //9為fetch規範之禁用埠, undici回cause為'bad port'而無code, 用以驗證無碼時不附
        let r1 = await fetchQuotaJson('http://127.0.0.1:8651/nothing', { timeoutMs: 30000 }) //Windows連未監聽之埠約2秒才回拒絕, 時限須遠大於此
        let r2 = await fetchQuotaJson('http://127.0.0.1:9/nothing', { timeoutMs: 3000 })
        let r3 = await fetchQuotaJson(svr.usageUrlClaude, { headers: { Authorization: 'Bearer tok-secret-0123\nX' }, redact: ['tok-secret-0123\nX'], timeoutMs: 3000 })
        let rr = [
            [r1.ok, r1.status, r1.errorType, /^network error: .+ \(ECONNREFUSED\)$/.test(r1.error)],
            [r2.ok, r2.errorType, r2.error],
            [r3.ok, r3.errorType, r3.error.includes('tok-secret'), r3.error.includes('***')],
        ]
        assert.strict.deepEqual(rr, [[false, 0, 'network', true], [false, 'network', 'network error: fetch failed'], [false, 'network', false, true]])
    })

})
