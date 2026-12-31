import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersFreeStandingRule.test.mjs — 使用者常設規則「有免費模型即自動實測與收錄, 資料隱私由使用端自行決定」(2026-12-13 dai1139b, 主控任務20261213105942; 帳本R-OCFREE-2⑦⑧、R-OCGO-1⑦)
//
// 規格來源(使用者原話, 2026-12-13): 「以後有免費模型 就請自動實測與加入 因這邊是主控 且自有套件與技能都是開源 專案方自己決定自己資料隱私與決定是否要使用免費模型 這邊不代為決定」;
// 主控裁示(任務書): ①flint-v1.1-free補測脈絡長度(≥型錄262,144之90%並向上限逼近、記實際上限); ②tidepool-alpha-free全項重測, 全過才收、失敗則不收並記失敗形狀、時長與日期;
// ③新oc:條目接在iceman-free之後、ocgo:之前, 同批依實測之正確性、速度、穩定性定序, 依據寫入README與報告; ocgo:subq接在既有最末ocgo:(muse-spark-1.3-contributor)之後; 原37條內容與相對順序不得變;
// ④R-OCFREE-2⑦⑧改寫; src/、README、sgud現行之取捨用語(敏感內容勿走、殿後、只送無害短提示、不送大脈絡、收錄前先讀Privacy再決定可送之提示詞)改為逐字引官方原文並由使用端決定, 歷史紀錄不改。
//
// 本檔之斷言與規格句之對應:
//   A1 原37條之內容與相對順序零改動(③: 以逐條canonical JSON雜湊釘住; 雜湊函式以改欄位／增欄位／刪巢狀欄位三種變異自驗有鑑別力)
//   A2 位置(③): iceman-free → muse-ember → subq-savant → flint-v1.1 連續, 其後緊接首條ocgo:; ocgo:subq為ocgo:群最末、其後為agy:(「before agy:」解讀為「ocgo:之前」, 見帳本R-OCFREE-2⑦dai1139b則)
//   A3 同批排序之依據可執行(③): 內嵌穩定性實測數據, 以「答錯次數少者先、簡答耗時中位數小者先」算出之序須等於目錄之序; 並證數據對判準有鑑別力(只看中位數或只看答錯各得不同結果); 註解與README所載之數字與內嵌數據逐項相符
//   A4 tidepool未收(②): 目錄無此id、pick指名者落入missing
//   B  flint脈絡長度補測(①): 實測數字同時載於條目註解、檔頭紀錄、README第125條與帳本
//   D  tidepool重測失敗之形狀、時長、日期(②)同時載於檔頭紀錄、條目後之說明、README與帳本
//   E  文字(④): src/providers.mjs自首條條目起之全部註解不含取捨用語、檔頭歷史紀錄原樣保留; 各條目逐字引官方Privacy原文並註明由使用端自行決定; dispatchOpencode.mjs、README現行說明、帳本R-OCFREE-2⑦⑧與R-OCGO-1⑦已改寫
// 2026-12-13 dai1139c(同任務第三輪, 主控裁示): ①新增ocgo:opencode-go/muse-ember-1.1-free(置於最末ocgo:, 即subq之後); ②移除4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor;
//   依據: 使用者2026-12-13裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」, 且四款於兩個工作區皆回「Model access is disabled」)。
//   故本檔之「原37條零改動」改為「原37條去掉被移除之4條後之33條零改動」(HASH33; 33條之內容與相對順序同dai1139b之HASH37去掉該4列, 未改一個字), A5釘「指名被移除之4個id者落入missing」。
// 2026-12-24: oc:opencode/subq-savant-1.4-free與ocgo:opencode-go/subq-savant-1.4-free因上游下架移除(見unit-providersSubqFreeRemoved): 位置、鄰接與註解之斷言改守仍在者(muse → flint; beam-contributor接在iceman-contributor-free之後),
//   A3之實測數據與排序判準為收錄當時之記載, 三款照舊比對(共用註解區塊與README第125條原文保留), 只有「條目自身之註解」不再含subq。
// 全部不連網、不呼叫任何AI模型。


let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

let ICEMAN = 'oc:opencode/iceman-free'
let MUSE = 'oc:opencode/muse-ember-1.1-free'
let SUBQ = 'oc:opencode/subq-savant-1.4-free' //2026-12-24已移除, 只供A3核對收錄當時之實測數據與排序依據
let FLINT = 'oc:opencode/flint-v1.1-free'
let ICEMAN_GO = 'ocgo:opencode-go/iceman-contributor-free'
//(ocgo:opencode-go/muse-ember-1.1-free: 2026-12-13 dai1139c新增(最末ocgo:, 接在subq之後); 2026-12-17 da1295因官方Go型錄已無此id而自目錄移除, 「已不在目錄」之斷言見unit-providersMuseGoFreeRemoved, 本檔不再持有其常數)
let TIDEPOOL = 'oc:opencode/tidepool-alpha-free'
let BEAM_GO = 'ocgo:opencode-go/beam-contributor' //2026-12-14 dai1148c新增(最末ocgo:, 原接在MUSE_GO之後, 2026-12-17 da1295起接在subq之後, 2026-12-24起接在ICEMAN_GO之後; 會以請求資料訓練, 由使用端自行決定; 逐欄斷言見unit-providersBeamContributorGo)
let NEW_IDS = [MUSE, FLINT] //2026-12-13 dai1139b／c新增而仍在者; 其中ocgo: muse-ember(dai1139c新增)已於2026-12-17 da1295、oc:與ocgo:之subq-savant已於2026-12-24自目錄移除, 不再列入(原33條之id與雜湊不受影響)
let LH_IDS = ['claude:haiku-5.5', 'codex:gpt-6-luna'] //2026-12-15 lh1252新增(逐欄與位置斷言見unit-providersLunaHaiku)
let HELIUM = 'agy:gemini-helium-high' //2026-12-19 da1374新增(逐欄、位置與歸組斷言見unit-providersAgyHelium)
let FABLE_IDS = ['claude:fable-5.2', 'claude-api:fable-5.2', 'anthropic:fable-5.2'] //2026-12-23 da1472新增(逐欄與位置斷言見unit-providersAgyRetiredFable)
let CRUX = 'oc:opencode/crux-alpha-free' //2026-12-31新增(接在FLINT之後; 逐欄斷言見unit-providersCruxAlphaFree)
let isOriginal33 = (p) => !FABLE_IDS.includes(p.id) && !NEW_IDS.includes(p.id) && p.id !== BEAM_GO && !LH_IDS.includes(p.id) && p.id !== HELIUM && p.id !== CRUX //原33條(去掉dai1139b／c新增之5條、dai1148c新增之beam-contributor、da1374新增之helium與2026-12-31新增之crux-alpha-free)
//2026-12-13 dai1139c移除之4條付費ocgo:(使用者裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」; 兩個工作區皆回Model access is disabled)
let REMOVED_GO = [
    'ocgo:opencode-go/minimax-m3.1-flash',
    'ocgo:opencode-go/qwen3.8-flash',
    'ocgo:opencode-go/mimo-v2.6-flash',
    'ocgo:opencode-go/muse-spark-1.3-contributor',
]

