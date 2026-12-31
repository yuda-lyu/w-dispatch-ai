import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import { readmeTotals } from './tools/catalogScaleForTest.mjs'

netGuard()


// unit-providersOpencodeFreeEntries.test.mjs — 內建providers之opencode免費條目增刪(2026-10-30 run01; 帳本R-OCFREE-2)
//
// 規格來源: 建議檔(Gitea issue #25)〈1〉與主控裁定1、2:
//   裁定1 三條opencode免費條目(minimax-m3.1-flash-free、longcat-2.5-preview-free、nemotron-3-ultra-free)當日重查屬實(不在`opencode models`、
//         依條目呼叫約1.5s回UnknownError, 兩條件同時滿足)→ 自目錄下架, 記於providers.mjs檔頭;
//   裁定2 flint-40b-free依條目慣例實測後收錄(匿名、唯讀鎖、有high檔位故帶--variant high)——2026-12-10 dai1063因上游下架(R-OCFREE-2①兩條件同時成立)移除, 見unit-providersFlintFreeRemoved。
// 全部不連網、不呼叫任何AI模型。「目錄 ⊆ 當日opencode models」之連網守門在 test/api-providersOpencodeFree.test.mjs。
// 2026-12-10 dai1063: oc:opencode/*之現行順序集中於OC_ORDER(各案之條數由其推得); 目錄總數以README量級感受所載為準(test/tools/catalogScaleForTest.mjs), 不逐輪硬寫。


let REMOVED = [
    'oc:opencode/minimax-m3.1-flash-free',
    'oc:opencode/longcat-2.5-preview-free',
    'oc:opencode/nemotron-3-ultra-free',
]

