import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import { envKeyOf, envValueOf } from '../src/envOf.mjs'
import mergeHeaders from '../src/mergeHeaders.mjs'
import snapArr, { pickStrs } from '../src/snapArr.mjs'
import writeStateJson from '../src/wkf/writeStateJson.mjs'
import createFileStore from '../src/wkf/createFileStore.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'
import dispatchApiAnthropic from '../src/dispatchApiAnthropic.mjs'
import dispatchApiOpenaiCompat from '../src/dispatchApiOpenaiCompat.mjs'
import dispatchApiOpenaiResponses from '../src/dispatchApiOpenaiResponses.mjs'
import dispatchApiTypesafeSystemone from '../src/dispatchApiTypesafeSystemone.mjs'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import { resolveSubQuotaGate } from '../src/subQuotaGate.mjs'
import { getOpencodeLogPath, readOpencodeUpstream } from '../src/opencodeUpstream.mjs'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-sharedInternals.test.mjs — 內部共用模組與其使用處(2026-12-23 da1472)
//
// 規格:
//   E 環境變數名依平台規則比對(Windows不分大小寫, 其他平台分大小寫): 與子行程實際取得者一致(envOf; 帳本R-CALLWSEMI-1)。
//   H 請求標頭名不分大小寫, 後者取代前者, 不得送出合併之逗號串(mergeHeaders)。
//   A 呼叫端陣列逐元素只讀一次; 長度無效、超過上限、讀取拋錯回固定訊息(snapArr; 帳本R-STRARR-1)。
//   S 跨行程狀態檔以暫存檔寫完再改名就位: 讀取端不會讀到半截, 失敗時舊檔原樣(writeStateJson; 帳本R-STATEFILE-1)。
// 不連網(全域fetch替身)、不呼叫AI服務(假CLI與假家目錄)。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'shared-internals')


//於指定平台下執行(wsemi getEnvValue於呼叫時讀process.platform), 結束還原
let onPlatform = async (platform, fun) => {
    let d = Object.getOwnPropertyDescriptor(process, 'platform')
    Object.defineProperty(process, 'platform', { ...d, value: platform })
    try {
        return await fun(platform === 'win32')
    }
    finally {
        Object.defineProperty(process, 'platform', d)
    }
}


