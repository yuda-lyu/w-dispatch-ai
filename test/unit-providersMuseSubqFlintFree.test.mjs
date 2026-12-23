import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import { DEFAULT_OUTPUT_TOKEN_MAX } from '../src/outputTokenMax.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersMuseSubqFlintFree.test.mjs — 內建providers新增4條(2026-12-13 dai1139, 主控任務20261213105942; 帳本R-OCFREE-2⑧、R-OCGO-1⑩)
//
// 規格來源(使用者明示「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」, 任務書〈要做的事〉與〈必要之測試〉):
//   N1 新增oc:opencode/muse-ember-1.1-free、oc:opencode/subq-savant-1.4-free、oc:opencode/flint-v1.1-free與ocgo:opencode-go/subq-savant-1.4-free共4條, 欄位逐項釘住:
//      匿名(useStoredAuth:false)、唯讀鎖{edit:deny, bash:ask}(不放寬、不帶已存憑證)、OC_EFFORT(--variant high)只在有high檔位者(muse、subq)、
//      flint-v1.1(context 262144級)明給outputTokenMax:32000、Go條目帶envVar OPENCODE_GO_KEYS與detectTruncation;
//   N2 順序(2026-12-13 dai1139b改, 使用者常設規則: 有免費模型即自動實測與收錄, 隱私由使用端自行決定): 三條oc:接在既有最末之oc:opencode/*條目(iceman-free)之後、ocgo:之前, 三條之間依實測之正確性、穩定性、速度(muse → subq → flint);
//      ocgo:之subq接在ocgo:群最末(muse-spark-1.3-contributor)之後、agy:之前。dai1139原定「依官方Privacy由寬到嚴、置於iceman-free之前」已作廢; 改序之專屬斷言見unit-providersFreeStandingRule.test.mjs;
//   N3 ocgo:opencode-go/muse-ember-1.1-free: dai1139當日兩把金鑰所屬工作區皆回「Model access is disabled」故未收(依R-OCGO-1⑩);
//      【2026-12-13 dai1139c改】同日第三輪以key#1依條目原樣實測四項(簡答、推理題、read、寫檔金絲雀)皆通過, 主控裁示收錄為最末ocgo:(subq之後); 本案由「不收」改為「已收」之欄位與位置斷言;
//      【2026-12-17 da1295改】官方Go型錄已無此id(改列付費款muse-ember-1.1, 不收)而移除(R-OCGO-1⑩); 本案之欄位／位置／展開斷言改為「不在目錄、pick指名者列入missing」, 其餘四條不動(移除之專屬斷言見unit-providersMuseGoFreeRemoved.test.mjs);
//   N4 條數37 → 41(oc 7 → 10、ocgo 7 → 8、未設Go金鑰者30 → 33), 原37條之id與相對順序零改動(新條目僅插入);
//      【dai1139c改】主控裁示移除4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor), 並收muse-ember(Go版):
//      現為38條(oc 10、ocgo 5、未設Go金鑰者33); 去掉新增5條後恰為「原37條去掉被移除4條」之33條之id與相對順序(ORIGINAL_31; 其內容雜湊見unit-providersFreeStandingRule.test.mjs);
//   N5 條目註解引官方Privacy原文(2026-12-13 dai1139b起註明「可送何種資料由使用端自行決定, 本套件不代為取捨」, 不再標「勿走此條」), 未測項(subq未測至4,194,304)明載、flint脈絡長度已補測; 檔頭漂移紀錄、README第125條、sgud同步。
// 全部不連網、不呼叫任何AI模型(整合案以假opencode執行檔、假金鑰)。


let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

let RO = { edit: 'deny', bash: 'ask' }

let MUSE = 'oc:opencode/muse-ember-1.1-free'
let SUBQ = 'oc:opencode/subq-savant-1.4-free'
let FLINT = 'oc:opencode/flint-v1.1-free'
let SUBQ_GO = 'ocgo:opencode-go/subq-savant-1.4-free'
let MUSE_GO = 'ocgo:opencode-go/muse-ember-1.1-free' //dai1139當時未收; 2026-12-13 dai1139c補測四項皆過而收錄; 2026-12-17 da1295因官方Go型錄已無此id移除(現不在目錄, 僅作「不在」之斷言用)
let NEW_IDS = [MUSE, SUBQ, FLINT, SUBQ_GO]
let BEAM_GO = 'ocgo:opencode-go/beam-contributor' //2026-12-14 dai1148c重測通過而收錄(最末ocgo:; 不屬dai1139之新增五條, 故不入NEW_IDS; 逐欄斷言見unit-providersBeamContributorGo)

//oc:opencode/*之現行順序(10條; 2026-12-13 dai1139b起三條新增者接在iceman-free之後)
let OC_ORDER = [
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    MUSE,
    SUBQ,
    FLINT,
]

//ocgo:之現行順序(5條; 2026-12-13 dai1139b起subq-savant接在最末、dai1139c移除4條付費款並於其後接muse-ember、2026-12-14 dai1148c再於最末接beam-contributor、2026-12-17 da1295移除muse-ember)
let GO_ORDER = [
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    SUBQ_GO,
    BEAM_GO,
]

