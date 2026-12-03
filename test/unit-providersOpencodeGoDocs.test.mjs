import assert from 'assert'
import fs from 'fs'
import { fileURLToPath } from 'url'
import providers from '../src/providers.mjs'
import netGuard from './tools/netGuardForTest.mjs'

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
    let j = providersSrc.indexOf('id: \'', i + 10)
    return providersSrc.slice(i, j < 0 ? undefined : j)
}

//註記: 本機實測了什麼(以「〔本機實測〕」與「本機未實測」標示); 依任務書〈必要之測試〉實呼金絲雀之範圍
//anchor: 本機實測之「證據句」(標記須緊接實測結果, 不只是條目內任一處出現〔本機實測〕字樣)
let LOCAL = {
    //(2026-12-02 dai807: ocgo:opencode-go/beam-free已因上游下架移除, 不再列於此; 「已移除」之守門見unit-providersBeamFreeRemoved)
    'ocgo:opencode-go/iceman-contributor-free': { local: true, proposer: true, anchor: '〔本機實測〕(opencode 1.19.5、OC_READONLY): 簡答6.5s、推理題8.0s答對(54)' }, //proposer: 隱私開關未開之錯誤字樣為提出端自述
    'ocgo:opencode-go/glm-5.3-flash': { local: true, proposer: true, anchor: '〔本機實測〕本條為本輪唯一一次付費簡答(variant high、OC_READONLY): 36.7s成功' },
    //2026-11-30 da762c: 主控提供已訂閱之金鑰, 8條全數重驗; 原「本機未實測」之5條改為〔本機實測〕(deepseek成交、其餘4條失敗而標「能否成功未證」), 另新增hungerg-free、hy4-flash-free
    'ocgo:opencode-go/deepseek-v4.1-flash': { local: true, proposer: true, anchor: '〔本機實測〕(2026-11-30 da762c, opencode 1.19.6、variant high、OC_READONLY、經resolveProviders＋dispatchAiFallback、key#2〔key#1被quotaGate略過〕; 皆於離峰): 簡答6.1s(回OK)、' },
    'ocgo:opencode-go/minimax-m3.1-flash': { local: true, proposer: true, anchor: '〔本機實測〕(2026-11-30 da762c, key#2): 簡答1次失敗(5.4s, Exit code 1)' },
    'ocgo:opencode-go/qwen3.8-flash': { local: true, proposer: true, anchor: '〔本機實測〕(2026-11-30 da762c, key#2): 簡答1次失敗(4.8s, Exit code 1)' },
    'ocgo:opencode-go/mimo-v2.6-flash': { local: true, proposer: true, anchor: '〔本機實測〕(2026-11-30 da762c, key#2): 簡答1次失敗(4.3s, Exit code 1)' },
    'ocgo:opencode-go/muse-spark-1.3-contributor': { local: true, proposer: true, anchor: '〔本機實測〕(2026-11-30 da762c, key#2): 簡答1次失敗(4.3s, Exit code 1)' },
    //(2026-11-30 da762c另新增之hungerg-free、hy4-flash-free已於2026-12-01 dai799因上游下架移除, 不再列於此; 「已移除」之守門見unit-providersOpencodeGoNewFree)
}

//實測失敗之既有4條: 註解須寫明錯誤類別(Model access is disabled)、「能否成功未證」與「條目保留待裁示」, 不得寫成已驗證
let FAILED = ['ocgo:opencode-go/minimax-m3.1-flash', 'ocgo:opencode-go/qwen3.8-flash', 'ocgo:opencode-go/mimo-v2.6-flash', 'ocgo:opencode-go/muse-spark-1.3-contributor']


