import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import { readmeTotals, countsOf, scaleSentenceOf } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersFlintFreeRemoved.test.mjs — oc:opencode/flint-40b-free因上游下架自內建目錄移除(2026-12-10 dai1063; 帳本 sgud/rule/rulebook_opencodefree.md R-OCFREE-2①)
//
// 規格來源(主控任務20261210091539之dai1063〈要做〉1～4、〈完成條件〉、〈不得改變〉): 主控每日連網檢查回NG「目錄收了不在當日opencode models之免費條目(須下架並記於providers.mjs檔頭): opencode/flint-40b-free」,
//   即連網守門test/api-providersOpencodeFree.test.mjs之同一判定。帳本R-OCFREE-2①: 下架須(a)`opencode models opencode --refresh`已無此id(查兩次)且(b)依條目呼叫約2s即回UnknownError——本輪兩者皆實查成立。
//   F1 目錄內無id／model為flint-40b-free之條目; 亦未改收型錄新見之flint-v1.1-free(不以名稱推測為改名, 未實測不收);
//   F2 指名已移除之id者: pick列入missing(不拋、不靜默展開)、resolveCatalogue同; patch指名者靜默無作用;
//   F3 條數與相對順序: 內建providers 39 → 38(oc:opencode/* 9 → 8); 未設OPENCODE_GO_KEYS者32 → 31; hy4-flash-free之後即接nemotron-3.5-lightning-free; 其餘條目欄位值不變(含仍明給outputTokenMax 32000之三條);
//   F4 文件: providers.mjs檔頭2026-12-10下架紀錄(日期、opencode版本、(a)兩次結果、(b)次數與失敗形狀、39 → 38、未收新款)、原位置之移除註記;
//      其他條目註解中以flint為參照之說法改為不依賴已移除條目之敘述(nemotron-3.5-lightning-free、iceman-free、iceman-contributor-free、outputTokenMax.mjs、filterOpencodeFree.mjs、hy4-flash-free之排序註解);
//   F5 README: 第123條、Options表之32000條目句、量級感受38／31; resolveProviders之JSDoc範例38。
// 本檔之條數原為本輪規格之字面(39 → 38); 2026-12-13 dai1136(seaglass-alpha-free下架, 38 → 37)起F3、F5之條數與oc:opencode/*清單改由目錄／README推得(test/tools/catalogScaleForTest.mjs; 清單取2026-12-10之8條中仍在者之相對順序)。
// 其他測試檔之附帶條數亦改由目錄／README推得。全部不連網、不呼叫任何AI模型。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let ID = 'oc:opencode/flint-40b-free'
let MODEL = 'opencode/flint-40b-free'

let providersSrc = readSrc('../src/providers.mjs')
let readme = readSrc('../README.md')

//2026-12-10移除後之oc:opencode/*(依目錄順序; 取自移除前之9條去掉flint-40b-free; 2026-12-13 dai1136起seaglass-alpha-free已下架, 本清單僅作「其中仍在者之相對順序不變」之比較基準)
let OC_IDS_20261210 = [
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    'oc:opencode/seaglass-alpha-free',
]

//條目之原始碼區塊(自「id: '<id>'」至該物件結束)
let entrySrc = (id) => {
    let i = providersSrc.indexOf(`id: '${id}'`)
    let j = providersSrc.indexOf('\n    },', i)
    return i >= 0 && j > i ? providersSrc.slice(i, j) : ''
}


