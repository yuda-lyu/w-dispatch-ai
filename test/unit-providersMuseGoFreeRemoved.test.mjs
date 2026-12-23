import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'

netGuard()


// unit-providersMuseGoFreeRemoved.test.mjs — ocgo:opencode-go/muse-ember-1.1-free因官方Go型錄已無此id自內建目錄移除(2026-12-17 da1295; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1⑩)
//
// 規格來源(主控任務20261217093620之da1295〈要做〉1～3、〈完成條件〉、〈不得改變〉): 主控每日連網守門(WDA_ONLINE_TESTS=1)回報test/api-providersOpencodeGo.test.mjs
//   「目錄所有ocgo:條目之model(去掉opencode-go/前綴)皆在官方Go型錄內」缺ocgo:opencode-go/muse-ember-1.1-free; 官方Go型錄(匿名GET /inference/go/v1/models)已無muse-ember-1.1-free,
//   改列付費款muse-ember-1.1(限時免費期結束)。處置: 移除該ocgo:條目; 不動oc:opencode/muse-ember-1.1-free(Console免費池, 另一條目); 不收付費款ocgo:opencode-go/muse-ember-1.1(使用者2026-12-13裁定)。
//   M1 目錄內無id／model為ocgo:opencode-go/muse-ember-1.1-free之條目(亦無任何opencode-go/muse-ember*, 付費款不收); 離線快照(官方Go型錄2026-12-17)比對: 目錄全部ocgo:條目之model皆在快照內(連網守門之離線對照);
//        條目區塊已自原始碼移除、原位置留一行移除註記;
//   M2 指名已移除之id者: pick列入missing(不拋、不靜默展開; 備齊Go金鑰時亦然)、resolveCatalogue同; patch指名者靜默無作用; 同時指名之oc:opencode/muse-ember-1.1-free照常展開;
//   M3 oc:opencode/muse-ember-1.1-free原樣(整物件)且位置不變(iceman-free之後、subq-savant之前);
//   M4 條數與相對順序: 內建providers 41 → 40(ocgo: 6 → 5、oc:opencode/*維持10條、未設OPENCODE_GO_KEYS者維持35條); ocgo:恰5條且順序為deepseek → glm → iceman-contributor → subq → beam-contributor、beam-contributor為最末ocgo:且其後為agy:;
//        其餘條目之相對順序不變; 條數之斷言由目錄／README推得(test/tools/catalogScaleForTest.mjs);
//   M5 文件(原始碼): providers.mjs檔頭2026-12-17下架紀錄(起因、公開Go型錄查證、兩條件之成立與未驗、oc:版不動之查證、不收付費款、41 → 40、原條目實測數據與欄位)、ocgo:群條數與現況句、共用說明改寫(oc:條目註解、subq Go條目註解、beam條目註解);
//   M6 文件(README與sgud): README第135條與量級感受句(條數由目錄推得)、OpenCode Go段與模型表不再列此條; 帳本R-OCGO-1之下架則與漂移紀錄、state_providers。
// 全部不連網、不呼叫任何AI模型。連網版守門見test/api-providersOpencodeGo.test.mjs(WDA_ONLINE_TESTS=1)。


//換行正規化為LF: 工作樹之src/*.mjs可為CRLF(autocrlf), 斷言內之\n以此對齊
let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')

let ID = 'ocgo:opencode-go/muse-ember-1.1-free'
let MODEL = 'opencode-go/muse-ember-1.1-free'
let OC_ID = 'oc:opencode/muse-ember-1.1-free'

let providersSrc = readSrc('../src/providers.mjs')
let readme = readSrc('../README.md')