let ids = providers.map((p) => p.id)
let find = (id) => providers.find((p) => p.id === id)

let src = read('src/providers.mjs')
let readme = read('README.md')
//2026-12-26起帳本依類型分冊(rulebook_opencodefree.md另有_log): 讀全部rulebook*.md依檔名排序合併後比對, 主檔rulebook.md須存在
let bookFiles = fs.readdirSync(path.join(ROOT, 'sgud/rule')).filter((f) => /^rulebook.*\.md$/.test(f)).sort()
assert.ok(bookFiles.includes('rulebook.md'), 'sgud/rule/rulebook.md不存在')
let freeBook = bookFiles.map((f) => read(`sgud/rule/${f}`)).join('\n')
let goBook = read('sgud/rule/rulebook_opencodego.md')
let indexBook = read('sgud/rule/rulebook.md')
let dispatchOc = read('src/dispatchOpencode.mjs')

//本檔自身之案數(以包裝之it計, 含迴圈產生者; sgud文件所載之案數須與之相符, 增減案時文件隨之更新)
let caseCount = 0
let it = (title, fn) => {
    caseCount++
    globalThis.it(title, fn)
}

//條目區塊: 自「前一條目之結尾」至「本條目之結尾」, 含置於條目前之註解
let block = (id) => {
    let i = src.indexOf(`id: '${id}'`)
    let a = src.lastIndexOf('\n    },', i)
    let b = src.indexOf('\n    },', i)
    return i >= 0 && a >= 0 && b > i ? src.slice(a, b) : ''
}

//README第125條(單行)與Go段之隱私句
let item125 = (readme.match(/^125\. .*$/m) || [''])[0]
let goPrivacyLine = (readme.match(/^.*本套件不代為取捨。$/gm) || []).find((l) => l.includes('providers.mjs` 各條目註解')) || ''

let OWN = '可送何種資料由使用端自行決定, 本套件不代為取捨'
let OWN_README = '可送何種資料由使用端自行決定，本套件不代為取捨'

//以首條條目之id行切開「檔頭(含歷史紀錄)」與「條目區(含各條目之註解)」
let firstEntryAt = src.indexOf(`id: 'oc:agnes-ai/agnes-3.0-flash'`)
let head = src.slice(0, firstEntryAt)
let body = src.slice(firstEntryAt)

//取捨用語(替使用端決定可送何種資料、何者殿後之語)
let BANNED = ['敏感內容', '殿後', '只送無害', '無害短', '不送大脈絡', '勿走', '勿送']
let bannedIn = (s) => BANNED.filter((w) => s.includes(w))

//canonical JSON → sha256前12碼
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

