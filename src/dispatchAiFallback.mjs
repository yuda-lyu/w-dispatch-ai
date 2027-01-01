import get from 'lodash-es/get.js'
import omit from 'lodash-es/omit.js'
import { omitOwn, mergeOwn } from './ownObj.mjs'
import fixPaths from './fixPaths.mjs'
import { cwdNow } from './toAbsPath.mjs'
import shaTag from './shaTag.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isnbr from 'wsemi/src/isnbr.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import dispatchAi from './dispatchAi.mjs'
import { KIND_CLI } from './cliSpawnGate.mjs'
import { envKeyOf } from './envOf.mjs'
import { resolveQuotaGate, isGoEntry, checkGoQuota, resolveGoKeyOrder, monthlyResetMsOf, orderGoKeys, orderWaitMsOf } from './goQuotaGate.mjs'
import { resolveSubQuotaGate, subGateDecide, learnQuotaFromFailure } from './subQuotaGate.mjs'
import getErrorResult from './getErrorResult.mjs'
import castTimerMs from './castTimerMs.mjs'
import readTimerMs from './readTimerMs.mjs'
import castBudgetMs from './castBudgetMs.mjs'
import dfTimeoutMs from './dfTimeoutMs.mjs'
import { BODY_NOT_JSON } from './describeNonJsonBody.mjs'
import { BODY_TOO_LARGE } from './readBodyCapped.mjs'
import { callHookSync, awaitUserFn, readCallerObj, probeReadable, asText, REASON_UNREADABLE } from './callUserFn.mjs'
import { readKey, readKeys, KEY_KINDS } from './readKeyOpt.mjs'
import readOwnOpt, { quietReader } from './readOwnOpt.mjs'
import { checkSafeOpts } from './readSafeOpt.mjs'
import { baseErrorOf } from './failureDiag.mjs'
import { failReasonOf, isTimeoutFail } from './failReason.mjs'
import { coolCfgOf, readCoolMaxMs, normRec, isCoolingRec, sweepCooling, applyCool, incStreak, resetStreak } from './cooling.mjs'
import { isTimeoutLike } from './attemptDeadline.mjs'