//新增前之37條(HEAD 8cc8741)依序之id去掉dai1139c移除之4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor)之33條; 新增後去掉新增之5條須恰為此序(N4)
//2026-12-23 da1472(第1472項): agy:gemini-3.8-flash-high、agy:gemini-4-argon-high因下架移除, 刪該兩列(33 → 31), 其餘之相對順序不變
let ORIGINAL_31 = [
    'oc:agnes-ai/agnes-3.0-flash',
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    'agy:gemini-4-hydrogen-high',
    'agy:gemini-4-neon-high',
    'agy:gemini-4-carbon-high',
    'agy:claude-sonnet-5-5-high',
    'agy:claude-opus-5-5-high',
    'claude:sonnet',
    'claude:opus-5.6',
    'codex:gpt-5.6-luna',
    'codex:gpt-6.2-sol',
    'codex:gpt-6.1-terra',
    'codex:gpt-6.1-sol',
    'typesafe:jev-latest',
    'zen:jev-1.13-free',
    'agnes:agnes-3.0-flash',
    'claude-api:opus-5.6',
    'claude-api:sonnet-5.6',
    'claude-api:haiku-5.5',
    'anthropic:opus-5.6',
    'anthropic:sonnet-5.6',
    'anthropic:haiku-5.5',
]

let idsOf = (arr) => arr.map((p) => p.id)
let find = (id) => providers.find((p) => p.id === id)

//條目區塊(自id行至該條目結尾`    },`; 條目內之註解亦在其內)
let src = read('src/providers.mjs')
let seg = (id) => {
    let i = src.indexOf(`id: '${id}'`)
    let j = src.indexOf('\n    },', i)
    return i >= 0 && j > i ? src.slice(i, j) : ''
}