//oc:opencode/*之現行順序(2026-12-10 dai1063移除flint-40b-free後8條; 原夾於hy4-flash-free與nemotron-3.5-lightning-free之間; 2026-12-13 dai1136移除seaglass-alpha-free後7條, 原殿後於iceman-free之後;
//同日dai1139新增muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free後10條, 見unit-providersMuseSubqFlintFree; 2026-12-13 dai1139b依使用者常設規則改序: 三條依序接在iceman-free之後, 見unit-providersFreeStandingRule;
//2026-12-24移除subq-savant-1.4-free後9條, 見unit-providersSubqFreeRemoved; 2026-12-31新增crux-alpha-free後10條, 見unit-providersCruxAlphaFree)
let OC_ORDER = [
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


describe('providers之opencode免費條目增刪(2026-10-30)', function() {

    it('已下架之三條不在目錄(以id與model兩種鍵皆查無)', function() {
        let r = [
            REMOVED.map((id) => providers.some((p) => p.id === id)),
            REMOVED.map((id) => providers.some((p) => p.model === id.replace(/^oc:/, ''))),
        ]
        assert.strict.deepEqual(r, [[false, false, false], [false, false, false]])
    })

    it('以下架之id做pick者落入missing(不靜默忽略), 且不進providers', function() {
        let r = resolveProviders(providers, { env: {}, pick: [...REMOVED, 'oc:opencode/deepseek-v4.1-flash-free'] }) //2026-12-02 dai807: 在場對照由beam-free(已下架)改為deepseek-v4.1-flash-free
        assert.strict.deepEqual([r.missing, r.providers.map((p) => p.id)], [REMOVED, ['oc:opencode/deepseek-v4.1-flash-free']])
    })

    it('flint-40b-free(裁定2於2026-10-30收錄)已於2026-12-10 dai1063因上游下架移除: 以id與model兩種鍵皆查無(欄位斷言改為不在目錄; 原條目欄位留於providers.mjs檔頭2026-12-10紀錄)', function() {
        let r = [providers.some((x) => x.id === 'oc:opencode/flint-40b-free'), providers.some((x) => x.model === 'opencode/flint-40b-free')]
        assert.strict.deepEqual(r, [false, false])
    })

    it('oc:opencode/*條目之順序: 下架三條(2026-10-30)與glm-5.3-flash-free(2026-11-18)與beam-free(2026-12-02)與flint-40b-free(2026-12-10; 原置於hy4之後、nemotron兩條之前)與seaglass-alpha-free(2026-12-13; 原殿後於iceman-free之後)移除, 2026-11-24新增之hy4-flash-free置於deepseek之後, 2026-11-30新增之iceman-free殿後(nemotron兩條之後), 其餘相對順序不變', function() {
        let r = providers.filter((p) => p.id.startsWith('oc:opencode/')).map((p) => p.id)
        assert.strict.deepEqual(r, OC_ORDER)
    })

    it('oc:opencode/*條目連續相鄰(不被他家條目隔開, 全取遞補時免費條目成一組)', function() {
        let idx = providers.map((p, i) => (p.id.startsWith('oc:opencode/') ? i : -1)).filter((i) => i >= 0)
        assert.strict.deepEqual(idx[idx.length - 1] - idx[0] + 1, idx.length)
    })

})


// 2026-11-03 da63(Gitea #63): 兩項依帳本R-OCFREE-2之裁定(皆為「不改目錄」, 以測試固定其依據)
describe('providers之opencode免費條目裁定(2026-11-03)', function() {

    it('nemotron-3.5-super-vl-free 保留(不下架): 當日重查「CLI清單(--refresh)仍列」故不滿足R-OCFREE-2①之清單消失條件; 條目欄位不變', function() {
        let p = providers.find((x) => x.id === 'oc:opencode/nemotron-3.5-super-vl-free')
        let r = [
            p ? p.model : null,
            p ? p.useStoredAuth : null,
            p ? p.config.permission : null,
            p ? p.extraArgs : null,
        ]
        let rr = ['opencode/nemotron-3.5-super-vl-free', false, { edit: 'deny', bash: 'ask' }, ['--variant', 'high']]
        assert.strict.deepEqual(r, rr)
    })

    it('pulse-alpha-free 不在目錄: 收錄須R-OCFREE-2②各項實測皆完成, 2026-11-03免費額度用盡(Free usage limit)致簡答亦未完成, 不得收錄(列待辦); 完成實測後收錄時連同本案一併改為欄位斷言', function() {
        let r = [
            providers.some((p) => p.id === 'oc:opencode/pulse-alpha-free'),
            providers.some((p) => p.model === 'opencode/pulse-alpha-free' || p.model === 'pulse-alpha-free'),
            providers.length,
        ]
        //條目數: 2026-11-03 da63時為29; 同日da65(Gitea #65)新增8條CLI類Go條目(ocgo:, 見unit-providersOpencodeGoEntries)而為37;
        //2026-11-07 ke339(Gitea #92)曾再新增1條ocgo:免費期條目而為38; 2026-11-10 da405因上游下架移除而回到37(oc:／zen:條目始終零增刪);
        //2026-11-13 da-hy(Gitea #137)新增1條agy:gemini-4-hydrogen-high而為38(其餘條目零增刪);
        //2026-11-18 wda530下架oc:opencode/glm-5.3-flash-free(已自`opencode models`消失, 見下方describe)而為37(其餘條目零增刪);
        //2026-11-21 dl583移除oc:poolside/poolside/laguna-s-2.1與poolside:laguna-s-2.1(POST /chat/completions一律HTTP 400 deactivated, 見unit-providersPoolsideRemoved)而為35(其餘條目零增刪);
        //2026-11-24 tdai3(排程第341項)新增oc:opencode/hy4-flash-free(R-OCFREE-2②七項實測全過, 見下方describe)而為36(其餘條目零增刪);
        //2026-11-30 da762新增oc:opencode/iceman-free與oc:opencode/seaglass-alpha-free(使用者明示收錄, R-OCFREE-2⑧, 見下方describe)而為38(其餘條目零增刪);
        //同日da762b(主控裁示第5項)新增codex:gpt-6.2-sol、agy:gemini-4-neon-high、agy:gemini-4-carbon-high而為41(見unit-providersCodexAgyNewEntries; 其餘條目零增刪);
        //同日da762c新增ocgo:opencode-go/hungerg-free與ocgo:opencode-go/hy4-flash-free而為43(見unit-providersOpencodeGoNewFree; oc:／zen:條目零增刪);
        //2026-12-01 dai799該兩條ocgo:因上游下架(官方Go型錄不列)移除而為41(oc:／zen:條目零增刪, oc:opencode/hy4-flash-free仍在);
        //2026-12-02 dai807移除oc:opencode/beam-free與ocgo:opencode-go/beam-free(兩條皆因上游下架, 見unit-providersBeamFreeRemoved)而為39;
        //2026-12-10 dai1063移除oc:opencode/flint-40b-free(上游下架, 見unit-providersFlintFreeRemoved)而為38——自此總數以README量級感受所載為準(不逐輪硬寫)
        assert.strict.deepEqual(r, [false, false, readmeTotals().total])
    })

})


// 2026-11-18 wda530(主控任務20261118202733): oc:opencode/glm-5.3-flash-free已自`opencode models`消失(連網守門api-providersOpencodeFree紅燈),
// 依帳本R-OCFREE-2①(清單消失＋依條目呼叫數秒內回UnknownError)下架並記於providers.mjs檔頭。全部不連網。
// 下列各案之斷言即「須下架並記於providers.mjs檔頭」之可執行翻譯:
describe('providers之opencode免費條目下架: glm-5.3-flash-free(2026-11-18)', function() {

    let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
    let ID = 'oc:opencode/glm-5.3-flash-free'

    it('已下架之oc:opencode/glm-5.3-flash-free不在目錄(以id與model兩種鍵皆查無); 付費Go路徑之同名ocgo:opencode-go/glm-5.3-flash仍在(不同供應商, 不受影響)', function() {
        let go = providers.find((p) => p.id === 'ocgo:opencode-go/glm-5.3-flash')
        let r = [
            providers.some((p) => p.id === ID),
            providers.some((p) => p.model === 'opencode/glm-5.3-flash-free'),
            go ? [go.model, go.provider, go.envVar] : null,
        ]
        assert.strict.deepEqual(r, [false, false, ['opencode-go/glm-5.3-flash', 'opencode-go', 'OPENCODE_GO_KEYS']])
    })

    it('以下架之id做pick者落入missing(不靜默忽略)且不進providers; 以patch指名此id者靜默無作用(不拋錯、不新增條目)', function() {
        let r1 = resolveProviders(providers, { env: {}, pick: [ID, 'oc:opencode/deepseek-v4.1-flash-free'] }) //2026-12-02 dai807: 在場對照改為deepseek-v4.1-flash-free(beam-free已下架)
        let r2 = resolveProviders(providers, { env: {}, patch: { [ID]: { timeoutMs: 1234 } } })
        let r3 = resolveProviders(providers, { env: {} })
        assert.strict.deepEqual(
            [r1.missing, r1.providers.map((p) => p.id), r2.providers.map((p) => p.id).includes(ID), r2.providers.length === r3.providers.length],
            [[ID], ['oc:opencode/deepseek-v4.1-flash-free'], false, true],
        )
    })

    it('oc:opencode/*於glm下架後為7條(下架前8條; 2026-11-24新增hy4-flash-free後為8條; 2026-11-30新增iceman-free與seaglass-alpha-free後為10條; 2026-12-02 dai807移除beam-free後為9條; 2026-12-10 dai1063移除flint-40b-free後為8條; 2026-12-13 dai1136移除seaglass-alpha-free後為7條), 依序為`opencode models opencode --refresh`清單內仍在者(2026-12-13: 不含beam-free、flint-40b-free、seaglass-alpha-free)加hy4、iceman(其餘條目零增刪); model為id去掉oc:前綴', function() {
        let ocs = providers.filter((p) => p.id.startsWith('oc:opencode/')).map((p) => p.model)
        assert.strict.deepEqual(ocs, OC_ORDER.map((id) => id.replace(/^oc:/, '')))
    })

    it('providers.mjs: 條目區塊已移除(無id字面之物件), 檔頭有2026-11-18漂移紀錄(日期、清單消失之依據、依條目呼叫之失敗形狀、38 → 37、Go路徑不受影響)', function() {
        let s = read('src/providers.mjs')
        let r = [
            s.includes(`id: '${ID}'`),
            s.includes('//   2026-11-18之漂移(opencode 1.19.5; 主控任務20261118202733之wda530'),
            s.includes('移除oc:opencode/glm-5.3-flash-free') && s.includes('`opencode models opencode --refresh`列11個, 無此id'),
            s.includes('UnknownError「Unexpected server error」') && s.includes('兩條件同時滿足'),
            s.includes('內建providers 38 → 37條(oc:opencode/*由8 → 7條)'),
            s.includes('付費Go路徑之同名ocgo:opencode-go/glm-5.3-flash'),
        ]
        assert.strict.deepEqual(r, [false, true, true, true, true, true])
    })

    it('README: 行為變更第76條載明移除、依據、38 → 37、pick落入missing、patch無作用、Go路徑同名條目不受影響', function() {
        let t = read('README.md')
        let r = [
            t.includes('76. ①**移除內建條目 `oc:opencode/glm-5.3-flash-free`**'),
            t.includes('內建 providers 38 → 37 條（`oc:opencode/*` 由 8 → 7 條'),
            t.includes('`pick` 指名 `oc:opencode/glm-5.3-flash-free` 者，該 id 列入 `missing`'),
            t.includes('`patch` 指名此 id 者靜默無作用'),
            t.includes('`ocgo:opencode-go/glm-5.3-flash` 為不同供應商，不受影響'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

})


// 2026-11-24 tdai3(主控任務20261124014253, 排程第341項): 以當日`opencode models opencode --refresh --verbose`(10個、單價皆0)重新盤點免費池——
//   新增oc:opencode/hy4-flash-free(R-OCFREE-2②七項實測全過); 不收tidepool-alpha-free與iceman-free(官方Privacy載明資料保留並用於改進模型,
//   依外部呼叫界線只對其送「回覆」類提示, ②之脈絡長度等項缺, 故不收); 目錄7個皆仍在清單、單價仍為0(無下架)。全部不連網、不呼叫任何AI模型。
// 下列斷言即上述裁定之可執行翻譯(規格: 帳本R-OCFREE-2②「各項實測全數完成才收」與⑥、任務書〈主控已定〉第1點「可能以資料訓練者若收須殿後並標隱私」)。
describe('providers之opencode免費條目收錄: hy4-flash-free(2026-11-24)', function() {

    let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
    let ID = 'oc:opencode/hy4-flash-free'
    let NOT_ADDED = ['oc:opencode/tidepool-alpha-free'] //iceman-free於2026-11-30 da762依使用者明示收錄(見下方describe), 自此只tidepool未收

    it('hy4-flash-free條目欄位: 匿名(useStoredAuth:false、無envVar)、唯讀鎖edit:deny＋bash:ask、目錄檔位為none/high故帶--variant high、不另設outputTokenMax(1M脈絡, 同beam)', function() {
        let p = providers.find((x) => x.id === ID)
        assert.strict.deepEqual(p, {
            id: ID,
            model: 'opencode/hy4-flash-free',
            kind: 'opencode',
            provider: 'opencode',
            useStoredAuth: false,
            config: { permission: { edit: 'deny', bash: 'ask' } },
            extraArgs: ['--variant', 'high'],
        })
    })

    it('排序: 置於deepseek-v4.1-flash-free之後、nemotron兩條之前(官方載明零保留且不訓練者在前; 2026-12-10前其後為flint-40b-free, 已下架); 全取時為連續相鄰之OC_ORDER(2026-11-24時8條, 2026-11-30殿後新增2條為10條, 2026-12-02 dai807移除beam-free為9條, 2026-12-10 dai1063移除flint-40b-free為8條, 2026-12-13 dai1136移除seaglass-alpha-free為7條)', function() {
        let ids = providers.map((p) => p.id)
        let i = ids.indexOf(ID)
        let r = [i > 0 ? ids[i - 1] : null, ids[i + 1], providers.filter((p) => p.id.startsWith('oc:opencode/')).length]
        assert.strict.deepEqual(r, ['oc:opencode/deepseek-v4.1-flash-free', 'oc:opencode/nemotron-3.5-lightning-free', OC_ORDER.length])
    })

    it('tidepool-alpha-free不在目錄(以id與model兩種鍵皆查無); 以其id做pick者落入missing(不靜默忽略); 內建條目數＝README量級感受所載(iceman-free已於2026-11-30收錄; 同日da762b另增codex:gpt-6.2-sol與agy Neon、Carbon, da762c另增ocgo:兩條; 2026-12-01 dai799該ocgo:兩條因上游下架移除; 2026-12-02 dai807兩條beam-free因上游下架移除而為39; 2026-12-10 dai1063移除flint-40b-free而為38)', function() {
        let r1 = NOT_ADDED.map((id) => providers.some((p) => p.id === id || p.model === id.replace(/^oc:/, '') || p.model === id.replace(/^oc:opencode\//, '')))
        let r2 = resolveProviders(providers, { env: {}, pick: [...NOT_ADDED, ID] })
        assert.strict.deepEqual([r1, r2.missing, r2.providers.map((p) => p.id), providers.length], [[false], NOT_ADDED, [ID], readmeTotals().total])
    })

    it('providers.mjs條目註解: 官方零保留與不訓練之原文、匿名CLI四項實測(簡答／推理題答對／read／寫檔金絲雀被擋)、REST 429與對照組、脈絡278235與950292答對(型錄上限之90.6%)、不覆寫limit、證據出處', function() {
        let s = read('src/providers.mjs')
        let a = s.indexOf('//hy4-flash-free(2026-11-24新增')
        let b = s.indexOf(`id: '${ID}'`)
        let blk = a >= 0 && b > a ? s.slice(a, b) : ''
        let r = [
            blk.includes('Its provider follows a zero-retention policy and does not use your data for model training'),
            blk.includes('release_date 2026-11-16') && blk.includes('context 1048576、輸出上限65536') && blk.includes('檔位none/high(故帶--variant high)'),
            blk.includes('簡答11.7s(回「完成」)、推理題8.8s答對(16)、read工具讀相對路徑24.2s正確(Glob＋Read)'),
            blk.includes('寫檔金絲雀21.0s被OC_READONLY擋下未落地') && /errorType 'denied'/.test(blk),
            blk.includes('回429 FreeUsageLimitError, 同時段已收錄之big-pickle對照組亦同'),
            blk.includes('伺服器回報總token 278235答對(20.4s)與950292答對(57.7s; 型錄上限之90.6%') && blk.includes('本條目不覆寫limit'),
            blk.includes('未二分逼近確切上限(不寫成已逼近)') && blk.includes('tdai3-修正報告.md'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('providers.mjs檔頭2026-11-24漂移紀錄: 清單10個與目錄7個皆在(removed為空)、未收三個(hy4已收、tidepool／iceman不收)、官方Privacy原文、缺項理由、日後收錄須殿後並標隱私', function() {
        let s = read('src/providers.mjs')
        let a = s.indexOf('//   2026-11-24之漂移(opencode 1.19.5; 主控任務20261124014253之tdai3')
        let blk = a >= 0 ? s.slice(a, a + 3000) : ''
        let r = [
            blk.includes('列10個、cost皆0') && blk.includes('removed為空'),
            blk.includes('hy4-flash-free(release 2026-11-16)') && blk.includes('iceman-free(2026-11-06)') && blk.includes('tidepool-alpha-free(2026-11-18)'),
            blk.includes('inkling-2-small-free與longcat-2.5-free本輪CLI清單已不列'),
            blk.includes('新增oc:opencode/hy4-flash-free(七項全過'),
            blk.includes('During its free period, collected data is retained and used to improve the model'),
            blk.includes('「脈絡長度」缺項故不收') && blk.includes('推理題、read、寫檔金絲雀、脈絡長度皆缺故不收'),
            blk.includes('須殿後排序(置於nemotron兩條之後)並於條目註解標隱私'),
            blk.includes('deepseek-v4.1-flash-free之CLI目錄release_date現為2026-10-17'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('README行為變更第89條: 載明新增hy4-flash-free與盤點數字(清單10個、目錄7個仍在)、七項實測摘要、不收tidepool／iceman之依據(Privacy:資料保留並用於改進模型)與殿後標隱私條件、35 → 36、pick落入missing', function() {
        let t = read('README.md')
        let r = [
            t.includes('89. ①**新增內建條目 `oc:opencode/hy4-flash-free`**'),
            t.includes('清單列 10 個免費模型（單價皆 0），目錄原有之 7 個 `oc:opencode/*` 皆仍在清單、單價仍為 0（無下架）'),
            t.includes('匿名 CLI 簡答 11.7s、推理題 8.8s 答對、read 工具 24.2s 正確、寫檔金絲雀 21.0s 被唯讀鎖擋下未落地'),
            t.includes('針在乾草堆 278235 與 950292 token（型錄上限之 90.6%）皆答對'),
            t.includes('**不收 `tidepool-alpha-free` 與 `iceman-free`**：官方〈Privacy〉載明二者「資料保留並用於改進模型」'),
            t.includes('日後若收須殿後（置於 nemotron 兩條之後）並於條目註解標隱私'),
            t.includes('內建 providers 35 → 36 條（`oc:opencode/*` 7 → 8 條'),
            t.includes('`pick` 指名未收之 `oc:opencode/tidepool-alpha-free`、`oc:opencode/iceman-free` 者落入 `missing`'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

})


// 2026-11-30 da762(主控任務20261130113736): 使用者要求「測試一般console方案之free模型, 再添加至提供器清單」——
//   `opencode models opencode --refresh --verbose`(opencode 1.19.6)列11個(與Console〈Models〉Free頁一致), 各以dispatchOpencode實跑1次最小提示:
//   目錄既有8條皆成交(id與狀態不變); iceman-free與seaglass-alpha-free成交 → 收錄(殿後並標隱私: 官方Privacy載明資料保留並用於改進模型, 帳本R-OCFREE-2⑦⑧);
//   tidepool-alpha-free回「Upstream request failed: Model is unavailable.」→ 不收。全部不連網、不呼叫任何AI模型。
// 下列斷言即上述裁定之可執行翻譯(規格: 任務書二之4「可用者加入…命名與排序依本庫既有慣例」、帳本R-OCFREE-2⑦「新收者排序殿後、條目註解引官方原文標隱私」、⑧「使用者明示收錄時之最小實測與缺項註記」)。
describe('providers之opencode免費條目收錄: iceman-free、seaglass-alpha-free(2026-11-30; seaglass-alpha-free已於2026-12-13 dai1136因上游下架移除, 見unit-providersSeaglassFreeRemoved)', function() {

    let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    let read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
    let ICE = 'oc:opencode/iceman-free'
    let SEA = 'oc:opencode/seaglass-alpha-free'

    it('iceman-free條目欄位: 匿名(useStoredAuth:false、無envVar)、唯讀鎖edit:deny＋bash:ask、目錄無檔位故不帶--variant、context 262144級故明給outputTokenMax: 32000(同nemotron-3.5-lightning-free; 理由見providers.mjs檔頭【輸出上限與截斷診斷】處置③)', function() {
        let p = providers.find((x) => x.id === ICE)
        assert.strict.deepEqual(p, {
            id: ICE,
            model: 'opencode/iceman-free',
            kind: 'opencode',
            provider: 'opencode',
            useStoredAuth: false,
            config: { permission: { edit: 'deny', bash: 'ask' } },
            outputTokenMax: 32000,
        })
    })

    it('seaglass-alpha-free(2026-11-30收錄)已於2026-12-13 dai1136因上游下架移除: 以id與model兩種鍵皆查無(欄位斷言改為不在目錄; 原條目欄位與實測數據留於providers.mjs檔頭2026-12-13紀錄)', function() {
        let r = [providers.some((x) => x.id === SEA), providers.some((x) => x.model === 'opencode/seaglass-alpha-free')]
        assert.strict.deepEqual(r, [false, false])
    })

    it('iceman-free之位置(2026-11-30收錄時依當時之隱私分組殿後, 屬歷史沿革、位置不動): 緊接nemotron-3.5-super-vl-free之後; 2026-12-13 dai1139b起其後依序為muse-ember、flint-v1.1(其間之subq-savant於2026-12-24移除), 最後一條oc:opencode/*為crux-alpha-free(2026-12-31前為flint-v1.1-free)、其後即ocgo:條目; oc:opencode/*仍連續相鄰(2026-11-30為10條, 2026-12-02 dai807移除beam-free後共9條, 2026-12-10 dai1063移除flint-40b-free後共8條, 2026-12-13 dai1136移除seaglass-alpha-free後共7條, 同日dai1139新增三條後共10條, 2026-12-24移除subq-savant後共9條＝OC_ORDER)', function() {
        let ids = providers.map((p) => p.id)
        let i = ids.indexOf(ICE)
        let idx = providers.map((p, k) => (p.id.startsWith('oc:opencode/') ? k : -1)).filter((k) => k >= 0)
        let last = idx[idx.length - 1]
        let r = [ids[i - 1], ids[i + 1], ids[last], ids[last + 1].startsWith('ocgo:'), idx.length, last - idx[0] + 1]
        assert.strict.deepEqual(r, ['oc:opencode/nemotron-3.5-super-vl-free', 'oc:opencode/muse-ember-1.1-free', 'oc:opencode/crux-alpha-free', true, OC_ORDER.length, OC_ORDER.length]) //2026-12-31: 最後一條由flint-v1.1-free改為crux-alpha-free(新收者接在其後)
    })

    it('經resolveProviders以pick指名iceman-free與已下架之seaglass: iceman-free展開(不需envVar)、seaglass列入missing(不靜默忽略); 全取時iceman-free在providers內、seaglass不在', function() {
        let r1 = resolveProviders(providers, { env: {}, pick: [ICE, SEA] })
        let r2 = resolveProviders(providers, { env: {} })
        let all = r2.providers.map((p) => p.id)
        assert.strict.deepEqual([r1.providers.map((p) => p.id), r1.missing, r1.skipped, all.includes(ICE), all.includes(SEA)], [[ICE], [SEA], [], true, false])
    })

    it('providers.mjs條目註解: iceman-free之官方Privacy原文(資料保留並用於改進模型; 2026-12-13 dai1139b起註明由使用端自行決定, 不再標勿送敏感內容)、位置為歷史沿革、實測與未測項、CLI目錄欄位、實測耗時; seaglass已移除之註記與tidepool未收之註記', function() {
        let s = read('src/providers.mjs')
        let a = s.indexOf('//以下iceman-free條目2026-11-30新增(主控任務20261130113736之da762')
        let b = s.indexOf('//══ 以下4條為OpenCode Go') //2026-12-24: 5條改為4條(移除subq-savant-1.4-free); 2026-11-30 da762c: Go區塊標題由8條改為10條; 2026-12-01 dai799: 10條改回8條; 2026-12-02 dai807: 8條改為7條; 2026-12-13 dai1139: 7條改為8條; 2026-12-13 dai1139c: 8條改為5條(移除4條付費款、新增muse-ember-1.1-free); 2026-12-14 dai1148c: 5條改為6條(新增beam-contributor); 2026-12-17 da1295: 6條改為5條(移除muse-ember-1.1-free)
        let blk = a >= 0 && b > a ? s.slice(a, b) : ''
        let r = [
            blk.includes('During its free period, collected data is retained and used to improve the model') && blk.includes('Iceman Free: During its free period, collected data is retained and used to improve the model.') && blk.includes('可送何種資料由使用端自行決定, 本套件不代為取捨') && !blk.includes('敏感內容、個人資料、專案程式碼勿走此條'),
            blk.includes('2026-11-30收錄時依當時之隱私分組置於nemotron兩條之後, 屬歷史沿革、位置不動') && blk.includes('帳本R-OCFREE-2⑦'),
            //2026-11-30 da762b(主控裁示第3項)補測推理題、read工具、寫檔金絲雀各1次後, 未測項只剩REST對照組與脈絡長度(當時依裁示不測; 2026-12-13 dai1139b起常設規則為有免費模型即自動實測與收錄, 本條未補測)
            blk.includes('REST對照組、脈絡長度未測(2026-11-30當時之主控裁示: 脈絡長度不測;') && blk.includes('2026-12-13起之常設規則為「有免費模型即自動實測與收錄」') && !blk.includes('推理題、read工具、寫檔金絲雀、REST對照組、脈絡長度皆未測'),
            blk.includes('release_date 2026-11-06; 推理模型, context 262144、輸出上限131072') && blk.includes('實測(2026-11-30): 簡答4.3s(回OK)'),
            //2026-12-13 dai1136: seaglass-alpha-free條目已移除, 原位置留移除註記(原條目之release_date／簡答數據改留於檔頭2026-12-13紀錄, 見unit-providersSeaglassFreeRemoved)
            blk.includes('同批新增之seaglass-alpha-free已於2026-12-13 dai1136因上游下架移除') && !blk.includes('id: \'oc:opencode/seaglass-alpha-free\'') && blk.includes('//(oc:opencode/seaglass-alpha-free: 2026-11-30 da762新增'),
            blk.includes('tidepool-alpha-free未收') && blk.includes('Upstream request failed: Model is unavailable.'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('providers.mjs檔頭2026-11-30漂移紀錄: 清單11個與截圖一致、目錄8個皆在(removed為空)、既有8條實測耗時、收兩條與不收tidepool之依據、Go方案4個未實跑之原因', function() {
        let s = read('src/providers.mjs')
        let a = s.indexOf('//   2026-11-30之漂移(opencode 1.19.6; 主控任務20261130113736之da762')
        let blk = a >= 0 ? s.slice(a, a + 3500) : ''
        let r = [
            blk.includes('列11個、cost皆0') && blk.includes('removed為空'),
            blk.includes('iceman-free(release 2026-11-06)') && blk.includes('seaglass-alpha-free(2026-11-26, 新)') && blk.includes('tidepool-alpha-free(2026-11-18)'),
            blk.includes('既有8條皆成交') && blk.includes('nemotron-super-vl 4.0s'),
            blk.includes('iceman-free 4.3s、seaglass-alpha-free 6.1s成交') && blk.includes('帳本R-OCFREE-2⑧'),
            blk.includes('72.2s後離開碼1') && blk.includes('Model is unavailable') && blk.includes('非額度字樣'),
            blk.includes('beam-free、hungerg-free、hy4-flash-free、iceman-contributor-free') && blk.includes('無OPENCODE_GO_KEYS'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('README行為變更第102條與已驗證版本表: 新增兩條、殿後與隱私、實測範圍(補測見第105條)、tidepool不收之依據、Go方案未實跑、36 → 38; opencode 1.19.6列', function() {
        let t = read('README.md')
        let r = [
            t.includes('102. ②**新增內建條目 `oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free`**'),
            t.includes('**置於 nemotron 兩條之後（殿後）**') && t.includes('**敏感內容勿走**'),
            //2026-11-30 da762b: 推理題、read、寫檔金絲雀已補測(第105條), 第102條改寫未測項
            t.includes('推理題、read、寫檔金絲雀於同日補測（見第 105 條），REST 對照、脈絡長度未測') && !t.includes('只做 1 次最小實測，推理題、read、寫檔金絲雀、REST 對照、脈絡長度未測'),
            t.includes('**`tidepool-alpha-free` 不收**') && t.includes('Upstream request failed: Model is unavailable.'),
            t.includes('因本輪未取得已訂閱 Go 之金鑰而未實跑、未收'),
            t.includes('內建 providers 36 → 38 條（`oc:opencode/*` 8 → 10 條'),
            t.includes('| OpenCode（`opencode`） | 1.19.6 | 2026-11-30 |'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    //規格(2026-11-30 da762b, 主控裁示第3項): 兩新條目補實測——推理題、read、寫檔金絲雀各1次(無害短提示; 不送大脈絡, 脈絡長度不測), 結果記入條目註解、README與state
    it('補測(da762b): iceman-free條目註解載明推理題答對、read工具正確、寫檔金絲雀被唯讀鎖擋下未落地(errorType denied)之耗時; seaglass-alpha-free之同批數據於2026-12-13下架後留於檔頭2026-12-13紀錄; README第105條同載; sgud/state記補測結果', function() {
        let s = read('src/providers.mjs')
        let seg = (id) => {
            let i = s.indexOf(`id: '${id}'`)
            let j = s.indexOf('\n    },', i)
            return i >= 0 && j > i ? s.slice(i, j) : ''
        }
        let t = read('README.md')
        let st = read('sgud/state/state_cliupdate.md') //2026-12-09 da1209c: da762／da762b 小節自state.md逐字搬至state_da762.md; 2026-12-13 sgud整理: 該檔逐字併入此類型檔(state_da762.md已刪)
        let r = [
            seg(ICE).includes('da762b補測(opencode 1.19.6, 同條目欄位): 推理題8.9s答對(47)、read工具讀相對路徑13.3s正確、寫檔金絲雀7.5s被唯讀鎖擋下未落地(errorType:\'denied\'、deniedRule bash (ls))'),
            seg(SEA) === '' && s.includes('簡答6.1s(variant high, 回OK)、推理題9.4s答對(47)、read工具9.3s正確、寫檔金絲雀13.1s被唯讀鎖擋下未落地(errorType:\'denied\'、deniedRule bash (ls, printf \'OK\'))'),
            t.includes('105. ⑤**`oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free` 補測**'),
            t.includes('推理題（17×3−4）皆答 47') && t.includes('寫檔金絲雀皆被唯讀鎖擋下未落地（`errorType: \'denied\'`）'),
            st.includes('iceman-free、seaglass-alpha-free 補測(da762b)'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

})