describe('unit-sharedInternals', function() {
    cliGuard()

    let orgFetch = globalThis.fetch
    let fakes = []
    before(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        fs.mkdirSync(FD, { recursive: true })
    })
    after(function() {
        globalThis.fetch = orgFetch
        fakes.forEach((f) => f.clean())
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch {}
    })

    describe('E 環境變數名', function() {

        for (let platform of ['win32', 'linux']) {
            it(`${platform}: envKeyOf回實際鍵名而不讀值; envValueOf回值; 無相符、非物件各回null與undefined`, () => onPlatform(platform, async (WIN) => {
                let reads = 0
                let env = { Other: '1' }
                Object.defineProperty(env, 'My_Var', {
                    enumerable: true,
                    get: () => {
                        reads++
                        return 'v'
                    }
                })
                assert.strict.deepEqual([envKeyOf(env, 'My_Var'), envKeyOf(env, 'MY_VAR'), envKeyOf(env, 'NONE'), envKeyOf(null, 'A'), envKeyOf(undefined, 'A'), envKeyOf('A', 'A')], ['My_Var', WIN ? 'My_Var' : null, null, null, null, null])
                assert.strict.equal(reads, 0)
                assert.strict.deepEqual([envValueOf(env, 'My_Var'), envValueOf(env, 'MY_VAR'), envValueOf(env, 'NONE'), envValueOf(undefined, 'A')], ['v', WIN ? 'v' : undefined, undefined, undefined])
            }))

            it(`${platform}: 寫成其他大小寫之變數${platform === 'win32' ? '照樣採用' : '不採用(區分大小寫)'}: 金鑰、設定目錄、記錄路徑`, () => onPlatform(platform, async (WIN) => {
                let on = (a, b) => (WIN ? a : b)

                //resolveProviders: 條目envVar
                let keysOf = (env) => resolveProviders([{ id: 'a', kind: 'anthropic', model: 'm', envVar: 'T_KEYS' }], { env }).providers.map((p) => p.keys)
                assert.strict.deepEqual([keysOf({ T_KEYS: 'k1,k2' }), keysOf({ t_keys: 'k1' })], [[['k1', 'k2']], on([['k1']], [])])

                //opencode記錄檔
                let home = path.join(FD, 'xdg')
                assert.strict.deepEqual(getOpencodeLogPath({ env: { XDG_DATA_HOME: home } }), path.join(home, 'opencode', 'log', 'opencode.log'))
                assert.strict.deepEqual(getOpencodeLogPath({ env: { xdg_data_home: home } }).startsWith(home), WIN)

                //訂閱額度閘: codex之CODEX_HOME與本行程不同即不適用; claude之設定目錄入帳鍵
                let gate = (kind, env) => resolveSubQuotaGate(true, { kind, env, model: 'm' }, null, 'id', false)
                assert.strict.deepEqual([gate('codex', { CODEX_HOME: home }), gate('codex', { codex_home: home }) === null, gate('codex', {}) === null], [null, WIN, false])
                let flat = (env) => JSON.stringify(gate('claude', env), (k, v) => (typeof v === 'function' ? undefined : v))
                assert.strict.deepEqual([flat({ CLAUDE_CONFIG_DIR: home }) === flat({}), flat({ claude_config_dir: home }) === flat({ CLAUDE_CONFIG_DIR: home })], [false, WIN])

                //額度讀者: 設定目錄(夾具內無憑證, 訊息帶所找之路徑)
                globalThis.fetch = async () => {
                    throw new Error('must not fetch')
                }
                let other = path.join(FD, 'home')
                let c1 = await getQuotaClaude('', { homeDir: other, env: { claude_config_dir: home } })
                let c2 = await getQuotaCodex('', { homeDir: other, useAppServer: false, env: { codex_home: home } })
                assert.strict.deepEqual([c1.errorType, c2.errorType], ['notfound', 'notfound'])
                assert.strict.deepEqual([c1.error.includes(on(home, other)), c2.error.includes(on(home, other))], [true, true])

                //非訂閱模式之判定
                let c3 = await getQuotaClaude('', { homeDir: other, env: { anthropic_api_key: 'sk-fake' } })
                let c4 = await getQuotaCodex('', { homeDir: other, useAppServer: false, env: { openai_api_key: 'sk-fake' } })
                assert.strict.deepEqual([c3.errorType, c4.errorType], on(['unsupported', 'unsupported'], ['notfound', 'notfound']))
            }))
        }

        it('只讀自有鍵: getOpencodeLogPath、readOpencodeUpstream不採原型鏈上之file與env', async function() {
            let fp = path.join(FD, 'proto.log')
            fs.writeFileSync(fp, 'x')
            assert.strict.deepEqual([getOpencodeLogPath({ file: fp }), getOpencodeLogPath(Object.create({ file: fp })) === fp], [fp, false])
            assert.strict.deepEqual(await readOpencodeUpstream(Object.create({ file: fp })), null)
        })
    })

    describe('H 請求標頭', function() {

        it('同名(不分大小寫)後者取代前者, 不改輸入; 鍵名含__proto__亦為一般鍵', function() {
            let a = { 'Content-Type': 'a', 'X-A': '1' }
            assert.strict.deepEqual(mergeHeaders(a, { 'content-type': 'b' }, {}), { 'X-A': '1', 'content-type': 'b' })
            assert.strict.deepEqual(a, { 'Content-Type': 'a', 'X-A': '1' })
            let p = mergeHeaders(JSON.parse('{"__proto__":"x"}'))
            assert.strict.deepEqual([Object.keys(p), Object.getPrototypeOf(p) === Object.prototype], [['__proto__'], true])
        })

        it('四家REST: headers以不同大小寫給同名標頭時, 送出者為單一值; 有key時三家以key為準, Anthropic以headers為準', async function() {
            let sent = []
            globalThis.fetch = async (url, o) => {
                sent.push(new Headers(o.headers))
                return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
            }
            let base = { baseURL: 'http://127.0.0.1:9', model: 'm', maxRetries: 0, key: 'k-fake-000001' }
            let extra = { headers: { 'content-type': 'application/json; charset=utf-8', 'accept-encoding': 'gzip', 'authorization': 'Bearer other' } }
            await dispatchApiOpenaiCompat('abc', { ...base, ...extra })
            await dispatchApiOpenaiResponses('abc', { ...base, ...extra })
            await dispatchApiTypesafeSystemone('abc', { ...base, ...extra, questions: { q: { type: 'noul', instructions: 'x' } } })
            assert.strict.deepEqual(sent.map((h) => [h.get('content-type'), h.get('accept-encoding'), h.get('authorization')]), Array(3).fill(['application/json; charset=utf-8', 'gzip', 'Bearer k-fake-000001']))
            sent.length = 0
            await dispatchApiAnthropic('abc', { ...base, headers: { 'X-API-KEY': 'k-other', 'Content-type': 'text/x' }, crossCheck: false })
            assert.strict.deepEqual(sent.map((h) => [h.get('x-api-key'), h.get('content-type')]), [['k-other', 'text/x']])
        })

        it('四家REST: 未給headers時送出之標頭全文(內容型別、不壓縮、Anthropic另帶版本); 未給key者不帶認證標頭', async function() {
            let sent = []
            globalThis.fetch = async (url, o) => {
                sent.push(Object.fromEntries(new Headers(o.headers)))
                return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
            }
            let all = async (key) => {
                sent.length = 0
                let base = { baseURL: 'http://127.0.0.1:9', model: 'm', maxRetries: 0, key }
                await dispatchApiOpenaiCompat('abc', base)
                await dispatchApiOpenaiResponses('abc', base)
                await dispatchApiTypesafeSystemone('abc', { ...base, questions: { q: { type: 'noul', instructions: 'x' } } })
                await dispatchApiAnthropic('abc', { ...base, crossCheck: false })
                return sent.slice()
            }
            let common = { 'content-type': 'application/json', 'accept-encoding': 'identity' }
            assert.strict.deepEqual(await all('k-fake-000001'), [
                ...Array(3).fill({ ...common, authorization: 'Bearer k-fake-000001' }),
                { ...common, 'anthropic-version': '2023-06-01', 'x-api-key': 'k-fake-000001' },
            ])
            assert.strict.deepEqual(await all(undefined), [...Array(3).fill(common), { ...common, 'anthropic-version': '2023-06-01' }])
        })

        it('未給key時, headers自帶之authorization照送', async function() {
            let sent = []
            globalThis.fetch = async (url, o) => {
                sent.push(new Headers(o.headers).get('authorization'))
                return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
            }
            let base = { baseURL: 'http://127.0.0.1:9', model: 'm', maxRetries: 0, headers: { authorization: 'Bearer own' } }
            await dispatchApiOpenaiCompat('abc', base)
            await dispatchApiOpenaiResponses('abc', base)
            await dispatchApiTypesafeSystemone('abc', { ...base, questions: { q: { type: 'noul', instructions: 'x' } } })
            assert.strict.deepEqual(sent, ['Bearer own', 'Bearer own', 'Bearer own'])
        })
    })

    describe('A 呼叫端陣列', function() {

        it('snapArr: 恰上限收下、超過回錯誤; 每元素只讀一次; 長度無效與讀取拋錯回固定訊息', function() {
            assert.strict.deepEqual([snapArr(['a', 1], 'n', 2), snapArr(['a', 1], 'n', 1), snapArr(['a', 1], 'n', 1, '; note'), snapArr([], 'n', 0)], [
                { list: ['a', 1], err: '' },
                { list: [], err: 'n has too many elements (more than 1)' },
                { list: [], err: 'n has too many elements (more than 1); note' },
                { list: [], err: '' },
            ])
            let reads = []
            let once = new Proxy(['a', 'b'], {
                get: (t, k) => {
                    reads.push(String(k))
                    return t[k]
                }
            })
            assert.strict.deepEqual(snapArr(once, 'n', 9).list, ['a', 'b'])
            assert.strict.deepEqual(reads, ['length', '0', '1'])
            let lenOf = (n) => snapArr(new Proxy([], { get: () => n }), 'n', 9)
            assert.strict.deepEqual([-1, 1.5, NaN, '2', undefined].map(lenOf), Array(5).fill({ list: [], err: 'n is not readable: length is not a valid array length' }))
            let bad = snapArr(Object.defineProperty(['x'], 0, {
                get: () => {
                    throw new Error('SECRET-1')
                }
            }), 'n', 9)
            assert.strict.deepEqual(bad, { list: [], err: 'n is not readable: a property is unreadable' }) //固定詞彙, 不轉述元素拋出之文字
        })

        it('pickStrs: 取非空字串; undefined、null、空字串不計入無效', function() {
            //有效與無效之個數取不同值(3與2): 相同時, 把判斷反過來計得之數相同而看不出來
            assert.strict.deepEqual([pickStrs(['a', '', null, undefined, 1, {}, 'b', 'c']), pickStrs([])], [{ strs: ['a', 'b', 'c'], nbad: 2 }, { strs: [], nbad: 0 }])
        })
    })

    describe('S 狀態檔', function() {
        let tmpsOf = (dir) => fs.readdirSync(dir).filter((f) => !/^(a|link)\.json$/.test(f))

        it('內容為2格縮排之JSON且檔尾無換行; 自動建上層資料夾; 無暫存檔殘留; 無法序列化者回error而舊檔原樣', function() {
            let fp = path.join(FD, 's1', 'sub', 'a.json')
            assert.strict.deepEqual(Object.keys(writeStateJson(fp, { a: 1, b: [2] })), ['success'])
            let text = '{\n  "a": 1,\n  "b": [\n    2\n  ]\n}'
            assert.strict.deepEqual(fs.readFileSync(fp, 'utf8'), text)
            let circ = {}
            circ.c = circ
            assert.strict.deepEqual(Object.keys(writeStateJson(fp, circ)), ['error'])
            assert.strict.deepEqual([fs.readFileSync(fp, 'utf8'), tmpsOf(path.dirname(fp))], [text, []])
        })

        it('createFileStore、createUsageCounter: 不就地覆寫(讀取端已開啟之舊檔內容不變, 無暫存檔殘留); 讀取端關檔後寫入即就位', function() {
            let dir = path.join(FD, 's2')
            let r = []
            for (let [make, write] of [
                [() => createFileStore({ dir, name: 'a.json' }), (s) => s.set({ cooling: { x: 1 } })],
                [() => createUsageCounter({ dir, name: 'a.json' }), (s) => s.bump('p')],
            ]) {
                fs.rmSync(dir, { recursive: true, force: true })
                fs.mkdirSync(dir, { recursive: true })
                let fp = path.join(dir, 'a.json')
                let old = JSON.stringify({ pad: 'z'.repeat(2000) })
                fs.writeFileSync(fp, old)
                let fd = fs.openSync(fp, 'r')
                try {
                    write(make()) //Windows: 目標被開著時改名失敗, 重試用盡後維持舊檔(不退回就地覆寫); 其他平台: 就位為新檔而已開啟者仍指向舊檔
                    let buf = Buffer.alloc(old.length + 10)
                    let n = fs.readSync(fd, buf, 0, buf.length, 0)
                    r.push([buf.toString('utf8', 0, n) === old, tmpsOf(dir)])
                }
                finally {
                    fs.closeSync(fd)
                }
                write(make())
                r.push([fs.readFileSync(fp, 'utf8') !== old, tmpsOf(dir)])
            }
            assert.strict.deepEqual(r, Array(4).fill([true, []]))
        })

        it('檔為符號連結者寫到其指向之檔, 連結保留', function() {
            let dir = path.join(FD, 's3')
            fs.mkdirSync(dir, { recursive: true })
            let real = path.join(dir, 'a.json')
            let link = path.join(dir, 'link.json')
            fs.writeFileSync(real, '{}')
            try {
                fs.symlinkSync(real, link, 'file')
            }
            catch {
                this.skip() //本機無建立檔案符號連結之權限
            }
            assert.strict.deepEqual(Object.keys(writeStateJson(link, { a: 1 })), ['success'])
            assert.strict.deepEqual([JSON.parse(fs.readFileSync(real, 'utf8')), fs.lstatSync(link).isSymbolicLink(), tmpsOf(dir)], [{ a: 1 }, true, []])
        })

        it('目標為資料夾 → 回error, 不拋錯', function() {
            let dir = path.join(FD, 's4', 'a.json')
            fs.mkdirSync(dir, { recursive: true })
            assert.strict.deepEqual([Object.keys(writeStateJson(dir, {})), fs.statSync(dir).isDirectory()], [['error'], true])
        })
    })

    describe('opencode: env內大小寫不同之同名憑證變數', function() {

        it('各變數之機密值皆遮蔽(子行程只取其一, 但各值皆為機密)', async function() {
            let S1 = 'plainsecret-aaaa-1111'
            let S2 = 'plainsecret-bbbb-2222'
            let f = createFakeCli('fake-oc-auth-variants', [
                'process.stdin.resume()',
                'process.stdin.on(\'end\', () => {',
                `    process.stderr.write('Error: ${S1} / ${S2}\\n')`,
                '    process.exitCode = 1',
                '})',
            ].join('\n'))
            fakes.push(f)
            let auth = (k) => JSON.stringify({ opencode: { type: 'api', key: k } })
            let r = await dispatchOpencode('abc', { exe: f.exe, maxRetries: 0, env: { OPENCODE_AUTH_CONTENT: auth(S1), opencode_auth_content: auth(S2) } })
            let s = JSON.stringify(r)
            assert.strict.deepEqual([r.ok, s.includes('***'), s.includes(S1), s.includes(S2)], [false, true, false, false])
        })
    })
})
