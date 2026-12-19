import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import * as subQuotaGate from '../src/subQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import { readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


//規格(主控任務20261130113736之da762b, 主控裁示第5項; 使用者2026-11-30把B類外審之遞補鏈改為codex gpt-6.2-sol(effort max)→agy gemini-4-neon-high→agy claude-opus-5-5-high→agy gemini-4-hydrogen-high):
//  S1 新增內建條目codex:gpt-6.2-sol, 欄位比照codex:gpt-6.1-sol(唯讀檔位sandbox:'read-only'、統一強度CODEX_EFFORT=high); 使用端以patch把強度覆寫為max時唯讀檔位不受影響;
//  S2 新增內建條目agy:gemini-4-neon-high、agy:gemini-4-carbon-high, 欄位比照agy:gemini-4-hydrogen-high(addDirs['.']、skipPermissions:false、readOnly:true);
//  S3 條目次序: 新條目插在同家族既有條目旁, 不改既有條目之相對次序——codex:gpt-6.2-sol為新首選(B類外審遞補鏈之首位),
//     依帳本R-CODEX-1②「新首選排在舊首選之前、luna維持群組最前」排在codex:gpt-5.6-luna之後、codex:gpt-6.1-terra(舊首選)之前;
//     agy:gemini-4-neon-high、agy:gemini-4-carbon-high依序緊接agy:gemini-4-argon-high之後(Gemini系之末、agy Claude兩條之前);
//  S4 codex:gpt-6.1-sol、gpt-6.1-terra、gpt-5.6-luna之去留以`codex debug models`實查: 2026-11-30 codex-cli 0.171.0之型錄三者皆列 → 保留(條目逐欄不變);
//  S5 額度群組: 依agy 1.5.20之`/usage`, Neon、Carbon屬「Gemini Models」(無舊版獨立群組)——agyGroupsOf對兩者回['Gemini Models'];
//     「Gemini Models」任一視窗到頂(≥95)時兩條目被quotaGate擋下(quota-skip、不呼叫轉接器), 他群組到頂不擋(反向對照),
//     舊版形狀之「Gemini 4 Argon」群組到頂亦不擋(Neon、Carbon不屬該群組);
//  S6 內建條目總數38 → 41(codex 3 → 4、antigravity 5 → 7); 其餘條目之id、內容與相對順序不變。
//本檔全程只用假CLI(test/tools/fakeCliForTest.mjs, 回聲argv)與注入之額度讀者, 不呼叫任何AI服務; 真CLI之實跑紀錄見providers.mjs各條目註解與sgud/state/state.md。

let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let SOL62 = 'codex:gpt-6.2-sol'
let SOL61 = 'codex:gpt-6.1-sol'
let TERRA = 'codex:gpt-6.1-terra'
let LUNA = 'codex:gpt-5.6-luna'
let NEON = 'agy:gemini-4-neon-high'
let CARBON = 'agy:gemini-4-carbon-high'
let HY = 'agy:gemini-4-hydrogen-high'
let ARGON = 'agy:gemini-4-argon-high'
let T0 = Date.parse('2026-11-30T04:00:00.000Z')
let H = 3600000
let D = 86400000
let iso = (ms) => new Date(ms).toISOString()

