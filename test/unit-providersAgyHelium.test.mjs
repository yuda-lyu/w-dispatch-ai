import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import * as subQuotaGate from '../src/subQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'
import { countsOf, scaleSentenceOf } from './tools/catalogScaleForTest.mjs'

netGuard()


//規格(主控任務20261219191829之da1374, 第1374項):
//  S1 新增內建條目agy:gemini-helium-high(slug無「4」; agy 1.6.1之`agy models`列gemini-helium-low／medium／high／xhigh, 取-high與其餘agy條目同檔位);
//     欄位比照agy:gemini-4-hydrogen-high(addDirs['.']、skipPermissions:false、readOnly:true), kind antigravity;
//  S2 可經resolveCatalogue({ pick:['agy:gemini-helium-high'] })解析;
//  S3 額度閘門歸組為「Gemini Models」(與Neon、Carbon、Hydrogen同組), gemini-helium-low|medium|high|xhigh皆同組; 非Gemini之agy模型不歸此組;
//  S4 排序: 既有條目之相對次序不變, 新條目插在Gemini系之末(agy:gemini-4-carbon-high之後、agy Claude兩條之前);
//  S5 文件: README行為變更紀錄、額度段、量級感受與providers.mjs條目註解(實跑紀錄)同步。
//本檔只用假CLI(test/tools/fakeCliForTest.mjs, 回聲argv)與注入之額度讀者, 不呼叫任何AI服務; 真CLI之實跑紀錄見providers.mjs條目註解。

let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let HELIUM = 'agy:gemini-helium-high'
let NEON = 'agy:gemini-4-neon-high'
let HY = 'agy:gemini-4-hydrogen-high'
let T0 = Date.parse('2026-12-19T04:00:00.000Z')
let H = 3600000
let D = 86400000
let iso = (ms) => new Date(ms).toISOString()
let GEMINI = 'Gemini Models'
let GPT = 'Claude and GPT models'

//win, 組統一窗口(toQuotaWindow之輸出形狀; 同unit-quotaGateSubscription)
let win = (label, usedPercent, resetAt, scope) => ({
    key: label,
    label,
    windowSeconds: null,
    usedPercent,
    remainingPercent: 100 - usedPercent,
    resetAt,
    resetAfterSeconds: null,
    scope,
    active: false,
    severity: 'normal',
})
let okQuota = (windows) => ({ ok: true, provider: 'fake', email: '', matched: null, plan: '', planTier: '', source: 'fake', windows, credits: null, raw: null, error: '', errorType: '', durationMs: 1 })
let mkJsonStore = () => {
    let text = null
    return {
        get: () => (text === null ? null : JSON.parse(text)),
        set: (x) => {
            text = JSON.stringify(x)
        },
        state: () => (text === null ? null : JSON.parse(text)),
    }
}
let strip = (p) => {
    let o = { ...p }
    delete o.id
    delete o.model
    return o
}
let getEntry = (id) => providers.find((p) => p.id === id)


