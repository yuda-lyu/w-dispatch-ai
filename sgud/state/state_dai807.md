# 現況(state)——dai807:beam-free 兩條目因上游下架移除(2026-12-02)

> 類型:opencode 免費條目／OpenCode Go 條目之上游下架對齊(連網守門紅燈);承 dai799(`state_da762.md` 之「dai799」小節)同形狀.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodefree.md` R-OCFREE-2、`sgud/rule/rulebook_opencodego.md` R-OCGO-1⑩、型錄漂移紀錄 `sgud/rule/rulebook_opencodego_drift.md` 2026-12-02 則.只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json`／npm 皆 1.0.133(已發布);本節改動未發布(README 第 110 條,預計 1.0.134;版號與發布由主控處理).
- **起因**:主控 08:57 全庫連動之跟跑測試 2343 passing／2 failing,兩案皆連網守門:`api-providersOpencodeGo`(`ocgo:opencode-go/beam-free` 不在官方 Go 型錄)、`api-providersOpencodeFree`(`oc:opencode/beam-free` 不在當日 `opencode models`).
- **重查**(公開 GET 與 `opencode models --refresh`,不帶金鑰、不呼叫模型):官方 Go 型錄 35 個、Console 型錄 108 個,皆無 `beam-free`;`opencode models opencode --refresh`(opencode 1.19.6)兩次皆無;`filterOpencodeFree(providers,{refresh:true})` 兩次 `removed` 恰為 `oc:opencode/beam-free`、`uncatalogued` 只有 `tidepool-alpha-free`.Go 型錄含 free 者只剩 `iceman-contributor-free`;Console 含 free 字樣或單價 0 者 10 個皆為目錄已收者.
- **處置**:自目錄移除 `oc:opencode/beam-free` 與 `ocgo:opencode-go/beam-free`(內建 41 → 39、`oc:opencode/*` 10 → 9、`ocgo:` 8 → 7、未設 Go 金鑰者 33 → 32);其餘 39 條之內容與相對順序零改動(HEAD 與現檔逐條 `deepEqual` 核對,工具以改欄位／對調／多／少四種變異驗過).檔頭 Go 段與 Console 段各新增 2026-12-02 紀錄(含兩條目移除前之實測摘要)、收錄範圍改 7 條、未收清單改 2026-12-02 型錄(28 個)、「Unlimited 免費期」敘述同步(`goQuotaGate.mjs` 兩處);README 新增第 110 條、量級感受 39／32、Go 段條目表刪 `beam-free` 列、`pick` 範例改以仍在之條目;README／`g.mjs`／JSDoc 範例之 `opencode/beam-free` 改 `opencode/deepseek-v4.1-flash-free`(僅換 id,範例輸出未重跑).
- **新見之 `beam-contributor`**(Go 型錄,release 2026-12-01、同為 beam 家族):`cost.text` 輸入／輸出皆 0、`go.monthly_usage` 為 null(與 `iceman-contributor-free` 同形)、訓練 true、限地區、id 不帶 free;**主控任務書稱其「付費款」,與型錄欄位不符**.依 R-OCGO-1⑩ 不以名稱推測為改名、須金鑰實測,**未收**,列入未收清單與待裁示.
- **未驗之事實**:下架判準之「依條目呼叫即失敗」條件(R-OCFREE-2① 之約 2s UnknownError、R-OCGO-1⑩ 之 `ProviderModelNotFoundError`)本輪因禁呼模型而未驗,只以「清單已不列」為據.
- **測試**:新檔 `test/unit-providersBeamFreeRemoved.test.mjs`(14 案;修前紅 13／14〔第 14 案為掃描器自證,修前亦綠〕);既有條數／清單／文件守門 8 檔隨之更新;受影響 17 檔 254 passing／0 failing;全套 2358 passing／1 pending／0 failing(`npm test`,含兩個連網守門轉綠;另於鏡像目錄再跑一次同結果;1 pending 為既有之「S5 非 win32」案);修前紅(HEAD 之 `src`／README／`g.mjs`／sgud 搭本輪全部測試檔,同 17 檔)51 failing／203 passing;變異 16／16 殺死(基準 150 passing／0 failing).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `oc:opencode/beam-free`、`ocgo:opencode-go/beam-free` 已移除(目錄無任何 id／model 含 beam;`pick` 列入 `missing`、`patch` 無作用;其餘條目全序不變) | `rulebook_opencodefree.md` R-OCFREE-2(2026-12-02 則)、`rulebook_opencodego.md` R-OCGO-1⑩ 與 R-OCGO-3⑩ | `test/unit-providersBeamFreeRemoved.test.mjs`、`unit-providersOpencodeFreeEntries`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoNewFree`、`unit-providersOpencodeGoDocs`、`unit-providersOutputCap`、`unit-patchCatalogueConfig`、`unit-providersCodexAgyNewEntries`、`unit-opencodeOutputCapDocs`;連網 `api-providersOpencodeGo`、`api-providersOpencodeFree` |
| 範例不再指向已下架之模型(README、`g.mjs`、JSDoc:`dispatchOpencode`、`dispatchAiFallback`、`dispatchAiWkf`、`cooling`) | R-OCGO-3⑩ | `unit-providersBeamFreeRemoved` R5(含掃描器反證) |

## 三、已知待辦

- **待裁示**:①`beam-contributor` 是否收錄——須以已訂閱之金鑰依 R-OCGO-1⑩ 實測(費用型態:免費期／訂閱外計費／他;可用性;脈絡;隱私:官方標訓練 true、限地區),由主控／使用者定.②主控任務書所述「`beam-contributor` 為付費款」與型錄欄位(單價 0、`monthly_usage` null)不符,請主控核對來源(官方 Go 頁之模型表為客戶端渲染,本輪無從佐證).
- **下游同步(屬主控;只列不改,明細見本輪報告〈下游影響〉)**:①使用端 w-knowledge-capture 之 `DEFAULT_FREE_MODELS` 含 `oc:opencode/beam-free`,升級本套件後其 `unit-bench` 三案(目錄內、與 `freeModelsOf()` 一致、前三條次序)轉紅;②主控外審 C 類審查者鏈(`tools/reviewers.json`、`tools/dispatch-rules.md`)之第二順位 `beam`(`opencode/beam-free`)已失效;③AI 設定庫技能 `dispatch-opencode` 之條目表／Go 條目表／預設與例外敘述仍列兩條為現行條目.
- 下架判準之呼叫條件未驗(同上);5 小時、週視窗到頂時免費期模型是否仍可呼叫未測(R-OCGO-5 待實證條件改以 `iceman-contributor-free` 為對象).
- README／`g.mjs`／JSDoc 範例改以 `opencode/deepseek-v4.1-flash-free`,範例輸出註解(`// => … true 完成`)由 id 字樣替換而得,**未重跑**(本輪禁呼模型).
