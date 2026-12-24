import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import fakeServerForQuotaTest from './tools/fakeServerForQuotaTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-getQuotaClaudeOwner.test.mjs — getQuotaClaude之opt.useProfile: 以帳號端點確認「這份權杖屬於哪個帳號」(2026-12-24; 帳本R-QUOTAOWNER-1)
//
// 規格(帳本R-QUOTAOWNER-1; 各案註解標明):
//   (O1)true時email一律為帳號端點所答者, 不取帳號檔之email; 帳號端點恰問一次, 額度查詢失敗亦問。
//   (O2)問不到者email為''(不退回帳號檔), 額度部分之結果照舊, ok不因此為false; 原因見profileError與profileErrorType, 問到時兩者皆為''。
//   (O3)給了email參數者照舊比對; email為''時不得當成相符。
//   (O4)沒有權杖可問者不連網, profileError與profileErrorType同error與errorType。
//   (O5)未給或false時逐鍵不變: 不多問帳號端點, 結果不帶上述兩欄。
//   (O6)兩端點同時詢問, 總耗時仍以單次逾時為限。
// 夾具: 帳號檔載file-user@example.com, 帳號端點各形狀之email皆與其不同, 看值即知取自何處。只連127.0.0.1之假伺服器, 設定目錄為自建之假檔。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'quota-claude-owner')
let FILE_USER = 'file-user@example.com'
let PROFILE_USER = 'profile-user@example.com' //假伺服器之tok-ok於帳號端點所答者

//KEYS_BASE, 未給useProfile時結果之全部欄位(JSDoc之@returns)
let KEYS_BASE = ['ok', 'provider', 'email', 'matched', 'plan', 'planTier', 'source', 'windows', 'credits', 'raw', 'error', 'errorType', 'durationMs']


