import http from 'http'


// fakeServerForQuotaTest.mjs — 額度查詢用之假HTTP伺服器
//
// 三個額度轉接器之REST路徑分別打Anthropic之/api/oauth/usage(+/profile)與chatgpt.com之
// /backend-api/wham/usage; 其可觀察行為為「送了什麼標頭、如何處理各種狀態碼與回應形狀」,
// 故起本機伺服器依路徑與Authorization權杖決定回應, 令getQuotaClaude/getQuotaCodex/fetchQuotaJson
// 可離線逐條斷言, 不依賴真帳號與網路。回應fixture形狀取自2026-09-05本機實測之真實回應。
//
// 【行為路由(依Bearer權杖)】對所有路徑一致:
//   tok-ok        — 200, 依路徑回對應fixture
//   tok-401       — 401 {error:{type:'authentication_error'}}
//   tok-403-org   — 403, 本文含oauth_not_allowed_for_organization
//   tok-429       — 429
//   tok-500       — 500
//   tok-notjson   — 200但本體非JSON
//   tok-slow      — 延遲10秒(逾時路徑用)
//   tok-big       — 200但本體約2MB(toolarge路徑用)
//   tok-echo      — 200, 回{ headers }(斷言送出之標頭用)
//   tok-legacy    — 200, claude usage僅有頂層舊欄位(無limits[], 回退路徑用)
//   tok-fx:<名>   — 200, claude usage依FIXTURES_CLAUDE_PRECISE[<名>](精確百分比之各種組合); 名稱不在表內回404
//   tok-who:<名>  — 200, claude profile依FIXTURES_CLAUDE_PROFILE[<名>](帳號端點之各種形狀); 名稱不在表內回404
//   tok-split|<甲>|<乙> — profile路徑依乙之行為、其餘路徑依甲之行為(兩端點成敗各異之組合; 甲乙為上列任一權杖)
//   其他/無權杖   — 401
//
// 每個請求記於回傳之reqs(路徑, 依到達順序), 供斷言「打了哪些端點、各幾次」。


//claude之/api/oauth/usage回應fixture(新結構limits[]+頂層舊欄位並存, 實測形狀)
let FIXTURE_CLAUDE_USAGE = {
    five_hour: { utilization: 3, resets_at: '2099-01-01T05:00:00.000Z' },
    seven_day: { utilization: 13, resets_at: '2099-01-03T00:00:00.000Z' },
    seven_day_opus: { utilization: 0, resets_at: '2099-01-03T00:00:00.000Z' },
    limits: [
        { kind: 'session', group: 'session', percent: 3, severity: 'normal', resets_at: '2099-01-01T05:00:00.000Z', scope: null, is_active: false },
        { kind: 'weekly_all', group: 'weekly', percent: 13, severity: 'normal', resets_at: '2099-01-03T00:00:00.000Z', scope: null, is_active: false },
        { kind: 'weekly_scoped', group: 'weekly', percent: 15, severity: 'normal', resets_at: '2099-01-03T00:00:00.000Z', scope: { model: { display_name: 'Fable' }, surface: null }, is_active: true },
    ],
    extra_usage: { is_enabled: false, monthly_limit: null, used_credits: null, utilization: null },
    spend: { used: { amount_minor: 0, currency: 'USD' }, percent: 0 },
}


//claude之/api/oauth/usage僅頂層舊欄位之fixture(回退路徑用)
let FIXTURE_CLAUDE_USAGE_LEGACY = {
    five_hour: { utilization: 42, resets_at: '2099-01-01T05:00:00.000Z' },
    seven_day: { utilization: 7, resets_at: '2099-01-03T00:00:00.000Z' },
    seven_day_sonnet: { utilization: 1, resets_at: '2099-01-03T00:00:00.000Z' },
}


//claude之/api/oauth/profile回應fixture
let FIXTURE_CLAUDE_PROFILE = {
    account: { email: 'profile-user@example.com', full_name: 'Profile User' },
}