describe('providers: 新增agy:gemini-helium-high(da1374)', function() {

    cliGuard()

    let fake = null
    before(function() {
        fake = createFakeCli('fake-da1374-helium')
    })
    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    //runGate, 以內建條目(exe換假CLI)＋注入之agy額度讀者派一次; 回傳結果、事件、讀者呼叫次數與假agy是否被啟動
    let runGate = async (id, windows, store = mkJsonStore()) => {
        let events = []
        let reads = 0
        //假agy每次被啟動都寫此報告檔; 先刪再看有無, 不以內容有無改變判(同引數之兩次呼叫報告相同, 比內容會把「有啟動」判成沒啟動)
        let report = path.join(fake.fd, 'last-report.json')
        fs.rmSync(report, { force: true })
        let t = await dispatchAiFallback('abc', {
            providers: [{ ...getEntry(id), exe: fake.exe }],
            store,
            quotaGate: {
                state: createQuotaGateState(),
                now: () => T0,
                readers: {
                    antigravity: async () => {
                        reads++
                        return okQuota(windows)
                    },
                },
            },
            onEvent: (e) => events.push(e),
            timeoutMs: 30000,
        })
        let skip = events.find((e) => e.type === 'quota-skip') || {}
        return {
            ok: t.ok,
            errorType: t.errorType,
            tries: events.filter((e) => e.type === 'try').length,
            skipped: events.some((e) => e.type === 'quota-skip'),
            source: skip.source,
            windows: (skip.windows || []).map((w) => w.name),
            until: skip.until,
            keys: Object.keys((store.state() || {}).quota || {}),
            reads,
            launched: fs.existsSync(report),
        }
    }

    it('S1 agy:gemini-helium-high存在且唯一, kind antigravity、model gemini-helium-high(slug無4)、id=agy:+model; 除id與model外之欄位與agy:gemini-4-hydrogen-high深相等(addDirs[.]、skipPermissions:false、readOnly:true)', function() {
        let es = providers.filter((p) => p.id === HELIUM)
        let e = es[0] || {}
        assert.strict.deepEqual(
            [es.length, e.kind, e.model, e.id === `agy:${e.model}`, Object.keys(e).sort(), e.addDirs, e.skipPermissions, e.readOnly],
            [1, 'antigravity', 'gemini-helium-high', true, ['addDirs', 'id', 'kind', 'model', 'readOnly', 'skipPermissions'], ['.'], false, true],
        )
        assert.strict.deepEqual(strip(e), strip(getEntry(HY)))
    })

    it('S2 經resolveCatalogue({ pick:[agy:gemini-helium-high] })解析: 恰1條、skipped與missing皆空', function() {
        let { resolved } = resolveCatalogue({ env: {}, pick: [HELIUM] })
        assert.strict.deepEqual(
            [resolved.providers.map((p) => [p.id, p.model, p.kind]), resolved.skipped, resolved.missing],
            [[[HELIUM, 'gemini-helium-high', 'antigravity']], [], []],
        )
    })

    it('S4 agy群組次序: 3.8、Hydrogen、Argon、Neon、Carbon、Helium、Claude Sonnet、Claude Opus且相鄰(既有條目之相對次序不變)', function() {
        let ids = providers.map((p) => p.id)
        let agy = providers.filter((p) => p.kind === 'antigravity').map((p) => p.id)
        let contiguous = agy.every((id, i) => i === 0 || ids.indexOf(id) === ids.indexOf(agy[i - 1]) + 1)
        assert.strict.deepEqual([agy, contiguous], [[
            'agy:gemini-3.8-flash-high',
            HY,
            'agy:gemini-4-argon-high',
            NEON,
            'agy:gemini-4-carbon-high',
            HELIUM,
            'agy:claude-sonnet-5-5-high',
            'agy:claude-opus-5-5-high',
        ], true])
    })

    it('S1 接縫(不用替身): 經dispatchAiFallback派到假agy時, 子行程收到--model gemini-helium-high與--settings deny規則, 無--effort、無--dangerously-skip-permissions', async function() {
        let t = await dispatchAiFallback('abc', { providers: [{ ...getEntry(HELIUM), exe: fake.exe }], timeoutMs: 30000, quotaGate: false })
        let a = t.ok ? JSON.parse(t.stdout).args : []
        let i = a.indexOf('--settings')
        let im = a.indexOf('--model')
        assert.strict.deepEqual(
            [t.ok, t.providerId, a[im + 1], i >= 0 ? JSON.parse(a[i + 1]) : null, a.includes('--effort'), a.includes('--dangerously-skip-permissions')],
            [true, HELIUM, 'gemini-helium-high', { permissions: { deny: ['write_file(*)', 'command(*)'] } }, false, false],
        )
    })

    it('S3 歸組: gemini-helium(-low|medium|high|xhigh, 忽略大小寫)皆歸[Gemini Models], 非Gemini之agy模型(claude-*、gpt-oss-*)歸[Claude and GPT models]而不歸Gemini Models', function() {
        let f = subQuotaGate.agyGroupsOf
        let gemini = ['gemini-helium', 'gemini-helium-low', 'gemini-helium-medium', 'gemini-helium-high', 'gemini-helium-xhigh', 'Gemini-Helium-High']
        assert.strict.deepEqual(gemini.map((m) => f(m)), gemini.map(() => [GEMINI]))
        let others = ['claude-sonnet-5-5-high', 'claude-opus-5-5-high', 'gpt-oss-120b-medium']
        assert.strict.deepEqual(others.map((m) => f(m)), others.map(() => [GPT]))
        //對照: 與Neon、Carbon、Hydrogen同組; 非agy家族之字串不落任何群組
        assert.strict.deepEqual(['gemini-4-neon-high', 'gemini-4-carbon-high', 'gemini-4-hydrogen-high'].map((m) => f(m)), [[GEMINI], [GEMINI], [GEMINI]])
        assert.strict.deepEqual(['helium-high', 'xgemini-helium-high'].map((m) => f(m)), [null, null])
    })

    it('S3 正例: 「Gemini Models」週窗口或5小時窗口到頂時, 內建Helium條目被quotaGate擋下(quota-skip、無try、假agy未啟動), 帳鍵antigravity:Gemini Models', async function() {
        let r = []
        for (let label of ['7天(Gemini Models)', '5小時(Gemini Models)']) {
            let x = await runGate(HELIUM, [win(label, 99, iso(T0 + 2 * D), GEMINI), win('5小時(Claude and GPT models)', 1, iso(T0 + H), GPT)])
            r.push([label, x.ok, x.errorType, x.tries, x.windows, x.until, x.keys, x.launched])
        }
        assert.strict.deepEqual(r, [
            ['7天(Gemini Models)', false, 'quota', 0, ['7天(Gemini Models)'], iso(T0 + 2 * D), ['antigravity:Gemini Models'], false],
            ['5小時(Gemini Models)', false, 'quota', 0, ['5小時(Gemini Models)'], iso(T0 + 2 * D), ['antigravity:Gemini Models'], false],
        ])
    })

    it('S3 反向對照: 只有「Claude and GPT models」或舊版形狀之「Gemini 4 Argon」到頂時, Helium照常派出(假agy回聲)', async function() {
        let shapes = [
            [win('7天(Gemini Models)', 10, iso(T0 + D), GEMINI), win('5小時(Claude and GPT models)', 99, iso(T0 + H), GPT)],
            [win('7天(Gemini Models)', 10, iso(T0 + D), GEMINI), win('7天(Gemini 4 Argon)', 99, iso(T0 + 2 * D), 'Gemini 4 Argon')],
        ]
        let r = []
        for (let windows of shapes) {
            let x = await runGate(HELIUM, windows)
            r.push([x.ok, x.skipped, x.tries, x.reads, x.launched])
        }
        assert.strict.deepEqual(r, [
            [true, false, 1, 1, true],
            [true, false, 1, 1, true],
        ])
    })

    it('S3 同組: Neon因「Gemini Models」到頂入帳後, Helium直接由帳擋下(source ledger、不再查讀者、假agy未啟動)', async function() {
        let store = mkJsonStore()
        let n = await runGate(NEON, [win('7天(Gemini Models)', 99, iso(T0 + 2 * D), GEMINI)], store)
        let x = await runGate(HELIUM, [win('7天(Gemini Models)', 1, iso(T0 + 2 * D), GEMINI)], store)
        assert.strict.deepEqual(
            [n.skipped, n.keys, x.ok, x.skipped, x.source, x.reads, x.tries, x.launched],
            [true, ['antigravity:Gemini Models'], false, true, 'ledger', 0, 0, false],
        )
    })

    it('S5 文件: README第136條載明新增(條目id、slug無4、位置、欄位、歸組Gemini Models、40 → 41); 額度段列Helium; 量級感受句與目錄條數一致', function() {
        let t = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
        let item = (t.match(/^136\. .*$/m) || [''])[0]
        assert.strict.deepEqual([
            item.includes('`agy:gemini-helium-high`'),
            item.includes('slug 不帶「4」'),
            item.includes('`agy:gemini-4-carbon-high` 之後、`agy:claude-sonnet-5-5-high` 之前'),
            item.includes('`readOnly: true`'),
            item.includes('「Gemini Models」'),
            item.includes('40 → 41'),
        ], [true, true, true, true, true, true])
        let quota = t.split(/\r?\n/).find((l) => l.startsWith('| `antigravity` | `getQuotaAntigravity`')) || ''
        assert.strict.deepEqual([quota.includes('Helium'), quota.includes('「Gemini Models」')], [true, true])
        assert.ok(t.includes(scaleSentenceOf(countsOf(providers))), 'README「量級感受」句與目錄條數不一致(應為: ' + scaleSentenceOf(countsOf(providers)) + ')')
    })

    it('S5 providers.mjs條目註解載明本機實跑(da1374、agy 1.6.1、簡答、readOnly金絲雀、額度歸組)且不含本機路徑', function() {
        let s = fs.readFileSync(path.join(ROOT, 'src/providers.mjs'), 'utf8')
        let i = s.indexOf(`id: '${HELIUM}'`)
        let a = s.lastIndexOf('\n    },', i)
        let b = s.indexOf('\n    },', i)
        let seg = i >= 0 && a >= 0 && b > i ? s.slice(a, b) : ''
        assert.strict.deepEqual(
            [/da1374/.test(seg), /agy 1\.6\.1/.test(seg), /簡答/.test(seg), /readOnly金絲雀/.test(seg), /「Gemini Models」/.test(seg), /(?<![A-Za-z])[A-Za-z]:[\\/]/.test(seg)],
            [true, true, true, true, true, false],
        )
    })

})
