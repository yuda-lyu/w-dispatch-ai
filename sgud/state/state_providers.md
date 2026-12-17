# 現況(state)(類型:內建 providers 條目因上游結構性失效而下架(dl583))

本檔依功能類型自 `state.md` 之索引分出;索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 〇之12、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 內建條目因上游結構性失效而下架(排程第 583 項;Poolside laguna 兩條目) | `sgud/state/state_providers.md` | 2026-11-21 dl583:移除 `oc:poolside/poolside/laguna-s-2.1` 與 `poolside:laguna-s-2.1`(`POST /chat/completions` 一律 HTTP 400 deactivated,`/models` 仍列;內建 37 → 35 條,未發布);`POOLSIDE_KEYS` 已無內建條目使用、通用機制不改;檔頭漂移紀錄、README 第 78 條、守門測試 `unit-providersPoolsideRemoved`(修前紅 11);待辦:下游全域技能 `dispatch-opencode` 同步(主控)、恢復條件 |
| 2026-12-02 dai807(連網守門紅燈:`oc:opencode/beam-free` 與 `ocgo:opencode-go/beam-free` 已自 Console 與 Go 型錄及 `opencode models` 消失而自目錄移除;新見 `beam-contributor` 單價 0 而不收) | `sgud/state/state_dai807.md` | 未發布(1.0.133 已發布後之工作區改動;README 第 110 條):內建 41 → 39(`oc:opencode/*` 10 → 9、`ocgo:` 8 → 7;未設 `OPENCODE_GO_KEYS` 者 33 → 32);新測試 `unit-providersBeamFreeRemoved`(14 案)、全套 2358 passing／1 pending／0 failing;待裁示:`beam-contributor` 是否收錄與任務書「付費款」之說法;下游同步(w-knowledge-capture 之 `DEFAULT_FREE_MODELS`、主控外審 C 類鏈之 beam、技能 `dispatch-opencode`) |
| 2026-12-10 dai1063(第 1063 項;連網守門紅燈:`oc:opencode/flint-40b-free` 已自 `opencode models --refresh` 與 Console 型錄消失、依條目呼叫 2 次皆約 2s UnknownError〔R-OCFREE-2① 兩條件皆成立〕而自目錄移除) | `sgud/state/state_dai1063.md` | 未發布(1.0.151 之後之工作區改動;README 第 123 條):內建 39 → 38(`oc:opencode/*` 9 → 8,依序 big-pickle、mimo-v2.6-flash-free、deepseek-v4.1-flash-free、hy4-flash-free、nemotron-3.5-lightning-free、nemotron-3.5-super-vl-free、iceman-free、seaglass-alpha-free;未設 `OPENCODE_GO_KEYS` 者 32 → 31);明給 `outputTokenMax: 32000` 者四 → 三條(欄位值不變,僅註解改寫);新測試 `unit-providersFlintFreeRemoved`(12 案)與共用輔助 `test/tools/catalogScaleForTest.mjs`(條數由目錄推得);待辦:未收新款 5 個、Go 段未收清單過時、下游同步(主控) |
| 2026-12-13 dai1136(第 1136 項;連網守門紅燈:`oc:opencode/seaglass-alpha-free` 已自 `opencode models --refresh`〔三次〕與 Console／Go 型錄消失而自目錄移除;R-OCFREE-2① 第一條件成立、第二條件〔依條目呼叫約 2s UnknownError〕因任務書禁呼模型而未驗,同 dai807 先例) | `sgud/state/state_dai1136.md` | 未發布(1.0.152 之後之工作區改動;README 第 124 條):內建 38 → 37(`oc:opencode/*` 8 → 7,`iceman-free` 為最後一條;未設 `OPENCODE_GO_KEYS` 者 31 → 30);其餘條目欄位與順序零改動(對改前副本逐條比對);新測試 `unit-providersSeaglassFreeRemoved`(17 案,條數由目錄推得)並同步改 4 個既有測試檔;mutcheck 本輪關閉(主控裁定);待辦:未收新款 4 個(flint-v1.1、muse-ember-1.1、subq-savant-1.4、tidepool-alpha)、Go 段未收清單過時、下游同步(主控) |

## 一、版本與未發布之改動