//win, 組統一窗口(toQuotaWindow之輸出形狀; 同unit-quotaGateSubscription)
let win = (label, usedPercent, resetAt, scope = '') => ({
    key: label,
    label,
    windowSeconds: null,
    usedPercent,
    remainingPercent: typeof usedPercent === 'number' ? 100 - usedPercent : null,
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
let getEntries = (id) => providers.filter((p) => p.id === id)


describe('providers: 新增codex:gpt-6.2-sol與agy:gemini-4-neon-high／gemini-4-carbon-high(da762b)', function() {

    cliGuard()

    let fake = null
    before(function() {
        fake = createFakeCli('fake-da762b-entries')
    })
    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    it('S1 codex:gpt-6.2-sol存在且唯一, kind codex、model gpt-6.2-sol; 除id與model外之欄位與codex:gpt-6.1-sol深相等(唯讀檔位、強度high、無envVar)', function() {
        let es = getEntries(SOL62)
        let e = es[0] || {}
        assert.strict.deepEqual([es.length, e.kind, e.model, e.sandbox, e.envVar, e.extraArgs], [1, 'codex', 'gpt-6.2-sol', 'read-only', undefined, ['--config', 'model_reasoning_effort="high"']])
        let s61 = getEntries(SOL61)[0]
        assert.strict.deepEqual([!!s61, strip(e)], [true, strip(s61)])
    })

    it('S1 經resolveProviders＋dispatchAiFallback送到(假)codex之argv: 條目原樣為high; patch把強度覆寫為max(B類外審用法)時-m與--sandbox read-only不變', async function() {
        let run = async (patch) => {
            let { providers: ps, missing } = resolveProviders(providers, { env: {}, pick: [SOL62], exes: { codex: fake.exe }, ...(patch ? { patch: { [SOL62]: patch } } : {}) })
            let t = await dispatchAiFallback('abc', { providers: ps, quotaGate: false })
            return [missing, t.ok, t.providerId, t.ok ? JSON.parse(t.stdout).args : null]
        }
        let base = ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-m', 'gpt-6.2-sol']
        assert.strict.deepEqual(await run(null), [[], true, SOL62, [...base, '--config', 'model_reasoning_effort="high"']])
        assert.strict.deepEqual(await run({ extraArgs: ['--config', 'model_reasoning_effort="max"'] }), [[], true, SOL62, [...base, '--config', 'model_reasoning_effort="max"']])
    })

    it('S2 agy:gemini-4-neon-high、agy:gemini-4-carbon-high存在且唯一; 除id與model外之欄位與agy:gemini-4-hydrogen-high深相等(addDirs[.]、skipPermissions:false、readOnly:true)', function() {
        let hy = getEntries(HY)[0]
        let r = [NEON, CARBON].map((id) => {
            let es = getEntries(id)
            let e = es[0] || {}
            return [es.length, e.kind, e.model, e.id === `agy:${e.model}`, Object.keys(e).sort(), strip(e)]
        })
        let keys = ['addDirs', 'id', 'kind', 'model', 'readOnly', 'skipPermissions']
        assert.strict.deepEqual(r, [
            [1, 'antigravity', 'gemini-4-neon-high', true, keys, strip(hy)],
            [1, 'antigravity', 'gemini-4-carbon-high', true, keys, strip(hy)],
        ])
        assert.strict.deepEqual([hy.readOnly, hy.skipPermissions, hy.addDirs], [true, false, ['.']])
    })

    it('S2 接縫(不用替身): 兩條內建agy條目經dispatchAiFallback派到假agy時, 子行程收到--model <slug>、--settings deny規則、無--dangerously-skip-permissions', async function() {
        let r = []
        for (let id of [NEON, CARBON]) {
            let p = providers.find((x) => x.id === id)
            let t = await dispatchAiFallback('abc', { providers: [{ ...p, exe: fake.exe }], timeoutMs: 30000, quotaGate: false })
            let a = t.ok ? JSON.parse(t.stdout).args : []
            let i = a.indexOf('--settings')
            let im = a.indexOf('--model')
            r.push([id, t.ok, a.includes('--dangerously-skip-permissions'), im >= 0 ? a[im + 1] : null, i >= 0 ? JSON.parse(a[i + 1]) : null])
        }
        let DENY = { permissions: { deny: ['write_file(*)', 'command(*)'] } }
        assert.strict.deepEqual(r, [
            [NEON, true, false, 'gemini-4-neon-high', DENY],
            [CARBON, true, false, 'gemini-4-carbon-high', DENY],
        ])
    })

    it('S3 條目次序: codex群組為gpt-6-luna(2026-12-15 lh1252新增)、5.6-luna、6.2-sol、terra、6.1-sol且相鄰; agy群組為3.8、Hydrogen、Argon、Neon、Carbon、Helium(2026-12-19 da1374新增)、Claude Sonnet、Claude Opus且相鄰', function() {
        let ids = providers.map((p) => p.id)
        let codex = providers.filter((p) => p.kind === 'codex').map((p) => p.id)
        let agy = providers.filter((p) => p.kind === 'antigravity').map((p) => p.id)
        let contiguous = (arr) => arr.every((id, i) => i === 0 || ids.indexOf(id) === ids.indexOf(arr[i - 1]) + 1)
        assert.strict.deepEqual([codex, contiguous(codex)], [['codex:gpt-6-luna', LUNA, SOL62, TERRA, SOL61], true])
        assert.strict.deepEqual([agy, contiguous(agy)], [[
            'agy:gemini-3.8-flash-high',
            HY,
            ARGON,
            NEON,
            CARBON,
            'agy:gemini-helium-high',
            'agy:claude-sonnet-5-5-high',
            'agy:claude-opus-5-5-high',
        ], true])
    })

    it('S3 群組(id前綴)順序不變: oc→ocgo→agy→claude→codex→typesafe→zen→agnes→claude-api→anthropic, 各群組各成一段', function() {
        let prefixes = providers.map((p) => p.id.split(':')[0])
        let runs = prefixes.filter((x, i) => i === 0 || x !== prefixes[i - 1])
        assert.strict.deepEqual([runs, new Set(runs).size === runs.length], [['oc', 'ocgo', 'agy', 'claude', 'codex', 'typesafe', 'zen', 'agnes', 'claude-api', 'anthropic'], true])
    })

    it('S4 codex舊條目保留(codex-cli 0.171.0型錄仍列): gpt-6.1-sol、gpt-6.1-terra、gpt-5.6-luna各一條、model不變', function() {
        let r = [SOL61, TERRA, LUNA].map((id) => [getEntries(id).length, (getEntries(id)[0] || {}).model])
        assert.strict.deepEqual(r, [[1, 'gpt-6.1-sol'], [1, 'gpt-6.1-terra'], [1, 'gpt-5.6-luna']])
    })

    it('S5 agyGroupsOf: gemini-4-neon-high、gemini-4-carbon-high皆回[Gemini Models](無獨立群組); Argon仍為[Gemini 4 Argon, Gemini Models]', function() {
        let f = subQuotaGate.agyGroupsOf
        assert.strict.deepEqual(typeof f, 'function')
        assert.strict.deepEqual([f('gemini-4-neon-high'), f('gemini-4-carbon-high'), f('gemini-4-argon-high')], [['Gemini Models'], ['Gemini Models'], ['Gemini 4 Argon', 'Gemini Models']])
    })

    it('S5 正例: agy 1.5.20形狀下「Gemini Models」視窗到頂時, 內建Neon、Carbon條目被quotaGate擋下(quota-skip、無try、假agy未被啟動), 帳鍵為antigravity:Gemini Models', async function() {
        let r = []
        for (let id of [NEON, CARBON]) {
            let p = providers.find((x) => x.id === id)
            let events = []
            let store = mkJsonStore()
            let before = fake.lastReport()
            let t = await dispatchAiFallback('abc', {
                providers: [{ ...p, exe: fake.exe }],
                store,
                quotaGate: { state: createQuotaGateState(), now: () => T0, readers: { antigravity: async () => okQuota([win('7天(Gemini Models)', 99, iso(T0 + 2 * D), 'Gemini Models'), win('5小時(Claude and GPT models)', 1, iso(T0 + H), 'Claude and GPT models')]) } },
                onEvent: (e) => events.push(e),
                timeoutMs: 30000,
            })
            let skip = events.find((e) => e.type === 'quota-skip') || {}
            r.push([
                id,
                t.ok,
                t.errorType,
                events.filter((e) => e.type === 'try').length,
                (skip.windows || []).map((w) => w.name),
                skip.until,
                Object.keys((store.state() || {}).quota || {}),
                JSON.stringify(fake.lastReport()) === JSON.stringify(before), //假agy未被啟動(最近一次報告未變)
            ])
        }
        assert.strict.deepEqual(r, [
            [NEON, false, 'quota', 0, ['7天(Gemini Models)'], iso(T0 + 2 * D), ['antigravity:Gemini Models'], true],
            [CARBON, false, 'quota', 0, ['7天(Gemini Models)'], iso(T0 + 2 * D), ['antigravity:Gemini Models'], true],
        ])
    })

    it('S5 反向對照: 「Gemini Models」未到頂而「Claude and GPT models」或舊版形狀之「Gemini 4 Argon」到頂時, Neon、Carbon照常派出(假agy回聲)', async function() {
        let shapes = [
            [win('7天(Gemini Models)', 10, iso(T0 + D), 'Gemini Models'), win('5小時(Claude and GPT models)', 99, iso(T0 + H), 'Claude and GPT models')],
            [win('7天(Gemini Models)', 10, iso(T0 + D), 'Gemini Models'), win('7天(Gemini 4 Argon)', 99, iso(T0 + 2 * D), 'Gemini 4 Argon')],
        ]
        let r = []
        for (let windows of shapes) {
            for (let id of [NEON, CARBON]) {
                let p = providers.find((x) => x.id === id)
                let events = []
                let t = await dispatchAiFallback('abc', {
                    providers: [{ ...p, exe: fake.exe }],
                    store: mkJsonStore(),
                    quotaGate: { state: createQuotaGateState(), now: () => T0, readers: { antigravity: async () => okQuota(windows) } },
                    onEvent: (e) => events.push(e),
                    timeoutMs: 30000,
                })
                r.push([id, t.ok, events.some((e) => e.type === 'quota-skip'), events.filter((e) => e.type === 'try').length])
            }
        }
        assert.strict.deepEqual(r, [
            [NEON, true, false, 1],
            [CARBON, true, false, 1],
            [NEON, true, false, 1],
            [CARBON, true, false, 1],
        ])
    })

    it('S6 內建條目總數＝README量級感受所載(id唯一; 2026-11-30 da762c另增ocgo:兩條: 41 → 43; 2026-12-01 dai799該兩條因上游下架移除: 43 → 41; 2026-12-02 dai807兩條beam-free因上游下架移除: 41 → 39; 2026-12-10 dai1063下架oc:opencode/flint-40b-free: 39 → 38, 自此總數不逐輪硬寫; 2026-12-19 da1374新增agy:gemini-helium-high: antigravity 7 → 8); codex 5條、antigravity 8條', function() {
        let ids = providers.map((p) => p.id)
        let byKind = (k) => providers.filter((p) => p.kind === k).length
        let t = readmeTotals()
        assert.strict.deepEqual([ids.length, new Set(ids).size, byKind('codex'), byKind('antigravity')], [t.total, t.total, 5, 8])
    })

    it('文件: README行為變更紀錄載明三條新增(位置、欄位、強度覆寫為max、群組Gemini Models、38 → 41)、codex舊條目保留之依據、gpt-6.2-astra不收; 已驗證版本表codex／agy列不再寫「未收」', function() {
        let t = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
        let r = [
            t.includes('104. ④**新增內建條目 `codex:gpt-6.2-sol`、`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`**'),
            t.includes('`codex:gpt-6.2-sol` 排在 `codex:gpt-5.6-luna` 之後、`codex:gpt-6.1-terra` 之前'),
            t.includes('`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high` 依序緊接 `agy:gemini-4-argon-high` 之後'),
            t.includes('內建 providers 38 → 41 條'),
            t.includes('`gpt-6.2-astra` 不收'),
            t.includes('`gpt-6.1-sol`、`gpt-6.1-terra`、`gpt-5.6-luna` 仍在型錄而保留'),
            t.includes('另新增 `gpt-6.2-sol`、`gpt-6.2-astra`，未收'),
            t.includes('另新增 Gemini 4 Neon、Carbon，未收'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, false, false])
    })

    it('文件: providers.mjs三條新條目之註解載明實跑紀錄(真CLI最小實跑回OK; agy兩條readOnly金絲雀未落地; codex之--json事件解析與max覆寫)', function() {
        let s = fs.readFileSync(path.join(ROOT, 'src/providers.mjs'), 'utf8')
        let seg = (id) => {
            let i = s.indexOf(`id: '${id}'`)
            let j = s.indexOf('\n    },', i)
            return i >= 0 && j > i ? s.slice(Math.max(0, s.lastIndexOf('\n    {', i) - 1500), j) : ''
        }
        let r = [
            /da762b/.test(seg(SOL62)) && /--json/.test(seg(SOL62)) && /max/.test(seg(SOL62)),
            /da762b/.test(seg(NEON)) && /readOnly金絲雀/.test(seg(NEON)),
            /da762b/.test(seg(CARBON)) && /readOnly金絲雀/.test(seg(CARBON)),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

})