// dispatchAiFallback.mjs — 多供應商自動遞補層
//
// 【兩層策略】群組之間依providers宣告順序(優先序), 群組之內(keys多把)以游標輪替(額度均攤)。
//
// 【失敗分流】只分兩路:
//   與金鑰無關之失敗(TIMEOUT/子進程未能啟動(errorType spawn)/參數或設定檢核失敗(errorType params, 含未知kind)/
//   CLI參數錯誤(離開碼2)/驗證失敗/截斷/工具不支援/本體非JSON/模型拒答(errorType refusal, api-anthropic)) → 整組跳過——
//   同組各金鑰共用同一exe、cwd、旗標與model, 換金鑰必然再敗一次, 純屬空耗;
//   子進程未能啟動與參數檢核失敗改依errorType判定(2026-10-14起; 此前只認error含ENOENT與未知kind字樣,
//   致非有效執行檔UNKNOWN/EFTYPE、權限EPERM、命令列過長ENAMETOOLONG、參數含空字元、REST條目缺baseURL/model逐把空耗);
//   本體非JSON(REST之HTTP 200但無法解析, 見describeNonJsonBody.mjs)屬傳輸或閘道狀態, 2026-09-24依安裝方實例納入
//   (換第二把金鑰只是以剩餘預算重打至逾時); 「JSON缺欄位」不在此列, 仍換金鑰(部分閘道以200回帳號層級錯誤);
//   截斷(結果之truncated為true, REST文字類可判, 見checkTruncation.mjs; 2026-11-04起CLI類之opencode在detectTruncation為true時亦可判, 見dispatchOpencode.mjs檔頭【截斷偵測】)與工具不支援(TOOL_CALLS_UNSUPPORTED)
//   皆屬模型對同一請求之產出性質, 2026-09-24起納入(前者由複審指出同模型換金鑰再截斷一次;
//   後者之既有測試標題即寫「不逐把空耗」而斷言卻為逐把換金鑰, 一併更正);
//   REST之status=failed(服務回錯)不屬截斷, 維持換金鑰;
//   其餘失敗(含額度上限/金鑰無效/服務回錯等一切未分類者) → 換組內下一把, 不記憶、不停用。
//   不可把正確性建立在「錯誤分類器必須窮盡」之上——實測各家額度/金鑰錯誤訊息
//   含中文(无效的令牌)與無特徵字串(UnknownError), 正則涵蓋不了; 而額度視窗有5小時滾動、
//   逐小時、逐日等多種形態, 「命中即停用到當日結束」會把已復活的金鑰冰到隔天。
//   故跨次執行不設停用清單: 額度恢復的偵測就是「下次再打一次」, 代價僅一次快速失敗。
//
// 【failureKind處置(2026-10-25 dispatch-run01)】api-anthropic與claude帶key之失敗結果帶failureKind細分類(判準與依據見failureKind.mjs檔頭), 本層依它處置,
//   其餘kind與無failureKind之結果維持上述既有分流(完全不變)。Anthropic的「沒額度」與「脈絡過長」若都只當一般失敗而換金鑰, 前者會把所有金鑰輪過一遍並被誤判為額度用盡,
//   後者換金鑰結果必然相同, 故分開處置:
//     no-credit         該把金鑰記為沒額度→換組內下一把; 本次呼叫內其餘「同為Anthropic官方端點之條目」(claude-api:與anthropic:共用同一組ANTHROPIC_KEYS與同一額度池)遇該把金鑰
//                       直接略過(事件skip-key, 不再送請求); 組內每一把皆沒額度才標quotaExhausted(組盡事件與最終結果), 該供應商額度用盡。
//                       cooldownMs>0時另以「金鑰指紋(sha256前16碼, 不存金鑰本體)」記入store之keyCooling: 之後的呼叫中該把降序至組內最後(只降序不移除, 仍會被嘗試以偵測恢復),
//                       整組皆沒額度者並比照條目冷卻降至鏈尾。未啟用冷卻時不跨呼叫記憶(同「跨次不設停用清單」原則)。
//                       「官方端點」範圍(isOfficialAnthropicEntry): api-anthropic未自訂baseURL(顯式官方網址視同官方); claude未自訂crossCheckBaseURL且條目env／process.env之ANTHROPIC_BASE_URL未導向官方以外
//                       (env內該鍵只以屬性描述子判讀、不執行getter; settings.json之env區塊另設者看不到＝已知限制)。「keys[]即實際認證」(keysAreActualAuth): api-anthropic之headers覆寫x-api-key／authorization者不可信——
//                       其失敗與keys[]無關，不累計quotaExhausted、不共享略過、不記金鑰冷卻。略過時最終結果為合成之失敗結果(不掛他家轉接器之stdout／stderr／code／pid, skippedFrom標明證據來源)
//     context-too-long  脈絡過長: 立即結束整個呼叫(不換金鑰、不試後續條目——後續條目的脈絡上限未知, 且同請求換金鑰必然相同), 回error 'CONTEXT_TOO_LONG: …';
//                       是否改試脈絡更大之條目由呼叫端決定(另以脈絡更大之providers再呼叫)
//                       **出自opencode條目者例外(2027-01-01, 回饋 #189; 帳本R-OCCONTEXT-1)**: opencode之各條目為不同供應商之不同模型, 脈絡上限各不相同,
//                       故只跳過該條目(同一條目不換金鑰; outcome與事件皆為'skip-group', 帶failureKind與failureDetail)並續試後續條目; 冷卻與連敗之規則不變(同其他'exec'失敗)。
//                       失敗結果另帶contextTooLong(本次因此跳過之條目id陣列, 僅有時才有); 最後一筆失敗即為此類者, error另以'CONTEXT_TOO_LONG: '開頭
//     rate-limit        限流: 既有規則(換下一把; cooldownMs>0時條目冷卻——內建觸發除429與TIMEOUT外新增failureKind為rate-limit者, 令CLI類限流亦不需coolDetect)
//     overloaded        過載: 既有規則(換下一把; 不冷卻)
//     key-invalid / no-permission  金鑰無效或無權限: 換下一把, 不冷卻(只影響該把, 不牽連他把)
//     network           網路(連不上、逾時): 不換金鑰、整組跳過(已依maxRetries於轉接器內重試過), 不判額度
//     env-error         呼叫方式或環境錯誤(CLI稱沒額度但同金鑰REST成功): 不換金鑰、整組跳過、不判額度; 最終error為'ENV_ERROR: …'
//     other             既有規則
//   coolDetect與內建觸發之優先序: 內建(429、TIMEOUT、failureKind為rate-limit)先判, 未命中才呼叫coolDetect; 兩者為「或」(疊加)——coolDetect只能增加觸發, 不能否決內建觸發;
//   no-credit之金鑰冷卻與條目冷卻不經coolDetect。
//
// 【轉接器回報之額度用盡(2026-11-15 wda156, Gitea #156; 帳本R-OCLIMIT-1)】dispatchOpencode於主要請求之免費池用盡(`Free usage limit reached`)時即樹狀終止子行程並回
//   errorType 'quota'、failureKind 'no-credit'(免費層429則為failureKind 'rate-limit', 走上列既有之限流冷卻)。本層處置:
//   不論有無金鑰(免費池用盡與金鑰無關: providers.mjs檔頭診斷段①載匿名與兩把金鑰皆回同錯; 外審terra #7):
//     ①內建冷卻觸發新增reason 'quota'(固定視窗cooldownMs, 不動n; 先於coolDetect判定, 亦先於逾時字樣——終止失敗而等到逾時者〔error以TIMEOUT開頭、errorType仍為quota〕
//       仍以quota之固定視窗冷卻; cooldownMs>0且明給id時; 該條目已在他原因之有效視窗內者依R-COOL-2只更新at〔視窗內重申, renewed:true〕);
//     ②整組跳過(skip-group): 改派下一條目, 不試組內其他金鑰; ③不計持久連敗(同整組沒額度); ④不判為封頂逾時budget-cut(原因已知);
//     ⑤不標quotaExhausted(該欄位仍專指「組內每一把金鑰皆實際確認沒額度」, 此處未逐把確認)。
//   用量門檻之略過(quota-skip, Go與訂閱類)為不送請求之合成結果, 不經此處, 語意不變。
//   例外——訂閱(opencode-go)到頂(2026-11-16 wda158, Gitea #158; 帳本R-OCLIMIT-2): 結果帶limitScope 'key'(額度綁該金鑰所屬之訂閱, 與免費池用盡「與金鑰無關」不同)且條目有金鑰(keys[]即實際認證)者,
//   走上段failureKind 'no-credit'之既有路徑「該把沒額度 → 換組內下一把」(事件next-key、tried outcome 'next-key'), 不整組跳過、不單獨寫條目冷卻、不用adapterQuota之連敗排除:
//     ①該把併入noCreditIdx, 組內每一把皆到頂(或本次呼叫內已被quotaGate略過)才為quotaExhausted——組盡事件帶quotaExhausted:true(by 'all-keys')、cooldownMs>0且明給id時以reason 'quota'寫條目冷卻
//       (同既有整組沒額度之寫法coolNow(id, 'quota'): 固定視窗、不動n; 該條目已在他原因〔如timeout〕之有效視窗內者依R-COOL-2只更新at、reason與n不變; scope 'entry'之cooled事件)、
//       最終error為QUOTA_EXHAUSTED: …、結果帶quotaExhausted清單, 與整組沒額度之處置同既有;
//     ②每次嘗試不單獨寫條目冷卻(他把可能成交, 同no-credit之既有語意), 不經coolDetect(同no-credit); 組內部分到頂而他把另有一般失敗者(未達整組沒額度), 依既有no-credit之處置計入連敗;
//       此判定(isKeyQuota)先於isKeyIndependentFail: 該結果由錯誤列確認為該把訂閱之額度, 即使error因樹狀終止失敗而等到逾時(TIMEOUT開頭)或帶截斷旗標, 仍換下一把
//       (他把為不同訂閱, 非「同服務卡住」或「換鑰結果必然相同」), 不當逾時冷卻;
//       另須條目給了provider(金鑰只在key與provider皆有效時才注入; 未給者各把金鑰沿用同一份登入態, 換鑰無意義, 維持整組跳過);
//     ③不做金鑰層級之跨條目共享略過(deadKeys／skip-key)與金鑰冷卻(keyCooling): 兩者之範圍限Anthropic官方端點(scoped), 且Go金鑰到頂時是否令其他ocgo條目之模型亦不可用無實證(goQuotaGate.mjs檔頭);
//       跨呼叫之略過仍由quotaGate(預設開, 查用量端點; 用量端點於到頂之同一秒即回limited, 但有cacheMs〔預設60秒〕快取且查詢失敗一律不擋〔fail-open〕, 故中途到頂後快取期內仍可能再派該把一次)負責。
//   無金鑰條目(nk=0, 如登入態)、金鑰身分不可信或條目未給provider者之limitScope 'key'結果, 以及免費池用盡(無limitScope), 維持上列①～⑤之整組跳過。
//
// 【跨次記憶只有游標】成功後游標推進至下一把, 令額度在同組多把金鑰間自動均攤;
//   死金鑰的代價也被游標攤平——這輪從key1敗轉key2成功後游標停在key3, 下輪不會先碰key1。
//
// 【供應商冷卻(選用, cooldownMs>0啟用, 預設關閉)】多階段工作流的每一階段都會從鏈首
//   重新探測同一家已失效的供應商——限流時每階段各踩一輪429、卡死時各燒一次完整逾時
//   (使用端實測: 一次107秒的多階段請求中72秒耗在重複踩同一組429, 啟用冷卻後降至15秒)。
//   設計與「金鑰停用清單」(已否決)的關鍵差異: 以「條目」為單位、短視窗、且「只降序不移除」
//   ——冷卻中的條目移到鏈尾而非移除, 前面全敗時照樣會被嘗試, 故不存在把已恢復服務冰住的問題;
//   任一次成功立即解除。內建觸發限於限流(HTTP 429, 僅REST類api-*可靠偵測; CLI類之
//   限流埋在stderr文字中, 各家字樣不同且隨版本漂移, 本套件不維護簽章表)與逾時(TIMEOUT開頭,
//   各kind皆可)兩類——其餘失敗已有換金鑰換家機制處理, 納入反而誤傷。
//   CLI類限流之偵測採依賴注入: 呼叫端於實測中觀察到穩定字樣時, 以coolDetect(r)=>Boolean
//   自行判定(收到完整失敗結果含stderr), 命中即視同冷卻觸發——簽章表由觀察到字樣的呼叫端
//   維護, 漏判僅退回現狀(每階段重探一次), 誤判也只是降尾非移除, 兩邊代價都有上限。
//   狀態存於state.cooling, 與cursors同走store持久化。
//   (2026-11-11 da402／di402, Gitea #130; 帳本R-COOL-2)紀錄改為{ at, n, reason }且加長: 有效視窗＝min(cooldownMs × cooldownGrowth^(n−1), cooldownMaxMs)
//   (reason為'quota'〔整組沒額度〕或'budget'〔鏈首被封頂〕者恆為cooldownMs、不動n); n只在視窗外之觸發+1、每次呼叫每條目至多+1, 視窗內只更新at;
//   讀到過期不刪(保留n), 久未觸發者(現在−at ≥ 有效視窗＋cooldownMaxMs)與畸形紀錄於重排前掃整表清除; 成交刪紀錄。cooldownGrowth預設1(視窗恆為cooldownMs, 排序同修前)、
//   cooldownMaxMs預設24小時, 給了而無效即回params(2026-12-22排程第1467項; 它決定紀錄之清除時機, 見cooling.mjs檔頭)。cooled事件每次呼叫每條目至多一則, 帶本次有效視窗cooldownMs、n與reason('timeout'／'rate-limit'／'detect'／'quota'／'budget'／'streak'),
//   另帶布林renewed(2026-11-11 排程第421項): 寫入前該條目已在有效視窗內＝視窗內之重申(只更新at, n與reason不變)為true, 新建或視窗外之新觸發為false, 令只觀察之呼叫端不必自記事件即可分辨(條目層事件; scope 'key'之金鑰冷卻無此欄; 整組沒額度之事件於冷卻紀錄寫不進時同n不帶此欄)。
//   寫法之單一來源為cooling.mjs(另匯出coolEntry／coolingOf／streakOf供呼叫端以同一規則寫讀); 金鑰層冷卻keyCooling不在此列, 維持固定視窗。
//
// 【持久連敗與環境歸因(2026-11-11 da402／di402; 帳本R-COOL-3)】coolAfterFails(正整數, 僅cooldownMs>0時有效)啟用時, 組盡(本組未成交而試完)且實際送出之嘗試數>0、
//   各次errorType不全為'params'、非整組沒額度(含訂閱額度用盡且已記入額度帳者, 2026-12-22排程第1467項)者, 該條目之持久連敗(store之failStreak[id] = { k, at })+1, 成交刪除; 達門檻即以reason 'streak'觸發冷卻
//   (cooled事件另帶streak、errorType〔本組最後一個計入之型別〕、keys、attempted), 觸發後不歸零(其後每次再敗皆重申); 同一次呼叫已有內建觸發之cooled者只累計不再發。
//   連敗存於store, 每輪一個新行程之呼叫端亦能累計(修前之連敗計數在呼叫端行程記憶體, 每輪歸零)。
//   envDown(呼叫端提供之async () => Boolean, 如本機斷網): 整鏈皆敗且有實際嘗試時於回傳前詢問一次(等待上限5秒, 不以剩餘預算封頂——整鏈結束時剩餘預算常 ≈ 0, 封頂則呼叫端之真實探測來不及回覆; 拋錯、reject、逾時、非true皆視為否),
//   為真即本次呼叫所做之n遞增與連敗遞增不落定(冷卻時間戳保留; 斷網時各條目同受、順序不變), 結果帶envDown: true——本機斷網只有呼叫端知道, 不得歸為條目故障並跨輪保留。
//   還原以「減去本次之增量」為之(n−1、k−本次遞增數; 本次寫入之reason仍為現值時還原為寫入前之reason), 紀錄已被並行之他呼叫刪除(成交)者不復活。
//
// 【封頂逾時budget-cut(2026-11-11 da402／di402; 帳本R-COOL-1)】有期限(budgetMs)時, 本層對每次嘗試以內部鍵attemptHints傳{ deadlineAt, minAttemptMs, entryTimeoutMs }給轉接器
//   (CLI經runExecCli、REST四家; 見attemptDeadline.mjs), 由封頂發生處於最後一次逾時標記cutByDeadline與appliedTimeoutMs(該次逾時由本層期限決定、非呼叫端自給之
//   spawnGate.deadlineAt所致、且同一嘗試內先前之重試未以足額逾時)。嘗試以逾時結束(含驗證等待逾時)且①剩餘 < minAttemptMs(整鏈確已用盡)、②有標記、
//   ③差額(條目逾時 − 實給逾時) ≥ minAttemptMs 時判為budget-cut: 屬呼叫端之時間, 非條目之故障——不寫冷卻、不動n與連敗、不發skip-group／group-exhausted,
//   tried記outcome 'budget-cut'(保留error、errorType、durationMs, 另記appliedTimeoutMs、entryTimeoutMs), 發事件budget-cut, 回{ error: 'budget exhausted', errorType: 'budget' }。
//   鏈首例外: 被封頂者為本次第一個實際嘗試(呼叫端之預算在結構上容不下鏈首之逾時)時, 以reason 'budget'降序一個固定視窗(不動n與連敗、不發組盡), 否則遞補永遠輪不到;
//   後段被封頂者不降序。邊界政策: 差額 < minAttemptMs 者視為條目已得足額, 照條目自己之逾時處置(冷卻、組盡、最終timeout)——「預算＝各條目逾時之和」時末家恆被毫秒級封頂(探測P2)。
//   修前: 封頂之逾時與條目自己之逾時同字樣同處置(冷卻、組盡、連敗+1; 探測P1)。
//
// 【中止(shouldStop)】呼叫端(如server於客戶端斷線後)可注入shouldStop()=>Boolean,
//   於「每次嘗試之間」檢查, true即停止遞補回報ABORTED——把「斷線後仍空耗整條鏈」
//   縮成「至多再耗當前這一家」。檢查點只此一處: 工作流各層經omit轉傳自動獲得,
//   中止後每個後續呼叫進門即回ABORTED, 整條工作流自然快速收束, 不需逐層實作。
//   不中止進行中之嘗試(不殺子進程/不斷開請求), 此為已知設計取捨(避免侵入execCli層)。
//
// 【spawn守門與Go用量冷卻(2026-11-04 Gitea #67)】
//   ①CLI類條目於每次spawn前經cliSpawnGate守門(實際呼叫在runExecCli, 見cliSpawnGate.mjs檔頭: 預設只對opencode啟用、等待不計入timeoutMs、逾時fail-open); 本層只做兩件事:
//     a. 把shouldStop與budgetMs(換算為deadlineAt與minAttemptMs)以spawnGateHints傳入, 令守門等待可被shouldStop中止(回errorType 'aborted', 本層即回ABORTED, 不當一般失敗換金鑰)
//        並計入budgetMs(等待不超過deadline減minAttemptMs, 放行後該次timeoutMs以剩餘預算封頂); 條目或共用opt之spawnGate為false者不傳; REST類條目不經此門;
//     b. 守門等待過(或fail-open)之結果帶gateWaitedMs／gateFailOpen, tried成交與失敗項同(未等待者不加欄位)。
//   ②Go用量冷卻(quotaGate, 見goQuotaGate.mjs檔頭): 選到provider為opencode-go之條目(kind opencode, 即ocgo:)某把金鑰前, 先查該金鑰之opencodeGoUsage(快取60秒, 並行共用),
//     任一視窗percent≥門檻(預設95)或端點明說被限即略過該把金鑰(事件quota-skip, tried outcome 'quota-skip', 合成失敗結果errorType 'quota'、failureKind 'no-credit', 不送請求);
//     視同該把「沒額度」併入noCreditIdx: 組內每把皆略過即quotaExhausted(cooldownMs>0時條目降至鏈尾, 同既有沒額度處置), 最終error為QUOTA_EXHAUSTED: …;
//     端點失敗、欄位缺少、percent非數字、未知狀態字一律不擋(fail-open; 端點雖已載於官方Go頁〈Usage〉節, 形狀曾變過), 失敗發quota-gate-error事件; quotaGate為本層自用鍵(FALLBACK_KEYS與ENTRY_KEYS), 不轉傳轉接器。
//     (2026-11-07 Gitea #93)同一個quotaGate擴及訂閱類條目——claude(無金鑰者)、codex、antigravity(見subQuotaGate.mjs檔頭): 選到該條目、呼叫轉接器前先看額度帳(store.quota; now<until即略過),
//     再以三家既有讀者(getQuotaClaude／getQuotaCodex／getQuotaAntigravity)查用量, 任一視窗usedPercent≥門檻(預設95)即略過(判定與Go共用quotaJudge.mjs; 讀者失敗一律不擋), 並於重置時刻可解析時入帳;
//     條目失敗後, 結果文字命中Claude Code官方額度字樣(帶重置時刻)、claude與codex轉接器之limitUntil, 或呼叫端注入之opt.quotaUntilOf回傳時刻, 以entry:<id>入帳(事件source 'limit-text')。
//     略過同Go: 事件quota-skip(source 'usage-api'／'ledger'、tried outcome 'quota-skip'、合成失敗結果errorType 'quota'、failureKind 'no-credit'、attempts 0、不呼叫轉接器), 但不寫條目冷卻、不影響cooldownMs既有語意。
//     預設開啟(額度≥門檻時改為略過不派); quotaGate: false(呼叫層或條目)全關; 預設只作用於真的該CLI(exe為claude／codex／agy)。
//     (2026-11-09 Gitea #116)額度帳記入帳時之帳號識別(account, 讀者回應email之雜湊, 不存email本文), 讀帳命中後依節流判準(有帳號識別者每accountCheckMs〔預設30分鐘〕、無帳號識別之長視窗帳每recheckEveryMs〔預設6小時〕)
//     才以讀者重探: 帳號改變或重探時用量已低於門檻即作廢該帳、同一次判定改走讀者並發事件quota-ledger-void(reason account-changed／recheck-below; 帳號欄只有雜湊前8碼); 讀者失敗不作廢; 明示清帳見forgetQuota.mjs。
//   ②之二(2026-12-07 排程第977項; 帳本R-GOKEYORDER-1)多把Go金鑰之嘗試順序goKeyOrder(呼叫層opt.goKeyOrder, 條目之同名鍵優先; 本層自用鍵, 不轉傳轉接器):
//     'monthlyReset'(預設): Go條目(provider opencode-go)有2把以上金鑰且quotaGate未關閉者, 嘗試前先並行查各把用量(沿用goQuotaGate之快取: 同一把金鑰cacheMs內不重查, 與上列逐把略過判定共用同一次查詢),
//       依usage.monthly.resetsAt由早到晚排序(月額度重置較近者先用); 查不到重置時刻(查詢失敗、月視窗或resetsAt缺漏、無法解析)者排在有值者之後, 同時刻或皆缺漏者維持給定順序(穩定排序);
//       排序結果即嘗試順序, 不再套游標輪替; 達門檻或被限之金鑰照舊被②略過、換下一把; 發事件key-order(只帶金鑰序號與重置時刻, 不帶金鑰);
//       單把金鑰、非Go條目、quotaGate: false、條目已判params失敗者不查不排(不額外發用量查詢)。'given': 照給定順序(自游標起輪替), 與修前逐位相同。無效值視為未給(K3)。
//       預算與中止(外審da977#1、#2): 預算檢查先於額度閘(DA-3)——剩餘不足minAttemptMs或shouldStop已為true者不排序、不查用量(下方迴圈首把回budget-out或aborted); 有期限時排序查詢之等候上限為「剩餘扣minAttemptMs之盈餘」之半,
//       另一半與minAttemptMs留給首次嘗試, 逾時之金鑰視同查不到重置時刻(排在有值者之後), 一把懸置之查詢不致讓全部金鑰零嘗試即budget-out; 無期限則照舊等候(用量讀者自身有逾時)。
//   ③(2026-11-05 Gitea #85)守門另有放行最小間隔minGapMs(opencode預設1500ms, 計入budgetMs); opencode條目遇`database is locked`(本機資料庫鎖競爭)之快速失敗由轉接器層(runExecCli)
//     不佔maxRetries地多重試一次、重試前再過守門, 仍失敗才由本層換家——本層看到之結果形狀不變(errorType仍為exec, 僅attempts多計一次)。
//
// 【組盡事件(group-exhausted)】逐次事件(try/next-key/skip-group等)不帶呼叫識別, 而同一onEvent常被並行呼叫共用
//   (如runFanout之各席位)。呼叫端要判斷「某條目在這次呼叫裡整組試完仍無成交」(如健康層據以降序)時,
//   若以金鑰數與逐把失敗次數重建, 並行呼叫跨越一次成交就會多計或少計——游標只在成交時推進,
//   在途呼叫與新呼叫的起點不同(2026-09-24下游w-knowledge-extract實測重現), 且重建本身依賴本層之
//   游標推進時機、每把至多一次、金鑰濾法三項內部性質。故由本層於本組未成交而試完時直接發出,
//   每次呼叫每組恰一次; 成交、預算用盡(含封頂逾時budget-cut, 2026-11-11起)、中止(本組未試完)皆不發——後兩者屬呼叫端的時間或意願, 非該組故障。
//   組邊界只發事件, 不寫入tried(tried為逐次嘗試歷程, 其長度即嘗試次數)。
//   提前返回(budget-out、budget-cut、兩處中止)之結果亦帶已累積之quotaExhausted(2026-11-11 da402 DA-2; 脈絡過長路徑原已帶)。
//
// 【meta保留鍵】「剔除自用鍵後原樣轉傳」令條目即調校點, 但呼叫端放進條目/opt的任何
//   自有欄位都會被靜默轉傳——保留meta一鍵保證永不轉傳, 呼叫端要掛分類/標籤/註記
//   一律放meta, 與轉傳機制永久絕緣(工作流各層之規格物件同此約定)。
//
// 【時間預算】budgetMs限制整輪遞補的總時長, 剩餘預算會壓進每次呼叫的timeoutMs,
//   防止多家連續卡逾時而撞破外部排程的執行上限。
//   (2026-11-11 主控裁示D11甲)budgetMs為「執行期之剩餘時間」, 以castBudgetMs正規化: 有限數或數字字串有效, ≤0為已無時間(不送出、budget exhausted)、
//   小數向下取整; +Infinity、未給、非數值為不限(修前0、負、小數皆被當不限)。每把金鑰之迴圈內先判期限(剩餘 < minAttemptMs即budget-out)再做額度閘,
//   額度閘之等候(用量查詢)以剩餘預算為上限(逾時視同判定失敗而不擋; 查詢本身於背景完成並照常快取)。轉接器之重試(maxRetries)亦受期限約束(帳本R-COOL-4, 見attemptDeadline.mjs)。
//
// ══ 條目id之設計規則(呼叫端負責, 本套件不解讀其內容) ══
//
//   id於本套件內只有兩個用途: 游標的物件鍵(state.cursors[id])與日誌標籤
//   (providerId、keyId=`${id}#${keyIndex}`)。不查表、不比對、無格式要求,
//   純粹是呼叫端的命名空間——故「什麼算同一個供應商」由呼叫端定義, 本套件不猜。
//
//   ① id須能區分到「模型」而非只到「廠商」
//      ✗ id:'claude' —— 日後要同時掛sonnet與opus就無法並存, 且日誌看不出用了哪個模型
//      ✓ id:'claude:sonnet' / id:'claude:opus'
//
//   ② 同一模型經不同路徑取得時, id須帶上路徑, 且前綴用「具體路徑名」不用泛稱
//      同一個Sonnet可經Claude Code訂閱登入態、Claude Code配Anthropic API金鑰計費、Anthropic REST三條路,
//      計費路徑與故障域各異(訂閱與API金鑰之額度池各自獨立; 後兩者同用Console額度, 但游標與冷卻各自獨立), 屬三個供應商:
//      ✓ 'claude:sonnet' / 'claude-api:sonnet-5.6' / 'anthropic:sonnet-5.6'
//      ✗ 'api:sonnet-5.6' —— 泛稱api:在同模型有多個REST閘道時會撞名, 且日誌看不出走哪個閘道
//      慣用前綴: CLI類＝oc:/agy:/claude:/codex:(即kind或CLI名); REST類＝閘道名(zen:/agnes:/anthropic:/or:/nv:)
//
//   ③ id務必給且務必唯一
//      未給時本套件回退為「陣列索引字串」——索引是位置不是身分, 日後於鏈中插入條目
//      會讓後續條目繼承他人的游標進度(輪替張冠李戴), 故正式設定一律明給。
//      兩個條目同id則共用同一游標且日誌無法區分, 屬設定錯誤。
//
//   ④ 同一組金鑰用於多個條目時, 各條目游標獨立
//      例如agnes的CLI版與REST版共用同一批金鑰時, 兩者各自從游標起點輪替,
//      同一把金鑰可能被連續使用而另一把閒置(帳號額度未均攤)。
//      要讓它們共享輪替進度就給相同id(代價: 日誌無法區分兩者);
//      要能區分就分開命名(代價: 額度不均攤)。此取捨由呼叫端依實際需求決定。


//fallback層自用之設定鍵, 其餘鍵作為各attempt之共用預設原樣轉傳
//meta為保留鍵: 呼叫端掛自有資訊(分類/標籤/註記)用, 保證永不轉傳(見檔頭【meta保留鍵】)
//pathBase、entryPathBase為工作流與createAiCaller傳入之內部鍵: 相對路徑之解析基準(本次呼叫之選項、條目; 帳本R-LATEPATH-1), 未給用本函數被呼叫當時之工作目錄
let FALLBACK_KEYS = ['providers', 'budgetMs', 'minAttemptMs', 'cooldownMs', 'cooldownGrowth', 'cooldownMaxMs', 'coolAfterFails', 'envDown', 'shouldStop', 'coolDetect', 'store', 'onEvent', 'meta', 'quotaGate', 'quotaUntilOf', 'goKeyOrder', 'attemptHints', 'pathBase', 'entryPathBase']


//providers條目自用之設定鍵, 其餘鍵(含kind)即該條目之opt原樣轉傳對應轉接器
let ENTRY_KEYS = ['id', 'keys', 'meta', 'quotaGate', 'goKeyOrder']


//預設值
let DEFAULT_MIN_ATTEMPT_MS = 20000
let DEFAULT_TIMEOUT_MS = dfTimeoutMs //全套件統一預設300000
let ENV_DOWN_WAIT_MS = 5000 //envDown(呼叫端之環境歸因)之等待上限, 逾時視為否


//memoryState, 未注入store時之行程內預設狀態(跨呼叫有效, 重啟歸零)
let memoryState = { cursors: {} }


//ENTRY_ERR, 條目不可讀(拋錯之getter、已撤銷之Proxy)時之標記鍵(Symbol, 不與條目之任何字串鍵衝突), 值為不可讀訊息
let ENTRY_ERR = Symbol('entryErr')