- (2026-11-21,主控任務 20261121154013 之 dl583 修正輪,排程第 583 項,使用者指示;帳本 `rulebook_providers.md` R-PROVIDERS-1;**未發布**,版本號與發布由主控處理)**移除內建條目 `oc:poolside/poolside/laguna-s-2.1` 與 `poolside:laguna-s-2.1`**:主控以 `.env` 之 `POOLSIDE_KEYS` 兩把金鑰直呼 Poolside 官方端點,`GET /models` 仍列 laguna 兩型號,但 `POST /chat/completions` 一律 HTTP 400「Model version … is deactivated」(使用端 2026-11-01 已記同一現象),以現有金鑰兩條目必失敗.①內建 providers 37 → 35 條(`oc:` 群組少 1、REST 群組少 1;其餘條目之 id、內容、順序零改動;群組順序 `oc`→`ocgo`→`agy`→`claude`→`codex`→`typesafe`→`zen`→`agnes`→`claude-api`→`anthropic`);②`providers.mjs` 檔頭新增 2026-11-21 漂移紀錄(訊息全文、前後條目數、恢復條件與原條目欄位、原 REST 條目之思考開關實測),2026-09-22 紀錄之「實測仍可用故保留」註記自 2026-11-21 起不成立;③`POOLSIDE_KEYS` 已無內建條目使用:自 README `.env` 範例、`providers.mjs`〈使用方式〉、`splitKeys.mjs` 已知供應商說明移除,**`readEnvFile`／`resolveProviders`／`splitKeys` 通用機制不改**(自訂條目仍可用任意 `envVar`),`.env` 不動;④以 laguna 為例之說明改用仍存在之條目(`dispatchAiFallback` 與 README 之 `id` 命名規則改 `claude:sonnet`／`claude-api:sonnet-5.5`／`anthropic:sonnet-5.5`、`resolveProviders` 範例改 `agnes/agnes-3.0-flash` → `agnes:agnes-3.0-flash`);⑤README 行為變更第 78 條、量級感受(35 條／27 條;175／135 分鐘;8.75／6.75 小時);⑥新測試 `test/unit-providersPoolsideRemoved.test.mjs`(13 條,修前〔HEAD 之 `src` 與 README〕11 紅、修後全綠),並更新斷言內建條目之 `unit-providersCodexEntries`(群組順序)、`unit-providersOpencodeFreeEntries`／`unit-providersOpencodeGoDocs`／`unit-providersOpencodeGoEntries`(條目數)、`unit-resolveProviders`(模擬 env 不含 `POOLSIDE_KEYS`).驗證結果與外審見 `agent-out/dl583-修正報告.md`.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 內建條目因上游結構性失效而下架:清單端點仍列不等於可用;下架時檔頭漂移紀錄、金鑰變數列舉、範例、條目數與群組順序、README 同步;通用機制不改 | `rulebook_providers.md` R-PROVIDERS-1 | `test/unit-providersPoolsideRemoved.test.mjs`、`test/unit-providersCodexEntries.test.mjs`(群組順序)、`test/unit-providersOpencodeGoDocs.test.mjs`／`unit-providersOpencodeGoEntries.test.mjs`／`unit-providersOpencodeFreeEntries.test.mjs`(條目數 35) |

## 三、已知待辦

- **下游同步(主控,發布後)**:全域技能 `dispatch-opencode`(`SKILL.md` 之條目表與條目數／byKind、`.env` 範例之 `POOLSIDE_KEYS`、`poolside:` 前綴與 Poolside 自訂 provider 範例;`references/opencode-flags.md` 之條目表與說明)尚列已移除之條目,須由主控同步(逐處清單見 dl583 報告);本套件不改他處.
- **恢復條件**:Poolside 之 `POST /chat/completions` 回 200 時依檔頭收錄檢核重收(原欄位見 2026-11-21 漂移紀錄);是否為本帳號層之停用未證實(無公開公告),不論何者現有金鑰皆必失敗.

## 〔併入〕state_dai807.md(2026-12-13 自 state_dai807.md 逐字併入)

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

