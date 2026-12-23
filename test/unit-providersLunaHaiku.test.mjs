import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


//規格(lh1252, 2026-12-15, 使用者指示「w-dispatch-ai內似乎沒內建gpt luna、claude haiku, 若是再補上」):
//  S1 新增codex:gpt-6-luna, 欄位比照codex:gpt-5.6-luna(唯讀沙箱、強度high、無envVar), 置codex群最前(帳本R-CODEX-1②: luna維持群組最前、新版在舊版前);
//  S2 新增claude:haiku-5.5(訂閱登入態), 欄位比照claude:opus-5.6(只開讀類工具、強度high、無envVar), 置claude群最末(2026-12-22 da1446: opus-5.5改名opus-5.6);
//  S3 既有各條之內容與相對次序不變(內容雜湊見unit-providersFreeStandingRule); API計費之兩條haiku保留;
//  S4 pick指名者展開為條目(不入missing、不入skipped), 經遞補層轉成之命令列正確。
//本檔只用假CLI(回聲argv), 不呼叫任何AI服務; 真CLI之實跑紀錄見providers.mjs各條註解。
describe('providers: codex:gpt-6-luna與claude:haiku-5.5(lh1252)', function() {

    cliGuard()

    let LUNA6 = 'codex:gpt-6-luna'
    let HAIKU = 'claude:haiku-5.5'
    let fake = null
    before(function() {
        fake = createFakeCli('fake-lh1252-entries')
    })
    after(function() {
        if (fake) {
            fake.clean()
        }
    })
    let get = (id) => providers.filter((p) => p.id === id)
    let strip = (p) => {
        let o = { ...p }
        delete o.id
        delete o.model
        return o
    }

    it('S1 codex:gpt-6-luna存在且唯一; 除id與model外之欄位與codex:gpt-5.6-luna深相等(唯讀沙箱、強度high、無envVar)', function() {
        let e = get(LUNA6)[0] || {}
        assert.strict.deepEqual([get(LUNA6).length, e.kind, e.model, e.sandbox, e.extraArgs, 'envVar' in e], [1, 'codex', 'gpt-6-luna', 'read-only', ['--config', 'model_reasoning_effort="high"'], false])
        assert.strict.deepEqual(strip(e), strip(get('codex:gpt-5.6-luna')[0]))
    })

    it('S2 claude:haiku-5.5存在且唯一; 除id與model外之欄位與claude:opus-5.6深相等(無envVar, 即訂閱登入態); API計費之兩條haiku仍在', function() {
        let e = get(HAIKU)[0] || {}
        assert.strict.deepEqual([get(HAIKU).length, e.kind, e.model, 'envVar' in e], [1, 'claude', 'claude-haiku-5-5', false])
        assert.strict.deepEqual(strip(e), strip(get('claude:opus-5.6')[0]))
        assert.strict.deepEqual(['claude-api:haiku-5.5', 'anthropic:haiku-5.5'].map((id) => get(id).map((p) => [p.model, p.envVar])), [[['claude-haiku-5-5', 'ANTHROPIC_KEYS']], [['claude-haiku-5-5', 'ANTHROPIC_KEYS']]])
    })

    it('S1、S2 位置: claude群為sonnet、opus-5.6、haiku-5.5、fable-5.2, 緊接codex群為gpt-6-luna、gpt-5.6-luna、gpt-6.2-sol、gpt-6.1-terra、gpt-6.1-sol', function() {
        let ids = providers.map((p) => p.id)
        let i = ids.indexOf('claude:sonnet')
        assert.strict.deepEqual(ids.slice(i, i + 10), [
            'claude:sonnet',
            'claude:opus-5.6',
            HAIKU,
            'claude:fable-5.2',
            LUNA6,
            'codex:gpt-5.6-luna',
            'codex:gpt-6.2-sol',
            'codex:gpt-6.1-terra',
            'codex:gpt-6.1-sol',
            'typesafe:jev-latest',
        ])
    })

    it('S4 無任何金鑰變數時pick兩條皆展開(依pick順序), missing與skipped為空', function() {
        let t = resolveProviders(providers, { env: {}, pick: [HAIKU, LUNA6] })
        assert.strict.deepEqual([t.providers.map((p) => p.id), t.missing, t.skipped], [[HAIKU, LUNA6], [], []])
    })

    it('S4 經遞補層送到(假)CLI之命令列: gpt-6-luna帶唯讀沙箱與強度high; haiku帶--model claude-haiku-5-5、只開讀類工具、--effort high', async function() {
        let run = async (id, kind) => {
            let { providers: ps } = resolveProviders(providers, { env: {}, pick: [id], exes: { [kind]: fake.exe } })
            let t = await dispatchAiFallback('abc', { providers: ps, quotaGate: false })
            return [t.ok, t.providerId, t.ok ? JSON.parse(t.stdout).args : []]
        }
        assert.strict.deepEqual(await run(LUNA6, 'codex'), [true, LUNA6, ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '-m', 'gpt-6-luna', '--config', 'model_reasoning_effort="high"']])
        let [ok, pid, args] = await run(HAIKU, 'claude')
        let after = (k) => args[args.indexOf(k) + 1]
        assert.strict.deepEqual([ok, pid, after('--model'), after('--tools'), after('--effort')], [true, HAIKU, 'claude-haiku-5-5', 'Read,Glob,Grep', 'high'])
    })

    it('文件: README行為變更第132條載明兩條新增、位置、遞補鏈改變與39 → 41條', function() {
        let t = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8')
        let r = [
            t.includes('132. ①**新增內建條目 `claude:haiku-5.5`**'),
            t.includes('②**新增內建條目 `codex:gpt-6-luna`**'),
            t.includes('codex 群之第一條由 `codex:gpt-5.6-luna` 改為 `codex:gpt-6-luna`'),
            t.includes('內建 providers 39 → 41 條'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

})