describe('providers新增條目: muse-ember、subq-savant、flint-v1.1(oc:)與subq-savant(ocgo:)(2026-12-13 dai1139)', function() {

    cliGuard()

    describe('欄位(N1; 整物件斷言)', function() {

        it('oc:opencode/muse-ember-1.1-free: 匿名、唯讀鎖、有high檔位故帶--variant high、不另設outputTokenMax(1M級脈絡, 用套件預設)', function() {
            assert.strict.deepEqual(find(MUSE), {
                id: MUSE,
                model: 'opencode/muse-ember-1.1-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

        it('oc:opencode/subq-savant-1.4-free: 匿名、唯讀鎖、有high檔位(low/high/max)故帶--variant high、不另設outputTokenMax', function() {
            assert.strict.deepEqual(find(SUBQ), {
                id: SUBQ,
                model: 'opencode/subq-savant-1.4-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

        it('oc:opencode/flint-v1.1-free: 匿名、唯讀鎖、variants為空故不帶--variant(無extraArgs)、context 262144級明給outputTokenMax: 32000', function() {
            assert.strict.deepEqual(find(FLINT), {
                id: FLINT,
                model: 'opencode/flint-v1.1-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                outputTokenMax: 32000,
            })
        })

        it('ocgo:opencode-go/subq-savant-1.4-free: 以OPENCODE_GO_KEYS注入金鑰(provider opencode-go、model前綴配對)、不匿名(無useStoredAuth)、唯讀鎖、帶detectTruncation與--variant high', function() {
            assert.strict.deepEqual(find(SUBQ_GO), {
                id: SUBQ_GO,
                model: 'opencode-go/subq-savant-1.4-free',
                kind: 'opencode',
                provider: 'opencode-go',
                envVar: 'OPENCODE_GO_KEYS',
                detectTruncation: true,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

        it('ocgo:opencode-go/muse-ember-1.1-free(2026-12-17 da1295移除): 官方Go型錄已無此id, 目錄內不再有此條目(id與model前綴opencode-go/muse-ember皆0筆); 同名之oc:opencode/muse-ember-1.1-free(Console免費池, 另一條目)不受影響、仍在目錄內', function() {
            assert.strict.deepEqual(
                [find(MUSE_GO), providers.filter((p) => /opencode-go\/muse-ember/.test(String(p.model))).length, find(MUSE) !== undefined],
                [undefined, 0, true],
            )
        })

        it('防寫與憑證(逐條): 四條皆permission恰為{edit:deny, bash:ask}(不放寬、不deny bash); 三條oc:之useStoredAuth嚴格為false(不沿用本機已存憑證); Go條目不帶useStoredAuth且須envVar; config只含permission', function() {
            let r = NEW_IDS.map((id) => {
                let p = find(id)
                return [id, p.config.permission, Object.keys(p.config), 'useStoredAuth' in p ? p.useStoredAuth : '(無)', p.envVar === undefined ? '(無)' : p.envVar]
            })
            assert.strict.deepEqual(r, [
                [MUSE, RO, ['permission'], false, '(無)'],
                [SUBQ, RO, ['permission'], false, '(無)'],
                [FLINT, RO, ['permission'], false, '(無)'],
                [SUBQ_GO, RO, ['permission'], '(無)', 'OPENCODE_GO_KEYS'],
            ])
        })

        it('N3(2026-12-17 da1295由「已收」改為「已移除」): ocgo:opencode-go/muse-ember-1.1-free不在目錄內; 不論有無Go金鑰, pick指名者皆列入missing(不展開、不列skipped); 同時指名之subq-savant照常展開', function() {
            let r1 = [providers.some((p) => p.id === MUSE_GO), providers.filter((p) => /opencode-go\/muse-ember/.test(String(p.model))).length]
            let r2 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }, pick: [MUSE_GO, SUBQ_GO] })
            let r3 = resolveProviders(providers, { env: {}, pick: [MUSE_GO] })
            assert.strict.deepEqual(
                [r1, r2.providers.map((p) => p.id), r2.providers.map((p) => p.keys), r2.missing, r2.skipped, r3.providers.length, r3.missing, r3.skipped],
                [[false, 0], [SUBQ_GO], [['oc_sk_aaa111']], [MUSE_GO], [], 0, [MUSE_GO], []],
            )
        })

    })


    describe('順序與條數(N2、N4)', function() {

        it('oc:opencode/*恰10條且依序為OC_ORDER(三條新增者接在iceman-free之後, 依序muse → subq → flint; 2026-12-13 dai1139b依實測之正確性、穩定性、速度定序)', function() {
            assert.strict.deepEqual(idsOf(providers.filter((p) => p.id.startsWith('oc:opencode/'))), OC_ORDER)
        })

        it('ocgo:恰5條且依序為GO_ORDER(deepseek → glm-5.3-flash → iceman-contributor-free → subq-savant → beam-contributor; dai1139c移除4條付費款後, 所餘3條之相對順序不動, subq-savant、muse-ember依序接在最末; 2026-12-14 dai1148c再於最末接beam-contributor; 2026-12-17 da1295移除muse-ember, subq-savant與beam-contributor之間不再有他條)', function() {
            assert.strict.deepEqual(idsOf(providers.filter((p) => p.id.startsWith('ocgo:'))), GO_ORDER)
        })

        it('錯序之偵測: 於全目錄中iceman-free與三個新增oc:免費款之位置嚴格遞增(iceman < muse < subq < flint)且連續相鄰、緊接nemotron-3.5-super-vl-free之後, flint之後即ocgo:', function() {
            let ids = idsOf(providers)
            let pos = ['oc:opencode/iceman-free', MUSE, SUBQ, FLINT].map((id) => ids.indexOf(id))
            let base = ids.indexOf('oc:opencode/nemotron-3.5-super-vl-free')
            assert.strict.deepEqual(pos, [base + 1, base + 2, base + 3, base + 4])
            assert.strict.deepEqual(ids[base + 5], 'ocgo:opencode-go/deepseek-v4.1-flash')
            //ocgo:之subq接在iceman-contributor-free之後(dai1139c移除其間4條付費款)、其後直接接beam-contributor(2026-12-14 dai1148c; 其間之muse-ember Go版2026-12-17 da1295已移除)、再其後為agy:群
            let g = ids.indexOf(SUBQ_GO)
            assert.strict.deepEqual([ids[g - 1], ids[g + 1], ids[g + 2]], ['ocgo:opencode-go/iceman-contributor-free', BEAM_GO, 'agy:gemini-4-hydrogen-high'])
        })

        it('N4: 去掉新增4條(與2026-12-14 dai1148c新增之beam-contributor; dai1139c收錄之muse-ember Go版已於2026-12-17 da1295移除)後恰為原37條去掉dai1139c移除之4條付費ocgo:之33條之id且相對順序零改動(新條目僅插入、移除者僅此4條)', function() {
            //2026-12-15 lh1252新增之claude:haiku-5.5、codex:gpt-6-luna另行去掉(逐欄與位置斷言見unit-providersLunaHaiku)
            //2026-12-19 da1374新增之agy:gemini-helium-high亦另行去掉(欄位與位置斷言見unit-providersAgyHelium)
            let rest = idsOf(providers).filter((id) => !NEW_IDS.includes(id) && id !== BEAM_GO && !['claude:haiku-5.5', 'codex:gpt-6-luna', 'agy:gemini-helium-high', 'claude:fable-5.2', 'claude-api:fable-5.2', 'anthropic:fable-5.2'].includes(id)) //fable三條為2026-12-23 da1472新增, 斷言見unit-providersAgyRetiredFable
            assert.strict.deepEqual(rest, ORIGINAL_31)
        })

        it('N4: 條數42(2026-12-23 da1472移除agy兩條、新增fable-5.2三條, 41 → 42、未設者36 → 37; 其前為條數41: 2026-12-17 da1295移除ocgo:opencode-go/muse-ember-1.1-free, 41 → 40; 其前2026-12-15 lh1252新增claude:haiku-5.5、codex:gpt-6-luna, 39 → 41; 再前為條數39: oc:opencode/* 10、ocgo: 6、未設OPENCODE_GO_KEYS者33; 對已發布1.0.153之37條為oc 7 → 10、ocgo 7 → 5、未設者30 → 33 〔2026-12-17之條數 ocgo 5、未設者35〕, 其中dai1139c後為38／5, 2026-12-14 dai1148c新增beam-contributor後為39／6; 2026-12-19 da1374新增agy:gemini-helium-high, 40 → 41、未設者35 → 36), id不重複; README「量級感受」句所載之條數與由目錄推得者一致', function() {
            let c = countsOf(providers)
            let ids = idsOf(providers)
            assert.strict.deepEqual([c, new Set(ids).size, readmeTotals()], [{ total: 42, go: 5, noGo: 37, ocFree: 10 }, 42, { total: 42, go: 5, noGo: 37 }])
            assert.ok(read('README.md').includes(scaleSentenceOf(c)), 'README「量級感受」句與目錄條數不一致(應為: ' + scaleSentenceOf(c) + ')')
        })

        it('明給outputTokenMax: 32000者恰四條(原三條＋flint-v1.1-free); muse-ember、subq-savant(兩路徑)不帶(1M級以上脈絡, 用套件預設)', function() {
            let withCap = providers.filter((p) => 'outputTokenMax' in p).map((p) => [p.id, p.outputTokenMax])
            assert.strict.deepEqual(withCap, [
                ['oc:opencode/nemotron-3.5-lightning-free', 32000],
                ['oc:opencode/iceman-free', 32000],
                [FLINT, 32000],
                ['ocgo:opencode-go/iceman-contributor-free', 32000],
            ])
        })

    })


    describe('經resolveProviders展開(G3同型)', function() {

        it('三條oc:匿名條目不需任何環境變數: env為空時pick三條皆展開(依pick順序)、無keys、無envVar、skipped與missing皆空', function() {
            let r = resolveProviders(providers, { env: {}, pick: [FLINT, MUSE, SUBQ] })
            assert.strict.deepEqual(
                [idsOf(r.providers), r.providers.map((p) => 'keys' in p || 'envVar' in p), r.skipped, r.missing],
                [[FLINT, MUSE, SUBQ], [false, false, false], [], []],
            )
        })

        it('ocgo:subq-savant: 缺OPENCODE_GO_KEYS(含空字串)時列入skipped(envVar為OPENCODE_GO_KEYS)、不拋、不進providers; 給兩把時展開keys並移除envVar', function() {
            let rs = [{}, { OPENCODE_GO_KEYS: '' }].map((env) => resolveProviders(providers, { env, pick: [SUBQ_GO] }))
            let r1 = rs.map((x) => [x.providers.length, x.skipped.map((s) => [s.id, s.envVar])])
            let r2 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111, oc_sk_bbb222' }, pick: [SUBQ_GO] })
            assert.strict.deepEqual(r1, rs.map(() => [0, [[SUBQ_GO, 'OPENCODE_GO_KEYS']]]))
            assert.strict.deepEqual([idsOf(r2.providers), r2.providers[0].keys, 'envVar' in r2.providers[0], r2.skipped], [[SUBQ_GO], ['oc_sk_aaa111', 'oc_sk_bbb222'], false, []])
        })

        it('全取且未設OPENCODE_GO_KEYS: 含三條新增oc:、不含任一ocgo:條目; 設有OPENCODE_GO_KEYS: 較未設者多出恰5條且即5條ocgo:(依GO_ORDER; 2026-12-17 da1295起不含muse-ember Go版)', function() {
            let r0 = resolveProviders(providers, { env: {} })
            let r1 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
            let ids0 = idsOf(r0.providers)
            let ids1 = idsOf(r1.providers)
            assert.strict.deepEqual(
                [ids0.includes(MUSE) && ids0.includes(SUBQ) && ids0.includes(FLINT), ids0.some((id) => id.startsWith('ocgo:')), idsOf(r1.providers.filter((p) => p.id.startsWith('ocgo:'))), ids1.length - ids0.length],
                [true, false, GO_ORDER, 5],
            )
        })

    })


    describe('經dispatchAiFallback以假opencode執行(整合, 不連網)', function() {

        //假CLI: 把args／stdin／相關環境變數寫入last-report.json(同fakeCliForTest之側通道), 多回報OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX
        let ENTRY = `
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
let chunks = []
process.stdin.on('data', (c) => {
    chunks.push(c)
})
process.stdin.on('end', () => {
    let r = {
        args: process.argv.slice(2),
        stdin: Buffer.concat(chunks).toString('utf8'),
        env: {
            OPENCODE_AUTH_CONTENT: process.env.OPENCODE_AUTH_CONTENT || '',
            OPENCODE_CONFIG_CONTENT: process.env.OPENCODE_CONFIG_CONTENT || '',
            OUTPUT_TOKEN_MAX: process.env.OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX || '',
        },
    }
    fs.writeFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'last-report.json'), JSON.stringify(r), 'utf8')
    process.stdout.write(JSON.stringify(r))
    process.exit(0)
})
`

        let fake = null
        before(function() {
            fake = createFakeCli('museSubqFlintFree', ENTRY)
        })
        after(function() {
            fake.clean()
        })

        //argv中旗標之值(旗標不在回undefined)
        let flagVal = (args, flag) => {
            let i = args.indexOf(flag)
            return i >= 0 ? args[i + 1] : undefined
        }

        //Go條目之用量閘以假讀者代替官方用量端點, 全套不外連(帳本R-TESTHYG-1)
        let fakeGate = (asked) => ({
            state: createQuotaGateState(),
            usage: async ({ key }) => {
                asked.push(key)
                let w = { percent: 1, status: 'ok', resetsAt: '2026-12-31T00:00:00.000Z' }
                return { ok: true, usage: { rolling: w, weekly: w, monthly: w } }
            },
        })

        let run = async (id) => {
            let rr = resolveProviders(providers, { env: {}, pick: [id], exes: { opencode: fake.exe } })
            let r = await dispatchAiFallback('hello', { providers: rr.providers })
            let o = fake.lastReport()
            return [r, o]
        }

        let CASES = [
            //[id, model, --variant之值(無檔位者undefined), 子行程所見單次輸出上限]
            [MUSE, 'opencode/muse-ember-1.1-free', 'high', String(DEFAULT_OUTPUT_TOKEN_MAX)],
            [SUBQ, 'opencode/subq-savant-1.4-free', 'high', String(DEFAULT_OUTPUT_TOKEN_MAX)],
            [FLINT, 'opencode/flint-v1.1-free', undefined, '32000'],
        ]

        for (let [id, model, variant, cap] of CASES) {
            it(`${id}: 子行程收到 -m ${model}、${variant ? '--variant ' + variant : '無--variant'}、不加--format、匿名(OPENCODE_AUTH_CONTENT為空物件, 不讀本機已存憑證)、唯讀鎖設定、輸出上限${cap}`, async function() {
                let [r, o] = await run(id)
                assert.strict.deepEqual(
                    [r.ok, r.providerId, flagVal(o.args, '-m'), flagVal(o.args, '--variant'), o.args.includes('--format'), o.env.OPENCODE_AUTH_CONTENT, JSON.parse(o.env.OPENCODE_CONFIG_CONTENT), o.env.OUTPUT_TOKEN_MAX, o.stdin],
                    [true, id, model, variant, false, '{}', { permission: { edit: 'deny', bash: 'ask' } }, cap, 'hello'],
                )
            })
        }

        //(2026-12-17 da1295: 原含[MUSE_GO, 'opencode-go/muse-ember-1.1-free']一組, 該條目已移除)
        for (let [goId, goModel] of [[SUBQ_GO, 'opencode-go/subq-savant-1.4-free']]) {
            it(`${goId}: 金鑰以OPENCODE_AUTH_CONTENT注入{"opencode-go":{type:api,key}}、-m ${goModel}、--format json(detectTruncation)、--variant high、唯讀鎖; 送出前以注入之讀者查用量(不外連)`, async function() {
                let rr = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_go_test_key' }, pick: [goId], exes: { opencode: fake.exe } })
                let asked = []
                let r = await dispatchAiFallback('hello', { providers: rr.providers, quotaGate: fakeGate(asked) })
                let o = fake.lastReport() //結果之stdout已遮蔽注入之金鑰(帳本R-REDACT-3), 讀側通道報告
                assert.strict.deepEqual(
                    [r.ok, r.providerId, flagVal(o.args, '-m'), flagVal(o.args, '--format'), flagVal(o.args, '--variant'), JSON.parse(o.env.OPENCODE_AUTH_CONTENT), JSON.parse(o.env.OPENCODE_CONFIG_CONTENT), o.env.OUTPUT_TOKEN_MAX, asked],
                    [true, goId, goModel, 'json', 'high', { 'opencode-go': { type: 'api', key: 'oc_sk_go_test_key' } }, { permission: { edit: 'deny', bash: 'ask' } }, String(DEFAULT_OUTPUT_TOKEN_MAX), ['oc_sk_go_test_key']],
                )
            })
        }

    })


    describe('註解與文件(N5)', function() {

        it('providers.mjs三條oc:共通註解(2026-12-13 dai1139b改): 位置與排序依實測(不依隱私)、依據數據(簡答中位數、重測答錯1次)、不再限制使用端、Zen地區與每日上限原文、REST 429; 不再有「勿走此條」', function() {
            let a = src.indexOf('//以下三條2026-12-13 dai1139新增(主控任務20261213105942;')
            let b = src.indexOf(`id: '${MUSE}'`)
            let blk = a >= 0 && b > a ? src.slice(a, b) : ''
            let r = [
                blk.includes('【位置與排序(2026-12-13 dai1139b改)】') && blk.includes('不再依隱私字樣置於前後、也不限制可送之提示詞或脈絡'),
                blk.includes('①muse-ember → ②subq-savant → ③flint-v1.1') && blk.includes('依實測之①正確性 ②穩定性(重測之失敗與答錯) ③速度(簡答耗時之中位數)定序'),
                blk.includes('〔中位數4.8s〕') && blk.includes('〔中位數9.4s〕') && blk.includes('答「63」(應為127, 為數列第5項、差一項)錯'),
                blk.includes('only available in certain regions and has its own daily request limit') && blk.includes('with its own daily request limit'),
                blk.includes('三者與對照組big-pickle皆429 FreeUsageLimitError'),
                !blk.includes('勿走此條') && !blk.includes('敏感內容、個人資料、專案程式碼'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true])
        })

        it('providers.mjs各條目註解: 官方Privacy原文逐字(muse、subq、flint、iceman、ocgo subq)並註明由使用端自行決定; muse(伺服器實際上限1,048,570、地區限制)、subq(僅測到約100萬、未測到4,194,304、beta)、flint(脈絡長度補測: 答對至252,781 token、260,461+8,000被拒、實際上限262,144)、ocgo subq(同批muse Go由未收改已收、再於2026-12-17 da1295移除之交代; 原ocgo muse-ember條目已移除, 其收錄時之原文與實測數字留於檔頭漂移紀錄, 專屬斷言見unit-providersMuseGoFreeRemoved)', function() {
            let muse = seg(MUSE)
            let subq = seg(SUBQ)
            let flint = seg(FLINT)
            let iceStart = src.indexOf('//以下iceman-free條目2026-11-30新增')
            let ice = iceStart >= 0 ? src.slice(iceStart, src.indexOf(`id: 'oc:opencode/iceman-free'`)) : ''
            let goStart = src.indexOf('//(ocgo:opencode-go/subq-savant-1.4-free: 2026-12-13 dai1139新增')
            let go = goStart >= 0 ? src.slice(goStart, src.indexOf('\n    },', src.indexOf(`id: '${SUBQ_GO}'`))) : ''
            let own = '可送何種資料由使用端自行決定, 本套件不代為取捨'
            let museGo = seg(MUSE_GO) //2026-12-17 da1295: 條目已移除, 應為空字串
            let r = [
                muse.includes('Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.') && muse.includes(own) && muse.includes('總token 220,350與1,029,714(型錄上限之98.2%)皆答對') && muse.includes('伺服器實際上限1,048,570') && muse.includes('only available in certain regions'),
                subq.includes('SubQ Savant 1.4 Free: Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.') && subq.includes(own) && subq.includes('status beta') && subq.includes('總token 236,117與1,006,857皆答對') && subq.includes('【僅測到約100萬token, 未測到型錄上限4,194,304】'),
                flint.includes('Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.') && flint.includes(own) && flint.includes('無從以型錄證明是否改名, 不以名稱推測為改名或後繼') && !flint.includes('不是改名'),
                flint.includes('109,261 token答對6.8s') && flint.includes('245,941 token(型錄上限之93.8%)答對14.2s') && flint.includes('252,781 token(96.4%)答對12.6s') && flint.includes('輸入260,461 token加completion上限8,000共268,461 token時伺服器回400 ContextOverflowError') && flint.includes('伺服器實際上限即型錄262,144') && flint.includes('可用輸入約230,144 token'),
                !flint.includes('不送大脈絡') && !flint.includes('【未測項') && !flint.includes('只送無意義之合成短提示') && flint.includes('答「63」'),
                ice.includes('Iceman Free: During its free period, collected data is retained and used to improve the model.') && ice.includes(own),
                go.includes('No data training: your prompts and completions are not used to train models, but requests are retained and may be reviewed by the provider to detect misuse.') && go.includes(own) && go.includes('dai1139b') && go.includes('脈絡長度未測'),
                //2026-12-13 dai1139c: subq Go條目註解中之muse-ember Go版由「未收」改為「已收」之交代(dai1139當日兩把金鑰皆Model access is disabled → dai1139c以key#1再測四項皆過)
                go.includes('同批之Go款ocgo:opencode-go/muse-ember-1.1-free: dai1139當日以key#2與key#1共5次呼叫皆回「Model access is disabled」') && go.includes('dai1139c(2026-12-13)以key#1再測四項皆通過而收錄為本群最末條; 該條已於2026-12-17 da1295因官方Go型錄已無此id移除') && !go.includes('依R-OCGO-1⑩不收'),
                //2026-12-17 da1295: ocgo:muse-ember條目已移除(官方Go型錄已無此id), 目錄內不再有其區塊; 其收錄時之原文與實測數字留於檔頭漂移紀錄(2026-12-13 dai1139c與2026-12-17 da1295), 專屬斷言見unit-providersMuseGoFreeRemoved
                museGo === '' && !src.includes(`id: '${MUSE_GO}'`),
                [muse, subq, flint, go].every((s) => s !== '' && !s.includes('oc_sk_')), //註解不含金鑰字樣
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('providers.mjs檔頭2026-12-13紀錄: 37 → 41與各分項、未收muse Go之依據、順序、實測條件、官方Privacy原文、只剩tidepool未收、未測項(R-OCFREE-2⑧)', function() {
            let a = src.indexOf('//   2026-12-13之收錄(opencode 1.19.6; 主控任務20261213105942之dai1139')
            let b = src.indexOf('// 【使用方式】')
            let blk = a >= 0 && b > a ? src.slice(a, b) : ''
            let r = [
                blk.includes('內建providers 37 → 41條(oc:opencode/*由7 → 10條; ocgo:由7 → 8條; 未設OPENCODE_GO_KEYS者30 → 33條)'),
                blk.includes('明給outputTokenMax: 32000者三 → 四條(新增flint-v1.1-free)'),
                blk.includes('不收ocgo:opencode-go/muse-ember-1.1-free') && blk.includes('依R-OCGO-1⑩不收'),
                blk.includes('依序muse-ember → subq-savant → flint-v1.1') && blk.includes('ocgo:之subq-savant置於mimo-v2.6-flash之後、iceman-contributor-free之前'),
                blk.includes('Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.') && blk.includes('During its free period, collected data may be used to improve the model. Data is retained for 30 days.'),
                blk.includes('未收之免費款自此只剩tidepool-alpha-free'),
                blk.includes('未測項(R-OCFREE-2⑧): flint-v1.1之脈絡長度(隱私)、subq-savant之約100萬以上脈絡'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })

        it('providers.mjs檔頭2026-12-13 dai1139c紀錄: ①收錄muse-ember Go(四項實測數字、key#1、與dai1139之差異原因未查明、脈絡引oc:版)②移除4條付費ocgo:(使用者裁定原話、Model access is disabled、官方Go型錄單價與月額逐款、零改動其餘)③條數41 → 38與對1.0.153之37 → 38(R-OCGO-1⑩)', function() {
            let a = src.indexOf('//   2026-12-13 dai1139c之收錄與移除(第三輪;')
            let b = src.indexOf('// 【使用方式】')
            let blk = a >= 0 && b > a ? src.slice(a, b) : ''
            let r = [
                blk !== '',
                blk.includes('①收錄ocgo:opencode-go/muse-ember-1.1-free為最末ocgo:(接在subq-savant-1.4-free之後)') && blk.includes('以key#1依條目原樣') && blk.includes('簡答4.0s(回OK)、推理題4.2s答對(23)、read工具讀相對路徑5.6s正確、寫檔金絲雀8.8s未落地') && blk.includes('key#2未用'),
                blk.includes('兩次結果之差異原因未查明(推測為工作區之Go模型存取設定其間已開, 未證)') && blk.includes('脈絡長度未重測, 引同名oc:版(1,029,714 token答對)'),
                blk.includes('②移除4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor)') && blk.includes('使用者2026-12-13裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」') && blk.includes('兩個工作區皆回「Model access is disabled」'),
                //官方Go型錄之單價與月額逐款(入／快取讀／出, 每百萬token美元; 月額)
                ['deepseek-v4.1-flash $0.15／$0.003／$0.60、月額$100', 'mimo-v2.6-flash $0.14／$0.0028／$0.28、月額$60', 'qwen3.8-flash $0.15／$0.016／$0.47、月額$30', 'minimax-m3.1-flash $0.15／$0.015／$0.60、月額$20', 'muse-spark-1.3-contributor $0.10／$0.002／$0.20、月額$60'].every((s) => blk.includes(s)),
                blk.includes('移除只刪此4條, 其餘條目之內容與相對順序零改動') && blk.includes('pick指名此4個id者列入missing'),
                blk.includes('③條數: 內建providers 41 → 38條(oc:opencode/*維持10條; ocgo: 8 → 5條; 未設OPENCODE_GO_KEYS者維持33條)') && blk.includes('對已發布1.0.153之37條為37 → 38條(oc 7 → 10、ocgo 7 → 5、未設者30 → 33)'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('resolveProviders.mjs之JSDoc與outputTokenMax.mjs之註解隨條數同步(內建條目共42條〔2026-12-23 da1472: 41 − agy兩條下架 + fable-5.2三條; 此前2026-12-19 da1374: 40 + agy:gemini-helium-high為41條; 此前2026-12-17 da1295: 41 − muse-ember Go版為40條;此前2026-12-15 lh1252: 39 + 兩條CLI訂閱條目為41條; 此前2026-12-14 dai1148c: 38 + beam-contributor為39條; 此前2026-12-13 dai1139c: 41 + muse-ember Go版 − 4條付費ocgo:為38條〕; 明給32000者四條)', function() {
            let rp = read('src/resolveProviders.mjs')
            let ot = read('src/outputTokenMax.mjs')
            assert.strict.deepEqual([rp.includes('內建條目共42條〔含5條OpenCode Go之ocgo:'), rp.includes('內建條目共41條〔含5條OpenCode Go之ocgo:'), rp.includes('內建條目共40條〔含5條OpenCode Go之ocgo:'), rp.includes('內建條目共41條〔含6條OpenCode Go之ocgo:'), rp.includes('內建條目共39條〔含6條OpenCode Go之ocgo:'), rp.includes('內建條目共41條〔含8條OpenCode Go之ocgo:'), /flint-v1\.1-free/.test(ot)], [true, false, false, false, false, false, true])
        })

        it('README行為變更第125條(2026-12-13 dai1139b改寫、dai1139c再改): 新增五條且移除四條付費ocgo:、排序依實測且不依隱私、官方Privacy原文逐字(含Go版muse-ember)、不再有「勿走這三條」、實測範圍(subq只測到約100萬、flint脈絡長度補測)、REST 429不收zen:版、muse Go由未收改已收(dai1139c以key#1四項皆過)、使用上限、對1.0.153之37 → 38、tidepool重測仍失敗與下游提醒、移除4條之改前改後與須做之事', function() {
            let t = read('README.md')
            let r = [
                t.includes('**1.0.154（dai1139、dai1139b 與 dai1139c，使用者明示收錄並訂常設規則，2026-12-13；新增 5 個、移除 4 個內建條目。**含行為改變（Breaking changes）**：移除之 4 個 `ocgo:` 條目，`pick` 指名者改列入 `missing`；全取者之遞補鏈變長；內建 providers 37 → 38 條）**：'),
                t.includes('125. ①**新增內建條目 `oc:opencode/muse-ember-1.1-free`、`oc:opencode/subq-savant-1.4-free`、`oc:opencode/flint-v1.1-free`、`ocgo:opencode-go/subq-savant-1.4-free`、`ocgo:opencode-go/muse-ember-1.1-free`**'),
                t.includes('明給 `outputTokenMax: 32000`（明給此值者由三條變為四條；其值不變）'),
                t.includes('②**排序與隱私**（2026-12-13 dai1139b 改寫；') && t.includes('`muse-ember-1.1-free` → `subq-savant-1.4-free` → `flint-v1.1-free`') && t.includes('三條之間**不依隱私字樣**'),
                t.includes('「Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.」') && t.includes('「SubQ Savant 1.4 Free: Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.」') && t.includes('「Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.」'),
                !t.includes('敏感內容、個人資料、專案程式碼勿走這三條'),
                t.includes('**只測到約 100 萬，未測到型錄上限 4,194,304**') && t.includes('`flint-v1.1-free`（dai1139b 補測）條目原樣 109,261 token') && t.includes('252,781 token（96.4%）') && t.includes('268,461 token 時伺服器回 400 `ContextOverflowError`'),
                t.includes('故不收 `zen:` 版'),
                //④(dai1139c改寫): muse Go由「未收」改為「已收」; dai1139當日兩把金鑰皆Model access is disabled, dai1139c以key#1依條目原樣四項皆過
                t.includes('④**`ocgo:opencode-go/muse-ember-1.1-free` 之收錄**（dai1139c 改寫；dai1139 當時未收）') && t.includes('兩把已訂閱金鑰各實測皆回 `Model access is disabled`') && t.includes('依帳本 R-OCGO-1⑩ 當時不收') && t.includes('以第一把金鑰依條目原樣實測四項（簡答、推理題、read、寫檔金絲雀）皆通過') && !t.includes('工作區開啟後重測。'),
                t.includes('Go 版 `muse-ember`（〈Go privacy〉）「Muse Ember 1.1 Free: Free for a limited time. No data training: your prompts and completions are not used to train models. Data is retained for 30 days. Availability is limited to regions permitted by Meta’s Geographic Use Policy.」'),
                t.includes('僅限部分地區供應，且與 `subq-savant-1.4-free` 皆各有每日請求上限'),
                t.includes('內建 providers 37 → 38 條（其中 `ocgo:` 7 → 5 條、`oc:opencode/*` 7 → 10 條；未設 `OPENCODE_GO_KEYS` 者 30 → 33 條）'),
                t.includes('下游若以目錄導出免費名單') && t.includes('可送何種資料由使用端自行決定，本套件不代為取捨'),
                t.includes('⑦**`tidepool-alpha-free` 重測仍失敗（不收）**'),
                //⑧(dai1139c): 移除4條付費ocgo:——依據、官方Go型錄單價與月額、改前／改後／須做之事、pick列入missing
                t.includes('⑧**移除 4 個付費 `ocgo:` 條目**（dai1139c；2026-12-13；Breaking change）'),
                t.includes('「非免費,除 muse 外 CP 值不如 deepseek;muse 不是免費即不收」') && t.includes('兩個工作區皆回 `Model access is disabled`'),
                ['`ocgo:opencode-go/minimax-m3.1-flash`', '`ocgo:opencode-go/qwen3.8-flash`', '`ocgo:opencode-go/mimo-v2.6-flash`', '`ocgo:opencode-go/muse-spark-1.3-contributor`'].every((s) => t.includes('⑧**移除 4 個付費 `ocgo:` 條目**') && t.slice(t.indexOf('⑧**移除 4 個付費 `ocgo:` 條目**')).includes(s)),
                t.includes('**改前**：`pick` 指名這 4 個 id 者展開為條目') && t.includes('**改後**：這 4 個 id 列入 `missing`') && t.includes('**使用端須做**'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('sgud同步: 帳本R-OCFREE-2與R-OCGO-1記本輪收錄與對應測試、state_freestanding(原state_dai1139)記現況且state.md索引之', function() {
            let free = read('sgud/rule/rulebook_opencodefree.md')
            let go = read('sgud/rule/rulebook_opencodego.md')
            let st = read('sgud/state/state_freestanding.md') //2026-12-13 sgud整理: 原state_dai1139.md逐字併入此類型檔
            let idx = read('sgud/state/state.md')
            let r = [
                free.includes('2026-12-13 dai1139') && free.includes('test/unit-providersMuseSubqFlintFree.test.mjs') && free.includes('muse-ember-1.1-free'),
                go.includes('2026-12-13 dai1139') && go.includes('ocgo:opencode-go/subq-savant-1.4-free') && go.includes('Model access is disabled'),
                st.includes('41') && st.includes('test/unit-providersMuseSubqFlintFree.test.mjs'),
                idx.split('\n').some((l) => l.includes('2026-12-13 dai1139(第 1139 項') && l.includes('state_freestanding.md')),
            ]
            assert.strict.deepEqual(r, [true, true, true, true])
        })

    })

})
