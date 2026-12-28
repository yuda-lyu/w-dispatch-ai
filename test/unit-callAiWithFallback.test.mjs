import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import callAiWithFallback, { buildChain, NO_SIDE_EFFECT } from '../src/wkf/callAiWithFallback.mjs'
import noSideEffectPrefix from '../src/wkf/noSideEffectPrefix.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import fakeServerForApiTest from './tools/fakeServerForApiTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


describe('callAiWithFallback', function() {

    cliGuard()

    let fake = null
    let providers = null

    before(function() {
        fake = createFakeCli('fake-wkf-call')
        providers = {
            'p-claude': { kind: 'claude', exe: fake.exe, model: 'sonnet' },
            'p-codex': { kind: 'codex', exe: fake.exe, model: 'gpt-5.6-luna' },
            'p-oc': { kind: 'opencode', exe: fake.exe, model: 'opencode/free', provider: 'opencode', keys: ['sk-c0', 'sk-c1'] },
            'p-dead': { kind: 'claude', exe: fake.exe, model: 'sonnet', extraArgs: ['--fake-exit=1'] },
            'p-noexe': { kind: 'claude', exe: 'wkf-no-such-cli' },
        }
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    it('NO_SIDE_EFFECT為單一來源: 本層再匯出與noSideEffectPrefix模組為同一份', function() {
        //措辭曾分岔於消費端(套件修了codex唯讀豁免、消費端還帶舊措辭), 抽檔後鎖定同源
        let r = [NO_SIDE_EFFECT === noSideEffectPrefix, NO_SIDE_EFFECT.includes('唯讀查閱')]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('buildChain以名稱展開條目並回報查無定義之名稱與其於spec之位置', function() {
        let { chain, missing, missingAt } = buildChain(providers, { use: 'p-claude', fallback: ['p-codex', 'p-typo'] })
        let r = [chain.map((x) => x.id), missing, missingAt]
        let rr = [['p-claude', 'p-codex'], ['p-typo'], ['fallback[1]']]
        assert.strict.deepEqual(r, rr)
    })

    it('prompt非有效字串時回傳錯誤結果物件', async function() {
        let t = await callAiWithFallback('', { providers, spec: { use: 'p-claude' } })
        let r = [t.ok, t.json, t.error, t.tried]
        let rr = [false, null, 'prompt must be a non-empty string', []]
        assert.strict.deepEqual(r, rr)
    })

    it('providers或spec無效時回傳錯誤結果物件', async function() {
        let r = []
        for (let [p, s] of [[null, { use: 'x' }], [providers, null], [providers, 'abc']]) {
            let t = await callAiWithFallback('abc', { providers: p, spec: s })
            r.push([t.ok, t.error, t.errorType])
        }
        let rr = Array.from({ length: 3 }, () => [false, 'no valid provider for spec', 'params'])
        assert.strict.deepEqual(r, rr)
    })

    it('名稱查無定義時fail fast回報, 不靜默略過', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude', fallback: ['p-typo1', 'p-codex', 'p-typo2'] } })
        let r = [t.ok, t.error]
        let rr = [false, 'unknown provider name(s) in spec: fallback[0], fallback[2]']
        assert.strict.deepEqual(r, rr)
    })

    it('成功時回傳解析後json與名稱式providerId', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: '' })
        let r = [t.ok, t.providerId, t.keyIndex, t.keyId, t.json.args, t.json.stdin]
        let rr = [true, 'p-claude', null, 'p-claude', ['-p', '--dangerously-skip-permissions', '--model', 'sonnet'], 'abc']
        assert.strict.deepEqual(r, rr)
    })

    it('未給parse時之預設解析: 回覆之字串值內含code fence標記者原樣保留(帳本R-LOOSEJSON-1)', async function() {
        //假CLI把收到之提示詞放在回覆JSON之stdin欄, 故該值即含標記
        let prompt = '改寫下列程式碼:\n```js\nlet a = "b"\n```\n以```json輸出'
        let t = await callAiWithFallback(prompt, { providers, spec: { use: 'p-claude' }, promptPrefix: '' })
        let r = [t.ok, t.json.stdin]
        let rr = [true, prompt]
        assert.strict.deepEqual(r, rr)
    })

    it('預設掛防寫檔前綴, promptPrefix傳空字串可關閉, 自訂前綴可覆寫', async function() {
        let t1 = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' } })
        let t2 = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: '' })
        let t3 = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: 'PREFIX:' })
        let r = [t1.json.stdin, t2.json.stdin, t3.json.stdin]
        let rr = [NO_SIDE_EFFECT + 'abc', 'abc', 'PREFIX:abc']
        assert.strict.deepEqual(r, rr)
    })

    it('check未過視為該家失敗, 遞補層自動換下一家', async function() {
        //check要求args含opencode之run旗標 → p-claude不合(換家) → p-oc合
        let t = await callAiWithFallback('abc', {
            providers,
            spec: { use: 'p-claude', fallback: ['p-oc'] },
            check: (j) => j.args[0] === 'run',
            promptPrefix: '',
        })
        let r = [t.ok, t.providerId, t.keyIndex, t.keyId, t.tried.map((x) => [x.providerId, x.outcome])]
        let rr = [true, 'p-oc', 0, 'p-oc#0', [['p-claude', 'skip-group'], ['p-oc', 'ok']]]
        assert.strict.deepEqual(r, rr)
    })

    it('CLI失敗(exit 1)時遞補至下一家', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-dead', fallback: ['p-codex'] }, promptPrefix: '' })
        let r = [t.ok, t.providerId, t.tried.map((x) => [x.providerId, x.outcome])]
        let rr = [true, 'p-codex', [['p-dead', 'next-key'], ['p-codex', 'ok']]]
        assert.strict.deepEqual(r, rr)
    })

    it('全數失敗時回傳error與完整tried', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-dead', fallback: ['p-noexe'] }, promptPrefix: '' })
        let r = [t.ok, t.json, t.error !== '', t.tried.length]
        let rr = [false, null, true, 2]
        assert.strict.deepEqual(r, rr)
    })

    it('rawText模式不解析JSON, json欄為修剪後文字', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, rawText: true, promptPrefix: '' })
        let r = [t.ok, typeof t.json, JSON.parse(t.json).stdin]
        let rr = [true, 'string', 'abc']
        assert.strict.deepEqual(r, rr)
    })

    it('rawText模式check收文字', async function() {
        let seen = []
        let t = await callAiWithFallback('abc', {
            providers,
            spec: { use: 'p-claude' },
            rawText: true,
            check: (s) => {
                seen.push(typeof s)
                return s.includes('"stdin"')
            },
            promptPrefix: '',
        })
        let r = [t.ok, seen.includes('string')]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('自訂parse可覆寫預設解析器', async function() {
        let t = await callAiWithFallback('abc', {
            providers,
            spec: { use: 'p-claude' },
            parse: (stdout) => ({ wrapped: JSON.parse(stdout).stdin }),
            promptPrefix: '',
        })
        let r = t.json
        let rr = { wrapped: 'abc' }
        assert.strict.deepEqual(r, rr)
    })

    //規格(callAiWithFallback.mjs之opt.parse): 回null或undefined代表非法(該家失敗, 換下一家), 其他值(含false、0、空字串)為解析結果; 可為async
    describe('自訂parse之回傳值', function() {

        let NONE = [['null', null], ['undefined', undefined]]
        let call = (opt) => callAiWithFallback('abc', { providers, promptPrefix: '', ...opt })

        it('回null或undefined(同步與async)皆為驗證失敗, 不交出成果, 亦不呼叫check', async function() {
            for (let [name, v] of NONE) {
                for (let parse of [() => v, async () => v]) {
                    let checks = 0
                    let t = await call({
                        spec: { use: 'p-claude' },
                        parse,
                        check: () => {
                            checks++
                            return true
                        },
                    })
                    assert.strict.deepEqual([name, t.ok, t.json, t.errorType, checks], [name, false, null, 'validation', 0])
                }
            }
        })

        it('第一家解析為undefined → 換下一家, 取其成果', async function() {
            let n = 0
            let t = await call({
                spec: { use: 'p-claude', fallback: ['p-codex'] },
                parse: () => {
                    n++
                    return n === 1 ? undefined : { n }
                },
            })
            assert.strict.deepEqual([t.ok, t.providerId, t.json, t.tried.map((x) => x.outcome === 'ok')], [true, 'p-codex', { n: 2 }, [false, true]])
        })

        it('其他假值為有效之解析結果', async function() {
            for (let v of [false, 0, '']) {
                let t = await call({ spec: { use: 'p-claude' }, parse: () => v })
                assert.strict.deepEqual([t.ok, t.json], [true, v])
            }
        })

        it('check回undefined(未回傳)為不通過, 只有true為通過', async function() {
            for (let [v, ok] of [[undefined, false], [null, false], [1, false], [true, true]]) {
                let t = await call({ spec: { use: 'p-claude' }, parse: () => ({ a: 1 }), check: () => v })
                assert.strict.deepEqual([t.ok, t.json], [ok, ok ? { a: 1 } : null])
            }
        })
    })

    it('minAttemptMs等fallback層設定可經工作流層原樣轉傳(曾因白名單漏鍵而失效)', async function() {
        //budgetMs=60000(高於預設門檻20000)+minAttemptMs=600000(遠大於budget):
        //minAttemptMs有被轉送才會立即budget exhausted; 漏鍵時會照樣執行並成功
        let t = await callAiWithFallback('abc', {
            providers,
            spec: { use: 'p-claude' },
            promptPrefix: '',
            budgetMs: 60000,
            minAttemptMs: 600000,
        })
        let r = [t.ok, t.error, t.tried.map((x) => x.outcome)]
        let rr = [false, 'budget exhausted', ['budget-out']]
        assert.strict.deepEqual(r, rr)
    })

    it('多金鑰條目經由keys輪替且keyId帶索引', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-oc' }, promptPrefix: '' })
        let auth = JSON.parse(t.json.env.OPENCODE_AUTH_CONTENT)
        let r = [t.ok, t.providerId, typeof t.keyIndex, t.keyId.indexOf('p-oc#') === 0, ['sk-c0', 'sk-c1'].includes(auth.opencode.key)]
        let rr = [true, 'p-oc', 'number', true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('shouldStop可經工作流層原樣轉傳, 中止時回報ABORTED', async function() {
        //中止後每個後續呼叫進門即回ABORTED, 整條工作流自然快速收束(檢查點只在遞補層一處)
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: '', shouldStop: () => true })
        let r = [t.ok, t.error, t.tried.map((x) => x.outcome)]
        let rr = [false, 'ABORTED', ['aborted']]
        assert.strict.deepEqual(r, rr)
    })

    it('usage欄位: CLI路徑無可靠來源故為null; meta為保留鍵不影響行為', async function() {
        let t = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: '', meta: { tag: 'draft' } })
        let r = [t.ok, t.usage, t.json.stdin]
        let rr = [true, null, 'abc']
        assert.strict.deepEqual(r, rr)
    })

    it('errorType經工作流層透出: 失敗帶類別, 成功無此欄', async function() {
        let t1 = await callAiWithFallback('abc', { providers, spec: { use: 'p-dead' }, promptPrefix: '' })
        let t2 = await callAiWithFallback('abc', { providers, spec: { use: 'p-typo' }, promptPrefix: '' })
        let t3 = await callAiWithFallback('abc', { providers, spec: { use: 'p-claude' }, promptPrefix: '' })
        let r = [[t1.ok, t1.errorType], [t2.ok, t2.errorType], [t3.ok, t3.errorType]]
        let rr = [[false, 'exec'], [false, 'params'], [true, undefined]]
        assert.strict.deepEqual(r, rr)
    })

    //規格(callAiWithFallback.mjs〈未經本層驗證即成功者補跑〉): REST成功之stdout於回傳前遮蔽金鑰, 與validate所收之原文不同時, 以遮蔽後之文字補跑完整parse＋check(上限timeoutMs);
    //  過則json取自遮蔽後之文字, 不過或逾時則判驗證失敗。模型輸出回顯金鑰以本機假伺服器(model: ok-echo-key)產生
    it('成功之stdout因遮蔽金鑰而與驗證時不同: 以遮蔽後文字補跑parse與check, 過者取其json, 不過或逾timeoutMs者為validation', async function() {
        let key = 'LEAKKEY-wkfcall-0123456789'
        let raw = `reply Bearer ${key} / ${key}`
        let masked = 'reply *** / ***'
        let svr = await fakeServerForApiTest()
        let run = async (second) => {
            let seen = []
            let t = await callAiWithFallback('abc', {
                providers: { 'p-rest': { kind: 'api-openai-compat', baseURL: svr.url, model: 'ok-echo-key', key } },
                spec: { use: 'p-rest' },
                timeoutMs: 3000,
                parse: (s) => ({ s }),
                check: (j) => {
                    seen.push(j.s)
                    return seen.length === 1 ? true : second()
                },
            })
            return [t.ok, t.json, t.errorType, seen]
        }
        let r = null
        try {
            r = [await run(() => true), await run(() => false), await run(() => new Promise(() => {}))]
        }
        finally {
            await svr.close()
        }
        assert.strict.deepEqual(r, [
            [true, { s: masked }, undefined, [raw, masked]],
            [false, null, 'validation', [raw, masked]],
            [false, null, 'validation', [raw, masked]],
        ])
    })

})
