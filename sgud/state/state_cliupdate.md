# 現況(state)——四家 CLI 更新調研與內建條目收錄(類型檔)

## 〇之15、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 2026-11-30 da762／da762b／da762c(四家 CLI 更新調研與已驗證版本;opencode free 模型收錄與補測;agy 群組候選;codex／agy 新模型條目;OpenCode Go 實測與收錄) | `sgud/state/state_da762.md` 〈一〉〈二〉〈三〉之「da762／da762b」「da762c」小節(2026-12-09 da1209c 自本檔逐字搬出;早期之 `state_da762.md` 曾併入本檔、現以同名重建) | 未發布(預計 1.0.127;README 第 101～108 條與「各 CLI 之已驗證版本」節):claude、codex、opencode 不需改程式;agy 1.5.20 → 群組候選;新增 `oc:opencode/iceman-free`、`seaglass-alpha-free`(殿後、已補測)、`codex:gpt-6.2-sol`、`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`、`ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`;內建 36 → 43 條(其中 Go 路徑兩條已於 2026-12-01 dai799 移除,見下列);待辦見〈三〉 |
| 2026-12-01 dai799(連網守門紅燈:Go 型錄已下架之 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free` 自目錄移除) | `sgud/state/state_da762.md` 〈一〉〈二〉〈三〉之「dai799」小節(2026-12-09 da1209c 自本檔逐字搬出) | 未發布(1.0.129 已發布後之工作區改動;README 第 109 條;其後 2026-12-02 dai807 再 41 → 39,見下列):內建 43 → 41(`ocgo:` 10 → 8;未設 `OPENCODE_GO_KEYS` 者仍 33);付費之 `hy4-flash` 不收;Console 之 `oc:opencode/hy4-flash-free` 等 10 條順查仍在、零改動 |

## 〔併入〕state_da762.md(2026-12-13 自 state_da762.md 逐字併入)

# 現況(state)——da762／da762b／da762c／dai799(2026-11-30～2026-12-01)

> 類型:四家 CLI 更新調研、opencode 免費條目與 OpenCode Go 條目之收錄與補測、agy 群組候選、codex／agy 新模型條目、換把實測、Go 型錄下架對齊.2026-12-09 da1209c 自 `sgud/state/state.md` 之〈一〉〈二〉〈三〉逐字搬出(該檔逾約 30KB;依 role-writer-for-sgud §3 只搬移、不改寫,節號與標題不變,不刪內容);索引見 `sgud/state/state.md`;規則帳本見 `sgud/rule/rulebook.md` 索引.只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

### da762／da762b(2026-11-30;原 `state_da762.md` 併入)

- **版本**:未發布(預計 1.0.127;版本號與發布由主控處理);README 第 101～105 條與「各 CLI 之已驗證版本」節.
- **CLI 更新調研**:claude 2.1.332、codex-cli 0.171.0、opencode 1.19.6 不需改程式;agy 1.5.20 之 `/usage` 已把 Gemini 4 Argon 併入「Gemini Models」→ `src/subQuotaGate.mjs` 群組候選 `agyGroupsOf`／`agyGroupIn`(Argon 為 [Gemini 4 Argon, Gemini Models],取視窗清單中實際出現者;帳鍵不變;R-SPAWNGATE-6);候選保留舊版群組(主控裁示第 4 項).
- **opencode free(Console 方案)**:`oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free` 收錄、殿後(nemotron 兩條之後)、條目註解標隱私(官方:免費期間資料保留並用於改進模型);主控裁示第 2 項維持殿後列入;`tidepool-alpha-free` 回 `Model is unavailable` 不收(R-OCFREE-2⑧).
- **iceman-free、seaglass-alpha-free 補測(da762b)**:推理題、read、寫檔金絲雀各 1 次皆過——iceman 推理題 8.9s 答 47、read 13.3s 原文正確、寫檔金絲雀 7.5s 被唯讀鎖擋下未落地(`errorType: 'denied'`);seaglass 9.4s、9.3s、13.1s 同.REST 對照組、脈絡長度依裁示不測.
- **Go 方案**:本輪不測(主控裁示第 1 項;無 `OPENCODE_GO_KEYS`);`ocgo:` 條目不動,`hungerg-free` 與 Go 路徑之 `hy4-flash-free` 不收(待金鑰).
- **新內建條目(da762b,主控裁示第 5 項)**:`codex:gpt-6.2-sol`(欄位比照 6.1-sol、強度 high、使用端以 `patch` 覆寫 max;新首選,依 R-CODEX-1② 置 luna 之後、terra 之前)、`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`(欄位比照 Hydrogen、依序置 Argon 之後;額度群組「Gemini Models」).codex 舊三條以 0.171.0 型錄實查仍在而保留;`gpt-6.2-astra`、Neon `xhigh`、Orchestrator 系不收.實跑:codex 條目原樣 4.9s 回 OK、max 6.3s 回 OK(標頭 `reasoning effort: max`)、`--json` 9.5s 解析照舊;Neon 9.1s、Carbon 6.3s 回 OK,`readOnly` 金絲雀皆未落地.
- **條目數**:內建 providers 36 → 41(`oc:opencode/*` 8 → 10、codex 3 → 4、antigravity 5 → 7;未設 `OPENCODE_GO_KEYS` 者 28 → 33).

### da762c(2026-11-30;OpenCode Go 實測與收錄)

- **版本**:未發布(同 1.0.127 發布窗;README 第 106～108 條).
- **條目**:新增 `ocgo:opencode-go/hungerg-free`(無檔位)、`ocgo:opencode-go/hy4-flash-free`(`--variant high`),欄位比照 `ocgo:opencode-go/beam-free`,置於 mimo-v2.6-flash 之後、iceman-contributor-free 之前;官方皆不以資料訓練(hungerg:No data training;hy4:保留 0 天).內建 41 → 43(`ocgo:` 8 → 10;未設 `OPENCODE_GO_KEYS` 者仍 33).帳本 R-OCGO-1(歷史紀錄搬至 `rulebook_opencodego_drift.md`).
- **實測**(主控提供之 2 把已訂閱金鑰,只讀入記憶體;20 次;opencode 1.19.6):換把——key#1 月視窗 `rate-limited` 100% 被 `quotaGate` 略過、皆改用 key#2;成交:beam-free、deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、hungerg-free、hy4-flash-free;deepseek 與兩新條另推理題、read、寫檔金絲雀(`denied`)皆過;**失敗**:minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor(`Model access is disabled`,key#2 工作區之 Go 模型存取設定;條目保留、註解記錄,待裁示);到頂之 key#1 以 `quotaGate:false` 呼叫 beam-free 成功(R-OCGO-5 待實證條件①成立,行為未改).
- **計價與脈絡**:公開 Go 型錄之 `cost.multipliers`——deepseek-v4.1-flash(與未收之 deepseek-v4-pro)平日 UTC 01–04、06–10 ×2(UTC+8 09–12、14–18);deepseek 型錄 context 1,000,000、output 384,000,條目不帶 `outputTokenMax`(實效 128,000);README 第 107 條供使用端排程.
- **測試**:新檔 `test/unit-providersOpencodeGoNewFree.test.mjs`(13 案);Go 條目／文件守門與條數案更新(見 R-OCGO-1 對應測試).
- **後續**:本節新收之兩條已於 2026-12-01 dai799 因上游下架移除(見下節).

### dai799(2026-12-01;Go 型錄下架之兩條目移除)

- **版本**:`package.json`／npm 皆 1.0.129(已發布);本節改動未發布(README 第 109 條;發布由主控處理).
- **起因**:主控 12:08 全庫連動之跟跑測試 2347 passing／1 failing,連網守門 `api-providersOpencodeGo` 缺 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`.
- **重查**(公開 GET,不帶金鑰、不呼叫模型):官方 Go 型錄 35 個,已無此二者(帶 free 者只剩 beam-free、iceman-contributor-free);models.dev 標 hungerg-free deprecated、不列 hy4-flash-free;同日新增付費 `hy4-flash`(欄位與 hy4-flash-free 同形)、`step-5`,另下架 `kimi-k2.7-code`、`step-5-preview`.
- **處置**:依 R-OCGO-1⑩ 自目錄移除兩條(內建 43 → 41、`ocgo:` 10 → 8、未設 Go 金鑰者仍 33);`hy4-flash` 依⑩不以名稱推測為改名、未經金鑰實測不收(列入未收);未收清單改為 2026-12-01 型錄(27 個);檔頭 Go 段漂移紀錄 2026-12-01、zen 免費清單段 2026-12-01 複核;README 第 109 條、Go 段 8 條.
- **Console 方案順查**:`filterOpencodeFree(refresh)` 兩次 `removed` 為空、`/zen/v1/models` 109 個皆列 → `oc:` 條目零改動(含 `oc:opencode/hy4-flash-free`).
- **測試**:`unit-providersOpencodeGoNewFree` 改為「已移除」守門(12 案);GoEntries／GoDocs／OutputCap／FreeEntries／patchCatalogueConfig／CodexAgyNewEntries 條數與清單更新;修前紅 39 failing／88 passing;變異 5／5 殺死;受影響檔 182 passing(含兩個連網守門轉綠);全套見本輪報告.

## 二、功能現況(對應帳本與測試)

### da762／da762b 功能現況

| 功能 | 帳本 | 測試 |
|---|---|---|
| agy 群組候選(Argon → [Gemini 4 Argon, Gemini Models];讀者快照與帳內重判同規則) | `rulebook_quotagate.md` R-SPAWNGATE-6 | `test/unit-subQuotaGate.test.mjs`、回歸 `test/unit-quotaGateSubscription.test.mjs` |
| `codex:gpt-6.2-sol`(luna → 6.2-sol → terra → 6.1-sol) | `rulebook_codex.md` R-CODEX-1 | `test/unit-providersCodexAgyNewEntries.test.mjs`、`test/unit-providersCodexEntries.test.mjs` |
| `agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`;「Gemini Models」到頂時擋下之正例 | `rulebook_agy.md` R-AGY-1、`rulebook_quotagate.md` R-SPAWNGATE-6(da762b 追加) | `test/unit-providersCodexAgyNewEntries.test.mjs`、`test/unit-dispatchAntigravityReadOnly.test.mjs` R10／R11 |
| ~~`ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`~~(2026-12-01 dai799 因上游下架移除;現為「已移除」守門);既有 `ocgo:` 8 條重驗;換把之實證(da762c) | `rulebook_opencodego.md` R-OCGO-1、R-OCGO-2(`rate-limited` 實見)、R-OCGO-3⑧、R-OCGO-5(待實證條件之結果) | `test/unit-providersOpencodeGoNewFree.test.mjs`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoDocs`、`unit-providersOutputCap`;連網 `api-providersOpencodeGo` |
| `oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free`(含 da762b 補測) | `rulebook_opencodefree.md` R-OCFREE-2⑧ | `test/unit-providersOpencodeFreeEntries.test.mjs`、`unit-providersOutputCap`、`unit-opencodeOutputCapDocs`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoDocs`、`unit-patchCatalogueConfig`;連網 `api-providersOpencodeFree` |

**各 CLI 之已驗證版本(2026-11-30)**:

| CLI | 版本 | 上次驗證(本庫) | 實跑(da762＋da762b) | 結論 |
|---|---|---|---|---|
| claude | 2.1.332 | 2.1.302 | 3＋0 | 不需更新 |
| codex | codex-cli 0.171.0 | 0.167 | 2＋3(`gpt-6.2-sol`:high、max、`--json`;另 `codex debug models` 1 次) | 不需更新(目錄 +1) |
| opencode | 1.19.6 | 1.19.5 | 2 調研＋11 free＋6 補測＋20 Go(da762c) | 不需更新(目錄 +4:Console 2、Go 2) |
| agy | 1.5.20 | 1.5.12 | 5＋4(Neon、Carbon 各回 OK 與 `readOnly` 金絲雀;另 `agy models` 1 次、`/effort` 2 次,皆不呼叫模型) | 須更新:群組候選(已改;目錄 +2) |

## 三、已知待辦

### da762／da762b 待辦

- ~~Go 方案 free 模型待金鑰~~(已於 da762c 實測並收錄,見下 da762c 待辦).
- iceman-free、seaglass-alpha-free 之 REST 對照組、脈絡長度未測(依裁示不測;條目殿後、勿送敏感內容).
- `codex:gpt-6.2-sol` 之唯讀沙箱寫檔金絲雀未重測(沿用 sol 條目之實測).
- claude 2.1.323 起之 Fable 額度訊息新措辭未見實例:`claudeLimitUntil` 只認「hit your … limit · resets …」,新措辭不符時只少一次入帳(fail-open).
- agy 1.5.14 起 Auto 模式可不經詢問讀取工作區外之檔:「可視範圍只由 `--add-dir` 決定」之敘述對讀取可能已不成立,未實測(寫入仍被擋,`readOnly` 金絲雀已證).
- opencode 1.19.6 對 `Model is unavailable` 自行重試約 70 秒,轉接器不提前終止(非額度字樣);是否比照額度字樣提前終止待更多實例.
- OpenCode 2.0(v2.4.x)已發布:CLI 升到 2.x 時旗標、憑證、日誌格式可能改變,須重驗全部 opencode 路徑.
- 下游全域技能(dispatch-codex、dispatch-antigravity、dispatch-opencode、dispatch-claude)之同步屬主控(清單見主控任務之 da762、da762b、da762c 報告〈AI 設定庫技能須改之處〉).

### da762c 待辦

- **待裁示**:①`ocgo:opencode-go/minimax-m3.1-flash`、`qwen3.8-flash`、`mimo-v2.6-flash`、`muse-spark-1.3-contributor` 實測失敗(`Model access is disabled`,推定為 key#2 工作區之 Go 模型存取未開;key#1 已到頂而無從對照),條目保留;去留或待工作區開放後重驗由主控／使用者定.②R-OCGO-5:到頂金鑰上免費期模型仍可呼叫,是否讓內建免費期條目免於整把金鑰之門檻.
- ~~官方 Go 頁已載用量端點與回應形狀(改址 `/docs/console/go/`):`providers.mjs` 檔頭、`opencodeGoUsage.mjs` 檔頭、README 之「端點官方文件未載」句與釘住該句之文字守門(`unit-providersOpencodeGoDocs`)待改寫.~~(2026-12-14 dai1158 第 767 項已改寫,含文字守門;見 `state_ownopt.md` 〇之21.)
- ~~hungerg-free、hy4-flash-free:是否 Unlimited 未核實(公開型錄 `monthly_usage` null);脈絡長度未測;限時免費,會下架(R-OCGO-1⑩).~~(2026-12-01 dai799 已下架移除.)

### dai799 待辦

- 付費 `hy4-flash`(疑為 hy4-flash-free 之付費款)是否收錄:須以已訂閱之金鑰依 R-OCGO-1⑩ 實測後由主控／使用者定(本輪未收).
- 下游同步(屬主控;只列不改):AI 設定庫技能 `dispatch-opencode` 之條目表與條數(43／`ocgo:` 10 → 41／8)、`references/opencode-check-history.md` 之版本列;使用端 w-knowledge-capture 之 `DEFAULT_FREE_MODELS` 不受影響(其判準排除 `ocgo:`).
- 下架判準⑩之「依條目呼叫回 `ProviderModelNotFoundError`」仍屬推定(本輪禁用金鑰,未呼叫驗證).
- 5 小時、週視窗到頂時免費期模型是否仍可呼叫未測(只測了月視窗).
