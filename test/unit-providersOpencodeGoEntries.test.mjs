import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersOpencodeGoEntries.test.mjs — 內建providers之OpenCode Go條目(CLI類; Gitea #65, 2026-11-03 da65; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1)
//
// 規格來源(任務書〈要做的事〉2與〈必要之測試〉第二項):
//   G1 目錄新增CLI類Go條目: kind 'opencode'、provider 'opencode-go'(金鑰注入之provider鍵, 須與model前綴同名);
//   G2 id前綴 `ocgo:`、金鑰變數 `OPENCODE_GO_KEYS`(不沿用OPENCODE_KEYS: Go訂閱綁工作區, 本機實測同一份OPENCODE_KEYS內第1把Go用量端點200、第2把403);
//   G3 條目經resolveProviders以金鑰變數展開keys、移除envVar; 缺變數列入skipped不拋;
//   G4 檔位逐條依型錄核對(下列VARIANTS為2026-11-03以Go金鑰注入後`opencode models opencode-go --verbose`〔opencode 1.19.5〕之實查);
//   G5 REST類Go條目不收(Go基底必帶x-opencode-session, 見providers.mjs檔頭【OpenCode Go】段);
//   G6 既有條目與修前差異為0(除條數外): 以一次性比對腳本核對〔見報告〕, 不以指紋測試固定;
//   G7 條目防寫: 與其餘oc:條目同用OC_READONLY(edit:deny＋bash:ask), 不deny bash。
// 全部不連網、不呼叫任何AI模型(整合案以假opencode執行檔)。「條目 ⊆ 官方Go型錄」之連網守門在 test/api-providersOpencodeGo.test.mjs。


//2026-11-03 Go型錄(opencode 1.19.5 CLI)各模型之檔位; 空陣列代表無檔位
//(2026-11-07曾增1條免費期條目, 2026-11-10因上游下架移除而回到8條, 見providers.mjs檔頭Go型錄漂移紀錄與本檔末「已下架」案;
// 2026-12-02 dai807: 首條beam-free〔low/medium/high/xhigh/max〕因上游下架移除, 見unit-providersBeamFreeRemoved)
//2026-12-13 dai1139c: 移除minimax-m3.1-flash〔low/medium/high/xhigh/max〕、qwen3.8-flash〔low/medium/xhigh; 原目錄唯一取xhigh之例外〕、mimo-v2.6-flash〔無檔位〕、muse-spark-1.3-contributor〔minimal/low/medium/high/xhigh〕四條付費款(使用者裁定; 見unit-providersFreeStandingRule A5), 新增muse-ember-1.1-free
let VARIANTS = {
    'deepseek-v4.1-flash': ['low', 'high', 'max'],
    'glm-5.3-flash': ['low', 'high', 'max'],
    //(2026-11-30 da762c曾增hungerg-free〔無檔位〕、hy4-flash-free〔none/high〕, 2026-12-01 dai799因上游下架移除, 見unit-providersOpencodeGoNewFree)
    //(2026-12-13 dai1139曾增subq-savant-1.4-free〔low/high/max〕, 2026-12-24因官方Go型錄已無此id移除, 見unit-providersSubqFreeRemoved)
    'iceman-contributor-free': [],
    //(2026-12-13 dai1139c曾增muse-ember-1.1-free〔minimal/low/medium/high/xhigh/max〕, 2026-12-17 da1295因官方Go型錄已無此id移除, 見unit-providersMuseGoFreeRemoved)
    'beam-contributor': ['low', 'medium', 'high', 'xhigh', 'max'], //2026-12-14 dai1148c新增(公開Go型錄 /inference/go/v1/models 之 variants 欄; 見unit-providersBeamContributorGo)
}

//條目順序(既有3條維持2026-11-03起依當時隱私分組之原順序, 屬歷史沿革、不動; 2026-11-30 da762c曾於mimo之後、iceman之前新增之兩條已於2026-12-01 dai799移除; 2026-12-02 dai807移除原首條beam-free; 2026-12-13 dai1139c移除其間之minimax、qwen、mimo、muse-spark四條)
let GO_IDS = [
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    //(2026-12-13 dai1139曾新增ocgo:opencode-go/subq-savant-1.4-free〔dai1139b依使用者常設規則改置最末〕, 2026-12-24因官方Go型錄已無此id移除)
    //(2026-12-13 dai1139c曾於此新增ocgo:opencode-go/muse-ember-1.1-free, 2026-12-17 da1295因官方Go型錄已無此id移除)
    'ocgo:opencode-go/beam-contributor', //2026-12-14 dai1148c新增(會以請求資料訓練, 條目註解以【訓練資料】標註), 接在最末(當時居muse-ember之後, 該條已於2026-12-17 da1295、subq-savant已於2026-12-24移除而現緊接iceman-contributor-free之後; 既有條目之相對順序不動)
]

let goEntries = providers.filter((p) => p.id.startsWith('ocgo:'))


describe('providers之OpenCode Go條目(CLI類)', function() {

    cliGuard()

    describe('欄位(G1、G2、G7)', function() {

        it('恰有4條(2026-11-30 da762c: 8 → 10; 2026-12-01 dai799: 10 → 8; 2026-12-02 dai807: 8 → 7; 2026-12-13 dai1139: 7 → 8; 同日dai1139c: 8 → 5〔移除4條付費款、新增muse-ember-1.1-free〕; 2026-12-14 dai1148c: 5 → 6〔新增beam-contributor〕; 2026-12-17 da1295: 6 → 5〔因官方Go型錄已無而移除muse-ember-1.1-free〕; 2026-12-24: 5 → 4〔同因移除subq-savant-1.4-free〕), 順序固定(既有3條依2026-11-03起之原順序、dai1148c新收之beam-contributor接在最末)', function() {
            assert.strict.deepEqual(goEntries.map((p) => p.id), GO_IDS)
        })

        it('每條: kind=opencode、provider=opencode-go、model為id去掉ocgo:前綴且以opencode-go/開頭(provider與model配對)', function() {
            let r = goEntries.map((p) => [p.kind, p.provider, p.model === p.id.replace(/^ocgo:/, ''), p.model.startsWith(`${p.provider}/`)])
            assert.strict.deepEqual([goEntries.length, r], [4, GO_IDS.map(() => ['opencode', 'opencode-go', true, true])])
        })

        it('每條envVar為OPENCODE_GO_KEYS(不沿用OPENCODE_KEYS)', function() {
            assert.strict.deepEqual([goEntries.length, goEntries.map((p) => p.envVar)], [4, GO_IDS.map(() => 'OPENCODE_GO_KEYS')])
        })

        it('每條防寫同其餘oc:條目: permission為{edit:deny, bash:ask}, 不deny bash; 不匿名(無useStoredAuth:false, Go須金鑰)', function() {
            let r = goEntries.map((p) => [p.config.permission, p.useStoredAuth])
            assert.strict.deepEqual([goEntries.length, r], [4, GO_IDS.map(() => [{ edit: 'deny', bash: 'ask' }, undefined])])
        })

        it('每條只含預期欄位(id/model/kind/provider/envVar/detectTruncation/config/extraArgs; iceman另有outputTokenMax), config只有permission', function() {
            let r = goEntries.map((p) => [Object.keys(p).sort(), Object.keys(p.config)])
            let base = ['config', 'detectTruncation', 'envVar', 'id', 'kind', 'model', 'provider']
            let rr = goEntries.map((p) => {
                let ks = VARIANTS[p.model.replace('opencode-go/', '')].length > 0 ? [...base, 'extraArgs'] : [...base]
                if (p.id === 'ocgo:opencode-go/iceman-contributor-free') {
                    ks.push('outputTokenMax') //2026-11-04 da78: context 262144級維持CLI原預設以保輸入餘裕
                }
                return [ks.sort(), ['permission']]
            })
            assert.strict.deepEqual([goEntries.length, r], [4, rr])
            assert.strict.deepEqual(goEntries.filter((p) => 'outputTokenMax' in p).map((p) => [p.id, p.outputTokenMax]), [['ocgo:opencode-go/iceman-contributor-free', 32000]])
        })

        it('每條detectTruncation為true(2026-11-04 da78, Gitea #78: Go推理模型長提示詞被輸出上限截斷時須回報incomplete而非靜默成功; 帳本R-OCGO-4); 非Go之opencode條目不帶(行為不變)', function() {
            let others = providers.filter((p) => p.kind === 'opencode' && !p.id.startsWith('ocgo:'))
            assert.strict.deepEqual([goEntries.length, goEntries.map((p) => p.detectTruncation), others.length > 0, others.filter((p) => 'detectTruncation' in p).length], [4, GO_IDS.map(() => true), true, 0])
        })

    })

    describe('檔位逐條依型錄核對(G4)', function() {

        it('有檔位者帶--variant且該檔位在其型錄檔位內; 無檔位者不帶extraArgs', function() {
            let bad = []
            for (let p of goEntries) {
                let vs = VARIANTS[p.model.replace('opencode-go/', '')]
                if (!vs) {
                    bad.push([p.id, 'no catalog entry'])
                    continue
                }
                if (vs.length === 0) {
                    if ('extraArgs' in p) {
                        bad.push([p.id, 'has extraArgs but model has no variants'])
                    }
                    continue
                }
                let ea = p.extraArgs
                if (!Array.isArray(ea) || ea.length !== 2 || ea[0] !== '--variant' || !vs.includes(ea[1])) {
                    bad.push([p.id, ea])
                }
            }
            assert.strict.deepEqual([goEntries.length, bad], [4, []])
        })

        it('思考強度一律high(2026-09-30使用者指示): 型錄有high者帶high; 無high者取xhigh(原唯一之例外qwen3.8-flash已於2026-12-13 dai1139c移除, 現無此例外: 目前4條皆有high或無檔位)', function() {
            let r = goEntries.map((p) => {
                let vs = VARIANTS[p.model.replace('opencode-go/', '')]
                return vs.length === 0 ? null : p.extraArgs[1]
            })
            let rr = goEntries.map((p) => {
                let vs = VARIANTS[p.model.replace('opencode-go/', '')]
                if (vs.length === 0) {
                    return null
                }
                return vs.includes('high') ? 'high' : 'xhigh'
            })
            assert.strict.deepEqual(r, rr)
            assert.strict.deepEqual(rr, ['high', 'high', null, 'high']) //2026-12-24移除subq-savant-1.4-free('high'); 2026-12-17 da1295移除最末之muse-ember-1.1-free('high'); 2026-12-14 dai1148c於最末新增beam-contributor('high');2026-12-01 dai799: 移除hungerg-free(null)與hy4-flash-free('high'); 2026-12-02 dai807: 移除首條beam-free('high'); 2026-12-13 dai1139新增subq-savant-1.4-free('high'), dai1139b起居最末; dai1139c移除minimax('high')、qwen3.8-flash('xhigh')、mimo(null)、muse-spark('high')並於最末新增muse-ember-1.1-free('high')
            assert.ok(!rr.includes('xhigh'), '前提: 目錄已無取xhigh之例外條目(qwen3.8-flash已移除)')
        })

    })

    describe('目錄位置與REST類不收(G5)', function() {

        it('Go條目連續相鄰, 緊接最後一條oc:opencode/*之後、agy:之前', function() {
            let ids = providers.map((p) => p.id)
            let first = ids.indexOf(GO_IDS[0])
            let idx = GO_IDS.map((id) => ids.indexOf(id))
            let lastOc = ids.filter((id) => id.startsWith('oc:opencode/')).pop()
            let r = [
                idx.every((v, i) => v === first + i),
                ids[first - 1],
                ids[first - 1] === lastOc,
                ids[first + GO_IDS.length].startsWith('agy:'),
            ]
            //最後一條oc:opencode/*: 2026-11-30 da762殿後新增iceman-free與seaglass-alpha-free後為seaglass(原為nemotron-3.5-super-vl-free); 2026-12-13 dai1136因上游下架移除seaglass後為iceman-free; 同日dai1139b三條新增者接在iceman-free之後而為flint-v1.1-free; 2026-12-31新增者接在其後而為crux-alpha-free
            assert.strict.deepEqual(r, [true, 'oc:opencode/crux-alpha-free', true, true])
        })

        it('無REST類Go條目: 無條目baseURL指向/inference/go, 亦無api-*類kind之id含go', function() {
            let r = providers.filter((p) => /\/inference\/go|\/zen\/go/i.test(String(p.baseURL || '')) || (/^api-/.test(p.kind) && /(^|[:/_-])go([:/_-]|$)/i.test(p.id)))
            assert.strict.deepEqual([goEntries.length, r], [4, []])
        })

        it('內建目錄共39條(原29＋Go 8＋agy Hydrogen 1〔2026-11-13 Gitea #137〕－oc:opencode/glm-5.3-flash-free 1〔2026-11-18 下架〕－poolside兩條目〔2026-11-21 dl583移除〕＋oc:opencode/hy4-flash-free 1〔2026-11-24 tdai3新增〕＋oc:opencode/iceman-free與seaglass-alpha-free 2〔2026-11-30 da762新增〕＋codex:gpt-6.2-sol與agy Neon、Carbon 3〔2026-11-30 da762b新增〕＋ocgo:opencode-go/hungerg-free與hy4-flash-free 2〔2026-11-30 da762c新增〕－同兩條〔2026-12-01 dai799因上游下架移除〕－oc:opencode/beam-free與ocgo:opencode-go/beam-free 2〔2026-12-02 dai807因上游下架移除〕＝39; －oc:opencode/flint-40b-free 1〔2026-12-10 dai1063因上游下架移除〕＝38; 2026-12-10起總數以README量級感受所載為準, 不逐輪硬寫), id不重複', function() {
            let ids = providers.map((p) => p.id)
            let t = readmeTotals()
            assert.strict.deepEqual([ids.length, new Set(ids).size], [t.total, t.total])
        })

    })

    describe('經resolveProviders展開(G3)', function() {

        it('給OPENCODE_GO_KEYS(逗號多把): 4條皆展開keys、移除envVar、其餘欄位原樣', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111, oc_sk_bbb222' }, pick: GO_IDS })
            let got = r.providers
            assert.strict.deepEqual(
                [got.map((p) => p.id), got.map((p) => p.keys), got.map((p) => 'envVar' in p), r.skipped, r.missing],
                [GO_IDS, GO_IDS.map(() => ['oc_sk_aaa111', 'oc_sk_bbb222']), GO_IDS.map(() => false), [], []],
            )
            let src = goEntries.map((p) => ({ ...p, envVar: undefined }))
            let rest = got.map((p) => {
                let { keys, ...x } = p
                return x
            })
            assert.strict.deepEqual(rest, src.map((x) => {
                let { envVar, ...y } = x
                return y
            }))
        })

        it('缺OPENCODE_GO_KEYS(含空字串、全空白): 4條全列入skipped(envVar為OPENCODE_GO_KEYS)、不拋、不進providers', function() {
            let rs = [{}, { OPENCODE_GO_KEYS: '' }, { OPENCODE_GO_KEYS: '  ,  ' }].map((env) => resolveProviders(providers, { env, pick: GO_IDS }))
            let r = rs.map((x) => [x.providers.length, x.skipped.map((s) => s.id), x.skipped.every((s) => s.envVar === 'OPENCODE_GO_KEYS')])
            assert.strict.deepEqual(r, rs.map(() => [0, GO_IDS, true]))
        })

        it('只設OPENCODE_KEYS(不設OPENCODE_GO_KEYS): Go條目不展開(不沿用OPENCODE_KEYS), 免費REST條目照常展開', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_KEYS: 'oc_sk_free1,oc_sk_free2' } })
            let ids = r.providers.map((p) => p.id)
            assert.strict.deepEqual(
                [ids.some((id) => id.startsWith('ocgo:')), r.skipped.filter((s) => s.id.startsWith('ocgo:')).length, ids.includes('zen:jev-1.13-free')],
                [false, 4, true],
            )
        })

        it('全取且備齊OPENCODE_GO_KEYS: Go條目4條在providers內、順序同目錄', function() {
            let r = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
            assert.strict.deepEqual(r.providers.filter((p) => p.id.startsWith('ocgo:')).map((p) => p.id), GO_IDS)
        })

    })

    describe('經dispatchAiFallback以假opencode執行(整合, G1)', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('opencodegoentries')
        })
        after(function() {
            fake.clean()
        })

        //Go條目預設有用量閘(quotaGate, 帳本R-SPAWNGATE-2): 以假讀者代替官方用量端點, 全套不外連(帳本R-TESTHYG-1); 回低用量(不擋), 記錄被查之金鑰
        let fakeGate = (asked) => ({
            state: createQuotaGateState(),
            usage: async ({ key }) => {
                asked.push(key)
                let w = { percent: 1, status: 'ok', resetsAt: '2026-12-31T00:00:00.000Z' }
                return { ok: true, usage: { rolling: w, weekly: w, monthly: w } }
            },
        })

        it('金鑰以OPENCODE_AUTH_CONTENT注入 {"opencode-go":{type:api,key}}, argv為 run --agent build -m opencode-go/<id> --format json [--variant](--format json為detectTruncation所加, 2026-11-04 da78)', async function() {
            let rr = resolveProviders(providers, {
                env: { OPENCODE_GO_KEYS: 'oc_sk_go_test_key' },
                pick: ['ocgo:opencode-go/glm-5.3-flash', 'ocgo:opencode-go/iceman-contributor-free'], //2026-12-13 dai1139c: 原第2條mimo-v2.6-flash(無檔位)已移除, 改以同為無檔位之iceman-contributor-free驗「無--variant」(其outputTokenMax: 32000另使子行程多一環境變數, 不入argv)
                exes: { opencode: fake.exe },
            })
            let rs = []
            let asked = []
            let quotaGate = fakeGate(asked)
            for (let p of rr.providers) {
                let r = await dispatchAiFallback('hello', { providers: [p], quotaGate })
                let o = fake.lastReport() //2026-11-24 tdai4b: 結果之stdout已遮蔽注入之金鑰(帳本R-REDACT-3), 改讀假CLI之側通道報告
                rs.push([
                    r.ok,
                    r.providerId,
                    o.args,
                    JSON.parse(o.env.OPENCODE_AUTH_CONTENT),
                    JSON.parse(o.env.OPENCODE_CONFIG_CONTENT),
                    o.stdin,
                ])
            }
            let perm = { permission: { edit: 'deny', bash: 'ask' } }
            assert.strict.deepEqual(rs, [
                [true, 'ocgo:opencode-go/glm-5.3-flash', ['run', '--agent', 'build', '-m', 'opencode-go/glm-5.3-flash', '--format', 'json', '--print-logs', '--log-level', 'ERROR', '--variant', 'high'], { 'opencode-go': { type: 'api', key: 'oc_sk_go_test_key' } }, perm, 'hello'],
                [true, 'ocgo:opencode-go/iceman-contributor-free', ['run', '--agent', 'build', '-m', 'opencode-go/iceman-contributor-free', '--format', 'json', '--print-logs', '--log-level', 'ERROR'], { 'opencode-go': { type: 'api', key: 'oc_sk_go_test_key' } }, perm, 'hello'],
            ])
            assert.strict.deepEqual(asked, ['oc_sk_go_test_key']) //同一把金鑰之用量查詢走注入之讀者, 第2條目取快取
        })

        it('多把金鑰逐把輪替: 第1把失敗(假CLI回Invalid API key)時換第2把, 且兩把都以opencode-go為provider鍵', async function() {
            let rr = resolveProviders(providers, {
                env: { OPENCODE_GO_KEYS: 'oc_sk_bad_one,oc_sk_good_two' },
                pick: ['ocgo:opencode-go/deepseek-v4.1-flash'], //2026-12-02 dai807: 原以beam-free(已下架)驗同一機制, 改以deepseek-v4.1-flash
                exes: { opencode: fake.exe },
                patch: { 'ocgo:opencode-go/deepseek-v4.1-flash': { extraArgs: ['--fake-fail-key=oc_sk_bad_one'] } },
            })
            let asked = []
            let r = await dispatchAiFallback('hi', { providers: rr.providers, quotaGate: fakeGate(asked) })
            let o = fake.lastReport() //結果之stdout已遮蔽注入之金鑰, 讀側通道報告(第2把之呼叫)
            assert.strict.deepEqual(
                [r.ok, JSON.parse(o.env.OPENCODE_AUTH_CONTENT), r.tried.length],
                [true, { 'opencode-go': { type: 'api', key: 'oc_sk_good_two' } }, 2],
            )
            assert.strict.deepEqual(asked, ['oc_sk_bad_one', 'oc_sk_good_two']) //逐把送出前各查一次用量(注入之讀者)
        })

    })

})