describe('providers.mjs檔頭【OpenCode Go】段', function() {

    it('標題在、官方權威來源為Go頁與其佐證頁(含當日日期)、並標明models.dev之opencode-go', function() {
        let r = [
            goHead.includes('【OpenCode Go(月費訂閱) 接入方式——動 ocgo:條目前必讀】(2026-11-03 da65, Gitea #65'),
            goHead.includes('https://opencode.ai/v2/docs/console/go/        ← 【主】方案、模型表、各模型月額、額度比例、隱私前提、端點、Extra Usage'),
            goHead.includes('https://opencode.ai/inference/go/v1/models     ← Go公開型錄(匿名可查; 2026-11-03當日28個、2026-11-07複查30個、2026-11-10複查30個、2026-11-30複查37個、2026-12-01複查35個、2026-12-02複查35個〔漂移見【條目與收錄】段之漂移紀錄〕;'),
            goHead.includes('https://models.dev/api.json 之 opencode-go'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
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

    it('用量端點標明為實測所得、非官方承諾; 遞補層以quotaGate於用量≥95%時略過(到頂前即停, 不倚賴Go到頂時run之行為; 到頂行為已於2026-11-16由使用端實測, 見dispatchOpencode【OpenCode Go】段; 2026-11-04 Gitea #67)', function() {
        //2026-11-16(wda158, Gitea #158): 原斷言「該行為仍未查明」已由使用端實例取代, 改守新敘述並斷言舊句不再出現
        let r = [
            goHead.includes('三視窗之查詢端點「官方文件未載」, 為實測所得、非官方承諾: GET https://opencode.ai/inference/go/v1/usage'),
            goHead.includes('遞補層(dispatchAiFallback)另於選到Go條目之某把金鑰前以quotaGate(src/goQuotaGate.mjs, 2026-11-04 Gitea #67)查該金鑰之三視窗用量'),
            goHead.includes('不倚賴Go到頂時 `opencode run` 之行為(該行為於2026-11-16由使用端實測: 週視窗到頂後run同樣不結束'),
            !goHead.includes('該行為仍未查明'),
            !goHead.includes('遞補層(dispatchAiFallback)不查用量、不依用量冷卻'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('隱私前提: 預設擋train-on-data與地區、DeepSeek須Global、Muse／Iceman須開關; iceman／muse訓練Yes; 附兩句原文字樣', function() {
        let r = [
            goHead.includes('★ 隱私前提〔官方Go頁〈Enable restricted models〉〈Privacy〉'),
            goHead.includes('DeepSeek V4.1 Flash／V4 Pro: Regions須選Global, 否則「This Go model requires Global regions. Select Global in your workspace\'s Privacy settings to use it.」〔提出端〕'),
            goHead.includes('Allow paid endpoints that train on request data」, 否則'),
            goHead.includes('This Go model trains on request data. Allow paid endpoints that train on request data in your workspace\'s Privacy settings to use it.'),
            goHead.includes('iceman、muse＝訓練Yes且非零保留(敏感內容勿走'),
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

    it('收錄範圍: 7條(2026-12-02 dai807起; 2026-12-01 dai799至該日為8條, 2026-11-30 da762c至該日為10條)與未收之28個及理由(本機不得多次發付費請求、決策與嵌入類非文字生成; 依R-OCFREE-2「實測不到者不收」)', function() {
        let r = [
            goHead.includes('ocgo:共7條, 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、minimax-m3.1-flash'),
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

    for (let id of Object.keys(LOCAL)) {
        it(`${id}: 載明〔CLI型錄〕欄位與官方隱私／單價; 實測狀態標示與事實相符`, function() {
            let s = entrySrc(id)
            let want = LOCAL[id]
            let r = [
                s !== '',
                s.includes('〔CLI型錄〕'),
                s.includes('〔本機實測〕') === want.local,
                s.includes('〔提出端〕') === want.proposer,
                want.local ? !s.includes('本機未實測') : s.includes('本機未實測'),
                /官方: |官方Privacy: /.test(s),
                want.local ? s.includes(want.anchor) : true,
            ]
            assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
        })
    }

    it('實測失敗之既有4條(2026-11-30 da762c): 註解載明錯誤字樣「Model access is disabled. Change model access at https://opencode.ai/console/<工作區>/go.」、能否成功未證、條目保留待裁示; 欄位未改(仍在目錄)', function() {
        let r = FAILED.map((id) => {
            let s = entrySrc(id)
            return [s.includes('「AI_APICallError: Model access is disabled. Change model access at https://opencode.ai/console/<工作區>/go.」'), s.includes('能否成功未證, 條目保留待裁示'), providers.some((p) => p.id === id)]
        })
        assert.strict.deepEqual(r, FAILED.map(() => [true, true, true]))
    })

    it('隱私前提逐條載明: deepseek須Global、iceman與muse為訓練資料(敏感勿走)並須開關(beam-free已於2026-12-02移除, 其限地區與保留30天之記載見檔頭隱私段之歷史句)', function() {
        let r = [
            entrySrc('ocgo:opencode-go/deepseek-v4.1-flash').includes('須先於工作區Settings›Privacy›Regions選Global'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('【訓練資料】官方Privacy'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('工作區須開「Allow paid endpoints that train on request data」'),
            entrySrc('ocgo:opencode-go/muse-spark-1.3-contributor').includes('【訓練資料】官方Privacy'),
            entrySrc('ocgo:opencode-go/muse-spark-1.3-contributor').includes('工作區須開「Allow paid endpoints that train on request data」'),
            entrySrc('ocgo:opencode-go/beam-free') === '' && goHead.includes('beam-free〔已於2026-12-02自目錄移除, 此為當時記載〕＝不訓練、保留30天'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('qwen3.8-flash註解載明無high檔而取xhigh、偏離「一律high」並待裁示; iceman註解載明脈絡實測上限(262139、輸入約23萬)', function() {
        let r = [
            entrySrc('ocgo:opencode-go/qwen3.8-flash').includes('僅low/medium/xhigh、無high, 故取不低於high之最高檔xhigh'),
            entrySrc('ocgo:opencode-go/qwen3.8-flash').includes('待使用者裁示'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('伺服器上限262139'),
            entrySrc('ocgo:opencode-go/iceman-contributor-free').includes('輸入實際上限約23萬token'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true])
    })

    it('glm-5.3-flash註解不把「用量計入」寫成已證明(+1%無法歸因於這1次簡答)', function() {
        let s = entrySrc('ocgo:opencode-go/glm-5.3-flash')
        assert.strict.deepEqual([s.includes('無法歸因於這1次'), s.includes('「用量計入」未能由此證明')], [true, true])
    })

    it('目錄條目數與README／resolveProviders註解之39一致(2026-11-10 da405: 38 → 37; 2026-11-13 da-hy Gitea #137新增agy Hydrogen: 37 → 38; 2026-11-18 wda530下架oc:opencode/glm-5.3-flash-free: 38 → 37; 2026-11-21 dl583移除poolside兩條目: 37 → 35; 2026-11-24 tdai3新增oc:opencode/hy4-flash-free: 35 → 36; 2026-11-30 da762新增oc:opencode/iceman-free與seaglass-alpha-free: 36 → 38; 同日da762b新增codex:gpt-6.2-sol與agy Neon、Carbon: 38 → 41; 同日da762c新增ocgo:opencode-go/hungerg-free與hy4-flash-free: 41 → 43; 2026-12-01 dai799因上游下架移除該兩條: 43 → 41; 2026-12-02 dai807兩條beam-free因上游下架移除: 41 → 39; 其中ocgo:為7條)', function() {
        let n = providers.length
        let readme = readSrc('../README.md')
        let rp = readSrc('../src/resolveProviders.mjs')
        let r = [
            n,
            readme.includes('量級感受：內建providers 39條全上陣時（含需設 `OPENCODE_GO_KEYS` 才會上陣之 7 條 Go 條目；未設者為 32 條），一個名額最壞39×300s＝195min（32 條時160min）；3階段RolePipeline最壞約9.8小時（32 條時約8.0小時'),
            rp.includes('// => 39 []') && rp.includes('內建條目共39條〔含7條OpenCode Go之ocgo:'),
        ]
        assert.strict.deepEqual(r, [39, true, true])
    })

})


describe('dispatchOpencode.mjs檔頭【OpenCode Go】段', function() {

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
            sec.includes('iceman與muse會以提示詞訓練模型, 敏感內容勿走'),
            sec.includes('Go額度到頂(週視窗100%)時run同樣不結束、不重試、不再輸出'),
            sec.includes('OpenCode Go usage limit reached'),
            sec.includes('回errorType \'quota\'、failureKind \'no-credit\', 另帶limitScope \'key\''),
            sec.includes('未查明'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, false])
    })

})


describe('opencodeGoUsage.mjs檔頭與README', function() {

    it('檔頭標明端點「不在官方文件內」、為實測所得非官方承諾, 並記上游PR與形狀曾變', function() {
        let src = readSrc('../src/opencodeGoUsage.mjs')
        let r = [
            src.includes('這個端點「不在官方文件內」'),
            src.includes('端點為實測所得, 非官方承諾, 形狀可能無預警改變'),
            src.includes('anomalyco/opencode之PR #16513'),
            src.includes('nextResetAt   「被限視窗全部解除」之最早時刻(ISO字串): 取被限視窗之 resetsAt 的**最晚者**'),
            src.includes('判讀: 用 available, 不要用 !limited'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

    it('README: 函數表列opencodeGoUsage並標明端點不在官方文件; 行為變更第62條; Go用法段含ocgo:與OPENCODE_GO_KEYS', function() {
        let readme = readSrc('../README.md')
        let r = [
            readme.includes('| `opencodeGoUsage({ key, baseURL, timeoutMs })` |'),
            readme.includes('**The endpoint is not in the official docs — it is observed behaviour (2026-11-03), not a promise.**'),
            readme.includes('62. 內建 providers 新增 **8 條 OpenCode Go 之 CLI 類條目**'),
            readme.includes('**OpenCode Go（月費訂閱）：7 條 `ocgo:` 條目與用量查詢 `opencodeGoUsage`（2026-11-03 起，Gitea #65；2026-11-07 曾增 1 條限時免費條目，2026-11-10 因上游下架移除，見行為變更第 71 條；2026-11-30 曾新增 2 條限時免費條目〔第 106 條〕，2026-12-01 因上游下架移除，見行為變更第 109 條；原首條 `beam-free` 於 2026-12-02 因上游下架移除，見行為變更第 110 條）**'), //2026-11-30 da762c: 8 → 10; 2026-12-01 dai799: 10 → 8; 2026-12-02 dai807: 8 → 7
            readme.includes('//.env: OPENCODE_GO_KEYS=oc_sk_xxxx（只放「已訂閱 Go」之工作區金鑰'),
            readme.includes('**沒有 REST 類 Go 條目**'),
            readme.includes('**遞補層預設於用量 ≥95% 時略過該把金鑰（`quotaGate`，2026-11-04 起，Gitea #67；取代原「遞補層不接用量」）**'),
            !readme.includes('- **遞補層不接用量**：'),
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true, true])
    })

})


// 2026-11-07 Gitea #92(主控任務20261107120446之ke339)文字守門: 型錄漂移紀錄、未收清單、官方月額表、用量端點限制、免費額度逐模型計
// 規格來源(任務書〈主控已定〉1、3、4、5): 斷言一律錨定在「目標句」本身。
describe('Gitea #92: Go型錄漂移紀錄、官方月額表、用量端點限制、免費額度逐模型計', function() {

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
            readme.includes('其餘 28 個 Go 模型（2026-12-02 型錄；'), //2026-11-30 da762c: 22 → 27(型錄37＝已收10＋未收27); 2026-12-01 dai799: 型錄35＝已收8＋未收27; 2026-12-02 dai807: 型錄35＝已收7＋未收28(新見beam-contributor)
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true, true])
    })

    it('Unlimited免費期模型清單(檔頭、goQuotaGate.mjs兩處、②截斷偵測句)已不含已下架者, 只剩iceman-contributor-free(beam-free於2026-12-02下架, 以括號歷史句記)', function() {
        let gate = readSrc('../src/goQuotaGate.mjs')
        let r = [
            goHead.includes('Unlimited之免費期模型(iceman-contributor-free)不計額度,'),
            goHead.includes('免費期模型(beam-free〔已於2026-12-02移除〕、iceman)做滿簡答／推理／read／寫檔金絲雀'),
            gate.includes('也無法讓Unlimited之免費期模型(iceman-contributor-free; 原另有beam-free, 2026-12-02因上游下架自內建目錄移除)免於被一併略過。'),
            gate.includes('免費期條目(iceman-contributor-free; 原另有beam-free, 2026-12-02已自內建目錄移除)亦被略過。'),
            !gate.includes('crouton'),
            head.includes('②7條ocgo:條目帶detectTruncation: true'), //2026-11-30 da762c: 8 → 10; 2026-12-01 dai799: 10 → 8; 2026-12-02 dai807: 8 → 7
        ]
        assert.strict.deepEqual(r, [true, true, true, true, true, true])
    })

    it('官方月額表: 標明未實測、依官方表、抄錄日期; 列各模型Go／Go Plus／Go Teams月額與Unlimited三者; 其餘付費模型維持「實測不到者不收」', function() {
        let r = [
            goHead.includes('★ 官方月額表〔官方Go頁〈Usage limits〉, 2026-11-07本機匿名GET抄錄; 未實測, 依官方表;'),
            goHead.includes('GLM-5.3-Flash 60／180／65、GLM-5.3 15／120／20、GLM-5.2 60／180／65'),
            goHead.includes('Beam Free／Iceman Contributor Free 皆Unlimited(限時免費; 2026-11-10複查官方頁另列LongCat 2.5 Free亦Unlimited〔限時、Regions須選Global〕, 未收)'),
            !goHead.includes('Crouton Alpha Free'),
            goHead.includes('Hy4 60／240／65、Hy4 preview 30／120／35、Hy3 60／240／65'),
            goHead.includes('Gemini 4 Argon 30／120／35(50%折扣至2026-11-30)'),
            goHead.includes('其餘付費Go模型維持R-OCFREE-2「實測不到者不收」, 本機不對付費模型多次發請求;'),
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
