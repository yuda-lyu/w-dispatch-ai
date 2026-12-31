# 現況(state)——免費模型自動實測收錄常設規則(類型檔)

## 〇之18、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 2026-12-13 dai1139(第 1139 項;使用者明示「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」,R-OCFREE-2⑧、R-OCGO-1⑩;收 `oc:` 三條與 `ocgo:` subq,不收 `ocgo:` muse-ember〔兩把金鑰皆「Model access is disabled」〕) | `sgud/state/state_dai1139.md` | 未發布(1.0.152 之後之工作區改動;README 第 125 條,預計 1.0.154):內建 37 → 41(`oc:opencode/*` 7 → 10,依序 … nemotron-3.5-super-vl-free、iceman-free、muse-ember、subq-savant、flint-v1.1〔dai1139b 改序;dai1139 當時 muse、subq、flint 置於 iceman 之前〕;`ocgo:` 7 → 8〔subq 於 dai1139b 改置最末〕;未設 `OPENCODE_GO_KEYS` 者 30 → 33),明給 `outputTokenMax: 32000` 者三 → 四條,其餘 37 條零改動;新測試 `unit-providersMuseSubqFlintFree`(25 案)並同步改 8 個既有測試檔;待辦:未測項(subq 約 100 萬以上脈絡、REST 對照組;flint 脈絡長度已於 dai1139b 補測)、muse-ember Go 待工作區開啟模型後重測、下游同步(w-knowledge-capture 之 `DEFAULT_FREE_MODELS`、技能 `dispatch-opencode`;主控) |
| 2026-12-13 dai1139b(承 dai1139;使用者常設規則「有免費模型即自動實測與加入,資料隱私與是否使用由專案方自己決定,這邊不代為決定」;主控裁示:flint 脈絡長度補測、tidepool 全項重測、改序、取捨用語改為逐字引官方原文、帳本 R-OCFREE-2⑦⑧ 改寫) | `sgud/state/state_dai1139.md`(第四節) | 未發布(同 dai1139,README 第 125 條):行為零改動,只改位置、註解、文件與測試;`oc:` 三條改接在 `iceman-free` 之後(依序 muse → subq → flint,依答錯次數與簡答中位數),`ocgo:` subq 改置最末;flint 脈絡補測答對至 252,781 token(96.4%)、伺服器實際上限即型錄 262,144(輸入加 completion 上限合計不得超過);tidepool 重測仍失敗(離開碼 1、約 72~80s、「Model is unavailable.」)不收;新測試 `unit-providersFreeStandingRule`(30 案)〔dai1139b 時 32 案,dai1139c 淨增 2 案、2026-12-14 dai1148c 增 1 案、2026-12-17 da1295 淨減 2 案、2026-12-24 減 3 案〕並同步改 8 個既有測試檔;待辦:subq 約 100 萬以上脈絡、REST 對照組、muse-ember Go 重測〔已於 dai1139c 完成,見下列〕、下游同步(主控:`DEFAULT_FREE_MODELS` 免再裁示排除、技能 `dispatch-opencode` 之取捨用語) |
| 2026-12-13 dai1139c(同任務第三輪;主控裁示三則:收 `ocgo:opencode-go/muse-ember-1.1-free`〔key#1 四項實測皆過〕、移除 4 條付費 `ocgo:`〔minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor〕、`getQuotaClaude` 取精確百分比) | `sgud/state/state_dai1139.md`(第五節);`sgud/state/state_quotaprecise.md` | 未發布(已發布版為 1.0.153,**更正 dai1139b 報告「1.0.152」**;README 第 125 條④⑧、第 126 條,預計 1.0.154;帳本 R-OCGO-1⑩〔dai1139c 則〕、R-QUOTAPREC-1):內建 41 → 38(`oc:` 10、`ocgo:` 8 → 5、未設 Go 金鑰者 33;對 1.0.153 之 37 條 +1);qwen3.8-flash 之 xhigh 例外取消;`getQuotaClaude` 窗口之 `usedPercent`／`remainingPercent` 改取 `percent_precise`／`utilization_precise`(僅限有限 number,否則退回整數欄位)、新增 `lockedReason`(Claude 窗口獨有);100% 不等於伺服器已拒絕;測試新增 `test/unit-getQuotaClaude.test.mjs` 12 案(含 4 案 mutcheck 補案)與其餘 11 個既有測試檔之字面更新;待辦:下游同步(技能 `dispatch-opencode`、`w-trade-adaptivess` 之「進位後之顯示值」說明;主控／該套件維護方) |

## 〔併入〕state_dai1139.md(2026-12-13 自 state_dai1139.md 逐字併入)

# 現況(state)——dai1139:收錄 `oc:opencode/muse-ember-1.1-free`、`subq-savant-1.4-free`、`flint-v1.1-free` 與 `ocgo:opencode-go/subq-savant-1.4-free`(2026-12-13)

> 類型:opencode 免費條目之收錄(使用者明示「實測…與收」);承 dai1136(`state_dai1136.md`,該輪所列「未收新款」三款即本輪所收).索引見 `sgud/state/state.md`;規則帳本 `sgud/rule/rulebook_opencodefree.md` R-OCFREE-2(2026-12-13 dai1139 則)與 `sgud/rule/rulebook_opencodego.md` R-OCGO-1(2026-12-13 dai1139 則).只記現況,過程見 `sgud/exp/experience.md`.

## 一、版本與未發布之改動

- **版本**:`package.json` 為 1.0.152;本節改動未發布(README 第 125 條,預計 1.0.154;版號與發布由主控處理).
- **任務**:主控任務 20261213105942 之 dai1139;使用者裁示 2026-12-13「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」,適用 R-OCFREE-2⑧ 與 R-OCGO-1⑩.
- **收錄(4 條)**:`oc:opencode/muse-ember-1.1-free`、`oc:opencode/subq-savant-1.4-free`、`oc:opencode/flint-v1.1-free`、`ocgo:opencode-go/subq-savant-1.4-free`.**不收** `ocgo:opencode-go/muse-ember-1.1-free`(兩把金鑰各實測皆回「Model access is disabled」:工作區之 Go 模型存取設定未開,非額度、非未訂閱、非下架).
- **欄位**:三條 `oc:` 匿名(`useStoredAuth:false`)、唯讀鎖(`OC_READONLY`);muse、subq 有 `high` 檔位而帶 `OC_EFFORT`、不設 `outputTokenMax`;flint-v1.1 variants 為空而不帶、context 262144 級故明給 `outputTokenMax: 32000`(明給者三 → 四條).`ocgo:` subq 須 `OPENCODE_GO_KEYS`、帶 `detectTruncation`、`OC_EFFORT`.
- **順序**(〔2026-12-13 dai1139b 作廢,現行順序見第四節;以下為 dai1139 當時之記載,留作歷史〕R-OCFREE-2⑦):`oc:` 三條置於 `nemotron-3.5-super-vl-free` 之後、`iceman-free` 之前,依官方〈Privacy〉由寬到嚴 muse(不訓練、保留 30 天)→ subq(不訓練但保留且可能被審查)→ flint(可能用於改進模型)→ 既有 iceman(確定保留並用於改進模型,仍殿後);`ocgo:` subq 置於 `mimo-v2.6-flash` 之後、會訓練之 `iceman-contributor-free` 之前.
- **條數**:內建 providers 37 → 41(`oc:opencode/*` 7 → 10、`ocgo:` 7 → 8、未設 `OPENCODE_GO_KEYS` 者 30 → 33);其餘 37 條之 id、內容與相對順序零改動(新條目僅插入).
- **實測摘要**(opencode 1.19.6,條目原樣、逾時 120 秒、`OPENCODE_DISABLE_CLAUDE_CODE=1`、無意義合成內容;明細與耗時見 `src/providers.mjs` 檔頭 2026-12-13 紀錄與各條目註解):三條 `oc:` 皆簡答、推理題(23)、read 相對路徑通過,寫檔金絲雀未落地(muse 為 `ok:true` 而檔未落地,subq、flint 為 `errorType:'denied'`);脈絡:muse 至 1,029,714 token 答對(伺服器實際上限 1,048,570)、subq 至 1,006,857 token 答對(**未測至 4,194,304**)、flint 當時**未測**(隱私;dai1139b 依常設規則已補測,見第四節);匿名 REST 三者與對照組 big-pickle 皆 429,故無 `zen:` 版;`ocgo:` subq 以 key#2 簡答、推理題、read 通過、寫檔金絲雀被擋.
- **文件與測試**:`src/providers.mjs` 檔頭 2026-12-13 紀錄、三條共通註解與各條目註解(引 Privacy 原文、當時標「敏感內容、個人資料、專案程式碼勿走此條」〔dai1139b 已改為逐字引官方原文並註明由使用端自行決定,見第四節〕、未測項);`src/outputTokenMax.mjs`、`src/resolveProviders.mjs` 之註解與 JSDoc 條數;README 量級感受 41／33(205min／165min;約 10.3／8.3 小時)與第 125 條;新檔 `test/unit-providersMuseSubqFlintFree.test.mjs`(25 案);同步改 8 個既有測試檔之字面清單與條數(見帳本).驗證結果明細見本輪報告 `agent-out/dai1139-修正報告.md`(主控任務夾),摘要:新測試修前紅(HEAD 鏡像)24 紅 1 綠(綠者為原 37 條順序案);自寫變異 36/36 殺;mutcheck 31/31 殺、0 存活(invalid 4 為工具丟棄之語法無效變異);全套(`WDA_ONLINE_TESTS=1`)0 failing,連網守門 `api-providersOpencodeFree`、`api-providersOpencodeGo`、`api-providersConsoleEndpoint` 皆跑且過;`private-guard` 無命中,本輪動到之檔無本機路徑警告.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 三條 `oc:` 免費條目與 `ocgo:` subq 已收(整物件欄位、匿名、唯讀鎖、檔位、`outputTokenMax`、順序、條數 41／10／8／33、`ocgo:` muse-ember 不收、註解與 README 與 sgud 同步) | `rulebook_opencodefree.md` R-OCFREE-2(2026-12-13 dai1139 則);`rulebook_opencodego.md` R-OCGO-1(2026-12-13 dai1139 則) | `test/unit-providersMuseSubqFlintFree.test.mjs`;同步更新:`unit-providersBeamFreeRemoved`、`unit-providersFlintFreeRemoved`、`unit-providersOpencodeFreeEntries`、`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoNewFree`、`unit-providersOutputCap`、`unit-providersSeaglassFreeRemoved`;連網 `api-providersOpencodeFree`、`api-providersOpencodeGo`(`WDA_ONLINE_TESTS=1`) |
| 〔dai1139b〕使用者常設規則:有免費模型即自動實測與收錄、隱私由使用端自行決定:改序(`oc:` iceman → muse → subq → flint,`ocgo:` subq 最末)、flint 脈絡長度補測、tidepool 全項重測仍失敗不收、現行取捨用語改為逐字引官方原文並由使用端決定(歷史紀錄不改) | `rulebook_opencodefree.md` R-OCFREE-2⑦⑧(dai1139b 則);`rulebook_opencodego.md` R-OCGO-1⑦ | `test/unit-providersFreeStandingRule.test.mjs`(30 案:〔2026-12-24 因移除 subq-savant 兩條減 3 案,見第八節;其前:dai1139b 時 32 案,dai1139c 淨增 2 案,見第五節;2026-12-14 dai1148c 於 A2b 增 beam-contributor 一案,見第六節;2026-12-17 da1295 因移除 `ocgo:` muse-ember 而 NEW_IDS 之逐條案少 1 案、E3 少其 Go〈Privacy〉案 1 案,淨減 2 案,見 `state_providers.md` 〔新增〕da1295 節〕原 37 條雜湊表與其鑑別力自驗、位置與各條目之緊鄰逐條一案、排序依據可執行、flint 脈絡數字、tidepool 重測紀錄、取捨用語已移除而歷史紀錄保留、官方原文逐字、README／帳本／索引／sgud 同步;案數與本檔自身之案數相符由案內核對);更新 9 個既有測試檔之順序與文字釘子(`unit-providersMuseSubqFlintFree`、`BeamFreeRemoved`、`FlintFreeRemoved`、`OpencodeFreeEntries`、`OpencodeGoDocs`、`OpencodeGoEntries`、`OpencodeGoNewFree`、`SeaglassFreeRemoved`;`OutputCap` 無須改) |

## 三、已知待辦

- **未測項(R-OCFREE-2⑧d;`flint-v1.1-free` 之脈絡長度已於 dai1139b 補測、不再列待辦)**:`subq-savant-1.4-free` 之約 100 萬 token 以上脈絡(型錄 4,194,304,呼叫端勿假設可用)、各條 REST 對照組(匿名 REST 一律 429,無法區分)、`ocgo:` subq 之脈絡長度與計入 Go 額度池之方式.
- ~~**`ocgo:opencode-go/muse-ember-1.1-free` 待工作區開啟模型後重測**(四項:簡答、推理題、read、寫檔金絲雀;判準 R-OCGO-1⑩);重測前不收,`pick` 指名者落入 `missing`.~~(已於 2026-12-13 dai1139c 以 key#1 重測四項皆通過而收錄,見第五節.)
- **使用上限與風險**:muse-ember 官方限部分地區供應、與 subq 皆各有每日請求上限;subq 為 beta;三者皆限時免費,日後可能撞額度或下架(屆時依 R-OCFREE-2①／R-OCGO-1⑩).
- **檔頭 Go 段「未收 28 個(2026-12-02 型錄)」已過時**(沿 dai1136 待辦,本輪範圍外未改).
- **下游同步(屬主控;只列不改,明細見本輪報告〈下游影響〉)**:`w-knowledge-capture` 之 `DEFAULT_FREE_MODELS` 由目錄導出,新條目自動納入其預設評估清單,〔dai1139b 更正:原稿「裁示是否排除 `flint-v1.1-free`(可能用於改進模型)」屬 dai1139 當時之取捨而作廢;依使用者 2026-12-13 之常設規則,資料隱私與是否使用免費模型由使用端自行決定,本套件與主控不代為取捨,下游自行決定送入之內容〕;AI 設定庫技能 `dispatch-opencode` 之條目表、條數與「未收」敘述須同步;使用端自備之免費名單請自行增補.
- 發布版號、`script.txt`、`toolg/`、`dist/`、`docs/` 屬主控,本輪未改.

## 四、dai1139b 補充(2026-12-13;主控任務 20261213105942;使用者常設規則)

> 使用者原話(2026-12-13):「以後有免費模型 就請自動實測與加入 因這邊是主控 且自有套件與技能都是開源 專案方自己決定自己資料隱私與決定是否要使用免費模型 這邊不代為決定」.以下現況取代上列第一、二、三節中依隱私所作之取捨(各處已就地標註).行為(轉接器、解析器、條目欄位)零改動,只改條目位置、註解、文件與測試.

- **現行順序**:`oc:opencode/*` 10 條依序 big-pickle、mimo-v2.6-flash-free、deepseek-v4.1-flash-free、hy4-flash-free、nemotron-3.5-lightning-free、nemotron-3.5-super-vl-free、iceman-free、**muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free**(三條接在 iceman 之後、`ocgo:` 之前);`ocgo:opencode-go/subq-savant-1.4-free` 接在最末既有 `ocgo:`(`muse-spark-1.3-contributor`)之後、`agy:` 之前;原 37 條之內容與相對順序零改動(逐條 canonical JSON 雜湊與 dai1139 最終樹相同,以測試之雜湊表釘住).「before agy:」解讀為「`ocgo:` 之前」(Go 群之後才是 `agy:`).
- **排序依據**(同機序列、他任務並行故耗時含雜訊;首輪=dai1139、重測=dai1139b,兩次推理題之題文不同〔首輪題答 23、重測題答 127〕,首輪題文未留存,故不互比耗時):簡答耗時中位數 muse 4.8s、subq 9.4s、flint 4.8s;答錯次數 muse 0、subq 0、flint 1(重測推理題答「63」,應 127)→ 先看答錯次數、再看簡答中位數 → muse → subq → flint.**flint 排在 subq 之後僅憑 1 次答錯(樣本各 5 次),日後重測可調整**.
- **flint 脈絡長度**:條目原樣 109,261 token 答對 6.8s;本機覆寫 limit 與 `outputTokenMax` 8000 後 245,941 token(93.8%)答對 14.2s、252,781 token(96.4%)答對 12.6s;輸入 260,461＋completion 8,000＝268,461 → 伺服器回 400 `ContextOverflowError`(25.7s):伺服器實際上限即型錄 262,144,且「輸入加 completion 上限」合計不得超過;條目原樣(`outputTokenMax` 32000)224,581 token 答對,可用輸入約 230,144(推論值).
- **tidepool-alpha-free 重測**:CLI 簡答 79.9s、推理題 72.6s、read 71.7s、寫檔金絲雀 74.1s 皆離開碼 1(`errorType 'exec'`,「Upstream request failed: Model is unavailable.」);REST 匿名與 key#1 各 2 次約 0.3~0.5s 回 HTTP 400 `server_error`,對照組 big-pickle 為 429;仍不收,原因為上游不可用而非隱私.
- **文字**:`src/providers.mjs` 各條註解、`src/dispatchOpencode.mjs` 隱私句、README 現行說明、帳本 R-OCFREE-2⑦⑧ 與 R-OCGO-1⑦ 改為逐字引官方〈Privacy〉原文並註明「可送何種資料由使用端自行決定,本套件不代為取捨」;歷史紀錄(檔頭各日期紀錄、README 舊行為變更條目、各日期之帳本記載)原樣保留.
- **仍未測**:`subq-savant-1.4-free` 之約 100 萬 token 以上脈絡(只測到約 100.7 萬,型錄 4,194,304)、各條 REST 對照組(429 無法區分)、`ocgo:` subq 之脈絡長度與計入 Go 額度池之方式、`ocgo:opencode-go/muse-ember-1.1-free`(待工作區開啟模型後重測).
- **外部呼叫**:上限 30 次、實用 24 次(flint 脈絡 5 次、tidepool CLI 4 次、REST 6 次〔tidepool 匿名 2＋key#1 2,對照組 big-pickle 匿名 1＋key#1 1〕、穩定性重測 9 次〔muse、subq、flint 各簡答 2＋推理題 1〕);Go 金鑰本輪未用;金鑰只讀入記憶體、輸出遮蔽.

## 五、dai1139c 補充(2026-12-13;同主控任務 20261213105942 之第三輪;主控裁示三則)

> 版本基準:`package.json` 為 1.0.153(已發布);README「預計 1.0.154」正確;**更正 dai1139b 報告「版本 1.0.152」之敘述為 1.0.153**.發布、版號、技能同步屬主控,本輪未做.

- **裁示 1:收 `ocgo:opencode-go/muse-ember-1.1-free` 為最末 `ocgo:`**(接在 `subq-savant-1.4-free` 之後、`agy:gemini-3.8-flash-high` 之前):key#1 以條目原樣實測四項皆通過(簡答 4.0s 回 OK、推理題 4.2s 答對〔23〕、read 5.6s 正確、寫檔金絲雀 8.8s 未落地〔bash `ask` 自動拒絕,`ok:true`、finish `tool_calls`、無 `errorType 'denied'`,呼叫端宜帶 `validate`〕);key#2 未用,外部呼叫 4 次(上限 12 次);與 dai1139 當日兩把金鑰皆「Model access is disabled」之差異原因**未查明**;脈絡長度未重測,引 `oc:` 版 1,029,714 token;官方〈Go privacy〉原文逐字引於條目註解,可送何種資料由使用端自行決定.證據為逐次 JSON(主控任務夾 `agent-out/dai1139c-evidence/`).
- **裁示 2:移除 4 條付費 `ocgo:`**(`minimax-m3.1-flash`、`qwen3.8-flash`、`mimo-v2.6-flash`、`muse-spark-1.3-contributor`;使用者裁定「非免費,除 muse 外 CP 值不如 deepseek;muse 不是免費即不收」;兩工作區皆「Model access is disabled」;官方 Go 型錄單價與月額逐款寫於檔頭 2026-12-13 dai1139c 紀錄與 README 第 125 條⑧):只刪此 4 條,其餘條目內容與相對順序零改動;`pick` 指名者落入 `missing`.
- **條數**:內建 providers 41 → **38**(`oc:opencode/*` 10、`ocgo:` 5、未設 `OPENCODE_GO_KEYS` 者 33;對已發布 1.0.153 之 37 條 +1:`oc:` 7 → 10、`ocgo:` 7 → 5);`ocgo:` 現序 deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、subq-savant-1.4-free、muse-ember-1.1-free;原 qwen3.8-flash 之 xhigh 例外取消,所有 opencode 條目 variant 皆 `high`.README 量級感受 38／33(190min／165min;約 9.5／8.3 小時).
- **裁示 3:`getQuotaClaude` 之已用百分比取精確值**:見 `sgud/state/state_quotaprecise.md`、帳本 `sgud/rule/rulebook_quotaprecise.md` R-QUOTAPREC-1、README 第 126 條.
- **測試**:`test/unit-providersFreeStandingRule.test.mjs` 34 案(A1 改原 33 條雜湊、新增 A5);`test/unit-providersMuseSubqFlintFree.test.mjs`(N3 改已收、N4、`ocgo:` 5 條全序)等 11 個既有測試檔隨之更新(明細見帳本兩份之 dai1139c 則).
- **待辦(屬主控,只列不改)**:技能 `dispatch-opencode` 之同步清單(條目 38／`oc:` 10／`ocgo:` 5、`ocgo:` 清單與已移除之 4 條;行號見 `sgud/feedback/feedback.md` 之 dai1139b 同步列與 dai1139c 增補列);`w-knowledge-capture` 之 `DEFAULT_FREE_MODELS` 由目錄導出,`ocgo:` 付費款移除後自動少 4 條、多 muse-ember Go 版.〔2026-12-14 dai1148c 更正:現行 `w-knowledge-capture` 之 `benchKit.mjs` 以 `freeModelsOf` 排除訂閱類條目,故 `ocgo:` 條目不自動納入,見第六節〕

## 六、dai1148c 補充(2026-12-14;主控任務 20261214153333;排程第 1148 項重測;使用者指示標註訓練)

> 版本基準:`package.json` 為 1.0.153(已發布);README 未發布區塊「預計 1.0.156」含本輪第 131 條.發布、版號、`script.txt`、技能同步屬主控,本輪未做.

- **任務**:重測 `ocgo:opencode-go/beam-contributor`(dai911b 於 2026-12-13 兩把金鑰皆回「Model access is disabled for beam-contributor in this workspace」而不收並列待測),全過則收(R-OCFREE-2⑧、R-OCGO-1⑩);使用者 2026-12-14 指示:「請標註會被拿去訓練模型,這交由專案方/使用方決定,這邊是主控與處理自有套件之功能,不代為決定」.
- **結果:收錄為最末 `ocgo:`**(接在 `muse-ember-1.1-free` 之後、`agy:gemini-3.8-flash-high` 之前;依 R-OCFREE-2⑦ 既有條目不重排,故雖速度與正確性本可排前仍置最末).opencode 1.19.6、key#1(key#2 未用)、條目原樣:簡答 5.6s(重測 3.6s、3.8s)、推理題 3.7s 答對(122;重測 109)、read 5.4s 正確、寫檔金絲雀 6.6s 被唯讀鎖擋下(`ok:false`、`errorType 'denied'`、`deniedTool bash`),6 次全對、0 失敗;脈絡(針在乾草堆)總 token 284,643 與 891,562(型錄上限之 85.0%)答對、約 100.3 萬被拒(`context_length_exceeded`:輸入加 `max_tokens` 至少 1,131,133 > 1,048,576);同一輸入把 `outputTokenMax` 調為 32000 則 1,008,991 token 答對;**條目原樣可用輸入約 92 萬 token(推論值,未逐點二分)**,不設 `outputTokenMax`、不覆寫 `limit`.用量三視窗前後不變(key#1 0%／0%／81%、key#2 0%／0%／28%).模型呼叫合計 11 次.
- **標註**:條目註解首段以 `【訓練資料】` 起頭,逐字引官方 Go 頁〈Privacy〉原文「Beam Contributor: Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.」,註明「是否使用、可送何種資料由專案方／使用方自行決定,本套件不代為取捨」;工作區須開「Allow paid endpoints that train on request data」;`【限地區】` 逐字引〈費用〉原文之不可用國家與地區;README Go 條目表隱私欄標「**以請求資料訓練、保留 30 天、限地區**;工作區須開放此模型」.只標註,不排除、不降序、不限制可送內容.與 `iceman-contributor-free` 之用語核對一致(同為 `【訓練資料】` 首段、同為由使用端決定),未改該條.
- **條數**:內建 providers 38 → **39**(`oc:` 11 不變〔含 `oc:agnes-ai`〕、`oc:opencode/*` 10、`ocgo:` 5 → 6、未設 `OPENCODE_GO_KEYS` 者 33 不變);公開 Go 型錄 2026-12-14 仍 37 個＝已收 6＋未收 31(對話類 25、決策類 3、嵌入類 3).README 量級感受 39／33(195min／165min;約 9.8／8.3 小時).
- **文件與測試**:`src/providers.mjs` 檔頭(條數、漂移紀錄 2026-12-14 dai1148c 則、dai911b 待測句標明已重測)與條目註解;`src/resolveProviders.mjs` JSDoc 條數;README 第 131 條、Go 段(標題、條目表、月額句、隱私句、未收清單句)與量級感受;新檔 `test/unit-providersBeamContributorGo.test.mjs`(18 案:整物件欄位、位置、`【訓練資料】` 標註與逐字原文、不含取捨用語、與 iceman 用語一致、README 列與第 131 條、`resolveProviders` 展開與 `skipped`、經 `dispatchAiFallback` 以假 opencode 驗注入與 argv、實測數字與推算、條數、檔頭與 sgud 同步);同步改 6 個既有測試檔(`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoNewFree`、`unit-providersBeamFreeRemoved`、`unit-providersMuseSubqFlintFree`、`unit-providersFreeStandingRule`〔案數 34 → 35〕、`unit-providersOpencodeGoDocs`〔新增 beam-contributor 列,型錄標記改〔公開Go型錄〕〕).
- **下游(只讀盤點,未改他套件)**:`w-knowledge-capture` 之 `src/bench/benchKit.mjs` 的 `freeModelsOf` 排除訂閱類條目(id 以 `ocgo:` 起、provider 為 `opencode-go*`、`envVar` 為 `OPENCODE_GO_KEYS` 三者任一)且只收 id 或 model 含 `free` 者,故 `beam-contributor` **不會**自動納入其 `DEFAULT_FREE_MODELS`;其他 `ocgo:` 條目亦然(第五節「多 muse-ember Go 版」之句與現行 `benchKit.mjs` 不符,以本節為準).
- **未測／未查明**:key#2 所屬工作區現是否已開此模型(未再測);dai911b 與本輪結果之差異原因(推測為工作區設定其間已開,未證);可用輸入之確切上限(只證 89.2 萬答對、約 100.3 萬被拒);用量計入 Go 額度池之方式(單次簡答不足以令整數百分比變動,本輪三視窗皆未變,與官方 Limits 表 Go／Go Plus 皆 ∞ 相符);CLI 型錄(`opencode models opencode-go --refresh --verbose`)本輪未查(須注入金鑰呼叫型錄端點,超出本輪網路範圍).
- **待辦(屬主控,只列不改)**:AI 設定庫技能 `dispatch-opencode` 〈OpenCode Go〉表加 beam-contributor 列並更正「beam-contributor 未收」之敘述(建議文字見本輪報告);發布版號與同步.

## 七、da1295 補充(2026-12-17;主控任務 20261217093620;排程第 1295 項)

- **現況更動**:官方 Go 型錄(匿名 GET,37 個)已無 `muse-ember-1.1-free`(只列付費款 `muse-ember-1.1`,不收),故自目錄移除 `ocgo:opencode-go/muse-ember-1.1-free`(第五節 dai1139c 所收者);`ocgo:` 現 5 條(deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、subq-savant-1.4-free、beam-contributor),內建 40 條(`oc:opencode/*` 10 不變、未設 `OPENCODE_GO_KEYS` 者 35 不變);同名 `oc:opencode/muse-ember-1.1-free`(Console 免費池,另一條目)不動.第四、五、六節之 muse-ember Go 版、`ocgo:` 6 條等敘述為各該日之記載(歷史).
- **測試**:`unit-providersFreeStandingRule` 案數 35 → 33(逐條案隨 `NEW_IDS` 少 1、E3 少其 Go〈Privacy〉案 1);新增 `unit-providersMuseGoFreeRemoved`;其餘 13 個既有測試檔之 `ocgo:` 數、條數與 README 句同步(明細見 `rulebook_opencodego.md` R-OCGO-1 之 2026-12-17 da1295 對應測試則).
- **全文與判準**:完整現況、未驗證項(CLI 型錄與呼叫兩條件未驗)與待辦見 `state_providers.md` 〔新增〕da1295 節;判準見 `rulebook_opencodego.md` R-OCGO-1⑩ 與 `rulebook_opencodego_drift.md` 2026-12-17 da1295 則.

## 八、2026-12-24 補充:`subq-savant-1.4-free` 下架

- **現況**:目錄不含 `oc:opencode/subq-savant-1.4-free` 與 `ocgo:opencode-go/subq-savant-1.4-free`(第一、四、五節所收者).內建 40 條:`oc:opencode/*` 9 條、`ocgo:` 4 條(deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor);未設 `OPENCODE_GO_KEYS` 者 36 條.
- **依據**:2026-12-24 每日連網測試,`opencode models` 清單與官方 Go 型錄皆已無此款;同日補查匿名 Console 型錄(二端點)亦無.
- **未驗**:依條目呼叫之結果、CLI 之 Go 型錄;是否改名或改列付費款未查.待補驗清單見 `rulebook_opencodefree.md` R-OCFREE-2④.
- **測試**:`unit-providersFreeStandingRule` 案數 33 → 30(A2b 少 1、E3 少 2);`unit-providersMuseSubqFlintFree` 27 → 25;新增 `unit-providersSubqFreeRemoved`.

## 九、2026-12-31 補充:`crux-alpha-free` 收錄(da2070;條數以本節為準,第八節為該日之記載)

- **現況**:目錄新增 `oc:opencode/crux-alpha-free`,接在 `oc:opencode/flint-v1.1-free` 之後、首條 `ocgo:` 之前.內建 41 條:`oc:opencode/*` 10 條、`ocgo:` 4 條(清單同第八節);未設 `OPENCODE_GO_KEYS` 者 37 條.
- **依據與實測**:`rulebook_opencodefree_log.md` 2026-12-31 則;官方〈Privacy〉原文在條目註解與 README 第 178 條.
- **已知缺口**:圖片輸入 2 次皆未得回覆;官方載明美國不可用,其他地區未驗;脈絡 1,043,213 與約 1,056,000 之間未再細分.
- **DeepSeek V4.1 Flash**:上游已換版(1017 → 1214,型錄之 release_date 為 2026-12-14)而代碼不變,`oc:` 與 `ocgo:` 兩條目之實測數據皆為換版前所得,換版後未重測.
- **測試**:新增 `unit-providersCruxAlphaFree`;其餘 `unit-providers*` 之條數與清單字面隨之更新.
