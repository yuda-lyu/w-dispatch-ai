import assert from 'assert'
import execCli from 'wsemi/src/execCli.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import { applyOutputTokenMax, castOutputTokenMax, OUTPUT_TOKEN_MAX_ENV as KEY, DEFAULT_OUTPUT_TOKEN_MAX as DEF } from '../src/outputTokenMax.mjs'
import castIntOr from '../src/castIntOr.mjs'
import { inheritedKeyOf } from '../src/dispatchClaude.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-envCaseVariants.test.mjs — 環境變數大小寫變體並存時, 檢測所見與子行程實際所得一致(2026-12-15 da1221 DA2; 帳本R-WSEMIREUSE-1)
//
// 對應規格句(本輪任務第4項):
//   E1 outputTokenMax之findEnvKey改getEnvValue(keepUndefined): 大小寫變體並存(Windows)時, 檢測之值取「子行程實際得到者」(字典序第一個, 同Node傳給子行程者), 不取插入序第一個。
//   E2 注入預設值時, 同名(依平台大小寫規則)之全部舊鍵移除(修前只刪一個, 另一個變體可能因字典序在前而勝過注入值)。
//   E3 inheritedKeyOf(dispatchClaude)改getEnvValue(keepUndefined): 判定「opt.env是否含ANTHROPIC_API_KEY」之結果與舊式逐位相同(純替換, 以舊式為對拍基準)。
//   E4 castOutputTokenMax改套件內正整數正規化(現為castIntOr): 與舊自寫版逐位相同(純替換, 以舊式為對拍基準)。
// E1之預言機: 以真子行程印出其環境中該變數之值(假CLI), 與applyOutputTokenMax回報之value／source比對; 子行程環境之併入規則由execCli(wsemi)負責, 與正式派工同路徑。


let U = KEY //全大寫(字典序居首)
let M = 'Opencode_Experimental_Output_Token_Max' //混合大小寫
let L = KEY.toLowerCase() //全小寫(字典序居末)
let WIN = process.platform === 'win32'

//假CLI: 印出子行程環境內名稱相符(不分大小寫)之全部變數
let ENTRY = `
let name = '${KEY}'
let hit = Object.entries(process.env).filter(([k]) => k.toUpperCase() === name)
process.stdout.write(JSON.stringify(hit))
`


