import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { countsOf, scaleSentenceOf, readmeTotalsOf } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersOpencodeGoNewFree.test.mjs — OpenCode Go 方案之兩條免費期條目: 2026-11-30 da762c 收錄、2026-12-01 dai799 因上游下架移除(帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1⑩)
//
// 規格來源(主控任務20261201135047之dai799〈要做〉1、2; 帳本R-OCGO-1⑩「下架＝公開型錄不列…; 後繼者不得以名稱推測為改名、須經⑩之金鑰實測才收」; 先例2026-11-10 crouton-alpha-free):
//   D1 2026-12-01 匿名GET官方Go型錄(35個)已無hungerg-free、hy4-flash-free → 自目錄移除兩條; 目錄內無任何id／model為opencode-go/hungerg*或opencode-go/hy4-flash-free;
//      付費之hy4-flash(同日新增)未經金鑰實測, 不收; Console方案之oc:opencode/hy4-flash-free(同模型、匿名免費池)仍在官方清單, 不受影響、欄位不變;
//   D2 指名已移除之id者: pick列入missing(不拋、不靜默展開), 即使備齊OPENCODE_GO_KEYS亦然; patch指名者靜默無作用;
//   D3 條數: 內建providers 43 → 41(ocgo: 10 → 8); 未設OPENCODE_GO_KEYS者仍33條; 其餘8條ocgo:之相對次序不變(同2026-11-30以前);
//      2026-12-02 dai807: 首條beam-free(oc:與ocgo:兩條)再因上游下架移除而為39(ocgo: 7)、未設Go金鑰者32條, 其餘7條ocgo:之相對次序不變(「已移除」守門見unit-providersBeamFreeRemoved);
//   D4 文件: providers.mjs檔頭Go型錄漂移紀錄2026-12-01、收錄範圍(2026-12-02起7條)、Go區塊標題(7條)、移除註記; README第109條與Go段;
//   F4 換把(2026-11-30 da762c主控已定第1項; 原以hy4-flash-free為對象, 該條移除後改以beam-free驗同一機制, 2026-12-02 dai807該條亦移除而改以deepseek-v4.1-flash): 已到頂之金鑰由quotaGate略過, 改用下一把。
// 全部不連網、不呼叫任何AI模型(整合案以假opencode執行檔; 用量以注入之usage函數)。「條目 ⊆ 官方Go型錄」之連網守門在 test/api-providersOpencodeGo.test.mjs。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let HUNGERG = 'ocgo:opencode-go/hungerg-free'
let HY4 = 'ocgo:opencode-go/hy4-flash-free'
let REMOVED = [HUNGERG, HY4]
let OC_HY4 = 'oc:opencode/hy4-flash-free'
let DEEP = 'ocgo:opencode-go/deepseek-v4.1-flash' //2026-12-02 dai807: 原以beam-free(已下架)作「仍在之對照條目」, 改以deepseek-v4.1-flash

//D3: Go條目全序(2026-12-02起7條; 2026-12-01為8條〔首條beam-free〕, 與2026-11-30 da762c收錄前之8條相同)
let GO_IDS = [
    DEEP,
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    //(2026-12-13 dai1139曾新增ocgo:opencode-go/subq-savant-1.4-free〔8條; 見unit-providersMuseSubqFlintFree〕, 2026-12-24因官方Go型錄已無此id移除〔見unit-providersSubqFreeRemoved〕)
    //(2026-12-13 dai1139c曾於此新增ocgo:opencode-go/muse-ember-1.1-free並移除minimax／qwen／mimo／muse-spark四條付費款〔見unit-providersFreeStandingRule A5〕, 2026-12-17 da1295因官方Go型錄已無此id移除〔見unit-providersMuseGoFreeRemoved〕)
    'ocgo:opencode-go/beam-contributor', //2026-12-14 dai1148c新增(會以請求資料訓練, 見unit-providersBeamContributorGo); 2026-12-17 da1295起共5條, 2026-12-24起共4條
]

let find = (id) => providers.find((p) => p.id === id)

//條目於原始碼中的片段(自該id行起至下一個id行止)
let providersSrc = readSrc('../src/providers.mjs')
let entrySrc = (id) => {
    let i = providersSrc.indexOf(`id: '${id}'`)
    if (i < 0) {
        return ''
    }
    let j = providersSrc.indexOf('id: \'', i + 10)
    return providersSrc.slice(i, j < 0 ? undefined : j)
}