describe('oc:opencode/flint-40b-free因上游下架移除(2026-12-10 dai1063)', function() {

    cliGuard()

    describe('已移除(F1)', function() {

        it('目錄內無id或model為flint-40b-free之條目; 含flint之條目只有flint-v1.1-free(2026-12-13 dai1139經實測後另行收錄之不同id, 不以名稱推測為改名; 2026-12-10當時為無任何含flint之條目)', function() {
            let r = [
                providers.some((p) => p.id === ID),
                providers.some((p) => p.model === MODEL),
                providers.filter((p) => /flint/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id),
            ]
            assert.strict.deepEqual(r, [false, false, ['oc:opencode/flint-v1.1-free']])
        })

        it('條目區塊已自原始碼移除(無id字面之物件); 原位置(glm下架註記之後、nemotron兩條之前)留一行移除註記', function() {
            let note = '//(oc:opencode/flint-40b-free: 2026-10-30新增〔依條目慣例實測後收〕, 2026-12-10 dai1063因已自官方Console型錄與`opencode models --refresh`清單消失、依條目呼叫2次皆約2s即回UnknownError而移除〔R-OCFREE-2①兩條件同時成立〕'
            let a = providersSrc.indexOf('//(oc:opencode/glm-5.3-flash-free已於2026-11-18下架並移除')
            let b = providersSrc.indexOf(note)
            let c = providersSrc.indexOf('id: \'oc:opencode/nemotron-3.5-lightning-free\'')
            let r = [providersSrc.includes(`id: '${ID}'`), providersSrc.includes(`model: '${MODEL}'`), a >= 0 && b > a && c > b]
            assert.strict.deepEqual(r, [false, false, true])
        })

    })

    describe('指名已移除之id(F2)', function() {

        it('resolveProviders之pick: 該id列入missing、不進providers、不列skipped; 同時指名之在場條目照常展開', function() {
            let r = resolveProviders(providers, { env: {}, pick: [ID, 'oc:opencode/hy4-flash-free'] })
            assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [[ID], ['oc:opencode/hy4-flash-free'], []])
        })

        it('resolveCatalogue({ pick: [該id] }): providers為空、該id列入missing、不拋', function() {
            let { resolved } = resolveCatalogue({ pick: [ID], env: {} })
            assert.strict.deepEqual([resolved.providers.length, resolved.skipped, resolved.missing], [0, [], [ID]])
        })

        it('patch指名該id: 靜默無作用(不拋錯、不新增條目; 全取結果與不給patch者相同)', function() {
            let r1 = resolveProviders(providers, { env: {}, patch: { [ID]: { timeoutMs: 1234 } } })
            let r2 = resolveProviders(providers, { env: {} })
            let ids1 = r1.providers.map((p) => p.id)
            assert.strict.deepEqual([ids1.includes(ID), ids1, r1.providers.some((p) => p.timeoutMs === 1234)], [false, r2.providers.map((p) => p.id), false])
        })

    })

    describe('條數與相對順序(F3)', function() {

        it('內建providers條數＝README量級感受所載(id唯一; 2026-12-10為39 → 38, 條數由目錄／README推得不硬寫); oc:opencode/*為2026-12-10紀錄之8條中仍在者(相對順序不變)且連續相鄰; 全取而未設OPENCODE_GO_KEYS者少Go條目(全列入skipped), 備齊金鑰者全數上陣', function() {
            let ids = providers.map((p) => p.id)
            let oc = ids.filter((id) => id.startsWith('oc:opencode/'))
            let first = ids.indexOf(oc[0])
            let t = readmeTotals()
            let go = providers.filter((p) => p.envVar === 'OPENCODE_GO_KEYS').length
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r1 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', OPENCODE_GO_KEYS: 'x5', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r = [
                ids.length,
                new Set(ids).size,
                oc.filter((id) => OC_IDS_20261210.includes(id)),
                oc.every((id, i) => ids.indexOf(id) === first + i),
                r0.providers.length,
                r1.providers.length,
            ]
            assert.strict.deepEqual(r, [t.total, t.total, OC_IDS_20261210.filter((id) => oc.includes(id)), true, t.total - go, t.total])
        })

        it('原夾flint-40b-free之兩條現相鄰: hy4-flash-free之後即nemotron-3.5-lightning-free', function() {
            let ids = providers.map((p) => p.id)
            assert.strict.deepEqual(ids[ids.indexOf('oc:opencode/hy4-flash-free') + 1], 'oc:opencode/nemotron-3.5-lightning-free')
        })

        it('註解改寫不改欄位值(〈不得改變〉): nemotron-3.5-lightning-free條目原樣; 明給outputTokenMax 32000者恰為nemotron-3.5-lightning-free、iceman-free、flint-v1.1-free(2026-12-13 dai1139新增, dai1139b起排在iceman-free之後)、iceman-contributor-free四條(依目錄順序; 2026-12-10時為三條)', function() {
            let p = providers.find((x) => x.id === 'oc:opencode/nemotron-3.5-lightning-free')
            let pinned = providers.filter((x) => x.outputTokenMax === 32000).map((x) => x.id)
            assert.strict.deepEqual([p, pinned], [
                {
                    id: 'oc:opencode/nemotron-3.5-lightning-free',
                    model: 'opencode/nemotron-3.5-lightning-free',
                    kind: 'opencode',
                    provider: 'opencode',
                    useStoredAuth: false,
                    config: { permission: { edit: 'deny', bash: 'ask' } },
                    outputTokenMax: 32000,
                },
                ['oc:opencode/nemotron-3.5-lightning-free', 'oc:opencode/iceman-free', 'oc:opencode/flint-v1.1-free', 'ocgo:opencode-go/iceman-contributor-free'],
            ])
        })

    })

    describe('文件(F4、F5)', function() {

        it('檔頭下架紀錄2026-12-10: 起因、opencode 1.19.6、(a)--refresh兩次13個無此id與removed恰此1條、(b)2次約2s UnknownError與ProviderModelNotFoundError、兩條件同時成立、39 → 38、不以名稱推測改名', function() {
            let a = providersSrc.indexOf('//   2026-12-10之下架(opencode 1.19.6; 主控任務20261210091539之dai1063')
            let blk = a >= 0 ? providersSrc.slice(a, a + 4000) : ''
            let r = [
                blk.includes('即連網守門test/api-providersOpencodeFree.test.mjs之同一判定'),
                blk.includes('移除oc:opencode/flint-40b-free(2026-10-30新增)') && blk.includes('連查兩次, 兩次輸出相同、皆列13個、無此id'),
                blk.includes('`filterOpencodeFree(providers, { refresh: true })`兩次皆回removed恰此1條'),
                blk.includes('匿名GET /zen/v1/models(116個') && blk.includes('官方Go型錄(/inference/go/v1/models, 37個)亦皆無此id'),
                blk.includes('送「只回覆 OK」2次') && blk.includes('durationMs 2211與2670(約2s)皆離開碼1') && blk.includes('UnknownError「Unexpected server error」'),
                blk.includes('ProviderModelNotFoundError: Model not found: opencode/flint-40b-free'),
                blk.includes('「已自CLI清單消失」與「依條目呼叫約2s即回UnknownError」兩條件同時成立'),
                blk.includes('內建providers 39 → 38條(oc:opencode/*由9 → 8條); 其餘條目之id、內容與排序零改動'),
                blk.includes('不據以推測flint-v1.1-free為flint-40b-free之改名'),
                blk.includes('原條目欄位: model opencode/flint-40b-free、provider opencode、useStoredAuth false、OC_READONLY、OC_EFFORT、outputTokenMax 32000'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-10: 清單有列而目錄未收之免費款(flint-v1.1-free、muse-ember-1.1-free、subq-savant-1.4-free、tinsel-alpha-free、tidepool-alpha-free)與其出處、皆未實測不收', function() {
            let a = providersSrc.indexOf('//   2026-12-10之下架(opencode 1.19.6')
            let blk = a >= 0 ? providersSrc.slice(a, a + 4000) : ''
            let r = [
                blk.includes('清單有列而目錄未收之免費款(皆未實測、不收'),
                blk.includes('flint-v1.1-free(Console與CLI; release 2026-12-09、context 262144、輸出262144、無檔位)'),
                blk.includes('muse-ember-1.1-free(Console、Go與CLI;'),
                blk.includes('subq-savant-1.4-free(Console、Go與CLI; status beta'),
                blk.includes('tinsel-alpha-free(僅CLI;'),
                blk.includes('tidepool-alpha-free(僅CLI; 列而不可用'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('其他條目註解不再以flint為參照(改為指向檔頭【輸出上限與截斷診斷】處置③或寫明算法); 欄位值不變', function() {
            let lightning = entrySrc('oc:opencode/nemotron-3.5-lightning-free')
            let ice = entrySrc('oc:opencode/iceman-free')
            let iceGo = entrySrc('ocgo:opencode-go/iceman-contributor-free')
            let otm = readSrc('../src/outputTokenMax.mjs')
            let fof = readSrc('../src/filterOpencodeFree.mjs')
            let r = [
                lightning.includes('理由見檔頭【輸出上限與截斷診斷】處置③') && !/flint/.test(lightning),
                ice.includes('理由見檔頭【輸出上限與截斷診斷】處置③') && !/flint/.test(ice),
                iceGo.includes('故輸入實際上限約23萬token(262144扣預留32000)') && !/flint/.test(iceGo),
                providersSrc.includes('//hy4-flash-free(2026-11-24新增, 排程第341項, 見檔頭漂移紀錄): 置於deepseek-v4.1-flash-free之後、nemotron兩條之前'),
                providersSrc.includes('③context 262144級且型錄輸出上限逾32000之條目明給outputTokenMax: 32000(現為oc:opencode/nemotron-3.5-lightning-free、oc:opencode/flint-v1.1-free、oc:opencode/iceman-free、ocgo:opencode-go/iceman-contributor-free四條)'), //2026-12-13 dai1139: 三 → 四條(新增flint-v1.1-free)
                otm.includes('(現為oc:opencode/nemotron-3.5-lightning-free、oc:opencode/flint-v1.1-free、oc:opencode/iceman-free、ocgo:opencode-go/iceman-contributor-free四條)明給outputTokenMax: 32000維持原輸入餘裕'),
                !/flint/.test(fof),
                //依賴已移除條目之舊說法皆已不在src
                ['理由同flint-40b-free', '(同flint-40b-free)', '、flint-40b-free之前', 'flint-40b-free已上線卻未收', '三條(oc:flint-40b-free'].filter((s) => providersSrc.includes(s) || otm.includes(s) || fof.includes(s)),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, []])
        })

        it('README: 第123條(移除、依據、39 → 38、pick列入missing、patch無作用、下游剔除、未收新款與不以名稱推測改名); Options表之32000條目句改為三條; 量級感受句與resolveProviders之JSDoc範例條數由目錄推得(2026-12-13 dai1136起不硬寫38／31)', function() {
            let rp = readSrc('../src/resolveProviders.mjs')
            let c = countsOf(providers)
            let r = [
                readme.includes('123. ①**移除內建條目 `oc:opencode/flint-40b-free`**（第 55 條 2026-10-30 所增）'),
                readme.includes('依條目原樣經 `dispatchOpencode` 呼叫 2 次，皆約 2 秒即回離開碼 1 之 `UnknownError`'),
                readme.includes('內建 providers 39 → 38 條（`oc:opencode/*` 9 → 8 條；未設 `OPENCODE_GO_KEYS` 者 32 → 31 條'),
                readme.includes('`resolveProviders` 的 `pick` 指名此 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此 id 者靜默無作用'),
                readme.includes('請同步剔除 `flint-40b-free`'),
                readme.includes('**不以名稱推測為 `flint-v1.1-free` 之改名**') || readme.includes('**不以名稱推測為 `flint-40b-free` 之改名**'),
                readme.includes('現為 `oc:opencode/nemotron-3.5-lightning-free`、`oc:opencode/flint-v1.1-free`、`oc:opencode/iceman-free`、`ocgo:opencode-go/iceman-contributor-free` 四條；原另有 `oc:opencode/flint-40b-free`，2026-12-10 下架'), //2026-12-13 dai1139: 三 → 四條
                !readme.includes('目錄內 `oc:flint-40b-free`、`oc:nemotron-3.5-lightning-free`、`ocgo:iceman-contributor-free` 三條故明給 `32000`'),
                readme.includes(scaleSentenceOf(c)),
                rp.includes(`// => ${c.total} [] (設.env已備齊各條目之envVar; 內建條目共${c.total}條`),
                readme.includes('55. **內建 providers 新增 `oc:opencode/flint-40b-free`**'), //第55條(歷史)仍在
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

})