//新增5條(dai1139b之4條＋dai1139c之muse-ember Go版)以外之原33條: 原為dai1139b之37條(以dai1139最終樹與現行逐條比對, 內容與相對順序同), 2026-12-13 dai1139c依主控裁示移除其中4條付費ocgo:(REMOVED_GO),
//  餘33條之canonical JSON雜湊與相對順序未改一個字(表為dai1139b之HASH37去掉該4列)
//註: 日後合法修改這33條(如依下架判準移除某條)時, 須依該次之任務書更新本表並於案名或註解寫明依據, 不得為過測試而改表
//2026-12-22 da1446任務書(主控): Claude內建五條改名並換型號(Opus 5.5／Sonnet 5.5 → 5.6), 僅更新該五列之id與雜湊; 「除id與model外逐欄未動」另由unit-providersClaude56以改名前雜湊對照
//2026-12-23 da1472任務書(主控, 第1472項): agy:gemini-3.8-flash-high、agy:gemini-4-argon-high已自Antigravity下架而移除, 刪該兩列(33 → 31列); 其餘31列之雜湊與相對順序未改一個字
//2026-12-24 任務書(主控): kind為claude之條目把防寫與強度自extraArgs移為readOnly、effort兩欄(帳本R-CLAUDE-LOCK-1); 本表不改, A1比對前以beforeLock把該三欄還原為舊寫法(其餘欄位有任何變動仍轉紅)
let beforeLock = (p) => {
    let { readOnly, effort, extraArgs, ...rest } = p
    let moved = p.kind === 'claude' && readOnly === true && effort === 'high' && Array.isArray(extraArgs) && extraArgs.length === 0
    return moved ? { ...rest, extraArgs: ['--tools', 'Read,Glob,Grep', '--strict-mcp-config', '--effort', 'high'] } : p
}
let HASH31 = [
    ['oc:agnes-ai/agnes-3.0-flash', '44f136113eb8'],
    ['oc:opencode/big-pickle', 'd7814d8fdaa3'],
    ['oc:opencode/mimo-v2.6-flash-free', '677a4a22320e'],
    ['oc:opencode/deepseek-v4.1-flash-free', '46be29d7576f'],
    ['oc:opencode/hy4-flash-free', 'dadde1e6e946'],
    ['oc:opencode/nemotron-3.5-lightning-free', '91510da4212d'],
    ['oc:opencode/nemotron-3.5-super-vl-free', 'bd6ab97bd649'],
    ['oc:opencode/iceman-free', '9e4fec28d65b'],
    ['ocgo:opencode-go/deepseek-v4.1-flash', '2b7bc837a311'],
    ['ocgo:opencode-go/glm-5.3-flash', '61ff44eebe8f'],
    ['ocgo:opencode-go/iceman-contributor-free', '4e438210fce7'],
    ['agy:gemini-4-hydrogen-high', '60a7891a9af5'],
    ['agy:gemini-4-neon-high', '682dfa5342ae'],
    ['agy:gemini-4-carbon-high', '750e3f8b670a'],
    ['agy:claude-sonnet-5-5-high', '9e393a6866b6'],
    ['agy:claude-opus-5-5-high', '957c99627ebe'],
    ['claude:sonnet', 'd1cbfa8cebdd'],
    ['claude:opus-5.6', 'f690ca660c70'],
    ['codex:gpt-5.6-luna', '09dfdfb1a134'],
    ['codex:gpt-6.2-sol', '34a789df4f27'],
    ['codex:gpt-6.1-terra', '31acb4174c7b'],
    ['codex:gpt-6.1-sol', '30722bf68c49'],
    ['typesafe:jev-latest', '981037207978'],
    ['zen:jev-1.13-free', 'c8d6e7f7ea7c'],
    ['agnes:agnes-3.0-flash', '90e07ae08c8a'],
    ['claude-api:opus-5.6', '28fc403aa7ce'],
    ['claude-api:sonnet-5.6', '1ebd1c498f3e'],
    ['claude-api:haiku-5.5', 'ed2ca176b7b0'],
    ['anthropic:opus-5.6', '9241bf745055'],
    ['anthropic:sonnet-5.6', 'd34245fc02e6'],
    ['anthropic:haiku-5.5', '1d043cefa7ee'],
]

//穩定性實測數據(2026-12-13; opencode 1.19.6、匿名、唯讀鎖、單次逾時120秒、合成提示; 他任務並行, 耗時含雜訊)
//shortS: 簡答之轉接器durationMs(秒; 首輪dai1139、重測dai1139b兩次); wrong: 簡答與推理題共5次中答錯之次數
let STAB = {
    [MUSE]: { name: 'muse-ember', shortS: [6.3, 4.528, 4.755], reasonS: [5.4, 5.144], wrong: 0 },
    [SUBQ]: { name: 'subq-savant', shortS: [4.7, 9.467, 9.370], reasonS: [5.4, 6.320], wrong: 0 },
    [FLINT]: { name: 'flint-v1.1', shortS: [4.8, 4.546, 7.584], reasonS: [4.6, 4.431], wrong: 1 },
}
let median = (a) => {
    let s = [...a].sort((x, y) => x - y)
    let m = s.length >> 1
    return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2
}
let r1 = (x) => x.toFixed(1)
//判準: ①正確性(答錯次數少者先) ②簡答耗時中位數小者先(穩定性已含於①: 本輪三條皆無逾時或失敗)
let rankBy = (input, cmp) => [...input].sort(cmp)
let byWrongThenMedian = (a, b) => (STAB[a].wrong - STAB[b].wrong) || (median(STAB[a].shortS) - median(STAB[b].shortS))
let byMedianOnly = (a, b) => median(STAB[a].shortS) - median(STAB[b].shortS)
let byWrongOnly = (a, b) => STAB[a].wrong - STAB[b].wrong


