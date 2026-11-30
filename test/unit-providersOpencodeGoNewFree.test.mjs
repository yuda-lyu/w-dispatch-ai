import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createQuotaGateState } from '../src/goQuotaGate.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'


// unit-providersOpencodeGoNewFree.test.mjs — OpenCode Go 方案新收之兩條免費期條目(2026-11-30 da762c; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1)
//
// 規格來源(主控任務20261130113736之da762c〈主控已定〉):
//   F1 實測成功之Go free模型若尚無條目即新增 `ocgo:opencode-go/<id>`, 欄位比照既有ocgo: free條目(beam-free: kind opencode、provider opencode-go、
//      envVar OPENCODE_GO_KEYS、須金鑰不匿名、detectTruncation true、唯讀鎖{edit:deny,bash:ask}); 檔位依CLI型錄(hungerg-free無檔位、hy4-flash-free為none/high → high);
//   F2 位置: 帳本R-OCGO-1⑦(不訓練者在前、會訓練者〔iceman、muse〕殿後), 置於mimo-v2.6-flash之後、iceman-contributor-free之前, 既有8條相對次序不變;
//   F3 條數: 內建providers 41 → 43(ocgo: 8 → 10); 未設OPENCODE_GO_KEYS者仍33條;
//   F4 換把: 已到頂之金鑰(用量端點2026-11-30實見之形狀: monthly status 'rate-limited'、percent 100)由quotaGate略過, 改用下一把(主控已定第1項);
//   F5 官方Privacy標於條目註解(hungerg-free「不以資料訓練」); 實測結果與CLI型錄欄位載於條目註解、檔頭漂移紀錄與README。
// 全部不連網、不呼叫任何AI模型(整合案以假opencode執行檔; 用量以注入之usage函數)。「條目 ⊆ 官方Go型錄」之連網守門在 test/api-providersOpencodeGo.test.mjs。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let HUNGERG = 'ocgo:opencode-go/hungerg-free'
let HY4 = 'ocgo:opencode-go/hy4-flash-free'
let READONLY = { permission: { edit: 'deny', bash: 'ask' } }

//F1: 整物件(欄位集合、各值、config之深層內容)
let WANT = {
    [HUNGERG]: { id: HUNGERG, model: 'opencode-go/hungerg-free', kind: 'opencode', provider: 'opencode-go', envVar: 'OPENCODE_GO_KEYS', detectTruncation: true, config: READONLY },
    [HY4]: { id: HY4, model: 'opencode-go/hy4-flash-free', kind: 'opencode', provider: 'opencode-go', envVar: 'OPENCODE_GO_KEYS', detectTruncation: true, config: READONLY, extraArgs: ['--variant', 'high'] },
}