//2026-12-17移除前之全部條目id(依目錄順序, 41條); 供「其餘條目之相對順序不變」之斷言(日後再增刪時僅取其仍在者比較)
let IDS_BEFORE = [
    'oc:agnes-ai/agnes-3.0-flash',
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    OC_ID,
    'oc:opencode/subq-savant-1.4-free',
    'oc:opencode/flint-v1.1-free',
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    'ocgo:opencode-go/subq-savant-1.4-free',
    ID,
    'ocgo:opencode-go/beam-contributor',
    'agy:gemini-3.8-flash-high',
    'agy:gemini-4-hydrogen-high',
    'agy:gemini-4-argon-high',
    'agy:gemini-4-neon-high',
    'agy:gemini-4-carbon-high',
    'agy:claude-sonnet-5-5-high',
    'agy:claude-opus-5-5-high',
    'claude:sonnet',
    'claude:opus-5.6',
    'claude:haiku-5.5',
    'codex:gpt-6-luna',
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

//官方Go型錄之離線快照(匿名GET https://opencode.ai/inference/go/v1/models, 2026-12-17 09:38 UTC+8, 37個id; 只存id, 供連網守門之離線對照; 日後型錄再變時以連網守門為準, 本快照不更新)
let GO_CATALOG_20261217 = [
    'beam-contributor',
    'claude-haiku-5-5',
    'deepseek-v4-pro',
    'deepseek-v4.1-flash',
    'deepseek-v4.1-flash-fast',
    'gemini-4-argon',
    'gemini-decision-1',
    'gemini-decision-2',
    'gemini-embedding-2',
    'glm-5.3',
    'glm-5.3-flash',
    'glm-5.4',
    'gpt-5.6-luna',
    'gpt-6-luna',
    'gpt-6-luna-decision',
    'grok-4.7',
    'hy4',
    'hy4-flash',
    'iceman-contributor-free',
    'jev-1.14',
    'kimi-k3',
    'kimi-k3.1-pro',
    'longcat-2.5',
    'mimo-v2.6-flash',
    'mimo-v2.6-pro',
    'minimax-m3',
    'minimax-m3.1-flash',
    'minimax-m4',
    'muse-ember-1.1',
    'qwen3-embedding-8b',
    'qwen3.7-plus',
    'qwen3.8-flash',
    'qwen3.8-max',
    'qwen4-max',
    'step-5',
    'subq-savant-1.4-free',
    'text-embedding-3-small',
]

//條目之原始碼區塊(自「id: '<id>'」至該物件結束)
let entrySrc = (id) => {
    let i = providersSrc.indexOf(`id: '${id}'`)
    let j = providersSrc.indexOf('\n    },', i)
    return i >= 0 && j > i ? providersSrc.slice(i, j) : ''
}

//檔頭2026-12-17下架紀錄區塊(自其標題列起至「【使用方式】」前)
let headBlock = () => {
    let a = providersSrc.indexOf('//   2026-12-17 da1295之下架(排程第1295項; 主控任務20261217093620;')
    let b = providersSrc.indexOf('// 【使用方式】', a)
    return a >= 0 && b > a ? providersSrc.slice(a, b) : ''
}


describe('ocgo:opencode-go/muse-ember-1.1-free因官方Go型錄已無此id移除(2026-12-17 da1295)', function() {

    describe('已移除(M1)', function() {

        it('目錄內無id或model為ocgo muse-ember-1.1-free之條目; 亦無任何model含opencode-go/muse-ember之條目(付費款muse-ember-1.1未收, 使用者2026-12-13裁定)', function() {
            let r = [
                providers.some((p) => p.id === ID),
                providers.some((p) => p.model === MODEL),
                providers.filter((p) => /opencode-go\/muse-ember/.test(`${p.id} ${p.model || ''}`)).map((p) => p.id),
            ]
            assert.strict.deepEqual(r, [false, false, []])
        })

        it('離線對照連網守門: 目錄全部ocgo:條目之model(去掉opencode-go/前綴)皆在官方Go型錄快照(2026-12-17)內; 快照確無muse-ember-1.1-free、確有muse-ember-1.1(付費款, 不收)', function() {
            let es = providers.filter((p) => p.id.startsWith('ocgo:'))
            let missing = es.filter((p) => !GO_CATALOG_20261217.includes(p.model.replace(/^opencode-go\//, ''))).map((p) => p.id)
            assert.strict.deepEqual(
                [es.length > 0, missing, GO_CATALOG_20261217.includes('muse-ember-1.1-free'), GO_CATALOG_20261217.includes('muse-ember-1.1'), GO_CATALOG_20261217.length],
                [true, [], false, true, 37],
            )
        })

        it('條目區塊已自原始碼移除(無id字面之物件); 原位置(ocgo:subq-savant條目之後、beam-contributor移除註記之前)留一行移除註記', function() {
            let note = '//(ocgo:opencode-go/muse-ember-1.1-free: 2026-12-13 dai1139c收錄為最末ocgo:〔key#1四項實測皆過〕, 2026-12-17 da1295因已不在官方Go型錄〔改列付費款muse-ember-1.1, 不收〕而移除〔R-OCGO-1⑩〕'
            let a = providersSrc.indexOf('id: \'ocgo:opencode-go/subq-savant-1.4-free\'')
            let b = providersSrc.indexOf(note)
            let c = providersSrc.indexOf('//(ocgo:opencode-go/beam-contributor: 2026-12-14 dai1148c收錄為本群最末條')
            let r = [providersSrc.includes(`id: '${ID}'`), providersSrc.includes(`model: '${MODEL}'`), a >= 0 && b > a && c > b]
            assert.strict.deepEqual(r, [false, false, true])
        })

    })

    describe('指名已移除之id(M2)', function() {

        it('resolveProviders之pick(備齊Go金鑰): 該id列入missing、不進providers、不列skipped; 同時指名之oc:opencode/muse-ember-1.1-free與ocgo:subq-savant照常展開', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }, pick: [ID, OC_ID, 'ocgo:opencode-go/subq-savant-1.4-free'] })
            assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id), r.skipped], [[ID], [OC_ID, 'ocgo:opencode-go/subq-savant-1.4-free'], []])
        })

        it('resolveProviders之pick(未設Go金鑰): 該id仍為missing(不是skipped, 因目錄已無此條)', function() {
            let r = resolveProviders(providers, { env: {}, pick: [ID] })
            assert.strict.deepEqual([r.missing, r.providers.length, r.skipped], [[ID], 0, []])
        })

        it('resolveCatalogue({ pick: [該id] }): providers為空、該id列入missing、不拋', function() {
            let { resolved } = resolveCatalogue({ pick: [ID], env: {} })
            assert.strict.deepEqual([resolved.providers.length, resolved.skipped, resolved.missing], [0, [], [ID]])
        })

        it('patch指名該id: 靜默無作用(不拋錯、不新增條目; 全取結果與不給patch者相同)', function() {
            let env = { OPENCODE_GO_KEYS: 'oc_sk_aaa111' }
            let r1 = resolveProviders(providers, { env, patch: { [ID]: { timeoutMs: 1234 } } })
            let r2 = resolveProviders(providers, { env })
            let ids1 = r1.providers.map((p) => p.id)
            assert.strict.deepEqual([ids1.includes(ID), ids1, r1.providers.some((p) => p.timeoutMs === 1234)], [false, r2.providers.map((p) => p.id), false])
        })

    })

    describe('oc:opencode/muse-ember-1.1-free不變(M3; 〈要做〉3)', function() {

        it('整物件原樣: 匿名、唯讀鎖、有high檔位故帶--variant high、不另設outputTokenMax; 仍在目錄', function() {
            let p = providers.find((x) => x.id === OC_ID)
            assert.strict.deepEqual(p, {
                id: OC_ID,
                model: 'opencode/muse-ember-1.1-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

        it('位置不變: 接在oc:opencode/iceman-free之後、oc:opencode/subq-savant-1.4-free之前', function() {
            let ids = providers.map((p) => p.id)
            let i = ids.indexOf(OC_ID)
            assert.strict.deepEqual([i > 0, ids[i - 1], ids[i + 1]], [true, 'oc:opencode/iceman-free', 'oc:opencode/subq-savant-1.4-free'])
        })

    })

    describe('條數與相對順序(M4)', function() {

        it('ocgo:恰5條且依序為deepseek-v4.1-flash → glm-5.3-flash → iceman-contributor-free → subq-savant-1.4-free → beam-contributor; 連續相鄰, beam-contributor為最末ocgo:且其後為agy:群組之首(2026-12-23 da1472起為Hydrogen)', function() {
            let ids = providers.map((p) => p.id)
            let go = ids.filter((id) => id.startsWith('ocgo:'))
            let idx = ids.map((id, i) => (id.startsWith('ocgo:') ? i : -1)).filter((i) => i >= 0)
            let r = [
                go,
                idx[idx.length - 1] - idx[0] + 1 === idx.length,
                ids[idx[idx.length - 1] + 1],
                ids[idx[0] - 1],
            ]
            assert.strict.deepEqual(r, [
                [
                    'ocgo:opencode-go/deepseek-v4.1-flash',
                    'ocgo:opencode-go/glm-5.3-flash',
                    'ocgo:opencode-go/iceman-contributor-free',
                    'ocgo:opencode-go/subq-savant-1.4-free',
                    'ocgo:opencode-go/beam-contributor',
                ],
                true,
                'agy:gemini-4-hydrogen-high',
                'oc:opencode/flint-v1.1-free',
            ])
        })

        it('移除前41條中仍在者之相對順序不變(其餘條目之排序零改動); 現有條目中不在移除前41條者只可能是日後新增者', function() {
            let ids = providers.map((p) => p.id)
            let kept = IDS_BEFORE.filter((id) => id !== ID)
            assert.strict.deepEqual(ids.filter((id) => kept.includes(id)), kept.filter((id) => ids.includes(id)))
        })

        it('內建providers條數＝README量級感受所載(id唯一); ocgo:條目數＝需OPENCODE_GO_KEYS者之條數; 本輪41 → 40、Go 6 → 5、未設者35不變(由目錄與README推得, 不硬寫)', function() {
            let ids = providers.map((p) => p.id)
            let t = readmeTotals()
            let c = countsOf(providers)
            assert.strict.deepEqual(
                [ids.length, new Set(ids).size, t.total, t.go, t.noGo, ids.filter((id) => id.startsWith('ocgo:')).length === c.go],
                [c.total, c.total, c.total, c.go, c.noGo, true],
            )
        })

        it('未設OPENCODE_GO_KEYS時該段全列入skipped(其數＝Go條目數), 備齊金鑰者全數上陣; 全取之遞補鏈於ocgo:群少一條', function() {
            let go = providers.filter((p) => p.envVar === 'OPENCODE_GO_KEYS').length
            let base = { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' }
            let r0 = resolveProviders(providers, { env: base })
            let r1 = resolveProviders(providers, { env: { ...base, OPENCODE_GO_KEYS: 'x5' } })
            assert.strict.deepEqual(
                [r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').length, r0.providers.length, r1.providers.length, r1.providers.filter((p) => p.id.startsWith('ocgo:')).length, r1.providers.some((p) => p.id === ID)],
                [go, providers.length - go, providers.length, go, false],
            )
        })

        it('註解改寫不改欄位值(〈不得改變〉): 其餘ocgo:條目(subq-savant、beam-contributor)原樣', function() {
            let subq = providers.find((x) => x.id === 'ocgo:opencode-go/subq-savant-1.4-free')
            let beam = providers.find((x) => x.id === 'ocgo:opencode-go/beam-contributor')
            let base = { kind: 'opencode', provider: 'opencode-go', envVar: 'OPENCODE_GO_KEYS', detectTruncation: true, config: { permission: { edit: 'deny', bash: 'ask' } }, extraArgs: ['--variant', 'high'] }
            assert.strict.deepEqual([subq, beam], [
                { id: 'ocgo:opencode-go/subq-savant-1.4-free', model: 'opencode-go/subq-savant-1.4-free', ...base },
                { id: 'ocgo:opencode-go/beam-contributor', model: 'opencode-go/beam-contributor', ...base },
            ])
        })

    })

    describe('文件: 原始碼(M5)', function() {

        it('ocgo:群現況句: 共5條(2026-12-17 da1295起)、不再列muse-ember-1.1-free, 並交代移除; 「以下5條為OpenCode Go」; 現最末為beam-contributor', function() {
            let r = [
                providersSrc.includes('//     ocgo:共5條(2026-12-17 da1295起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、subq-savant-1.4-free、beam-contributor\n'),
                providersSrc.includes('//     2026-12-17 da1295移除muse-ember-1.1-free(官方Go型錄已無此id, 改列付費款muse-ember-1.1而不收); 其餘條目之內容與相對順序零改動, 見下方漂移紀錄2026-12-17 da1295。'),
                providersSrc.includes('//══ 以下5條為OpenCode Go(月費訂閱)之CLI類條目') && !providersSrc.includes('//══ 以下6條為OpenCode Go'),
                providersSrc.includes('現最末為beam-contributor)') && !providersSrc.includes('現最末為muse-ember-1.1-free)'),
                providersSrc.includes('②5條ocgo:條目帶detectTruncation: true') && !providersSrc.includes('②6條ocgo:條目帶detectTruncation: true'),
                providersSrc.includes('其餘ocgo:模型(iceman-contributor-free、subq-savant-1.4-free; ') && providersSrc.includes('muse-ember-1.1-free已於2026-12-17 da1295自目錄移除'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-17: 起因(連網守門缺此條)、公開Go型錄查證(37個、已無此id、改列付費款、免費類只剩三款)、R-OCGO-1⑩兩條件之成立與未驗', function() {
            let blk = headBlock()
            let r = [
                blk.includes('連網守門test/api-providersOpencodeGo.test.mjs「目錄所有ocgo:條目之model皆在官方Go型錄內」缺ocgo:opencode-go/muse-ember-1.1-free'),
                blk.includes('①移除ocgo:opencode-go/muse-ember-1.1-free(2026-12-13 dai1139c收錄為最末ocgo:, 2026-12-14 dai1148c起為倒數第2條)'),
                blk.includes('公開Go型錄(匿名GET /inference/go/v1/models, 2026-12-17 09:38〔UTC+8〕'),
                blk.includes('共37個, 已無muse-ember-1.1-free, 改列muse-ember-1.1(無-free; 付費款)'),
                blk.includes('id含free或contributor者只剩beam-contributor、iceman-contributor-free、subq-savant-1.4-free(皆仍在目錄)'),
                blk.includes('修前以連網守門重現: 目錄ocgo:條目缺席者恰此1條(ocgo:opencode-go/muse-ember-1.1-free)'),
                blk.includes('公開Go型錄一項成立') && blk.includes('CLI型錄(`opencode models opencode-go --refresh --verbose`)須注入金鑰') && blk.includes('本輪任務書禁呼模型且不帶金鑰, 兩項未驗'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-17: oc:版不動之查證(filterOpencodeFree與Console／Zen型錄)、不收付費款muse-ember-1.1(使用者裁定)、pick／patch處置、41 → 40', function() {
            let blk = headBlock()
            let r = [
                blk.includes('②不動oc:opencode/muse-ember-1.1-free(Console免費池, 另一條目; 條目內容、位置不變)'),
                blk.includes('`filterOpencodeFree(providers, { refresh: true })`查, 成功、removed為空、available含opencode/muse-ember-1.1-free'),
                blk.includes('匿名GET /zen/v1/models與/inference/v1/models(皆130個)皆列muse-ember-1.1-free、不列muse-ember-1.1'),
                blk.includes('③不收付費款ocgo:opencode-go/muse-ember-1.1: 使用者2026-12-13裁定不收未選用之付費Go款') && blk.includes('新付費款之收錄須使用者裁定'),
                blk.includes('pick指名被移除之id者列入missing(不拋錯、附拼寫提示hints), patch指名者靜默無作用'),
                blk.includes('內建providers 41 → 40條(oc:opencode/*維持10條; ocgo: 6 → 5條; 未設OPENCODE_GO_KEYS者維持35條)'),
                blk.includes('其餘條目之id、內容與相對順序零改動'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('檔頭下架紀錄2026-12-17: 原條目實測數據(簡答／推理題／read／寫檔金絲雀、CLI型錄欄位)、官方Go Privacy原文、原條目欄位、日後重收之條件', function() {
            let blk = headBlock()
            let r = [
                blk.includes('簡答4.0s(回OK)、推理題4.2s答對(23)、read工具讀相對路徑5.6s正確、寫檔金絲雀8.8s未落地(ok:true、finish tool_calls'),
                blk.includes('release 2026-12-09、推理、context 1048576、輸出270000、可輸入文字／圖片／影片／PDF、檔位minimal至max'),
                blk.includes('Muse Ember 1.1 Free: Free for a limited time. No data training: your prompts and completions are not used to train models. Data is retained for 30 days. Availability is limited to regions permitted by Meta’s Geographic Use Policy.'),
                blk.includes('原條目欄位: model opencode-go/muse-ember-1.1-free、provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true、OC_READONLY、OC_EFFORT(不帶outputTokenMax)'),
                blk.includes('日後官方Go型錄重列免費款且實測可通時, 依收錄檢核重收即可'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('共用說明改寫為只述oc:版: oc:條目註解、ocgo:subq條目註解、beam條目註解不再把ocgo muse-ember稱為現存條目', function() {
            let oc = entrySrc(OC_ID)
            let subq = entrySrc('ocgo:opencode-go/subq-savant-1.4-free')
            let beam = entrySrc('ocgo:opencode-go/beam-contributor')
            let r = [
                oc.includes('Go路徑之同名條目ocgo:opencode-go/muse-ember-1.1-free曾於dai1139c(2026-12-13)收錄, 2026-12-17 da1295因官方Go型錄已無此id') && !oc.includes('已收錄為最末ocgo:, 見其註解'),
                subq.includes('該條已於2026-12-17 da1295因官方Go型錄已無此id移除') && !subq.includes('已收錄為本群最末條, 見該條註解'),
                beam.includes('同oc:opencode/muse-ember-1.1-free之不另設') && !beam.includes('同ocgo:opencode-go/muse-ember-1.1-free;'),
                //beam註解對ocgo muse-ember之提及只剩一處, 且為「已於2026-12-17 da1295移除」之歷史句(不當現存條目引用)
                beam.split('ocgo:opencode-go/muse-ember').length - 1,
                beam.includes('曾同理處置之ocgo:opencode-go/muse-ember-1.1-free已於2026-12-17 da1295移除'),
            ]
            assert.strict.deepEqual(r, [true, true, true, 1, true])
        })

        it('resolveProviders之JSDoc範例條數＝目錄條數(由目錄推得; 含Go條目數)', function() {
            let rp = readSrc('../src/resolveProviders.mjs')
            let c = countsOf(providers)
            assert.strict.deepEqual(
                [rp.includes(`// => ${c.total} []`), rp.includes(`內建條目共${c.total}條〔含${c.go}條OpenCode Go之ocgo:`)],
                [true, true],
            )
        })

    })

    describe('文件: README與sgud(M6)', function() {

        it('README第135條: 移除、依據(公開Go型錄37個、已無此id、改列付費款、免費類只剩三款)、oc:版不動、不收付費款、改前改後41 → 40、pick列入missing、patch無作用、下游剔除、守門修前紅修後綠', function() {
            let r = [
                readme.includes('135. ①**移除內建條目 `ocgo:opencode-go/muse-ember-1.1-free`**（第 125 條 2026-12-13 所增）'),
                readme.includes('官方 Go 型錄（匿名 `GET /inference/go/v1/models`，2026-12-17 09:38〔UTC+8〕，37 個）已無 `muse-ember-1.1-free`，改列付費款 `muse-ember-1.1`（無 `-free`）'),
                readme.includes('型錄中 id 含 `free` 或 `contributor` 者只剩 `beam-contributor`、`iceman-contributor-free`、`subq-savant-1.4-free`（皆仍在目錄）'),
                readme.includes('連網守門 `test/api-providersOpencodeGo.test.mjs`（`WDA_ONLINE_TESTS=1`）於修前紅燈（缺此條），移除後轉綠'),
                readme.includes('②**不動 `oc:opencode/muse-ember-1.1-free`**（Console 免費池，另一條目）'),
                readme.includes('③**不收付費款 `ocgo:opencode-go/muse-ember-1.1`**（使用者 2026-12-13 裁定不收未選用之付費 Go 款，見第 125 條⑧；新付費款之收錄須使用者裁定）'),
                readme.includes('內建 providers 41 → 40 條（`ocgo:` 6 → 5 條；未設 `OPENCODE_GO_KEYS` 者維持 35 條）'),
                readme.includes('`resolveProviders` 的 `pick` 指名此 id 者列入 `missing`（不拋錯），`patch` 指名者靜默無作用'),
                readme.includes('其餘條目之 id、內容與相對順序零改動'),
                readme.includes('下游若以此 id 指名者（`pick`、`patch`、自帶之排序表或免費名單）請同步剔除'),
                readme.includes('125. ①**新增內建條目 `oc:opencode/muse-ember-1.1-free`'), //第125條(歷史)仍在
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('README量級感受句由目錄推得(條數與最壞時間); OpenCode Go段標題為5條ocgo:並交代移除; 模型表不再有muse-ember-1.1-free列; 月額說明與隱私說明不再把它列為現存條目', function() {
            let c = countsOf(providers)
            let goHead = readme.indexOf('**OpenCode Go（月費訂閱）：')
            let head = readme.slice(goHead, goHead + 2500)
            let tableA = readme.indexOf('| 條目（`ocgo:opencode-go/…`） |')
            let tableB = readme.indexOf('月額欄與 Console Go 頁 2026-12-09 之表逐條核對一致')
            let table = tableA >= 0 && tableB > tableA ? readme.slice(tableA, tableB) : ''
            let note = readme.slice(tableB, tableB + 1200)
            let privacy = readme.indexOf('- **隱私**：Go 繼承工作區 Settings › Privacy。')
            let privacyText = readme.slice(privacy, privacy + 1800)
            let r = [
                readme.includes(scaleSentenceOf(c)),
                head.includes('：5 條 `ocgo:` 條目與用量查詢 `opencodeGoUsage`') && head.includes('2026-12-17 因官方 Go 型錄已無而移除 `muse-ember-1.1-free`，見行為變更第 135 條'),
                table.length > 0 && !table.includes('| `muse-ember-1.1-free` |') && table.includes('| `beam-contributor` |') && table.includes('| `subq-savant-1.4-free` |'),
                note.includes('`subq-savant-1.4-free` 為限時免費，單價 0') && note.includes('`muse-ember-1.1-free` 已於 2026-12-17 因官方 Go 型錄已無而移除，見行為變更第 135 條'),
                privacyText.length > 0 && !privacyText.includes('對 `muse-ember-1.1-free` 載明不訓練、保留 30 天且限 Meta 地理使用政策允許之地區'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('帳本R-OCGO-1載2026-12-17下架則(依據、判準⑩兩條件、oc:版不動、不收付費款、6 → 5)與漂移紀錄; state_providers載本輪現況; state索引有本輪列', function() {
            let rb = readSrc('../sgud/rule/rulebook_opencodego.md')
            let dr = readSrc('../sgud/rule/rulebook_opencodego_drift.md')
            let st = readSrc('../sgud/state/state_providers.md')
            let idx = readSrc('../sgud/state/state.md')
            let r = [
                rb.includes('**2026-12-17 da1295(排程第 1295 項)下架 `ocgo:opencode-go/muse-ember-1.1-free`**'),
                rb.includes('收錄範圍 6 → **5 條**') && rb.includes('test/unit-providersMuseGoFreeRemoved.test.mjs'),
                dr.includes('2026-12-17 da1295') && dr.includes('公開 Go 型錄 37 個') && dr.includes('`muse-ember-1.1`(無 `-free`;付費款)'),
                st.includes('# 現況(state)——da1295:`ocgo:opencode-go/muse-ember-1.1-free` 因官方 Go 型錄已無此 id 移除(2026-12-17)'),
                st.includes('R-OCGO-1⑩') && st.includes('`oc:opencode/muse-ember-1.1-free` 不動') && st.includes('下游同步'),
                idx.split('\n').some((l) => l.includes('2026-12-17 da1295(第 1295 項') && l.includes('state_providers.md')),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

})
