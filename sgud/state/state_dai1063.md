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