// 2026-11-10 da405(主控任務20261110193329): ocgo:opencode-go/crouton-alpha-free 上游下架, 自目錄移除(帳本R-OCGO-1⑩: 免費期模型會下架, 目錄與官方Go型錄一致為準)
// 本案守「已移除」與「移除後之行為」: 該id不在目錄; 指名者列入missing(不拋)而非靜默展開; 全取時Go條目恰為GO_IDS。
//   「目錄 ⊆ 官方Go型錄」之連網比對在 test/api-providersOpencodeGo.test.mjs(此處不連網)。
describe('已下架之ocgo:opencode-go/crouton-alpha-free(2026-11-10 da405)', function() {

    cliGuard()

    let ID = 'ocgo:opencode-go/crouton-alpha-free'

    it('目錄內無任何id或model含crouton之條目', function() {
        let hit = providers.filter((p) => /crouton/i.test(`${p.id} ${p.model || ''}`)).map((p) => p.id)
        assert.strict.deepEqual(hit, [])
    })

    it('resolveCatalogue({ pick: [該id] }): 即使備齊OPENCODE_GO_KEYS, providers為空、該id列入missing、不拋', function() {
        let { resolved } = resolveCatalogue({ pick: [ID], env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
        assert.strict.deepEqual(
            [resolved.providers.length, resolved.skipped, resolved.missing],
            [0, [], [ID]],
        )
    })

    it('全取且備齊OPENCODE_GO_KEYS: 展開之ocgo:條目恰為GO_IDS(4條; 2026-12-02 dai807起為7條、2026-12-13 dai1139新增subq-savant-1.4-free後為8條、dai1139c移除4條並新增muse-ember-1.1-free後為5條、2026-12-14 dai1148c新增beam-contributor後為6條、2026-12-17 da1295移除muse-ember-1.1-free後為5條、2026-12-24移除subq-savant-1.4-free後為4條), 不含該id', function() {
        let { resolved } = resolveCatalogue({ env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111' } })
        let ids = resolved.providers.filter((p) => p.id.startsWith('ocgo:')).map((p) => p.id)
        assert.strict.deepEqual([ids, ids.includes(ID)], [GO_IDS, false])
    })

})