/**
 * 初始化游標與冷卻狀態(store有效即載入持久化狀態, 否則用行程內記憶體)
 *
 * @param {Object} store 輸入狀態持久化物件{get,set}，無效代表用行程內記憶體
 * @returns {Object} 回傳物件，內含state(狀態物件，保證有cursors與cooling)與saveState(寫回函數，store無效或寫入失敗皆靜默)
 */
function initState(store) {
    //useStore, 判型不得拋錯(store為已撤銷之Proxy或get/set為拋錯之getter時視同無store)
    let h0 = callHookSync(() => isobj(store) && isfun(store.get) && isfun(store.set))
    let useStore = h0.state === 'value' && h0.value === true
    let state = null
    if (useStore) {
        //store.get為同步契約: 拋錯或回傳Promise(並承接其rejection)時本次以全新狀態執行且不回寫——
        //若以全新狀態set回, 會覆寫既有之cursors與cooling(2026-10-14實測); 回傳非物件(如尚未初始化之null)仍照舊以全新狀態起始並寫回
        let h = callHookSync(() => store.get())
        if (h.state === 'value') {
            state = h.value
        }
        else {
            useStore = false
            state = { cursors: {} }
        }
    }
    //store.get回傳不可讀之物件(已撤銷之Proxy、內部標籤拋錯者)或缺鍵之凍結物件: 同上, 本次以全新狀態執行且不回寫;
    //可讀性先經probeReadable(帳本R-USERFN-4; isobj對已撤銷之Proxy不再拋錯而回false, 會被當成「非物件」而換成可寫回之新狀態)
    let freshState = () => {
        useStore = false
        state = { cursors: {}, cooling: {} }
    }
    if (!probeReadable(state, 'state').ok) {
        freshState()
    }
    try {
        if (!isobj(state)) {
            state = useStore ? { cursors: {} } : memoryState
        }
        for (let m of ['cursors', 'cooling', 'keyCooling', 'failStreak']) {
            let pm = probeReadable(state[m], m)
            if (!pm.ok) {
                throw new Error(pm.msg) //狀態成員不可讀同視為違反store契約: 入catch改全新狀態且不回寫(isobj不拋錯, 否則會被就地換成{}並寫回)
            }
        }
        if (!isobj(state.cursors)) {
            state.cursors = {}
        }
        if (!isobj(state.cooling)) {
            state.cooling = {}
        }
        if (state.keyCooling !== undefined && !isobj(state.keyCooling)) {
            state.keyCooling = {} //金鑰冷卻(沒額度)僅在啟用時才建立, 存在但型別不符者重置
        }
        if (state.failStreak !== undefined && !isobj(state.failStreak)) {
            state.failStreak = {} //持久連敗(coolAfterFails)僅在啟用時才建立, 存在但型別不符者重置
        }
    }
    catch {
        freshState()
    }
    let saveState = () => {
        if (useStore) {
            callHookSync(() => store.set(state)) //拋錯與rejection皆靜默(同步契約)
        }
    }
    return { state, saveState }
}


/**
 * 依冷卻狀態重排providers：冷卻中的條目「只降序不移除」——移到鏈尾, 前面全敗時仍會被嘗試,
 * 故不存在把已恢復服務冰住的問題(此為與「金鑰停用清單」的關鍵差異, 後者已被否決)。
 * 僅追蹤有明給id之條目(索引式id會因重排而錯位); 冷卻視窗依紀錄之n與reason(見cooling.mjs: 固定視窗原因恆為cooldownMs, 其餘min(cooldownMs×growth^(n−1), cooldownMaxMs));
 * 過期紀錄不刪(保留n), 先掃整張表清除久未觸發者與畸形紀錄、舊格式改寫為新格式(有改動才寫回)
 *
 * @param {Array} providers 輸入供應商條目陣列
 * @param {Object} state 輸入狀態物件(取其cooling與failStreak)
 * @param {Object} cfg 輸入冷卻設定(coolCfgOf之結果)
 * @param {Function} saveState 輸入狀態寫回函數
 * @returns {Array} 回傳重排後之條目陣列(active在前, 冷卻中殿後, 各自保持原相對順序)
 */
function reorderByCooling(providers, state, cfg, saveState) {
    let now = Date.now()
    if (sweepCooling(state, cfg, now)) {
        saveState()
    }
    let act = []
    let cool = []
    for (let p of providers) {
        let pid = get(p, 'id', null)
        let rec = null
        try {
            rec = isestr(pid) ? normRec(state.cooling[pid], now) : null
        }
        catch {
            rec = null
        }
        if (rec !== null && isCoolingRec(rec, cfg, now)) {
            cool.push(p)
        }
        else {
            act.push(p)
        }
    }
    return [...act, ...cool]
}


/**
 * 依金鑰冷卻狀態重排組內金鑰嘗試順序：冷卻中(沒額度)的金鑰移到組內最後，只降序不移除，其餘保持原相對順序；過期紀錄順手清除並寫回
 *
 * @param {Array} order 輸入金鑰索引陣列(游標起算之輪替順序)
 * @param {Function} fpOf 輸入(金鑰索引)=>指紋字串之函數
 * @param {Object} state 輸入狀態物件(取其keyCooling)
 * @param {Number} cooldownMs 輸入冷卻視窗毫秒正整數
 * @param {Function} saveState 輸入狀態寫回函數
 * @returns {Array} 回傳重排後之金鑰索引陣列
 */
function reorderKeysByCooling(order, fpOf, state, cooldownMs, saveState) {
    let table = state.keyCooling
    if (!isobj(table)) {
        return order
    }
    let now = Date.now()
    let act = []
    let cool = []
    let dirty = false
    for (let ki of order) {
        let fp = fpOf(ki)
        let ts = get(table, fp, null)
        //冷卻起點之時間戳: iseint timestamp且至少1才採用(用轉換值), Infinity、'Infinity'、'0x10'等視為無效紀錄(修前ispint(Infinity)為真, 使該把金鑰永遠冷卻; 帳本R-COUNT-1)
        let tsOk = iseint(ts, { use: 'timestamp', min: 1 })
        if (tsOk && (now - cdbl(ts)) < cooldownMs) {
            cool.push(ki)
        }
        else {
            if (table[fp] !== undefined) {
                try {
                    delete table[fp] //冷卻已過期, 清除
                    dirty = true
                }
                catch {}
            }
            act.push(ki)
        }
    }
    if (dirty) {
        saveState()
    }
    return [...act, ...cool]
}


/**
 * 取結果之截斷資訊供tried各項記錄(REST文字類轉接器才帶, 其餘kind回空物件)
 *
 * @param {Object} r 輸入dispatchAi結果物件
 * @returns {Object} 回傳物件，含truncated與finishReason，或空物件
 */
function finOf(r) {
    return (get(r, 'truncated', undefined) !== undefined) ? { truncated: r.truncated, finishReason: r.finishReason } : {}
}


/**
 * 取結果之failureKind細分類供事件與tried各項記錄(api-anthropic與claude帶key才有，其餘kind回空物件)
 *
 * @param {Object} r 輸入dispatchAi結果物件
 * @returns {Object} 回傳物件，含failureKind(與有內容時之failureDetail)，或空物件
 */
function fkOf(r) {
    let fk = get(r, 'failureKind', '')
    if (!isestr(fk) || fk === '') {
        return {}
    }
    let d = get(r, 'failureDetail', '')
    return { failureKind: fk, ...(isestr(d) && d !== '' ? { failureDetail: d } : {}) }
}


/**
 * 金鑰指紋(sha256前16碼十六進位): 跨條目、跨呼叫識別同一把金鑰, 不存放金鑰本體
 *
 * @param {String} key 輸入金鑰字串
 * @returns {String} 回傳16碼十六進位字串
 */
function keyFingerprint(key) {
    return shaTag(key, 256, 16) //key恆為非空原始字串(入口readKeys只收原始字串, 含String包裝物件被濾除); 呼叫處以try包住, 畸形值不參與金鑰層級處置
}


/**
 * 取結果之守門等待註記供tried各項記錄(gateWaitedMs、gateFailOpen只在守門實際等過或fail-open時才有，見cliSpawnGate.mjs；其餘回空物件)
 *
 * @param {Object} r 輸入dispatchAi結果物件
 * @returns {Object} 回傳物件，含gateWaitedMs(與fail-open時之gateFailOpen)，或空物件
 */
function gwOf(r) {
    let w = get(r, 'gateWaitedMs', undefined)
    if (w === undefined) {
        return {}
    }
    return { gateWaitedMs: w, ...(get(r, 'gateFailOpen', false) === true ? { gateFailOpen: true } : {}) }
}


/**
 * 是否為Anthropic官方端點網址(主機名為api.anthropic.com；無效網址視為非官方)
 *
 * @param {String} u 輸入網址字串
 * @returns {Boolean} 回傳是否為官方端點
 */
function isOfficialAnthropicUrl(u) {
    try {
        return new URL(u).hostname.toLowerCase() === 'api.anthropic.com'
    }
    catch {
        return false
    }
}


/**
 * 是否為自訂端點(有給網址且非官方端點)
 *
 * @param {*} u 輸入網址值
 * @returns {Boolean} 回傳是否為自訂端點
 */
function isCustomEndpoint(u) {
    return isestr(u) && !isOfficialAnthropicUrl(u)
}


/**
 * 判斷條目的「keys[]」是否即實際認證身分(api-anthropic之headers可覆寫x-api-key／authorization，覆寫時認證身分不是keys[]所示——2026-10-25外審#3、外審二#4)
 *
 * 不可信時：不得以該條目之失敗推論「keys[]各把沒額度」(不累計quotaExhausted)，亦不參與金鑰層級的略過與冷卻。
 * 只讀標頭名稱(Object.keys)，不讀值；任何讀取失敗一律保守視為不可信
 *
 * @param {Object} attemptOpt 輸入條目疊上共用預設後之設定物件
 * @returns {Boolean} 回傳keys[]是否即實際認證身分
 */
function keysAreActualAuth(attemptOpt) {
    try {
        if (get(attemptOpt, 'kind', null) === 'api-anthropic') {
            let h = get(attemptOpt, 'headers', null)
            if (!probeReadable(h, 'headers').ok) {
                return false //不可讀(已撤銷之Proxy等)保守視為不可信; 不借isobj對敵意輸入拋錯判定(帳本R-USERFN-4)
            }
            if (isobj(h) && Object.keys(h).some((k) => /^(?:x-api-key|authorization)$/i.test(k))) {
                return false
            }
        }
        return true
    }
    catch {
        return false
    }
}


/**
 * 判斷條目是否打向「Anthropic官方端點」(kind為api-anthropic或claude)：此範圍內之條目共用同一組ANTHROPIC_KEYS與同一Console額度池，「某把沒額度」對範圍內全部條目成立
 *
 * ①kind為api-anthropic：未自訂baseURL(顯式給官方網址視同官方)；
 * ②kind為claude：未自訂crossCheckBaseURL，且條目env與process.env之ANTHROPIC_BASE_URL皆未導向官方以外(CLI經它改端點；settings.json之env區塊另設者看不到，屬已知限制)；
 * 條目env內之ANTHROPIC_BASE_URL只以屬性描述子判讀、不執行getter(2026-10-25外審二#2: 範圍檢查不得多讀一次呼叫端物件，違反只讀一次之契約)，為存取子屬性者保守視為不屬範圍；
 * 任何讀取失敗(不可讀之物件)一律保守視為不屬範圍
 *
 * @param {Object} attemptOpt 輸入條目疊上共用預設後之設定物件
 * @returns {Boolean} 回傳是否打向Anthropic官方端點
 */
function isOfficialAnthropicEntry(attemptOpt) {
    try {
        let kind = get(attemptOpt, 'kind', null)
        if (kind === 'api-anthropic') {
            let bu = get(attemptOpt, 'baseURL', null)
            if (!probeReadable(bu, 'baseURL').ok) {
                return false //不可讀者保守視為不屬範圍(isestr不拋錯, 不可借其拋錯判定; 帳本R-USERFN-4)
            }
            return !isCustomEndpoint(bu)
        }
        if (kind === 'claude') {
            let cb = get(attemptOpt, 'crossCheckBaseURL', null)
            if (!probeReadable(cb, 'crossCheckBaseURL').ok) {
                return false
            }
            if (isCustomEndpoint(cb)) {
                return false
            }
            let env = get(attemptOpt, 'env', null)
            if (!probeReadable(env, 'env').ok) {
                return false //不可讀(已撤銷之Proxy等)一律保守視為不屬範圍; 不借isobj對敵意輸入拋錯判定(帳本R-USERFN-4)
            }
            if (isobj(env)) {
                let nk = envKeyOf(env, 'ANTHROPIC_BASE_URL') //依平台規則取子行程實得之鍵; 不執行存取器
                if (nk !== null) {
                    let d = Object.getOwnPropertyDescriptor(env, nk)
                    if (!d || !('value' in d) || !probeReadable(d.value, 'ANTHROPIC_BASE_URL').ok || isCustomEndpoint(d.value)) {
                        return false
                    }
                }
            }
            if (typeof process !== 'undefined' && process && isobj(process.env) && isCustomEndpoint(process.env.ANTHROPIC_BASE_URL)) {
                return false
            }
            return true
        }
        return false
    }
    catch {
        return false
    }
}


/**
 * 判斷失敗結果是否與「哪一把金鑰」無關(換組內金鑰必然再敗, 應整組跳過)
 *
 * @param {Object} r 輸入dispatchAi失敗結果物件
 * @returns {Boolean} 回傳是否應整組跳過之布林值
 */
function isKeyIndependentFail(r) {

    //以error文字判定之處只看原始部分(baseErrorOf): CLI失敗之error可能已補上`: <stderr尾段>`(2026-11-08 da110, 見failureDiag.mjs),
    //尾段字樣(如ENOENT)是新增資訊, 不得令原本逐把換金鑰之失敗改判為整組跳過
    let error = baseErrorOf(get(r, 'error', ''))
    if (!isestr(error)) {
        error = ''
    }
    let code = get(r, 'code', null)
    let errorType = get(r, 'errorType', '')

    //逾時, 該服務卡住, 同服務其他金鑰只會再空耗一次完整timeout
    //(CLI類結果依failReason結構化欄位, api類依error以TIMEOUT開頭; 見failReason.mjs, 2026-12-15 da1221第2項)
    if (isTimeoutFail(r)) {
        return true
    }

    //子進程未能啟動(執行檔不存在/非有效執行檔/權限不足/命令列過長/參數或環境變數含空字元/cwd不存在),
    //同組共用同一exe、旗標與cwd; 判定之單一來源為getErrorType(結構判定, 不列錯誤碼)
    if (errorType === 'spawn') {
        return true
    }

    //error含ENOENT(既有判準, 保留): 除CLI之執行檔不存在(已含於spawn)外, 亦涵蓋REST之FETCH_ERROR: ENOENT
    //(名稱解析器故障等, 屬條目層之連線失敗), 移除會令其由整組跳過退為逐把換金鑰;
    //CLI類結果(帶failReason)只認failReason為'error'(子進程未能啟動)者, 其餘失敗之error文字恰含ENOENT不當作啟動失敗(2026-12-15 da1221第2項); api類與合成結果(無failReason)照舊依error文字
    let frNow = failReasonOf(r)
    if ((frNow === null || frNow === 'error') && error.includes('ENOENT')) {
        return true
    }

    //參數或設定檢核失敗(進入執行前即被擋, 如REST條目缺baseURL/model、opencode之config不可序列化、kind無效), 屬條目或呼叫層設定錯誤;
    //不變式: errorType 'params'只可用於與金鑰無關之檢核, 逐把金鑰之檢核須另給errorType, 否則一把壞金鑰會令整組跳過
    if (errorType === 'params') {
        return true
    }

    //CLI參數錯誤(離開碼2), 同組共用同一組旗標
    if (code === 2) {
        return true
    }

    //輸出未過驗證, CLI正常結束(code=0)且模型有回應, 換金鑰仍是同一模型之產出習慣
    //注意判定依據是error字串而非code===0(code===0且ok===true是成功)
    if (error === 'OUTPUT_VALIDATION_FAILED') {
        return true
    }

    //截斷, 同模型同請求換金鑰必然再截斷(依機械旗標truncated判定, 不依errorType——REST之status=failed亦為incomplete但非截斷)
    if (get(r, 'truncated', false) === true) {
        return true
    }

    //模型回工具呼叫而api類不支援, 屬模型對同一請求之產出性質, 換金鑰仍是同樣產出
    if (error.indexOf('TOOL_CALLS_UNSUPPORTED') === 0) {
        return true
    }

    //HTTP 200但本體非JSON, 屬傳輸或閘道狀態, 換金鑰必然再敗(「JSON缺欄位」不在此列, 仍換金鑰; 見describeNonJsonBody.mjs)
    if (error.indexOf(BODY_NOT_JSON) === 0) {
        return true
    }

    //HTTP 2xx但本體逾上限(readBodyCapped.mjs), 同為傳輸或閘道狀態, 換金鑰必然再敗; 非2xx而本體逾限者不在此列(如401之壞金鑰仍換下一把)
    if (error === BODY_TOO_LARGE && isnum(code) && code >= 200 && code < 300) {
        return true
    }

    //模型拒答(api-anthropic: HTTP 200但stop_reason為refusal, 安全分類器對該請求之判定), 屬模型/請求性質, 同請求換金鑰必然再被拒
    if (errorType === 'refusal') {
        return true
    }

    //opencode之ask權限被自動拒絕而結束工作階段(errorType 'denied', 排程第454項): 由權限規則決定, 同規則下模型再發同樣之呼叫必被拒, 與金鑰無關, 換金鑰必然再被拒, 整組跳過改派下一條目
    if (errorType === 'denied') {
        return true
    }

    //failureKind(api-anthropic與claude帶key, 見failureKind.mjs): 網路(連不上、逾時, 已於轉接器內依maxRetries重試)與呼叫方式或環境錯誤(CLI稱沒額度但同金鑰REST成功),
    //皆與「哪一把金鑰」無關, 換金鑰必然再敗、亦不得據以判額度, 整組跳過
    let failureKind = get(r, 'failureKind', '')
    if (failureKind === 'network' || failureKind === 'env-error') {
        return true
    }

    return false
}


