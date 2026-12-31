import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { DEFAULT_OUTPUT_TOKEN_MAX } from '../src/outputTokenMax.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import { countsOf, scaleSentenceOf, readmeTotals } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersCruxAlphaFree.test.mjs — 內建型錄新增oc:opencode/crux-alpha-free, 與DeepSeek V4.1 Flash換版之註解(2026-12-31)
//
// 規格來源: 帳本R-OCFREE-2(rulebook_opencodefree.md)②⑦⑧與R-OCGO-1(rulebook_opencodego.md):
//   C1 欄位(整物件): 匿名(useStoredAuth: false)、唯讀鎖{ edit: 'deny', bash: 'ask' }、有high檔位故帶--variant high、1M級脈絡不另設outputTokenMax;
//   C2 位置: 接在最後一條oc:opencode/*(flint-v1.1-free)之後、首條ocgo:之前; 去掉本條後其餘40條之id與相對順序不變;
//   C3 條數41(oc:opencode/* 10、ocgo: 4、未設OPENCODE_GO_KEYS者37), README「量級感受」句與resolveProviders之JSDoc一致;
//   C4 展開與派工: 不需任何環境變數即展開; 子行程以匿名憑證、唯讀鎖設定、指定模型與檔位啟動, 不加--format;
//   C5 條目註解: 官方〈Privacy〉原文逐字並記讀取日期、註明由使用端自行決定、型錄欄位、實測與脈絡數字;
//   C6 檔頭收錄紀錄、README行為變更、帳本與現況同步;
//   C7 DeepSeek V4.1 Flash兩條目(免費版與Go版)之換版註解與README Go表: 名稱1214、release_date 2026-12-14; 欄位不動。
// 全部不連網、不呼叫任何AI模型(派工案以假opencode執行檔)。


let ID = 'oc:opencode/crux-alpha-free'
let PREV = 'oc:opencode/flint-v1.1-free'
let NEXT = 'ocgo:opencode-go/deepseek-v4.1-flash'
let ids = providers.map((p) => p.id)
let read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
let OWN = '可送何種資料由使用端自行決定, 本套件不代為取捨'
let PRIVACY = '「Crux-Alpha Free: Trial use only — do not submit personal or confidential data. During its free period, collected data may be retained and used to improve the model. Hosted outside the US and EU; not available in the US.」'
let PRIVACY_STEALTH = '「Crux-Alpha Free is a stealth model that’s free on OpenCode for a limited time. The team is using this time to collect feedback and improve the model, and your data may be used for training.」'

//新增前之40條id(依目錄順序)
let IDS_BEFORE = [
    'oc:agnes-ai/agnes-3.0-flash',
    'oc:opencode/big-pickle',
    'oc:opencode/mimo-v2.6-flash-free',
    'oc:opencode/deepseek-v4.1-flash-free',
    'oc:opencode/hy4-flash-free',
    'oc:opencode/nemotron-3.5-lightning-free',
    'oc:opencode/nemotron-3.5-super-vl-free',
    'oc:opencode/iceman-free',
    'oc:opencode/muse-ember-1.1-free',
    'oc:opencode/flint-v1.1-free',
    'ocgo:opencode-go/deepseek-v4.1-flash',
    'ocgo:opencode-go/glm-5.3-flash',
    'ocgo:opencode-go/iceman-contributor-free',
    'ocgo:opencode-go/beam-contributor',
]

//條目區塊(自id行至該條目結尾`    },`, 含條目內之註解)
let src = read('src/providers.mjs')
let seg = (id) => {
    let i = src.indexOf(`id: '${id}'`)
    let j = src.indexOf('\n    },', i)
    return i >= 0 && j > i ? src.slice(i, j) : ''
}


