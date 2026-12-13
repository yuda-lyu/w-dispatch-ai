# 現況(state)——dai1136:`oc:opencode/seaglass-alpha-free` 因上游下架移除(2026-12-13)

> 類型:opencode 免費條目之上游下架對齊(連網守門紅燈);承 dai807(`state_dai807.md`)、dai1063(`state_dai1063.md`)同形狀.索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodefree.md` R-OCFREE-2(2026-12-13 則與「現況(2026-12-13 dai1136 起)」則).只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.152;本節改動未發布(README 第 124 條,預計 1.0.153;版號與發布由主控處理).
- **起因**:主控每日連網檢查(`WDA_ONLINE_TESTS=1`)之連網守門 `test/api-providersOpencodeFree.test.mjs` 判 `oc:opencode/seaglass-alpha-free` 不在當日 `opencode models` 清單.
- **下架判準 R-OCFREE-2①:第一條件實證成立、第二條件未驗**(opencode 1.19.6;本輪任務書禁呼模型):(a)`opencode models opencode --refresh` 直接查一次、經 `filterOpencodeFree(providers,{refresh:true})` 查兩次,三次皆列 11 個、無此 id,`removed` 恰此 1 條;匿名 Console 型錄(118 個,`/zen/v1/models` 與 `/inference/v1/models`)與官方 Go 型錄(37 個)皆無任何 seaglass 字樣(非改名);官方 Zen 文件頁亦已不見.(b)依條目呼叫約 2s 即回 UnknownError 之條件**未驗**(同 dai807 先例,如實記於檔頭與報告).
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
