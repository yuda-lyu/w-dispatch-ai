import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import { countsOf, scaleSentenceOf } from './tools/catalogScaleForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-providersOpencodeGoDocs.test.mjs — OpenCode Go 之檔頭／條目註解／README 文字守門(Gitea #65, 2026-11-03 da65; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1、R-OCGO-3)
//
// 任務書〈要做的事〉2、5: 條目註解載明隱私前提; 實測不到者不得寫成已驗證(標明未實測); REST類Go條目不收之理由寫入檔頭;
//   providers.mjs／dispatchOpencode.mjs檔頭補Go段(provider分流、錯誤字樣對照、隱私前提); 條數相關之README、resolveProviders註解同步; README寫明Go之用法;
//   文件未載之用量端點須標明是實測所得、非官方承諾。
// 斷言一律錨定在「目標句」本身(帳本R-CONSOLE-1教訓: 只查同區段別處也會出現的字樣,刪掉目標句仍綠)。


let readSrc = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')

let providersSrc = readSrc('../src/providers.mjs')
let head = providersSrc.slice(0, providersSrc.indexOf('let OC_READONLY'))

//檔頭【OpenCode Go】段(自標題起至下一個頂層標題「【zen免費模型清單」止)
let goHead = (() => {
    let i = head.indexOf('【OpenCode Go(月費訂閱) 接入方式')
    let j = head.indexOf('【zen免費模型清單', i + 1)
    return i < 0 ? '' : head.slice(i, j < 0 ? undefined : j)
})()

//各ocgo:條目於原始碼中的註解與欄位片段(自該id行起至下一個id行止)
let entrySrc = (id) => {
    let i = providersSrc.indexOf(`id: '${id}'`)
    if (i < 0) {
        return ''
    }
    let m = /^[\s\S]*?\r?\n {4}\},\r?\n/.exec(providersSrc.slice(i)) //至該條目之結尾括號(原始檔可為CRLF或LF); 不含下一條目之前置註解
    return m === null ? '' : m[0]
}

//註記: 本機實測了什麼(以「〔本機實測〕」與「本機未實測」標示); 依任務書〈必要之測試〉實呼金絲雀之範圍
//anchor: 本機實測之「證據句」(標記須緊接實測結果, 不只是條目內任一處出現〔本機實測〕字樣)
let LOCAL = {
    //(2026-12-02 dai807: ocgo:opencode-go/beam-free已因上游下架移除, 不再列於此; 「已移除」之守門見unit-providersBeamFreeRemoved)
    'ocgo:opencode-go/iceman-contributor-free': { local: true, proposer: true, catalog: '〔CLI型錄〕', anchor: '〔本機實測〕(opencode 1.19.5、OC_READONLY): 簡答6.5s、推理題8.0s答對(54)' }, //proposer: 隱私開關未開之錯誤字樣為提出端自述
    'ocgo:opencode-go/glm-5.3-flash': { local: true, proposer: true, catalog: '〔CLI型錄〕', anchor: '〔本機實測〕本條為本輪唯一一次付費簡答(variant high、OC_READONLY): 36.7s成功' },
    //2026-11-30 da762c: 主控提供已訂閱之金鑰, 8條全數重驗; 原「本機未實測」之5條改為〔本機實測〕(deepseek成交、其餘4條失敗而標「能否成功未證」), 另新增hungerg-free、hy4-flash-free
    'ocgo:opencode-go/deepseek-v4.1-flash': { local: true, proposer: true, catalog: '〔CLI型錄〕', anchor: '〔本機實測〕(2026-11-30 da762c, opencode 1.19.6、variant high、OC_READONLY、經resolveProviders＋dispatchAiFallback、key#2〔key#1被quotaGate略過〕; 皆於離峰): 簡答6.1s(回OK)、' },
    //(2026-12-13 dai1139c: 原列於此之minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor四條〔2026-11-30實測失敗而「條目保留待裁示」〕依使用者裁定移除, 不再列於此; 「已移除」之守門見下方『已移除之4條』案與unit-providersFreeStandingRule A5)
    //(2026-12-13 dai1139c曾新增ocgo:opencode-go/muse-ember-1.1-free〔以key#1四項實測通過後收錄, proposer為false〕, 2026-12-17 da1295因官方Go型錄已無此id移除, 不再列於此; 「已移除」之守門見unit-providersMuseGoFreeRemoved)
    //(2026-11-30 da762c另新增之hungerg-free、hy4-flash-free已於2026-12-01 dai799因上游下架移除, 不再列於此; 「已移除」之守門見unit-providersOpencodeGoNewFree)
    //(2026-12-14 dai1148c新增: ocgo:opencode-go/beam-contributor, 依主控任務以key#1實測通過後收錄; 無提出端自述, 故proposer為false; 型錄欄位取自匿名公開Go型錄〔本輪網路範圍不含需金鑰之CLI型錄呼叫〕, 故catalog為〔公開Go型錄〕)
    'ocgo:opencode-go/beam-contributor': { local: true, proposer: false, catalog: '〔公開Go型錄〕', anchor: '〔本機實測〕(2026-12-14 dai1148c, opencode 1.19.6, key#1; 條目原樣〔OC_READONLY、--variant high、detectTruncation〕經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、合成無害內容; key#2未用): 簡答5.6s(回OK)' },
}

//2026-12-13 dai1139c移除之4條付費ocgo:(原為2026-11-30實測失敗、註解載「Model access is disabled」「能否成功未證, 條目保留待裁示」者; 使用者裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」)
let REMOVED_4 = ['ocgo:opencode-go/minimax-m3.1-flash', 'ocgo:opencode-go/qwen3.8-flash', 'ocgo:opencode-go/mimo-v2.6-flash', 'ocgo:opencode-go/muse-spark-1.3-contributor']