//claude之/api/oauth/profile之各種形狀(token寫作tok-who:<名>); 各email相異, 看值即知取自哪一鍵。值為字串即原樣送出
let FIXTURES_CLAUDE_PROFILE = {
    'email': { account: { email: 'who-email@example.com', email_address: 'who-second@example.com' }, email: 'who-third@example.com' },
    'address': { account: { email_address: 'who-address@example.com' }, email: 'who-third@example.com' },
    'top': { account: {}, email: 'who-top@example.com', email_address: 'who-fourth@example.com' },
    'topaddress': { email_address: 'who-topaddress@example.com' },
    'nomail': { account: { full_name: 'Private Name', uuid: 'uuid-private' } },
    'badtype': { account: { email: 123, email_address: null }, email: { v: 'x@example.com' }, email_address: '' },
    'null': 'null',
    'array': '[]',
}


//claude之/api/oauth/usage「精確百分比」fixture族(token寫作tok-fx:<名>; 值為物件即以JSON送出, 為字串即原樣送出以表達JSON.stringify寫不出之1e999等)。
//實測形狀(2026-12-13本機唯讀實查): limits[].percent為整數且無條件進位(percent 74對percent_precise 73.4), 頂層舊欄位另有utilization_precise(seven_day.utilization 74對utilization_precise 73.4)、
//頂層窗口另可帶severity與locked_reason; limits[]無locked_reason欄。名稱前綴lim-為limits[]路徑、top-為頂層舊欄位路徑(無limits[])
let FX_ISO = '2099-01-03T00:00:00.000Z'
let fxLim = (o) => ({ kind: 'weekly_all', group: 'weekly', severity: 'normal', resets_at: FX_ISO, scope: null, is_active: false, ...o })
let fxTop = (o) => ({ resets_at: FX_ISO, ...o })
let FIXTURES_CLAUDE_PRECISE = {
    'lim-both': { limits: [fxLim({ percent: 74, percent_precise: 73.4 })] },
    'lim-int': { limits: [fxLim({ percent: 74 })] },
    'lim-str': { limits: [fxLim({ percent: 74, percent_precise: '73.4' })] },
    'lim-nanstr': { limits: [fxLim({ percent: 74, percent_precise: 'NaN' })] },
    'lim-null': { limits: [fxLim({ percent: 74, percent_precise: null })] },
    'lim-inf': `{"limits":[{"kind":"weekly_all","group":"weekly","percent":74,"percent_precise":1e999,"severity":"normal","resets_at":"${FX_ISO}","scope":null,"is_active":false}]}`,
    'lim-onlyprecise': { limits: [fxLim({ percent_precise: 73.4 })] },
    'lim-zero': { limits: [fxLim({ percent: 1, percent_precise: 0 })] },
    'lim-locked': { limits: [fxLim({ percent: 74, percent_precise: 73.4, locked_reason: 'weekly_cap' })] },
    'lim-mixed': {
        limits: [
            fxLim({ kind: 'session', group: 'session', percent: 8, percent_precise: 7.2 }),
            fxLim({ kind: 'weekly_all', percent: 74 }),
            fxLim({ kind: 'weekly_scoped', percent: 16, percent_precise: 'x', scope: { model: { display_name: 'Fable' }, surface: null }, is_active: true }),
        ],
    },
    'top-both': {
        five_hour: fxTop({ utilization: 8, utilization_precise: 7.2 }),
        seven_day: fxTop({ utilization: 74, utilization_precise: 73.4, severity: 'warning', locked_reason: 'weekly_cap' }),
        seven_day_sonnet: fxTop({ utilization: 2, utilization_precise: 1.1 }),
    },
    'top-int': { seven_day: fxTop({ utilization: 74 }) },
    'top-str': { seven_day: fxTop({ utilization: 74, utilization_precise: '73.4' }) },
    'top-nanstr': { seven_day: fxTop({ utilization: 74, utilization_precise: 'NaN' }) },
    'top-null': { seven_day: fxTop({ utilization: 74, utilization_precise: null }) },
    'top-inf': `{"seven_day":{"utilization":74,"utilization_precise":1e999,"resets_at":"${FX_ISO}"}}`,
    'top-onlyprecise': { seven_day: fxTop({ utilization_precise: 73.4 }) },
    'top-zero': { seven_day: fxTop({ utilization: 1, utilization_precise: 0 }) },
    'top-locked-types': {
        five_hour: fxTop({ utilization: 1, locked_reason: 123 }),
        seven_day: fxTop({ utilization: 2, locked_reason: null }),
        seven_day_opus: fxTop({ utilization: 3, locked_reason: {} }),
        seven_day_sonnet: fxTop({ utilization: 4, locked_reason: '' }),
        seven_day_cowork: fxTop({ utilization: 5, locked_reason: 'cap' }),
        seven_day_oauth_apps: fxTop({ utilization: 6 }),
    },
    'top-severity': {
        five_hour: fxTop({ utilization: 100, utilization_precise: 99.6 }),
        seven_day: fxTop({ utilization: 100, utilization_precise: 100, severity: 'critical' }),
        seven_day_opus: fxTop({ utilization: 4, utilization_precise: 3.5, severity: 5 }),
    },
    //欄位傳遞與缺漏預設(mutcheck補案, 2026-12-13 dai1139c): limits[]項目只有percent(kind、group、resets_at、scope、is_active、severity皆缺)、頂層窗口只有utilization、
    //severity有給且不同於由usedPercent推導者(percent 50推導為normal, 有給warning)
    'lim-bare': { limits: [{ percent: 10 }] },
    'top-bare': { seven_day: { utilization: 10 } },
    'lim-severity': { limits: [fxLim({ percent: 50, severity: 'warning' })] },
}


