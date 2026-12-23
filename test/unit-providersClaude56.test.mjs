import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import crypto from 'crypto'
import providersAll from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'

netGuard()


// unit-providersClaude56.test.mjs — 內建Claude條目升為Opus 5.6／Sonnet 5.6(2026-12-22 da1446)
//
// 規格來源: da1446任務書(主控2026-12-22)與帳本R-ANTHROPIC-3(sgud/rule/rulebook_anthropic.md):
//   官方2026-12-21發布Claude Opus 5.6、Sonnet 5.6(API id claude-opus-5-6、claude-sonnet-5-6, 無日期尾碼);
//   內建條目改名並換型號、不留舊名(自有套件不做舊版相容), 條目之次序、防寫白名單、--effort high、envVar等其餘欄位不變;
//   claude:sonnet(別名條目)之id與model不變; haiku三條與agy:claude-*-5-5-high不動(agy 1.6.1型錄尚無5.6)。


let readonly = ['--tools', 'Read,Glob,Grep', '--strict-mcp-config']
let effort = ['--effort', 'high']
let cli = [...readonly, ...effort]

//五個新條目之完整內容(逐欄; 多或少一欄即紅)
let NEW = {
    'claude:opus-5.6': { id: 'claude:opus-5.6', model: 'claude-opus-5-6', kind: 'claude', extraArgs: cli },
    'claude-api:opus-5.6': { id: 'claude-api:opus-5.6', model: 'claude-opus-5-6', kind: 'claude', envVar: 'ANTHROPIC_KEYS', extraArgs: cli },
    'claude-api:sonnet-5.6': { id: 'claude-api:sonnet-5.6', model: 'claude-sonnet-5-6', kind: 'claude', envVar: 'ANTHROPIC_KEYS', extraArgs: cli },
    'anthropic:opus-5.6': { id: 'anthropic:opus-5.6', model: 'claude-opus-5-6', kind: 'api-anthropic', envVar: 'ANTHROPIC_KEYS', effort: 'high' },
    'anthropic:sonnet-5.6': { id: 'anthropic:sonnet-5.6', model: 'claude-sonnet-5-6', kind: 'api-anthropic', envVar: 'ANTHROPIC_KEYS', effort: 'high' },
}

//舊id → 新id(改名對照; 舊id一律不存在)
let RENAMED = {
    'claude:opus-5.5': 'claude:opus-5.6',
    'claude-api:opus-5.5': 'claude-api:opus-5.6',
    'claude-api:sonnet-5.5': 'claude-api:sonnet-5.6',
    'anthropic:opus-5.5': 'anthropic:opus-5.6',
    'anthropic:sonnet-5.5': 'anthropic:sonnet-5.6',
}

//改名前條目之canonical JSON sha256前12碼(1.0.166之目錄; 亦載於unit-providersFreeStandingRule改版前之HASH33表)
let HASH_BEFORE = {
    'claude:opus-5.5': 'b1902bc89e3f',
    'claude-api:opus-5.5': '7f56890cfb25',
    'claude-api:sonnet-5.5': 'a6392cd0d6c1',
    'anthropic:opus-5.5': '32fc8018f077',
    'anthropic:sonnet-5.5': '15ca3b7f86e9',
}

let canon = (v) => {
    if (Array.isArray(v)) {
        return v.map(canon)
    }
    if (v && typeof v === 'object') {
        let o = {}
        for (let k of Object.keys(v).sort()) {
            o[k] = canon(v[k])
        }
        return o
    }
    return v
}
let hashOf = (p) => crypto.createHash('sha256').update(JSON.stringify(canon(p))).digest('hex').slice(0, 12)
let ids = providersAll.map((p) => p.id)
let byId = (id) => providersAll.find((p) => p.id === id)


describe('內建Claude條目: Opus 5.6／Sonnet 5.6(2026-12-22 da1446)', function() {

    it('五個新id各一條且內容逐欄相符', function() {
        let got = Object.keys(NEW).map((id) => providersAll.filter((p) => p.id === id))
        assert.strict.deepEqual(got, Object.values(NEW).map((p) => [p]))
    })

    it('五個舊id不存在; 非agy之條目沒有任何claude-opus-5-5／claude-sonnet-5-5型號(agy兩條保留5-5-high)', function() {
        assert.strict.deepEqual(Object.keys(RENAMED).filter((id) => ids.includes(id)), [])
        let old = providersAll.filter((p) => /claude-(?:opus|sonnet)-5-5/.test(p.model)).map((p) => [p.id, p.model])
        assert.strict.deepEqual(old, [
            ['agy:claude-sonnet-5-5-high', 'claude-sonnet-5-5-high'],
            ['agy:claude-opus-5-5-high', 'claude-opus-5-5-high'],
        ])
    })

    it('只改了id與model: 把新id與型號換回舊值後, 逐條雜湊與改名前之目錄相同(其餘欄位未動)', function() {
        let got = Object.entries(RENAMED).map(([oldId, newId]) => {
            let p = byId(newId)
            return [oldId, hashOf({ ...p, id: oldId, model: p.model.replace(/-5-6$/, '-5-5') })]
        })
        assert.strict.deepEqual(got, Object.entries(HASH_BEFORE))
    })

    it('次序不變: claude群為sonnet → opus-5.6 → haiku-5.5(其後接2026-12-23 da1472新增之fable-5.2); 目錄末八條依序為claude-api四條與anthropic四條(各為opus → sonnet → haiku → fable); 目錄共42條', function() {
        assert.strict.deepEqual(
            [ids.filter((i) => i.startsWith('claude:')), ids.slice(-8), ids.length],
            [
                ['claude:sonnet', 'claude:opus-5.6', 'claude:haiku-5.5', 'claude:fable-5.2'],
                ['claude-api:opus-5.6', 'claude-api:sonnet-5.6', 'claude-api:haiku-5.5', 'claude-api:fable-5.2', 'anthropic:opus-5.6', 'anthropic:sonnet-5.6', 'anthropic:haiku-5.5', 'anthropic:fable-5.2'],
                42,
            ],
        )
    })

    it('claude:sonnet(別名條目)之id與model不變, haiku三條不動', function() {
        assert.strict.deepEqual(
            ['claude:sonnet', 'claude:haiku-5.5', 'claude-api:haiku-5.5', 'anthropic:haiku-5.5'].map((i) => [i, byId(i)?.model]),
            [['claude:sonnet', 'sonnet'], ['claude:haiku-5.5', 'claude-haiku-5-5'], ['claude-api:haiku-5.5', 'claude-haiku-5-5'], ['anthropic:haiku-5.5', 'claude-haiku-5-5']],
        )
    })

    it('pick舊id: 不throw, 舊id列入missing、不入providers, 與其他查無之id同樣處理; 新id可取(resolveProviders與resolveCatalogue)', function() {
        let env = { ANTHROPIC_KEYS: 'sk-ant-api03-PICK-TEST-0000' }
        let olds = Object.keys(RENAMED)
        let news = Object.values(RENAMED)
        for (let r of [
            resolveProviders(providersAll, { env, pick: [...olds, ...news] }),
            resolveCatalogue({ env, pick: [...olds, ...news] }).resolved,
        ]) {
            assert.strict.deepEqual(r.missing, olds)
            assert.strict.deepEqual(r.providers.map((p) => p.id), news)
            assert.strict.deepEqual(r.skipped, [])
        }
    })

})