describe('providers.mjs檔頭【OpenCode Go】段', function() {

    cliGuard()

    it('標題在、官方權威來源為Go頁與其佐證頁(含當日日期)、並標明models.dev之opencode-go', function() {
        let r = [
            goHead.includes('【OpenCode Go(月費訂閱) 接入方式——動 ocgo:條目前必讀】(2026-11-03 da65, Gitea #65'),
            //2026-12-09 da1209b: 文件頁不再是各模型月額之主來源(改Console Go頁); 舊句「【主】方案、模型表、各模型月額、額度比例、…」不得再出現
            goHead.includes('https://opencode.ai/v2/docs/console/go/        ← 【主】方案、額度比例(5小時20%／週50%／月100%, 2026-11-03抄錄; Console Go頁表未載)、隱私前提、端點、Extra Usage;'),
            !goHead.includes('【主】方案、模型表、各模型月額、額度比例、隱私前提、端點、Extra Usage'),
            goHead.includes('https://opencode.ai/inference/go/v1/models     ← Go公開型錄(匿名可查; 2026-11-03當日28個、2026-11-07複查30個、2026-11-10複查30個、2026-11-30複查37個、2026-12-01複查35個、2026-12-02複查35個〔漂移見【條目與收錄】段之漂移紀錄〕;'),
            goHead.includes('https://models.dev/api.json 之 opencode-go'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('provider分流: opencode/<id>走免費池或按量、opencode-go/<id>走Go月費額度; 同一把金鑰; Go訂閱不改變opencode/*免費上限', function() {
        let r = [
            goHead.includes('★ provider分流: 同一把工作區金鑰(前綴oc_sk_), 兩個provider id, 額度池與計費完全不同 ★'),
            goHead.includes('opencode/<id>     provider opencode     免費池或按量(餘額)'),
            goHead.includes('opencode-go/<id>  provider opencode-go  Go月費額度'),
            goHead.includes('Go訂閱不改變 opencode/* 之免費上限'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('「Model access is disabled」現有兩種成因並載明(按量工作區未開該模型／付費id錯用opencode/前綴)', function() {
        let r = [
            goHead.includes('此字樣現有兩種成因'),
            goHead.includes('①按量工作區未開該模型'),
            goHead.includes('②付費id錯用 opencode/ 前綴(應為 opencode-go/)'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('金鑰變數: 另立OPENCODE_GO_KEYS不沿用OPENCODE_KEYS, 附本機實測依據(同一份OPENCODE_KEYS第1把200、第2把403; 未訂閱金鑰打Go模型77秒失敗)', function() {
        let r = [
            goHead.includes('★ 金鑰變數: OPENCODE_GO_KEYS, 不沿用 OPENCODE_KEYS ★'),
            goHead.includes('第1把Go用量端點200(已訂閱)、第2把403 EntitlementError「OpenCode Go subscription required.」(未訂閱)'),
            goHead.includes('An active OpenCode Go subscription is required to use Go models.'),
            goHead.includes('opencode內部重試後77秒才exit 1〔本機實測, 1次〕'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('REST類Go條目不收之理由寫入檔頭(必帶x-opencode-session、400 MissingSessionID、官方限coding agent、一般REST是否允許官方未載)', function() {
        let r = [
            goHead.includes('★ 為何只收CLI類、不收REST類Go條目 ★'),
            goHead.includes('必帶穩定之 x-opencode-session 標頭: 缺則400 MissingSessionID(先於金鑰檢查, 以假金鑰實測)'),
            goHead.includes('一般REST呼叫是否被官方允許文件未載, 保守不收'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('用量端點標明已載於官方Go頁〈Usage〉節(附網址與重讀日), 官方頁未載者另標本機實測之分界; 遞補層以quotaGate於用量≥95%時略過(到頂前即停, 不倚賴Go到頂時run之行為; 到頂行為已於2026-11-16由使用端實測, 見dispatchOpencode【OpenCode Go】段; 2026-11-04 Gitea #67)', function() {
        //2026-11-16(wda158, Gitea #158): 原斷言「該行為仍未查明」已由使用端實例取代, 改守新敘述並斷言舊句不再出現
        //2026-12-14(dai1158 第767項): 原斷言「端點官方文件未載、為實測所得非官方承諾」改守官方Go頁已載之敘述(僅限頁面文字所證者, 附網址), 並斷言舊句不再出現、不得放寬為「只要含有端點字樣」
        let r = [
            goHead.includes('三視窗之查詢端點「已載於官方Go頁〈Usage〉節」: GET https://opencode.ai/inference/go/v1/usage ＋ Authorization: Bearer(官方頁 https://opencode.ai/docs/console/go/ , 2026-12-14重讀;'),
            goHead.includes('官方頁所載與仍屬本機實測之分界見opencodeGoUsage.mjs檔頭'),
            !goHead.includes('三視窗之查詢端點「官方文件未載」, 為實測所得、非官方承諾'),
            goHead.includes('遞補層(dispatchAiFallback)另於選到Go條目之某把金鑰前以quotaGate(src/goQuotaGate.mjs, 2026-11-04 Gitea #67)查該金鑰之三視窗用量'),
            goHead.includes('不倚賴Go到頂時 `opencode run` 之行為(該行為於2026-11-16由使用端實測: 週視窗到頂後run同樣不結束'),
            !goHead.includes('該行為仍未查明'),
            !goHead.includes('遞補層(dispatchAiFallback)不查用量、不依用量冷卻'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('隱私前提: 預設擋train-on-data與地區、DeepSeek須Global、Muse／Iceman須開關; iceman／muse訓練Yes; 附兩句原文字樣', function() {
        let r = [
            goHead.includes('★ 隱私前提〔官方Go頁〈Enable restricted models〉〈Privacy〉'),
            goHead.includes('DeepSeek V4.1 Flash／V4 Pro: Regions須選Global, 否則「This Go model requires Global regions. Select Global in your workspace\'s Privacy settings to use it.」〔提出端〕'),
            goHead.includes('Allow paid endpoints that train on request data」, 否則'),
            goHead.includes('This Go model trains on request data. Allow paid endpoints that train on request data in your workspace\'s Privacy settings to use it.'),
            //2026-12-13 dai1139b: 不再替使用端取捨(原「敏感內容勿走」改為引原文並註明由使用端自行決定)
            goHead.includes('iceman、muse＝訓練Yes且非零保留(官方原文見各條目註解; 可送何種資料由使用端自行決定, 本套件不代為取捨;') && !goHead.includes('敏感內容勿走'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('錯誤字樣對照: 本機實測兩句(無訂閱、id不在型錄)與免費池用盡之辨別; 提出端自述者標明本機未重現; Go到頂字樣為使用端實測(2026-11-16), 其他視窗未知', function() {
        //2026-11-16(wda158, Gitea #158): 原斷言「Go額度到頂之字樣與CLI行為: 未撞到, 未知。」已由使用端實例取代, 改守新敘述並斷言舊句不再出現
        let r = [
            goHead.includes('「ProviderModelNotFoundError: Model not found: opencode-go/<id>」〔本機實測, 1.7秒〕'),
            goHead.includes('「Free usage limit reached…subscribe to OpenCode Go to keep going」〔本機實測〕＝ opencode/* 免費池用盡, 不是Go額度'),
            goHead.includes('「Model is unavailable」〔提出端〕'),
            goHead.includes('「AI_APICallError: OpenCode Go usage limit reached (weekly, resets in 5h 3m).'),
            goHead.includes('〔使用端實測, 2026-11-16〕Go額度到頂(週視窗100%): run不結束、不重試、不再輸出'),
            goHead.includes('其他視窗(5小時、月)到頂之字樣未見, 未知'),
            !goHead.includes('Go額度到頂之字樣與CLI行為: 未撞到, 未知。'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('收錄範圍: 4條(2026-12-24移除subq-savant-1.4-free; 此前2026-12-17 da1295移除muse-ember-1.1-free為5條; 此前2026-12-14 dai1148c新增beam-contributor為6條; 再前2026-12-13 dai1139c移除4條付費款並新增muse-ember-1.1-free為5條; 同日dai1139新增subq-savant-1.4-free起至該輪為8條; 2026-12-02 dai807至該日為7條, 2026-12-01 dai799至該日為8條, 2026-11-30 da762c至該日為10條)與未收之28個及理由(本機不得多次發付費請求、決策與嵌入類非文字生成; 依R-OCFREE-2「實測不到者不收」)', function() {
        let r = [
            goHead.includes('ocgo:共4條(2026-12-24起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor'),
            goHead.includes('未收之其餘28個Go模型('),
            goHead.includes('依R-OCFREE-2「實測不到者不收」之精神不收'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('既有舊句已更正: 不再寫「本目錄無Go條目」', function() {
        assert.strict.deepEqual(head.includes('本目錄無Go條目'), false)
    })

})


describe('各ocgo:條目註解(實測不到者不得寫成已驗證)', function() {

    cliGuard()

    for (let id of Object.keys(LOCAL)) {
        it(`${id}: 載明〔CLI型錄〕欄位與官方隱私／單價; 實測狀態標示與事實相符`, function() {
            let s = entrySrc(id)
            let want = LOCAL[id]
            let r = [
                s !== '',
                s.includes(want.catalog), //catalog為必填(2026-12-15 da1221: 原預設〔CLI型錄〕已取消, 見下方型錄來源標示之統一檢查)
                s.includes('〔本機實測〕') === want.local,
                s.includes('〔提出端〕') === want.proposer,
                want.local ? !s.includes('本機未實測') : s.includes('本機未實測'),
                /官方: |官方Privacy: /.test(s),
                want.local ? s.includes(want.anchor) : true,
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })
    }

    //型錄來源標示之統一要求(帳本R-OCFREE-2⑧; 2026-12-15 da1221, 緣起2026-12-14 dai1148c之回饋): 條目註解以〔CLI型錄〕或〔公開Go型錄〕標明型錄欄位取自何種查詢, 須與實際查詢相符。
    //〔CLI型錄〕＝opencode CLI之型錄(`opencode models opencode-go --refresh --verbose`, 須注入已訂閱金鑰); 〔公開Go型錄〕＝匿名GET /inference/go/v1/models(未經CLI), 此時須明載「CLI型錄(…)本輪未查」。
    let LABELS = ['〔CLI型錄〕', '〔公開Go型錄〕']
    let NOT_CHECKED = /CLI型錄[^。]{0,80}未查/ //「CLI型錄(`opencode models opencode-go --refresh --verbose`)本輪未查」一類之句

    //checkCatalogLabel, 判一個條目區塊文字對宣告之型錄來源標示是否相符(回傳各項布林)
    let checkCatalogLabel = (s, label) => {
        let other = LABELS.find((x) => x !== label)
        return [
            s.includes(label), //載明所宣告之標示
            !s.includes(other), //不同時載明另一種標示
            label === '〔公開Go型錄〕' ? (NOT_CHECKED.test(s) && s.includes('GET /inference/go/v1/models')) : !NOT_CHECKED.test(s), //公開Go型錄須載明查詢方式與「CLI型錄…未查」; CLI型錄不得載「CLI型錄…未查」
        ]
    }

    //各ocgo:條目所宣告之型錄來源: LOCAL表之catalog欄(必填; 2026-12-24前另有表外之subq-savant, 已移除)
    let CATALOG = {}
    for (let id of Object.keys(LOCAL)) {
        CATALOG[id] = LOCAL[id].catalog
    }

    it('型錄來源標示(R-OCFREE-2⑧統一要求): LOCAL表每列明確帶catalog欄且為兩種標示之一; 宣告表涵蓋目錄全部ocgo:條目(新增條目須先登錄型錄來源)', function() {
        let ids = providers.filter((p) => p.id.startsWith('ocgo:')).map((p) => p.id).sort()
        let r = [
            Object.entries(LOCAL).every(([, v]) => Object.hasOwn(v, 'catalog') && LABELS.includes(v.catalog)),
            Object.keys(CATALOG).sort(),
        ]
        assert.strict.deepEqual(r, [true, ids])
    })

    it('型錄來源標示(R-OCFREE-2⑧統一要求): 各ocgo:條目區塊載明其宣告之標示、不混載另一種標示; 〔公開Go型錄〕者載明查詢方式與「CLI型錄…未查」, 〔CLI型錄〕者不載「CLI型錄…未查」', function() {
        let r = Object.keys(CATALOG).map((id) => [id, checkCatalogLabel(entrySrc(id), CATALOG[id])])
        assert.strict.deepEqual(r, Object.keys(CATALOG).map((id) => [id, [true, true, true]]))
        //前提: 兩種標示於目錄中皆有條目(任一種為空則上列比對失去鑑別力)
        assert.strict.deepEqual(LABELS.map((l) => Object.values(CATALOG).includes(l)), [true, true])
    })

    it('型錄來源標示之檢查本身有鑑別力(以合成區塊驗): 標示與宣告不符、混載兩種標示、公開Go型錄缺「CLI型錄…未查」或缺查詢方式、CLI型錄誤載「CLI型錄…未查」皆被判不符', function() {
        let pub = '//〔公開Go型錄〕(匿名GET /inference/go/v1/models) release 2026-12-01; CLI型錄(`opencode models opencode-go --refresh --verbose`)本輪未查(需金鑰)'
        let cli = '//〔CLI型錄〕(opencode models opencode-go --refresh --verbose) release 2026-10-24'
        let r = [
            checkCatalogLabel(pub, '〔公開Go型錄〕'),
            checkCatalogLabel(cli, '〔CLI型錄〕'),
            checkCatalogLabel(cli, '〔公開Go型錄〕'), //宣告為公開Go型錄而區塊只有CLI型錄標示
            checkCatalogLabel(pub, '〔CLI型錄〕'), //宣告為CLI型錄而區塊只有公開Go型錄標示
            checkCatalogLabel(pub + cli, '〔公開Go型錄〕'), //混載
            checkCatalogLabel(pub.replace('; CLI型錄(`opencode models opencode-go --refresh --verbose`)本輪未查(需金鑰)', ''), '〔公開Go型錄〕'), //缺「CLI型錄…未查」
            checkCatalogLabel(pub.replace('GET /inference/go/v1/models', 'GET /somewhere'), '〔公開Go型錄〕'), //缺查詢方式
            checkCatalogLabel(cli + ' CLI型錄本輪未查', '〔CLI型錄〕'), //CLI型錄誤載未查
        ]
        assert.strict.deepEqual(r, [
            [true, true, true],
            [true, true, true],
            [false, false, false],
            [false, false, false],
            [true, false, true],
            [true, true, false],
            [true, true, false],
            [true, true, false],
        ])
    })

    it('已移除之4條(2026-12-13 dai1139c; 原2026-11-30實測失敗而「條目保留待裁示」者, 使用者裁定移除): 不在目錄、原始碼無其id行與條目區塊; 原位置各以一行註記交代移除依據; 原錯誤字樣之條目註解隨條目刪除', function() {
        let r = REMOVED_4.map((id) => [providers.some((p) => p.id === id), providersSrc.includes(`id: '${id}'`), entrySrc(id)])
        assert.strict.deepEqual(r, REMOVED_4.map(() => [false, false, '']))
        //原位置之移除註記(含使用者裁定原話與兩個工作區皆Model access is disabled)
        let noteAt = providersSrc.indexOf('//(ocgo:opencode-go/minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor: 2026-11-03 da65收錄')
        let note = noteAt < 0 ? '' : providersSrc.slice(noteAt, providersSrc.indexOf('\n    {', noteAt)) //僅取該註記本身(至下一個條目之起始大括號), 不讓其後文字代為滿足
        assert.strict.deepEqual(
            [note.length > 100, note.includes('2026-12-13 dai1139c依使用者裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」移除'), note.includes('兩個工作區皆回「Model access is disabled」'), note.includes('移除依據與官方Go型錄單價見檔頭漂移紀錄2026-12-13 dai1139c')],
            [true, true, true, true],
        )
    })

    it('隱私前提逐條載明: deepseek須Global、iceman為訓練資料(可送何種資料由使用端自行決定)並須開關、muse-ember(Go)原引官方原文(不訓練、保留30天、限Meta地理使用政策地區)之條目已於2026-12-17 da1295隨官方Go型錄下架而移除(原文留於檔頭漂移紀錄, 守門見unit-providersMuseGoFreeRemoved); muse-spark-1.3-contributor(原訓練資料款)已於dai1139c移除; beam-free已於2026-12-02移除(其限地區與保留30天之記載見檔頭隱私段之歷史句)', function() {
        let r = [
            entrySrc('ocgo:opencode-go/deepseek-v4.1-flash').includes('須先於工作區Settings›Privacy›Regions選Global'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('【訓練資料】官方Privacy'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('工作區須開「Allow paid endpoints that train on request data」'),
            entrySrc('ocgo:opencode-go/muse-ember-1.1-free') === '',
            entrySrc('ocgo:opencode-go/muse-spark-1.3-contributor') === '',
            entrySrc('ocgo:opencode-go/beam-free') === '' && goHead.includes('beam-free〔已於2026-12-02自目錄移除, 此為當時記載〕＝不訓練、保留30天'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('qwen3.8-flash(原目錄唯一取xhigh之例外)已於dai1139c移除, 條目與其註解隨之刪除; iceman註解載明脈絡實測上限(262139、輸入約23萬)', function() {
        let r = [
            entrySrc('ocgo:opencode-go/qwen3.8-flash') === '',
            providersSrc.includes('僅low/medium/xhigh、無high, 故取不低於high之最高檔xhigh'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('伺服器上限262139'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('輸入實際上限約23萬token'),
        ]
        assert.strict.deepEqual(r, [true, false, true, true])
    })

    it('glm-5.3-flash註解不把「用量計入」寫成已證明(+1%無法歸因於這1次簡答)', function() {
        let s = entrySrc('ocgo:opencode-go/glm-5.3-flash')
        assert.strict.deepEqual([s.includes('無法歸因於這1次'), s.includes('「用量計入」未能由此證明')], [true, true])
    })

    it('目錄條目數與README量級感受／resolveProviders註解所載一致(2026-11-10 da405: 38 → 37; 2026-11-13 da-hy Gitea #137新增agy Hydrogen: 37 → 38; 2026-11-18 wda530下架oc:opencode/glm-5.3-flash-free: 38 → 37; 2026-11-21 dl583移除poolside兩條目: 37 → 35; 2026-11-24 tdai3新增oc:opencode/hy4-flash-free: 35 → 36; 2026-11-30 da762新增oc:opencode/iceman-free與seaglass-alpha-free: 36 → 38; 同日da762b新增codex:gpt-6.2-sol與agy Neon、Carbon: 38 → 41; 同日da762c新增ocgo:opencode-go/hungerg-free與hy4-flash-free: 41 → 43; 2026-12-01 dai799因上游下架移除該兩條: 43 → 41; 2026-12-02 dai807兩條beam-free因上游下架移除: 41 → 39; 2026-12-10 dai1063下架oc:opencode/flint-40b-free: 39 → 38; 其中ocgo:為7條)——2026-12-10起條數與最壞時間皆由目錄推得(test/tools/catalogScaleForTest.mjs), 不再逐輪硬寫', function() {
        let c = countsOf(providers)
        let readme = readSrc('../README.md')
        let rp = readSrc('../src/resolveProviders.mjs')
        let r = [
            readme.includes(scaleSentenceOf(c)),
            rp.includes(`// => ${c.total} []`) && rp.includes(`內建條目共${c.total}條〔含${c.go}條OpenCode Go之ocgo:`),
        ]
        assert.strict.deepEqual(r, [true, true])
    })

})


describe('dispatchOpencode.mjs檔頭【OpenCode Go】段', function() {

    cliGuard()

    let src = readSrc('../src/dispatchOpencode.mjs')
    let i = src.indexOf('【OpenCode Go(月費訂閱)——provider opencode-go')
    let j = src.indexOf('【第三方provider須另給config', i + 1)
    let sec = i < 0 ? '' : src.slice(i, j < 0 ? undefined : j)

    it('provider分流(同一把金鑰兩個provider id; 注入鍵為opencode-go)與REST不收之理由', function() {
        let r = [
            sec.includes('同一把Console工作區金鑰(前綴oc_sk_)有兩個provider id'),
            sec.includes('OPENCODE_AUTH_CONTENT={"opencode-go":{type:\'api\',key}}'),
            sec.includes('直打Go之REST基底須自帶該標頭(缺則400 MissingSessionID), 故本套件只收CLI類Go條目'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('錯誤字樣對照: 本機實測三句(無訂閱77秒、id不在型錄、免費池用盡不影響Go)與提出端自述者之區分', function() {
        let r = [
            sec.includes('未訂閱Go之金鑰 → stderr「Upstream request failed: An active OpenCode Go subscription is required to use Go models.」, opencode內部重試約77秒才exit 1'),
            sec.includes('id不在Go型錄 → 「ProviderModelNotFoundError: Model not found: opencode-go/<id>.」, 約1.7秒即exit 1'),
            sec.includes('「Free usage limit reached…subscribe to OpenCode Go to keep going」＝ provider opencode之免費池用盡, 不影響opencode-go/之模型'),
            sec.includes('〔issue #65提出端自述, 本機未重現〕'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('隱私前提與Go到頂之行為(2026-11-16使用端實例: run不結束, 本轉接器讀到專屬字樣即終止並回quota, 帶limitScope)', function() {
        //原斷言「Go額度到頂時run之行為與字樣未查明」之敘述已由使用端實例取代(wda158, Gitea #158; 帳本R-OCLIMIT-2); 改守新敘述之要點並斷言該段不再含「未查明」
        let r = [
            sec.includes('隱私前提: Go繼承工作區Settings›Privacy'),
            //2026-12-13 dai1139b: 改為引原文所在並註明由使用端自行決定(不再「敏感內容勿走」)
            sec.includes('該兩條官方載明會以請求資料訓練(原文見providers.mjs各條目註解), 可送何種資料由使用端自行決定, 本套件不代為取捨。') && !sec.includes('敏感內容勿走'),
            sec.includes('Go額度到頂(週視窗100%)時run同樣不結束、不重試、不再輸出'),
            sec.includes('OpenCode Go usage limit reached'),
            sec.includes('回errorType \'quota\'、failureKind \'no-credit\', 另帶limitScope \'key\''),
            sec.includes('未查明'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, false])
    })

})


describe('opencodeGoUsage.mjs檔頭與README', function() {

    cliGuard()

    it('檔頭標明端點已載於官方Go頁〈Usage〉節(附網址)、官方頁未載者仍為本機實測非官方承諾, 並記上游PR與形狀曾變(舊句「不在官方文件內」「端點為實測所得, 非官方承諾」不得再出現)', function() {
        //2026-12-14(dai1158 第767項): 官方Go頁(https://opencode.ai/docs/console/go/)已載用量端點; 檔頭改依頁面原文, 只寫頁面文字所證者, 其餘仍標本機實測
        let src = readSrc('../src/opencodeGoUsage.mjs')
        let r = [
            src.includes('這個端點已載於官方Go頁〈Usage〉節(2026-12-14重讀 https://opencode.ai/docs/console/go/ ;'),
            src.includes('官方頁〈Usage〉節未載、仍屬本機實測(2026-11-03起; 非官方承諾)者如下'),
            !src.includes('這個端點「不在官方文件內」'),
            !src.includes('端點為實測所得, 非官方承諾, 形狀可能無預警改變'),
            src.includes('本函數對回應形狀逐項驗證、不符即以errorType \'parse\'失敗, 不猜測、不補預設'),
            src.includes('anomalyco/opencode之PR #16513'),
            src.includes('nextResetAt   「被限視窗全部解除」之最早時刻(ISO字串): 取被限視窗之 resetsAt 的**最晚者**'),
            src.includes('判讀: 用 available, 不要用 !limited'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('README: 函數表列opencodeGoUsage並標明端點已載於官方Go頁、頁面未載者仍為本機實測; 行為變更第62條; Go用法段含ocgo:與OPENCODE_GO_KEYS', function() {
        let readme = readSrc('../README.md')
        let r = [
            readme.includes('| `opencodeGoUsage({ key, baseURL, timeoutMs })` |'),
            readme.includes('**The endpoint is documented on the official Go page (https://opencode.ai/docs/console/go/, section "Usage"; re-read 2026-12-14)'),
            readme.includes('What that section does not state — the `/zen/go/v1/usage` alias, other paths returning 404, `x-api-key` returning 401, when a rate-limited window actually recovers — remains local observation (2026-11-03 onward), not a promise'),
            !readme.includes('**The endpoint is not in the official docs — it is observed behaviour (2026-11-03), not a promise.**'),
            readme.includes('62. 內建 providers 新增 **8 條 OpenCode Go 之 CLI 類條目**'),
            readme.includes('**OpenCode Go（月費訂閱）：4 條 `ocgo:` 條目與用量查詢 `opencodeGoUsage`（2026-11-03 起，Gitea #65；2026-11-07 曾增 1 條限時免費條目，2026-11-10 因上游下架移除，見行為變更第 71 條；2026-11-30 曾新增 2 條限時免費條目〔第 106 條〕，2026-12-01 因上游下架移除，見行為變更第 109 條；原首條 `beam-free` 於 2026-12-02 因上游下架移除，見行為變更第 110 條；2026-12-13 新增限時免費條目 `subq-savant-1.4-free` 與 `muse-ember-1.1-free`，並依使用者裁定移除 4 條付費條目 `minimax-m3.1-flash`、`qwen3.8-flash`、`mimo-v2.6-flash`、`muse-spark-1.3-contributor`，見行為變更第 125 條；2026-12-14 新增免費條目 `beam-contributor`〔會以請求資料訓練，見下表隱私欄〕，見行為變更第 131 條；2026-12-17 因官方 Go 型錄已無而移除 `muse-ember-1.1-free`，見行為變更第 135 條；2026-12-24 同因移除 `subq-savant-1.4-free`，見行為變更第 157 條）**'), //2026-12-24: 5 → 4(移除subq-savant-1.4-free); 2026-11-30 da762c: 8 → 10; 2026-12-01 dai799: 10 → 8; 2026-12-02 dai807: 8 → 7; 2026-12-13 dai1139: 7 → 8; 2026-12-13 dai1139c: 8 → 5(移除4條、新增muse-ember-1.1-free); 2026-12-14 dai1148c: 5 → 6(新增beam-contributor); 2026-12-17 da1295: 6 → 5(移除muse-ember-1.1-free)
            readme.includes('//.env: OPENCODE_GO_KEYS=oc_sk_xxxx（只放「已訂閱 Go」之工作區金鑰'),
            readme.includes('**沒有 REST 類 Go 條目**'),
            readme.includes('**遞補層預設於用量 ≥95% 時略過該把金鑰（`quotaGate`，2026-11-04 起，Gitea #67；取代原「遞補層不接用量」）**'),
            !readme.includes('- **遞補層不接用量**：'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true, true])
    })

})


// 2026-11-07 Gitea #92(主控任務20261107120446之ke339)文字守門: 型錄漂移紀錄、未收清單、官方月額表、用量端點限制、免費額度逐模型計
// 規格來源(任務書〈主控已定〉1、3、4、5): 斷言一律錨定在「目標句」本身。
describe('Gitea #92: Go型錄漂移紀錄、官方月額表、用量端點限制、免費額度逐模型計', function() {

    cliGuard()

    //未收清單那一句(2026-11-30 da762c起: 自「未收之其餘27個Go模型(」起至「依R-OCFREE-2」止; 原2026-11-10之22個清單改列為其後之括號歷史句;
    //  2026-12-01 dai799: 改為當日型錄之27個〔去kimi-k2.7-code、step-5-preview, 加hy4-flash、step-5〕, 2026-11-30之差異另列括號歷史句;
    //  2026-12-02 dai807: 改為當日型錄之28個〔加beam-contributor〕, 2026-12-01之差異另列括號歷史句)
    let uncollected = (() => {
        let i = goHead.indexOf('未收之其餘28個Go模型(')
        let j = goHead.indexOf('依R-OCFREE-2「實測不到者不收」', i + 1)
        return i < 0 || j < 0 ? '' : goHead.slice(i, j)
    })()

    it('未收清單為2026-12-02型錄之28個(對話22＋決策3＋嵌入3; 含付費之hy4-flash、step-5與新見之beam-contributor): 已下架之beam-free、hungerg-free／hy4-flash-free、kimi-k2.7-code、step-5-preview、glm-5.2、longcat-2.0、longcat-2.5-free、mimo-v2.5、crouton不在內; 2026-12-01之27個、2026-11-30之27個與2026-11-10之22個留作歷史句', function() {
        let r = [
            uncollected.includes('2026-12-02型錄; 對話類22個: deepseek-v4-pro、glm-5.3、grok-4.7、muse-spark-1.2-contributor、gpt-5.6-luna／6-luna、claude-haiku-5-5、hy3／hy4／hy4-preview、hy4-flash、'),
            uncollected.includes('kimi-k3／k3.1-pro、mimo-v2.6-pro、minimax-m3、step-5、qwen3.8-max／3.7-plus、qwen4-max、gemini-4-argon、longcat-2.5、beam-contributor; 決策類3個: jev-1.14、gemini-decision-1、gpt-6-luna-decision;'),
            uncollected.includes('嵌入類3個: text-embedding-3-small、qwen3-embedding-8b、gemini-embedding-2)'),
            ['glm-5.2', 'longcat-2.0', 'longcat-2.5-free', 'mimo-v2.5', 'crouton', 'hungerg', 'hy4-flash-free', 'kimi-k2.7-code', 'step-5-preview', 'beam-free'].some((w) => uncollected.includes(w)),
            goHead.includes('(2026-12-01型錄時之未收27個: 同上清單去掉beam-contributor; 差異見漂移紀錄2026-12-02。)') && goHead.includes('(2026-11-30型錄時之未收27個: 同上清單去掉beam-contributor、hy4-flash、step-5, 另有kimi-k2.7-code、step-5-preview〔此二者2026-12-01已不在型錄〕; 差異見漂移紀錄2026-12-01。)'),
            goHead.includes('(2026-11-10型錄時之未收22個: kimi-k3／k3.1-pro、glm-5.3／5.2、gpt-6-luna／5.6-luna、claude-haiku-5-5、gemini-4-argon、grok-4.7、deepseek-v4-pro、qwen3.8-max／3.7-plus、minimax-m3、'),
        ]
        assert.strict.deepEqual(r, [true, true, true, false, true, true])
    })

    it('Go型錄漂移紀錄2026-11-07: 日期、來源、新增hy4與當日曾收之crouton-alpha-free(已於11-10下架)、下架mimo-v2.5／v2.5-pro、當日已收9＋未收21＝公開型錄30', function() {
        let r = [
            goHead.includes('【Go型錄漂移紀錄】2026-11-07('),
            goHead.includes('公開型錄30個＝當日已收9個＋未收21個, 逐一對得上'),
            goHead.includes('新增hy4(release 2026-11-04, 月額$60／$240／$65, 不訓練、保留0天, 未收)與'),
            goHead.includes('crouton-alpha-free(release 2026-11-03, 限時免費; 當日收錄為ocgo:條目, 已於2026-11-10下架並自目錄移除, 見下一則);'),
            goHead.includes('下架mimo-v2.5、mimo-v2.5-pro(公開型錄已無; 官方月額表與隱私表仍列, 屬文件落後;'),
            goHead.includes('Go型錄沒有Claude Sonnet, Claude只有claude-haiku-5-5'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('Go型錄漂移紀錄2026-11-10(da405): 日期與時刻、來源、crouton-alpha-free下架無後繼者並移除(38 → 37、ocgo: 9 → 8)、新增longcat-2.5-free不收、已收8＋未收22＝公開型錄30', function() {
        let r = [
            goHead.includes('【Go型錄漂移紀錄】2026-11-10(主控任務20261110193329之da405;'),
            goHead.includes('公開Go型錄30個(2026-11-10 11:34 UTC), 已無crouton-alpha-free;'),
            goHead.includes('/zen/v1/models(84個)亦無crouton／alpha字樣之model'),
            goHead.includes('無可判定之後繼者(名稱無對應、不以名稱推測為改名)'),
            goHead.includes('依R-OCGO-1⑩(免費期模型會下架)自目錄移除ocgo:opencode-go/crouton-alpha-free, 條目總數38 → 37(ocgo:共9 → 8條)'),
            goHead.includes('同日型錄新增longcat-2.5-free(release 2026-11-02, 價格全0, context 1000000、輸出262144;'),
            goHead.includes('未做本機金絲雀, 依R-OCGO-1⑩不收'),
            goHead.includes('公開型錄30個＝已收8個＋未收22個, 逐一對得上。'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('README(2026-11-10 da405): 第66條註明crouton條目已移除、第71條載明移除與指名者之行為(pick列入missing、patch無作用)與longcat-2.5-free未收; Go段條目表已無crouton列; 未收改22個', function() {
        let readme = readSrc('../README.md')
        let r = [
            readme.includes('66. ①**曾新增內建條目 `ocgo:opencode-go/crouton-alpha-free`**'),
            readme.includes('**該條已於 2026-11-10 因上游下架移除**'),
            readme.includes('71. ①**移除內建條目 `ocgo:opencode-go/crouton-alpha-free`**'),
            readme.includes('`pick` 指名 `ocgo:opencode-go/crouton-alpha-free` 者，該 id 列入 `missing`（不拋錯、附拼寫提示 `hints`）；`patch` 指名此 id 者靜默無作用'),
            readme.includes('同日型錄新增 `longcat-2.5-free`（限時免費、Regions 須選 Global），未依 R-OCGO-1⑩ 做本機金絲雀，**未收**'),
            !readme.includes('| `crouton-alpha-free` |'),
            readme.includes('其餘 32 個 Go 模型（2026-12-17 型錄共 37 個、已收 5 個；') && readme.includes('其餘模型數之歷史（2026-12-14 型錄時為 31 個〔已收 6 個，其時 `muse-ember-1.1-free` 仍在型錄〕，2026-12-02 型錄時為 28 個，'), //2026-12-17 da1295: 其餘32個(型錄37＝已收5＋未收32; 付費款muse-ember-1.1亦在未收內), 前一輪之「其餘 31 個 Go 模型（2026-12-14 型錄…已收 6 個」移入歷史句; 2026-12-14 dai1148c: 其餘31個(型錄37＝已收6＋未收31), 原「其餘 28 個 Go 模型（2026-12-02 型錄；」改為歷史句; 2026-11-30 da762c: 22 → 27(型錄37＝已收10＋未收27); 2026-12-01 dai799: 型錄35＝已收8＋未收27; 2026-12-02 dai807: 型錄35＝已收7＋未收28(新見beam-contributor)
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('Unlimited免費期模型清單(檔頭、goQuotaGate.mjs兩處、②截斷偵測句)已不含已下架者, 只剩iceman-contributor-free(beam-free於2026-12-02下架, 以括號歷史句記)', function() {
        let gate = readSrc('../src/goQuotaGate.mjs')
        let r = [
            goHead.includes('Unlimited之免費期模型(iceman-contributor-free; 本表列為「∞」, 舊文件頁2026-11-07標示「不計額度」; 是否計入該共用額度未核實)'),
            goHead.includes('免費期模型(beam-free〔已於2026-12-02移除〕、iceman)做滿簡答／推理／read／寫檔金絲雀'),
            gate.includes('也無法讓Unlimited之免費期模型(iceman-contributor-free; 原另有beam-free, 2026-12-02因上游下架自內建目錄移除)免於被一併略過。'),
            gate.includes('免費期條目(iceman-contributor-free; 原另有beam-free, 2026-12-02已自內建目錄移除)亦被略過。'),
            !gate.includes('crouton'),
            head.includes('②4條ocgo:條目帶detectTruncation: true'), //2026-12-24: 5 → 4; 2026-11-30 da762c: 8 → 10; 2026-12-01 dai799: 10 → 8; 2026-12-02 dai807: 8 → 7; 2026-12-13 dai1139: 7 → 8; 2026-12-13 dai1139c: 8 → 5; 2026-12-14 dai1148c: 5 → 6; 2026-12-17 da1295: 6 → 5
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    //2026-12-09 da1209b: 原「官方月額表」案(2026-11-07抄錄、三欄Go／Go Plus／Go Teams)改守2026-12-09之Console Go頁表(30列、Go／Go Plus兩欄);
    //  11-07之表不再重抄, 只留差異之漂移紀錄。完整守門見檔尾 describe『da1209b』。
    it('官方月額表(2026-12-09 Console Go頁): 標明來源網址、分頁、匿名可讀、伺服器端渲染、抄錄日、未實測依官方表; 表已無Go Teams欄; 其餘付費模型維持「實測不到者不收」; 11-07之舊表全文不再出現', function() {
        let r = [
            goHead.includes('★ 官方月額表〔Console Go頁 https://opencode.ai/console/go 之Limits分頁(伺服器端渲染、匿名GET可讀), 2026-12-09抄錄(14:0x快照, 30個模型); 未實測, 依官方表;'),
            goHead.includes('本表無Go Teams欄(同頁結構化資料仍列OpenCode Go Teams $20/人/月之方案; 頁面另有Individuals／Teams切換, Teams側是否另有表, 快照未載、未核)'),
            goHead.includes('其餘付費Go模型維持R-OCFREE-2「實測不到者不收」, 本機不對付費模型多次發請求;'),
            !goHead.includes('2026-11-07本機匿名GET抄錄'),
            !goHead.includes('GLM-5.3-Flash 60／180／65、GLM-5.3 15／120／20、GLM-5.2 60／180／65'),
            !goHead.includes('Hy4 60／240／65、Hy4 preview 30／120／35、Hy3 60／240／65'),
            !goHead.includes('Crouton Alpha Free'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('用量端點限制: providers檔頭、goQuotaGate.mjs、opencodeGoUsage.mjs檔頭皆註明「只回整把金鑰之三視窗百分比、無逐模型分項, quotaGate以單一百分比擋該把金鑰之全部ocgo:條目」', function() {
        let gate = readSrc('../src/goQuotaGate.mjs')
        let usage = readSrc('../src/opencodeGoUsage.mjs')
        let r = [
            goHead.includes('★ 用量端點之限制 ★ 用量端點(opencodeGoUsage／goQuotaGate所用)只回該把金鑰「整把」之三視窗百分比(rolling／weekly／monthly), 無逐模型分項'),
            goHead.includes('quotaGate以單一百分比(任一視窗≥95)擋該把金鑰之全部ocgo:條目'),
            gate.includes('【用量端點之限制(2026-11-07 Gitea #92補記; 不改行為)】用量端點只回「整把金鑰」之三視窗(rolling／weekly／monthly)百分比, 沒有逐模型分項'),
            gate.includes('故本層以單一百分比(任一視窗≥門檻)擋該把金鑰之「全部」ocgo:條目'),
            usage.includes('限制(2026-11-07 Gitea #92補記): 端點只回「整把金鑰」之三視窗百分比, 無逐模型分項;'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('免費額度改為「逐模型計」並標〔提出端實測, 2026-11-07〕; 舊句「視為整個免費層暫不可用」已更正', function() {
        let r = [
            head.includes('〔提出端實測, 2026-11-07〕免費額度「逐模型計」, 不是整個免費層共用一池'),
            head.includes('oc:opencode/mimo-v2.6-flash-free自08:16起opencode日誌回報當日額度用盡(11次成交後)'),
            head.includes('oc:opencode/deepseek-v4.1-flash-free經CLI連續32回(單回7~8秒)全部成交'),
            head.includes('全部免費條目皆見此字樣才視為免費層暫不可用'),
            !head.includes('處置: 視為整個免費層暫不可用, 遞補層換付費或Go條目, 不必逐個免費條目重試。'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('zen漂移段記2026-11-07免費池核對(目錄8個oc:免費條目皆在、另3個未收: 其一已於11-10下架、iceman-free、inkling-2-small-free)與2026-11-10複核(84個、單價0共12個、未收4個)', function() {
        let r = [
            head.includes('2026-11-07之漂移(opencode 1.19.5; 提出端: Gitea issue #92; 主控任務20261107120446之ke339):'),
            head.includes('其一為上述已於2026-11-10下架者、另二為opencode/iceman-free、opencode/inkling-2-small-free'),
            head.includes('2026-11-10之漂移(主控任務20261110193329之da405): 匿名GET `/zen/v1/models`(84個, 2026-11-10 11:34 UTC)已無上述下架者(oc:opencode/下本無同名條目, 目錄未受影響);'),
            head.includes('單價0者(cost.text.input／output皆0)共12個(含big-pickle), 目錄免費池之8個oc:opencode/*皆仍在清單內;'),
            head.includes('未收者4個——longcat-2.5-free(新)、iceman-free、inkling-2-small-free、minimax-m3.1-flash-free(2026-10-30自目錄移除後重現於清單)'),
            head.includes('oc:／zen:條目零增刪、零改動'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

})


// 2026-12-09 da1209b(排程第1044項)文字守門: Go月額表改記Console Go頁(2026-12-09, 30列)、更正「官方月額逐模型獨立」為全部Go模型共用同一組額度、
//   補Claude Haiku 5.5之使用端實測與清單新見id(hy4-flash／hy4／glm-5.4, 不收)、補多把金鑰換鑰之副作用警示。只改註解與README, 不改src執行碼。
// 規格來源(任務書〈要做〉1～6): 斷言一律錨定在「目標句」本身(帳本R-CONSOLE-1教訓: 只查同區段別處也會出現的字樣, 刪掉目標句仍綠)。
describe('da1209b(第1044項): Go月額表(2026-12-09)、共用額度更正、haiku使用端實測、換鑰副作用警示', function() {

    cliGuard()

    let gate = readSrc('../src/goQuotaGate.mjs')
    let usage = readSrc('../src/opencodeGoUsage.mjs')
    let readme = readSrc('../README.md')

    //Console Go頁(https://opencode.ai/console/go)Limits分頁2026-12-09 14:0x快照之表頭與30列原文(由快照檔機械產生, 含頁面徽章字樣; 順序同頁面)
    let SNAPSHOT_HEADER = '| Model | Est. requests / 5 hr | Monthly limit |'
    let SNAPSHOT_ROWS = [
        '| Kimi K3 | Go: 98; Go Plus: 392 | Go: $15; Go Plus: $60 |',
        '| Gemini 4 Argon | Go: 142; Go Plus: 566 | Go: $15; Go Plus: $60 |',
        '| Qwen3.8 Max | Go: 162; Go Plus: 647 | Go: $15; Go Plus: $60 |',
        '| Grok 4.7 | Go: 169; Go Plus: 676 | Go: $15; Go Plus: $60 |',
        '| GLM-5.4 New | Go: 198; Go Plus: 792 | Go: $15; Go Plus: $60 |',
        '| Qwen4 Max | Go: 463; Go Plus: 1,850 | Go: $15; Go Plus: $60 |',
        '| Kimi K3.1 Pro | Go: 588; Go Plus: 1,180 | Go: $60; Go Plus: $120 |',
        '| MiniMax M4 New | Go: 790; Go Plus: 3,160 | Go: $15; Go Plus: $60 |',
        '| DeepSeek V4 Pro | Go: 1,040; Go Plus: 4,180 | Go: $15; Go Plus: $60 |',
        '| Step 5 New Limited time | Go: 1,700; Go Plus: 5,110 | Go: $60; Go Plus: $180 |',
        '| GPT-5.6 Luna | Go: 2,050; Go Plus: 8,200 | Go: $15; Go Plus: $60 |',
        '| GLM-5.3 | Go: 2,640; Go Plus: 5,280 | Go: $200; Go Plus: $400 |',
        '| Hy4 | Go: 2,710; Go Plus: 10,800 | Go: $60; Go Plus: $240 |',
        '| MiniMax-M3 | Go: 3,210; Go Plus: 9,620 | Go: $60; Go Plus: $180 |',
        '| MiMo-V2.6-Pro | Go: 3,260; Go Plus: 13,000 | Go: $15; Go Plus: $60 |',
        '| Claude Haiku 5.5 | Go: 3,850; Go Plus: 15,400 | Go: $15; Go Plus: $60 |',
        '| MiniMax M3.1 Flash | Go: 3,880; Go Plus: 15,500 | Go: $20; Go Plus: $80 |',
        '| GPT-6 Luna | Go: 4,230; Go Plus: 16,900 | Go: $15; Go Plus: $60 |',
        '| Qwen3.7 Plus | Go: 4,310; Go Plus: 12,900 | Go: $60; Go Plus: $180 |',
        '| Qwen3.8 Flash | Go: 5,400; Go Plus: 16,200 | Go: $30; Go Plus: $90 |',
        '| GLM-5.3-Flash | Go: 6,320; Go Plus: 18,900 | Go: $60; Go Plus: $180 |',
        '| LongCat-2.5 | Go: 11,400; Go Plus: 45,700 | Go: $60; Go Plus: $240 |',
        '| MiMo-V2.6-Flash | Go: 30,100; Go Plus: 60,200 | Go: $60; Go Plus: $120 |',
        '| DeepSeek V4.1 Flash 1017 | Go: 43,300; Go Plus: 86,700 | Go: $100; Go Plus: $200 |',
        '| Muse Spark 1.2 Contributor Limited regions | Go: 45,300; Go Plus: 90,600 | Go: $60; Go Plus: $120 |',
        '| Muse Spark 1.3 Contributor Limited regions | Go: 45,300; Go Plus: 90,600 | Go: $60; Go Plus: $120 |',
        '| Hy4 flash New | Go: 60,700; Go Plus: 121,000 | Go: $100; Go Plus: $200 |',
        '| Beam Contributor New Limited regions · Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |',
        '| Iceman Contributor Free Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |',
        '| SubQ Savant 1.4 Free New Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |',
    ]

    //檔頭表: 自表頭列起、連續以「//       | 」起首之行(去前綴)
    let headerTable = (() => {
        let lines = goHead.split(/\r?\n/) //providers.mjs為CRLF
        let i = lines.findIndex((s) => s === `//       ${SNAPSHOT_HEADER}`)
        if (i < 0) {
            return { header: '', rows: [] }
        }
        let rows = []
        for (let k = i + 1; k < lines.length && lines[k].startsWith('//       | '); k++) {
            rows.push(lines[k].slice('//       '.length))
        }
        return { header: lines[i].slice('//       '.length), rows }
    })()

    it('官方月額表: 檔頭表頭列在、資料列恰30列且逐列與快照原文一致(順序、欄位、數字、徽章字樣皆同)', function() {
        assert.strict.deepEqual([SNAPSHOT_ROWS.length, headerTable.header, headerTable.rows.length], [30, SNAPSHOT_HEADER, 30])
        assert.strict.deepEqual(headerTable.rows, SNAPSHOT_ROWS)
    })

    it('官方月額表: 與證據相關之三列另以人工鍵入之原文獨立錨定(Claude Haiku 5.5 $15、GLM-5.3 $200、Hy4 flash $100; 非由上列機械產生之夾具)', function() {
        let r = [
            goHead.includes('//       | Claude Haiku 5.5 | Go: 3,850; Go Plus: 15,400 | Go: $15; Go Plus: $60 |'),
            goHead.includes('//       | GLM-5.3 | Go: 2,640; Go Plus: 5,280 | Go: $200; Go Plus: $400 |'),
            goHead.includes('//       | Hy4 flash New | Go: 60,700; Go Plus: 121,000 | Go: $100; Go Plus: $200 |'),
            goHead.includes('//       | Iceman Contributor Free Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('漂移紀錄: 只記相對2026-11-07舊表之差異(兩表皆有22列〔金額同19、變3〕、新增8列、已無10列、Go Teams欄消失、新增每5小時請求數欄), 不重抄全表', function() {
        let r = [
            goHead.includes('漂移紀錄〔相對2026-11-07抄錄之舊表: 舊文件頁〈Usage limits〉, 三欄Go／Go Plus／Go Teams、美元/月、無每5小時估計請求數欄;'),
            goHead.includes('逐列比對(2026-12-09): 兩表皆有22列(其中金額與11-07相同19列、變動3列); 新表新增8列; 舊表有而新表已無10列; Go Teams欄消失; 新增「Est. requests / 5 hr」欄。'),
            goHead.includes('金額變動3列: GLM-5.3 Go $15 → $200(Go Plus $120 → $400); Kimi K3.1 Pro Go $15 → $60(Go Plus $60 → $120); Gemini 4 Argon Go $30 → $15(Go Plus $120 → $60;'),
            goHead.includes('新增8列: GLM-5.4、Qwen4 Max、MiniMax M4(皆Go $15)、Step 5(限時, Go $60)、LongCat-2.5(付費, Go $60; 11-10複查時舊表只見LongCat 2.5 Free)、Hy4 flash(Go $100)、Beam Contributor(∞, 限地區·限時)、SubQ Savant 1.4 Free(∞, 限時)。'),
            goHead.includes('已無10列: GLM-5.2、Kimi K2.7 Code、LongCat-2.0、Step 5 Preview、Beam Free、Hy4 preview、Hy3、MiMo-V2.5、MiMo-V2.5-Pro、LongCat 2.5 Free'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('用量與額度段: 全部Go模型共用同一組5小時／週／月額度(引Console Go頁原文與FAQ原文); 各模型所列月額為只用該模型時之上限; 方案月費與Go Teams說明; 5小時窗20%經使用端實測相符、週50%未再核', function() {
        let r = [
            goHead.includes('★ 用量與額度〔Console Go頁Limits分頁, 2026-12-09; 5小時／週／月之比例為2026-11-03抄錄之舊文件頁〈Usage limits〉〕 ★'),
            goHead.includes('方案月費: Go $10/月、Go Plus $40/月(Console Go頁2026-12-09; 該頁結構化資料另列Go Teams $20/人/月, 但Limits表已無Go Teams欄)'),
            goHead.includes('★全部Go模型共用同一組5小時／週／月額度★——Console Go頁原文「All Go models draw on the same limits」'),
            goHead.includes('FAQ「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits. Each model\'s published limits assume using it exclusively.」(2026-12-09抄錄)'),
            goHead.includes('各模型所列之月額與每5小時估計請求數, 是「只用該模型時」之上限'),
            goHead.includes('不是各模型各自獨立之額度; 混用多個模型時各模型如何折算, 本套件未實測(頁面表另有「Relative request allowances」比例條欄, 快照表未收其值)'),
            goHead.includes('其中5小時窗20%經使用端2026-12-09實測相符'),
            goHead.includes('週50%未再核'),
            !goHead.includes('每個模型各有月額(隨方案而異: Go $10/月、Go Plus $40/月、Go Teams $20/人/月; 例glm-5.3-flash為$60／$180／$65)'),
            !goHead.includes('★ 用量與額度〔官方Go頁〈Usage limits〉〕 ★'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true, true])
    })

    it('更正「官方月額逐模型獨立」: 檔頭〈用量端點之限制〉改為共用額度之說明並逐句複核其後推得之句子; 舊句不再出現', function() {
        let r = [
            goHead.includes('★ 用量端點之限制 ★ 用量端點(opencodeGoUsage／goQuotaGate所用)只回該把金鑰「整把」之三視窗百分比(rolling／weekly／monthly), 無逐模型分項:'),
            goHead.includes('〔2026-12-09更正〕本段原(2026-11-07)寫「官方月額逐模型獨立」, 與官方現載不符:'),
            goHead.includes('即全部Go模型共用同一組5小時／週／月額度, 各模型所列為只用該模型時之上限; 據此整把金鑰之單一百分比應即該共用額度之用量(推論, 未另以多模型混用實測)。'),
            goHead.includes('①quotaGate以單一百分比(任一視窗≥95)擋該把金鑰之全部ocgo:條目——行為不變, 且與額度共用相符'),
            goHead.includes('不是「各模型獨立之額度被一併誤擋」之限制;'),
            goHead.includes('②「無從得知是哪個模型用掉額度」(提出端2026-11-07實查: rolling 0%、weekly 50%、monthly 25%, 無法歸因到模型)——仍屬實(端點無逐模型分項), 但額度本即共用, 並非缺陷;'),
            goHead.includes('③Unlimited之免費期模型(iceman-contributor-free; 本表列為「∞」, 舊文件頁2026-11-07標示「不計額度」; 是否計入該共用額度未核實), 但該把金鑰因付費模型被擋時, 它們也一併被略過;'),
            goHead.includes('此句不依賴「逐模型獨立」, 仍成立。'),
            !goHead.includes('不計額度, 但該把金鑰因付費模型被擋時'),
            !goHead.includes('無逐模型分項, 而官方月額逐模型獨立:'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true, true, true])
    })

    it('更正之延伸: goQuotaGate.mjs與opencodeGoUsage.mjs檔頭依「逐模型獨立」推得之句子已改(共用額度; quotaGate以單一百分比擋全部ocgo:條目仍保留); 舊句不再出現', function() {
        let r = [
            gate.includes('【用量端點之限制(2026-11-07 Gitea #92補記; 不改行為)】用量端點只回「整把金鑰」之三視窗(rolling／weekly／monthly)百分比, 沒有逐模型分項'),
            gate.includes('2026-12-09依Console Go頁更正: 全部Go模型共用同一組5小時／週／月額度(「All Go models draw on the same limits」'),
            gate.includes('故本層以單一百分比(任一視窗≥門檻)擋該把金鑰之「全部」ocgo:條目'),
            gate.includes('與額度共用相符, 非各模型獨立之額度被誤擋'),
            !gate.includes('而官方各模型月額獨立(見providers.mjs檔頭【OpenCode Go】段之官方月額表)'),
            usage.includes('全部Go模型共用同一組5小時／週／月額度(2026-12-09 Console Go頁'),
            usage.includes('限制(2026-11-07 Gitea #92補記): 端點只回「整把金鑰」之三視窗百分比, 無逐模型分項;'),
            !usage.includes('【三視窗語意(官方Go頁「Usage limits」)】每個模型各有月額(美元, 依方案而異), 5小時視窗＝月額20%、週＝50%、月＝100%。'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('條目註解之月額來源與Go Teams: 條目區共通註解改指Console Go頁、已無Go Teams欄; 各條月額與2026-12-09表一致(2026-12-13 dai1139c移除minimax／qwen／mimo／muse-spark四條後, 仍標月額者為deepseek、glm-5.3-flash; 該四條之月額句隨條目刪除, 其單價與月額改載檔頭紀錄)', function() {
        let r = [
            providersSrc.includes('//「月額」為Console Go頁(2026-12-09 Limits分頁, 見檔頭★官方月額表★)之Go方案(Go Plus另計; 該表已無Go Teams欄)每模型「只用該模型時」之月額(全部Go模型共用同一組額度)'),
            !providersSrc.includes('之Go方案(Go Plus／Go Teams另計)每模型月額'),
            //被移除之minimax條原載「月額$20(本目錄條目中最低…)」「密集使用最先到頂」之句已隨條目刪除(不再有條目註解宣稱「本目錄條目中最低」)
            entrySrc('ocgo:opencode-go/minimax-m3.1-flash') === '' && !providersSrc.includes('月額$20(本目錄條目中最低; 2026-12-09表另有多個未收模型為$15)'),
            !providersSrc.includes('月額$20(最低)'),
            !providersSrc.includes('5小時視窗僅$4(月額之20%), 只用該模型時, 密集使用最先到頂(額度為全部Go模型共用)。'),
        ]
        //各條之月額(註解) ↔ 2026-12-09表之Go月額(自SNAPSHOT_ROWS取, 列名對照: 條目id → 頁面列名)
        let NAMES = {
            'ocgo:opencode-go/deepseek-v4.1-flash': ['DeepSeek V4.1 Flash 1017', '月額$100'],
            'ocgo:opencode-go/glm-5.3-flash': ['GLM-5.3-Flash', '月額$60'],
        }
        for (let [id, [name, note]] of Object.entries(NAMES)) {
            let row = SNAPSHOT_ROWS.find((s) => s.startsWith(`| ${name} | `))
            let moGo = row ? (row.match(/Go: (\$[\d,]+|∞); Go Plus: [^|]+\|$/) || [])[1] : ''
            //金額須完整相符: 「月額$30」不得被「月額$300」湊中(外審B I1), 故其後不可再接數字、千分位逗號或小數點
            let noteRe = new RegExp(note.replace(/[$.]/g, '\\$&') + '(?![\\d,.])')
            r.push([id, noteRe.test(entrySrc(id)), `月額${moGo}` === note])
        }
        assert.strict.deepEqual(r.slice(0, 5), [true, true, true, true, true])
        assert.strict.deepEqual(r.slice(5).map((x) => x.join('|')), Object.entries(NAMES).map(([id]) => `${id}|true|true`))
    })

    it('Claude Haiku 5.5使用端實測(長脈絡實作一次即耗盡5小時窗): 標明使用端實測、非本套件實測、未收為條目; 數字逐項在(183步中181步逾100K、最大607K、$5.90、快取讀取75.4M token、兩把5小時窗$2.89／$3.01)', function() {
        let r = [
            goHead.includes('【Claude Haiku 5.5之使用端實測(使用端實測, 主控2026-12-09; 非本套件實測; 未收為條目)】'),
            goHead.includes('Go之claude-haiku-5-5(Go月額$15)做一次實作類任務(同一工作樹改碼、跑測試): 183步中181步之脈絡逾100K token(最大607K),'),
            goHead.includes('落在逾100K之分級價、以快取讀取為主; opencode估計約$5.90(快取讀取75.4M token約$3.77、輸出含推理約$1.24、快取寫入約$0.89);'),
            goHead.includes('兩把金鑰之5小時窗各於opencode估約$2.89、$3.01時到頂(合計約$5.90; 月額$15之20%＝$3, 相符)'),
            goHead.includes('長脈絡之實作類任務以Haiku跑, 月額$15使一次實作即可耗盡5小時窗; 同題DeepSeek V4.1 Flash一整輪約耗1個月額百分點。'),
        ]
        //未收為條目: ocgo:條目中無haiku
        let goIds = providers.map((p) => p.id).filter((id) => id.startsWith('ocgo:'))
        r.push(goIds.some((id) => /haiku/.test(id)))
        assert.strict.deepEqual(r, [true, true, true, true, true, false])
    })

    it('2026-12-09清單新見hy4-flash／hy4／glm-5.4: 記入檔頭、本輪均不收、hy4-flash待第1042項實測後另議; ocgo:條目現為4條(2026-12-13 dai1139新增subq-savant-1.4-free前為7條; dai1139c移除4條並新增muse-ember-1.1-free後5條; 2026-12-14 dai1148c新增beam-contributor後6條; 2026-12-17 da1295移除muse-ember-1.1-free後5條; 2026-12-24移除subq-savant-1.4-free後4條)且不含此三者', function() {
        let r = [
            goHead.includes('【2026-12-09 Go型錄新見(本輪不收為條目)】主控2026-12-09 13:2x匿名GET Go模型清單端點'),
            goHead.includes('列36個id, 含hy4-flash、hy4、glm-5.4、claude-haiku-5-5(完整清單本輪未重抓, 本套件未連網核對);'),
            goHead.includes('其中glm-5.4為2026-12-02未收清單所無者(Console Go頁表列「GLM-5.4 New」, Go $15／Go Plus $60); hy4、hy4-flash已在2026-12-02未收清單'),
            goHead.includes('hy4-flash待使用端第1042項(排程)之實測後另議; 三者本輪均不收。'),
        ]
        let goIds = providers.map((p) => p.id).filter((id) => id.startsWith('ocgo:'))
        r.push(goIds.length, goIds.some((id) => /hy4|glm-5\.4/.test(id)))
        assert.strict.deepEqual(r, [true, true, true, true, 4, false])
    })

    it('多把金鑰換鑰之副作用警示: 檔頭Go段與README各一句(換金鑰即以完整提示詞重新開始; 會寫檔之任務後一把在已被改過之環境重跑、結果不可用; 此類任務只給一把金鑰, 到頂即停; --session續接未實測); 本輪只補文件', function() {
        let r = [
            goHead.includes('★ 多把金鑰換鑰之副作用〔使用端實測, 2026-12-09; 本輪只補文件, 不加選項、不改遞補行為〕 ★'),
            goHead.includes('ocgo:條目帶多把金鑰時, 換金鑰即以「完整提示詞」重新開始(另起新工作階段, 不續接前一把之工作階段);'),
            goHead.includes('會寫檔或有其他副作用之任務, 前一把中途到頂時, 後一把在「已被前一把改過」之環境重跑, 結果不可用'),
            goHead.includes('此類任務請只給一把金鑰, 到頂即停、由呼叫端處置(使用端已改為可寫入之任務只帶一把金鑰);'),
            goHead.includes('以 `--session` 換金鑰續接同一工作階段是否可行, 未實測。'),
            readme.includes('**金鑰遞補之副作用（2026-12-09，使用端實測）**：條目帶多把金鑰時，換金鑰即以完整提示詞重新開始；**會寫檔或有其他副作用之任務**，前一把中途到頂時，後一把在已被改過之環境重跑，結果不可用；此類任務請只給一把金鑰，到頂即停由呼叫端處置'),
            readme.includes('（以 `--session` 換金鑰續接同一工作階段是否可行未實測；本輪只補文件，遞補行為不變）'),
            readme.includes('換鑰之副作用見〈Options for dispatchAiFallback〉之「金鑰遞補之副作用」：會寫檔之任務只給一把金鑰'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('README Go段: 全部Go模型共用同一組額度(引原文)、方案月費與Go Teams欄、percent換算句、月額欄與2026-12-09表核對、未收清單補Haiku使用端實測與新見id; 舊句已改', function() {
        let r = [
            readme.includes('Go 是 OpenCode Console 的月費訂閱（Go $10／Go Plus $40；Console Go 頁另列 Go Teams $20 每人，但其 Limits 表已無 Go Teams 欄）。**全部 Go 模型共用同一組 5 小時／週／月額度**'),
            readme.includes('（Console Go 頁 2026-12-09 原文「All Go models draw on the same limits」；FAQ：「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits. Each model\'s published limits assume using it exclusively.」）'),
            readme.includes('各模型所列之月額與每 5 小時估計請求數是「只用該模型時」之上限，不是各模型各自獨立之額度'),
            !readme.includes('每個模型各有月額，5 小時視窗＝月額 20%、週＝50%、月＝100%）'),
            readme.includes('「某模型還剩幾次」須自行依官方各模型月額換算（額度為全部 Go 模型共用，各模型所列月額為只用該模型時之上限；混用多個模型時之折算本套件未實測）'),
            readme.includes('月額欄與 Console Go 頁 2026-12-09 之表逐條核對一致'),
            readme.includes('`claude-haiku-5-5` 之使用端實測（使用端實測、非本套件實測；未收為條目）'),
            readme.includes('2026-12-09 清單新見 `glm-5.4`（`hy4`、`hy4-flash` 早在 2026-12-02 之未收清單），本輪均不收'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

})


// 2026-12-09 da1209c(第1044項收尾; 主控裁示1): goQuotaGate.mjs〔Unlimited免費期條目之連坐〕段原稱「免費期模型於到頂金鑰上是否仍可呼叫從未實測」,
//   與providers.mjs檔頭記載之2026-11-30 da762c實證(月視窗到頂之金鑰上, 以quotaGate: false對beam-free簡答1次, 6.9秒成功)不一致。
//   該段改為寫明實證之條件與範圍(只該次、該模型、該視窗), 未實證之條件仍標未實證; 同類之概括句(providers.mjs、README之「到頂金鑰上仍可用」)一併加限定。純註解與README, 零行為變更。
// 規格來源(任務書〈要做〉1): 斷言錨定在目標句本身(帳本R-CONSOLE-1教訓), 並以負向斷言守舊句不再出現。
describe('da1209c(第1044項收尾): goQuotaGate.mjs〔Unlimited免費期條目之連坐〕段與2026-11-30實證對齊', function() {

    cliGuard()

    let gate = readSrc('../src/goQuotaGate.mjs')
    let readme = readSrc('../README.md')

    //連坐段: 自段標題行至下一個「// 【」段標題行之前(不含)
    let section = (() => {
        let lines = gate.split(/\r?\n/)
        let i = lines.findIndex((s) => s.startsWith('// 【Unlimited免費期條目之連坐'))
        if (i < 0) {
            return ''
        }
        let k = i + 1
        while (k < lines.length && !lines[k].startsWith('// 【')) {
            k++
        }
        return lines.slice(i, k).join('\n')
    })()

    it('連坐段可定位, 且仍保留既有首句(整把金鑰被擋、iceman-contributor-free亦被略過)', function() {
        let r = [
            section.length > 0,
            section.includes('被擋的是「整把金鑰」, 故該金鑰因付費模型用量達門檻時, 免費期條目(iceman-contributor-free; 原另有beam-free, 2026-12-02已自內建目錄移除)亦被略過。'),
            section.includes('曾評估「內建之免費期條目不受該金鑰用量門檻約束」而不採'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('2026-11-30實證之條件與範圍寫明: 只該次、該模型(beam-free, 已下架)、該視窗(月視窗到頂, 5小時與週0%)、quotaGate: false簡答1次逾時60秒、6.9秒成功', function() {
        let r = [
            section.includes('2026-11-30 da762c已取得一次實證(只該次、該模型、該視窗)'),
            section.includes('月視窗已到頂(rate-limited, 100%; 5小時、週視窗0%)之一把金鑰上'),
            section.includes('以quotaGate: false對ocgo:opencode-go/beam-free(當時之Unlimited免費期條目, 已於2026-12-02因上游下架自內建目錄移除)簡答1次(逾時60秒), 6.9秒成功。'),
        ]
        assert.strict.deepEqual(r, [true, true, true])
    })

    it('未實證之條件仍標未實證: 5小時／週視窗到頂、現存iceman-contributor-free、是否計入共用額度、多次或長提示', function() {
        let r = [
            section.includes('仍未實證: ①5小時視窗或週視窗到頂時, 免費期模型是否仍可呼叫;'),
            section.includes('②現存之Unlimited免費期條目iceman-contributor-free於到頂金鑰上是否可呼叫(上列實證之對象beam-free已下架);'),
            section.includes('③Unlimited模型是否計入該共用額度;'),
            section.includes('④多次呼叫或長提示是否同樣成功。'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('行為決定不變且理由改寫: 「故行為不改」、逾時風險限定於未實證之視窗與模型、免費池逾時只作條件句、改為待裁示(見R-OCGO-5); 舊句不再出現', function() {
        let r = [
            section.includes('故行為不改: 繞過門檻在未實證之視窗與模型上, 仍可能把「略過一次」換成「整個逾時(預設300秒)」'),
            section.includes('免費池〔Console方案〕到頂時run不結束只到逾時, 免費期模型於到頂金鑰上若亦如此即只到逾時; 上列月視窗之一次實證未出現此情形'),
            section.includes('是否內建「免費期條目免於整把金鑰之門檻」待裁示(須另加條目標記, 並隨免費期結束下架或改標), 見規則帳本R-OCGO-5。'),
            //舊句(整段「缺證據」結論與「待實證」)不再出現; 「缺證據」只作為2026-11-07當時之理由出現
            !section.includes('從未實測'),
            !section.includes('是否仍可呼叫仍未實測'),
            !section.includes('而不採: 缺證據——'),
            section.includes('(2026-11-07當時之理由: 缺證據——'),
            !section.includes('待實證(在用量≥門檻之金鑰上以quotaGate: false對一條免費期條目做一次短逾時呼叫)後再決定是否內建'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

    it('跨檔事實一致: 連坐段、providers.mjs檔頭、README三處對同一次實證記同一數字(6.9秒)與同一日期(2026-11-30), 且providers.mjs之兩處概括句已限定視窗', function() {
        let secSec = (section.match(/(\d+\.\d)秒成功/) || [])[1]
        let hdrSec = (goHead.match(/於月視窗已到頂之key#1以quotaGate:false簡答(\d+\.\d)s成功/) || [])[1]
        let readmeSec = (readme.match(/(\d+\.\d) 秒成功——\*\*免費期模型於到頂金鑰上仍可用/) || [])[1]
        let r = [
            secSec === '6.9',
            hdrSec === secSec,
            readmeSec === secSec,
            goHead.includes('2026-11-30 da762c重驗簡答7.0s, 並於月視窗已到頂之key#1'),
            //第一處概括句(R-OCGO-1實測段): 加限定, 舊式無限定寫法不再出現
            goHead.includes('另以quotaGate:false於到頂之key#1簡答beam-free 1次6.9s成功(月視窗到頂之金鑰上, 該次該模型仍可用; 5小時、週視窗到頂時未測; R-OCGO-5)。'),
            !goHead.includes('6.9s成功(免費期模型於到頂金鑰上仍可用; R-OCGO-5)'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('README第108條⑧之概括句已限定: 僅月視窗到頂之該次實測, 5小時、週視窗到頂時未測; 舊式無限定寫法不再出現', function() {
        let r = [
            readme.includes('6.9 秒成功——**免費期模型於到頂金鑰上仍可用**（僅第 1 把月視窗到頂之該次實測；5 小時、週視窗到頂時未測），而 `quotaGate` 預設會連同略過'),
            !readme.includes('6.9 秒成功——**免費期模型於到頂金鑰上仍可用**，而 `quotaGate` 預設會連同略過'),
        ]
        assert.strict.deepEqual(r, [true, true])
    })

})
