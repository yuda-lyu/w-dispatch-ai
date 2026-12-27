import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'

netGuard()


// unit-providersSeaglassFreeRemoved.test.mjs — oc:opencode/seaglass-alpha-free因上游下架自內建目錄移除(2026-12-13 dai1136; 帳本 sgud/rule/rulebook_opencodefree.md R-OCFREE-2①)
//
// 規格來源(主控任務20261213093754之dai1136〈要做〉1～4、〈完成條件〉、〈不得改變〉): 主控每日連網檢查(WDA_ONLINE_TESTS=1)回報「目錄收了不在當日opencode models之免費條目: opencode/seaglass-alpha-free」,
//   即連網守門test/api-providersOpencodeFree.test.mjs之同一判定。帳本R-OCFREE-2①: 下架須(a)`opencode models opencode --refresh`已無此id(查兩次以上)且(b)依條目呼叫約2s即回UnknownError——
//   本輪(a)實查成立(三次)、(b)因任務書禁呼模型而未驗(同2026-12-02 dai807之先例, 如實記於檔頭)。
//   S1 目錄內無id／model為seaglass-alpha-free之條目(亦無任何id／model含seaglass); 條目區塊已自原始碼移除、原位置留一行移除註記;
//   S2 指名已移除之id者: pick列入missing(不拋、不靜默展開)、resolveCatalogue同; patch指名者靜默無作用;
//   S3 條數與相對順序: 內建providers 38 → 37(oc:opencode/* 8 → 7; 未設OPENCODE_GO_KEYS者31 → 30); 其餘oc:opencode/*之相對順序不變; 最後一條oc:opencode/*之後即ocgo:條目(連續相鄰不變);
//   S4 文件(原始碼): providers.mjs檔頭2026-12-13下架紀錄(日期、opencode版本、三次清單查證、型錄查證、兩條件之成立與未驗、38 → 37、原條目實測數據與欄位、未收新款與其官方Privacy)、
//      iceman-free條目註解已不稱「兩條」; resolveProviders之JSDoc範例條數由目錄推得;
//   S5 文件(README與sgud): README第124條; 量級感受句與README所載條數由目錄推得; 帳本R-OCFREE-2之2026-12-13則與state_providers(原state_dai1136, 2026-12-13逐字併入)。
// 條數之斷言改由目錄／README推得(test/tools/catalogScaleForTest.mjs), 使日後再下架時本檔不必改條數; 本輪規格之字面(38 → 37)只出現在對README文字之核對。全部不連網、不呼叫任何AI模型。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let ID = 'oc:opencode/seaglass-alpha-free'
let MODEL = 'opencode/seaglass-alpha-free'

let providersSrc = readSrc('../src/providers.mjs')
let readme = readSrc('../README.md')

//2026-12-13移除前之oc:opencode/*(依目錄順序, 8條); 供「其餘條目之相對順序不變」之斷言(日後再增刪時僅取其仍在者比較)
let OC_BEFORE = [
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    ID,
]

//條目之原始碼區塊(自「id: '<id>'」至該物件結束)
let entrySrc = (id) => {
    let i = providersSrc.indexOf(`id: '${id}'`)
    let j = providersSrc.indexOf('\n    },', i)
    return i >= 0 && j > i ? providersSrc.slice(i, j) : ''
}