- **待裁示**:①~~`beam-contributor` 是否收錄~~(已於 2026-12-14 dai1148c 依常設規則實測全過並收錄,見 `state_freestanding.md` 六;②之「任務書稱付費款」與型錄欄位不符,依 dai1148c 之官方頁〈費用〉原文「免費」〔限時、限地區〕為準,記於報告)——當時之裁示條件:須以已訂閱之金鑰依 R-OCGO-1⑩ 實測(費用型態:免費期／訂閱外計費／他;可用性;脈絡;隱私:官方標訓練 true、限地區),由主控／使用者定.②主控任務書所述「`beam-contributor` 為付費款」與型錄欄位(單價 0、`monthly_usage` null)不符,請主控核對來源(官方 Go 頁之模型表為客戶端渲染,本輪無從佐證).
- **下游同步(屬主控;只列不改,明細見本輪報告〈下游影響〉)**:①使用端 w-knowledge-capture 之 `DEFAULT_FREE_MODELS` 含 `oc:opencode/beam-free`,升級本套件後其 `unit-bench` 三案(目錄內、與 `freeModelsOf()` 一致、前三條次序)轉紅;②主控外審 C 類審查者鏈(`tools/reviewers.json`、`tools/dispatch-rules.md`)之第二順位 `beam`(`opencode/beam-free`)已失效;③AI 設定庫技能 `dispatch-opencode` 之條目表／Go 條目表／預設與例外敘述仍列兩條為現行條目.
- 下架判準之呼叫條件未驗(同上);5 小時、週視窗到頂時免費期模型是否仍可呼叫未測(R-OCGO-5 待實證條件改以 `iceman-contributor-free` 為對象).
- README／`g.mjs`／JSDoc 範例改以 `opencode/deepseek-v4.1-flash-free`,範例輸出註解(`// => … true 完成`)由 id 字樣替換而得,**未重跑**(本輪禁呼模型).

## 〔併入〕state_dai1063.md(2026-12-13 自 state_dai1063.md 逐字併入)

# 現況(state)——dai1063:`oc:opencode/flint-40b-free` 因上游下架移除(2026-12-10)