/**
 * 封頂逾時(budget-cut)之判定(純函數；見檔頭【封頂逾時】，帳本R-COOL-1)
 *
 * 同時成立才是budget-cut：嘗試以逾時類結束(timeoutLike)、轉接器標記cutByDeadline、整鏈確已用盡(remainingMs < minAttemptMs)、
 * 差額(entryTimeoutMs − appliedTimeoutMs) ≥ minAttemptMs；差額不足者視為條目已得足額，照條目自己之逾時處置
 *
 * @param {Object} o 輸入{ timeoutLike, cutByDeadline, remainingMs, entryTimeoutMs, appliedTimeoutMs, minAttemptMs }
 * @returns {Boolean} 回傳是否為budget-cut
 */
function judgeBudgetCut(o) {
    let { timeoutLike, cutByDeadline, remainingMs, entryTimeoutMs, appliedTimeoutMs, minAttemptMs } = o
    if (timeoutLike !== true || cutByDeadline !== true) {
        return false
    }
    if (![remainingMs, entryTimeoutMs, appliedTimeoutMs, minAttemptMs].every((v) => isnbr(v) && isenum(v))) {
        return false
    }
    return remainingMs < minAttemptMs && (entryTimeoutMs - appliedTimeoutMs) >= minAttemptMs
}


