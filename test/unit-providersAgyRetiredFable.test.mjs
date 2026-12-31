import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import providersAll from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import * as subQuotaGate from '../src/subQuotaGate.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersAgyRetiredFable.test.mjs — 內建型錄: 移除已自Antigravity下架之兩條agy條目、補收Claude Fable 5.2(2026-12-23 da1472)
//
// 規格來源: da1472任務書〈丁〉①②(主控2026-12-23, 第1472項)與帳本R-AGY-1、R-ANTHROPIC-3:
//   P1 agy:gemini-3.8-flash-high、agy:gemini-4-argon-high不在目錄; 使用端仍指名時照「未知條目」之現行規則(pick列入missing、patch無作用、不拋錯);
//   P2 仍要使用者以extraProviders自帶同形條目, 可解析, 額度群組之對應規則不動;
//   P3 Fable 5.2三條(訂閱CLI、API金鑰CLI、API金鑰REST)之內容逐欄比照同群opus條目, 各為其群之最末, 其餘條目之相對次序不變;
//   P4 條數42(agy 6、claude 4、claude-api 4、anthropic 4; 未設OPENCODE_GO_KEYS者37), README「量級感受」句一致; 2026-12-24移除subq-savant-1.4-free兩條後為40、未設者36(見unit-providersSubqFreeRemoved);
//   P5 README與providers.mjs檔頭載明移除、補收、條數、訂閱登入可用與「使用此型號須允許30天資料保留」。


let GONE = ['agy:gemini-3.8-flash-high', 'agy:gemini-4-argon-high']
let FABLE = ['claude:fable-5.2', 'claude-api:fable-5.2', 'anthropic:fable-5.2']
let cli = { readOnly: true, effort: 'high', extraArgs: [] } //CLI條目之防寫與強度欄位(2026-12-24起為獨立欄位)
let env = { OPENCODE_KEYS: 'x1', OPENCODE_GO_KEYS: 'x2', AGNES_KEYS: 'x3', TYPESAFE_KEYS: 'x4', ANTHROPIC_KEYS: 'sk-ant-api03-T' }
let ids = providersAll.map((p) => p.id)
let read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')


