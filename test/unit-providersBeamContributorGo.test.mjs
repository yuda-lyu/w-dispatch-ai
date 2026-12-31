import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { countsOf, readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersBeamContributorGo.test.mjs — 內建條目 ocgo:opencode-go/beam-contributor(2026-12-14 dai1148c, 主控任務: 排程第1148項重測; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1⑩、rulebook_opencodefree.md R-OCFREE-2⑦⑧)
//
// 規格來源(任務書與使用者2026-12-14指示):
//   B1 條目欄位(整物件): 同其餘ocgo:條目——provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true、config.permission防寫(edit:deny、bash:ask)、帶--variant high(公開Go型錄檔位low/medium/high/xhigh/max);
//      不設outputTokenMax、不覆寫limit(實測: 型錄context與伺服器上限相符, 條目原樣可用輸入約92萬token);
//   B2 位置(R-OCFREE-2⑦: 新收條目接在同群最末、既有條目不重排): ocgo:群最末(iceman-contributor-free之後; 2026-12-17 da1295移除muse-ember-1.1-free、2026-12-24移除subq-savant-1.4-free後)、其後為agy:群組之首(原agy:gemini-3.8-flash-high, 2026-12-23 da1472起為agy:gemini-4-hydrogen-high); 其前3條之相對順序不變;
//   B3 訓練資料標註(使用者指示: 「請標註會被拿去訓練模型, 這交由專案方/使用方決定, 這邊是主控與處理自有套件之功能, 不代為決定」): 條目註解首段以【訓練資料】起頭, 逐字引官方〈Privacy〉原文,
//      註明「是否使用、可送何種資料由專案方／使用方自行決定, 本套件不代為取捨」, 載明工作區須開之設定與【限地區】; 不得含取捨用語(敏感內容、殿後、只送無害、不送大脈絡、勿走、勿送);
//      README Go條目表之隱私欄標「以請求資料訓練、保留30天、限地區」且「工作區須開放此模型」; 同類之iceman-contributor-free用語一致(同為【訓練資料】首段、同樣由使用端決定);
//   B4 經resolveProviders展開(缺OPENCODE_GO_KEYS列入skipped、不拋)與經dispatchAiFallback以假opencode執行(金鑰注入、argv、防寫設定);
//   B5 實測數字(脈絡長度、耗時、用量)同時載於條目註解與README第131條, 且其推算(百分比、1048576 − 128000)可由數字重算;
//   B6 條數: 內建providers 40條(oc 10〔含oc:agnes-ai〕、ocgo 4、未設OPENCODE_GO_KEYS者36; 2026-12-24移除subq-savant-1.4-free兩條: 42 → 40; 2026-12-23 da1472: 41 → 42; 2026-12-17 da1295: 41 → 40、ocgo 6 → 5; 2026-12-19 da1374: 40 → 41), README「量級感受」句所載與目錄一致;
//   B7 sgud同步: 帳本R-OCGO-1、漂移紀錄、state、回饋各載本輪。
// 全部不連網、不呼叫任何AI模型(整合案以假opencode執行檔)。連網守門(目錄 ⊆ 官方Go型錄)在 test/api-providersOpencodeGo.test.mjs。


let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

let ID = 'ocgo:opencode-go/beam-contributor'
let ICEMAN_GO = 'ocgo:opencode-go/iceman-contributor-free'
//beam-contributor之前之ocgo:條目(2026-12-24移除subq-savant-1.4-free後為3條; 2026-12-17 da1295移除muse-ember-1.1-free後為4條; 原5條)
let PRIOR_GO = [
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    ICEMAN_GO,
]

//公開Go型錄(匿名GET /inference/go/v1/models, 2026-12-14)之beam-contributor檔位
let CATALOG_VARIANTS = ['low', 'medium', 'high', 'xhigh', 'max']

//官方Go頁〈Privacy〉與〈費用〉原文(2026-12-14讀取 https://opencode.ai/docs/console/go/; 逐字, 含彎引號)
let PRIVACY = 'Beam Contributor: Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.'
let REGION = 'Beam Contributor: Free. Not available in Angola, Belarus, Cambodia, China (including Hong Kong and Macau), Cuba, the Democratic Republic of the Congo, Equatorial Guinea, Iran, Iraq, Laos, Libya, Nigeria, North Korea, Russia, Syria, Turkmenistan, Uzbekistan, Venezuela, or the Crimea, Donetsk, and Luhansk regions of Ukraine.'
let SETTING = 'Allow paid endpoints that train on request data'
let OWN = '是否使用、可送何種資料由專案方／使用方自行決定, 本套件不代為取捨'

//取捨用語(替使用端決定可送何種資料、何者殿後之語; 同unit-providersFreeStandingRule之BANNED)
let BANNED = ['敏感內容', '殿後', '只送無害', '無害短', '不送大脈絡', '勿走', '勿送']
let bannedIn = (s) => BANNED.filter((w) => s.includes(w))

let find = (id) => providers.find((p) => p.id === id)

let src = read('src/providers.mjs')
let readme = read('README.md')

//條目於原始碼中之片段: 自該id行至其結尾大括號(含條目內之註解)
let entryOf = (id) => {
    let i = src.indexOf(`id: '${id}'`)
    let b = src.indexOf('\n    },', i)
    return i >= 0 && b > i ? src.slice(i, b) : ''
}
//條目內之註解行(去掉前導空白; 自欄位區之後起)
let commentsOf = (id) => entryOf(id).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('//'))