describe('oc:opencode/seaglass-alpha-free因上游下架移除(2026-12-13 dai1136)', function() {

    describe('已移除(S1)', function() {

        it('目錄內無id或model為seaglass-alpha-free之條目; 亦無任何id／model含seaglass之條目(未改收他款; 型錄無從證明是否改名, 不以名稱推測為後繼)', function() {
            let r = [
                providers.some((p) => p.id === ID),
                providers.some((p) => p.model === MODEL),
                providers.filter((p) => /seaglass/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id),
            ]
            assert.strict.deepEqual(r, [false, false, []])
        })

        it('條目區塊已自原始碼移除(無id字面之物件); 原位置(iceman-free條目之後、tidepool-alpha-free未收註記之前)留一行移除註記', function() {
            let note = '//(oc:opencode/seaglass-alpha-free: 2026-11-30 da762新增〔使用者明示收錄, 僅最小實測〕, 2026-12-13 dai1136因已自官方Console型錄、官方Go型錄與`opencode models --refresh`清單消失而移除〔R-OCFREE-2①第一條件成立; 第二條件因任務書禁呼模型而未驗〕'
            let a = providersSrc.indexOf('id: \'oc:opencode/iceman-free\'')
            let b = providersSrc.indexOf(note)
            let c = providersSrc.indexOf('//(tidepool-alpha-free未收:')
            let d = providersSrc.indexOf('//══ 以下4條為OpenCode Go') //2026-12-24: 5條改為4條(移除subq-savant-1.4-free); 2026-12-13 dai1139: 7條改為8條(新增ocgo:subq-savant-1.4-free); dai1139c: 8條改為5條(移除4條付費款、新增muse-ember-1.1-free); 2026-12-14 dai1148c: 5條改為6條(新增beam-contributor); 2026-12-17 da1295: 6條改為5條(移除muse-ember-1.1-free)
            let r = [providersSrc.includes(`id: '${ID}'`), providersSrc.includes(`model: '${MODEL}'`), a >= 0 && b > a && c > b && d > c]
            assert.strict.deepEqual(r, [false, false, true])
        })

    })

    describe('指名已移除之id(S2)', function() {

        it('resolveProviders之pick: 該id列入missing、不進providers、不列skipped; 同時指名之在場條目照常展開', function() {
            let r = resolveProviders(providers, { env: {}, pick: [ID, 'oc:opencode/iceman-free'] })
            assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [[ID], ['oc:opencode/iceman-free'], []])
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

    describe('條數與相對順序(S3)', function() {

        it('oc:opencode/*不含seaglass; 移除前8條中仍在者之相對順序不變; 全部oc:opencode/*連續相鄰, 其最後一條之後即ocgo:條目', function() {
            let ids = providers.map((p) => p.id)
            let oc = ids.filter((id) => id.startsWith('oc:opencode/'))
            let kept = OC_BEFORE.filter((id) => id !== ID)
            let idx = ids.map((id, i) => (id.startsWith('oc:opencode/') ? i : -1)).filter((i) => i >= 0)
            let last = idx[idx.length - 1]
            let r = [
                oc.includes(ID),
                oc.filter((id) => kept.includes(id)),
                idx[idx.length - 1] - idx[0] + 1 === idx.length,
                ids[last + 1].startsWith('ocgo:'),
            ]
            assert.strict.deepEqual(r, [false, kept.filter((id) => oc.includes(id)), true, true])
        })

        it('iceman-free之後不再有seaglass: 2026-12-13 dai1139b起緊接iceman-free之下一條為新收之muse-ember-1.1-free, 最後一條oc:opencode/*之下一條為ocgo:條目(未設OPENCODE_GO_KEYS時該段全列入skipped, 備齊金鑰者全數上陣)', function() {
            let ids = providers.map((p) => p.id)
            let i = ids.indexOf('oc:opencode/iceman-free')
            let lastOc = ids.reduce((m, id, k) => (id.startsWith('oc:opencode/') ? k : m), -1)
            let go = providers.filter((p) => p.envVar === 'OPENCODE_GO_KEYS').length
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r1 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', OPENCODE_GO_KEYS: 'x5', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            assert.strict.deepEqual(
                [i >= 0, ids[i + 1] === 'oc:opencode/muse-ember-1.1-free', ids[lastOc + 1].startsWith('ocgo:'), r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').length, r0.providers.length, r1.providers.length],
                [true, true, true, go, providers.length - go, providers.length],
            )
        })

        it('內建providers條數＝README量級感受所載(id唯一; 本輪38 → 37, 由目錄與README推得不硬寫); oc:opencode/*條數＝移除前8條減1', function() {
            let ids = providers.map((p) => p.id)
            let t = readmeTotals()
            let c = countsOf(providers)
            assert.strict.deepEqual([ids.length, new Set(ids).size, t.total, t.go, t.noGo], [c.total, c.total, c.total, c.go, c.noGo])
        })

        it('註解改寫不改欄位值(〈不得改變〉): iceman-free條目原樣(含outputTokenMax 32000)', function() {
            let p = providers.find((x) => x.id === 'oc:opencode/iceman-free')
            assert.strict.deepEqual(p, {
                id: 'oc:opencode/iceman-free',
                model: 'opencode/iceman-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                outputTokenMax: 32000,
            })
        })

    })

    describe('文件: 原始碼(S4)', function() {

        let HEAD = '//   2026-12-13之下架(opencode 1.19.6; 主控任務20261213093754之dai1136'

        it('檔頭下架紀錄2026-12-13: 起因、三次清單查證與removed恰此1條、型錄查證(Console／Zen／Go皆無; 未見名稱對應之id, 不推測改名)、兩條件之成立與未驗、38 → 37', function() {
            let a = providersSrc.indexOf(HEAD)
            let blk = a >= 0 ? providersSrc.slice(a, a + 5000) : ''
            let r = [
                blk.includes('即連網守門test/api-providersOpencodeFree.test.mjs之同一判定'),
                blk.includes('移除oc:opencode/seaglass-alpha-free(2026-11-30 da762依使用者明示收錄, 僅最小實測)'),
                blk.includes('`opencode models opencode --refresh`於2026-12-13 09:40(UTC+8)直接查一次、另經`filterOpencodeFree(providers, { refresh: true })`查兩次(09:40:41、09:40:43), 三次皆列11個、無此id'),
                blk.includes('removed恰此1條'),
                blk.includes('匿名GET /zen/v1/models與/inference/v1/models(皆118個)與官方Go型錄(/inference/go/v1/models, 37個)皆無任何seaglass字樣(未見名稱對應之id; 無從以型錄證明是否改名, 不以名稱推測為改名或後繼, 亦不影響下架判定'),
                blk.includes('「已自CLI清單消失」條件成立') && blk.includes('「依條目呼叫約2s即回UnknownError」條件本輪因任務書禁呼模型而未驗'),
                blk.includes('內建providers 38 → 37條(oc:opencode/*由8 → 7條; 未設OPENCODE_GO_KEYS者31 → 30條)'),
                blk.includes('其餘條目之id、內容與排序零改動'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-13: 原條目實測數據(簡答／推理題／read／寫檔金絲雀耗時、目錄欄位)、官方Privacy原文、原條目欄位、日後重收之條件', function() {
            let a = providersSrc.indexOf(HEAD)
            let blk = a >= 0 ? providersSrc.slice(a, a + 5000) : ''
            let r = [
                blk.includes('release_date 2026-11-26、推理、context 1048576、輸出上限131072、僅文字輸入、檔位minimal/low/medium/high/xhigh/max'),
                blk.includes('簡答6.1s(variant high, 回OK)、推理題9.4s答對(47)、read工具9.3s正確、寫檔金絲雀13.1s被唯讀鎖擋下未落地(errorType:\'denied\'、deniedRule bash (ls, printf \'OK\'))'),
                blk.includes('REST對照組、脈絡長度未測'),
                blk.includes('During its free period, collected data is retained and used to improve the model'),
                blk.includes('原條目欄位: model opencode/seaglass-alpha-free、provider opencode、useStoredAuth false、OC_READONLY、OC_EFFORT(不帶outputTokenMax)'),
                blk.includes('日後免費變體重新上架且實測可通時, 依收錄檢核重收即可'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-13: 清單有列而目錄未收之免費款(flint-v1.1-free、muse-ember-1.1-free、subq-savant-1.4-free、tidepool-alpha-free)與其出處、官方Privacy、皆未實測不收; tinsel-alpha-free已不列', function() {
            let a = providersSrc.indexOf(HEAD)
            let blk = a >= 0 ? providersSrc.slice(a, a + 5000) : ''
            let r = [
                blk.includes('清單有列而目錄未收之免費款(皆未實測、不收; 依R-OCFREE-2②須各項實測全數完成才收; 官方Zen〈Privacy〉2026-12-13讀取)'),
                blk.includes('flint-v1.1-free(Console與CLI;') && blk.includes('Privacy: 免費期間資料可能用於改進模型、保留30天'),
                blk.includes('muse-ember-1.1-free(Console、Go與CLI;') && blk.includes('Privacy: 不用於訓練、保留30天'),
                blk.includes('subq-savant-1.4-free(Console、Go與CLI; status beta') && blk.includes('Privacy: 不用於訓練, 但請求被保留且供應商可能審查以偵測濫用'),
                blk.includes('tidepool-alpha-free(僅CLI; 列而不可用') && blk.includes('Privacy: 免費期間資料保留並用於改進模型'),
                blk.includes('tinsel-alpha-free(2026-12-10紀錄所列, 僅CLI)本輪CLI清單已不列'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('iceman-free條目註解不再稱「兩條」(同批新增之seaglass已移除, 指向移除註記與檔頭2026-12-13紀錄); 其欄位值不變', function() {
            let a = providersSrc.indexOf('//以下iceman-free條目2026-11-30新增(主控任務20261130113736之da762')
            let b = providersSrc.indexOf('id: \'oc:opencode/iceman-free\'')
            let blk = a >= 0 && b > a ? providersSrc.slice(a, b) : ''
            let r = [
                blk.includes('同批新增之seaglass-alpha-free已於2026-12-13 dai1136因上游下架移除'),
                blk.includes('可送何種資料由使用端自行決定, 本套件不代為取捨') && !blk.includes('敏感內容、個人資料、專案程式碼勿走此條'), //2026-12-13 dai1139b: 不再替使用端取捨
                !blk.includes('此兩條') && !providersSrc.includes('//以下兩條2026-11-30新增'),
                ['seaglass'].filter((s) => entrySrc('oc:opencode/iceman-free').includes(s)),
            ]
            assert.strict.deepEqual(r, [true, true, true, []])
        })

        it('resolveProviders之JSDoc範例條數＝目錄條數(由目錄推得)', function() {
            let rp = readSrc('../src/resolveProviders.mjs')
            let c = countsOf(providers)
            assert.strict.deepEqual(
                [rp.includes(`// => ${c.total} []`), rp.includes(`內建條目共${c.total}條〔含${c.go}條OpenCode Go之ocgo:`)],
                [true, true],
            )
        })

    })

    describe('文件: README與sgud(S5)', function() {

        it('README第124條: 移除、依據(三次清單、型錄、不推測改名)、兩條件之成立與未驗、38 → 37、pick列入missing、patch無作用、下游剔除、未收新款與其Privacy', function() {
            let r = [
                readme.includes('124. ①**移除內建條目 `oc:opencode/seaglass-alpha-free`**（第 102 條 2026-11-30 所增）'),
                readme.includes('`filterOpencodeFree` 之 `removed` 恰為 `oc:opencode/seaglass-alpha-free`'),
                readme.includes('皆無任何 seaglass 字樣（未見名稱對應之 id；無從以型錄證明是否改名，不以名稱推測為改名或後繼，亦不影響下架判定）'),
                readme.includes('「依條目呼叫約 2 秒即回 `UnknownError`」條件因本輪任務書禁呼模型而未驗'),
                readme.includes('內建 providers 38 → 37 條（`oc:opencode/*` 8 → 7 條；未設 `OPENCODE_GO_KEYS` 者 31 → 30 條'),
                readme.includes('`resolveProviders` 的 `pick` 指名此 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此 id 者靜默無作用'),
                readme.includes('請同步剔除 `seaglass-alpha-free`'),
                readme.includes('②**新見而未收之免費款**（皆未實測、不收；依帳本 R-OCFREE-2② 須各項實測全數完成才收；官方〈Privacy〉2026-12-13 讀取）'),
                readme.includes('`subq-savant-1.4-free`（Console、Go 與 CLI；status beta；不用於訓練，但請求被保留且供應商可能審查以偵測濫用）'),
                readme.includes('第 123 條所列之 `tinsel-alpha-free` 本輪 CLI 清單已不列'),
                readme.includes('102. ②**新增內建條目 `oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free`**'), //第102條(歷史)仍在
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('README量級感受句與條數由目錄推得(條數與最壞時間); Options表之32000條目句為四條(seaglass原不帶outputTokenMax; 2026-12-13 dai1139新增flint-v1.1-free後由三條改四條)', function() {
            let c = countsOf(providers)
            let r = [
                readme.includes(scaleSentenceOf(c)),
                readme.includes('現為 `oc:opencode/nemotron-3.5-lightning-free`、`oc:opencode/flint-v1.1-free`、`oc:opencode/iceman-free`、`ocgo:opencode-go/iceman-contributor-free` 四條'),
                providers.filter((x) => x.outputTokenMax === 32000).map((x) => x.id),
            ]
            //2026-12-13 dai1139b: 目錄順序為iceman-free在前、flint-v1.1-free在後(README該句只列舉四條, 其排列不隨目錄順序)
            assert.strict.deepEqual(r, [true, true, ['oc:opencode/nemotron-3.5-lightning-free', 'oc:opencode/iceman-free', 'oc:opencode/flint-v1.1-free', 'ocgo:opencode-go/iceman-contributor-free']])
        })

        it('帳本R-OCFREE-2載2026-12-13下架則與現況則; state_providers(原state_dai1136)載本輪現況(下架依據、條數、未收新款、下游同步)', function() {
            //2026-12-26起帳本依類型分冊(rulebook_opencodefree.md另有_log): 讀全部rulebook*.md依檔名排序合併後比對, 主檔rulebook.md須存在
            let files = fs.readdirSync(fileURLToPath(new URL('../sgud/rule', import.meta.url))).filter((f) => /^rulebook.*\.md$/.test(f)).sort()
            assert.ok(files.includes('rulebook.md'), 'sgud/rule/rulebook.md不存在')
            let rb = files.map((f) => readSrc(`../sgud/rule/${f}`)).join('\n')
            let st = readSrc('../sgud/state/state_providers.md') //2026-12-13 sgud整理: 原state_dai1136.md逐字併入此類型檔
            let idx = readSrc('../sgud/state/state.md')
            let r = [
                rb.includes('**2026-12-13 下架(dai1136;') && rb.includes('`oc:opencode/seaglass-alpha-free`(2026-11-30 da762 依使用者明示收錄'),
                rb.includes('**現況(2026-12-13 dai1136 起;opencode 1.19.6)**'),
                rb.includes('對應測試(2026-12-13 dai1136 追加)') && rb.includes('test/unit-providersSeaglassFreeRemoved.test.mjs'),
                st.includes('# 現況(state)——dai1136:`oc:opencode/seaglass-alpha-free` 因上游下架移除(2026-12-13)'),
                st.includes('R-OCFREE-2①') && st.includes('未收錄之新款') && st.includes('下游同步'),
                idx.split('\n').some((l) => l.includes('2026-12-13 dai1136(第 1136 項') && l.includes('state_providers.md')),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

})
