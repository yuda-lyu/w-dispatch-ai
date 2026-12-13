# 現況(state)(類型:對外入口 opt 只讀自有屬性、dai911／dai911b 同輪各項)

索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).規則見 `sgud/rule/rulebook_wsemiswap.md` R-OWNOPT-1.

## 〇之20、索引列原文(2026-12-13 dai911b 新增)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),順序同原表;`state.md` 只留索引列.

| 2026-12-13 dai911／dai911b(主控任務 20261213212259;排程第 911、1148、1149、1154 項,第 1048 項②③④;對外入口 `opt` 只讀自有屬性、給了而非一般物件即拒絕;Go 型錄 `beam-contributor` 金鑰實測;`label`／`scope` 文件;providers.mjs 檔頭措辭;sgud 整理) | `sgud/state/state_ownopt.md` | 未發布(`package.json` 版本號本輪不改;README 第 127 條):①第 911 項——27 個實作檔、29 處呼叫經 `src/readOwnOpt.mjs` 只讀 opt 之自有屬性、每鍵一次、給了而非一般物件即 `params`(帳本 R-OWNOPT-1;`unit-ownOptEntrances` 122 案);②第 1148 項——Go 型錄 37 個＝已收 5＋未收 32,`beam-contributor` 兩把金鑰簡答皆「Model access is disabled」故不收、條目數維持 38(帳本 R-OCGO-1⑩);③第 1154 項——`getQuotaClaude` 之 `label`(含範圍之顯示名)與 `scope`(機器判讀)改為文件註明;④第 1048 項②③④——檔頭「非改名」措辭、R-OCFREE-2① 之禁呼叫模型例外、「未收 28 個」過時文字、state 依任務名分檔整併 |

## 一、版本與未發布之改動

- 未發布(`package.json` 版本號本輪不改,仍為 1.0.154;`dist/`、`docs/` 由發布流程產製):
  - **第 911 項**:`src/readOwnOpt.mjs` 擴充 `options.all`(讀全部自有可列舉字串鍵、除 `general` 外皆嚴格、非一般物件拒絕)與 `options.lenient`(僅 `makeArrayCoverageValidator`);接上全部派工入口與工作流入口(站點全集見 R-OWNOPT-1 第 2 點).行為改變(破壞性):原始值、陣列、類別實例、`Object.create` 之物件、`Map`、函數、已撤銷之 Proxy 之 `opt` 由「視為 `{}`」改為 `params`;由原型帶進之設定不再被讀到;派工類入口任一自有鍵之 getter 拋錯即 `params`.`runFanout`／`runRolePipeline`／`runFanoutPipeline` 之失敗結果新增 `errorType: 'params'`(新欄位,既有欄位不變).README 第 127 條;27 個實作檔之 JSDoc `opt` 說明同步(58 行註解,逐行差異已核對只動註解).
  - **第 1148 項**:Go 型錄(2026-12-13)37 個＝已收 5＋未收 32(對話 26、決策 3、嵌入 3).`beam-contributor` 之官方原文、實測(兩把金鑰各 1 次簡答,皆約 3 秒回「Model access is disabled for beam-contributor in this workspace」)與判定(不收)記於 `src/providers.mjs` 檔頭 2026-12-13 dai911b 紀錄、`rulebook_opencodego.md` 與 `rulebook_opencodego_drift.md` 同日則;條目表零改動.R-OCFREE-2⑦ 改稱「依品質、穩定度與速度排」,狀態**部分**(既有條目次序不重排);⑧ 加 g 項(簡答不通即止、列待測).
  - **第 1154 項**:README 與 `src/quota/getQuotaClaude.mjs` 之 JSDoc 註明 `windows[].label` 為含範圍字樣之顯示名、`scope` 為機器判讀之欄位,回傳形狀不變.
  - **第 1048 項②③**:`src/providers.mjs` 檔頭與各處「非改名」「不是改名」改為「未見名稱對應之 id;無從以型錄證明是否改名,不以名稱推測為改名或後繼」(README 第 124 條、兩帳本、`state_providers.md`、`unit-providersSeaglassFreeRemoved`／`FlintFreeRemoved`／`MuseSubqFlintFree` 之釘住字串同改);【OpenCode Go】段「未收 28 個」之過時文字註明 2026-12-13 重查為 32 個;R-OCFREE-2① 加「任務書禁呼叫模型時之例外處置」(第一條件之最低證據、「第二條件未驗」逐處載明、補驗、未結清單).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 對外入口 opt 只讀自有屬性(27 檔、29 處) | R-OWNOPT-1 | `test/unit-ownOptEntrances.test.mjs`(122 案:O1 25、O2 28、O3 28、O4 28、O5 3、O6 2、O7 8;修前鏡像 66 紅／56 綠);改寫之 6 案:`unit-createAiCaller`(2)、`unit-resolveCatalogue`(1)、`unit-safeOpts` A7、`unit-wsemiSwap` W5、`unit-opencodeGoUsage`「最後防線」;例外 `unit-makeArrayCoverageValidator`(第 122 行不動)、`unit-exportHelpers`(`splitKeys` 不拋錯);mutcheck 補案 `test/unit-ownOptShapes.test.mjs`(17 案,S1～S6,見下節) |
