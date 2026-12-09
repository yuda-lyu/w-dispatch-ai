# 規則帳本:OpenCode Go 官方月額表與共用額度之文件(R-OCGO-6)

本檔自 2026-12-09(排程第 1044 項,da1209b)起單列(全域 §14:依類型分檔;`rulebook_opencodego.md` 已逾約 30KB,新增規則不再加入該檔);索引見 `sgud/rule/rulebook.md`.承接 `rulebook_opencodego.md` R-OCGO-3⑦(官方月額表與用量端點限制之檔頭文字守門)與 R-OCGO-1⑦.

來源:主控派工(2026-12-09)——主控匿名讀取 Console Go 頁(Limits 分頁,伺服器端渲染,2026-12-09 快照 30 列)後,指出舊文件頁(2026-11-07 抄錄)之月額表已漂移,且 11-07 寫下之「官方月額逐模型獨立」與官方現載相反;另有使用端實測(Claude Haiku 5.5 長脈絡實作一次即耗盡 5 小時窗)與多把金鑰換鑰之副作用兩項須補入文件.**本輪只改文件與註解,不動執行程式、條目欄位與順序、版本;不連網、不呼叫真實 AI CLI／API.**

## R-OCGO-6 官方月額表之來源、共用額度之表述、使用端實測之標示、換鑰副作用之警示

