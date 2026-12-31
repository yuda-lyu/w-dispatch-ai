import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersSubqFreeRemoved.test.mjs — 內建型錄: 移除上游已下架之subq-savant-1.4-free兩條(2026-12-24)
//
// 規格來源: 帳本R-OCFREE-2①(rulebook_opencodefree.md)與R-OCGO-1⑩(rulebook_opencodego.md)之2026-12-24下架紀錄; 起因為每日連網守門(當日opencode models清單與官方Go型錄皆已無此款):
//   S1 oc:opencode/subq-savant-1.4-free與ocgo:opencode-go/subq-savant-1.4-free不在目錄, 亦無其他條目之id或model含subq-savant;
//   S2 使用端仍指名時照「未知條目」之現行規則: pick列入missing(缺Go金鑰時亦非skipped)、patch無作用、不拋錯;
//   S3 其餘40條之id與相對順序不變;
//   S4 條數40(oc:opencode/* 9、ocgo: 4、未設OPENCODE_GO_KEYS者36; 2026-12-31新增crux-alpha-free後為41、10、4、37), README「量級感受」句與resolveProviders之JSDoc一致;
//   S5 文件: providers.mjs檔頭有同日紀錄(依據、未驗之項、處置、條數、原條目欄位)與原位置之移除註記; README有改版須知、OpenCode Go段與模型表不再列此款;
//   S6 帳本與現況: 兩份帳本各有同日下架紀錄, 第二條件未驗者列於待補驗清單(帳本與現況兩處同列), 盤點指令之站點全集為4。


let GONE = ['oc:opencode/subq-savant-1.4-free', 'ocgo:opencode-go/subq-savant-1.4-free']
let KEEP = ['oc:opencode/flint-v1.1-free', 'ocgo:opencode-go/beam-contributor']
let CRUX = 'oc:opencode/crux-alpha-free' //2026-12-31新增
let ids = providers.map((p) => p.id)
let read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

//移除前之全部條目id(依目錄順序, 42條)
let IDS_BEFORE = [
    'oc:agnes-ai/agnes-3.0-flash',
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    'oc:opencode/muse-ember-1.1-free',
    'oc:opencode/subq-savant-1.4-free',
    'oc:opencode/flint-v1.1-free',
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    'ocgo:opencode-go/subq-savant-1.4-free',
    'ocgo:opencode-go/beam-contributor',
]