let entry = entryOf(ID)
let comments = commentsOf(ID)

//README第131條(單行)與Go條目表之列
let item131 = (readme.match(/^131\. .*$/m) || [''])[0]
let rowOf = (name) => {
    let line = readme.split('\n').find((l) => l.startsWith(`| \`${name}\` |`)) || ''
    return line.replace(/^\| /, '').replace(/ \|$/, '').split(' | ')
}


describe('ocgo:opencode-go/beam-contributor(2026-12-14 dai1148c收錄; 會以請求資料訓練, 由專案方／使用方自行決定)', function() {

    cliGuard()

    describe('B1 欄位', function() {

        it('整物件逐欄: id/model/kind/provider/envVar/detectTruncation/config.permission(防寫)/extraArgs(--variant high), 無outputTokenMax、limit、useStoredAuth等他欄', function() {
            assert.strict.deepEqual(find(ID), {
                id: ID,
                model: 'opencode-go/beam-contributor',
                kind: 'opencode',
                provider: 'opencode-go',
                envVar: 'OPENCODE_GO_KEYS',
                detectTruncation: true,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            })
        })

        it('檔位high在公開Go型錄之檔位內(有high故取high); model為id去掉ocgo:前綴且以provider為前綴(provider與model配對)', function() {
            let p = find(ID)
            assert.strict.deepEqual(
                [CATALOG_VARIANTS.includes(p.extraArgs[1]), p.model === p.id.replace(/^ocgo:/, ''), p.model.startsWith(`${p.provider}/`), 'outputTokenMax' in p, 'limit' in p],
                [true, true, true, false, false],
            )
        })

    })

    describe('B2 位置', function() {

        it('ocgo:恰4條(2026-12-24移除subq-savant-1.4-free後; 2026-12-17 da1295移除muse-ember-1.1-free後為5條, 原6條), 前3條之id與相對順序不變, beam-contributor為最末(iceman-contributor-free之後)且其後為agy:群組之首(2026-12-23 da1472起為Hydrogen)', function() {
            let ids = providers.map((p) => p.id)
            let go = ids.filter((x) => x.startsWith('ocgo:'))
            assert.strict.deepEqual(go, [...PRIOR_GO, ID])
            let i = ids.indexOf(ID)
            assert.strict.deepEqual([ids[i - 1], ids[i + 1]], [ICEMAN_GO, 'agy:gemini-4-hydrogen-high'])
        })

    })

    describe('B3 訓練資料標註(專案方／使用方自行決定, 本套件不代為取捨)', function() {

        it('條目註解首段以【訓練資料】起頭, 逐字引官方〈Privacy〉原文, 註明由專案方／使用方自行決定、本套件不代為取捨, 載明工作區設定', function() {
            let first = comments[0] || ''
            //首段: 自首行至【限地區】行之前
            let k = comments.findIndex((l) => l.startsWith('//【限地區】'))
            let para = k > 0 ? comments.slice(0, k).join('\n') : ''
            assert.strict.deepEqual(
                [first.startsWith('//【訓練資料】'), k > 0, para.includes(PRIVACY), para.includes(OWN), para.includes(SETTING), para.includes('Model access is disabled for beam-contributor in this workspace')],
                [true, true, true, true, true, true],
            )
        })

        it('【限地區】逐字引官方〈費用〉原文(含不可用之國家與地區清單); 註明本機可用不代表他處可用', function() {
            let line = comments.find((l) => l.startsWith('//【限地區】')) || ''
            assert.strict.deepEqual([line.includes(REGION), entry.includes('本機可用不代表他處可用')], [true, true])
        })

        it('條目區塊不含取捨用語(敏感內容、殿後、只送無害、無害短、不送大脈絡、勿走、勿送); 偵測函式對含取捨用語之字串確實回報', function() {
            assert.ok(entry.length > 3000, '前提: 須取得條目區塊')
            assert.strict.deepEqual(bannedIn(entry), [])
            assert.strict.deepEqual(bannedIn('敏感內容勿走此條; 殿後; 只送無害短提示; 不送大脈絡; 勿送'), BANNED)
        })

        it('用語與同類之iceman-contributor-free一致: 其註解首段亦以【訓練資料】起頭並註明「本套件不代為取捨」; README兩列之隱私欄皆以粗體標「以請求資料訓練」', function() {
            let ic = commentsOf(ICEMAN_GO)
            let iceRow = rowOf('iceman-contributor-free')
            let beamRow = rowOf('beam-contributor')
            assert.strict.deepEqual(
                [(ic[0] || '').startsWith('//【訓練資料】'), (ic[0] || '').includes('本套件不代為取捨'), iceRow[3].startsWith('**以請求資料訓練**'), beamRow[3].startsWith('**以請求資料訓練、保留 30 天、限地區**')],
                [true, true, true, true],
            )
        })

        it('README Go條目表beam-contributor列: 檔位high、隱私欄＝「**以請求資料訓練、保留 30 天、限地區**；工作區須開放此模型」; 列位於iceman-contributor-free列之後(2026-12-17 da1295移除muse-ember-1.1-free列、2026-12-24移除subq-savant-1.4-free列)', function() {
            let r = rowOf('beam-contributor')
            let lines = readme.split('\n')
            let iIceman = lines.findIndex((l) => l.startsWith('| `iceman-contributor-free` |'))
            let iSubq = lines.findIndex((l) => l.startsWith('| `subq-savant-1.4-free` |'))
            let iBeam = lines.findIndex((l) => l.startsWith('| `beam-contributor` |'))
            let iMuse = lines.findIndex((l) => l.startsWith('| `muse-ember-1.1-free` |'))
            assert.strict.deepEqual(
                [r.length, r[0], r[1], r[3], iIceman > 0 && iBeam === iIceman + 1, iMuse, iSubq],
                [5, '`beam-contributor`', 'high', '**以請求資料訓練、保留 30 天、限地區**；工作區須開放此模型', true, -1, -1],
            )
        })

        it('README第131條: 標明會以請求資料訓練、逐字引官方〈Privacy〉原文與工作區設定、由專案方／使用方自行決定且本套件只標註不排除不排後不限制; 改前／改後／使用端須做', function() {
            assert.ok(item131.length > 2000, '前提: 須取得README第131條')
            let r = [
                item131.includes('【訓練資料】本模型會以請求資料（提示詞與回應）訓練模型'),
                item131.includes(`「${PRIVACY}」`),
                item131.includes(`「${SETTING}」`),
                item131.includes('是否使用此條目、可送何種資料，由專案方／使用方自行決定，本套件不代為取捨'),
                item131.includes('本套件只標註、不排除、不排後、不限制可送內容'),
                item131.includes('**改前**：`pick` 指名此 id 者列入 `missing`') && item131.includes('**改後**：有 `OPENCODE_GO_KEYS` 時 `pick` 指名者展開為條目') && item131.includes('**使用端須做**'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('README Go段隱私句含Beam Contributor之train-on-data開關與官方原文, 且仍載「本套件不代為取捨」', function() {
            let line = (readme.match(/^.*本套件不代為取捨。$/gm) || []).find((l) => l.includes('providers.mjs` 各條目註解')) || ''
            assert.strict.deepEqual(
                [line.includes('Iceman Contributor 與 Beam Contributor 須開 train-on-data 開關'), line.includes(`「${PRIVACY.replace('Beam Contributor: ', '')}」`) || line.includes(PRIVACY.slice('Beam Contributor: '.length)), bannedIn(line)],
                [true, true, []],
            )
        })

    })

    describe('B4 經resolveProviders展開與經dispatchAiFallback以假opencode執行', function() {

        it('給OPENCODE_GO_KEYS(逗號多把): 展開keys、移除envVar、其餘欄位原樣; 缺變數(含空字串、全空白)列入skipped且不拋、不進providers', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111, oc_sk_bbb222' }, pick: [ID] })
            let src0 = find(ID)
            let { envVar, ...rest } = src0
            assert.strict.deepEqual(
                [r.providers.map((p) => p.id), r.providers[0].keys, 'envVar' in r.providers[0], r.skipped, r.missing],
                [[ID], ['oc_sk_aaa111', 'oc_sk_bbb222'], false, [], []],
            )
            let { keys, ...got } = r.providers[0]
            assert.strict.deepEqual(got, rest)
            let rs = [{}, { OPENCODE_GO_KEYS: '' }, { OPENCODE_GO_KEYS: '  ,  ' }].map((env) => resolveProviders(providers, { env, pick: [ID] }))
            assert.strict.deepEqual(rs.map((x) => [x.providers.length, x.skipped.map((s) => [s.id, s.envVar]), x.missing]), rs.map(() => [0, [[ID, 'OPENCODE_GO_KEYS']], []]))
        })

        it('全取: 備齊OPENCODE_GO_KEYS時ocgo:共4條且beam-contributor為最末; 未設時4條全列入skipped、providers為37條(2026-12-31新增crux-alpha-free: 36 → 37; 2026-12-24移除subq-savant-1.4-free兩條: 37 → 36、ocgo: 5 → 4; 其前: 2026-12-23 da1472移除agy兩條、新增fable-5.2三條: 36 → 37; 其前: 2026-12-15 lh1252: 33 → 35; 2026-12-17 da1295移除muse-ember-1.1-free: ocgo: 6 → 5, 未設者35不變; 2026-12-19 da1374新增agy:gemini-helium-high: 35 → 36)', function() {
            let r1 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
            let go = r1.providers.filter((p) => p.id.startsWith('ocgo:')).map((p) => p.id)
            assert.strict.deepEqual(go, [...PRIOR_GO, ID])
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            assert.strict.deepEqual(
                [r0.providers.length, r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').map((s) => s.id)],
                [37, [...PRIOR_GO, ID]],
            )
        })

        describe('假opencode', function() {

            let fake = null
            before(function() {
                fake = createFakeCli('beamcontributorgo')
            })
            after(function() {
                fake.clean()
            })

            it('金鑰以OPENCODE_AUTH_CONTENT注入 {"opencode-go":{type:api,key}}, argv為 run --agent build -m opencode-go/beam-contributor --format json … --variant high, 防寫設定{edit:deny,bash:ask}', async function() {
                let rr = resolveProviders(providers, {
                    env: { OPENCODE_GO_KEYS: 'oc_sk_go_beam_key' },
                    pick: [ID],
                    exes: { opencode: fake.exe },
                })
                let asked = []
                let w = { percent: 1, status: 'ok', resetsAt: '2026-12-31T00:00:00.000Z' }
                let quotaGate = {
                    state: createQuotaGateState(),
                    usage: async ({ key }) => {
                        asked.push(key)
                        return { ok: true, usage: { rolling: w, weekly: w, monthly: w } } //低用量(不擋), 全套不外連
                    },
                }
                let r = await dispatchAiFallback('hello', { providers: rr.providers, quotaGate })
                let o = fake.lastReport()
                assert.strict.deepEqual(
                    [r.ok, r.providerId, o.args, JSON.parse(o.env.OPENCODE_AUTH_CONTENT), JSON.parse(o.env.OPENCODE_CONFIG_CONTENT), o.stdin, asked],
                    [true, ID, ['run', '--agent', 'build', '-m', 'opencode-go/beam-contributor', '--format', 'json', '--print-logs', '--log-level', 'ERROR', '--variant', 'high'], { 'opencode-go': { type: 'api', key: 'oc_sk_go_beam_key' } }, { permission: { edit: 'deny', bash: 'ask' } }, 'hello', ['oc_sk_go_beam_key']],
                )
            })

        })

    })

    describe('B5 實測數字同時載於條目註解與README第131條, 且可重算', function() {

        it('脈絡長度(總token與占型錄上限之百分比、被拒之訊息、可用輸入推算)與耗時、用量: 條目註解與README第131條逐項相符', function() {
            let pairs = [
                ['總token 284,643(型錄上限之27.1%)答對12.5s', '總 token 284,643（型錄上限 1,048,576 之 27.1%）'],
                ['總token 891,562(型錄上限之85.0%)答對26.2s', '891,562（85.0%）答對（12.5、26.2 秒'],
                ['your input and output limit come to at least 1131133 tokens', 'your input and output limit come to at least 1131133 tokens'],
                ['可用輸入約92萬token(1048576扣128000', '1,048,576 − 128,000＝920,576'],
                ['總token 1,008,991, 型錄上限之96.2%)以outputTokenMax 32000答對21.5s', '1,008,991 token〔型錄上限之 96.2%〕以 `outputTokenMax: 32000` 答對，21.5 秒'],
                ['簡答5.6s(回OK)、重測3.6s與3.8s皆回OK(中位數3.8s)', '簡答 5.6 秒回 OK（重測 3.6、3.8 秒，中位數 3.8 秒'],
                ['推理題3.7s答對(122)、重測3.6s答對(109)', '推理題 3.7 秒答對（122；重測 3.6 秒答對 109）'],
                ['read工具讀相對路徑5.4s正確', 'read 工具讀相對路徑 5.4 秒正確'],
                ['寫檔金絲雀6.6s被唯讀鎖擋下未落地(ok:false、errorType \'denied\'、deniedTool bash', '寫檔金絲雀 6.6 秒被防寫擋下未落地（`ok: false`、`errorType: \'denied\'`、`deniedTool: \'bash\'`）'],
                ['key#1三視窗rolling 0%／weekly 0%／monthly 81%、key#2 0%／0%／28%, 全程不變', 'key#1 三視窗 rolling 0%／weekly 0%／monthly 81%、key#2 0%／0%／28%，全程不變'],
            ]
            let r = pairs.map(([a, b]) => [a, entry.includes(a), item131.includes(b)])
            assert.strict.deepEqual(r, pairs.map(([a]) => [a, true, true]))
        })

        it('推算可由數字重算: 百分比取自「總token ÷ 型錄context 1048576」、可用輸入＝context − 預設max_tokens 128000＝920576; 被拒之100.3萬在可用輸入之上、已證89.2萬在其下', function() {
            let ctx = 1048576
            let pct = (n) => Math.round(n / ctx * 1000) / 10
            assert.strict.deepEqual([pct(284643), pct(891562), pct(1008991)], [27.1, 85.0, 96.2])
            let usable = ctx - 128000
            assert.strict.deepEqual(usable, 920576)
            assert.ok(usable > 891562 && usable < 1003000, '前提: 已證答對之89.2萬在可用輸入之下、被拒之約100.3萬在其上')
            //伺服器回報之「輸入＋輸出上限至少1131133」＝輸入約1,003,133＋128,000
            assert.strict.deepEqual(1131133 - 128000, 1003133)
            //outputTokenMax調為32000後之可用輸入約1,016,576, 高於1,008,991(同一輸入答對)
            assert.ok(ctx - 32000 > 1008991, '前提: 調低輸出上限後之可用輸入須容得下1,008,991')
        })

    })

    describe('B6 條數', function() {

        it('內建providers 41條(2026-12-31新增crux-alpha-free: 40 → 41、未設者36 → 37、oc:opencode/* 9 → 10; 其前: 2026-12-24移除subq-savant-1.4-free兩條: 42 → 40、未設者37 → 36; 其前: 2026-12-23 da1472移除agy兩條、新增fable-5.2三條: 41 → 42、未設者36 → 37; 其前: 2026-12-15 lh1252新增兩條CLI訂閱條目: 39 → 41、未設OPENCODE_GO_KEYS者33 → 35; 2026-12-17 da1295移除ocgo: muse-ember-1.1-free: 41 → 40、ocgo: 6 → 5; 2026-12-19 da1374新增agy:gemini-helium-high: 40 → 41、未設者35 → 36; oc: 10〔含oc:agnes-ai〕、oc:opencode/* 9、ocgo: 4); README「量級感受」句所載之條數與目錄一致', function() {
            let c = countsOf(providers)
            let ids = providers.map((p) => p.id)
            assert.strict.deepEqual(
                [c, new Set(ids).size, ids.filter((x) => x.startsWith('oc:')).length, readmeTotals()],
                [{ total: 41, go: 4, noGo: 37, ocFree: 10 }, 41, 11, { total: 41, go: 4, noGo: 37 }],
            )
        })

    })

    describe('B7 檔頭與sgud同步', function() {

        it('providers.mjs檔頭dai1148c紀錄: 重測結果、脈絡長度、用量、處置(收錄為ocgo:最末)、條數38 → 39; dai911b之待測句標明已重測', function() {
            let a = src.indexOf('2026-12-14 dai1148c之beam-contributor重測與收錄')
            let blk = a >= 0 ? src.slice(a, a + 6000) : ''
            let r = [
                a >= 0,
                blk.includes('簡答5.6s') && blk.includes('寫檔金絲雀6.6s'),
                blk.includes('總token 284,643答對12.5s') && blk.includes('891,562(型錄上限之85.0%)答對26.2s') && blk.includes('至少1,131,133 > 1,048,576'),
                blk.includes('置於ocgo:群最末'),
                blk.includes('38 → 39'),
                src.includes('屬待測而非結案(2026-12-14 dai1148c已重測通過並收錄'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

        it('sgud: 帳本R-OCGO-1記本輪收錄與本檔、漂移紀錄、state索引、回饋各載本輪', function() {
            let go = read('sgud/rule/rulebook_opencodego.md')
            let drift = read('sgud/rule/rulebook_opencodego_drift.md')
            let idx = read('sgud/state/state.md')
            let fb = read('sgud/feedback/feedback.md') + read('sgud/feedback/feedback_20261223.md') //已有結論之列於2026-12-23 da1472c逐字抽出至後者
            let r = [
                go.includes('2026-12-14 dai1148c') && go.includes('test/unit-providersBeamContributorGo.test.mjs') && go.includes('beam-contributor'),
                drift.includes('2026-12-14 dai1148c') && drift.includes('beam-contributor'),
                idx.includes('dai1148c'),
                fb.includes('dai1148c'),
            ]
            assert.strict.deepEqual(r, r.map(() => true))
        })

    })

})
