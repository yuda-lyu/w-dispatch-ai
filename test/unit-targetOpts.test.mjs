import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import createFileStore from '../src/wkf/createFileStore.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import createAiCaller from '../src/createAiCaller.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import probeAnthropicKeys, { probeAnthropicKey } from '../src/probeAnthropicKeys.mjs'
import { coolEntry, coolingOf } from '../src/cooling.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-targetOpts.test.mjs — 決定「連到哪裡、寫到哪裡、用哪把金鑰」之鍵, 給了而無效即拒(2026-12-23 da1472; 帳本R-TARGETOPT-1)
//
// 規格: 上述各鍵給了而無效(非字串、空字串、非布林等)時, 不改用預設或別的目標: 查詢類回errorType 'params'且不連網、不起子行程, 組裝類同步拋錯且不寫檔;
//   未給(undefined、null)照舊用預設; 訊息不回顯值。
// 「不連網」以全域fetch替身計數為0證明; 權杖與金鑰皆為假值, 家目錄為測試夾具。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'target-opts')
let NUL = 'a\u0000b'
let BAD_STR = [123, '', {}, [], true]
let BAD_BOOL = ['false', 0, 1, '', {}]
let SECRET = 'fake-token-9f3a7c'


//同步拋錯之訊息(未拋回null)
let msgOf = (fn) => {
    try {
        fn()
        return null
    }
    catch (err) {
        return err.message
    }
}