| Go 型錄重查與 `beam-contributor` 判定 | `rulebook_opencodego.md` R-OCGO-1⑩ | 條目表零改動,既有條數／順序案不變;連網守門 `api-providersOpencodeGo`(`WDA_ONLINE_TESTS=1`) |
| 「未見名稱對應之 id」措辭、「未收 28 個」過時註記 | R-OCFREE-2①②(例外處置)、R-OCGO-1⑩ | `unit-providersSeaglassFreeRemoved`、`unit-providersFlintFreeRemoved`、`unit-providersMuseSubqFlintFree`、`unit-providersOpencodeGoDocs` |
| `getQuotaClaude` 之 `label`／`scope` 文件 | — | README 第 1154 項說明;JSDoc |

變異驗證(手動,27 站點逐一植入,G1 移除自有屬性限制、G2 拒絕改回視為 `{}`):首輪 G1 存活 2 處(`dispatchAiWkf` 之 `bound()` 取 `build(o)`、`runFanoutPipeline` 之 `opt = opt`),補 O7 後 27 站點 G1、G2 皆全紅.mutcheck(主控工具,只對本輪改動之 src)結果見下節.

### mutcheck(本輪改動之 src;主控工具 `tools/mutcheck.mjs`,只變異本輪改動行;2026-12-14 dai911b)

- 兩組:**A 組** 16 檔 276 個變異(`dispatchAiWkf`、派工類 7 檔、`opencodeGoUsage`、`probeAnthropicKeys`、`readOwnOpt`、`wkf/` 5 檔),首跑 killed 193／survived 83／timeout 0／invalid 0／base-reds 0;**B 組** 3 檔 37 個(`createAiCaller`、`dispatchAiFallback`、`dispatchApiAnthropic`),首跑 killed 30／survived 7.
- **存活 90 個(A 83、B 7)之處置全數填入,未處置 0**:**補案 46**(A 45、B 1;皆補於 `test/unit-ownOptShapes.test.mjs`,以 `--rerun` 重跑確認全數轉為被殺)、**等價 44**(A 38、B 6;各附可重跑之證據,重跑仍存活).補案後累計:A 238／276 被殺、B 31／37 被殺,餘 44 皆等價.
- **等價之四類**:①`readOwnOpt` 第 1 引數 `tag` 改 `undefined`(A 16、B 4)——`tag` 只是 wsemi `getOptReader` 警告之前綴,本函數只用 `rd.strict`／`rd.read`／`rd.opt`,`opt.debug` 為 `true` 時亦不輸出警告,訊息為固定字串;②第 4 引數 `general` 之 `[]` 改 `undefined`(A 12、B 2)——簽章 `general = []` 使兩者同值;③`src/readOwnOpt.mjs:75` 之 `rd.strict(…)` 各引數與回傳值變異(A 9)——該呼叫只於 `rd.opt !== 'object'` 時執行,wsemi 對非一般物件之 opt 先拋固定訊息,與其餘引數無關;④`src/readOwnOpt.mjs:81` catch 內 `own = null`(A 1)——前已初始化為 `null`.①②③④之證據為同一檔之 S5 equivalence 與 S1 案(debug＋`funLog` 蒐得 0 筆警告;`general` 省略與給 `[]` 之結果逐字相同;keys 空／全為一般鍵／含嚴格鍵三種之訊息皆同).
- **補案內容**:`test/unit-ownOptShapes.test.mjs` 17 案——S1 `readOwnOpt` 自身之契約 5(全部自有鍵模式拒絕非一般物件、`ownKeys` 拋錯之 Proxy、每個自有鍵只讀一次、`lenient` 與 `undefined`／`null` 之回傳形狀)、S5 equivalence 證據 1、S6 `makeArrayCoverageValidator` 之一般鍵 `onReject` 容忍拋錯 getter 而嚴格鍵拋 `TypeError` 2、S2 五個函數(`dispatchAiFallback`、`callAiWithFallback`、`runFanout`、`runFanoutPipeline`、`runRolePipeline`)對給了而非一般物件之 opt 之失敗結果全部欄位 5、S3 `opencodeGoUsage` 之 `params` 失敗 1、S4 `dispatchAiWkf` 綁定之三個工作流函數 defaults 併入與逐次 `callOpt` 覆寫 3.A 組有 1 個(`makeArrayCoverageValidator.mjs:97` 之 `['onReject']` → `undefined`)一度被誤歸等價,經探針比對原版與變異(拋錯 getter 於變異下被拒)才改補案(S6).