describe('內建型錄: 新增oc:opencode/crux-alpha-free(2026-12-31)', function() {

    cliGuard()

    it('C1 欄位: 匿名、唯讀鎖、--variant high、不設outputTokenMax', function() {
        assert.deepEqual(providers.find((p) => p.id === ID), {
            id: ID,
            model: 'opencode/crux-alpha-free',
            kind: 'opencode',
            provider: 'opencode',
            useStoredAuth: false,
            config: { permission: { edit: 'deny', bash: 'ask' } },
            extraArgs: ['--variant', 'high'],
        })
    })

    it('C2 位置: 緊接在flint-v1.1-free之後、首條ocgo:之前; 去掉本條後其餘條目之相對順序不變', function() {
        let i = ids.indexOf(ID)
        assert.deepEqual([ids[i - 1], ids[i + 1]], [PREV, NEXT])
        let rest = ids.filter((id) => id !== ID)
        assert.deepEqual(rest.slice(0, IDS_BEFORE.length), IDS_BEFORE)
        assert.deepEqual([rest.length, rest[IDS_BEFORE.length].startsWith('agy:')], [40, true])
    })

    it('C3 條數: 共41條, oc:opencode/* 10條、ocgo: 4條、未設OPENCODE_GO_KEYS者37條; README「量級感受」句與resolveProviders之JSDoc一致', function() {
        let c = countsOf(providers)
        assert.deepEqual([c, new Set(ids).size, readmeTotals()], [{ total: 41, go: 4, noGo: 37, ocFree: 10 }, 41, { total: 41, go: 4, noGo: 37 }])
        assert.ok(read('README.md').includes(scaleSentenceOf(c)), 'README「量級感受」句應為: ' + scaleSentenceOf(c))
        assert.ok(read('src/resolveProviders.mjs').includes('// => 41 [] (設.env已備齊各條目之envVar; 內建條目共41條〔含4條OpenCode Go之ocgo:'))
    })

    it('C4 展開: 不需任何環境變數, 不帶keys與envVar; 全取時在內(resolveProviders與resolveCatalogue同)', function() {
        for (let r of [
            resolveProviders(providers, { env: {}, pick: [ID] }),
            resolveCatalogue({ env: {}, pick: [ID] }).resolved,
        ]) {
            assert.deepEqual([r.providers.map((p) => p.id), r.missing, r.skipped, 'keys' in r.providers[0], 'envVar' in r.providers[0]], [[ID], [], [], false, false])
        }
        assert.equal(resolveProviders(providers, { env: {} }).providers.some((p) => p.id === ID), true)
    })

    describe('C4 派工(假opencode)', function() {

        //假CLI: 把args／stdin／相關環境變數寫入last-report.json, 多回報OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX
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
        auth: process.env.OPENCODE_AUTH_CONTENT || '',
        config: process.env.OPENCODE_CONFIG_CONTENT || '',
        cap: process.env.OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX || '',
    }
    fs.writeFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'last-report.json'), JSON.stringify(r), 'utf8')
    process.stdout.write('OK')
    process.exit(0)
})
`
        let fake = null
        before(function() {
            fake = createFakeCli('cruxAlphaFree', ENTRY)
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        it('子行程收到-m opencode/crux-alpha-free、--variant high、不加--format; 匿名憑證(空物件, 不沿用本機登入)、唯讀鎖設定、輸出上限為套件預設', async function() {
            let rr = resolveProviders(providers, { env: {}, pick: [ID], exes: { opencode: fake.exe } })
            let r = await dispatchAiFallback('hello', { providers: rr.providers, spawnGate: false })
            let o = fake.lastReport()
            let val = (flag) => (o.args.includes(flag) ? o.args[o.args.indexOf(flag) + 1] : undefined)
            assert.deepEqual(
                [r.ok, r.providerId, val('-m'), val('--variant'), o.args.some((a) => a.startsWith('--format')), o.auth, JSON.parse(o.config), o.cap, o.stdin],
                [true, ID, 'opencode/crux-alpha-free', 'high', false, '{}', { permission: { edit: 'deny', bash: 'ask' } }, String(DEFAULT_OUTPUT_TOKEN_MAX), 'hello'],
            )
        })

    })

    it('C5 條目註解: 官方〈Privacy〉與〈Free models〉原文逐字並記讀取日期、註明由使用端自行決定; 型錄欄位; 實測與脈絡數字; 不含取捨用語', function() {
        let s = seg(ID)
        let r = [
            s.includes(`官方〈Privacy〉原文(2026-12-31讀取): ${PRIVACY}`),
            s.includes(PRIVACY_STEALTH),
            s.includes(OWN),
            s.includes('release_date 2026-12-30') && s.includes('context 1048576、輸出上限131072') && s.includes('檔位none/low/medium/high/xhigh/max'),
            s.includes('237,365') && s.includes('1,043,213'),
            s.includes('errorType \'denied\'') && s.includes('檔未落地'),
            s.includes('429 FreeUsageLimitError'),
            ['敏感內容', '殿後', '只送無害', '不送大脈絡', '勿走', '勿送'].every((w) => !s.includes(w)),
        ]
        assert.deepEqual(r, r.map(() => true))
    })

    it('C6 檔頭收錄紀錄(日期、依據、條數、其餘條目零改動)與README行為變更(改前、改後、條數、原文、使用端須做)', function() {
        let a = src.indexOf('//   2026-12-31之收錄(')
        let blk = a >= 0 ? src.slice(a, src.indexOf('// 【使用方式】', a)) : ''
        let rows = read('README.md').split('\n')
        let i178 = rows.findIndex((l) => l.startsWith('178. ') && l.includes('**新增內建條目 `oc:opencode/crux-alpha-free`**'))
        let i179 = rows.findIndex((l) => l.startsWith('179. '))
        assert.ok(i178 > 0 && i179 > i178)
        let item = rows.slice(i178, i179).join('\n') //含子項(資料政策、實測)
        let r = [
            blk.includes('新增oc:opencode/crux-alpha-free'),
            blk.includes('內建providers 40 → 41條(oc:opencode/* 9 → 10條; ocgo:維持4條; 未設OPENCODE_GO_KEYS者36 → 37條)'),
            blk.includes('其餘條目之id、內容與相對順序零改動'),
            blk.includes('DeepSeek V4.1 Flash 1214'),
            item.includes('內建 providers 40 → 41 條（`oc:opencode/*` 9 → 10 條、`ocgo:` 維持 4 條；未設 `OPENCODE_GO_KEYS` 者 36 → 37 條）'),
            item.includes(PRIVACY) && item.includes('可送何種資料由使用端自行決定，本套件不代為取捨'),
            item.includes('**改前**') && item.includes('**改後**') && item.includes('**使用端須做**'),
        ]
        assert.deepEqual(r, r.map(() => true))
    })

    it('C6 帳本與現況: 收錄紀錄在rulebook_opencodefree_log.md, 現況之條數與清單已更新', function() {
        let log = read('sgud/rule/rulebook_opencodefree_log.md')
        let st = read('sgud/state/state_freestanding.md')
        let stFree = read('sgud/state/state_opencodefree.md')
        let r = [
            log.includes('- **2026-12-31 收錄 `oc:opencode/crux-alpha-free`**'),
            st.includes('內建 41 條:`oc:opencode/*` 10 條、`ocgo:` 4 條'),
            stFree.includes('`oc:opencode/crux-alpha-free`'),
        ]
        assert.deepEqual(r, [true, true, true])
    })

    it('C7 DeepSeek V4.1 Flash換版: 免費版與Go版註解各載新名稱、release_date與「代碼不變」「未重測」; README Go表同步; 兩條目欄位不變', function() {
        let free = seg('oc:opencode/deepseek-v4.1-flash-free')
        let go = seg('ocgo:opencode-go/deepseek-v4.1-flash')
        let row = read('README.md').split('\n').find((l) => l.startsWith('| `deepseek-v4.1-flash`')) || ''
        let r = [
            free.includes('【2026-12換版, 代碼不變】') && free.includes('「DeepSeek V4.1 Flash 1214 Free」、release_date 2026-12-14') && free.includes('換版後未重測'),
            go.includes('【2026-12換版, 代碼不變】') && go.includes('「DeepSeek V4.1 Flash 1214」') && go.includes('release_date 2026-12-14') && go.includes('換版後未重測'),
            row.includes('DeepSeek V4.1 Flash 1214') && row.includes('代碼不變') && row.includes('換版後未重測'),
        ]
        assert.deepEqual(r, [true, true, true])
        let pick = (id) => providers.find((p) => p.id === id)
        assert.deepEqual([pick('oc:opencode/deepseek-v4.1-flash-free'), pick('ocgo:opencode-go/deepseek-v4.1-flash')], [
            {
                id: 'oc:opencode/deepseek-v4.1-flash-free',
                model: 'opencode/deepseek-v4.1-flash-free',
                kind: 'opencode',
                provider: 'opencode',
                useStoredAuth: false,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            },
            {
                id: 'ocgo:opencode-go/deepseek-v4.1-flash',
                model: 'opencode-go/deepseek-v4.1-flash',
                kind: 'opencode',
                provider: 'opencode-go',
                envVar: 'OPENCODE_GO_KEYS',
                detectTruncation: true,
                config: { permission: { edit: 'deny', bash: 'ask' } },
                extraArgs: ['--variant', 'high'],
            },
        ])
    })

})