describe('unit-targetOpts', function() {
    cliGuard()

    let fakes = []
    let orgFetch = globalThis.fetch
    let calls = []
    let json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } })

    beforeEach(function() {
        calls = []
        globalThis.fetch = async (url) => {
            calls.push(String(url))
            return json({})
        }
        fs.mkdirSync(FD, { recursive: true })
    })
    afterEach(function() {
        globalThis.fetch = orgFetch
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch {} //同層仍有他測試檔之夾具
    })
    after(function() {
        fakes.forEach((f) => f.clean())
    })

    describe('getQuotaClaude', function() {
        let base = () => {
            fs.writeFileSync(path.join(FD, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: SECRET, subscriptionType: 'max', expiresAt: 4102444800000 } }))
            return { env: {}, configDir: FD, homeDir: FD }
        }

        it('usageUrl、profileUrl給了而非非空字串 → params且0個請求', async function() {
            let o = base()
            let r = []
            for (let k of ['usageUrl', 'profileUrl']) {
                for (let v of BAD_STR) {
                    let x = await getQuotaClaude('', { ...o, [k]: v })
                    r.push([x.ok, x.errorType, x.error === `invalid opt.${k}: must be a non-empty string`])
                }
            }
            assert.strict.deepEqual(r, Array(10).fill([false, 'params', true]))
            assert.strict.deepEqual(calls, [])
        })

        it('profileFallback給了而非布林 → params且0個請求', async function() {
            let o = base()
            let r = []
            for (let v of BAD_BOOL) {
                let x = await getQuotaClaude('', { ...o, profileFallback: v })
                r.push([x.ok, x.errorType, x.error])
            }
            assert.strict.deepEqual(r, Array(5).fill([false, 'params', 'invalid opt.profileFallback: must be a boolean']))
            assert.strict.deepEqual(calls, [])
        })

        it('useProfile給了而非布林 → params且0個請求, 不視為開啟亦不視為未給(R-QUOTAOWNER-1)', async function() {
            let o = base()
            let r = []
            for (let v of BAD_BOOL) {
                let x = await getQuotaClaude('', { ...o, useProfile: v })
                r.push([x.ok, x.errorType, x.error])
            }
            assert.strict.deepEqual(r, Array(5).fill([false, 'params', 'invalid opt.useProfile: must be a boolean']))
            assert.strict.deepEqual(calls, [])
        })

        it('未給(undefined、null)照舊: 端點為官方網址, profileFallback為開; false則不查帳號端點', async function() {
            let o = base()
            await getQuotaClaude('', { ...o, usageUrl: null, profileUrl: undefined, profileFallback: null })
            let on = calls
            calls = []
            await getQuotaClaude('', { ...o, usageUrl: 'http://127.0.0.1:9/u', profileUrl: 'http://127.0.0.1:9/p', profileFallback: false })
            let off = calls
            calls = []
            await getQuotaClaude('', { ...o, usageUrl: 'http://127.0.0.1:9/u', profileUrl: 'http://127.0.0.1:9/p', profileFallback: true })
            assert.strict.deepEqual([on.slice().sort(), off, calls.slice().sort()], [
                ['https://api.anthropic.com/api/oauth/profile', 'https://api.anthropic.com/api/oauth/usage'],
                ['http://127.0.0.1:9/u'],
                ['http://127.0.0.1:9/p', 'http://127.0.0.1:9/u'],
            ])
        })
    })

    describe('getQuotaCodex', function() {

        //假codex: 每次被起即追加一列後以離開碼1結束(app-server不可用, 觸發備援端點)
        let base = () => {
            fs.writeFileSync(path.join(FD, 'auth.json'), JSON.stringify({ tokens: { access_token: SECRET, account_id: 'acc' } }))
            let f = createFakeCli(`fake-codex-target-${fakes.length}`, [
                'import fs from \'fs\'',
                'import path from \'path\'',
                'import { fileURLToPath } from \'url\'',
                'fs.appendFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), \'n.txt\'), \'1\')',
                'process.exit(1)',
            ].join('\n'))
            fakes.push(f)
            let nOf = () => {
                let fp = path.join(f.fd, 'node_modules', path.basename(f.fd), 'n.txt')
                return fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8').length : 0
            }
            return { o: { exe: f.exe, env: {}, codexHome: FD, homeDir: FD, timeoutMs: 20000 }, nOf }
        }

        it('usageUrl給了而非非空字串, useAppServer、fallbackHttp給了而非布林 → params, 0個請求且不起子行程', async function() {
            let { o, nOf } = base()
            let r = []
            for (let v of BAD_STR) {
                for (let useAppServer of [true, false]) {
                    let x = await getQuotaCodex('', { ...o, useAppServer, usageUrl: v })
                    r.push([x.ok, x.errorType, x.error])
                }
            }
            let rb = []
            for (let k of ['useAppServer', 'fallbackHttp']) {
                for (let v of BAD_BOOL) {
                    let x = await getQuotaCodex('', { ...o, [k]: v })
                    rb.push([x.ok, x.errorType, x.error === `invalid opt.${k}: must be a boolean`])
                }
            }
            assert.strict.deepEqual(r, Array(10).fill([false, 'params', 'invalid opt.usageUrl: must be a non-empty string']))
            assert.strict.deepEqual(rb, Array(10).fill([false, 'params', true]))
            assert.strict.deepEqual([calls, nOf()], [[], 0])
        })

        it('未給照舊: 先起app-server, 失敗後查官方備援端點; useAppServer為false不起子行程; fallbackHttp為false不連網', async function() {
            let { o, nOf } = base()
            await getQuotaCodex('', { ...o, usageUrl: null, useAppServer: null, fallbackHttp: undefined })
            let a = [calls, nOf()]
            calls = []
            await getQuotaCodex('', { ...o, useAppServer: false, usageUrl: 'http://127.0.0.1:9/w' })
            let b = [calls, nOf()]
            calls = []
            await getQuotaCodex('', { ...o, fallbackHttp: false })
            assert.strict.deepEqual([a, b, [calls, nOf()]], [
                [['https://chatgpt.com/backend-api/wham/usage'], 1],
                [['http://127.0.0.1:9/w'], 1],
                [[], 2],
            ])
        })
    })

    describe('額度讀者之第一引數email', function() {

        //假CLI: 被起即留檔(供斷言未起子行程)後以離開碼1結束
        let fakeOf = () => {
            let f = createFakeCli(`fake-cli-email-${fakes.length}`, [
                'import fs from \'fs\'',
                'import path from \'path\'',
                'import { fileURLToPath } from \'url\'',
                'fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), \'n.txt\'), \'1\')',
                'process.exit(1)',
            ].join('\n'))
            fakes.push(f)
            return { exe: f.exe, started: () => fs.existsSync(path.join(f.fd, 'node_modules', path.basename(f.fd), 'n.txt')) }
        }
        //夾具內之憑證為假值: 放行時即會帶它送請求(由fetch替身計數)
        let base = () => {
            fs.writeFileSync(path.join(FD, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: SECRET, expiresAt: 4102444800000 } }))
            fs.writeFileSync(path.join(FD, 'auth.json'), JSON.stringify({ tokens: { access_token: SECRET, account_id: 'acc' } }))
        }
        let BAD_EMAIL = [{}, { homeDir: 'x' }, [], ['a@b.c'], 123, 0, true, false, () => {}, Object('a@b.c')]

        for (let [name, fn, optOf] of [
            ['getQuotaClaude', getQuotaClaude, () => ({ env: {}, configDir: FD, homeDir: FD })],
            ['getQuotaCodex', getQuotaCodex, (exe) => ({ exe, env: {}, codexHome: FD, homeDir: FD, timeoutMs: 20000 })],
            ['getQuotaAntigravity', getQuotaAntigravity, (exe) => ({ exe, timeoutMs: 20000 })],
        ]) {
            it(`${name}: 給了而非字串 → params, 訊息不回顯值, 0個請求且不起子行程; 未給(undefined、null)與空字串照舊查詢`, async function() {
                base()
                let f = fakeOf()
                let r = []
                for (let v of BAD_EMAIL) {
                    let x = await fn(v, optOf(f.exe))
                    r.push([x.ok, x.errorType, x.error, x.email])
                }
                assert.strict.deepEqual(r, Array(BAD_EMAIL.length).fill([false, 'params', 'invalid email: must be a string', '']))
                assert.strict.deepEqual([calls, f.started()], [[], false])
                let rs = []
                for (let v of [undefined, null, '']) {
                    calls = []
                    let x = await fn(v, optOf(f.exe))
                    rs.push([x.errorType === 'params', calls.length > 0 || f.started()])
                }
                assert.strict.deepEqual(rs, Array(3).fill([false, true]))
            })
        }
    })

    describe('createFileStore、createUsageCounter', function() {
        let fns = { createFileStore, createUsageCounter }

        it('file、dir、name給了而無效(非字串、空字串、含NUL) → 同步拋錯(固定訊息、不回顯值), 不寫到別處', function() {
            let r = []
            let want = []
            for (let [fn, f] of Object.entries(fns)) {
                let write = (o) => {
                    let s = f(o)
                    fn === 'createFileStore' ? s.set({ cursors: {} }) : s.bump('k')
                }
                for (let v of [123, '', {}, NUL]) {
                    let kind = v === NUL ? 'must not contain a NUL character' : 'must be a non-empty string'
                    r.push(msgOf(() => write({ file: v, dir: FD })))
                    r.push(msgOf(() => write({ dir: v })))
                    r.push(msgOf(() => write({ dir: FD, name: v })))
                    r.push(msgOf(() => write({ file: path.join(FD, 'a.json'), dir: v })))
                    r.push(msgOf(() => write({ file: path.join(FD, 'a.json'), name: v })))
                    want.push(...['file', 'dir', 'name', 'dir', 'name'].map((k) => `${fn}: invalid opt.${k}: ${kind}`))
                }
            }
            assert.strict.deepEqual(r, want)
            assert.strict.deepEqual(fs.readdirSync(FD), [])
        })

        it('未給照舊: file優先於dir; dir配預設檔名或name(可含子資料夾); 皆未給拋錯', function() {
            createFileStore({ file: path.join(FD, 'f.json'), dir: path.join(FD, 'x'), name: null }).set({ cursors: {} })
            createFileStore({ file: null, dir: FD }).set({ cursors: {} })
            createFileStore({ dir: FD, name: 'sub/n.json' }).set({ cursors: {} })
            createUsageCounter({ file: undefined, dir: FD }).bump('k')
            createUsageCounter({ dir: FD, name: 'u.json' }).bump('k')
            let list = fs.readdirSync(FD, { recursive: true }).map((s) => s.split(path.sep).join('/')).sort()
            assert.strict.deepEqual(list, ['ai-cursor.json', 'ai-usage.json', 'f.json', 'sub', 'sub/n.json', 'u.json'])
            assert.strict.deepEqual([msgOf(() => createFileStore({ name: 'a' })), msgOf(() => createUsageCounter({ file: null }))], ['createFileStore: file or dir is required', 'createUsageCounter: file or dir is required'])
        })
    })

    describe('resolveCatalogue、createAiCaller之envFile', function() {
        let KEY = 'W_DISPATCH_AI_TARGETOPT_KEYS'
        let entry = { id: 'x:1', kind: 'opencode', model: 'm', envVar: KEY }
        let base = { extraProviders: [entry], pick: ['x:1'] }
        before(function() {
            process.env[KEY] = SECRET
        })
        after(function() {
            delete process.env[KEY]
        })

        it('給了而無效(非字串、空字串、陣列、含NUL) → 同步拋錯, 不改用process.env之金鑰; 與env並給亦判', function() {
            let bad = [123, '', [], ['.env'], NUL]
            let want = bad.map((v) => `invalid opt.envFile: ${v === NUL ? 'must not contain a NUL character' : 'must be a non-empty string'}`)
            assert.strict.deepEqual(bad.map((envFile) => msgOf(() => resolveCatalogue({ ...base, envFile }))), want)
            assert.strict.deepEqual(bad.map((envFile) => msgOf(() => createAiCaller({ ...base, envFile }))), want)
            assert.strict.deepEqual(bad.map((envFile) => msgOf(() => resolveCatalogue({ ...base, envFile, env: {} }))), want)
        })

        it('未給用process.env; 有效者用檔內之金鑰; env優先於envFile', function() {
            let fp = path.join(FD, 'keys.env')
            fs.writeFileSync(fp, `${KEY}=from-file\n`)
            let keysOf = (o) => resolveCatalogue({ ...base, ...o }).resolved.providers[0].keys
            assert.strict.deepEqual([keysOf({}), keysOf({ envFile: null }), keysOf({ envFile: fp }), keysOf({ envFile: fp, env: { [KEY]: 'from-env' } })], [[SECRET], [SECRET], ['from-file'], ['from-env']])
        })
    })

    describe('resolveProviders之條目envVar', function() {

        it('keys未給而envVar給了無效 → 同步拋錯(訊息帶原索引、不回顯值); 已帶keys者不判; 未給者無金鑰', function() {
            let row = (envVar, extra = {}) => msgOf(() => resolveProviders(['not-entry', { id: 'a', kind: 'claude' }, { id: 'b', kind: 'claude', envVar, ...extra }], { env: {} }))
            assert.strict.deepEqual(BAD_STR.map((v) => row(v)), Array(5).fill('invalid providers[2].envVar: must be a non-empty string'))
            assert.strict.deepEqual([row(undefined), row(null), row('SOME_KEYS'), row(123, { keys: ['k1'] })], [null, null, null, null])
        })
    })

    describe('probeAnthropicKey、probeAnthropicKeys之fetch', function() {

        it('給了而非函數 → 不改走全域fetch(0個請求), 訊息固定', async function() {
            let r = []
            for (let v of ['x', 1, {}, '']) {
                let a = await probeAnthropicKey('sk-ant-fake-000000', { fetch: v })
                let b = await probeAnthropicKeys(['sk-ant-fake-000000'], { fetch: v })
                r.push([a.kind, a.detail, b.summary.total, b.errorType, b.error])
            }
            assert.strict.deepEqual(r, Array(4).fill(['other', 'invalid opt.fetch: must be a function', 0, 'params', 'invalid opt.fetch: must be a function']))
            assert.strict.deepEqual(calls, [])
        })

        it('未給用全域fetch', async function() {
            await probeAnthropicKey('sk-ant-fake-000000', { fetch: null })
            assert.strict.deepEqual(calls.length, 1)
        })
    })

    describe('coolEntry、coolingOf之opt', function() {

        it('給了而非一般物件(含嚴格鍵cooldownMaxMs) → 同步拋錯, 不讀寫store; 鍵讀取拋錯亦拋且不轉述', function() {
            let touched = 0
            let store = {
                get: () => {
                    touched += 1
                    return {}
                },
                set: () => {
                    touched += 1
                },
            }
            let bads = [[], 'x', 5, true, () => {}, new Date(0)]
            let want = (fn) => Array(6).fill(`${fn}: invalid opt: must be a readable object`)
            let a = bads.map((o) => msgOf(() => coolEntry(store, 'a', o)))
            let b = bads.map((o) => msgOf(() => coolingOf(store, 'a', o)))
            let th = {
                get cooldownMaxMs() {
                    throw new Error(SECRET)
                }
            }
            let c = [msgOf(() => coolEntry(store, 'a', Object.defineProperty(th, 'cooldownMs', { value: 1000, enumerable: true }))), msgOf(() => coolingOf(store, 'a', th))]
            assert.strict.deepEqual([a, b], [want('coolEntry'), want('coolingOf')])
            assert.strict.deepEqual(c, ['coolEntry: invalid opt.cooldownMaxMs: must be a positive integer', 'coolingOf: invalid opt.cooldownMaxMs: must be a positive integer'])
            assert.strict.deepEqual(touched, 0)
        })

        it('未給(undefined、null)照舊: coolingOf只回紀錄, coolEntry以缺cooldownMs拋錯', function() {
            let st = { cooling: { a: { at: 1000, n: 2, reason: 'timeout' } } }
            assert.strict.deepEqual([coolingOf(st, 'a'), coolingOf(st, 'a', null)], [{ at: 1000, n: 2, reason: 'timeout' }, { at: 1000, n: 2, reason: 'timeout' }])
            assert.strict.deepEqual([msgOf(() => coolEntry(st, 'a')), msgOf(() => coolEntry(st, 'a', null))], ['coolEntry: invalid opt.cooldownMs: must be a positive integer', 'coolEntry: invalid opt.cooldownMs: must be a positive integer'])
        })
    })
})