describe('內建型錄: 移除上游已下架之subq-savant-1.4-free兩條(2026-12-24)', function() {
    cliGuard()

    it('S1 兩條之id與model皆不在目錄, 亦無其他條目含subq-savant', function() {
        assert.deepEqual(
            [ids.filter((id) => GONE.includes(id)), providers.filter((p) => /subq-savant/.test(`${p.id} ${p.model || ''}`)).map((p) => p.id)],
            [[], []],
        )
    })

    it('S2 仍指名舊id: pick列入missing而不拋錯, 其餘指名照常(resolveProviders與resolveCatalogue同)', function() {
        for (let r of [
            resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_t1' }, pick: [...GONE, ...KEEP] }),
            resolveCatalogue({ env: { OPENCODE_GO_KEYS: 'oc_sk_t1' }, pick: [...GONE, ...KEEP] }).resolved,
        ]) {
            assert.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [GONE, KEEP, []])
        }
        //缺Go金鑰時亦為missing(目錄已無此條), 不是skipped
        let r0 = resolveProviders(providers, { env: {}, pick: GONE })
        assert.deepEqual([r0.missing, r0.providers, r0.skipped], [GONE, [], []])
    })

    it('S2 patch指名舊id: 無作用(不拋錯、不新增條目)', function() {
        let env = { OPENCODE_GO_KEYS: 'oc_sk_t1' }
        let r1 = resolveProviders(providers, { env, patch: Object.fromEntries(GONE.map((id) => [id, { timeoutMs: 1234 }])) })
        let r2 = resolveProviders(providers, { env })
        assert.deepEqual(r1.providers, r2.providers)
    })

    it('S3 移除前之opencode條目去掉此二條後, id與相對順序不變; 其前後之條目因而相鄰', function() {
        let before = IDS_BEFORE.filter((id) => !GONE.includes(id))
        let now = ids.filter((id) => id !== CRUX) //2026-12-31新增者不屬本檔所守之清單(位置見unit-providersCruxAlphaFree)
        assert.deepEqual(now.slice(0, before.length), before)
        assert.equal(now[before.length].startsWith('agy:'), true)
    })

    it('S4 條數: 共41條, oc:opencode/* 10條、ocgo: 4條、未設OPENCODE_GO_KEYS者37條(2026-12-31新增crux-alpha-free前為40、9、4、36); README「量級感受」句與resolveProviders之JSDoc一致', function() {
        let c = countsOf(providers)
        assert.deepEqual([c, new Set(ids).size, readmeTotals()], [{ total: 41, go: 4, noGo: 37, ocFree: 10 }, 41, { total: 41, go: 4, noGo: 37 }])
        assert.ok(read('README.md').includes(scaleSentenceOf(c)), 'README「量級感受」句應為: ' + scaleSentenceOf(c))
        assert.ok(read('src/resolveProviders.mjs').includes('// => 41 [] (設.env已備齊各條目之envVar; 內建條目共41條〔含4條OpenCode Go之ocgo:'))
    })

    it('S5 providers.mjs: 檔頭有2026-12-24下架紀錄, 條目原位置各留一行移除註記, 現況句同步', function() {
        let src = read('src/providers.mjs')
        let a = src.indexOf('//   2026-12-24之下架(起因: 每日連網守門')
        let blk = src.slice(a, src.indexOf('// 【使用方式】', a))
        let r = [
            a > 0,
            blk.includes('當日`opencode models`清單') && blk.includes('已無opencode/subq-savant-1.4-free') && blk.includes('官方Go型錄(匿名GET /inference/go/v1/models)已無subq-savant-1.4-free'),
            blk.includes('依條目呼叫之結果未驗') && blk.includes('是否改名或改列付費款未查'),
            blk.includes('pick指名此二id者列入missing') && blk.includes('patch指名者靜默無作用'),
            blk.includes('內建providers 42 → 40條(oc:opencode/* 10 → 9條; ocgo: 5 → 4條; 未設OPENCODE_GO_KEYS者37 → 36條)'),
            blk.includes('原條目欄位: oc:版為model opencode/subq-savant-1.4-free、provider opencode、useStoredAuth false') && blk.includes('ocgo:版為model opencode-go/subq-savant-1.4-free、provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true'),
            src.includes('    //(oc:opencode/subq-savant-1.4-free: 2026-12-13 dai1139新增〔使用者明示收錄〕, 2026-12-24因'),
            src.includes('    //(ocgo:opencode-go/subq-savant-1.4-free: 2026-12-13 dai1139新增〔使用者明示收錄〕, 2026-12-24因'),
            src.includes('//     ocgo:共4條(2026-12-24起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor\n'),
            src.includes('//══ 以下4條為OpenCode Go(月費訂閱)之CLI類條目('),
            src.includes('②4條ocgo:條目帶detectTruncation: true('),
        ]
        assert.deepEqual(r, r.map(() => true))
    })

    it('S5 README: 改版須知(依據、missing、patch、使用端須做、條數), OpenCode Go段標題4條, 模型表無此款', function() {
        let readme = read('README.md')
        let item = readme.split('\n').filter((l) => l.includes('**移除內建條目 `oc:opencode/subq-savant-1.4-free`、`ocgo:opencode-go/subq-savant-1.4-free`**'))
        assert.equal(item.length, 1)
        let table = readme.slice(readme.indexOf('| 條目（`ocgo:opencode-go/…`） |'), readme.indexOf('月額欄與 Console Go 頁'))
        let r = [
            item[0].includes('當日 `opencode models` 清單與官方 Go 型錄皆已無此款'),
            item[0].includes('`pick` 指名者列入回傳之 `missing`') && item[0].includes('`patch` 指名者無作用') && item[0].includes('**使用端須做**'),
            item[0].includes('內建 providers 42 → 40 條（`oc:opencode/*` 10 → 9 條、`ocgo:` 5 → 4 條；未設 `OPENCODE_GO_KEYS` 者 37 → 36 條）'),
            readme.includes('**OpenCode Go（月費訂閱）：4 條 `ocgo:` 條目'),
            table.includes('| `beam-contributor` |') && !table.includes('subq-savant'),
        ]
        assert.deepEqual(r, r.map(() => true))
    })

    it('S6 帳本與現況: 同日下架紀錄, 待補驗清單3條(兩處同列), ocgo:盤點之站點全集4', function() {
        //2026-12-26起帳本依類型分冊(rulebook_opencodefree.md另有_log): 讀全部rulebook*.md依檔名排序合併後比對, 主檔rulebook.md須存在
        let files = fs.readdirSync(new URL('../sgud/rule', import.meta.url)).filter((f) => /^rulebook.*\.md$/.test(f)).sort()
        assert.ok(files.includes('rulebook.md'), 'sgud/rule/rulebook.md不存在')
        let free = files.map((f) => read(`sgud/rule/${f}`)).join('\n')
        let go = read('sgud/rule/rulebook_opencodego.md')
        let own = read('sgud/state/state_ownopt.md')
        let st = read('sgud/state/state_freestanding.md')
        let pend = ['`oc:opencode/beam-free`', '`oc:opencode/seaglass-alpha-free`', '`oc:opencode/subq-savant-1.4-free`']
        let lineOf = (t, head) => t.split('\n').find((l) => l.includes(head)) || ''
        let r = [
            free.includes('- **2026-12-24 下架 `oc:opencode/subq-savant-1.4-free`**') && free.includes('**第二條件未驗**(未呼叫模型)'),
            go.includes('- **2026-12-24 下架 `ocgo:opencode-go/subq-savant-1.4-free`**'),
            pend.every((id) => lineOf(free, '④**未結清單(第二條件待補驗,3 條)**').includes(id)),
            pend.every((id) => lineOf(own, '**待補驗(R-OCFREE-2① 第二條件未驗,3 條)**').includes(id)),
            go.includes('(站點全集 4,2026-12-24 起') || go.includes('（站點全集 4，2026-12-24 起'),
            st.includes('內建 40 條:`oc:opencode/*` 9 條、`ocgo:` 4 條'),
        ]
        assert.deepEqual(r, r.map(() => true))
    })

})
