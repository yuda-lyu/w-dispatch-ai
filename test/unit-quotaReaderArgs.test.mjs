import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import readEmail from '../src/quota/readEmail.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-quotaReaderArgs.test.mjs — 額度讀者交給查詢層之引數: 端點預設、逾時、錯誤訊息之遮蔽名單(2026-12-23 da1472b)
//
// 規格:
//   (U)未給usageUrl時查官方端點(各讀者JSDoc之預設值), 給了即只查所給者。
//   (T)opt.timeoutMs為單次查詢之逾時, 到時回errorType 'timeout'且訊息載明該毫秒數。
//   (R)對端把請求標頭回顯於錯誤頁時, 錯誤訊息不得含權杖與帳號ID(fetchQuotaJson.mjs檔頭〈為何有redact〉)。
// 全域fetch以替身取代, 憑證為自建之假檔, 不連網、不起子行程(codex以useAppServer:false走HTTP備援)。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'quota-reader-args')
let TOKEN = 'tok-secret-0123456789'
let ACCOUNT = 'acct-secret-9876543210'


//以替身執行, 回傳[結果, 依序請求之網址]
let withFetch = async (stub, fun) => {
    let org = globalThis.fetch
    let urls = []
    globalThis.fetch = async (url, init) => {
        urls.push(String(url))
        return stub(url, init)
    }
    try {
        return [await fun(), urls]
    }
    finally {
        globalThis.fetch = org
    }
}

//永不回應, 只在呼叫端中止時以AbortError拒絕(同原生fetch)
let hang = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
})

//錯誤頁回顯請求標頭
let echo = async (url, init) => new Response(`debug page: ${JSON.stringify(init.headers)}`, { status: 500 })


describe('unit-quotaReaderArgs', function() {
    cliGuard()
    this.timeout(5000)

    let rows = [
        ['claude', getQuotaClaude, 'https://api.anthropic.com/api/oauth/usage', { homeDir: FD, configDir: path.join(FD, 'claude'), env: {} }, [TOKEN]],
        ['codex', getQuotaCodex, 'https://chatgpt.com/backend-api/wham/usage', { homeDir: FD, codexHome: path.join(FD, 'codex'), env: {}, useAppServer: false }, [TOKEN, ACCOUNT]],
    ]

    before(function() {
        fs.mkdirSync(path.join(FD, 'claude'), { recursive: true })
        fs.mkdirSync(path.join(FD, 'codex'), { recursive: true })
        fs.writeFileSync(path.join(FD, 'claude', '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: TOKEN } }), 'utf8')
        fs.writeFileSync(path.join(FD, 'codex', 'auth.json'), JSON.stringify({ tokens: { access_token: TOKEN, account_id: ACCOUNT } }), 'utf8')
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
    })

    for (let [name, fn, dfUrl, base, secrets] of rows) {

        it(`${name}: 未給usageUrl(含null) → 查官方端點; 給了 → 只查所給者`, async function() {
            let [, u1] = await withFetch(echo, () => fn('', base))
            let [, u2] = await withFetch(echo, () => fn('', { ...base, usageUrl: 'http://127.0.0.1:9/usage' }))
            let [, u3] = await withFetch(echo, () => fn('', { ...base, usageUrl: null }))
            assert.strict.deepEqual([u1, u2, u3], [[dfUrl], ['http://127.0.0.1:9/usage'], [dfUrl]])
        })

        it(`${name}: timeoutMs用於查詢 → 到時回timeout, 訊息載明該毫秒數`, async function() {
            let [r] = await withFetch(hang, () => fn('', { ...base, timeoutMs: 60 }))
            assert.strict.deepEqual([r.ok, r.errorType, r.error.includes('request timeout over 60ms')], [false, 'timeout', true])
        })

        it(`${name}: 錯誤頁回顯請求標頭 → 錯誤訊息保留頁面文字而不含權杖、帳號ID`, async function() {
            let [r] = await withFetch(echo, () => fn('', base))
            assert.strict.deepEqual([r.ok, r.error.includes('debug page: '), secrets.filter((s) => r.error.includes(s))], [false, true, []])
        })
    }

    it('codex: userAgent、originator送入請求標頭(JSDoc之opt.userAgent、opt.originator)', async function() {
        let seen = null
        let keep = async (url, init) => {
            seen = init.headers
            return new Response('', { status: 500 })
        }
        await withFetch(keep, () => getQuotaCodex('', { ...rows[1][3], userAgent: 'UA/1', originator: 'org-1' }))
        assert.strict.deepEqual([seen['User-Agent'], seen.originator], ['UA/1', 'org-1'])
    })

    it('codex: env於呼叫當下取快照, 其後呼叫端改動不影響本次判定(檢查之值即使用之值, K4)', async function() {
        fs.mkdirSync(path.join(FD, 'nocred'), { recursive: true })
        let env = { OPENAI_API_KEY: 'sk-fake' }
        let p = getQuotaCodex('', { homeDir: FD, codexHome: path.join(FD, 'nocred'), env, exe: 'codex-no-such-exe-xyz', timeoutMs: 4000 })
        delete env.OPENAI_API_KEY
        let r = await p
        assert.strict.deepEqual([r.ok, r.errorType], [false, 'unsupported']) //仍判為API key模式; 重讀呼叫端物件者會成為notfound
    })

    it('codex: 未給timeoutMs → app-server路徑亦以20000毫秒為逾時(JSDoc: 預設20000)', async function() {
        let f = createFakeCli('fake-codex-quota-args', 'process.exit(0)')
        let org = globalThis.setTimeout
        let delays = []
        globalThis.setTimeout = (fn, ms, ...args) => {
            delays.push(ms)
            return org(fn, ms, ...args)
        }
        try {
            await getQuotaCodex('', { homeDir: FD, codexHome: FD, env: {}, exe: f.exe, fallbackHttp: false })
        }
        finally {
            globalThis.setTimeout = org
            f.clean()
        }
        assert.strict.deepEqual([delays.includes(20000), delays.filter((ms) => ms > 20000)], [true, []])
    })

    it('readEmail: 未給、空字串、非字串之email皆為空字串, 只有非字串帶固定訊息', function() {
        let r = [undefined, null, '', 'a@b.c', { homeDir: 'x' }, 123].map((v) => readEmail(v))
        let bad = { email: '', err: 'invalid email: must be a string' }
        assert.strict.deepEqual(r, [{ email: '', err: '' }, { email: '', err: '' }, { email: '', err: '' }, { email: 'a@b.c', err: '' }, bad, bad])
    })
})