//F2: Go條目全序(2026-11-30起10條)
let GO_IDS = [
    'ocgo:opencode-go/beam-free',
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/minimax-m3.1-flash',
    'ocgo:opencode-go/qwen3.8-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/mimo-v2.6-flash',
    HUNGERG,
    HY4,
    'ocgo:opencode-go/iceman-contributor-free',
    'ocgo:opencode-go/muse-spark-1.3-contributor',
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


describe('OpenCode Go新收免費期條目(2026-11-30 da762c)', function() {

    describe('欄位(F1)', function() {

        it('hungerg-free: 整物件相等(無檔位故無extraArgs; 須金鑰: envVar OPENCODE_GO_KEYS、無useStoredAuth; 唯讀鎖; detectTruncation)', function() {
            assert.strict.deepEqual(find(HUNGERG), WANT[HUNGERG])
        })

        it('hy4-flash-free: 整物件相等(型錄檔位none/high → --variant high)', function() {
            assert.strict.deepEqual(find(HY4), WANT[HY4])
        })

        it('與既有免費期條目beam-free同形: 除id／model／extraArgs外之欄位逐鍵相等(比照既有ocgo: free條目)', function() {
            let strip = (p) => {
                let { id, model, extraArgs, ...rest } = p
                return rest
            }
            let beam = strip(find('ocgo:opencode-go/beam-free'))
            assert.strict.deepEqual([strip(find(HUNGERG)), strip(find(HY4))], [beam, beam])
        })

    })

    describe('位置與條數(F2、F3)', function() {

        it('Go條目全序: mimo-v2.6-flash之後、iceman-contributor-free之前依序為hungerg-free、hy4-flash-free; 既有8條相對次序不變', function() {
            let ids = providers.filter((p) => p.id.startsWith('ocgo:')).map((p) => p.id)
            let old8 = ids.filter((id) => id !== HUNGERG && id !== HY4)
            assert.strict.deepEqual([ids, old8], [GO_IDS, GO_IDS.filter((id) => id !== HUNGERG && id !== HY4)])
        })

        it('Go條目仍連續相鄰(緊接最後一條oc:opencode/*之後、agy:之前); 會訓練者(iceman、muse)仍殿後', function() {
            let ids = providers.map((p) => p.id)
            let first = ids.indexOf(GO_IDS[0])
            let idx = GO_IDS.map((id) => ids.indexOf(id))
            let r = [idx.every((v, i) => v === first + i), ids[first - 1].startsWith('oc:opencode/'), ids[first + GO_IDS.length].startsWith('agy:'), ids.slice(first + 8, first + 10)]
            assert.strict.deepEqual(r, [true, true, true, ['ocgo:opencode-go/iceman-contributor-free', 'ocgo:opencode-go/muse-spark-1.3-contributor']])
        })

        it('內建providers 43條(id唯一)、ocgo: 10條; 全取而未設OPENCODE_GO_KEYS者33條(Go條目全列入skipped)', function() {
            let ids = providers.map((p) => p.id)
            let r0 = resolveProviders(providers, { env: { OPENCODE_KEYS: 'x1', AGNES_KEYS: 'x2', TYPESAFE_KEYS: 'x3', ANTHROPIC_KEYS: 'x4' } })
            let r = [ids.length, new Set(ids).size, ids.filter((id) => id.startsWith('ocgo:')).length, r0.providers.length, r0.skipped.filter((s) => s.envVar === 'OPENCODE_GO_KEYS').length]
            assert.strict.deepEqual(r, [43, 43, 10, 33, 10])
        })

    })

    describe('經resolveProviders展開(須金鑰、不匿名)', function() {

        it('給OPENCODE_GO_KEYS: 兩條展開keys、移除envVar、其餘欄位原樣; 缺變數: 兩條列入skipped(不匿名展開)', function() {
            let r1 = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_aaa111, oc_sk_bbb222' }, pick: [HUNGERG, HY4] })
            let r2 = resolveProviders(providers, { env: {}, pick: [HUNGERG, HY4] })
            let want = [HUNGERG, HY4].map((id) => {
                let { envVar, ...x } = WANT[id]
                return { ...x, keys: ['oc_sk_aaa111', 'oc_sk_bbb222'] }
            })
            assert.strict.deepEqual([r1.providers, r1.skipped, r1.missing], [want, [], []])
            assert.strict.deepEqual([r2.providers.length, r2.skipped.map((s) => [s.id, s.envVar])], [0, [[HUNGERG, 'OPENCODE_GO_KEYS'], [HY4, 'OPENCODE_GO_KEYS']]])
        })

    })

    describe('經dispatchAiFallback以假opencode執行(F1、F4)', function() {

        let fake = null
        before(function() {
            fake = createFakeCli('opencodegonewfree')
        })
        after(function() {
            fake.clean()
        })

        it('注入鍵為opencode-go、argv為 run --agent build -m opencode-go/<id> --format json --print-logs --log-level ERROR [--variant high]、OPENCODE_CONFIG_CONTENT為唯讀鎖', async function() {
            let rr = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: 'oc_sk_go_newfree' }, pick: [HUNGERG, HY4], exes: { opencode: fake.exe } })
            let rs = []
            for (let p of rr.providers) {
                let r = await dispatchAiFallback('hello', { providers: [p], quotaGate: false })
                let o = fake.lastReport()
                rs.push([r.ok, r.providerId, o.args, JSON.parse(o.env.OPENCODE_AUTH_CONTENT), JSON.parse(o.env.OPENCODE_CONFIG_CONTENT)])
            }
            let auth = { 'opencode-go': { type: 'api', key: 'oc_sk_go_newfree' } }
            assert.strict.deepEqual(rs, [
                [true, HUNGERG, ['run', '--agent', 'build', '-m', 'opencode-go/hungerg-free', '--format', 'json', '--print-logs', '--log-level', 'ERROR'], auth, READONLY],
                [true, HY4, ['run', '--agent', 'build', '-m', 'opencode-go/hy4-flash-free', '--format', 'json', '--print-logs', '--log-level', 'ERROR', '--variant', 'high'], auth, READONLY],
            ])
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
            let rr = resolveProviders(providers, { env: { OPENCODE_GO_KEYS: `${K1},${K2}` }, pick: [HY4], exes: { opencode: fake.exe } })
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
                [r.ok, r.keyIndex, evs.map((e) => `${e.type}#${e.keyIndex}`), skip.source, skip.windows.map((w) => [w.name, w.percent]), skip.until, calls, JSON.parse(o.env.OPENCODE_AUTH_CONTENT)],
                [true, 1, ['quota-skip#0', 'try#1', 'ok#1'], 'usage-api', [['monthly', 100]], '2026-12-03T09:36:23.000Z', ['k1', 'k2'], { 'opencode-go': { type: 'api', key: K2 } }],
            )
        })

    })

    describe('註解與文件(F5)', function() {

        it('條目註解: 官方Privacy(hungerg「No data training」、hy4「0 days」)、〔CLI型錄〕欄位、〔本機實測〕之證據句與「脈絡長度未測」; 無「本機未實測」', function() {
            let a = entrySrc(HUNGERG)
            let b = entrySrc(HY4)
            let r = [
                a.includes('「HungerG Free: Free for a limited time. No data training: your prompts and completions are not used to train models.」(不以資料訓練'),
                a.includes('〔CLI型錄〕(opencode 1.19.6 `opencode models opencode-go --refresh --verbose`)release 2026-11-24, 推理, context 1000000、輸出65536'),
                a.includes('〔本機實測〕(2026-11-30 da762c, opencode 1.19.6、OC_READONLY、經resolveProviders＋dispatchAiFallback、key#2〔key#1被quotaGate略過〕): 簡答5.0s(回OK)、推理題6.8s答對(47)、'),
                a.includes('寫檔金絲雀12.3s被唯讀鎖擋下未落地(errorType:\'denied\''),
                a.includes('脈絡長度未測'),
                b.includes('保留表「Hy4 flash Free 0 days」'),
                b.includes('〔CLI型錄〕release 2026-11-16, 推理, context 1048576(input 983040)、輸出65536、可輸入圖片, 檔位none/high故帶--variant high'),
                b.includes('〔本機實測〕(2026-11-30 da762c, opencode 1.19.6、variant high、OC_READONLY、經resolveProviders＋dispatchAiFallback、key#2): 簡答7.7s(回OK)、推理題5.3s答對(47)、'),
                b.includes('寫檔金絲雀6.2s被唯讀鎖擋下未落地(errorType:\'denied\''),
                b.includes('脈絡長度未測'),
                a.includes('本機未實測') || b.includes('本機未實測'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true, true, false])
        })

        it('檔頭Go型錄漂移紀錄2026-11-30: 型錄37＝已收10＋未收27、rate-limited首見、換把之實證、Model access is disabled之4條、條數41 → 43; 收錄範圍改為10條', function() {
            let r = [
                providersSrc.includes('【Go型錄漂移紀錄】2026-11-30(主控任務20261130113736之da762c;'),
                providersSrc.includes('公開Go型錄37個(匿名GET, 2026-11-30 04:5x UTC)＝已收10個＋未收27個(對話類21＋決策類3＋嵌入類3), 逐一對得上'),
                providersSrc.includes('本機首次見到 \'rate-limited\' 狀態字'),
                providersSrc.includes('之20次中19次皆先發quota-skip(keyIndex 0、source \'usage-api\'、windows monthly 100)、再try／ok或失敗於keyIndex 1'),
                providersSrc.includes('minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor皆4.3～5.4s即「Model access is disabled. Change model access at …/go.」'),
                providersSrc.includes('條目總數41 → 43(ocgo:共8 → 10條); 未設OPENCODE_GO_KEYS者仍為33條'),
                providersSrc.includes('ocgo:共10條, 置於oc:opencode/*之後、agy:之前:'),
                providersSrc.includes('hungerg-free、hy4-flash-free(2026-11-30 da762c新增; 皆不以資料訓練), 最後為會訓練之iceman-contributor-free、muse-spark-1.3-contributor'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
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

        it('README: 第106～108條、Go段條目表兩新列與計價×2之排程提示、未收27個; 量級感受43條', function() {
            let t = readSrc('../README.md')
            let r = [
                t.includes('106. ⑥**新增內建條目 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`；OpenCode Go 全數實測**'),
                t.includes('**條目保留、未移除**（待裁示）'),
                t.includes('107. ⑦**OpenCode Go 計價與脈絡（使用端排程參考）**'),
                t.includes('**平日（週一至週五）UTC 01–04 時與 06–10 時計價 ×2**（UTC+8 為 09–12 時、14–18 時）'),
                t.includes('108. ⑧**Go 用量之實見與待改**'),
                t.includes('| `hungerg-free`（11-30 新增） | 無檔位 |'),
                t.includes('| `hy4-flash-free`（11-30 新增） | high |'),
                t.includes('其餘 27 個 Go 模型（2026-11-30 型錄；'),
                t.includes('量級感受：內建providers 43條全上陣時（含需設 `OPENCODE_GO_KEYS` 才會上陣之 10 條 Go 條目；未設者為 33 條）'),
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true])
        })

    })

})