> 類型:opencode 免費條目之上游下架對齊(連網守門紅燈);承 dai807(`state_dai807.md`)同形狀.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodefree.md` R-OCFREE-2(2026-12-10 則與「現況(2026-12-10 dai1063 起)」則)、`sgud/rule/rulebook_ocoutputcap.md` ④.只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.151;本節改動未發布(README 第 123 條;版號與發布由主控處理).
- **起因**:連網守門 `test/api-providersOpencodeFree.test.mjs` 判 `oc:opencode/flint-40b-free` 不在當日 `opencode models` 清單.
- **下架判準 R-OCFREE-2① 兩條件皆實證成立**(opencode 1.19.6):(a)`opencode models opencode --refresh` 連查兩次相同、13 個、無此 id,`filterOpencodeFree(providers,{refresh:true})` 兩次 `removed` 恰此 1 條;匿名 Console 型錄與官方 Go 型錄亦皆無此 id.(b)依條目原樣(匿名、唯讀鎖、`OPENCODE_DISABLE_CLAUDE_CODE=1`、逾時 120 秒、`--print-logs --log-level ERROR`)送「只回覆 OK」2 次:`durationMs` 2211／2670,皆離開碼 1、`errorType 'exec'`、UnknownError「Unexpected server error」,錯誤日誌為 `ProviderModelNotFoundError: Model not found: opencode/flint-40b-free`.
- **處置**:自目錄移除該條目(內建 39 → 38、`oc:opencode/*` 9 → 8、未設 `OPENCODE_GO_KEYS` 者 32 → 31);其餘 38 條之內容與相對順序零改動(HEAD 與現檔逐條核對,工具以四種變異驗過).`hy4-flash-free` 之下一條改為 `nemotron-3.5-lightning-free`.原位留一行移除註記;檔頭新增 2026-12-10 漂移紀錄(含原條目實測數據與欄位、清單有列而目錄未收之 5 個免費款).
- **以 flint 為參照之說法改寫**(欄位值不變):`providers.mjs` 檔頭【輸出上限與截斷診斷】處置③、nemotron-3.5-lightning-free／iceman-free 之 `outputTokenMax` 行內註解、`ocgo:opencode-go/iceman-contributor-free` 之註解;`outputTokenMax.mjs` 檔頭【調高之代價】①(明給 32000 者現為三條,附沿革);`filterOpencodeFree.mjs` 一句範例;`resolveProviders.mjs` JSDoc 條數 38.
- **README**:第 123 條(標題「未發布（預計 1.0.152；…」)、Options 表 `outputTokenMax` 句(三條)、量級感受 38／31 條(190min／155min;約 9.5／7.8 小時).
- **測試**:新檔 `test/unit-providersFlintFreeRemoved.test.mjs`(12 案);受影響 14 檔修前紅 19 failing／226 passing(新檔 12 案全紅)、修後 245 passing／1 pending／0 failing;全套(`WDA_ONLINE_TESTS=1`、`npm test`,2026-12-10)2530 passing／1 pending(既有之「S5 非 win32」案)／0 failing,連網守門 3 組(Console 端點欄、Go 型錄、當日 `opencode models`)皆執行且綠;主控 mutcheck(改動行 2 行之 `outputTokenMax: 32000`)6／6 殺死.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `oc:opencode/flint-40b-free` 已移除(目錄無任何 id／model 含 flint;`pick` 列入 `missing`、`resolveCatalogue` 列 missing、`patch` 無作用;其餘條目全序不變;明給 `outputTokenMax: 32000` 者恰三條) | `rulebook_opencodefree.md` R-OCFREE-2(2026-12-10 則)、`rulebook_ocoutputcap.md` ④ | `test/unit-providersFlintFreeRemoved.test.mjs`(12 案)、`unit-providersOpencodeFreeEntries`、`unit-providersBeamFreeRemoved`、`unit-providersOutputCap`、`unit-opencodeOutputCapDocs`、`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoNewFree`、`unit-providersOpencodeGoEntries`、`unit-patchCatalogueConfig`、`unit-providersCodexAgyNewEntries`;連網 `api-providersOpencodeFree`(`WDA_ONLINE_TESTS=1`) |
| README 量級感受與內建條數由目錄推得(不再於各測試硬寫條數) | R-OCFREE-2「對應測試(2026-12-10 dai1063 追加)」 | 共用輔助 `test/tools/catalogScaleForTest.mjs`(`countsOf`、`scaleSentenceOf`、`readmeTotalsOf`、`readmeTotals`) |

## 三、已知待辦

- **未收錄之新款(皆未實測、不收;不以名稱推測為改名)**:`flint-v1.1-free`(Console 與 CLI)、`muse-ember-1.1-free`(Console、Go 與 CLI)、`subq-savant-1.4-free`(Console、Go 與 CLI;status beta)、`tinsel-alpha-free`(僅 CLI)、`tidepool-alpha-free`(僅 CLI;列而不可用).是否收錄須依 R-OCFREE-2⑧ 之實測項另案由主控／使用者定.
- **檔頭 Go 段「未收 28 個(2026-12-02 型錄)」已過時**:2026-12-10 官方 Go 型錄 37 個(新見 `subq-savant-1.4-free`、`muse-ember-1.1-free`);本輪範圍外未改.
- **下游同步(屬主控;只列不改,明細見本輪報告〈下游影響〉)**:使用端之預設免費模型清單、主控審查者鏈與派工規則、AI 設定庫技能 `dispatch-opencode` 之條目表若仍列 `flint-40b-free`,升級本套件後須同步.

## 〔併入〕state_dai1136.md(2026-12-13 自 state_dai1136.md 逐字併入)

# 現況(state)——dai1136:`oc:opencode/seaglass-alpha-free` 因上游下架移除(2026-12-13)

> 類型:opencode 免費條目之上游下架對齊(連網守門紅燈);承 dai807(`state_dai807.md`)、dai1063(`state_dai1063.md`)同形狀.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodefree.md` R-OCFREE-2(2026-12-13 則與「現況(2026-12-13 dai1136 起)」則).只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.152;本節改動未發布(README 第 124 條,預計 1.0.153;版號與發布由主控處理).
- **起因**:主控每日連網檢查(`WDA_ONLINE_TESTS=1`)之連網守門 `test/api-providersOpencodeFree.test.mjs` 判 `oc:opencode/seaglass-alpha-free` 不在當日 `opencode models` 清單.
- **下架判準 R-OCFREE-2①:第一條件實證成立、第二條件未驗**(opencode 1.19.6;本輪任務書禁呼模型):(a)`opencode models opencode --refresh` 直接查一次、經 `filterOpencodeFree(providers,{refresh:true})` 查兩次,三次皆列 11 個、無此 id,`removed` 恰此 1 條;匿名 Console 型錄(118 個,`/zen/v1/models` 與 `/inference/v1/models`)與官方 Go 型錄(37 個)皆無任何 seaglass 字樣(未見名稱對應之 id;無從以型錄證明是否改名,不以名稱推測為改名或後繼,亦不影響下架判定);官方 Zen 文件頁亦已不見.(b)依條目呼叫約 2s 即回 UnknownError 之條件**未驗**(同 dai807 先例,如實記於檔頭與報告).
- **處置**:自目錄移除該條目(內建 38 → 37、`oc:opencode/*` 8 → 7、未設 `OPENCODE_GO_KEYS` 者 31 → 30);其餘 37 條逐條 `deepStrictEqual` 與改前相同(工具以五種變異驗過).`iceman-free` 成為最後一條 `oc:opencode/*`.原位留一行移除註記;檔頭新增 2026-12-13 漂移紀錄(含原條目實測數據與欄位、清單有列而目錄未收之 4 個免費款與其 Privacy);`iceman-free` 之條目註解由「兩條」改寫為單條並指向移除註記.
- **README**:第 124 條(標題「未發布（預計 1.0.153；…」)、量級感受 37／30 條(185min／150min;約 9.3／7.5 小時);`resolveProviders.mjs` JSDoc 範例條數 37.
- **測試**:新檔 `test/unit-providersSeaglassFreeRemoved.test.mjs`(17 案;條數與清單由目錄／README 推得);同步改 `unit-providersOpencodeFreeEntries`、`unit-providersBeamFreeRemoved`、`unit-providersFlintFreeRemoved`(F3、F5 不再硬寫 38／31)、`unit-providersOpencodeGoEntries`.修前紅(HEAD 之 `src`／README 搭本輪新檔)4 passing／13 failing;驗證結果見本輪報告.mutcheck 本輪關閉(主控裁定:只自目錄移除一條資料條目,無邏輯改動;同第 807 項).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `oc:opencode/seaglass-alpha-free` 已移除(目錄無任何 id／model 含 seaglass;`pick` 列入 `missing`、`resolveCatalogue` 列 missing、`patch` 無作用;其餘條目全序不變;`oc:opencode/*` 恰 7 條且 `iceman-free` 為最後一條) | `rulebook_opencodefree.md` R-OCFREE-2(2026-12-13 則) | `test/unit-providersSeaglassFreeRemoved.test.mjs`、`unit-providersOpencodeFreeEntries`、`unit-providersBeamFreeRemoved`、`unit-providersFlintFreeRemoved`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoNewFree`、`unit-patchCatalogueConfig`、`unit-providersCodexAgyNewEntries`、`unit-providersOutputCap`;連網 `api-providersOpencodeFree`(`WDA_ONLINE_TESTS=1`) |

## 三、已知待辦

- **未收錄之新款(皆未實測、不收;不以名稱推測為改名)**:`flint-v1.1-free`(Console 與 CLI;Privacy:免費期間資料可能用於改進模型、保留 30 天)、`muse-ember-1.1-free`(Console、Go 與 CLI;不用於訓練、保留 30 天)、`subq-savant-1.4-free`(Console、Go 與 CLI;status beta;不用於訓練,但請求被保留且供應商可能審查以偵測濫用)、`tidepool-alpha-free`(僅 CLI;列而不可用);`tinsel-alpha-free` 本輪 CLI 清單已不列.是否收錄須依 R-OCFREE-2⑧ 之實測項另案由主控／使用者定.
- **檔頭 Go 段「未收 28 個(2026-12-02 型錄)」已過時**:本輪官方 Go 型錄 37 個,含 free 者 `iceman-contributor-free`(已收)、`subq-savant-1.4-free`、`muse-ember-1.1-free`;本輪範圍外未改.
- **下游同步(屬主控;只列不改,明細見本輪報告〈下游影響〉)**:使用端之預設免費模型清單、主控審查者鏈與派工規則、AI 設定庫技能 `dispatch-opencode` 之條目表若仍列 `seaglass-alpha-free`,升級本套件後須同步.

## 〔新增〕da1295(2026-12-17)

# 現況(state)——da1295:`ocgo:opencode-go/muse-ember-1.1-free` 因官方 Go 型錄已無此 id 移除(2026-12-17)

> 類型:opencode Go 條目之上游下架對齊(連網守門紅燈);承 dai807、dai1063、dai1136 同形狀.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodego.md` R-OCGO-1⑩(2026-12-17 da1295 則)與 `sgud/rule/rulebook_opencodego_drift.md`(同日漂移紀錄).只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.160;本節改動未發布(README 第 135 條;版號與發布由主控處理).
- **起因**:每日連網檢查(`WDA_ONLINE_TESTS=1`)之 `test/api-providersOpencodeGo.test.mjs`「目錄所有 `ocgo:` 條目之 model 皆在官方 Go 型錄內」缺 `ocgo:opencode-go/muse-ember-1.1-free`(修前重現:4 綠 1 紅,缺席者恰此 1 條).
- **依據**:匿名 `GET /inference/go/v1/models`(2026-12-17 09:38〔UTC+8〕)公開 Go 型錄 37 個,無 `muse-ember-1.1-free`,改列付費款 `muse-ember-1.1`;id 含 `free` 或 `contributor` 者只剩 `beam-contributor`、`iceman-contributor-free`、`subq-savant-1.4-free`(皆已收).R-OCGO-1⑩:公開型錄一項已證;CLI 型錄與依條目呼叫兩項**未驗**(不帶金鑰、不呼叫模型),同 dai807、dai1136 先例.
- **處置**:自目錄移除該條目(內建 41 → 40、`ocgo:` 6 → 5、`oc:` 10 不變、未設 `OPENCODE_GO_KEYS` 者 35 不變);其餘 39 條之內容與相對順序零改動(逐條正規化 JSON 之 sha1 比對);`beam-contributor` 成為最末 `ocgo:`.原位留一行移除註記;檔頭新增 2026-12-17 漂移紀錄(含原條目實測數據、官方〈Go privacy〉原文與欄位);共用說明(`oc:` muse-ember 註解、`ocgo:` subq 註解、beam 註解、Go 群橫幅、輸出上限段、★仍未查證★)改述為只存 `oc:` 版.
- **`oc:opencode/muse-ember-1.1-free` 不動**:同日 09:42 以 `filterOpencodeFree(providers, { refresh: true })` 與匿名 `/zen/v1/models`、`/inference/v1/models` 查,該 id 仍在 Console 目錄;條目、位置、測試與文件皆不變.
- **不收付費款 `ocgo:opencode-go/muse-ember-1.1`**:使用者 2026-12-13 裁定不收未選用之付費 Go 款(README 行為變更第 125 條⑧);新付費款之收錄須使用者裁定.
- **README**:第 135 條、量級感受 40／35 條(200min／175min;約 10.0／8.8 小時)、OpenCode Go 段 5 條、模型表與月額說明、隱私說明、未收清單「其餘 32 個」;`resolveProviders.mjs` JSDoc 範例條數 40.
- **測試**:新檔 `test/unit-providersMuseGoFreeRemoved.test.mjs`;同步改原釘住 6 條 `ocgo:` 或 41 條總數之 11 個既有測試檔(清單見 `rulebook_opencodego.md` R-OCGO-1 之 2026-12-17 da1295 對應測試則).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `ocgo:opencode-go/muse-ember-1.1-free` 已移除(目錄無此 id 與任何 `opencode-go/muse-ember*` 之 model;`pick` 列入 `missing`、`patch` 無作用;`ocgo:` 恰 5 條且 `beam-contributor` 為最末;其餘條目全序與內容不變;`oc:opencode/muse-ember-1.1-free` 整物件與位置不變) | `rulebook_opencodego.md` R-OCGO-1⑩(2026-12-17 da1295 則) | `test/unit-providersMuseGoFreeRemoved.test.mjs`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoNewFree`、`unit-providersMuseSubqFlintFree`、`unit-providersFreeStandingRule`、`unit-providersBeamContributorGo`、`unit-providersBeamFreeRemoved`、`unit-providersSeaglassFreeRemoved`、`unit-providersOpencodeFreeEntries`、`unit-providersOutputCap`、`unit-opencodeOutputCapDocs`(以上連同新檔共 12 個測試檔;另 `unit-providersFlintFreeRemoved`、`unit-providersCodexAgyNewEntries`、`unit-patchCatalogueConfig` 之條數由目錄與 README 推得,未動而仍綠);連網 `api-providersOpencodeGo`、`api-providersOpencodeFree`、`api-providersConsoleEndpoint`(`WDA_ONLINE_TESTS=1`) |

## 三、已知待辦

- **下游同步(屬主控;只列不改,明細見本輪報告〈AI 設定庫需同步之處〉)**:AI 設定庫技能 `dispatch-opencode` 之條目表若仍列 `ocgo:opencode-go/muse-ember-1.1-free`,升級本套件後須同步;使用端之預設免費模型清單、`pick`／`patch`、自帶之排序表若指名此 id 亦須剔除.
- **R-OCGO-1⑩ 兩條件未驗**:CLI 型錄(須金鑰)與依條目呼叫回 `ProviderModelNotFoundError`(須呼叫模型)本輪皆未驗,如日後以金鑰實測得到不同結果(例:該 id 在 CLI 型錄仍可用),依 ⑩ 另案處置.
- **付費款 `ocgo:opencode-go/muse-ember-1.1`**:官方 Go 型錄現列;是否收錄須使用者裁定(預設不收).
