import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import { countsOf, scaleSentenceOf, readmeTotalsOf } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersBeamFreeRemoved.test.mjs — beam-free 之兩條目因上游下架自內建目錄移除(2026-12-02 dai807; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1⑩、rulebook_opencodefree.md R-OCFREE-2①)
//
// 規格來源(主控任務20261202110008之dai807〈要做〉1～3): 主控08:57全庫連動之跟跑測試2 failing, 兩案皆連網守門——
//   test/api-providersOpencodeGo.test.mjs〔ocgo:opencode-go/beam-free不在官方Go型錄〕、test/api-providersOpencodeFree.test.mjs〔oc:opencode/beam-free不在當日opencode models〕。
//   帳本: 下架(目錄移除)＝清單已不列(R-OCFREE-2①清單條件; R-OCGO-1⑩公開型錄不列); 紅燈意謂目錄收了已下架之model, 不是程式缺陷;
//   後繼者／新出現的同類模型不得未經⑩之金鑰實測即收, 亦不得以名稱推測為改名(2026-12-02 型錄新見之beam-contributor屬此類, 不收)。
//   R1 目錄內無任何id／model含beam(兩條皆移除; 未改收beam-contributor);
//   R2 指名已移除之id者: pick列入missing(不拋、不靜默展開), 即使備齊OPENCODE_GO_KEYS亦然; patch指名者靜默無作用;
//   R3 條數與相對順序: 內建providers 41 → 39(oc:opencode/* 10 → 9、ocgo: 8 → 7); 未設OPENCODE_GO_KEYS者33 → 32條; 其餘條目之id與相對順序不變;
//   R4 文件: providers.mjs檔頭漂移紀錄2026-12-02(Go段與Console段各一則)、未收清單28個含beam-contributor及其不收之依據、原條目位置之移除註記; README第110條、量級感受、Go段條目表;
//   R5 範例: README、g.mjs與JSDoc範例不再以已下架之opencode/beam-free為呼叫對象或以ocgo:opencode-go/beam-free為pick對象。
// 全部不連網、不呼叫任何AI模型。「目錄 ⊆ 當日清單」之連網比對在 test/api-providersOpencodeGo.test.mjs 與 test/api-providersOpencodeFree.test.mjs。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let OC_BEAM = 'oc:opencode/beam-free'
let GO_BEAM = 'ocgo:opencode-go/beam-free'
let REMOVED = [OC_BEAM, GO_BEAM]

let providersSrc = readSrc('../src/providers.mjs')
let readme = readSrc('../README.md')

//2026-12-02 dai807之後, 目錄中其餘條目之id(依目錄順序; 供「其餘條目之id與相對順序不變」之斷言, 取自移除前之目錄去掉兩條)
//2026-12-10 dai1063: oc:opencode/flint-40b-free(原夾於hy4-flash-free與nemotron-3.5-lightning-free之間)因上游下架移除, 自本清單刪去(見unit-providersFlintFreeRemoved); 條數改由清單與README推得
//2026-12-13 dai1136: oc:opencode/seaglass-alpha-free(原殿後於iceman-free之後)因上游下架移除, 自本清單刪去(見unit-providersSeaglassFreeRemoved)
//2026-12-13 dai1139: 新增oc:opencode/muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free與ocgo:opencode-go/subq-savant-1.4-free, 見unit-providersMuseSubqFlintFree;
//2026-12-13 dai1139b: 依使用者常設規則改序——三條oc:接在iceman-free之後(依序muse → subq → flint), ocgo:之subq接在muse-spark-1.3-contributor之後, 見unit-providersFreeStandingRule
//2026-12-13 dai1139c: 移除4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor)並新增ocgo:opencode-go/muse-ember-1.1-free(最末), ocgo:餘5條, 見unit-providersFreeStandingRule、unit-providersMuseSubqFlintFree
//2026-12-24: oc:opencode/subq-savant-1.4-free與ocgo:opencode-go/subq-savant-1.4-free因上游下架移除, 自兩份清單刪去(見unit-providersSubqFreeRemoved)
//2026-12-31: 新增oc:opencode/crux-alpha-free(最末oc:), 見unit-providersCruxAlphaFree
let OC_IDS = [
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    'oc:opencode/muse-ember-1.1-free',
    'oc:opencode/flint-v1.1-free',
    'oc:opencode/crux-alpha-free',
]
let GO_IDS = [
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    'ocgo:opencode-go/beam-contributor', //2026-12-14 dai1148c: 重測通過而收錄為最末條(見unit-providersBeamContributorGo); 與已下架之beam-free為不同id; 2026-12-17 da1295: 其前之ocgo:muse-ember-1.1-free因官方Go型錄已無而移除(見unit-providersMuseGoFreeRemoved)
]