//codex之/backend-api/wham/usage回應fixture(實測形狀, additional_rate_limits取自同類工具fixture)
let FIXTURE_CODEX_USAGE = {
    email: 'codex-user@example.com',
    plan_type: 'plus',
    rate_limit: {
        primary_window: { used_percent: 0, limit_window_seconds: 18000, reset_after_seconds: 17999, reset_at: 4102444800 },
        secondary_window: { used_percent: 31, limit_window_seconds: 604800, reset_after_seconds: 501107, reset_at: 4102444800 },
    },
    code_review_rate_limit: {
        primary_window: { used_percent: 5, limit_window_seconds: 18000, reset_after_seconds: 1000 },
    },
    additional_rate_limits: [
        { limit_name: 'codex-spark', display_name: 'GPT-5.3-Codex-Spark', primary_window: { used_percent: 12, limit_window_seconds: 18000, reset_after_seconds: 500 } },
    ],
    credits: { has_credits: false, unlimited: false, balance: '0' },
    rate_limit_reset_credits: { available_count: 1 },
    spend_control: { reached: false, individual_limit: null },
    rate_limit_reached_type: null,
}


/**
 * 啟動額度查詢用之假HTTP伺服器
 *
 * @returns {Promise} 回傳Promise，resolve回傳物件，內含port(埠號)、url(基底網址字串，如http://127.0.0.1:PORT)、reqs(收到之請求路徑陣列)、usageUrlClaude、profileUrlClaude、usageUrlCodex(三個端點完整網址)、close(關閉伺服器之async函數)
 */