describe('OpenCode Go之hungerg-free、hy4-flash-free(2026-11-30 da762c收錄, 2026-12-01 dai799因上游下架移除)', function() {

    cliGuard()

    describe('已移除(D1)', function() {

        it('目錄內無任何id或model為opencode-go/hungerg*或opencode-go/hy4-flash-free之條目; 亦未改收付費之hy4-flash', function() {
            let hit = providers.filter((p) => /opencode-go\/(hungerg|hy4-flash)/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id)
            let hungerAny = providers.filter((p) => /hungerg/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id)
            assert.strict.deepEqual([hit, hungerAny], [[], []])
        })

        it('Console方案之oc:opencode/hy4-flash-free不受影響: 仍在且欄位不變(匿名、唯讀鎖、--variant high、無envVar)', function() {
            assert.strict.deepEqual(find(OC_HY4), {
                id: OC_HY4,
                model: 'opencode/hy4-flash-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

    })

    describe('指名已移除之id(D2)', function() {

        it('resolveProviders之pick: 兩id列入missing、不進providers、不列skipped(即使備齊OPENCODE_GO_KEYS); 同時指名之deepseek-v4.1-flash照常展開', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }, pick: [HUNGERG, HY4, DEEP] })
            assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [REMOVED, [DEEP], []])
        })

        it('resolveCatalogue({ pick: 兩id }): 即使備齊OPENCODE_GO_KEYS, providers為空、兩id列入missing、不拋', function() {
            let { resolved } = resolveCatalogue({ pick: REMOVED, env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
            assert.strict.deepEqual([resolved.providers.length, resolved.skipped, resolved.missing], [0, [], REMOVED])
        })

        it('patch指名兩id: 靜默無作用(不拋錯、不新增條目; 全取結果與不給patch者相同)', function() {
            let env = { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }
            let r1 = resolveProviders(providers, { env, patch: { [HUNGERG]: { timeoutMs: 1234 }, [HY4]: { timeoutMs: 1234 } } })
            let r2 = resolveProviders(providers, { env })
            let ids1 = r1.providers.map((p) => p.id)
            assert.strict.deepEqual([REMOVED.some((id) => ids1.includes(id)), ids1, r1.providers.some((p) => p.timeoutMs === 1234)], [false, r2.providers.map((p) => p.id), false])
        })

    })

    describe('位置與條數(D3)', function() {

        it('Go條目全序為4條(2026-12-24: 移除subq-savant-1.4-free; 其前5條為2026-12-17 da1295: 移除muse-ember-1.1-free; 其前6條為2026-12-14 dai1148c: 於最末新增beam-contributor; 再前5條為2026-12-13 dai1139c: 移除4條付費款並新增muse-ember-1.1-free; 其前dai1139新增subq-savant-1.4-free後8條; 2026-12-02 dai807移除首條beam-free後為7條, 與2026-11-30收錄前相同), 仍連續相鄰(緊接最後一條oc:opencode/*之後、agy:之前), 既有3條之相對順序不動', function() {
            let ids = providers.map((p) => p.id)
            let go = ids.filter((id) => id.startsWith('ocgo:'))
            let first = ids.indexOf(GO_IDS[0])
            let r = [go, GO_IDS.every((id, i) => ids.indexOf(id) === first + i), ids[first - 1].startsWith('oc:opencode/'), ids[first + GO_IDS.length].startsWith('agy:'), go.slice(-2)]
            assert.strict.deepEqual(r, [GO_IDS, true, true, true, ['ocgo:opencode-go/iceman-contributor-free', 'ocgo:opencode-go/beam-contributor']])
        })

        it('內建providers條數＝README量級感受所載(id唯一)、ocgo: 4條; 全取而未設OPENCODE_GO_KEYS者少Go條目4條(全列入skipped); 2026-12-02 dai807前為41／8／33／8, 其後39／7／32／7, 2026-12-10 dai1063後38／7／31／7, 2026-12-13 dai1139新增4條後41／8／33／8, 同日dai1139c移除4條並新增1條後38／5／33／5, 2026-12-14 dai1148c新增beam-contributor後39／6／33／6, 2026-12-17 da1295移除muse-ember-1.1-free後ocgo 5條(總數改由README推得), 2026-12-24移除subq-savant-1.4-free後ocgo 4條', function() {
            let ids = providers.map((p) => p.id)
            let t = readmeTotalsOf(readSrc('../README.md'))
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r = [ids.length, new Set(ids).size, ids.filter((id) => id.startsWith('ocgo:')).length, r0.providers.length, r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').length]
            assert.strict.deepEqual(r, [t.total, t.total, 4, t.noGo, 4])
        })

    })

    describe('經dispatchAiFallback以假opencode執行(F4)', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('opencodegonewfree')
        })
        after(function() {
            fake.clean()
        })

        it('換把(F4): 第1把之用量為2026-11-30實見之形狀(monthly rate-limited、percent 100)→ quota-skip(keyIndex 0、source usage-api), 第2把try並成交; 第1把未被注入子進程', async function() {
            let K1 = 'oc_sk_capped_k1'
            let K2 = 'oc_sk_avail_k2'
            let usage = async ({ key }) => {
                if (key === K1) {
                    return { ok: true, usage: { rolling: { status: 'ok', percent: 0, resetsAt: '2026-11-30T09:57:51.026Z' }, weekly: { status: 'ok', percent: 0, resetsAt: '2026-12-07T00:00:00.000Z' }, monthly: { status: 'rate-limited', percent: 100, resetsAt: '2026-12-03T09:36:23.000Z' } } }
                }
                return { ok: true, usage: { rolling: { status: 'ok', percent: 11, resetsAt: '2026-11-30T05:49:24.000Z' }, weekly: { status: 'ok', percent: 4, resetsAt: '2026-12-07T00:00:00.000Z' }, monthly: { status: 'ok', percent: 19, resetsAt: '2026-12-21T04:36:15.000Z' } } }
            }
            let rr = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: `${K1},${K2}` }, pick: [DEEP], exes: { opencode: fake.exe } })
            let evs = []
            let calls = []
            let r = await dispatchAiFallback('hi', {
                providers: rr.providers,
                quotaGate: {
                    state: createQuotaGateState(),
                    usage: async (o) => {
                        calls.push(o.key === K1 ? 'k1' : 'k2')
                        return usage(o)
                    },
                },
                onEvent: (ev) => evs.push(ev),
            })
            let o = fake.lastReport()
            let skip = evs.find((e) => e.type === 'quota-skip')
            assert.strict.deepEqual(
                [r.ok, r.providerId, r.keyIndex, evs.map((e) => `${e.type}#${e.keyIndex}`), skip.source, skip.windows.map((w) => [w.name, w.percent]), skip.until, calls, JSON.parse(o.env.OPENCODE_AUTH_CONTENT)],
                //2026-12-07(排程第977項, 帳本R-GOKEYORDER-1): 預設goKeyOrder為monthlyReset, 2把以上金鑰於嘗試前先排序並發一筆key-order事件(無keyIndex);
                //  第1把之月視窗重置(2026-12-03)早於第2把(2026-12-21)故順序同給定順序; 用量查詢各1次(排序階段查得, 其後之門檻判定命中快取), calls仍為['k1','k2']
                [true, DEEP, 1, ['key-order#undefined', 'quota-skip#0', 'try#1', 'ok#1'], 'usage-api', [['monthly', 100]], '2026-12-03T09:36:23.000Z', ['k1', 'k2'], { 'opencode-go': { type: 'api', key: K2 } }],
            )
        })

    })

    describe('註解與文件(D4)', function() {

        it('檔頭Go型錄漂移紀錄2026-12-01: 起因、型錄35個、新增hy4-flash／step-5、下架兩條與kimi-k2.7-code／step-5-preview、hy4-flash不收之依據、43 → 41、35＝已收8＋未收27; Console之oc:opencode/hy4-flash-free不受影響', function() {
            let r = [
                providersSrc.includes('【Go型錄漂移紀錄】2026-12-01(主控任務20261201135047之dai799;'),
                providersSrc.includes('公開Go型錄35個(2026-12-01 05:53 UTC), 含free者只剩beam-free、iceman-contributor-free, 已無hungerg-free、hy4-flash-free'),
                providersSrc.includes('下架hungerg-free、hy4-flash-free、kimi-k2.7-code、step-5-preview(後二者目錄本無)'),
                providersSrc.includes('hy4-flash疑為hy4-flash-free免費期結束後之付費款, 但依R-OCGO-1⑩不以名稱推測為改名、收付費款須以已訂閱之金鑰實測, 本輪不得使用金鑰 → 不收(列入未收)'),
                providersSrc.includes('自目錄移除兩條, 條目總數43 → 41(ocgo:共10 → 8條); 未設OPENCODE_GO_KEYS者仍為33條'),
                providersSrc.includes('公開型錄35個＝已收8個＋未收27個, 逐一對得上'),
                providersSrc.includes('Console方案之oc:opencode/hy4-flash-free(同模型、匿名免費池)不受影響'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })

        it('收錄範圍與Go區塊: 檔頭「ocgo:共4條」(2026-12-24起; 2026-12-17 da1295至該日為5條; 2026-12-14 dai1148c至該日為6條, dai1139c至dai1148c前為5條, dai1139至dai1139b為8條, 2026-12-02至該日為7條, 之前為8條)並註記曾收之兩條已移除; Go區塊標題為4條; 原條目位置留移除註記; 2026-11-30之漂移紀錄(歷史)仍在', function() {
            let r = [
                providersSrc.includes('ocgo:共4條(2026-12-24起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor'),
                providersSrc.includes('(2026-11-30 da762c曾新增hungerg-free、hy4-flash-free〔皆不以資料訓練, 置於mimo之後、iceman之前〕, 2026-12-01 dai799因上游下架自目錄移除'),
                providersSrc.includes('//══ 以下4條為OpenCode Go(月費訂閱)之CLI類條目('),
                !providersSrc.includes('以下10條為OpenCode Go'),
                providersSrc.includes('//(ocgo:opencode-go/hungerg-free、ocgo:opencode-go/hy4-flash-free: 2026-11-30 da762c收錄於此, 2026-12-01 dai799因已不在官方Go型錄而移除〔R-OCGO-1⑩〕'),
                providersSrc.includes('【Go型錄漂移紀錄】2026-11-30(主控任務20261130113736之da762c;'),
                providersSrc.includes('條目總數41 → 43(ocgo:共8 → 10條); 未設OPENCODE_GO_KEYS者仍為33條'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })

        it('deepseek-v4.1-flash註解: 型錄脈絡1000000、輸出384000與計價×2時段之核對, outputTokenMax之實效, 本機實測四項', function() {
            let s = entrySrc('ocgo:opencode-go/deepseek-v4.1-flash')
            let r = [
                s.includes('limit.context 1000000、output 384000, 與上列相符'),
                s.includes('請求之max_tokens為min(型錄output 384000, 轉接器預設128000)＝128000'),
                s.includes('cost.multipliers載平日UTC 01-04與06-10計價×2(UTC+8 09-12、14-18)'),
                s.includes('簡答6.1s(回OK)、'),
                s.includes('推理題7.1s答對(47)、read工具讀工作目錄內之檔12.2s原文正確、寫檔金絲雀6.3s被唯讀鎖擋下未落地'),
                'outputTokenMax' in find('ocgo:opencode-go/deepseek-v4.1-flash'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, false])
        })

        it('README: 第109條(移除、依據、hy4-flash不收、43 → 41、pick列入missing、patch無作用、Console條目不受影響); Go段條目表已無兩列、標題7條(2026-12-02 dai807起; 之前8條); 第106～108條(歷史)仍在; 量級感受(條數由目錄推得; 2026-12-02時39條)', function() {
            let t = readSrc('../README.md')
            let r = [
                t.includes('109. ①**移除內建條目 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`**（第 106 條 2026-11-30 所增）'),
                t.includes('同日型錄新增之付費 `hy4-flash`（月額 $100，脈絡、輸出上限與檔位與 `hy4-flash-free` 同形）疑為其免費期結束後之付費款'),
                t.includes('內建 providers 43 → 41 條（其中 `ocgo:` 10 → 8 條；未設 `OPENCODE_GO_KEYS` 者仍 33 條'),
                t.includes('`resolveProviders` 的 `pick` 指名上述二 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此二 id 者靜默無作用'),
                t.includes('**Console 方案之 `oc:opencode/hy4-flash-free`**（同模型、匿名免費池）同日 `opencode models --refresh` 兩次與 `/zen/v1/models` 皆仍列，**不受影響、未改動**'),
                !t.includes('| `hungerg-free`（11-30 新增） |'),
                !t.includes('| `hy4-flash-free`（11-30 新增） |'),
                t.includes('**OpenCode Go（月費訂閱）：4 條 `ocgo:` 條目與用量查詢 `opencodeGoUsage`'), //2026-12-24: 5 → 4; 2026-12-13 dai1139: 7 → 8; dai1139c: 8 → 5; 2026-12-14 dai1148c: 5 → 6; 2026-12-17 da1295: 6 → 5
                t.includes('106. ⑥**新增內建條目 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`；OpenCode Go 全數實測**'),
                t.includes('107. ⑦**OpenCode Go 計價與脈絡（使用端排程參考）**'),
                t.includes('108. ⑧**Go 用量之實見與待改**'),
                t.includes(scaleSentenceOf(countsOf(providers))), //2026-12-10 dai1063: 原硬寫「39條／32條」, 改由目錄推得(該日起38／31)
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true, true, true, true])
        })

    })

})