describe('beam-free之兩條目(oc:opencode/beam-free、ocgo:opencode-go/beam-free)因上游下架移除(2026-12-02 dai807)', function() {

    cliGuard()

    describe('已移除(R1)', function() {

        it('目錄內無beam-free之條目(以id與model兩種鍵皆查無); 含beam者恰為2026-12-14 dai1148c重測通過後收錄之beam-contributor(不同id, 非改名; 2026-12-02至12-13間須金鑰實測才能判定而未收)', function() {
            let byId = REMOVED.map((id) => providers.some((p) => p.id === id))
            let byModel = ['opencode/beam-free', 'opencode-go/beam-free'].map((m) => providers.some((p) => p.model === m))
            let anyBeam = providers.filter((p) => /beam/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id)
            assert.strict.deepEqual([byId, byModel, anyBeam], [[false, false], [false, false], ['ocgo:opencode-go/beam-contributor']])
        })

        it('條目區塊已自原始碼移除(無id字面之物件), 原位置各留一行移除註記', function() {
            let r = [
                providersSrc.includes(`id: '${OC_BEAM}'`),
                providersSrc.includes(`id: '${GO_BEAM}'`),
                providersSrc.includes('//(oc:opencode/beam-free: 2026-10-18新增〔使用者指示〕, 2026-12-02 dai807因已自官方Console型錄、`opencode models --refresh`清單與Go型錄消失而移除'),
                providersSrc.includes('//(ocgo:opencode-go/beam-free: 2026-11-03 da65收錄為本群首條, 2026-12-02 dai807因已不在官方Go型錄而移除〔R-OCGO-1⑩〕'),
            ]
            assert.strict.deepEqual(r, [false, false, true, true])
        })

    })

    describe('指名已移除之id(R2)', function() {

        it('resolveProviders之pick: 兩id列入missing、不進providers、不列skipped(即使備齊OPENCODE_GO_KEYS); 同時指名之在場條目照常展開', function() {
            let env = { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }
            let r = resolveProviders(providers, { env, pick: [...REMOVED, 'oc:opencode/deepseek-v4.1-flash-free', 'ocgo:opencode-go/deepseek-v4.1-flash'] })
            assert.strict.deepEqual(
                [r.missing, r.providers.map((p) => p.id), r.skipped],
                [REMOVED, ['oc:opencode/deepseek-v4.1-flash-free', 'ocgo:opencode-go/deepseek-v4.1-flash'], []],
            )
        })

        it('resolveCatalogue({ pick: 兩id }): 即使備齊OPENCODE_GO_KEYS, providers為空、兩id列入missing、不拋', function() {
            let { resolved } = resolveCatalogue({ pick: REMOVED, env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
            assert.strict.deepEqual([resolved.providers.length, resolved.skipped, resolved.missing], [0, [], REMOVED])
        })

        it('patch指名兩id: 靜默無作用(不拋錯、不新增條目; 全取結果與不給patch者相同)', function() {
            let env = { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }
            let r1 = resolveProviders(providers, { env, patch: { [OC_BEAM]: { timeoutMs: 1234 }, [GO_BEAM]: { timeoutMs: 1234 } } })
            let r2 = resolveProviders(providers, { env })
            let ids1 = r1.providers.map((p) => p.id)
            assert.strict.deepEqual([REMOVED.some((id) => ids1.includes(id)), ids1, r1.providers.some((p) => p.timeoutMs === 1234)], [false, r2.providers.map((p) => p.id), false])
        })

    })

    describe('條數與相對順序(R3)', function() {

        it('oc:opencode/*恰為OC_IDS(2026-12-02為9條; 2026-12-10 dai1063移除flint-40b-free後8條; 2026-12-13 dai1136移除seaglass-alpha-free後7條; 同日dai1139新增muse-ember、subq-savant、flint-v1.1後10條, dai1139b起接在iceman-free之後; 2026-12-24移除subq-savant-1.4-free後9條)且連續相鄰; ocgo:恰為4條(dai1139新增subq-savant-1.4-free後8條, dai1139c移除4條付費款並新增muse-ember-1.1-free後5條, 2026-12-14 dai1148c新增beam-contributor後6條, 2026-12-17 da1295移除muse-ember-1.1-free後5條, 2026-12-24移除subq-savant-1.4-free後4條; 此前7條)且依序為GO_IDS(連續相鄰, 緊接最後一條oc:opencode/*之後、agy:之前)', function() {
            let ids = providers.map((p) => p.id)
            let oc = ids.filter((id) => id.startsWith('oc:opencode/'))
            let go = ids.filter((id) => id.startsWith('ocgo:'))
            let firstOc = ids.indexOf(OC_IDS[0])
            let firstGo = ids.indexOf(GO_IDS[0])
            let r = [
                oc,
                go,
                OC_IDS.every((id, i) => ids.indexOf(id) === firstOc + i),
                GO_IDS.every((id, i) => ids.indexOf(id) === firstGo + i),
                ids[firstGo - 1] === OC_IDS[OC_IDS.length - 1],
                ids[firstGo + GO_IDS.length].startsWith('agy:'),
            ]
            assert.strict.deepEqual(r, [OC_IDS, GO_IDS, true, true, true, true])
        })

        it('內建providers條數＝README量級感受所載(2026-12-02為39條; 2026-12-10 dai1063後38條; 2026-12-13 dai1136後37條)且id唯一; 全取而未設OPENCODE_GO_KEYS者少Go條目7條(全列入skipped); 備齊金鑰者全數上陣', function() {
            let ids = providers.map((p) => p.id)
            let t = readmeTotalsOf(readme)
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r1 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', OPENCODE_GO_KEYS: 'x5', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r = [ids.length, new Set(ids).size, r0.providers.length, r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').length, r1.providers.length]
            assert.strict.deepEqual(r, [t.total, t.total, t.noGo, GO_IDS.length, t.total])
        })

        it('在場之beam-free鄰近條目欄位不變: oc:opencode/mimo-v2.6-flash-free與oc:opencode/deepseek-v4.1-flash-free現相鄰(原夾beam-free); Go首條改為deepseek-v4.1-flash且欄位原樣', function() {
            let ids = providers.map((p) => p.id)
            let i = ids.indexOf('oc:opencode/mimo-v2.6-flash-free')
            let deep = providers.find((p) => p.id === 'ocgo:opencode-go/deepseek-v4.1-flash')
            assert.strict.deepEqual(
                [ids[i + 1], deep.model, deep.provider, deep.envVar, deep.detectTruncation, deep.extraArgs],
                ['oc:opencode/deepseek-v4.1-flash-free', 'opencode-go/deepseek-v4.1-flash', 'opencode-go', 'OPENCODE_GO_KEYS', true, ['--variant', 'high']],
            )
        })

    })

    describe('文件(R4)', function() {

        it('檔頭Go段漂移紀錄2026-12-02: 起因(兩個連網守門)、型錄35個與Console 108個、beam-free已無、beam-contributor新見而不收之依據(單價0、monthly_usage null、id不帶free、須金鑰實測)、兩條移除與條數41 → 39、35＝已收7＋未收28', function() {
            let a = providersSrc.indexOf('【Go型錄漂移紀錄】2026-12-02(主控任務20261202110008之dai807;')
            let blk = a >= 0 ? providersSrc.slice(a, a + 6000) : ''
            let r = [
                blk.includes('test/api-providersOpencodeGo.test.mjs〔ocgo:opencode-go/beam-free不在官方Go型錄〕') && blk.includes('test/api-providersOpencodeFree.test.mjs〔oc:opencode/beam-free不在當日opencode models〕'),
                blk.includes('公開Go型錄35個(2026-12-02 03:02 UTC), 含free者只剩iceman-contributor-free, 已無beam-free') && blk.includes('公開Console型錄(/zen/v1/models)108個, 無任何beam字樣'),
                blk.includes('新增beam-contributor(release 2026-12-01, canonical_id reflection/beam-1.0-501b-a23b'),
                blk.includes('go.monthly_usage為null〔與iceman-contributor-free同形〕') && blk.includes('名稱無free字樣'),
                blk.includes('不以名稱推測為改名或後繼') && blk.includes('依R-OCGO-1⑩不收'),
                blk.includes('內建條目總數41 → 39(ocgo:共8 → 7條、oc:opencode/*共10 → 9條); 未設OPENCODE_GO_KEYS者33 → 32條'),
                blk.includes('公開型錄35個＝已收7個＋未收28個'),
                blk.includes('「依條目呼叫即失敗」條件本輪禁呼模型而未驗') || blk.includes('呼叫條件本輪禁呼模型未驗') || blk.includes('條件本輪禁呼模型而未驗'),
                blk.includes('未對下架id以真模型呼叫驗證'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true])
        })

        it('檔頭Console段下架紀錄2026-12-02: 起因(連網守門)、opencode models --refresh兩次無此id、removed恰此1條、oc: 10 → 9、41 → 39、其餘零改動、tidepool仍為唯一未收', function() {
            let a = providersSrc.indexOf('//   2026-12-02之下架(opencode 1.19.6; 主控任務20261202110008之dai807')
            let blk = a >= 0 ? providersSrc.slice(a, a + 2500) : ''
            let r = [
                blk.includes('test/api-providersOpencodeFree.test.mjs於主控08:57全庫連動跟跑轉紅'),
                blk.includes('移除oc:opencode/beam-free(2026-10-18新增)') && blk.includes('列11個、無此id'),
                blk.includes('`filterOpencodeFree(providers, { refresh: true })`兩次皆回removed恰此1條'),
                blk.includes('R-OCFREE-2①之「已自清單消失」條件成立') && blk.includes('本輪因禁呼模型而未驗'),
                blk.includes('內建providers 41 → 39條(oc:opencode/*由10 → 9條'),
                blk.includes('其餘條目之id、內容與排序零改動') && blk.includes('清單有列而目錄未收者仍只有tidepool-alpha-free'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true])
        })

        it('檔頭收錄範圍: 「ocgo:共7條」不含beam-free; 未收28個(對話22＋決策3＋嵌入3)含beam-contributor並註其新見與不收之理由; 2026-12-01之27個與2026-11-30之27個為括號歷史句; 歷史記載之beam-free皆標已移除', function() {
            let r = [
                providersSrc.includes('ocgo:共4條(2026-12-24起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor'), //2026-12-24: 5 → 4(移除subq-savant-1.4-free); 2026-12-13 dai1139: 7 → 8(新增subq-savant-1.4-free); dai1139c: 8 → 5(移除4條付費款、新增muse-ember-1.1-free); 2026-12-14 dai1148c: 5 → 6(新增beam-contributor); 2026-12-17 da1295: 6 → 5(移除muse-ember-1.1-free)
                providersSrc.includes('未收之其餘28個Go模型(2026-12-02型錄; 對話類22個:') && providersSrc.includes('longcat-2.5、beam-contributor; 決策類3個'),
                providersSrc.includes('(beam-contributor為2026-12-02新見之id: 型錄單價0、go.monthly_usage為null'),
                providersSrc.includes('(2026-12-01型錄時之未收27個: 同上清單去掉beam-contributor; 差異見漂移紀錄2026-12-02。)'),
                providersSrc.includes('beam-free〔已於2026-12-02自目錄移除, 此為當時記載〕＝不訓練、保留30天'),
                providersSrc.includes('Unlimited之免費期模型(iceman-contributor-free; 本表列為「∞」, 舊文件頁2026-11-07標示「不計額度」; 是否計入該共用額度未核實)'),
                providersSrc.includes('//══ 以下4條為OpenCode Go(月費訂閱)之CLI類條目('), //2026-12-24: 5 → 4; 2026-12-13 dai1139: 7 → 8; dai1139c: 8 → 5; 2026-12-14 dai1148c: 5 → 6; 2026-12-17 da1295: 6 → 5
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })

        it('README第110條: 移除二id、依據(兩份型錄與opencode models兩次)、beam-contributor不收之依據、41 → 39、pick列入missing、patch無作用、下游免費名單須剔除; 量級感受(條數由目錄推得; 2026-12-02時39條); Go段標題7條且條目表無beam-free列; 未收28個', function() {
            let r = [
                readme.includes('110. ①**移除內建條目 `ocgo:opencode-go/beam-free`、`oc:opencode/beam-free`**'),
                readme.includes('`beam-free`（`filterOpencodeFree` 之 `removed` 恰為 `oc:opencode/beam-free`）；Go 型錄含 free 者只剩 `iceman-contributor-free`'),
                readme.includes('Go 型錄另新出現 `beam-contributor`（release 2026-12-01、同為 beam 家族；型錄單價 0、`go.monthly_usage` 為 null、訓練 true、限地區），為不同 id，不以名稱推測為改名') && readme.includes('依帳本 R-OCGO-1⑩ **未收**'),
                readme.includes('內建 providers 41 → 39 條（其中 `ocgo:` 8 → 7 條、`oc:opencode/*` 10 → 9 條；未設 `OPENCODE_GO_KEYS` 者 33 → 32 條'),
                readme.includes('`resolveProviders` 的 `pick` 指名上述二 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此二 id 者靜默無作用'),
                readme.includes('下游若自備免費名單（如評比工具之預設免費模型清單）請同步剔除 `beam-free`'),
                readme.includes(scaleSentenceOf(countsOf(providers))), //2026-12-10 dai1063: 原硬寫「39條／32條」, 改由目錄推得(該日起38／31)
                readme.includes('**OpenCode Go（月費訂閱）：4 條 `ocgo:` 條目'), //2026-12-24: 5 → 4; 2026-12-13 dai1139: 7 → 8; dai1139c: 8 → 5; 2026-12-14 dai1148c: 5 → 6; 2026-12-17 da1295: 6 → 5
                !readme.includes('| `beam-free` |'),
                readme.includes('其餘 32 個 Go 模型（2026-12-17 型錄共 37 個、已收 5 個；') && readme.includes('`beam-contributor` 為 2026-12-01 新出現') && readme.includes('2026-12-14 dai1148c 以已訂閱之金鑰實測通過而收錄') && readme.includes('其餘模型數之歷史（2026-12-14 型錄時為 31 個〔已收 6 個，其時 `muse-ember-1.1-free` 仍在型錄〕，2026-12-02 型錄時為 28 個，'), //2026-12-14 dai1148c: 原「其餘 28 個 Go 模型（2026-12-02 型錄；」改為現行數並保留歷史句; 2026-12-17 da1295: 31 → 32(型錄37＝已收5＋未收32, 含付費款muse-ember-1.1)並把31個記入歷史句
                readme.includes('109. ①**移除內建條目 `ocgo:opencode-go/hungerg-free`'), //第109條(歷史)仍在
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

    describe('範例不再指向已下架之模型(R5)', function() {

        //只掃「呼叫對象」: model: 'opencode/beam-free'、pick: [... 'ocgo:opencode-go/beam-free' ...]、id: 'oc:opencode/beam-free'; 歷史／實測／變更紀錄中之字樣不在此列
        let CALL = [/model:\s*'opencode\/beam-free'/, /pick:\s*\[[^\]]*beam-free/, /id:\s*'oc:opencode\/beam-free'/, /'oc:opencode\/beam-free':/]

        it('README、g.mjs與JSDoc範例(dispatchOpencode、dispatchAiFallback、dispatchAiWkf、cooling)無已下架模型之呼叫對象; 範例改以opencode/deepseek-v4.1-flash-free', function() {
            let files = ['../README.md', '../g.mjs', '../src/dispatchOpencode.mjs', '../src/dispatchAiFallback.mjs', '../src/dispatchAiWkf.mjs', '../src/cooling.mjs']
            let r = files.map((f) => {
                let t = readSrc(f)
                return [f, CALL.filter((re) => re.test(t)).length, /opencode\/deepseek-v4\.1-flash-free/.test(t)]
            })
            //cooling.mjs以'oc:opencode/deepseek-v4.1-flash-free'為鍵(不含「opencode/deepseek…」前無冒號之字樣之別), 同樣含該子字串
            assert.strict.deepEqual(r, files.map((f) => [f, 0, true]))
        })

        it('反證掃描器有鑑別力: 對含呼叫對象之樣本字串, 四種寫法皆被抓到', function() {
            let samples = [
                `let r = await dispatchOpencode(p, { model: 'opencode/beam-free', useStoredAuth: false })`,
                `pick: ['ocgo:opencode-go/beam-free', 'ocgo:opencode-go/deepseek-v4.1-flash']`,
                `{ id: 'oc:opencode/beam-free', kind: 'opencode' }`,
                `providers: { 'oc:opencode/beam-free': { kind: 'opencode' } }`,
            ]
            assert.strict.deepEqual(samples.map((s) => CALL.some((re) => re.test(s))), [true, true, true, true])
        })

    })

})