async function fakeServerForQuotaTest() {

    //sockets, 追蹤連線供close時強制斷開(避免keep-alive令close懸置)
    let sockets = new Set()

    //reqs, 收到之請求路徑(依到達順序)
    let reqs = []

    let server = http.createServer((req, res) => {

        reqs.push(req.url)
        let auth = req.headers['authorization'] || ''
        let tok = auth.replace(/^Bearer\s+/i, '')
        if (tok.startsWith('tok-split|')) {
            let [, a, b] = tok.split('|')
            tok = req.url.endsWith('/api/oauth/profile') ? b : a
        }
        let send = (code, obj) => {
            res.writeHead(code, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify(obj))
        }

        //權杖行為
        if (tok === 'tok-401' || tok === '') {
            return send(401, { type: 'error', error: { type: 'authentication_error', message: 'OAuth token has expired.' } })
        }
        if (tok === 'tok-403-org') {
            return send(403, { type: 'error', error: { type: 'permission_error', message: 'oauth_not_allowed_for_organization' } })
        }
        if (tok === 'tok-429') {
            return send(429, { type: 'error', error: { type: 'rate_limit_error', message: 'Too many requests' } })
        }
        if (tok === 'tok-500') {
            return send(500, { type: 'error', error: { type: 'api_error', message: 'internal' } })
        }
        if (tok === 'tok-notjson') {
            res.writeHead(200, { 'Content-Type': 'text/plain' })
            return res.end('<html>not json</html>')
        }
        if (tok === 'tok-slow') {
            return setTimeout(() => send(200, FIXTURE_CLAUDE_USAGE), 10000)
        }
        if (tok === 'tok-big') {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            return res.end(JSON.stringify({ pad: 'x'.repeat(2 * 1024 * 1024) }))
        }
        if (tok === 'tok-echo') {
            return send(200, { headers: req.headers })
        }
        if (tok.startsWith('tok-fx:')) {

            //精確百分比fixture族: 只服務usage與profile兩路徑; 名稱不在表內回404(使打錯之測試現形)
            let fx = FIXTURES_CLAUDE_PRECISE[tok.slice('tok-fx:'.length)]
            if (fx === undefined) {
                return send(404, { error: { message: 'unknown fixture' } })
            }
            if (req.url.endsWith('/api/oauth/usage')) {
                if (typeof fx === 'string') {
                    res.writeHead(200, { 'Content-Type': 'application/json' })
                    return res.end(fx)
                }
                return send(200, fx)
            }
            if (req.url.endsWith('/api/oauth/profile')) {
                return send(200, FIXTURE_CLAUDE_PROFILE)
            }
            return send(404, { error: { message: 'not found' } })
        }
        if (tok.startsWith('tok-who:')) {
            let fx = req.url.endsWith('/api/oauth/profile') ? FIXTURES_CLAUDE_PROFILE[tok.slice('tok-who:'.length)] : undefined
            if (fx === undefined) {
                return send(404, { error: { message: 'unknown fixture' } })
            }
            res.writeHead(200, { 'Content-Type': 'application/json' })
            return res.end(typeof fx === 'string' ? fx : JSON.stringify(fx))
        }
        if (tok !== 'tok-ok' && tok !== 'tok-legacy') {
            return send(401, { type: 'error', error: { type: 'authentication_error', message: 'Invalid token' } })
        }

        //路徑fixture
        if (req.url.endsWith('/api/oauth/usage')) {
            return send(200, tok === 'tok-legacy' ? FIXTURE_CLAUDE_USAGE_LEGACY : FIXTURE_CLAUDE_USAGE)
        }
        if (req.url.endsWith('/api/oauth/profile')) {
            return send(200, FIXTURE_CLAUDE_PROFILE)
        }
        if (req.url.endsWith('/backend-api/wham/usage')) {
            return send(200, FIXTURE_CODEX_USAGE)
        }
        return send(404, { error: { message: 'not found' } })
    })

    server.on('connection', (s) => {
        sockets.add(s)
        s.on('close', () => sockets.delete(s))
    })

    //listen於127.0.0.1動態埠
    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', resolve)
    })
    let port = server.address().port
    let url = `http://127.0.0.1:${port}`

    let close = async () => {
        for (let s of sockets) {
            s.destroy()
        }
        await new Promise((resolve) => {
            server.close(resolve)
        })
    }

    return {
        port,
        url,
        reqs,
        usageUrlClaude: `${url}/api/oauth/usage`,
        profileUrlClaude: `${url}/api/oauth/profile`,
        usageUrlCodex: `${url}/backend-api/wham/usage`,
        close,
    }
}


export default fakeServerForQuotaTest
export { FIXTURE_CLAUDE_USAGE, FIXTURE_CLAUDE_USAGE_LEGACY, FIXTURE_CLAUDE_PROFILE, FIXTURE_CODEX_USAGE, FIXTURES_CLAUDE_PRECISE, FIXTURES_CLAUDE_PROFILE }