describe('常設規則: 有免費模型即自動實測與收錄, 資料隱私由使用端自行決定(2026-12-13 dai1139b)', function() {

    cliGuard()

    describe('A 順序與位置(③)', function() {

        it('A1 原33條(dai1139b之37條去掉dai1139c移除之4條)中仍在者31條(2026-12-23 da1472移除已下架之agy兩條)之內容與相對順序零改動: 去掉新增而仍在之2條(dai1139b之4條中subq兩條已於2026-12-24移除; dai1139c之ocgo: muse-ember已於2026-12-17 da1295移除)與2026-12-14 dai1148c新增之beam-contributor、2026-12-19 da1374新增之helium、2026-12-31新增之crux-alpha-free後逐條canonical JSON雜湊與HASH33表逐項相同(表項數33、無重複; 目錄共41條)', function() {
            let orig = providers.filter(isOriginal33)
            assert.strict.deepEqual(
                [HASH31.length, new Set(HASH31.map((x) => x[0])).size, orig.length, providers.length],
                [31, 31, 31, 41], //2026-12-31: 40 → 41(新增oc:opencode/crux-alpha-free, 原33條不變); 2026-12-24: 42 → 40(移除subq-savant-1.4-free兩條, 原33條不變); 2026-12-23 da1472: 41 → 42(移除agy兩條下架條目、新增fable-5.2三條); 其前: //2026-12-15 lh1252: 39 → 41; 2026-12-17 da1295: 41 → 40(移除ocgo: muse-ember-1.1-free, 原33條不變); 2026-12-19 da1374: 40 → 41(新增agy:gemini-helium-high, 原33條不變)
            )
            assert.strict.deepEqual(orig.map((p) => [p.id, hashOf(beforeLock(p))]), HASH31)
        })

        it('A1b 雜湊函式有鑑別力: 改一個欄位值、增一個欄位、刪巢狀欄位、對調兩條之順序皆使A1之比對轉紅; 且各條皆可JSON往返而不遺失(無函式或undefined)', function() {
            let orig = providers.filter(isOriginal33)
            let table = (arr) => arr.map((p) => [p.id, hashOf(p)])
            let base = JSON.stringify(table(orig))
            let withPerm = orig.find((p) => p.config && p.config.permission)
            assert.ok(withPerm, '前提: 須有帶config.permission之條目供「刪巢狀欄位」變異')
            let mut1 = orig.map((p, i) => (i === 3 ? { ...p, model: p.model + 'x' } : p))
            let mut2 = orig.map((p, i) => (i === 3 ? { ...p, zzExtra: 1 } : p))
            let mut3 = orig.map((p) => (p.id === withPerm.id ? { ...p, config: { ...p.config, permission: {} } } : p))
            let mut4 = orig.map((p, i) => (i === 1 ? orig[2] : i === 2 ? orig[1] : p))
            let r = [mut1, mut2, mut3, mut4].map((m) => JSON.stringify(table(m)) !== base)
            assert.strict.deepEqual(r, [true, true, true, true])
            assert.strict.deepEqual(orig.map((p) => JSON.stringify(canon(JSON.parse(JSON.stringify(p)))) === JSON.stringify(canon(p))), orig.map(() => true))
        })

        it('A2 位置: iceman-free之後連續為muse-ember → flint-v1.1(其間之subq-savant於2026-12-24移除), flint之後為crux-alpha-free(2026-12-31新收), 其後緊接首條ocgo:(deepseek-v4.1-flash); ocgo:共4條, 順序deepseek → glm-5.3-flash → iceman-contributor-free → beam-contributor(2026-12-24移除subq-savant-1.4-free前為5條; 2026-12-17 da1295移除muse-ember-1.1-free前為6條), beam-contributor(2026-12-14 dai1148c新收)為ocgo:群最末且其後為agy:gemini-3.8-flash-high; 新增之oc:條目不在iceman-free之前', function() {
            let i = ids.indexOf(ICEMAN)
            assert.ok(i >= 0, '前提: iceman-free須在目錄內')
            assert.strict.deepEqual(ids.slice(i, i + 5), [ICEMAN, MUSE, FLINT, CRUX, 'ocgo:opencode-go/deepseek-v4.1-flash'])
            let goIds = ids.filter((x) => x.startsWith('ocgo:'))
            assert.strict.deepEqual(
                [goIds.length, goIds[goIds.length - 1], goIds[goIds.length - 2], ids[ids.indexOf(BEAM_GO) + 1]],
                [4, BEAM_GO, ICEMAN_GO, 'agy:gemini-4-hydrogen-high'],
            )
            assert.strict.deepEqual(goIds, [
                'ocgo:opencode-go/deepseek-v4.1-flash',
                'ocgo:opencode-go/glm-5.3-flash',
                ICEMAN_GO,
                BEAM_GO,
            ])
            //oc:群連續、無他種條目夾入(agnes除外, 其在最前)
            let ocIdx = ids.map((x, k) => (x.startsWith('oc:opencode/') ? k : -1)).filter((k) => k >= 0)
            assert.strict.deepEqual([ocIdx.length, ocIdx[ocIdx.length - 1] - ocIdx[0] + 1], [10, 10])
        })

        //A2b 逐條目一案: 各條目之緊鄰前後(③: 位置改動之紅綠各自可辨; 「before agy:」解讀為「ocgo:之前」)
        let NEIGHBOURS = [
            [ICEMAN, 'oc:opencode/nemotron-3.5-super-vl-free', MUSE],
            [MUSE, ICEMAN, FLINT], //2026-12-24: 其後原為subq-savant(已移除)
            [FLINT, MUSE, CRUX], //2026-12-31: 其後原為首條ocgo:, 新收之crux-alpha-free接在其間(crux自身之前後見unit-providersCruxAlphaFree)
            [ICEMAN_GO, 'ocgo:opencode-go/glm-5.3-flash', BEAM_GO], //其後原依序接新收之subq、muse-ember(Go): muse-ember於2026-12-17 da1295、subq於2026-12-24移除後, 其後直接為beam-contributor
            [BEAM_GO, ICEMAN_GO, 'agy:gemini-4-hydrogen-high'], //agy群組之首於2026-12-23 da1472由3.8改為Hydrogen; 2026-12-14 dai1148c新收(原接在muse-ember Go之後, 2026-12-17 da1295起接在subq之後, 2026-12-24起接在iceman-contributor-free之後); 「最末ocgo:」之後緊接agy:
        ]
        for (let [id, prev, next] of NEIGHBOURS) {
            it(`A2b ${id}之緊鄰: 前為${prev}、後為${next}`, function() {
                let i = ids.indexOf(id)
                assert.ok(i > 0, '前提: 條目須在目錄內: ' + id)
                assert.strict.deepEqual([ids[i - 1], ids[i + 1]], [prev, next])
            })
        }

        it('A3 同批排序之依據可執行: 以內嵌之穩定性數據(答錯次數少者先、簡答耗時中位數小者先)算出之序為muse → subq → flint, 去掉2026-12-24已移除之subq後等於目錄之序; 與輸入之起始序無關', function() {
            let want = [MUSE, SUBQ, FLINT]
            let starts = [[MUSE, SUBQ, FLINT], [FLINT, SUBQ, MUSE], [SUBQ, FLINT, MUSE], [FLINT, MUSE, SUBQ]]
            let got = starts.map((s) => rankBy(s, byWrongThenMedian))
            assert.strict.deepEqual(got, starts.map(() => want))
            let inCatalogue = ids.filter((x) => want.includes(x))
            assert.strict.deepEqual(inCatalogue, want.filter((x) => x !== SUBQ))
        })

        it('A3b 數據對判準有鑑別力: 只看簡答中位數得muse → flint → subq(≠目錄序)、只看答錯次數則flint最後而muse與subq同列; 兩項判準缺一即不等於目錄序; 各條皆為5次樣本', function() {
            let start = [FLINT, SUBQ, MUSE]
            let onlyMedian = rankBy(start, byMedianOnly)
            let onlyWrong = rankBy(start, byWrongOnly)
            assert.notStrictEqual(onlyMedian.join(), [MUSE, SUBQ, FLINT].join(), '前提: 只看中位數須與目錄序不同, 否則「答錯次數」判準無鑑別力(請檢查STAB資料)')
            assert.strict.deepEqual(onlyMedian, [MUSE, FLINT, SUBQ])
            assert.strict.deepEqual([onlyWrong[2], STAB[MUSE].wrong, STAB[SUBQ].wrong, STAB[FLINT].wrong], [FLINT, 0, 0, 1])
            //muse與subq同為0次答錯時, 只看答錯次數無法定其先後(依輸入序), 故中位數判準亦必要
            assert.notStrictEqual(rankBy([SUBQ, MUSE, FLINT], byWrongOnly).join(), rankBy([MUSE, SUBQ, FLINT], byWrongOnly).join(), '前提: 只看答錯次數時muse與subq之先後須取決於輸入序')
            for (let id of [MUSE, SUBQ, FLINT]) {
                assert.strict.deepEqual([STAB[id].shortS.length + STAB[id].reasonS.length], [5])
            }
        })

        it('A3c 條目註解與README所載之簡答耗時、中位數、答錯次數與內嵌數據逐項相符(數字改了而數據未改即轉紅)', function() {
            let shared = src.slice(src.indexOf('//以下三條2026-12-13 dai1139新增(主控任務20261213105942;'), src.indexOf(`id: '${MUSE}'`))
            assert.ok(shared.length > 500, '前提: 須取得三條之共用註解區塊')
            let rs = []
            for (let id of [MUSE, SUBQ, FLINT]) {
                let s = STAB[id]
                let line = (shared.match(new RegExp(`//\\s+${s.name}\\s*:[^\\n]*`)) || [''])[0]
                rs.push(line !== '')
                rs.push(s.shortS.every((v) => line.includes(r1(v))))
                rs.push(s.reasonS.every((v) => line.includes(r1(v))))
                rs.push(line.includes(`〔中位數${r1(median(s.shortS))}s〕`))
                rs.push(s.wrong === 0 ? line.includes('5次全對、0失敗') : line.includes(`5次中${s.wrong}次答錯`))
                //README第125條
                rs.push(item125.includes(`簡答 ${s.shortS.map(r1).join('／')} 秒（中位數 ${r1(median(s.shortS))}）`))
                if (id === SUBQ) {
                    rs.push(block(SUBQ) === '') //2026-12-24已移除: 無條目自身之註解可核(共用區塊與README第125條照核)
                    continue
                }
                //各條目自身之「穩定性重測」行(重測之兩次簡答與重測題之推理耗時; 首輪數字見共用區塊, 不重列)
                let own = (block(id).match(/\/\/穩定性重測\(dai1139b[^\n]*/) || [''])[0]
                //以連續片段比對(不以「行內任一處含該數字」代之: 同行另有「皆約9.4s」等重複數字, 單看子字串會放過被改之處)
                rs.push(own.includes(`簡答${r1(s.shortS[1])}s、${r1(s.shortS[2])}s`))
                rs.push(own.includes(s.wrong > 0 ? `(${r1(s.reasonS[1])}s)答「63」` : `推理題(重測題)${r1(s.reasonS[1])}s`))
            }
            assert.strict.deepEqual(rs, rs.map(() => true))
        })

        it('A4 tidepool-alpha-free未收: 目錄無此id; pick指名者落入missing、不展開、不拋', function() {
            let r = resolveProviders(providers, { env: {}, pick: [TIDEPOOL, MUSE] })
            assert.strict.deepEqual([ids.includes(TIDEPOOL), find(TIDEPOOL), r.providers.map((p) => p.id), r.missing], [false, undefined, [MUSE], [TIDEPOOL]])
        })

        it('A5 2026-12-13 dai1139c移除之4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor)已不在目錄; pick指名者全數落入missing(依指名序)、不展開、不拋; 與仍在之款並列時只展開仍在者', function() {
            assert.strict.deepEqual(REMOVED_GO.map((x) => [x, ids.includes(x), find(x)]), REMOVED_GO.map((x) => [x, false, undefined]))
            let r = resolveProviders(providers, { env: {}, pick: REMOVED_GO })
            assert.strict.deepEqual([r.providers.map((p) => p.id), r.missing], [[], REMOVED_GO])
            //並列: 仍在之款(beam-contributor、deepseek-v4.1-flash)照常展開(帶金鑰時), 被移除者仍落入missing(2026-12-24: 原以subq Go版為仍在之款, 該條已移除故改beam-contributor; 2026-12-17 da1295: 原以muse-ember Go版為仍在之款, 該條已移除故改subq; muse-ember Go版亦已不在目錄, 見unit-providersMuseGoFreeRemoved)
            let r2 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'k1' }, pick: [REMOVED_GO[0], BEAM_GO, REMOVED_GO[3], 'ocgo:opencode-go/deepseek-v4.1-flash'] })
            assert.strict.deepEqual([r2.providers.map((p) => p.id), r2.missing], [[BEAM_GO, 'ocgo:opencode-go/deepseek-v4.1-flash'], [REMOVED_GO[0], REMOVED_GO[3]]])
        })

    })

    describe('B flint-v1.1-free脈絡長度補測(①)', function() {

        it('實測數字(109,261／245,941／252,781／268,461／262,144／230,144、14.2s／12.6s、400 ContextOverflowError)同時載於條目註解、檔頭紀錄②、README第125條③與帳本; 條目欄位不因補測而變(不覆寫limit、outputTokenMax仍32000)', function() {
            let entry = block(FLINT)
            let headRec = head.slice(head.indexOf('2026-12-13之改序與補測'))
            let r = [
                ['109,261 token答對6.8s', '245,941 token(型錄上限之93.8%)答對14.2s', '252,781 token(96.4%)答對12.6s', '268,461', 'ContextOverflowError', '262144', '230,144'].map((s) => entry.includes(s)),
                ['109,261 token答對6.8s', '245,941 token(型錄上限之93.8%)答對14.2s', '252,781 token(96.4%)答對12.6s', '260,461 token＋completion 8,000＝268,461', '400 ContextOverflowError', '230,144'].map((s) => headRec.includes(s)),
                ['109,261 token', '245,941 token', '252,781 token（96.4%）', '268,461 token 時伺服器回 400 `ContextOverflowError`'].map((s) => item125.includes(s)),
                ['109,261 token 答對 6.8s', '245,941 token(型錄上限之 93.8%)答對 14.2s', '252,781 token(96.4%)答對 12.6s', '260,461＋completion 8,000＝268,461', '400 `ContextOverflowError`', '約 230,144 token'].map((s) => freeBook.includes(s)),
            ]
            assert.strict.deepEqual(r, r.map((x) => x.map(() => true)))
            //脈絡長度達型錄262,144之90%以上且再向上限逼近一次: 245,941/262,144=93.8%、252,781/262,144=96.4%
            assert.strict.deepEqual([Math.round(245941 / 262144 * 1000) / 10, Math.round(252781 / 262144 * 1000) / 10, 260461 + 8000], [93.8, 96.4, 268461])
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

    })

    describe('D tidepool-alpha-free重測(②)', function() {

        it('重測之失敗形狀、時長與日期同時載於檔頭紀錄④、條目後之說明、README第125條⑦與帳本; 不收之原因為上游不可用而非隱私', function() {
            let headRec = head.slice(head.indexOf('2026-12-13之改序與補測'))
            let note = body.slice(body.indexOf('//(tidepool-alpha-free未收'), body.indexOf('//══ 以下4條為OpenCode Go'))
            assert.ok(note.length > 100, '前提: 須取得條目後之tidepool說明')
            let r = [
                ['CLI簡答79.9s', '推理題72.6s', 'read 71.7s', '寫檔金絲雀74.1s', 'errorType \'exec\'', 'Model is unavailable.', 'HTTP 400 server_error', '0.3~0.5s', 'big-pickle', '429', '2026-12-13', '非隱私考量'].map((s) => headRec.includes(s)),
                ['CLI簡答79.9s', '推理題72.6s', 'read 71.7s', '寫檔金絲雀74.1s', 'errorType \'exec\'', 'HTTP 400 server_error', '非隱私考量', 'big-pickle'].map((s) => note.includes(s)),
                ['79.9 秒', '72.6 秒', '71.7 秒', '74.1 秒', '`errorType: \'exec\'`', 'HTTP 400 `server_error`', '`big-pickle` 為 429', '2026-12-13', '失敗原因是上游不可用而非隱私考量'].map((s) => item125.includes(s)),
                ['79.9s', '72.6s', '71.7s', '74.1s', '`errorType \'exec\'`', 'HTTP 400 `server_error`', 'big-pickle 匿名與該金鑰皆 429', '2026-12-13', '非隱私考量'].map((s) => freeBook.includes(s)),
            ]
            assert.strict.deepEqual(r, r.map((x) => x.map(() => true)))
        })

    })

    describe('E 文字: 取捨用語改為由使用端決定、官方原文逐字、歷史紀錄原樣(④)', function() {

        it('E1 條目區(自首條條目之id行至檔尾)不含取捨用語(敏感內容、殿後、只送無害、無害短、不送大脈絡、勿走、勿送); 該區確含全部41條(2026-12-31 + crux-alpha-free為41條; 其前: 2026-12-24 − subq-savant-1.4-free兩條為40條; 其前: 2026-12-13 dai1139c: 41 + muse-ember Go版 − 4條付費ocgo:為38條; 2026-12-14 dai1148c + beam-contributor為39條; 2026-12-15 lh1252 + 兩條CLI訂閱條目為41條; 2026-12-17 da1295 − muse-ember Go版為40條; 2026-12-19 da1374 + agy helium為41條; 2026-12-23 da1472 − agy兩條 + fable-5.2三條為42條); 偵測函式對含取捨用語之字串確實回報', function() {
            let entryCount = (body.match(/\n {8}id: '/g) || []).length + 1 //首條之id行與其前同為「        id: '」, 切點在其後故少計首條
            assert.ok(firstEntryAt > 0 && body.length > 20000, '前提: 須切得首條條目起之條目區')
            assert.strict.deepEqual([entryCount, bannedIn(body)], [41, []])
            //自測: 偵測函式不是永遠回空
            assert.strict.deepEqual(bannedIn('敏感內容勿走此條; 殿後; 只送無害短提示; 不送大脈絡; 勿送'), BANNED)
        })

        it('E2 檔頭歷史紀錄原樣保留: 先前依隱私所作之取捨字樣仍在檔頭(「只送無害短提示」「殿後」), 且2026-12-13 dai1139b紀錄⑤註明其為歷史; 新紀錄五項(①順序②脈絡③穩定性④tidepool⑤文字)齊全', function() {
            assert.ok(head.includes('只送無害短提示') && head.includes('殿後'), '歷史紀錄須原樣保留(不得改寫dai1139與更早之紀錄)')
            let rec = head.slice(head.indexOf('2026-12-13之改序與補測'))
            let r = ['①順序:', '②flint-v1.1脈絡長度補測', '③穩定性重測', '④tidepool-alpha-free重測', '⑤文字政策:', '不再以「敏感內容勿走」「殿後」「只送無害短提示」「不送大脈絡」限制使用端', OWN].map((s) => rec.includes(s))
            assert.strict.deepEqual(r, r.map(() => true))
        })

        //E3 逐條目一案(各條目註解改寫之紅綠各自可辨): 官方〈Privacy〉原文逐字(有引原文者)、註明「可送何種資料由使用端自行決定, 本套件不代為取捨」、條目區塊不含取捨用語
        let PRIVACY_CASES = [
            ['oc:opencode/big-pickle', '「Big Pickle: During its free period, collected data may be used to improve the model.」'],
            ['oc:opencode/nemotron-3.5-lightning-free', '「Nemotron 3.5 Lightning Free (NVIDIA free endpoints): Trial use only — do not submit personal or confidential data. Your use is logged for security purposes and to improve NVIDIA products and services.」'],
            [ICEMAN, '「Iceman Free: During its free period, collected data is retained and used to improve the model.」'],
            [MUSE, '「Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.」', true],
            //(SUBQ: 2026-12-24隨條目移除; 官方原文留於檔頭2026-12-13收錄紀錄與README第125條, 由unit-providersMuseSubqFlintFree〔N5〕與E6逐字守)
            [FLINT, '「Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.」', true],
            //dai1139c新收之ocgo: muse-ember(官方Go頁〈Privacy〉原文逐字)已於2026-12-17 da1295隨條目移除; 該原文改留於檔頭漂移紀錄2026-12-17 da1295, 由unit-providersMuseGoFreeRemoved(M5)逐字守
            ['ocgo:opencode-go/iceman-contributor-free', null], //官方Go頁Privacy以意譯記載(訓練Yes、非零保留), 本檔只核「由使用端自行決定」與無取捨用語
        ]
        for (let [id, quote, inner] of PRIVACY_CASES) {
            it(`E3 ${id}之註解: ${quote ? '官方〈Privacy〉原文逐字、' : ''}註明由使用端自行決定、條目區塊不含取捨用語`, function() {
                let b = block(id)
                assert.ok(b !== '', '前提: 須取得條目區塊: ' + id)
                //inner: 新收條目之原文與自行決定句須在「條目自身之註解」(id行之後); 區塊另含置於條目前之共用註解(muse之前), 不得由它代為滿足
                let own = inner ? b.slice(b.indexOf(`id: '${id}'`)) : b
                assert.strict.deepEqual([quote === null ? true : own.includes(quote), own.includes(OWN), bannedIn(b)], [true, true, []])
            })
        }

        it('E4 Go群說明段之順序句與隱私句已改: 既有3條(dai1139c移除4條付費款後所餘)維持原順序屬歷史沿革, 新收者依實測定序並接在最末ocgo:之後; 由使用端自行決定', function() {
            let a = body.indexOf('//順序: 既有3條(deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free)維持2026-11-03起之原順序')
            let line = a >= 0 ? body.slice(a, body.indexOf('\n', a)) : ''
            let r = [
                '當時依隱私分組定序, 屬歷史沿革',
                '同批原有之minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor四條已於2026-12-13 dai1139c依使用者裁定移除',
                '2026-12-13 dai1139b起新收條目依實測之正確性、速度與穩定性定序並接在本群最末之後(帳本R-OCGO-1⑦; 現最末為beam-contributor)', //2026-12-17 da1295: 原「現最末為muse-ember-1.1-free」(muse-ember Go版已移除)
                '資料隱私與可送何種資料由使用端自行決定, 本套件不代為取捨',
            ].map((s) => line.includes(s))
            assert.strict.deepEqual(r, [true, true, true, true])
        })

        it('E5 src/dispatchOpencode.mjs之隱私句改為「可送何種資料由使用端自行決定, 本套件不代為取捨」, 不含取捨用語', function() {
            let a = dispatchOc.indexOf('該兩條官方載明會以請求資料訓練')
            let line = a >= 0 ? dispatchOc.slice(a, dispatchOc.indexOf('\n', a)) : ''
            assert.strict.deepEqual([line.includes('原文見providers.mjs各條目註解'), line.includes(OWN), bannedIn(line)], [true, true, []])
        })

        it('E6 README: 第125條與Go段隱私句含「由使用端自行決定」且不含取捨用語; 第125條逐字引三條新增款之官方原文', function() {
            assert.ok(item125.length > 2000, '前提: 須取得README第125條')
            assert.ok(goPrivacyLine !== '', '前提: 須取得Go段之隱私句')
            let r = [
                item125.includes(OWN_README),
                bannedIn(item125),
                goPrivacyLine.includes('由使用端依自己的資料隱私要求決定，本套件不代為取捨'),
                bannedIn(goPrivacyLine),
                item125.includes('「Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.」'),
                item125.includes('「SubQ Savant 1.4 Free: Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.」'),
                item125.includes('「Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.」'),
            ]
            assert.strict.deepEqual(r, [true, [], true, [], true, true, true])
        })

        it('E7 帳本R-OCFREE-2⑦⑧與R-OCGO-1⑦已改寫: ⑦載使用者常設規則原話與三項處置(自動實測並收錄、逐字引原文由使用端決定、排序); ⑧第f項脈絡長度不因隱私而略; R-OCGO-1⑦載新收ocgo:接在最末; 索引rulebook.md同步; 「before agy:」之解讀已記', function() {
            let say = '「以後有免費模型 就請自動實測與加入 因這邊是主控 且自有套件與技能都是開源 專案方自己決定自己資料隱私與決定是否要使用免費模型 這邊不代為決定」'
            let r = [
                freeBook.includes('⑦ 隱私與排序(2026-12-13 dai1139b 改寫;取代 2026-11-24 之「隱私判準」與「新收者殿後」)'),
                freeBook.includes(say),
                freeBook.includes('①**有免費模型即自動實測並收錄**') && freeBook.includes('②收錄時於條目註解與 README 條目**逐字引官方〈Privacy〉原文並記讀取日期**') && freeBook.includes('③**排序**:新收條目接在同類既有條目之後'),
                freeBook.includes('⑧**使用者明示指名收錄時(2026-11-30 立;2026-12-13 dai1139b 改寫第 b 項並加第 f 項)**') && freeBook.includes('f)**脈絡長度不因隱私字樣而略**'),
                freeBook.includes('「R-OCFREE-2⑦ 之 before agy:」解讀為「`ocgo:` 之前」'),
                //⑦與對應測試條之「由使用端自行決定, 本套件不代為取捨」(帳本用半形逗號)與Go帳本之同句
                freeBook.includes('可送何種資料由使用端自行決定,本套件不代為取捨(不寫「敏感內容勿走」'),
                freeBook.includes('註明「可送何種資料由使用端自行決定,本套件不代為取捨」'),
                goBook.includes('逐字引於條目註解,可送何種資料由使用端自行決定'),
                goBook.includes('2026-12-13 起(dai1139b,使用者常設規則,見 `rulebook_opencodefree.md` R-OCFREE-2⑦)新收之 `ocgo:` 條目接在最後一'),
                indexBook.includes('⑦ 於 2026-12-13 dai1139b 改寫為「隱私與排序」') && indexBook.includes('官方〈Privacy〉逐字引用而由使用端自行決定'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

    describe('F sgud同步(狀態、經驗、回饋、帳本之對應測試與盤點指令)', function() {

        it('F1 state_freestanding.md(原state_dai1139.md)第四節記現行順序、排序依據、flint脈絡、tidepool重測、外部呼叫實用24次且就地標註作廢之舊取捨; state.md索引新列; state_opencodefree.md就地更正', function() {
            //2026-12-13 sgud整理: state_dai1139.md逐字併入state_freestanding.md; state.md只留索引列(第1欄原文、新檔路徑、摘要), 該列原文(含案數)搬入state_freestanding.md之〇之N節
            let st = read('sgud/state/state_freestanding.md')
            let idx = read('sgud/state/state.md')
            let stFree = read('sgud/state/state_opencodefree.md')
            let r = [
                st.includes('## 四、dai1139b 補充(2026-12-13;主控任務 20261213105942;使用者常設規則)'),
                st.includes('專案方自己決定自己資料隱私與決定是否要使用免費模型 這邊不代為決定'),
                st.includes('簡答耗時中位數 muse 4.8s、subq 9.4s、flint 4.8s') && st.includes('flint 排在 subq 之後僅憑 1 次答錯'),
                st.includes('252,781 token(96.4%)答對 12.6s') && st.includes('79.9s、推理題 72.6s、read 71.7s、寫檔金絲雀 74.1s'),
                st.includes('上限 30 次、實用 24 次'),
                st.includes('〔2026-12-13 dai1139b 作廢,現行順序見第四節;以下為 dai1139 當時之記載,留作歷史〕') && st.includes('〔dai1139b 更正:原稿「裁示是否排除 `flint-v1.1-free`'),
                idx.split('\n').some((l) => l.includes('2026-12-13 dai1139b(承 dai1139;使用者常設規則') && l.includes('state_freestanding.md')) && st.includes(`\`unit-providersFreeStandingRule\`(${caseCount} 案)`),
                st.includes(`\`test/unit-providersFreeStandingRule.test.mjs\`(${caseCount} 案:`),
                stFree.includes('〔2026-12-13 dai1139b 更正:下條「須主控授權對訓練類模型送合成填充字」「補齊後排序殿後」之取捨'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('F2 帳本對應測試與⑦盤點指令: 兩份帳本記本檔與同步改之測試檔; ⑦盤點指令之關鍵字清單與本檔BANNED一致', function() {
            let grepWords = ['敏感內容', '殿後', '只送無害', '不送大脈絡', '勿走', '勿送']
            let r = [
                freeBook.includes('對應測試(2026-12-13 dai1139b 追加;使用者常設規則,⑦⑧ 改寫):新檔 `test/unit-providersFreeStandingRule.test.mjs`(' + caseCount + ' 案'),
                goBook.includes('對應測試(2026-12-13 dai1139b 追加):新檔 `test/unit-providersFreeStandingRule.test.mjs`'),
                freeBook.includes(`git grep -n -E "${grepWords.join('|')}" -- src README.md sgud`),
                grepWords.every((w) => BANNED.includes(w)),
            ]
            assert.strict.deepEqual(r, [true, true, true, true])
        })

        it('F3 experience.md與feedback.md: 經驗節記排序依據可執行、伺服器以輸入加completion上限驗脈絡、雜湊表釘零改動; 回饋記dispatch-opencode之同步清單(含各行號)並撤回dataPolicy提案', function() {
            let ex = read('sgud/exp/experience.md')
            let fb = ['feedback.md', 'feedback_20261215.md', 'feedback_20261223.md'].map((f) => read(`sgud/feedback/${f}`)).join('\n') //回饋檔過長整理(2026-12-15 da1221、2026-12-23 da1472c)已把有結論者逐字抽出至後兩檔, 故回饋之紀錄含該二檔
            let r = [
                ex.includes('## 2026-12-13 dai1139b:使用者常設規則'),
                ex.includes('同批新條目之排序依據寫成可執行之資料') && ex.includes('伺服器以「輸入 token ＋ completion 上限」驗脈絡') && ex.includes('「原 N 條零改動」以逐條 canonical JSON 雜湊表釘住'),
                fb.includes('dispatch-opencode(處置列:取代上列 dai1139 同步列之順序與隱私敘述'),
                ['第 71、73、94、114、116、128、131、134、136、140、176、178、216、420、433、499、733 行', '`references/opencode-flags.md:53-61`、`:101`、`:115`、`:119-125`', '`references/opencode-check-history.md:15`、`:19`、`:21-31`'].every((s) => fb.includes(s)),
                fb.includes('(處置列:撤回上列「條目加 `dataPolicy` 標記欄位」之建議)') && fb.includes('**撤回**'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

})