describe('內建型錄: 移除已下架之agy兩條、補收Fable 5.2(2026-12-23 da1472)', function() {
    cliGuard()

    it('P1 兩條已下架之id與其型號皆不在目錄; 全取之結果亦無', function() {
        let all = resolveProviders(providersAll, { env })
        assert.strict.deepEqual(
            [
                ids.filter((id) => GONE.includes(id)),
                providersAll.filter((p) => p.kind === 'antigravity' && /gemini-3\.8-flash|gemini-4-argon/.test(p.model)).length,
                all.providers.filter((p) => GONE.includes(p.id)).length,
                all.providers.length,
            ],
            [[], 0, 0, 41], //2026-12-31新增oc:opencode/crux-alpha-free: 40 → 41; 2026-12-24移除subq-savant-1.4-free兩條: 42 → 40
        )
    })

    it('P1 仍指名舊id: pick列入missing而不拋錯, 其餘指名照常; patch指名者無作用(resolveProviders與resolveCatalogue同)', function() {
        let keep = 'agy:gemini-4-hydrogen-high'
        let patch = Object.fromEntries(GONE.map((id) => [id, { timeoutMs: 1234 }]))
        for (let r of [
            resolveProviders(providersAll, { env, pick: [...GONE, keep], patch }),
            resolveCatalogue({ env, pick: [...GONE, keep], patch }).resolved,
        ]) {
            assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [GONE, [keep], []])
        }
        let all = resolveProviders(providersAll, { env, patch })
        assert.strict.deepEqual([all.providers.length, JSON.stringify(all.providers).includes('1234')], [41, false]) //2026-12-31: 40 → 41; 2026-12-24: 42 → 40
    })

    it('P2 自帶(extraProviders)同形條目仍可用; 額度群組之對應規則不動(argon: 專屬群組後備Gemini Models, 3.8: Gemini Models)', function() {
        let own = { id: 'agy:gemini-4-argon-high', model: 'gemini-4-argon-high', kind: 'antigravity', addDirs: ['.'], skipPermissions: false, readOnly: true }
        let { resolved } = resolveCatalogue({ env, extraProviders: [own], pick: [own.id] })
        assert.strict.deepEqual([resolved.providers, resolved.missing], [[own], []])
        assert.strict.deepEqual(
            [subQuotaGate.agyGroupsOf('gemini-4-argon-high'), subQuotaGate.agyGroupsOf('gemini-3.8-flash-high')],
            [['Gemini 4 Argon', 'Gemini Models'], ['Gemini Models']],
        )
    })

    it('P3 Fable 5.2三條各恰一條且逐欄相符', function() {
        assert.strict.deepEqual(FABLE.map((id) => providersAll.filter((p) => p.id === id)), [
            [{ id: 'claude:fable-5.2', model: 'claude-fable-5-2', kind: 'claude', ...cli }],
            [{ id: 'claude-api:fable-5.2', model: 'claude-fable-5-2', kind: 'claude', envVar: 'ANTHROPIC_KEYS', ...cli }],
            [{ id: 'anthropic:fable-5.2', model: 'claude-fable-5-2', kind: 'api-anthropic', envVar: 'ANTHROPIC_KEYS', effort: 'high' }],
        ])
    })

    it('P3 位置: 三條各為其群之最末, 目錄最末條為anthropic:fable-5.2; 去掉三條後其餘Claude條目之相對次序同1.0.169', function() {
        let group = (prefix) => ids.filter((id) => id.startsWith(prefix))
        assert.strict.deepEqual(
            [group('claude:'), group('claude-api:'), group('anthropic:'), ids[ids.length - 1]],
            [
                ['claude:sonnet', 'claude:opus-5.6', 'claude:haiku-5.5', 'claude:fable-5.2'],
                ['claude-api:opus-5.6', 'claude-api:sonnet-5.6', 'claude-api:haiku-5.5', 'claude-api:fable-5.2'],
                ['anthropic:opus-5.6', 'anthropic:sonnet-5.6', 'anthropic:haiku-5.5', 'anthropic:fable-5.2'],
                'anthropic:fable-5.2',
            ],
        )
    })

    it('P3 缺ANTHROPIC_KEYS時API計費之兩條列入skipped, 訂閱條目不受影響', function() {
        let r = resolveProviders(providersAll, { env: {}, pick: FABLE })
        assert.strict.deepEqual(
            [r.providers.map((p) => p.id), r.skipped.map((s) => [s.id, s.envVar]), r.missing],
            [['claude:fable-5.2'], [['claude-api:fable-5.2', 'ANTHROPIC_KEYS'], ['anthropic:fable-5.2', 'ANTHROPIC_KEYS']], []],
        )
    })

    it('P4 條數: 共41條(agy 6、claude 4、claude-api 4、anthropic 4), 未設OPENCODE_GO_KEYS者37(2026-12-31新增crux-alpha-free前為40、36; 2026-12-24移除subq-savant-1.4-free兩條前為42、37); README「量級感受」句與目錄一致', function() {
        let n = (prefix) => ids.filter((id) => id.startsWith(prefix)).length
        let c = countsOf(providersAll)
        assert.strict.deepEqual(
            [[c.total, c.go, c.noGo], new Set(ids).size, ['agy:', 'claude:', 'claude-api:', 'anthropic:'].map(n), readmeTotals()],
            [[41, 4, 37], 41, [6, 4, 4, 4], { total: 41, go: 4, noGo: 37 }],
        )
        assert.ok(read('README.md').includes(scaleSentenceOf(c)), 'README「量級感受」句應為: ' + scaleSentenceOf(c))
    })

    it('P5 文件: README改版須知載明兩條移除(pick列入missing、patch無作用、extraProviders自帶)、Fable三條(30天資料保留、訂閱登入可用)與41 → 42; providers.mjs檔頭有同日紀錄', function() {
        let item = read('README.md').split(/\r?\n/).filter((l) => l.includes('**移除內建條目 `agy:gemini-3.8-flash-high`、`agy:gemini-4-argon-high`**') || l.includes('**新增內建條目 `claude:fable-5.2`、`claude-api:fable-5.2`、`anthropic:fable-5.2`**'))
        assert.strictEqual(item.length, 2)
        let [gone, fable] = item
        assert.strict.deepEqual(
            [gone.includes('`missing`'), gone.includes('`patch`'), gone.includes('`extraProviders`'), fable.includes('使用此型號須允許 30 天資料保留'), fable.includes('訂閱登入（`claude:`）可用'), /未(實測|驗證)/.test(fable), fable.includes('41 → 42')],
            [true, true, true, true, true, false, true],
        )
        let src = read('src/providers.mjs')
        let a = src.indexOf('2026-12-23 da1472之agy下架與Claude補收')
        let blk = src.slice(a, src.indexOf('【使用方式】', a))
        assert.strict.deepEqual([a > 0, blk.includes('內建providers 41 → 42條'), blk.includes('訂閱登入態(claude:)可用'), blk.includes('使用此型號須允許30天資料保留')], [true, true, true, true])
    })

})