describe('unit-getQuotaClaudeOwner', function() {
    cliGuard()

    let svr = null
    let base = null
    let seq = 0

    //以指定權杖與帳號檔查詢, 回傳[結果, 本次所打之端點(排序)]
    let ask = async (token, opt = {}, email = '', conf = { oauthAccount: { emailAddress: FILE_USER } }) => {
        let configDir = path.join(FD, `c${seq++}`)
        fs.mkdirSync(configDir, { recursive: true })
        if (token !== null) {
            fs.writeFileSync(path.join(configDir, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: token, subscriptionType: 'max', rateLimitTier: 'tier-x', expiresAt: 4102444800000 } }), 'utf8')
        }
        fs.writeFileSync(path.join(configDir, '.claude.json'), JSON.stringify(conf), 'utf8')
        svr.reqs.length = 0
        let r = await getQuotaClaude(email, { ...base, configDir, ...opt })
        return [r, svr.reqs.map((u) => u.split('/').pop()).sort()]
    }

    before(async function() {
        svr = await fakeServerForQuotaTest()
        base = { env: {}, homeDir: FD, usageUrl: svr.usageUrlClaude, profileUrl: svr.profileUrlClaude, timeoutMs: 5000 }
    })

    after(async function() {
        restorePolluted()
        await svr.close()
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch {} //同層仍有他測試檔之夾具
    })

    it('O5: 未給、undefined、null、false → email取帳號檔, 不問帳號端點, 結果之欄位逐鍵同JSDoc(不帶profileError、profileErrorType)', async function() {
        for (let opt of [{}, { useProfile: undefined }, { useProfile: null }, { useProfile: false }]) {
            let [r, urls] = await ask('tok-ok', opt)
            assert.strict.deepEqual([r.ok, r.email, urls, Object.keys(r)], [true, FILE_USER, ['usage'], KEYS_BASE])
        }
    })

    it('O5: 未給時帳號檔無email者照舊改問帳號端點一次(profileFallback), 問不到為空字串, 皆不帶新增之兩欄', async function() {
        let [a, ua] = await ask('tok-ok', {}, '', {})
        let [b, ub] = await ask('tok-split|tok-ok|tok-500', {}, '', {})
        assert.strict.deepEqual([
            [a.ok, a.email, ua, Object.keys(a)],
            [b.ok, b.email, ub, Object.keys(b)],
        ], [
            [true, PROFILE_USER, ['profile', 'usage'], KEYS_BASE],
            [true, '', ['profile', 'usage'], KEYS_BASE],
        ])
    })

    it('O5: Object.prototype被加上useProfile時不讀之(只讀自有屬性, 帳本R-OWNOPT-1)', async function() {
        let [r, urls] = await withPolluted({ useProfile: true }, () => ask('tok-ok'))
        assert.strict.deepEqual([r.email, urls], [FILE_USER, ['usage']])
    })

    it('O1: true → email為帳號端點所答者而非帳號檔所載者, 帳號端點恰問一次; 額度、方案等其餘欄位與未給時相同; 新增之兩欄為空字串', async function() {
        let [r, urls] = await ask('tok-ok', { useProfile: true })
        let [r0] = await ask('tok-ok')
        assert.strict.deepEqual([r.ok, r.matched, r.email, r.profileError, r.profileErrorType, urls], [true, null, PROFILE_USER, '', '', ['profile', 'usage']])
        assert.strict.deepEqual(Object.keys(r), [...KEYS_BASE, 'profileError', 'profileErrorType'])
        let rest = ({ email, durationMs, raw, profileError, profileErrorType, ...o }) => ({ ...o, usage: raw.usage })
        assert.strict.deepEqual(rest(r), rest(r0))
        assert.strict.equal(r.windows.length, 3)
    })

    it('O1: 帳號檔無email或為同一帳號時亦由帳號端點作答, 只問一次; profileFallback為false不影響', async function() {
        let got = []
        for (let [opt, conf] of [
            [{}, {}],
            [{}, { oauthAccount: { emailAddress: PROFILE_USER } }],
            [{ profileFallback: false }, {}],
            [{ profileFallback: false }, { oauthAccount: { emailAddress: FILE_USER } }],
        ]) {
            let [r, urls] = await ask('tok-ok', { useProfile: true, ...opt }, '', conf)
            got.push([r.ok, r.email, r.profileErrorType, urls])
        }
        assert.strict.deepEqual(got, Array(4).fill([true, PROFILE_USER, '', ['profile', 'usage']]))
    })

    it('O1: 帳號端點之各種形狀依序取account.email、account.email_address、email、email_address', async function() {
        let got = {}
        for (let k of ['email', 'address', 'top', 'topaddress']) {
            let [r] = await ask(`tok-split|tok-ok|tok-who:${k}`, { useProfile: true })
            got[k] = [r.ok, r.email, r.profileErrorType]
        }
        assert.strict.deepEqual(got, {
            email: [true, 'who-email@example.com', ''],
            address: [true, 'who-address@example.com', ''],
            top: [true, 'who-top@example.com', ''],
            topaddress: [true, 'who-topaddress@example.com', ''],
        })
    })

    //O2之各種問不到: [帳號端點之行為, 另給之設定, 應得之profileErrorType, 訊息須含之字樣]
    let fails = [
        ['tok-401', {}, 'auth', 'unauthorized(401)'],
        ['tok-403-org', {}, 'forbidden', 'forbidden(403)'],
        ['tok-429', {}, 'ratelimit', 'rate limited(429) by profile endpoint'],
        ['tok-500', {}, 'http', 'http error(500)'],
        ['tok-notjson', {}, 'parse', 'invalid json'],
        ['tok-big', {}, 'toolarge', 'too large'],
        ['tok-slow', { timeoutMs: 400 }, 'timeout', 'request timeout over 400ms'],
        ['tok-ok', { profileUrl: 'http://127.0.0.1:9/profile' }, 'network', 'network error'],
        ['tok-who:nomail', {}, 'parse', 'without an account email'],
        ['tok-who:badtype', {}, 'parse', 'without an account email'],
        ['tok-who:null', {}, 'parse', 'without an account email'],
        ['tok-who:array', {}, 'parse', 'without an account email'],
    ]
    for (let [tok, opt, type, must] of fails) {

        it(`O2、O3: 帳號端點${opt.profileUrl ? '連不上' : `為${tok}`} → email為空字串而不退回帳號檔, 額度照舊且ok為true, profileErrorType為${type}; 另給email者一律不符`, async function() {
            this.timeout(20000)
            let [r, urls] = await ask(`tok-split|tok-ok|${tok}`, { useProfile: true, ...opt })
            assert.strict.deepEqual(urls, opt.profileUrl ? ['usage'] : ['profile', 'usage']) //問不到亦只問一次
            assert.strict.deepEqual([r.ok, r.matched, r.email, r.error, r.errorType, r.windows.map((w) => w.usedPercent), r.profileErrorType], [true, null, '', '', '', [3, 13, 15], type])
            assert.strict.ok(r.profileError.includes(must), r.profileError)
            assert.strict.deepEqual(['tok-split', 'Private Name', 'uuid-private'].filter((s) => r.profileError.includes(s)), []) //不含權杖與回應內之個人資料

            //O3: 所給恰為帳號檔所載者亦不得當成相符
            let [w] = await ask(`tok-split|tok-ok|${tok}`, { useProfile: true, ...opt }, FILE_USER)
            assert.strict.deepEqual([w.ok, w.matched, w.email, w.errorType, w.windows.length, w.profileErrorType], [false, false, '', 'account', 3, type])
        })
    }

    it('O2: 錯誤頁回顯請求標頭 → profileError保留頁面文字而遮蔽權杖', async function() {
        let org = globalThis.fetch
        globalThis.fetch = async (url, init) => (String(url).endsWith('/profile') ? new Response(`debug page: ${JSON.stringify(init.headers)}`, { status: 500 }) : org(url, init))
        try {
            let [r] = await ask('tok-ok', { useProfile: true })
            assert.strict.deepEqual([r.ok, r.profileErrorType, r.profileError.includes('debug page: '), r.profileError.includes('tok-ok')], [true, 'http', true, false])
        }
        finally {
            globalThis.fetch = org
        }
    })

    it('O3: 給了email → 與帳號端點所答者比對(不分大小寫): 相符ok; 所給為帳號檔所載者而權杖屬他人 → 不符且額度仍回傳', async function() {
        let [a] = await ask('tok-ok', { useProfile: true }, 'Profile-User@Example.com')
        let [b] = await ask('tok-ok', { useProfile: true }, FILE_USER)
        let [c] = await ask('tok-ok', {}, FILE_USER) //對照: 未給useProfile時同一情境被當成相符
        assert.strict.deepEqual([
            [a.ok, a.matched, a.email, a.errorType],
            [b.ok, b.matched, b.email, b.errorType, b.windows.length, b.profileErrorType],
            [c.ok, c.matched, c.email],
        ], [
            [true, true, PROFILE_USER, ''],
            [false, false, PROFILE_USER, 'account', 3, ''],
            [true, true, FILE_USER],
        ])
        assert.strict.ok(b.error.includes(PROFILE_USER) && b.error.includes(FILE_USER), b.error)
    })

    it('O1、O2: 額度查詢失敗 → 仍答權杖所屬之帳號, error與errorType為額度查詢者; 兩者皆失敗時各記各的', async function() {
        let got = []
        for (let tok of ['tok-split|tok-429|tok-ok', 'tok-split|tok-500|tok-ok', 'tok-split|tok-401|tok-ok', 'tok-split|tok-slow|tok-ok', 'tok-split|tok-500|tok-403-org', 'tok-401']) {
            let [r, urls] = await ask(tok, { useProfile: true, timeoutMs: tok.includes('tok-slow') ? 400 : 5000 })
            got.push([r.ok, r.errorType, r.email, r.profileErrorType, r.windows.length, urls])
        }
        assert.strict.deepEqual(got, [
            [false, 'ratelimit', PROFILE_USER, '', 0, ['profile', 'usage']],
            [false, 'http', PROFILE_USER, '', 0, ['profile', 'usage']],
            [false, 'auth', PROFILE_USER, '', 0, ['profile', 'usage']],
            [false, 'timeout', PROFILE_USER, '', 0, ['profile', 'usage']],
            [false, 'http', '', 'forbidden', 0, ['profile', 'usage']],
            [false, 'auth', '', 'auth', 0, ['profile', 'usage']],
        ])
        //對照(O5): 未給時額度查詢失敗即返回, 不問帳號端點, email為帳號檔所載者
        let [r0, u0] = await ask('tok-split|tok-429|tok-ok')
        assert.strict.deepEqual([r0.errorType, r0.email, u0], ['ratelimit', FILE_USER, ['usage']])
    })

    it('O4: 沒有權杖(無憑證檔、非訂閱模式) → 0個請求, email為空字串而非帳號檔所載者, 新增之兩欄同error與errorType; 另給email者不符', async function() {
        let [a, ua] = await ask(null, { useProfile: true })
        let [b, ub] = await ask(null, { useProfile: true, env: { ANTHROPIC_API_KEY: 'sk-fake' } })
        let [c] = await ask(null, { useProfile: true }, FILE_USER)
        assert.strict.deepEqual([
            [a.ok, a.email, a.errorType, a.profileErrorType, a.profileError === a.error, a.error !== '', ua],
            [b.ok, b.email, b.errorType, b.profileErrorType, b.profileError === b.error, b.error !== '', ub],
            [c.ok, c.matched, c.errorType, c.profileErrorType],
        ], [
            [false, '', 'notfound', 'notfound', true, true, []],
            [false, '', 'unsupported', 'unsupported', true, true, []],
            [false, false, 'notfound', 'notfound'],
        ])
    })

    it('O6: 額度端點等到帳號端點也被詢問才回應、反之亦然時仍能完成(兩端點同時詢問; 依序詢問者先問之一方永遠等不到)', async function() {
        let org = globalThis.fetch
        let seen = new Set()
        let open = null
        let both = new Promise((resolve) => {
            open = resolve
        })
        globalThis.fetch = async (url, init) => {
            seen.add(String(url).split('/').pop())
            if (seen.size === 2) {
                open()
            }
            await Promise.race([both, new Promise((resolve, reject) => {
                init.signal.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
            })])
            return org(url, init)
        }
        try {
            let [r] = await ask('tok-ok', { useProfile: true, timeoutMs: 2000 })
            assert.strict.deepEqual([r.ok, r.email, r.errorType, r.profileErrorType], [true, PROFILE_USER, '', ''])
        }
        finally {
            globalThis.fetch = org
        }
    })
})