1. **規則**:

   ①**月額表主來源**:`src/providers.mjs` 檔頭〈官方月額表〉以 Console Go 頁(`/console/go`,Limits 分頁,匿名可讀、伺服器端渲染)為來源,載抄錄日(2026-12-09)、「未實測,依官方表」、單位(每 5 小時估計請求數／美元月額,各分 Go／Go Plus);資料列須與快照逐列一致(順序、欄位、數字、徽章字樣);表已無 Go Teams 欄須明載(方案月費處可述 Go Teams,但 Limits 表無此欄,Teams 分頁之表本輪未查,不得寫成「已無 Teams 方案」);2026-11-07 之舊表全文不再出現,只留與新表之差異紀錄(兩表皆有之列數、金額同／變、新增列數、已無列數、欄位之增減),不重抄全表.舊文件頁(`/docs/console/go/`)不再稱為月額之「主」來源,指向新來源;其 5 小時／週／月之比例(20%／50%／100%)仍為 2026-11-03 抄錄,Console Go 頁表文字未載比例,須標明來源.

   ②**共用額度**:全部 Go 模型共用同一組 5 小時／週／月額度,各模型所列為只用該模型時之上限(須引官方原文:頁面「All Go models draw on the same limits」與 FAQ「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits. Each model's published limits assume using it exclusively.」);不得再出現「官方月額逐模型獨立」及依其推得之句.**混用多個模型時如何折算為本套件未實測**,須明寫,不得推論.`goQuotaGate.mjs`、`opencodeGoUsage.mjs` 檔頭同步更正;`quotaGate` 以整把金鑰之單一百分比擋其全部 `ocgo:` 條目與共用額度一致(用量端點只回整把金鑰百分比之限制仍成立,不是缺陷).

   ③**條目註解**:各 `ocgo:` 條目之月額與 2026-12-09 表一致(逐條核對無數值不符,2026-12-09 本輪結果:只改措辭、不改數字);共通註解指向新來源;「月額最低」類比較句須限定範圍(minimax 為本目錄條目中最低,新表另有多個未收模型為 $15).

   ④**使用端實測之標示**:凡非本套件實測之事實(Claude Haiku 5.5 之長脈絡實作:183 步中 181 步脈絡逾 100K token、最大 607K、快取讀取 75.4M token、兩把金鑰之 5 小時窗各於約 $2.89、$3.01 到頂,對照 $15×20%＝$3),須標「使用端實測」並載來源層級(主控 2026-12-09)與「非本套件實測」,且不收為條目;2026-12-09 Go 型錄新見之 id(`glm-5.4` 為首見;`hy4`、`hy4-flash` 已在 2026-12-02 之未收清單,`hy4-flash` 待使用端第 1042 項實測後另議)記入檔頭,本輪均不收,`ocgo:` 條目仍為 7 條.

   ⑤**換鑰副作用之警示**(文件,不加選項、不改遞補行為):`providers.mjs` 檔頭 Go 段與 README 金鑰遞補段各一句——換金鑰即以完整提示詞重新開始;會寫檔(或有其他副作用)之任務,後一把金鑰在已被改過之環境重跑,結果不可用,此類任務只給一把金鑰、到頂即停;`--session` 能否跨金鑰續接未測.

   ⑥**公開庫去識別**:原文引用可,使用端之專案、計畫、客戶名稱與本機路徑不入程式、測試、註解、sgud、README(來源只寫「使用端」「主控」與 Gitea 編號);盤點:`node <主控工具>/private-guard.mjs .`(本輪結果 CLEAN)。

2. **盤點指令**:
   - 舊句清零:`git grep -n "官方月額逐模型獨立\|月額逐模型獨立" -- src README.md`(應只剩載有「更正」之說明句,不得有依其推得之句).
   - 新來源:`git grep -n "opencode.ai/console/go" -- src README.md`.
   - Go Teams:`git grep -n "Go Teams" -- src README.md`(只在方案月費說明、「Limits 表已無 Go Teams 欄」與 Teams 分頁未查之句).
   - 月額表列數與逐列一致:本輪以暫存腳本讀「快照檔」與 `src/providers.mjs` 兩個路徑引數,取檔頭表頭列起連續 `//       | ` 列,逐列與快照比對(30 列、不一致 0;腳本未入版控,下輪須重寫);測試內之 `SNAPSHOT_ROWS` 夾具另有一份.
3. **站點全集**(2026-12-09):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/providers.mjs` 檔頭【OpenCode Go】段:權威來源、★用量與額度★ | 新來源行;共用額度與原文;Go $10／Go Plus $40;Teams 說明;5 小時窗 20% 經使用端實測、週 50% 未再核 | 已套 |
| 同上:★多把金鑰換鑰之副作用★ | 警示一段 | 已套 |
| 同上:Haiku 使用端實測、2026-12-09 新見 id | 標示與數字 | 已套 |
| 同上:★官方月額表★ | 30 列新表、無 Go Teams 欄、與 11-07 之差異紀錄 | 已套 |
| 同上:★用量端點之限制★ | 2026-12-09 更正與推得句之複核 | 已套 |
| `src/providers.mjs` 條目區共通註解、minimax 條 | 指向新來源;「最低」限定範圍 | 已套 |
| `src/providers.mjs` 未收之其餘 28 個之列舉句 | 維持 2026-12-02 型錄原文(`unit-providersBeamFreeRemoved` 釘住該句);新見 id 另列於上列「新見」段,不改該句 | 刻意不套(以新增段補述) |
| `src/goQuotaGate.mjs`、`src/opencodeGoUsage.mjs` 檔頭 | 共用額度更正;「免於被一併略過」句保留 | 已套 |
| `README.md` Go 段、`percent` 句、條目表後之核對句、未收模型條、金鑰遞補段 | 共用額度與原文、月額欄核對、Haiku、換鑰副作用 | 已套 |
| `README.md` 行為變更紀錄 | 本輪只補文件、無行為變更,**不新增編號條目**;2026-11-07 之歷史條目維持原文 | 刻意不套 |
| `docs/`(JSDoc 產生物) | 隨發布流程重產,本輪不重產(其內 `goQuotaGate.mjs.html` 仍為舊句) | 刻意不套 |
| 全域技能 `dispatch-opencode` 之 Go 段 | 主控處理(全域 §13 管道),本輪不改 | 不適用 |

4. **對應測試與指令**:`test/unit-providersOpencodeGoDocs.test.mjs`(本輪 47 案,其中 `describe('da1209b(第1044項)…')` 11 案:月額表 30 列逐列一致、三列另以人工鍵入原文獨立錨定〔Haiku $15、GLM-5.3 $200、Hy4 flash $100〕、漂移紀錄、用量與額度段、更正、更正之延伸至兩檔頭、條目註解之月額來源、Haiku 使用端實測、新見 id、換鑰副作用警示、README Go 段);既有之【主】來源測試與舊月額表測試依新事實改寫.斷言一律錨定在目標句本身(R-OCGO-3⑥).
   - 紅綠:修前(未動 src／README)13 案紅;修後 47 案綠.
   - 變異(2026-12-09,24 項,文字守門型):M1～M18——改一個數字、少一列、去徽章字樣、金額少一位、多一列、共用額度句改回獨立、舊句復原、換鑰警示句改寫(檔頭／README)、Haiku 數字誤植、使用端標示被刪(新見段／Haiku 段)、FAQ 原文引文被刪、README 共用額度句改回、`opencodeGoUsage.mjs` 共用額度句改回、Go Teams 敘述反向、抄錄日誤植(首輪 M10〔新見段之「主控」來源標示〕存活,補錨定斷言後重跑全殺死);外審後 M19～M24——qwen 月額多一位、新增 8 列清單少一名、README 換算主句被刪、minimax「只用該模型時」限定語被刪、Unlimited 句復原為自相矛盾寫法、其句尾「不依賴」改反——24／24 被抓到;每輪還原後以雜湊核對與變異前相同.
   - 外審(2026-12-09,兩家各自逐列比對 30 列並依 A～I 逐項):B 7 條(採 5:③Unlimited 句自相矛盾、minimax「最先到頂」缺限定、三條守門斷言偏弱;不改 2:`goQuotaGate.mjs` 之「從未實測」為既有不一致、README 換算句已加註),C 0 條;兩家皆確認 30 列與快照逐列一致、更正與原文相符.
   - 全套:`npm test` 同等之 unit 全套(`mocha --parallel "test/unit-*.test.mjs"`)2493 通過／1 略過／0 失敗(quiet-run 序列化執行,含外審後之修正);執行碼不變之證明:acorn 權杖序列比對 `src/` 三檔(註解外一致,另附負對照;外審修正後重跑仍 ALL-SAME).
   - 釘住既有句之他檔:Unlimited 句(③)另被 `test/unit-providersBeamFreeRemoved.test.mjs`「檔頭收錄範圍」案與 `unit-providersOpencodeGoDocs` 之 Unlimited 清單案釘住,改句須同改兩處.
5. **已知缺口與判準**:
   - Console Go 頁之「Relative request allowances」長條欄在萃取時被丟棄,快照無該欄值,表中未載.
   - Go Teams:Limits 表無此欄;頁面有 Individuals／Teams 切換,Teams 側之表未查(不得寫成 Teams 方案已無).
   - 5 小時窗為月額 20% 經使用端 Haiku 實測相符(約 $2.89、$3.01 對 $3);週 50% 未再核;頁面文字未載比例.
   - 混用多個模型時之額度折算:本套件未實測.
   - `hy4-flash` 是否 Unlimited／可收,待使用端第 1042 項實測.
   - ~~`src/goQuotaGate.mjs` 〔Unlimited免費期條目之連坐〕段稱「免費期模型於到頂金鑰上是否仍可呼叫從未實測」,與 R-OCGO-5 記載之 2026-11-30 實證不一致~~——**2026-12-09(da1209c)已改**,見下〈da1209c 收尾〉.
   - Unlimited 免費期模型是否計入共用額度未核實(本表列「∞」、舊文件頁標「不計額度」);quotaGate 連坐略過之行為不依賴此點.
   - `docs/` 未重產(發布流程處理).
   - 判準:已套＝上列站點全集皆「已套」或「刻意不套」並有測試守門;未套＝舊句復原、表與快照不一致、使用端實測缺標示、換鑰警示缺句.

## da1209c 收尾(2026-12-09,排程第 1044 項之續:只改註解、測試與 sgud,執行碼不變)

承接上文已知缺口之第 1 條(`goQuotaGate.mjs`「從未實測」與 R-OCGO-5 之 2026-11-30 實證不一致).

1. **規則**:

   ①**實證句須載條件與範圍**:凡引 2026-11-30 da762c 之實證(月視窗已到頂〔`rate-limited`、100%〕而 5 小時、週視窗為 0% 之第 1 把金鑰上,以 `quotaGate: false` 對 `ocgo:opencode-go/beam-free`〔當時之 Unlimited 免費期條目,已於 2026-12-02 因上游下架自內建目錄移除〕簡答 1 次、逾時 60 秒、6.9 秒成功)者,必寫「只該次、該模型、該視窗」,不得概括為「免費期模型於到頂金鑰上仍可用」;未實證之條件須逐項標示:①5 小時或週視窗到頂;②現存之 Unlimited 條目 `iceman-contributor-free`;③Unlimited 模型是否計入共用額度;④多次呼叫或長提示是否同樣成功.行為不改(是否內建「免費期條目免於整把金鑰之門檻」待裁示,見 R-OCGO-5).

   ②**同類句掃描**:同一實證在他處之轉述須同樣帶限定語——`src/providers.mjs`〔R-OCGO-5 指向行,約 285 行〕、`README.md` 行為變更第 108 項⑧;`src/providers.mjs` 約 312 行本已有限定.

   ③**數字一致**:`goQuotaGate.mjs`、`providers.mjs` 與 README 所載之簡答秒數(6.9)須相同(測試以正則取數後比對).

2. **盤點指令**:
   - 「從未實測」清零:`git grep -n "從未實測" -- src README.md`(`goQuotaGate.mjs` 不得再以「從未實測」稱該實證所涵蓋者).
   - 同類句:`git grep -n "免費期模型於到頂金鑰上" -- src README.md`(逐處須帶限定語).
   - 執行碼不變:以 acorn 逐檔取權杖序列,比對 HEAD 與工作樹(註解不計入權杖),`src/` 三檔 `goQuotaGate.mjs`〔1178 權杖〕、`opencodeGoUsage.mjs`〔793〕、`providers.mjs`〔1340〕皆一致;驗證工具本身須以「改數字、改字串、改標點、多一權杖、少一權杖」等變異驗過(以權杖偏移植入,不以文字正則——正則之變異會落在註解而假陰性).

3. **站點全集**(2026-12-09):

| 站點 | 內容 | 判定 |
|---|---|---|
| `src/goQuotaGate.mjs` 〔Unlimited免費期條目之連坐〕段 | 實證句加條件與範圍;四項未實證;行為不改 | 已套 |
| `src/providers.mjs` R-OCGO-5 指向行 | 「月視窗到頂之金鑰上, 該次該模型仍可用; 5小時、週視窗到頂時未測」 | 已套 |
| `README.md` 行為變更第 108 項⑧ | 加「僅第 1 把月視窗到頂之該次實測;5 小時、週視窗到頂時未測」 | 已套 |
| `src/goQuotaGate.mjs` 〔Unlimited免費期條目之連坐〕段首兩句(Unlimited 清單、連坐首句) | 由 `unit-providersBeamFreeRemoved` 與 `unit-providersOpencodeGoDocs` 釘住,不動 | 刻意不套 |
| `docs/`(JSDoc 產生物) | 隨發布流程重產 | 刻意不套 |

4. **對應測試與指令**:`test/unit-providersOpencodeGoDocs.test.mjs` 新增 `describe('da1209c(第1044項收尾)…')` 6 案(全檔 47 → 53 案):基準(Unlimited 清單與連坐首句仍在,修前即綠)、舊句清零、實證條件與範圍(只該次／該模型／該視窗)、未實證四項、數字一致(gate 段、`providers.mjs`、README 取數後皆為 6.9)、同類句限定語;修前(未動 `src/`、README)5 案紅、修後 53 案綠(與 `unit-providersBeamFreeRemoved`、`unit-noPersonalEmail` 同跑 72 通過;與 `unit-providersOpencodeFreeEntries` 同跑 79 通過);全套 unit(`mocha --parallel "test/unit-*.test.mjs"`,quiet-run 序列化)2499 通過／1 略過／0 失敗(2026-12-09;對照 da1209b 之 2493／1／0,多出者即此 6 案).

5. **sgud 整理(同輪,只搬移)**:`feedback.md`、`state.md`、`rulebook_opencodego.md` 三檔逾約 30KB,依 role-writer-for-sgud §3 整理:`feedback_20261209.md`(5 列已有處置列者連同處置列逐字抽出)、`state_da762.md`(da762／da762b 之〈一〉〈二〉〈三〉小節逐字搬出)、`rulebook_ocgodocs.md`(R-OCGO-3 本文逐字搬出,標題原位保留);機械驗證:原檔每一非空行皆出現於新檔(缺 8 行,皆索引列、指標句或引用更正之改寫),標題與條列集合相等,區塊逐行一致,行尾一致.**`feedback.md` 仍約 60KB**:88 列尚無處置列,依技能不得抽出,待主控逐列處置後方能再縮.
   - 搬移 sgud 檔前須 Grep `test/`:`unit-providersOpencodeFreeEntries.test.mjs` 讀 `sgud/state/state.md` 內之 da762b 小節,搬移後轉紅 1 案,改指 `state_da762.md`.

6. **已知缺口與判準**:
   - 是否內建「Unlimited 免費期條目免於整把金鑰之門檻」仍待裁示(R-OCGO-5;須另加條目標記並隨免費期結束下架或改標).
   - 5 小時／週視窗到頂時 Unlimited 條目之行為、`iceman-contributor-free` 之行為、是否計入共用額度、多次或長提示:仍未實證,須有已訂閱金鑰並經主控授權才能測.
   - 判準:未套＝實證句缺條件或範圍、同類句缺限定語、三處秒數不一致、`goQuotaGate.mjs` 執行碼權杖與 HEAD 不同.