describe('環境變數大小寫變體並存(outputTokenMax、inheritedKeyOf)', function() {

    cliGuard()

    this.timeout(120000)

    let fake = null
    let saved = null

    before(function() {
        fake = createFakeCli('fake-env-variants', ENTRY)
        saved = process.env.ANTHROPIC_API_KEY
    })

    after(function() {
        fake.clean()
        if (saved === undefined) {
            delete process.env.ANTHROPIC_API_KEY
        }
        else {
            process.env.ANTHROPIC_API_KEY = saved
        }
    })

    //childSees: 以applyOutputTokenMax之env啟動假CLI, 回子行程實際所見之該變數(全部變體)
    let childSees = async (env) => {
        let r = await execCli(fake.exe, [], { env, timeoutMs: 30000 })
        assert.ok(r.ok === true, `假CLI須成功(error=${r.error})`)
        return JSON.parse(r.stdout)
    }

    //build: 依序給鍵值(插入序即陣列序)
    let build = (pairs) => {
        let o = {}
        for (let [k, v] of pairs) {
            o[k] = v
        }
        return o
    }

    //judge: 檢測回報(source、value)須與子行程實際所得一致
    let judge = async (pairs) => {
        let t = applyOutputTokenMax(build(pairs), undefined, {})
        let seen = await childSees(t.env)
        let label = JSON.stringify(pairs)
        assert.ok(seen.length <= 1, `子行程只會見到一個變體: ${label} → ${JSON.stringify(seen)}`)
        let childVal = seen.length === 0 ? undefined : seen[0][1]
        if (t.source === 'env') {
            assert.ok(castOutputTokenMax(childVal) === t.value, `source為env時子行程所得須為有效值且等於回報: ${label} → 回報${t.value}, 子行程${childVal}`)
        }
        else {
            assert.ok(childVal === String(t.value) && t.source === 'default', `source為default時子行程所得須為注入之預設: ${label} → 回報${t.value}, 子行程${childVal}`)
        }
        return [t.source, t.value]
    }

    it('E1 [win32] 兩個變體(全大寫、全小寫)×值(有效／無效／undefined)×插入序(2): 回報之來源與值恆等於子行程實際所得(修前: 小寫先插入且全大寫為無效值時, 回報有效而子行程實得無效值)', async function() {
        if (!WIN) {
            this.skip()
        }
        let VALS = ['50000', 'abc', undefined]
        let n = 0
        let cases = []
        for (let vu of VALS) {
            for (let vl of VALS) {
                cases.push([[U, vu], [L, vl]])
                cases.push([[L, vl], [U, vu]])
            }
        }
        for (let i = 0; i < cases.length; i += 6) {
            await Promise.all(cases.slice(i, i + 6).map(async (c) => {
                await judge(c)
                n++
            }))
        }
        assert.strict.deepEqual(n, 18)
    })

    it('E1 [win32] 三個變體(全大寫、混合、全小寫)之全部插入序(6)×兩組值: 回報恆等於子行程實際所得; 字典序第一個(全大寫)決定結果', async function() {
        if (!WIN) {
            this.skip()
        }
        let perms = (a) => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]))
        let cases = []
        for (let order of perms([U, M, L])) {
            cases.push(order.map((k) => [k, { [U]: 'abc', [M]: '50000', [L]: '60000' }[k]])) //全大寫(居首)無效: 須注入預設
            cases.push(order.map((k) => [k, { [U]: '70000', [M]: 'abc', [L]: '60000' }[k]])) //全大寫(居首)有效: 保留其值
        }
        let rr = []
        for (let i = 0; i < cases.length; i += 6) {
            rr.push(...await Promise.all(cases.slice(i, i + 6).map((c) => judge(c))))
        }
        let expect = cases.map((c) => (c.find(([k]) => k === U)[1] === 'abc' ? ['default', DEF] : ['env', 70000]))
        assert.strict.deepEqual(rr, expect)
    })

    it('E1 [win32] 回報之來源與值(表): 全大寫無效而小寫有效 → 注入預設; 全大寫有效而小寫無效 → 保留; 全大寫為undefined → 子行程不得該變數故注入預設(不論小寫之值)', function() {
        if (!WIN) {
            this.skip()
        }
        let r = (pairs) => {
            let t = applyOutputTokenMax(build(pairs), undefined, {})
            return [t.source, t.value]
        }
        assert.strict.deepEqual([
            r([[L, '50000'], [U, 'abc']]),
            r([[U, 'abc'], [L, '50000']]),
            r([[L, 'abc'], [U, '50000']]),
            r([[U, '50000'], [L, 'abc']]),
            r([[L, '50000'], [U, undefined]]),
            r([[U, undefined], [L, '50000']]),
        ], [['default', DEF], ['default', DEF], ['env', 50000], ['env', 50000], ['default', DEF], ['default', DEF]])
    })

    it('E2 注入預設時同名之全部舊鍵移除(依平台大小寫規則): win32只剩全大寫之一鍵, 其他平台只移除名稱完全相同者; 其餘鍵不動', function() {
        let base = build([[L, 'abc'], [M, 'x'], ['FOO', '1'], [U, 'zzz']])
        let t = applyOutputTokenMax(base, undefined, {})
        let same = Object.keys(t.env).filter((k) => k.toUpperCase() === KEY)
        let rest = Object.keys(t.env).filter((k) => k.toUpperCase() !== KEY)
        if (WIN) {
            assert.strict.deepEqual([t.source, same, t.env[KEY], rest], ['default', [KEY], String(DEF), ['FOO']])
        }
        else {
            assert.strict.deepEqual([t.source, same.sort(), t.env[KEY], t.env[L], t.env[M], rest], ['default', [M, L, KEY].sort(), String(DEF), 'abc', 'x', ['FOO']])
        }

        //不改寫輸入物件
        assert.strict.deepEqual(Object.keys(base), [L, M, 'FOO', U])
    })

    it('E2 [win32] opt.outputTokenMax有效而env內有多個變體: 全部移除、只注入opt之值', function() {
        if (!WIN) {
            this.skip()
        }
        let t = applyOutputTokenMax(build([[L, '50000'], [M, 'abc'], [U, '60000']]), 96000, {})
        let same = Object.keys(t.env).filter((k) => k.toUpperCase() === KEY)
        assert.strict.deepEqual([t.source, t.value, same, t.env[KEY]], ['opt', 96000, [KEY], '96000'])
    })

    it('E3 inheritedKeyOf: opt.env是否含ANTHROPIC_API_KEY(含大小寫變體、值為undefined者、空字串值)之判定與舊式逐位相同(對拍); 含者回[], 不含者回繼承值', function() {
        process.env.ANTHROPIC_API_KEY = 'sk-test-inherited-0123456789'
        let secret = process.env.ANTHROPIC_API_KEY

        //舊式(2026-12-15前之原式, 逐字): 以Object.keys比對正規化名稱
        let normName = (k) => process.platform === 'win32' ? k.toUpperCase() : k
        let legacy = (envObj) => {
            let u = normName('ANTHROPIC_API_KEY')
            if (envObj !== null && Object.keys(envObj).some((k) => normName(k) === u)) {
                return []
            }
            let v = process.env.ANTHROPIC_API_KEY
            return (typeof v === 'string' && v !== '' && v.length >= 6 && !v.includes('\u0000')) ? [v] : []
        }

        let nonEnum = {}
        Object.defineProperty(nonEnum, 'ANTHROPIC_API_KEY', { value: 'x', enumerable: false })
        let inherited = Object.create({ ANTHROPIC_API_KEY: 'x' })
        let nullProto = Object.assign(Object.create(null), { ANTHROPIC_API_KEY: 'x' })
        let withSymbol = { [Symbol('ANTHROPIC_API_KEY')]: 'x' }
        let shapes = [
            ['null', null],
            ['空物件', {}],
            ['全大寫', { ANTHROPIC_API_KEY: 'x' }],
            ['全小寫', { anthropic_api_key: 'x' }],
            ['混合', { Anthropic_Api_Key: 'x' }],
            ['全大寫值undefined', { ANTHROPIC_API_KEY: undefined }],
            ['小寫值undefined', { anthropic_api_key: undefined }],
            ['空字串值', { ANTHROPIC_API_KEY: '' }],
            ['其他鍵', { OTHER: 'x', FOO: '1' }],
            ['名稱帶空白', { 'ANTHROPIC_API_KEY ': 'x' }],
            ['不可列舉', nonEnum],
            ['繼承而來', inherited],
            ['無原型', nullProto],
            ['Symbol鍵', withSymbol],
            ['兩個變體', { anthropic_api_key: 'a', ANTHROPIC_API_KEY: 'b' }],
        ]
        let got = shapes.map(([, o]) => inheritedKeyOf(o))
        let exp = shapes.map(([, o]) => legacy(o))
        assert.strict.deepEqual(got, exp)

        //前提(兩種結果都出現, 對拍才有鑑別力): 含者回[], 不含者回繼承值
        let kinds = new Set(got.map((x) => x.length))
        assert.ok(kinds.has(0) && kinds.has(1), '語料須同時含「回空」與「回繼承值」兩種結果')
        assert.strict.deepEqual([inheritedKeyOf({ ANTHROPIC_API_KEY: 'x' }), inheritedKeyOf({}), inheritedKeyOf({ ANTHROPIC_API_KEY: undefined })], [[], [secret], []])

        //平台差異: 小寫變體於win32視為同名(回[]), 其他平台為另一變數(回繼承值)
        assert.strict.deepEqual(inheritedKeyOf({ anthropic_api_key: 'x' }), WIN ? [] : [secret])

        //繼承值過短不收(遮蔽下限)
        process.env.ANTHROPIC_API_KEY = 'short'
        assert.strict.deepEqual(inheritedKeyOf({}), [])
    })

    it('E4 castOutputTokenMax(以castIntOr)與舊自寫版逐位相同(對拍): 數字、數字字串、科學記號、頭尾空白、無效值全集', function() {

        //舊式(2026-12-15前之原式, 逐字)
        let legacy = (v) => {
            if (!iseint(v, { min: 1 })) {
                return null
            }
            let n = typeof v === 'number' ? v : Number(String(v).trim())
            return Number.isSafeInteger(n) && n > 0 ? n : null
        }

        // eslint-disable-next-line no-new-wrappers
        let corpus = [64000, '64000', ' 64000 ', '1e5', 1e5, '+5', 1, '1', 2 ** 53 - 1, String(2 ** 53 - 1), 2 ** 53, '9007199254740993', 0, '0', -5, '-5', 64000.5, '64000.5', '', ' ', 'abc', null, undefined, true, false, Infinity, -Infinity, NaN, '1e400', 2 ** 60, '0x10', '1,000', '１２３', {}, [], [5], new Number(5), 5n, Symbol('x'), () => 5, '\t7\n', '007', '5.0', '5e0', '.5e1']
        let got = corpus.map((v) => castOutputTokenMax(v))
        let exp = corpus.map((v) => legacy(v))
        assert.strict.deepEqual(got, exp)
        assert.strict.deepEqual(got, corpus.map((v) => castIntOr(v, null, { min: 1 })))

        //前提: 對拍語料含有效與無效兩類
        assert.ok(got.some((x) => x !== null) && got.some((x) => x === null))
    })

})