/**
 * 依供應商清單順序自動遞補調用AI，組內多金鑰以游標輪替
 *
 * 特點：
 * providers陣列順序即優先序，排前面的先用；
 * 條目本身即該次調用之opt(除id與keys外原樣透傳對應轉接器)，與dispatchAi「條目直接當opt」同一約定；
 * 條目給予keys(多把金鑰)時以游標輪替，某把失敗自動換下一把，全數失敗才遞補下一組；
 * 與金鑰無關之失敗(逾時/子進程未能啟動/參數或設定檢核失敗(含未知kind)/CLI參數錯誤/輸出未過驗證/截斷/工具不支援/HTTP 200但本體非JSON)直接整組跳過，不逐把空耗；
 * 跨次執行僅記憶游標(經store注入持久化)，不設金鑰停用清單——額度視窗形態多樣(5小時滾動/逐時/逐日)，
 * 停用會把已恢復的金鑰閒置，而重探的代價僅一次快速失敗；
 * 本函數不會reject，一律以結果物件之ok與error欄位回報成敗
 *
 * @param {String} prompt 輸入提示詞字串，一律以stdin傳入子進程
 * @param {Object} [opt={}] 輸入設定物件(只讀自有屬性、每鍵一次; undefined、null為未給; 給了而非一般物件或鍵不可讀回ok: false、errorType 'params'，不起子行程、不送請求、不寫檔)，預設{}
 * @param {Array} opt.providers 輸入供應商條目物件陣列，順序即優先序。各條目除下列鍵外，其餘鍵(kind、model、exe、provider、config、sandbox、timeoutMs等)即該條目之opt原樣透傳對應轉接器
 * @param {String} [opt.providers[].id=條目索引字串] 輸入群組識別字串，游標以此為鍵、亦為日誌標籤，本套件不解讀其內容。須區分到「模型」而非只到「廠商」(如'claude:sonnet'而非'claude')，同一模型經不同路徑取得時須帶上路徑(如'claude:sonnet'與'claude-api:sonnet-5.6')，且務必唯一。省略時回退為陣列索引字串——索引是位置不是身分，日後插入條目會令後續條目繼承他人游標進度，故正式設定一律明給。詳見本檔檔頭之id設計規則
 * @param {Array} [opt.providers[].keys=[]] 輸入同一服務之多把API key字串陣列，逐次注入輪替(kind為opencode時須同時於條目給予provider；kind為claude時各把即Anthropic API金鑰，只注入該次子進程環境、以API計費，見dispatchClaude；kind為api-anthropic時置於x-api-key標頭)，省略(undefined、null、[]；陣列內之''、null、undefined元素略過)代表沿用CLI既有登入狀態之單一虛擬金鑰；給了而無效(非陣列之定義值、不可讀之陣列、含非空且非原始字串之元素而濾後無有效字串)則該條目以params整組跳過、不起子進程、不送請求(帳本R-KEYOPT-1)；含有效字串者無效元素照舊略過
 * @param {String} [opt.providers[].goKeyOrder=undefined] 輸入該條目之金鑰嘗試順序('monthlyReset'或'given')，優先於呼叫層opt.goKeyOrder，本層自用鍵不轉傳；無效值視為未給而落到呼叫層，皆未給用預設'monthlyReset'，見opt.goKeyOrder
 * @param {*} [opt.providers[].meta=undefined] 輸入呼叫端自有資訊(分類、標籤、註記)，保留鍵保證永不轉傳對應轉接器——條目其餘鍵一律原樣轉傳，自有欄位放此鍵可與轉傳機制永久絕緣，預設undefined
 * @param {Number} [opt.budgetMs=null] 輸入整輪遞補之時間上限毫秒(執行期之剩餘時間：有限數或數字字串有效，≤0為已無時間而不送出、回budget exhausted，小數向下取整；+Infinity、未給或非數值為不限，見castBudgetMs)，剩餘預算會壓進每次呼叫之timeoutMs，轉接器之重試亦受其約束；被其封頂之逾時(整鏈已用盡且差額≥minAttemptMs)記為budget-cut而非條目故障；應明顯大於minAttemptMs：兩者相等時至多開工一次，第一次是否開工取決於起算後時鐘是否已過1毫秒(已過者剩餘低於門檻，不送出即回budget exhausted)，第一次失敗後剩餘必低於門檻，不再試其他金鑰與條目，預設null代表不限
 * @param {Number} [opt.minAttemptMs=20000] 輸入單次嘗試之最低剩餘預算毫秒正整數，剩餘低於此值即停止嘗試回報budget exhausted(恰等於者仍開工)，每次嘗試前皆判；budgetMs與此值相等時之結果見opt.budgetMs，預設20000
 * @param {Object} [opt.store=null] 輸入狀態持久化物件{get:()=>state,set:(state)=>{}}，state內含cursors(逐群組游標)與cooling(供應商冷卻紀錄{ at, n, reason }，僅cooldownMs>0時使用；舊格式之時間戳數字讀入視為n為1；修前版本讀到新格式會當過期而刪除，共用同一份store者須同一次升版)與failStreak(持久連敗{ k, at }，僅coolAfterFails>0時使用)與quota(額度帳，訂閱類條目額度用盡至某時刻之紀錄，見quotaGate；僅有紀錄時才出現)，省略代表用行程內記憶體(跨呼叫有效，重啟歸零)。get/set須為同步函數：get拋錯、回傳Promise或回傳不可讀之物件時本次以全新狀態執行且不回寫(不覆寫既有游標與冷卻)，set拋錯或回傳Promise皆靜默。假定單行程序列調用，並行請自行加鎖
 * @param {Number} [opt.cooldownMs=0] 輸入供應商冷卻視窗毫秒非負整數，>0啟用：條目(限有明給id者)遭遇限流(HTTP 429，僅api類可偵測；CLI類可經coolDetect注入判定)或逾時(TIMEOUT開頭)後，於冷卻視窗內之後續呼叫中被移至鏈尾——只降序不移除，前面全敗時仍會被嘗試，任一次成功立即解除；注意啟用時「providers順序即優先序」會被暫時重排，此即本機制之目的；預設0代表不啟用
 * @param {Number} [opt.cooldownGrowth=1] 輸入冷卻加長倍率(≥1之數字或數字字串)，條目於冷卻視窗外再觸發時n+1，有效視窗＝min(cooldownMs×cooldownGrowth^(n−1)，cooldownMaxMs)(整組沒額度與鏈首被封頂之冷卻為固定視窗cooldownMs、不動n)，非預期之值用1，預設1代表視窗恆為cooldownMs(同修前)
 * @param {Number} [opt.cooldownMaxMs=86400000] 輸入冷卻加長之上限毫秒正整數(小於cooldownMs取cooldownMs；久未觸發之紀錄於「有效視窗＋本值」後清除)，給了而非正整數(數字或數字字串)或讀取拋錯即回errorType 'params'(不論cooldownMs有無給；不起任何條目、不讀寫store)，未給(undefined、null)用24小時，預設86400000
 * @param {Number} [opt.coolAfterFails=0] 輸入持久連敗門檻正整數(1至4294967295之整數或其十進位數字字串)，>0且cooldownMs>0時，條目組盡(實際送出之嘗試數>0、型別不全為params、非整組沒額度、非已記入額度帳之訂閱額度用盡)即於store之failStreak累計，達門檻以reason 'streak'冷卻(觸發後不歸零，成交歸零)，非預期之值為0，預設0代表不計數
 * @param {Function} [opt.envDown=null] 輸入環境歸因函數async()=>Boolean(如本機斷網)，整鏈皆敗且有實際嘗試(不含未送出之參數失敗)時於回傳前詢問一次(上限5秒，不以剩餘預算封頂——環境歸因屬整鏈結束後之記帳，而有budgetMs時整鏈結束剩餘常≈0；拋錯、reject、逾時、非true皆視為否)，為true即本次之n遞增與連敗遞增不落定(以減去本次增量還原、冷卻時間戳保留、已被刪除之紀錄不復活)且結果帶envDown: true，預設null
 * @param {Function} [opt.coolDetect=null] 輸入冷卻觸發判定函數(r)=>Boolean，收完整失敗結果物件(含stdout、stderr、code、error)，回傳true即視同冷卻觸發(內建429／TIMEOUT／failureKind為rate-limit之觸發不受影響；優先序：內建先判、未命中才呼叫coolDetect，兩者為「或」疊加，coolDetect只能增加觸發、不能否決內建觸發；沒額度之金鑰冷卻不經coolDetect)——CLI類限流埋在stderr且各家字樣不同，簽章表由觀察到字樣的呼叫端維護，如(r)=>/FreeUsageLimitError/i.test(r.stderr||'')；僅cooldownMs>0時有效，回調須為同步函數，拋出例外或回傳Promise(承接其rejection)皆視同false；以字樣判定者宜先排除errorType為'validation'者(其stderr含驗證函數自身之訊息)，預設null
 * @param {Boolean|Object} [opt.spawnGate=undefined] 輸入CLI類條目spawn前之機器級守門設定(false關閉；未給為預設：只對opencode啟用，claude、codex、antigravity預設不限；物件可覆寫maxCli、ramUsedMax、cpuMax、pollMs、gateWaitMaxMs等)，放頂層為各條目之共用預設、條目自帶者整個取代；守門等待計入budgetMs、可被shouldStop中止，見cliSpawnGate.mjs檔頭，預設undefined
 * @param {Boolean|Object} [opt.quotaGate=undefined] 輸入用量門檻設定(false關閉；物件逐鍵覆寫)，條目同名鍵優先，本層自用鍵不轉傳。作用於兩類條目：①OpenCode Go條目(provider為opencode-go且有金鑰)——rollingMax、weeklyMax、monthlyMax(0~100，預設各95，false關閉該視窗)、cacheMs(60000)、timeoutMs(5000)，達門檻之金鑰被略過，見goQuotaGate.mjs檔頭；②訂閱類條目(Gitea #93；claude無金鑰者、codex、antigravity，預設只作用於exe為claude／codex／agy者，明給true或物件則不論exe)——claudeMax、codexMax、antigravityMax(0~100，預設各95，false關閉該家)、windowMax(物件，視窗label→門檻或false)、cacheMs(claude／codex讀者家族快取，60000)、timeoutMs(15000)、antigravityCacheMs(300000)、antigravityTimeoutMs(60000)、readers({ claude, codex, antigravity }之(opt)=>Promise讀者函數，預設為三家既有讀者)、accountCheckMs(有帳號識別之帳之重探間隔，1800000；Gitea #116)、recheckEveryMs(無帳號識別之長視窗帳之重探間隔，21600000；Gitea #116)，任一視窗達門檻即略過、並於重置時刻可解析時寫入store.quota(含帳號識別account雜湊；之後的呼叫含下一個行程在重置前不再查詢，但依accountCheckMs／recheckEveryMs到期才以讀者比對帳號與重探，帳號改變或用量已低於門檻即作廢並發quota-ledger-void事件；換帳號後可呼叫forgetQuota明示清帳)，見subQuotaGate.mjs檔頭。兩類皆為端點或讀者失敗與欄位缺少不擋(fail-open)，預設undefined
 * @param {String} [opt.goKeyOrder='monthlyReset'] 輸入OpenCode Go條目(provider為opencode-go)有2把以上金鑰時之金鑰嘗試順序，條目同名鍵優先(逐層判定，無效值視為該層未給)，本層自用鍵不轉傳：'monthlyReset'(預設)嘗試前先並行查各把用量(沿用quotaGate之快取，同一把cacheMs內不重查)，依usage.monthly.resetsAt由早到晚排序(月額度重置較近者先用)，查不到重置時刻(用量查詢失敗、月視窗或resetsAt缺漏、無法解析)者排在有值者之後、同時刻或皆缺漏者維持給定順序，排序結果即嘗試順序(不套游標輪替)，達門檻或被限之金鑰照舊被quotaGate略過；'given'照給定順序(自游標起輪替，修前之行為)；單把金鑰、非Go條目、quotaGate為false時不查不排；有排序時發key-order事件(只帶金鑰序號與重置時刻)；給了無效值視為未給，預設'monthlyReset'
 * @param {Function} [opt.quotaUntilOf=null] 輸入訂閱類條目(claude無金鑰者、codex、antigravity)失敗後由完整失敗結果判定「額度重置時刻」之同步函數(r)=>Date|ISO字串|毫秒數|null，有效且在未來即以entry:<id>寫入store.quota並發source為limit-text之quota-skip事件，該條目在重置前之後續呼叫直接略過(逾現在加8天者截斷)；拋錯、回傳Promise、回傳無效值皆視同null；優先於內建之重置時刻判定(claude條目依Claude Code官方額度字樣「You've hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)」與結果之limitUntil；codex條目依結果之limitUntil)；antigravity之額度字樣本套件未內建，須由觀察到字樣的呼叫端注入；本層自用鍵不轉傳；僅對明給id之條目生效，預設null
 * @param {Function} [opt.shouldStop=null] 輸入中止判定函數()=>Boolean，於每次嘗試之間與CLI類spawnGate守門等待中檢查，回傳true即停止遞補回報ABORTED(不中止進行中之嘗試)——供呼叫端於成果已無人接收時(如客戶端斷線)止損；經工作流層原樣轉傳，中止後各後續呼叫進門即回ABORTED令整條工作流快速收束；回調須為同步函數(回傳值恰為true才中止)，拋出例外或回傳Promise(承接其rejection)皆視同false，預設null
 * @param {*} [opt.meta=undefined] 輸入呼叫端自有資訊，保留鍵保證永不轉傳各轉接器，預設undefined
 * @param {Function} [opt.onEvent=null] 輸入事件回調函數(ev)=>{}，ev.type可為'try'、'ok'、'next-key'、'skip-group'、'budget-out'、'aborted'、'quota-skip'(用量達門檻而略過某把金鑰(Go)或某訂閱類條目，未送請求；帶windows、until、cached、error，另帶source：'usage-api'由用量查詢判定、'ledger'由額度帳(store.quota)命中而未查詢、'limit-text'訂閱類條目失敗後由結果文字解析出重置時刻並已入帳〔此事件於該次失敗之後發出，windows為空，該次嘗試之tried照舊〕)、'quota-gate-error'(用量查詢失敗而不擋，帶errorType、code，同一把金鑰或同一讀者家族快取期間內只發一次)、'quota-ledger-void'(Gitea #116：訂閱類條目之額度帳經帳號比對或定期重探而作廢，該次判定改走用量讀者；帶key〔被作廢之帳鍵〕、reason〔'account-changed'登入帳號與入帳時不同、'recheck-below'重探時用量已低於門檻〕、until、source、accountFrom／accountTo〔帳號識別雜湊前8碼或null，不含email〕，先於該次之quota-skip或try事件)、'key-order'(排程第977項：Go條目之多把金鑰依月額度重置時刻排序[goKeyOrder 'monthlyReset']後、該組首個try之前發出一次，帶providerId、mode('monthlyReset')、order[{ keyIndex(金鑰序號，依嘗試順序), resetsAt(月視窗重置時刻ISO字串，查不到為null) }]，不帶金鑰與其指紋；goKeyOrder為'given'、單把金鑰、非Go條目、quotaGate為false時不發)、'cooled'(冷卻觸發，帶error與cooldownMs，僅cooldownMs>0時出現；條目層者每次呼叫每條目至多一則，cooldownMs為本次有效視窗，另帶n與reason('timeout'、'rate-limit'、'detect'、'quota'、'budget'、'streak')，reason為streak時另帶streak、errorType、keys、attempted；沒額度之金鑰冷卻與整組沒額度之條目冷卻另帶scope('key'或'entry')與failureKind)、'budget-cut'(嘗試之逾時被本層期限封頂且整鏈已用盡、差額≥minAttemptMs，帶error、errorType、appliedTimeoutMs、entryTimeoutMs、durationMs；隨即回budget exhausted，不發skip-group／group-exhausted)、'skip-key'(本次呼叫內已知沒額度之金鑰被略過而未送請求，僅Anthropic官方端點條目，帶failureKind與error)、'context-too-long'(脈絡過長，整個呼叫隨即結束，帶failureKind與error；出自opencode條目者不發此事件，發'skip-group'並續試後續條目)、'group-exhausted'(本組未成交而試完，每次呼叫每組恰一次，位於本組最後一個next-key或skip-group之後、下一組首個try之前；帶keys(有效金鑰數，0代表登入態之單一虛擬金鑰)、attempted(本組實際嘗試數，不含skip-key)、by('all-keys'每把皆換鑰失敗，或'skip-group'以與金鑰無關之失敗收尾)、errorTypes(本組各次嘗試之errorType依序)、error(本組最後一次錯誤)，有failureKind時另帶failureKinds，組內每一把皆沒額度時另帶quotaExhausted: true；成交、預算用盡、中止之組不發，亦不寫入tried)；失敗事件(next-key/skip-group)另帶errorType、stdout(被拒回覆)與stderr(錯誤輸出)供診斷，後兩者於失敗路徑已由轉接器截斷；回調拋出例外或回傳被reject之Promise皆不影響主流程(不等待其結果)，預設null
 * @param {Number} [opt.timeoutMs=300000] 輸入各attempt共用之逾時毫秒，須為1至2147483647之整數(計時器上限，可為數字字串)，條目可覆寫，非預期之輸入(含超過上限、Infinity、小數、0、負數、'0x10'、包裝物件)視為未給而用預設，不夾至上限、不報錯，全套件統一預設300000
 * @param {String|Function} [opt.validate=undefined] 輸入各attempt共用之stdout驗證規則(同dispatch functions之validate，自訂函數可回傳Promise)，條目可覆寫，預設undefined
 * @param {Boolean} [opt.acceptTruncated=false] 輸入是否接受REST文字類轉接器回報之截斷內容布林值(原樣轉傳轉接器)，1.0.37起截斷於validate之前判失敗，validate內含搶救策略者須給true，預設false
 * @param {Number} [opt.maxRetries=0] 輸入各attempt共用之同家重試次數非負整數(0至4294967295之整數或其十進位數字字串，Infinity、小數、負數、'0x10'與超過上限者視為未給)，韌性建議交給換家而非重試同一家，預設0；opencode條目遇`database is locked`(本機資料庫鎖競爭)之快速失敗另由轉接器層多重試一次，不佔此次數(見runExecCli.mjs檔頭【暫時性錯誤重試】)，仍失敗才換家
 * @returns {Promise} 回傳Promise，resolve回傳結果物件，除execCli既有欄位(ok、stdout、stderr、code、error、durationMs、attempts、pid)外，追加providerId(實際使用之群組)、keyIndex(實際使用之金鑰索引，無keys時為null)、kind、model、tried(全部嘗試歷程陣列，成功時亦回傳；失敗項含errorType、stdout與stderr供診斷被拒原因)；失敗結果帶機器可讀之errorType(一覽見getErrorType.mjs檔頭)；api類轉接器提供usage(token用量)時原樣流出於結果與tried各項，CLI類無此欄；REST文字類轉接器另帶finishReason與truncated(是否截斷)，同樣流出於結果與tried各項；api-anthropic與claude帶key之失敗，以及opencode之免費池或訂閱額度用盡、免費層限流、脈絡超限，另帶failureKind／failureDetail(細分類，見檔頭【failureKind處置】，流出於結果與tried各項)，tried之outcome另有'budget-cut'(見事件budget-cut)；最終失敗結果(含budget-out、budget-cut、中止之提前返回)在有供應商整組皆沒額度時另帶quotaExhausted(供應商id陣列)，有opencode條目因脈絡超限而被跳過時另帶contextTooLong(供應商id陣列)，整鏈皆敗且envDown回true時另帶envDown: true，且最後一筆為該情形時error為'QUOTA_EXHAUSTED: …'、為脈絡過長時為'CONTEXT_TOO_LONG: …'(出自claude、api-anthropic者未試後續條目即結束；出自opencode者為整鏈皆敗)、為呼叫方式或環境錯誤時為'ENV_ERROR: …'；本函數不會reject
 * @example
 * //need opencode, claude, codex cli in system PATH
 *
 * import dispatchAiFallback from './src/dispatchAiFallback.mjs'
 *
 * let test = async () => {
 *
 *     let r = await dispatchAiFallback('請只回覆兩個字：完成', {
 *         providers: [
 *             {
 *                 //id區分到模型且帶路徑: 同一模型經REST與CLI取得屬兩個供應商
 *                 id: 'agnes:agnes-3.0-flash',
 *                 kind: 'api-openai-compat',
 *                 baseURL: 'https://apihub.agnes-ai.com/v1',
 *                 model: 'agnes-3.0-flash',
 *                 keys: ['sk-aaa', 'sk-bbb'], //多把金鑰, 某把失敗自動換下一把
 *             },
 *             {
 *                 id: 'oc:opencode/deepseek-v4.1-flash-free', //CLI版(有工具, 較慢)
 *                 kind: 'opencode',
 *                 model: 'opencode/deepseek-v4.1-flash-free',
 *                 useStoredAuth: false, //opencode自家免費模型以匿名存取, 不沿用本機auth.json之登入
 *                 timeoutMs: 180000,
 *             },
 *             { id: 'claude:sonnet', kind: 'claude', model: 'sonnet' }, //以上全敗時遞補
 *             { id: 'codex:gpt-5.6-luna', kind: 'codex', model: 'gpt-5.6-luna', sandbox: 'read-only' },
 *         ],
 *         budgetMs: 600000,
 *         onEvent: (ev) => console.log(ev.type, ev.providerId, ev.keyIndex),
 *     })
 *     console.log(r.ok, r.providerId, r.keyIndex, r.tried.length)
 *     // => true 'agnes:agnes-3.0-flash' 0 1
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function dispatchAiFallback(prompt, opt = {}) {

    //check prompt, 於頂層先擋, 否則會逐組空跑同一錯誤
    prompt = asText(prompt) //String包裝物件取其原始字串(stdin只收原始字串, 空包裝不得繞過非空檢核); 判型不執行使用者程式碼(已撤銷之Proxy等回空字串)
    if (prompt === '') {
        return { ...getErrorResult('prompt must be a non-empty string'), tried: [] }
    }

    //opt, 只讀一般物件之自有屬性、每鍵一次(帳本R-OWNOPT-1, 2026-12-13第911項): undefined、null為未給; 原始值、陣列、類別實例、Object.create之物件與不可讀者以params回報、不起任何嘗試(訊息不回顯其值);
    //其後之get與omit只見此自有鍵之快照(原型鏈上之providers、store、quotaGate、key等不再被讀到; 未列名而轉傳各條目之共用鍵亦取自有鍵, getter拋錯者同以params回報)
    let ro = readOwnOpt('w-dispatch-ai dispatchAiFallback', opt, FALLBACK_KEYS, ['cooldownMaxMs'], { all: true })
    if (ro.err !== '') {
        return { ...getErrorResult(ro.err), tried: [] }
    }
    opt = ro.o

    //cooldownMaxMs, 給了而無效(含讀取拋錯)即拒: 它決定冷卻紀錄何時被清掉(2026-12-22排程第1467項, 見cooling.mjs檔頭); 不論cooldownMs有無給皆檢,
    //不起任何條目、不讀寫store。cooldownMaxMs列為readOwnOpt之一般鍵, 只為讓讀取拋錯者在此回同一固定訊息(而非'must be readable')
    let maxMs = readCoolMaxMs(ro.src)
    if (maxMs.err !== '') {
        return { ...getErrorResult(maxMs.err), tried: [] }
    }

    //providers, 濾除非物件條目; 可讀性先經probeReadable(帳本R-USERFN-4; wsemi 1.9.69起isarr/isobj對已撤銷之Proxy等不再拋錯而回false, 不可借其拋錯判不可讀):
    //陣列本身不可讀以params回報; 不可讀之條目不濾除(交readCallerObj判為不可讀, 於迴圈中以params失敗並留下歷程, 不悄悄消失), 可讀而非物件者才濾除
    let providersRaw = get(opt, 'providers', null)
    let pa = probeReadable(providersRaw, 'providers')
    if (!pa.ok) {
        return { ...getErrorResult(pa.msg), tried: [] }
    }
    let keepEntry = (p) => {
        let pe = probeReadable(p, 'providers entry')
        return pe.ok ? pe.tag === '[object Object]' : true
    }
    let providers = []
    try {
        providers = isarr(providersRaw) ? providersRaw.map((p, i) => [p, i]).filter(([p]) => keepEntry(p)) : []
    }
    catch {
        return { ...getErrorResult(`providers is not readable: ${REASON_UNREADABLE}`), tried: [] } //固定詞彙, 不轉述例外文字(V20/K9; 2026-12-15 da1221第7項)
    }

    //pathBase、entryBase, 相對路徑於呼叫當時定案之基準(帳本R-LATEPATH-1): 各次嘗試在前一次嘗試、額度查詢等等待之後, 期間使用端切換工作目錄不得令其後之嘗試落到他處
    let pathBase = get(opt, 'pathBase', null)
    if (!isestr(pathBase)) {
        pathBase = cwdNow()
    }
    let entryBase = get(opt, 'entryPathBase', null)
    if (!isestr(entryBase)) {
        entryBase = pathBase
    }

    //條目為呼叫端物件: 於冷卻重排與逐組迴圈之前一次物化(只讀一次, 重排與嘗試共用同一副本), 不可讀者記下訊息(以原陣列索引標示),
    //於迴圈中以params失敗(與kind無效同為整組跳過), 不reject
    providers = providers.map(([p, i]) => {
        let r = readCallerObj(p, `providers[${i}]`)
        return r.ok ? fixPaths(r.value, entryBase) : Object.assign(Object.create(null), { [ENTRY_ERR]: r.msg }) //無原型(不可讀之條目亦不被污染之Object.prototype影響)
    })
    if (providers.length === 0) {
        return { ...getErrorResult('providers must be a non-empty array'), tried: [] }
    }

    //budgetMs, 執行期之剩餘時間(castBudgetMs, 主控裁示D11甲): 有限數或數字字串有效, ≤0為已無時間(不送出、budget exhausted)、小數向下取整; +Infinity、未給、非數值為不限
    let budgetMs = castBudgetMs(get(opt, 'budgetMs', null))
    let deadline = (budgetMs === null) ? null : Date.now() + budgetMs

    //rd, 次數與毫秒類鍵之讀取器(快照上、不提示)
    let rd = quietReader(opt)

    //minAttemptMs, 無效回退預設20000
    let minAttemptMs = rd.int('minAttemptMs', DEFAULT_MIN_ATTEMPT_MS, { min: 1 })

    //state與saveState, store須同時具get與set函數才視為有效, 否則用行程內記憶體
    let { state, saveState } = initState(get(opt, 'store', null))

    //cooldownMs, 無效視為0＝不啟用(現行行為零改變)
    let cooldownMs = rd.int('cooldownMs', 0, { min: 1 })

    //冷卻加長(Gitea #130): cooldownGrowth(≥1, 預設1＝視窗恆為cooldownMs)非預期之值用預設(K3); cooldownMaxMs(預設24小時, 小於cooldownMs取cooldownMs)給了而無效者已於上方拒收; 見cooling.mjs
    let coolCfg = coolCfgOf({ cooldownMs, cooldownGrowth: get(opt, 'cooldownGrowth', null), cooldownMaxMs: get(opt, 'cooldownMaxMs', null) })

    //coolAfterFails, 持久連敗之門檻(正整數), 無效視為0＝不計數; 僅cooldownMs>0時有效
    let coolAfterFails = rd.int('coolAfterFails', 0, { use: 'count', min: 1 }) //次數類: iseint count且至少1才採用(帳本R-COUNT-1)

    //envDown, 呼叫端提供之環境歸因(async () => Boolean, 如本機斷網), 整鏈皆敗且有實際嘗試時於回傳前詢問一次; 非函數視為未給
    let envDown = get(opt, 'envDown', null)
    if (!isfun(envDown)) {
        envDown = null
    }

    //coolDetect, 冷卻觸發之注入判定(CLI類限流簽章由呼叫端維護, 見檔頭), 僅cooldownMs>0時有意義
    let coolDetect = get(opt, 'coolDetect', null)
    if (!isfun(coolDetect)) {
        coolDetect = null
    }

    //shouldStop, 中止判定, 於每次嘗試之間檢查; 回調拋出例外視同false(不中止), 不得中斷主流程
    let shouldStop = get(opt, 'shouldStop', null)
    if (!isfun(shouldStop)) {
        shouldStop = null
    }
    let stopRequested = () => {
        if (shouldStop === null) {
            return false
        }
        let h = callHookSync(() => shouldStop()) //同步契約: 拋錯或回傳Promise(承接其rejection)皆視同false
        return h.state === 'value' && h.value === true
    }

    //供應商冷卻: 冷卻中的條目降至鏈尾(細節見reorderByCooling)
    if (cooldownMs > 0) {
        providers = reorderByCooling(providers, state, coolCfg, saveState)
    }

    //onEvent, 回調拋出例外不得中斷主流程
    let onEvent = get(opt, 'onEvent', null)
    let emit = (ev) => {
        if (isfun(onEvent)) {
            callHookSync(() => onEvent(ev)) //拋錯與rejection皆不影響主流程
        }
    }

    //sharedOpt, 剔除fallback層自用鍵後作為各attempt共用預設, 條目覆寫之
    //(無原型: lodash omit之結果為一般物件, 其後讀未給之鍵會讀到被污染之Object.prototype; 2026-12-14 dai1158第1158、1159項)
    let sharedOpt = fixPaths(omitOwn(opt, FALLBACK_KEYS), pathBase)

    //quotaGate(用量門檻: OpenCode Go見goQuotaGate.mjs, 訂閱類claude／codex／antigravity見subQuotaGate.mjs): 呼叫層設定, 條目之同名鍵覆寫; 為本層自用鍵, 不轉傳轉接器
    let quotaGateRaw = get(opt, 'quotaGate', undefined)

    //goKeyOrder(多把Go金鑰之嘗試順序; 見goQuotaGate.mjs檔頭【多把金鑰之嘗試順序】): 呼叫層設定, 條目之同名鍵優先(逐層判定, 無效值視為該層未給); 為本層自用鍵, 不轉傳轉接器
    let goKeyOrderRaw = get(opt, 'goKeyOrder', undefined)

    //quotaUntilOf, 訂閱類條目失敗後由結果判定重置時刻之注入函數(同coolDetect之哲學: agy額度字樣本套件未內建、不猜, 由觀察到字樣的呼叫端維護; claude、codex由轉接器判定); 非函數視為未給
    let quotaUntilOf = get(opt, 'quotaUntilOf', null)
    if (!isfun(quotaUntilOf)) {
        quotaUntilOf = null
    }

    let tried = []
    let lastResult = null
    let lastMeta = null

    //deadKeys, 本次呼叫內已知「沒額度」之金鑰(指紋 → 該次失敗結果): Anthropic官方端點範圍內之後續條目遇它直接略過(見檔頭【failureKind處置】)
    //exhaustedKeys, 本次呼叫內「組內每一把皆沒額度」之條目(id → 金鑰數)
    let deadKeys = new Map()
    let exhaustedKeys = new Map()

    //本次呼叫之冷卻與連敗紀錄(見檔頭【供應商冷卻】、cooling.mjs): coolW(本次寫入而改變了n或reason之條目 → { n0〔本次首次寫入前之n, 新建為0〕, r0〔同時之reason〕, reason〔本次最後寫入之reason〕,
    //inc〔本次是否已+1或新建; 為真者其後同一呼叫之觸發不再+1——外審terra F06〕 }; 固定視窗之原因〔quota、budget〕於視窗外只改寫reason而不動n, 亦須記入)、incK(本次連敗遞增之條目 → 遞增次數)
    //供envDown為真時不落定(以「減去本次之增量」還原, 不以舊值覆寫, 免覆蓋並行呼叫之變更——terra F03);
    //cooledIds, 本次已發出條目層cooled事件之條目(每次呼叫每條目至多一則; 內建觸發先於streak)
    let coolW = new Map()
    let incK = new Map()
    let cooledIds = new Set()
    let attemptsSent = 0 //本次呼叫實際送出之嘗試數(不含未送出之params／spawn／aborted; 供鏈首例外與envDown之「有實際嘗試」——terra F04)

    let contextIds = new Set() //因脈絡超限而跳過之opencode條目id

    //withSkipped, 失敗結果(含budget-out、budget-cut、中止、脈絡過長之提前返回)皆帶已累積之quotaExhausted與contextTooLong, 各僅有時才帶
    let withSkipped = (out) => ({
        ...out,
        ...(exhaustedKeys.size > 0 ? { quotaExhausted: [...exhaustedKeys.keys()] } : {}),
        ...(contextIds.size > 0 ? { contextTooLong: [...contextIds] } : {}),
    })

    //coolNow, 以同一規則寫入條目冷卻(cooling.mjs之applyCool; 本次已+1者不再+1)並寫回, 回傳寫入結果或null
    let coolNow = (id, reason) => {
        let prev = coolW.get(id)
        let w = applyCool(state, id, reason, coolCfg, Date.now(), prev !== undefined && prev.inc)
        if (w === null) {
            return null
        }
        let inc = w.incremented || w.n0 === 0
        if (prev !== undefined) {
            prev.reason = w.rec.reason
            prev.inc = prev.inc || inc
        }
        else if (inc || w.rec.reason !== w.r0) {
            coolW.set(id, { n0: w.n0, r0: w.r0, reason: w.rec.reason, inc })
        }
        saveState()
        return w
    }

    //capWait, 有期限時等候額度閘(用量查詢)以剩餘預算為上限(逾時視同判定失敗而不擋; 查詢本身於背景完成並照常快取), 無期限照舊等候
    let capWait = async (thunk) => {
        if (deadline === null) {
            return thunk()
        }
        let w = await awaitUserFn(thunk, Math.max(deadline - Date.now(), 1))
        return w.state === 'value' ? w.value : null
    }

    //逐群組(宣告順序即優先序), 單向單輪不回頭
    for (let ig = 0; ig < providers.length; ig++) {
        //entry, 已於迴圈前物化; 不可讀者帶ENTRY_ERR, 本條目以params失敗
        let entry = providers[ig]
        let entryErr = entry[ENTRY_ERR] || ''

        //id, 無效回退條目索引字串; idExplicit供冷卻機制判別(索引式id不參與冷卻)
        let id = get(entry, 'id', null)
        let idExplicit = isestr(id)
        if (!idExplicit) {
            id = String(ig)
        }

        //kind與model僅供事件與回傳meta, kind有效性由dispatchAi判定
        let kind = get(entry, 'kind', null)
        let model = get(entry, 'model', null)

        //keys, 濾除非有效字串, 未給(undefined、null、[]、陣列內全為''／null／undefined)視同未給(登入態單一虛擬金鑰);
        //給了而無效(非陣列、不可讀、含「非空且非原始字串」之元素而濾後無有效字串者)即本條目以params失敗, 不起子進程、不送請求、不改走他種計費(帳本R-KEYOPT-1; 判定見readKeyOpt.mjs)
        let rkeys = readKeys(get(entry, 'keys', null))
        let keys = rkeys.keys
        let nk = keys.length
        if (entryErr === '' && rkeys.err !== '') {
            entryErr = rkeys.err
        }

        //entryOpt, 剔除條目自用鍵後即該條目之opt
        let entryOpt = omitOwn(entry, ENTRY_KEYS)

        //游標, 逐群組記錄, 以現行keys長度取模自癒(金鑰陣列改動時不出界)
        let cursor = 0
        if (nk > 0) {
            let c = get(state.cursors, id, 0)
            cursor = iseint(c, { use: 'index' }) ? cdbl(c) % nk : 0 //游標為索引類: iseint index才採用(用轉換值), 其餘從第一把起(修前Infinity轉1.8e308取模得非0; 帳本R-COUNT-1)
        }

        //組內逐把嘗試, 每把至多一次, 全敗即組盡遞補下一組
        //order, 金鑰嘗試順序(自游標起算之輪替; 無keys為單一虛擬金鑰null); 屬Anthropic官方端點範圍且cooldownMs>0時,
        //冷卻中(沒額度)的金鑰移到組內最後(只降序不移除, 見檔頭【failureKind處置】); 其餘情形與此前完全相同
        let order = []
        if (nk > 0) {
            for (let a = 0; a < nk; a++) {
                order.push((cursor + a) % nk)
            }
        }
        else {
            order.push(null)
        }
        //trusted, keys[]即實際認證身分(headers未覆寫認證標頭)才可由失敗推論「該把沒額度」並累計quotaExhausted; scoped, 另須打向官方端點才與他條目共享沒額度紀錄(略過／金鑰冷卻)
        let entryAttemptOpt = mergeOwn(sharedOpt, entryOpt) //共用 <- 條目; 條目之值為undefined視為未給, 不蓋掉共用值(K3; 修前展開語法會以undefined蓋掉), 防寫鎖之鍵給null亦同, 無原型

        //單一金鑰(opt.key, 共用或條目層)給了而無效: 同keys, 該條目以params失敗(不起用量查詢、不起子進程、不送請求); 有keys時各把金鑰覆寫opt.key故不判; 只判吃key之kind(codex／antigravity無金鑰概念)
        if (entryErr === '' && nk === 0 && isestr(kind) && KEY_KINDS.has(kind)) {
            entryErr = readKey(get(entryAttemptOpt, 'key', null)).err
        }

        //轉接器之安全相關純量opt(exe、cwd、sandbox、skipPermissions、addDirs、baseURL、cleanCodexRefs、四家CLI之env〔含各變數之值〕與extraArgs、claude與agy之readOnly、opencode之useStoredAuth與provider)與影響計費之opt(四家CLI與typesafe之model、claude與agy之effort、opencode之outputTokenMax、claude之crossCheck與fetch、anthropic之effort與fetch、REST之body、opencode之config; 規則11、13)給了而無效, 或claude之extraArgs含與readOnly、effort衝突之旗標: 轉接器本就會以params拒絕, 於此先判(單一來源readSafeOpt.mjs之checkSafeOpts),
        //令此類未送出之失敗同條目層params失敗不發try事件(不入onUsage／createUsageCounter之帳; 帳本R-SAFEOPT-1之C1); keyed: 該條目有有效之keys(provider無效且有金鑰才拒絕, 見readProviderOpt)
        if (entryErr === '' && isestr(kind)) {
            entryErr = checkSafeOpts(kind, entryAttemptOpt, { keyed: nk > 0, promptLength: prompt.length })
        }
        //以下各項(金鑰共享略過與冷卻、用量門檻)皆以entryErr為空為前提: 條目已判params失敗者不查用量、不起子進程、不送請求, 亦不因額度或金鑰狀態改變其錯誤類別(帳本R-SAFEOPT-1規則14)
        let trusted = entryErr === '' && nk > 0 && keysAreActualAuth(entryAttemptOpt)
        let scoped = trusted && isOfficialAnthropicEntry(entryAttemptOpt)

        //Go用量冷卻設定(僅Go條目且有金鑰才有; 條目之quotaGate優先於呼叫層, false關閉)
        let quotaGateEntry = get(entry, 'quotaGate', undefined)
        let qg = (entryErr === '' && nk > 0 && isGoEntry(entryAttemptOpt)) ? resolveQuotaGate(quotaGateEntry !== undefined ? quotaGateEntry : quotaGateRaw) : null

        //訂閱類用量門檻設定(僅claude無金鑰者、codex、antigravity才有; 同一個quotaGate鍵, 條目優先於呼叫層, false關閉; 預設只作用於真的該CLI, 見subQuotaGate.mjs)
        let sq = entryErr !== '' ? null : resolveSubQuotaGate(quotaGateEntry !== undefined ? quotaGateEntry : quotaGateRaw, entryAttemptOpt, nk, id, idExplicit)
        let fps = []
        if (scoped) {

            //指紋於組前一次算好; 任一把無法算(畸形金鑰物件)則本組不參與金鑰層級的略過與冷卻(保守退回既有處置)
            try {
                fps = keys.map((k) => keyFingerprint(k))
            }
            catch {
                scoped = false
            }
        }
        let fpOf = (ki) => fps[ki]
        if (scoped && cooldownMs > 0) {
            order = reorderKeysByCooling(order, fpOf, state, cooldownMs, saveState)
        }

        //goKeyOrder 'monthlyReset'(預設; 帳本R-GOKEYORDER-1): Go條目有2把以上金鑰且用量門檻開啟(qg非null: 有keys、Go條目、quotaGate未關閉)時, 嘗試前先並行查各把用量(沿用goQuotaGate之快取與並行共用: 同一把cacheMs內不重查),
        //依月視窗重置時刻由早到晚排序(缺漏者排後、同時刻或皆缺漏維持給定順序), 排序結果即嘗試順序(不套游標輪替; 'given'維持游標輪替); 條目已判params失敗者(entryErr非空)不起用量查詢;
        //查詢之等候以預算為上限(見下orderWaitMs; 逾時或判定失敗之金鑰視同查不到重置時刻); 達門檻或被限之金鑰照舊於下方迴圈被略過, 排序只決定先試哪一把
        //freshIdx: 本次呼叫之排序階段親自查詢(非取自快取)而成功之金鑰索引, 使下方迴圈判定時quota-skip事件之cached維持「本次親自查詢為false」之既有語意(迴圈內之判定取自剛填之快取); 查詢失敗者於此處即發quota-gate-error(其後取自快取不再重發)
        //排序階段之預算(外審da977#1、#2): 預算檢查先於額度閘(DA-3)——剩餘不足一次最低嘗試(minAttemptMs)即不排序、不查用量(由下方迴圈首把回budget-out);
        //有期限時等候上限為「剩餘扣minAttemptMs之盈餘」之半(至少1毫秒), 另一半與minAttemptMs留給首次嘗試, 使一把懸置之查詢不致讓全部金鑰零嘗試即budget-out(逾時者視同查不到重置時刻、排在有值者之後);
        //已要求中止(shouldStop)者亦不排序、不查用量(由下方迴圈首把於嘗試邊界回aborted); stopRequested置於條件最後, 'given'與其餘不排序之情形不呼叫shouldStop(其呼叫次數與修前相同)
        let orderWaitMs = deadline === null ? Infinity : orderWaitMsOf(deadline - Date.now(), minAttemptMs) //Infinity: 無期限不設上限; null: 剩餘不足一次最低嘗試而不排序(見goQuotaGate.mjs orderWaitMsOf)
        let freshIdx = new Set()
        if (qg !== null && nk >= 2 && entryErr === '' && orderWaitMs !== null && resolveGoKeyOrder(get(entry, 'goKeyOrder', undefined), goKeyOrderRaw) === 'monthlyReset' && !stopRequested()) {
            let ds = await Promise.all(keys.map(async (k) => {
                try {
                    if (orderWaitMs === Infinity) {
                        return await checkGoQuota(qg, k)
                    }
                    let w = await awaitUserFn(() => checkGoQuota(qg, k), orderWaitMs) //逾時不取消查詢(背景完成並照常快取), 判定失敗或逾時皆null
                    return w.state === 'value' ? w.value : null
                }
                catch {
                    return null //checkGoQuota不reject(除使用端注入之now拋錯), 此為最後防線: 判定失敗之金鑰視同查不到重置時刻
                }
            }))
            ds.forEach((d, ki) => {
                if (d !== null && d.reason === 'error' && d.cached === false) {
                    emit({ type: 'quota-gate-error', providerId: id, keyIndex: ki, keyId: `${id}#${ki}`, errorType: d.errorType, code: d.code })
                }
                else if (d !== null && d.cached === false) {
                    freshIdx.add(ki)
                }
            })
            order = orderGoKeys(ds)

            //事件key-order: 只帶金鑰序號(keyIndex)與其月視窗重置時刻(ISO字串或null), 不帶金鑰與其指紋
            let resetOf = (ki) => {
                let ms = monthlyResetMsOf(ds[ki])
                return ms === null ? null : new Date(ms).toISOString()
            }
            emit({ type: 'key-order', providerId: id, mode: 'monthlyReset', order: order.map((ki) => ({ keyIndex: ki, resetsAt: resetOf(ki) })) })
        }
        let noCreditIdx = new Set() //本組內已知沒額度之金鑰索引(本次嘗試失敗者，或本次呼叫內已知而略過者)
        let adapterQuota = false //本組之實際嘗試由轉接器回報額度用盡(errorType 'quota'、failureKind 'no-credit'; 見檔頭【轉接器回報之額度用盡】)
        let ledgeredQuota = false //本組之嘗試為額度用盡(errorType 'quota')且已記入額度帳entry:<id>(訂閱claude、codex; 排程第1467、1488項): 由帳略過至重置時刻, 不另以持久連敗寫條目冷卻
        let skipGroup = false
        let groupStart = tried.length //本組於tried之起點, 供組盡事件取本組各次嘗試
        for (let a = 0; a < order.length && !skipGroup; a++) {

            //中止檢查(嘗試邊界): 成果已無人接收時止損, 不中止進行中之嘗試(見檔頭【中止】); 置於略過判定之前(2026-10-25外審#13: 全部略過之條目亦須遵守)
            if (stopRequested()) {
                emit({ type: 'aborted', providerId: id, keyIndex: null, keyId: id })
                tried.push({ providerId: id, keyIndex: null, keyId: id, outcome: 'aborted' })
                return withSkipped({ ...getErrorResult('ABORTED', 'aborted'), tried })
            }

            //keyIndex, 無keys時為null
            let keyIndex = order[a]
            let keyId = (keyIndex === null) ? id : `${id}#${keyIndex}`

            //本次呼叫內已知沒額度之金鑰(先前條目已證實, 同為Anthropic官方端點共用額度池): 略過不送請求;
            //最終結果改以合成之失敗結果表示(只帶錯誤字樣、errorType與failureKind，不帶他家轉接器之stdout／stderr／code／pid；skippedFrom標明證據來自哪個條目，2026-10-25外審#12)
            if (scoped) {
                let dead = deadKeys.get(fpOf(keyIndex))
                if (dead !== undefined) {
                    emit({ type: 'skip-key', providerId: id, keyIndex, keyId, failureKind: 'no-credit', error: dead.r.error, evidenceFrom: dead.providerId })
                    tried.push({ providerId: id, keyIndex, keyId, outcome: 'skip-key', failureKind: 'no-credit', error: dead.r.error, errorType: dead.r.errorType, evidenceFrom: dead.providerId })
                    noCreditIdx.add(keyIndex)
                    lastResult = {
                        ok: false,
                        stdout: '',
                        stderr: '',
                        code: null,
                        error: dead.r.error,
                        errorType: dead.r.errorType,
                        failureKind: 'no-credit',
                        ...(isestr(dead.r.failureDetail) ? { failureDetail: dead.r.failureDetail } : {}),
                        durationMs: 0,
                        attempts: 0,
                        skippedFrom: dead.providerId,
                    }
                    lastMeta = { providerId: id, keyIndex, kind, model }
                    continue
                }
            }

            //預算檢查先於額度閘(da402 DA-3): 剩餘不足一次最低嘗試即停止遞補回報預算用盡, 不再等候用量查詢(額度閘可能等候用量讀者)
            if (deadline !== null) {
                let remaining0 = deadline - Date.now()
                if (remaining0 < minAttemptMs) {
                    emit({ type: 'budget-out', providerId: id, keyIndex, keyId, remainingMs: remaining0 })
                    tried.push({ providerId: id, keyIndex, keyId, outcome: 'budget-out' })
                    return withSkipped({ ...getErrorResult('budget exhausted', 'budget'), tried })
                }
            }

            //用量門檻之略過(Go與訂閱類共用): 事件quota-skip、tried記quota-skip、併入noCreditIdx、合成之失敗結果(不掛他家轉接器之stdout／stderr／code／pid)
            let skipByQuota = (d, err, source) => {
                emit({ type: 'quota-skip', providerId: id, keyIndex, keyId, windows: d.windows, until: d.until, cached: d.cached, source, error: err })
                tried.push({ providerId: id, keyIndex, keyId, outcome: 'quota-skip', failureKind: 'no-credit', errorType: 'quota', error: err, windows: d.windows, until: d.until, source })
                noCreditIdx.add(keyIndex)
                lastResult = {
                    ok: false,
                    stdout: '',
                    stderr: '',
                    code: null,
                    error: err,
                    errorType: 'quota',
                    failureKind: 'no-credit',
                    failureDetail: err,
                    durationMs: 0,
                    attempts: 0,
                }
                lastMeta = { providerId: id, keyIndex, kind, model }
            }

            //Go用量冷卻: 該把金鑰所屬工作區之用量達門檻即略過、不派(查詢失敗、欄位缺少皆不擋, 見goQuotaGate.mjs); 查詢耗時發生在預算計算之前, 自然計入budgetMs;
            //略過視同該把「沒額度」(併入noCreditIdx: 組內每一把皆略過即quotaExhausted, 與既有沒額度處置同一套), 最終結果為合成之失敗結果(不掛他家轉接器之stdout／stderr／code／pid)
            if (qg !== null) {
                let d = null
                try {
                    d = await capWait(() => checkGoQuota(qg, keys[keyIndex])) //有期限時等候以剩餘預算為上限
                }
                catch {
                    d = null //checkGoQuota不reject, 此為最後防線: 判定失敗一律不擋
                }

                //排序階段(goKeyOrder 'monthlyReset')親自查詢之判定, 於此取自剛填之快取: 事件之cached仍標false(本次呼叫親自查詢; 修前之單把查詢語意)
                if (d !== null && d.cached === true && freshIdx.delete(keyIndex)) {
                    d = { ...d, cached: false }
                }
                if (d !== null && d.reason === 'error' && d.cached === false) {
                    emit({ type: 'quota-gate-error', providerId: id, keyIndex, keyId, errorType: d.errorType, code: d.code })
                }
                if (d !== null && d.blocked === true) {
                    let desc = d.windows.map((w) => `${w.name} ${w.percent === null ? 'rate-limited' : `${w.percent}%`}`).join(', ')
                    skipByQuota(d, `QUOTA_COOLDOWN: OpenCode Go usage at or above the limit (${desc}${d.until !== null ? `; resets at ${d.until}` : ''}); key skipped`, 'usage-api')
                    continue
                }
            }

            //訂閱類用量門檻(claude無金鑰者、codex、antigravity; 見subQuotaGate.mjs): 先看額度帳(store.quota, now<until即略過、不查不派), 再查用量讀者; 讀者失敗、未授權、欄位缺漏皆不擋(fail-open);
            //略過同上(合成失敗結果、不呼叫轉接器); 無金鑰故不影響quotaExhausted判定, 亦不寫條目冷卻(cooldownMs之既有語意不變)
            if (sq !== null) {
                let d = null
                try {
                    d = await capWait(() => subGateDecide(sq, state, saveState)) //有期限時等候以剩餘預算為上限
                }
                catch {
                    d = null //subGateDecide不reject, 此為最後防線: 判定失敗一律不擋
                }
                //帳經帳號比對或重探而作廢(2026-11-09 Gitea #116): 事件quota-ledger-void(reason account-changed／recheck-below; 帳號欄只有雜湊前8碼, 不含email), 先於略過／照派之事件
                if (d !== null && Array.isArray(d.ledgerVoided)) {
                    for (let v of d.ledgerVoided) {
                        emit({ type: 'quota-ledger-void', providerId: id, keyIndex, keyId, key: v.key, reason: v.reason, until: v.until, source: v.source, accountFrom: v.accountFrom, accountTo: v.accountTo })
                    }
                }
                if (d !== null && d.reason === 'error' && d.cached === false) {
                    emit({ type: 'quota-gate-error', providerId: id, keyIndex, keyId, errorType: d.errorType, code: d.code })
                }
                if (d !== null && d.blocked === true) {
                    skipByQuota(d, d.error, d.source)
                    continue
                }
            }

            //attemptOpt, 共用預設 <- 條目覆寫 <- 本把金鑰
            let attemptOpt = mergeOwn(sharedOpt, entryOpt) //同entryAttemptOpt(undefined視為未給; 無原型)
            if (isestr(kind) && Object.hasOwn(KIND_CLI, kind) && get(attemptOpt, 'cwd', null) === null && pathBase !== null) {
                attemptOpt.cwd = pathBase //未給cwd者固定為呼叫當時之工作目錄, 不隨各次嘗試當時者改變
            }
            if (nk > 0) {
                attemptOpt.key = keys[keyIndex]
            }

            //有效timeout, 有預算時以剩餘預算封頂; entryTimeout為條目自己之逾時(封頂前), 供轉接器標記與本層判定封頂逾時(budget-cut)
            //逐層判定(條目 → 共用 → 預設): 條目自帶之timeoutMs無效(超過計時器上限、Infinity等)者視為未給而落到共用值, 不以無效值遮蔽有效之共用值(同resolveCatalogue之timeoutPatch逐層落下)
            let entryTimeout = readTimerMs(entryOpt, 'timeoutMs', readTimerMs(sharedOpt, 'timeoutMs', DEFAULT_TIMEOUT_MS))
            let effTimeout = entryTimeout
            if (deadline !== null) {
                let remaining = deadline - Date.now()

                //剩餘不足一次最低嘗試, 停止遞補回報預算用盡(額度閘之等候可能用掉預算, 故此處再判一次)
                if (remaining < minAttemptMs) {
                    emit({ type: 'budget-out', providerId: id, keyIndex, keyId, remainingMs: remaining })
                    tried.push({ providerId: id, keyIndex, keyId, outcome: 'budget-out' })
                    return withSkipped({ ...getErrorResult('budget exhausted', 'budget'), tried })
                }
                effTimeout = Math.min(effTimeout, remaining)

                //期限提示(內部鍵, 見attemptDeadline.mjs): 所有轉接器(CLI經runExecCli、REST四家)之重試受期限約束, 並由封頂發生處標記cutByDeadline
                attemptOpt.attemptHints = { deadlineAt: deadline, minAttemptMs, entryTimeoutMs: entryTimeout }
            }
            attemptOpt.timeoutMs = effTimeout

            //spawnGate提示(僅CLI類且未關閉守門): 令spawn前之守門等待可被shouldStop中止、並計入budgetMs(等待不超過deadline減minAttemptMs, 放行後該次timeoutMs以剩餘預算封頂; 見cliSpawnGate.mjs【逾時歸屬】);
            //spawnGate之設定本身(maxCli等)由使用端經共用opt或條目給, 原樣轉傳轉接器
            if (isestr(kind) && Object.hasOwn(KIND_CLI, kind) && get(attemptOpt, 'spawnGate', undefined) !== false) {
                let hints = {}
                if (shouldStop !== null) {
                    hints.shouldStop = stopRequested
                }
                if (deadline !== null) {
                    hints.deadlineAt = deadline
                    hints.minAttemptMs = minAttemptMs
                }
                if (Object.keys(hints).length > 0) {
                    attemptOpt.spawnGateHints = hints
                }
            }

            //dispatch
            //條目層已判params失敗者(不可讀之條目、keys或key給了而無效等; entryErr非空)不起子行程、不送請求, 故不發try事件(帳本R-SAFEOPT-1, C1):
            //try事件之語意為「實際嘗試」, createAiCaller之onUsage與createUsageCounter皆於try入帳, 修前此類失敗亦入帳(用量被灌水); 失敗仍照常進tried與skip-group等後續事件(欄位含error)。
            //轉接器自身之params檢核(於dispatchAi內才得知, 如model缺漏、exe無效)發生於try之後, 事件發出時尚不可知, 不在此列(結果帶attempts 0可辨)
            if (entryErr === '') {
                emit({ type: 'try', providerId: id, keyIndex, keyId, kind, model })
            }
            let r = (entryErr !== '') ? getErrorResult(entryErr) : await dispatchAi(kind, prompt, attemptOpt)
            if (entryErr === '' && !(r.ok !== true && ['params', 'spawn', 'aborted'].includes(r.errorType))) {
                attemptsSent++ //實際送出(參數檢核失敗、子進程未能啟動、守門中止皆未送出)
            }

            //封頂標記(轉接器之內部欄位, 見attemptDeadline.mjs): 取出後自結果移除(不外流至tried與最終結果, 僅budget-cut之tried另記appliedTimeoutMs)
            let cutByDeadline = false
            let appliedTimeoutMs = null
            if (isobj(r) && (Object.hasOwn(r, 'cutByDeadline') || Object.hasOwn(r, 'appliedTimeoutMs'))) {
                cutByDeadline = r.cutByDeadline === true
                appliedTimeoutMs = castTimerMs(r.appliedTimeoutMs, null) //轉接器內部結果值(實際採用之逾時): 同timeoutMs判定(帳本R-TIMEOUT-1、R-COUNT-1)
                r = omit(r, ['cutByDeadline', 'appliedTimeoutMs'])
            }

            //spawn前之守門等待被shouldStop中止(只有cliSpawnGate會回errorType 'aborted'): 同嘗試邊界之中止, 不當作一般失敗換金鑰
            if (r.ok !== true && r.errorType === 'aborted') {
                emit({ type: 'aborted', providerId: id, keyIndex, keyId })
                tried.push({ providerId: id, keyIndex, keyId, outcome: 'aborted' })
                return withSkipped({ ...getErrorResult('ABORTED', 'aborted'), tried })
            }

            //成功, 推進游標(額度均攤)並回傳; 任一次成功立即解除該家冷卻(刪紀錄, n歸零)與持久連敗
            if (r.ok) {
                if (cooldownMs > 0 && idExplicit && state.cooling[id] !== undefined) {
                    delete state.cooling[id]
                    saveState()
                }
                if (idExplicit && resetStreak(state, id)) {
                    saveState()
                }
                if (nk > 0) {
                    state.cursors[id] = (keyIndex + 1) % nk
                    saveState()
                }

                //金鑰冷卻(沒額度)亦同: 該把成功即證明已恢復, 立即解除(只降序不移除、恢復即復位)
                if (scoped && cooldownMs > 0 && isobj(state.keyCooling) && state.keyCooling[fpOf(keyIndex)] !== undefined) {
                    try {
                        delete state.keyCooling[fpOf(keyIndex)]
                    }
                    catch {}
                    saveState()
                }
                emit({ type: 'ok', providerId: id, keyIndex, keyId, durationMs: r.durationMs })
                tried.push({ providerId: id, keyIndex, keyId, outcome: 'ok', durationMs: r.durationMs, ...(r.usage !== undefined ? { usage: r.usage } : {}), ...finOf(r), ...gwOf(r) })
                return { ...r, providerId: id, keyIndex, kind, model, tried }
            }

            //封頂逾時budget-cut(見檔頭【封頂逾時】; 帳本R-COOL-1): 嘗試以逾時結束(含驗證等待逾時), 且①整鏈預算確已用盡(剩餘 < minAttemptMs)、
            //②由封頂發生處(轉接器之重試層)標記cutByDeadline(該次逾時由本層期限決定、先前重試未以足額逾時)、③差額(條目逾時 − 實給逾時) ≥ minAttemptMs——
            //屬呼叫端之時間, 非條目之故障: 不寫冷卻(鏈首例外)、不動n與連敗、不發skip-group／group-exhausted, 回budget exhausted(errorType 'budget')
            //轉接器已確認之額度用盡(errorType 'quota', 如終止失敗而等到被封頂之逾時)不判為budget-cut: 其原因已知, 照額度處置(外審terra #5)
            if (deadline !== null && judgeBudgetCut({ timeoutLike: isTimeoutLike(r) && r.errorType !== 'quota', cutByDeadline, remainingMs: deadline - Date.now(), entryTimeoutMs: entryTimeout, appliedTimeoutMs, minAttemptMs })) {
                let evc = { providerId: id, keyIndex, keyId, error: r.error, errorType: r.errorType, ...fkOf(r), appliedTimeoutMs, entryTimeoutMs: entryTimeout }
                emit({ type: 'budget-cut', ...evc, durationMs: r.durationMs })
                tried.push({ ...evc, outcome: 'budget-cut', stdout: r.stdout, stderr: r.stderr, durationMs: r.durationMs, ...(r.usage !== undefined ? { usage: r.usage } : {}), ...finOf(r), ...gwOf(r) })

                //鏈首例外(D1-b): 被封頂者為本次第一個實際嘗試(呼叫端之預算在結構上容不下鏈首之逾時)時, 以reason 'budget'降序一個固定視窗(不動n與連敗、不發組盡),
                //否則掛起之鏈首每次呼叫都吃光預算、遞補永遠輪不到; 後段被封頂者不降序
                if (attemptsSent === 1 && cooldownMs > 0 && idExplicit) {
                    let w = coolNow(id, 'budget')
                    if (w !== null && !cooledIds.has(id)) {
                        cooledIds.add(id)
                        emit({ type: 'cooled', providerId: id, keyIndex, keyId, error: r.error, cooldownMs: w.cooldownMs, n: w.rec.n, reason: 'budget', renewed: w.renewed })
                    }
                }
                return withSkipped({ ...getErrorResult('budget exhausted', 'budget'), tried })
            }

            //失敗分流
            lastResult = r
            lastMeta = { providerId: id, keyIndex, kind, model }

            //訂閱類條目之失敗結果若帶重置時刻(Claude Code官方額度字樣、claude與codex轉接器之limitUntil, 或呼叫端注入之opt.quotaUntilOf判定)即以entry:<id>入帳, 之後的呼叫(含下一個行程)在重置前直接略過;
            //本次嘗試之tried與下方失敗分流照舊(此處只多發一個source為limit-text的quota-skip事件); 不入帳者(無時刻、validation失敗、索引式id)完全不影響既有行為
            if (sq !== null) {
                let lt = learnQuotaFromFailure(sq, state, saveState, r, quotaUntilOf)
                if (lt !== null) {
                    ledgeredQuota = ledgeredQuota || r.errorType === 'quota'
                    emit({ type: 'quota-skip', providerId: id, keyIndex, keyId, windows: [], until: lt.until, cached: false, source: 'limit-text', error: lt.error })
                }
            }

            //failureKind(api-anthropic與claude帶key才有, 見檔頭【failureKind處置】), 無或非字串視為無
            let fk = get(r, 'failureKind', '')
            if (!isestr(fk)) {
                fk = ''
            }

            //脈絡過長: 同一請求換金鑰、換同脈絡上限之條目結果必然相同, 且後續條目之脈絡上限未知——立即結束整個呼叫並回明確錯誤, 是否改試更大脈絡之條目由呼叫端決定;
            //出自opencode條目者只跳過該條目(下方整組跳過), 續試後續條目(見檔頭【failureKind處置】)
            let isContextSkip = fk === 'context-too-long' && kind === 'opencode'
            if (isContextSkip) {
                contextIds.add(id)
            }
            else if (fk === 'context-too-long') {
                let evx = { providerId: id, keyIndex, keyId, error: r.error, errorType: r.errorType, ...fkOf(r), stdout: r.stdout, stderr: r.stderr }
                emit({ type: 'context-too-long', ...evx })
                tried.push({ ...evx, outcome: 'context-too-long', durationMs: r.durationMs, ...(r.usage !== undefined ? { usage: r.usage } : {}), ...finOf(r) })
                let why = (isestr(r.failureDetail) && r.failureDetail !== '') ? r.failureDetail : r.error

                //先前已確認額度用盡之供應商仍附上(2026-10-25外審二#5: 提前返回不得遺失已累積之quotaExhausted)
                return withSkipped({
                    ...r,
                    error: `CONTEXT_TOO_LONG: ${why} (not retried with other keys or providers; retry with a smaller prompt or a provider with a larger context window)`,
                    ...lastMeta,
                    tried,
                })
            }

            //沒額度: 記入本次呼叫之deadKeys(Anthropic官方端點範圍內, 後續條目略過該把); cooldownMs>0時另記金鑰冷卻(指紋, 不存金鑰本體)令之後的呼叫中該把降至組內最後;
            //認證被headers覆寫者(trusted為false)失敗與keys[]無關，不累計
            if (fk === 'no-credit' && nk > 0 && trusted) {
                noCreditIdx.add(keyIndex)
                if (scoped) {
                    let fp = fpOf(keyIndex)
                    deadKeys.set(fp, { r, providerId: id })
                    if (cooldownMs > 0) {
                        try {
                            if (!isobj(state.keyCooling)) {
                                state.keyCooling = {}
                            }
                            state.keyCooling[fp] = Date.now()
                        }
                        catch {} //凍結之state: 退化為只在本次呼叫內略過
                        saveState()
                        emit({ type: 'cooled', scope: 'key', providerId: id, keyIndex, keyId, error: r.error, cooldownMs, failureKind: fk })
                    }
                }
            }

            //冷卻觸發: 內建為限流(HTTP 429, 僅api類可偵測; 或failureKind為rate-limit——CLI類帶key者亦可, 不需coolDetect)與逾時(TIMEOUT開頭, CLI與api皆可)——
            //其餘失敗(金鑰無效/服務端錯誤)已有換金鑰換家機制處理, 納入冷卻反而誤傷;
            //CLI類限流簽章經coolDetect注入判定(呼叫端維護, 見檔頭), 拋出例外視同false; 內建先判、coolDetect後判, 兩者為「或」(疊加)
            //轉接器回報之額度用盡(實際送出之嘗試才有; 不論有無金鑰——免費池用盡與金鑰無關〔providers.mjs檔頭診斷段①: 匿名與兩把金鑰皆同〕, 外審terra #7／#8):
            //記下, 供冷卻原因(quota)、整組跳過(改派下一條目)與持久連敗之判定
            let isAdapterQuota = r.errorType === 'quota' && fk === 'no-credit'

            //訂閱(opencode-go)到頂(結果帶limitScope 'key'): 額度綁該把金鑰所屬之訂閱, 條目有金鑰且金鑰即實際認證(trusted)者走「該把沒額度 → 換組內下一把」(上方fk為no-credit之既有處置已併入noCreditIdx),
            //不整組跳過、不單獨寫條目冷卻(組內每一把皆到頂時由下方組盡處置寫reason 'quota')、不經coolDetect(同no-credit); 免費池用盡(無limitScope)與無金鑰條目維持整組跳過(見檔頭【轉接器回報之額度用盡】)
            //條件: trusted已含nk > 0(無金鑰條目無「下一把」可換); 另須條目給了provider(金鑰只在key與provider皆有效時才注入, 見dispatchOpencode【provider與model必須配對】——
            //未給provider者各把金鑰皆沿用同一份登入態, 換鑰只會再試同一個訂閱; 外審terra #1)
            let isKeyQuota = isAdapterQuota && r.limitScope === 'key' && trusted && isestr(get(attemptOpt, 'provider', null))
            if (isAdapterQuota && !isKeyQuota) {
                adapterQuota = true
            }
            if (cooldownMs > 0 && idExplicit) {
                //限流: 有failureKind者只認'rate-limit'(月花費上限之429是沒額度，不是限流——2026-10-25外審#11, 與CLI路徑對稱); 無failureKind之其他kind維持HTTP 429判準
                //額度用盡(轉接器回報): reason 'quota'(固定視窗, 同整組沒額度; 2026-11-15 wda156), 內建觸發先於coolDetect;
                //先於逾時判定——終止失敗而等到逾時者(error以TIMEOUT開頭但errorType為quota)仍以額度之固定視窗冷卻, 不降格為可加長之timeout(外審agy-hydrogen #9)
                //金鑰層級之額度用盡(isKeyQuota)不在此冷卻條目(原因見上), 亦不降格為timeout
                let isRateLimit = (fk !== '') ? (fk === 'rate-limit') : (r.code === 429)
                let isTimeout = isTimeoutFail(r)
                let coolReason = isRateLimit ? 'rate-limit' : (isKeyQuota ? '' : (isAdapterQuota ? 'quota' : (isTimeout ? 'timeout' : '')))
                if (coolReason === '' && coolDetect !== null && !isKeyQuota) {
                    let h = callHookSync(() => coolDetect(r)) //同步契約: 拋錯或回傳Promise(承接其rejection)皆視同false
                    coolReason = (h.state === 'value' && h.value === true) ? 'detect' : ''
                }
                if (coolReason !== '') {

                    //寫入同一規則之冷卻紀錄(視窗內只更新at、視窗外n+1、本次已+1者不再+1); 每次呼叫每條目至多一則cooled事件, 帶本次有效視窗、n與reason
                    let w = coolNow(id, coolReason)
                    if (w !== null && !cooledIds.has(id)) {
                        cooledIds.add(id)
                        emit({ type: 'cooled', providerId: id, keyIndex, keyId, error: r.error, cooldownMs: w.cooldownMs, n: w.rec.n, reason: coolReason, renewed: w.renewed })
                    }
                }
            }

            //失敗事件與tried一併帶被拒回覆(stdout)與錯誤輸出(stderr), 供呼叫端診斷失敗原因
            //(如驗證失敗時模型究竟回了什麼); 兩者於失敗路徑已由轉接器截斷(≤500/1000字元), 不會過大
            if (!isKeyQuota && (isKeyIndependentFail(r) || isAdapterQuota || isContextSkip)) {

                //與金鑰無關, 整組跳過(含轉接器回報之免費池用盡與opencode條目之脈絡超限: 改派下一條目, 不試組內其他金鑰);
                //金鑰層級之額度用盡(isKeyQuota, 訂閱到頂)先於上列判定、不在此, 走下方換下一把——該結果已由錯誤列確認為該把訂閱之額度, 即使error因終止失敗而以TIMEOUT開頭
                //或帶截斷旗標, 其成因亦非「同服務卡住」或「換鑰結果必然相同」(外審terra #2／#4)
                emit({ type: 'skip-group', providerId: id, keyIndex, keyId, error: r.error, errorType: r.errorType, ...fkOf(r), stdout: r.stdout, stderr: r.stderr })
                tried.push({ providerId: id, keyIndex, keyId, outcome: 'skip-group', error: r.error, errorType: r.errorType, ...fkOf(r), stdout: r.stdout, stderr: r.stderr, durationMs: r.durationMs, ...(r.usage !== undefined ? { usage: r.usage } : {}), ...finOf(r), ...gwOf(r) })
                skipGroup = true
            }
            else {

                //其餘(含額度上限/金鑰無效/未分類), 換組內下一把, 不記憶不停用
                emit({ type: 'next-key', providerId: id, keyIndex, keyId, error: r.error, errorType: r.errorType, ...fkOf(r), stdout: r.stdout, stderr: r.stderr })
                tried.push({ providerId: id, keyIndex, keyId, outcome: 'next-key', error: r.error, errorType: r.errorType, ...fkOf(r), stdout: r.stdout, stderr: r.stderr, durationMs: r.durationMs, ...(r.usage !== undefined ? { usage: r.usage } : {}), ...finOf(r), ...gwOf(r) })
            }

        }

        //組盡: 走到這裡即本組未成交且已試完(成交、預算用盡、中止皆於迴圈內回傳), 每次呼叫每組恰發一次(見檔頭【組盡事件】)
        //att, 本組實際送出之嘗試(略過已知沒額度之金鑰者skip-key不算嘗試)
        let tg = tried.slice(groupStart)
        let att = tg.filter((t) => t.outcome !== 'skip-key' && t.outcome !== 'quota-skip')

        //quotaExhausted, 組內每一把金鑰皆沒額度(本次嘗試失敗，或本次呼叫內已證實而略過)——該供應商額度用盡; 部分沒額度（其餘為限流、金鑰無效等）不算
        let quotaExhausted = !skipGroup && nk > 0 && noCreditIdx.size === nk
        if (quotaExhausted) {
            exhaustedKeys.set(id, nk)
            if (cooldownMs > 0 && idExplicit) {

                //整組沒額度: 條目降至鏈尾(只降序不移除, 任一次成功立即解除), 之後的呼叫先試其他供應商;
                //reason 'quota'為固定視窗原因(不動n, 視窗恆為cooldownMs; 額度用盡逐日發生, 加長會逐日累加n), 凍結之state退化為不記條目冷卻(同金鑰冷卻之處理)
                let w = coolNow(id, 'quota')
                if (!cooledIds.has(id)) {
                    cooledIds.add(id)
                    emit({ type: 'cooled', scope: 'entry', providerId: id, keyIndex: null, keyId: id, error: get(lastResult, 'error', ''), cooldownMs: w !== null ? w.cooldownMs : cooldownMs, ...(w !== null ? { n: w.rec.n, renewed: w.renewed } : {}), reason: 'quota', failureKind: 'no-credit' }) //寫不進(凍結之state)時無紀錄可言: n與renewed皆不帶
                }
            }
        }
        emit({
            type: 'group-exhausted',
            providerId: id,
            keyIndex: null,
            keyId: id,
            keys: nk, //有效金鑰數(同上方濾法), 0代表登入態之單一虛擬金鑰
            attempted: att.length, //本組實際送出之嘗試數
            by: skipGroup ? 'skip-group' : 'all-keys', //以與金鑰無關之失敗收尾, 或每把皆換鑰失敗
            errorTypes: att.map((t) => t.errorType), //本組各次嘗試之errorType, 依嘗試順序
            error: get(lastResult, 'error', ''), //本組最後一次嘗試之錯誤
            ...(tg.some((t) => isestr(t.failureKind)) ? { failureKinds: tg.map((t) => t.failureKind || '') } : {}), //本組各次紀錄之failureKind(含略過者; 無細分類時不出現此鍵)
            ...(quotaExhausted ? { quotaExhausted: true } : {}), //組內每一把皆沒額度: 該供應商額度用盡
        })

        //持久連敗(見檔頭【持久連敗】; 帳本R-COOL-3): 組盡且實際送出之嘗試數>0、各次型別不全為params、非整組沒額度者+1(存於store, 跨行程累計);
        //達coolAfterFails即以reason 'streak'觸發冷卻(本次已有內建觸發之cooled者只累計不再發); 觸發後不歸零, 其後每次再敗皆重申
        //轉接器回報額度用盡(adapterQuota)同整組沒額度, 不計連敗(額度用盡逐日發生, 計入會令其後之一般失敗被加長視窗); 已記入額度帳之訂閱額度用盡(ledgeredQuota)同此
        let counted = att.map((t) => t.errorType).filter((t) => t !== 'params')
        if (cooldownMs > 0 && coolAfterFails > 0 && idExplicit && att.length > 0 && counted.length > 0 && !quotaExhausted && !adapterQuota && !ledgeredQuota) {
            let s = incStreak(state, id, Date.now())
            if (s !== null) {
                incK.set(id, (incK.get(id) || 0) + 1)
                saveState()
                if (s.k >= coolAfterFails && !cooledIds.has(id)) {
                    let w = coolNow(id, 'streak')
                    if (w !== null) {
                        cooledIds.add(id)
                        emit({
                            type: 'cooled',
                            providerId: id,
                            keyIndex: null,
                            keyId: id,
                            error: get(lastResult, 'error', ''),
                            cooldownMs: w.cooldownMs,
                            n: w.rec.n,
                            reason: 'streak',
                            renewed: w.renewed, //寫入前已在有效視窗內(視窗內之重申)
                            streak: s.k, //持久連敗次數(達門檻後不歸零)
                            errorType: counted[counted.length - 1], //本組最後一個計入之型別
                            keys: nk, //有效金鑰數(同組盡事件)
                            attempted: att.length, //本組實際送出之嘗試數
                        })
                    }
                }
            }
        }
    }

    //全數失敗, 回傳最後一筆失敗結果(含其errorType)與完整歷程
    let r = lastResult || getErrorResult('all providers failed', 'exec')
    let out = { ...r, ...(lastMeta || {}), tried }

    //環境歸因(envDown, 見檔頭【持久連敗】): 整鏈皆敗且有實際嘗試時詢問呼叫端一次(拋錯、reject、逾時、非true皆視為否; 等待上限5秒);
    //等待不以剩餘預算封頂(2026-11-11 di402b, 主控裁示甲): 環境歸因屬整鏈結束後之記帳, 而呼叫端之預算恆為各條目逾時之和或更小,
    //斷網時條目常等滿逾時、整鏈結束時剩餘 ≈ 0, 若以剩餘封頂則呼叫端之真實探測(數十毫秒至數秒)來不及回覆即視同「通」, 斷網被計為條目故障(取代terra F17之封頂);
    //為真即本次所做之n遞增與連敗遞增不落定(冷卻時間戳保留; 斷網時各條目同受、順序不變), 結果帶envDown: true。
    //還原以「減去本次之增量」為之(本次遞增者n−1、k−本次遞增數), 且紀錄已被他呼叫刪除(成交)者不復活——等待期間並行之呼叫可能已改動同一條目(terra F03);
    //本次寫入之reason仍為現值時一併還原為寫入前之reason(如過期之quota紀錄遇限流, 不落定後仍為quota之固定視窗——terra F08); n未變而只改寫reason者亦同
    //(過期之timeout紀錄遇整組沒額度, 不落定後仍為timeout之加長視窗)
    if (envDown !== null && attemptsSent > 0) {
        let ed = await awaitUserFn(() => envDown(), ENV_DOWN_WAIT_MS)
        if (ed.state === 'value' && ed.value === true) {
            let dirty = false
            for (let [pid, x] of coolW) {
                try {
                    let rec = state.cooling[pid]
                    if (!isobj(rec) || x.n0 < 1) {
                        continue //已被刪除(他呼叫成交), 或本次新建(n 1, 保留時間戳)
                    }
                    let back = { ...rec }
                    if (x.inc) {
                        back.n = Number.isInteger(rec.n) ? Math.max(1, rec.n - 1) : 1
                    }
                    if (rec.reason === x.reason && isestr(x.r0)) {
                        back.reason = x.r0
                    }
                    state.cooling[pid] = back
                    dirty = true
                }
                catch {}
            }
            for (let [pid, dk] of incK) {
                try {
                    let s = isobj(state.failStreak) ? state.failStreak[pid] : null
                    if (!isobj(s) || !Number.isInteger(s.k)) {
                        continue //已被刪除(他呼叫成交), 不復活
                    }
                    if (s.k - dk >= 1) {
                        state.failStreak[pid] = { ...s, k: s.k - dk }
                    }
                    else {
                        delete state.failStreak[pid]
                    }
                    dirty = true
                }
                catch {}
            }
            if (dirty) {
                saveState()
            }
            out.envDown = true
        }
    }

    //明確錯誤: 最後一筆失敗為沒額度且其條目整組皆沒額度→QUOTA_EXHAUSTED; 為呼叫方式或環境錯誤→ENV_ERROR; 為脈絡超限(opencode條目)→CONTEXT_TOO_LONG
    let lfk = get(r, 'failureKind', '')
    let ldetail = (isestr(r.failureDetail) && r.failureDetail !== '') ? r.failureDetail : r.error
    if (lfk === 'no-credit' && lastMeta && exhaustedKeys.has(lastMeta.providerId)) {
        out.error = `QUOTA_EXHAUSTED: provider "${lastMeta.providerId}" has no credit on all ${exhaustedKeys.get(lastMeta.providerId)} key(s) (${ldetail})`
    }
    else if (lfk === 'env-error') {
        out.error = `ENV_ERROR: ${ldetail}`
    }
    else if (lfk === 'context-too-long') {
        out.error = `CONTEXT_TOO_LONG: ${ldetail} (all entries failed; retry with a smaller prompt or a provider with a larger context window)`
    }
    return withSkipped(out)
}


export default dispatchAiFallback
export { judgeBudgetCut, keysAreActualAuth, isOfficialAnthropicEntry, initState, isKeyIndependentFail, keyFingerprint } //後五者為內部函數, 匯出供單元測試直測敵意輸入與分類判準(不列入套件匯出, 見WDispatchAi.mjs)