## 三、已知待辦

- **〈需另立〉(不在第 911 項,2026-12-13 主控裁定「嚴格僅及讀取」,巢狀物件另立)**:①`opt` 內之巢狀物件(`env`、`body`、`headers`、`spawnGate`、`quotaGate`、`defaults`、`callOpt`、provider 條目)之原型鏈讀取;②與本庫內部交接之選項物件於 `Object.prototype` 被污染時讀到繼承鍵(例 `src/runExecCli.mjs:507` 之 `get(opt, 'validate', null)`:污染 `validate` 後 `dispatchClaude`／`dispatchCodex` 回 `errorType: 'validation'`;`test/unit-ownOptEntrances.test.mjs` O3 因此改以 `budgetMs` 為污染鍵);③刻意未套之對外函數 `wkf/logAiOutcome`、`wkf/createAiEventLogger`、`coolEntry`、`coolingOf` 之 opt 讀取(鍵不涉安全、寫入目標、憑證去向、連網或計費,值層依 K7);④內部函數 `quota/toQuotaResult`、`quota/toQuotaWindow`、`quota/fetchQuotaJson`(opt 由本套件組成).
- **下游**:本機 6 個使用本套件之自有套件之呼叫點逐一盤點(套件名與案情依 sgud 規則不入公開庫,見本輪報告),皆為物件字面值、展開或不給 opt(其中 3 個只匯入 `providers` 資料),改後不受影響;**未查**:技能根之派工腳本範本、本機以外之使用端專案.發布後之下游連動(升版、AI 設定庫之 `dispatch-*` 技能同步)由主控進行.
- **待測:`beam-contributor`(Go 路徑)**:重測條件=工作區 owner／admin 開啟「Allow paid endpoints that train on request data」後,以條目原樣(依 muse-ember Go 條目之形:`OC_READONLY`、`--variant high`、`detectTruncation`)重跑簡答、推理題、read、寫檔金絲雀與脈絡長度(型錄 1M)全過才收,置於 `ocgo:` 群最末.該設定涉及使用者之資料取捨,本輪未動.
- **待補驗(R-OCFREE-2① 第二條件未驗,2 條)**:`oc:opencode/beam-free`(2026-12-02 dai807)、`oc:opencode/seaglass-alpha-free`(2026-12-13 dai1136)——於下一個准許呼叫模型之輪次,依條目原樣呼叫至多 2 次,確認失敗形狀為約 2s 之 `UnknownError`(`ProviderModelNotFoundError`);結果只增不改地追記於 `rulebook_opencodefree.md` 與 `providers.mjs` 檔頭;呼叫竟成功者不自行恢復條目,報告主控.
- R-OCFREE-2⑦ 之帳本狀態為**部分**:既有條目之次序(先前依隱私)不重排,待有評比數據(同機、同題、足夠次數)再議.
- 事故紀錄(dai911,已由主控接受):臨時驗證腳本以自編假金鑰呼叫 `opencodeGoUsage`,無效之 `timeoutMs` 被退回預設而照常送出 1 次 GET 至官方 Go 用量端點(401);無真實金鑰、程式碼或路徑外送.其後一律 `netGuardForTest` 下驗證,連網只限 1148 實測與前後用量讀取.
