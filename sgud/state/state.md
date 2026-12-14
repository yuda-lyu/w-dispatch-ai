# 現況(state)

本檔記本套件**目前已開發功能之最新狀態**之**索引**;接續工作時先讀此檔,依類型開對應 `state_<類型>.md`,與規則帳本(`sgud/rule/rulebook.md` 索引 → 各 `rulebook_<類型>.md`)比對即知尚未做到者.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

> 2026-11-07 整理(第 325 項;本檔約 55KB,超過全域 §14 約 30KB 門檻):依功能類型拆為下列 `state_<類型>.md`,逐字搬移,節號與標題不變,不刪內容;本檔只留索引.每個類型檔皆保留 `## 一、版本與未發布之改動`／`## 二、功能現況(對應帳本與測試)`／`## 三、已知待辦` 三節.

> 2026-12-09 整理(da1209c;本檔約 33.6KB,逾約 30KB 門檻):〈一〉〈二〉〈三〉各三組小節(da762／da762b、da762c、dai799;含「各 CLI 之已驗證版本」表)逐字搬至 `sgud/state/state_da762.md`(節號與標題不變,不刪內容);索引列與〈二〉〈三〉之指引句之「本檔下列小節」改指該檔,其餘不變.

> 2026-12-13 整理(第 1149 項;本檔約 31KB,逾約 30KB 門檻):〈一〉表各列「內容」欄之長原文(整列一行)逐字搬至該列所指類型檔之 `## 〇之N、索引列原文` 節(一列一行,順序同原表;N 依首列出現順序編號,共 19 節);11 個依任務名分檔已逐字併入類型檔後刪除(各以 `## 〔併入〕<原檔名>` 分隔標題接在類型檔末):`state_da762.md` → `state_cliupdate.md`、`state_dai807.md` → `state_providers.md`、`state_dai1063.md` → `state_providers.md`、`state_dai1136.md` → `state_providers.md`、`state_da896.md` → `state_general.md`、`state_da977.md` → `state_spawngate.md`、`state_tdai1.md` → `state_safeopt.md`、`state_tdai1b.md` → `state_safeopt.md`、`state_tdai2.md` → `state_safeoptbilling.md`、`state_tdai3.md` → `state_opencodefree.md`、`state_dai1139.md` → `state_freestanding.md`(`state_safeopt.md`、`state_safeoptbilling.md`、`state_freestanding.md`、`state_cliupdate.md` 為新建類型檔);本檔〈一〉只留索引(類型｜新檔路徑與 〇之N｜摘要),〈二〉〈三〉之路徑已改指新位置;被搬移之原文內提及舊任務名檔者(如「見 `state_dai1139.md` 第五節」)屬歷史記載,依上列對照查.

> 版本註記:`state_general.md` 所載「已發布:1.0.55(2026-10-20)」為 2026-10-23 前後之記載,**已過時**(現 `package.json` 之 `version` 為 1.0.77);實際發布狀態以 npm 與 `package.json` 為準,本檔不代為更新.

## 一、版本與未發布之改動

| 類型 | 檔 | 內容(依時序之任務輪次) |
|---|---|---|
| 套件通則(已發布版本、sgud 遷移、規則帳本拆檔、遮蔽單一來源、子進程啟動分流／userfn／agy 之既有測試) | `sgud/state/state_general.md` 〇之1 | 已發布版本與未發布總則、遮蔽單一來源、userfn 探針、金鑰 opt 拒絕、t628 |
| Anthropic API 金鑰計費與失敗細分類(dispatch-run01／run02／run03) | `sgud/state/state_anthropic.md` 〇之2 | Anthropic API 金鑰計費、api-anthropic、failureKind、金鑰探測 |
| codex 條目(wda-run01) | `sgud/state/state_codex.md` 〇之3 | 2026-10-28 內建 codex:gpt-6.1-terra 條目 |
| opencode 免費條目漂移與 `filterOpencodeFree`、OpenCode Console(原 Zen)端點與文件對齊 | `sgud/state/state_opencodefree.md` 〇之4 | 免費條目漂移與 filterOpencodeFree、Console 端點對齊 |
| OpenCode Go 月費訂閱(條目與用量查詢)、單次輸出上限與截斷偵測、Go 型錄漂移對齊 | `sgud/state/state_opencodego.md` 〇之5 | Go 月費訂閱條目與用量查詢、輸出上限與截斷偵測、型錄漂移 |
| CLI spawn 守門、Go 用量冷卻、放行最小間隔與暫時性重試、訂閱類用量門檻與額度帳(da67／da320／ke340／da116) | `sgud/state/state_spawngate.md` 〇之6 | cliSpawnGate、quotaGate、minGapMs 與暫時性重試、額度帳 account 與重探 |
| agy 提示詞傳法 `promptVia` 與 stdin 路徑(stream-json)(ke342);Gemini 4 Hydrogen 條目(da-hy,Gitea #137) | `sgud/state/state_agy.md` 〇之7 | promptVia(stdin 路徑)、Hydrogen 條目、readOnly 真防寫 |
| CLI 失敗診斷 errorDetail、opencode 日誌對時擷取、成功結果 finish／outputChars(da110) | `sgud/state/state_diag.md` 〇之8 | 失敗 errorDetail、opencode 日誌對時擷取、finish／outputChars |
| 冷卻、健康與預算之語意邊界(排程第 402 項、併 Gitea #130;di402) | `sgud/state/state_cooling.md` 〇之9 | 封頂逾時、冷卻加長、持久連敗與 envDown、castBudgetMs |
| `timeoutMs` 與其餘毫秒設定之判定單一來源 `castTimerMs`／`castPintOr`(排程第 438 項;da-hy) | `sgud/state/state_timeout.md` 〇之10 | castTimerMs／castPintOr 判定單一來源(32 站點) |
| opencode 免費池用盡／免費層 429 即時終止(wda156,Gitea #156) | `sgud/state/state_oclimit.md` 〇之11 | 免費池用盡／429／訂閱到頂即時終止,回 quota／rate-limit |
| 內建條目因上游結構性失效而下架(排程第 583 項;Poolside laguna 兩條目) | `sgud/state/state_providers.md` 〇之12 | 移除 Poolside laguna 兩條目(HTTP 400 deactivated) |
| 2026-11-22 tdai1 維護批次(排程第 446、553、386、422、454、448③、388②、345 項;次數類 `castCountOr`、安全 opt 給了無效即拒絕 `readSafeOpt`、守門兩來源取嚴、opencode `denied`、codex `raw`／`commands` 與 `refs/codex/*` 清除、README 版號) | `sgud/state/state_safeopt.md` 〇之13 | tdai1:castCountOr、readSafeOpt 無效即拒絕、opencode denied |
| 2026-11-23 tdai1b 修正輪(承 tdai1 之裁示②;`dispatchOpencode` 之 `provider`／`useStoredAuth`、四家 CLI 與 `resolveProviders`／`resolveCatalogue` 之 `env`／`exes` 給了而非物件即拒絕;發布包配置全套) | `sgud/state/state_safeopt.md` 〇之13 | tdai1b:provider／useStoredAuth、env／exes 非物件即拒絕 |
| 2026-11-23 tdai2(承 tdai1b 之裁示;`env` 各變數值、`exes` 各 kind 值、`pick`／`patch` 給了而無效即拒絕;影響計費之 opt 盤點與處置) | `sgud/state/state_safeoptbilling.md` 〇之14 | tdai2:env／exes 各值、pick／patch、影響計費之 opt 給了無效即拒絕 |
| 2026-11-24 tdai3(排程第 341、445 項;免費池重新盤點與收錄 `oc:opencode/hy4-flash-free`、tidepool／iceman 不收;agy 真防寫 `readOnly`) | `sgud/state/state_opencodefree.md` 〇之4 | tdai3:收錄 hy4-flash-free(35 → 36 條)、agy readOnly |
| 2026-11-30 da762／da762b／da762c(四家 CLI 更新調研與已驗證版本;opencode free 模型收錄與補測;agy 群組候選;codex／agy 新模型條目;OpenCode Go 實測與收錄) | `sgud/state/state_cliupdate.md` 〇之15 | da762 系:四家 CLI 更新調研、免費模型與 codex／agy 新條目收錄 |
| 2026-12-01 dai799(連網守門紅燈:Go 型錄已下架之 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free` 自目錄移除) | `sgud/state/state_cliupdate.md` 〇之15 | dai799:Go 型錄已下架之兩條目移除(43 → 41 條) |
| 2026-12-02 dai807(連網守門紅燈:`oc:opencode/beam-free` 與 `ocgo:opencode-go/beam-free` 已自 Console 與 Go 型錄及 `opencode models` 消失而自目錄移除;新見 `beam-contributor` 單價 0 而不收) | `sgud/state/state_providers.md` 〇之12 | dai807:beam-free 兩條目下架移除(41 → 39 條) |
| 2026-12-03 da837(排程第 837 項;wsemi 1.9.95:CLI 非驗證失敗重試改用 `execCli` 之 `stopRetryIf`／`beforeRetry` 接縫、`dispatchOpencode` 判中之樹殺改用 `execProcessKillPid`;刪 `killProcessTree.mjs`) | `sgud/state/state_retryseam.md` 〇之16 | da837:execCli 重試接縫、execProcessKillPid 樹殺(R-RETRYSEAM-1～2) |
| 2026-12-04 補輪:測試衛生(排程第 846 項) | `sgud/state/state_general.md` 〇之1 | 測試衛生:全套不對外發請求、連網守門須明示開啟(R-TESTHYG) |
| 2026-12-04 JSDoc 範例與行註解不含個人 email／帳號名(第 863 項) | `sgud/state/state_general.md` 〇之1 | JSDoc 範例與註解不含個人 email(R-PRIVMAIL-1) |
| 2026-12-04 日期處理用 wsemi 日期函數(排程第 846、866 項) | `sgud/state/state_date.md` 〇之17 | 日期處理改用 wsemi time2msTZ(R-DATE-1) |
| 2026-12-04 配額換算之缺陷、自寫寫法改用 wsemi(排程第 896 項;wsemi `^1.9.102`) | `sgud/state/state_general.md` 〇之1 | da896:配額換算缺陷與自寫寫法改用 wsemi(R-WSEMISWAP) |
| 2026-12-07 da977(排程第 977 項;OpenCode Go 多把金鑰依月額度重置時刻排序,新選項 `goKeyOrder`) | `sgud/state/state_spawngate.md` 〇之6 | da977:goKeyOrder,Go 多金鑰依月額度重置排序(R-GOKEYORDER-1) |
| 2026-12-07 Gitea #320(緣起 #319;主入口匯出遞補層所用規則之純函數;使用端建議) | `sgud/state/state_general.md` 〇之1 | Gitea #320:主入口匯出 orderGoKeys 等純函數(R-EXPORT-1) |
| 2026-12-09 da1209b(排程第 1044 項;OpenCode Go 官方月額表換 Console Go 頁 2026-12-09 之 30 列、共用額度更正、使用端實測標示、換鑰副作用警示) | `sgud/state/state_opencodego.md` 〇之5 | da1209b:Go 官方月額表換新來源、共用額度更正(R-OCGO-6) |
| 2026-12-09 da1209c(排程第 1044 項收尾;`goQuotaGate.mjs`「從未實測」句依 2026-11-30 實證改寫;`feedback.md`／`state.md`／`rulebook_opencodego.md` 三檔過長整理) | `sgud/state/state_opencodego.md` 〇之5 | da1209c:「從未實測」句改寫、三檔 sgud 整理(R-OCGO-6 收尾) |
| 2026-12-09 負載下之計時型測試(排程第 1028 項) | `sgud/state/state_general.md` 〇之1 | 負載下計時型測試之時限常數(R-TESTHYG-3) |
| 2026-12-10 dai1063(第 1063 項;連網守門紅燈:`oc:opencode/flint-40b-free` 已自 `opencode models --refresh` 與 Console 型錄消失、依條目呼叫 2 次皆約 2s UnknownError〔R-OCFREE-2① 兩條件皆成立〕而自目錄移除) | `sgud/state/state_providers.md` 〇之12 | dai1063:flint-40b-free 下架移除(39 → 38 條) |
| 2026-12-13 dai1136(第 1136 項;連網守門紅燈:`oc:opencode/seaglass-alpha-free` 已自 `opencode models --refresh`〔三次〕與 Console／Go 型錄消失而自目錄移除;R-OCFREE-2① 第一條件成立、第二條件〔依條目呼叫約 2s UnknownError〕因任務書禁呼模型而未驗,同 dai807 先例) | `sgud/state/state_providers.md` 〇之12 | dai1136:seaglass-alpha-free 下架移除(38 → 37 條) |
| 2026-12-13 dai1139(第 1139 項;使用者明示「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」,R-OCFREE-2⑧、R-OCGO-1⑩;收 `oc:` 三條與 `ocgo:` subq,不收 `ocgo:` muse-ember〔兩把金鑰皆「Model access is disabled」〕) | `sgud/state/state_freestanding.md` 〇之18 | dai1139:收錄 oc: muse／subq／flint 與 ocgo: subq(37 → 41 條) |
| 2026-12-13 dai1139b(承 dai1139;使用者常設規則「有免費模型即自動實測與加入,資料隱私與是否使用由專案方自己決定,這邊不代為決定」;主控裁示:flint 脈絡長度補測、tidepool 全項重測、改序、取捨用語改為逐字引官方原文、帳本 R-OCFREE-2⑦⑧ 改寫) | `sgud/state/state_freestanding.md` 〇之18 | dai1139b:使用者常設規則、改序、flint 脈絡補測 |
| 2026-12-13 dai1139c(同任務第三輪;主控裁示三則:收 `ocgo:opencode-go/muse-ember-1.1-free`〔key#1 四項實測皆過〕、移除 4 條付費 `ocgo:`〔minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor〕、`getQuotaClaude` 取精確百分比) | `sgud/state/state_freestanding.md` 〇之18;`sgud/state/state_quotaprecise.md` | dai1139c:補收 ocgo: muse-ember、移除 4 條付費款(41 → 38 條) |
| 2026-12-13 dai911／dai911b(排程第 911、1148、1154 項,第 1048 項②③④;對外入口 `opt` 只讀自有屬性〔R-OWNOPT-1〕、Go 型錄 `beam-contributor` 實測不收〔R-OCGO-1⑩〕、`label`／`scope` 文件、檔頭「非改名」措辭與 R-OCFREE-2① 禁呼叫模型例外) | `sgud/state/state_ownopt.md` 〇之20 | dai911b:27 檔 29 處只讀自有屬性、`unit-ownOptEntrances` 122 案;待測 beam-contributor;待補驗 beam-free／seaglass 之第二條件 |
| 2026-12-14 dai1158(排程第 1158、1159、989、649、767 項;巢狀物件與內部交接物件只讀自有屬性〔`src/ownObj.mjs`〕、各層合併 `undefined` 視為未給〔行為改變〕、`debug` 一般鍵提示、REST 非 JSON 診斷不附含機密值前綴之 hex、`readEnvFile` 之 `opt.missing`、Go 用量端點「官方文件未載」句改寫) | `sgud/state/state_ownopt.md` 〇之21 | dai1158:未發布(預計 1.0.156);修前 89 列站點處置 68、維持 21;新增 7 個測試檔;全套平行與串列皆 2939 綠／6 pending／0 敗;帳本 R-OWNOPT-2～4、R-REDACT-6、R-ENVFILE-1;待裁示見該檔〈三〉 |
| 2026-12-14 dai1148c(排程第 1148 項重測;使用者指示「請標註會被拿去訓練模型,這交由專案方/使用方決定,這邊是主控與處理自有套件之功能,不代為決定」;重測 `ocgo:opencode-go/beam-contributor` 全過而收錄,官方〈Privacy〉逐字標註於條目首段與 README 隱私欄) | `sgud/state/state_freestanding.md` 六 | dai1148c:收錄於 `ocgo:` 群最末(38 → 39 條、`ocgo:` 5 → 6);新增 `unit-providersBeamContributorGo` 18 案、`unit-providersFreeStandingRule` 增為 35 案;未發布(預計 1.0.156);下游 `benchKit` 不自動納入;技能 `dispatch-opencode` 之同步建議見本輪報告 |
| 自專案端執行殼移入之 AI 件(da40／da42／da52／r3da) | `sgud/state/state_aishell.md` 〇之19 | 執行殼移入之 8 個匯出、逐次 budgetMs、oneline／strTruncate |

## 二、功能現況(對應帳本與測試)

功能表(功能 → 帳本 → 測試)分列於各類型檔之 `## 二` 節:`timeoutMs` 判定單一來源 → `state_timeout.md`;Anthropic／failureKind → `state_anthropic.md`;codex → `state_codex.md`;opencode 免費條目與 Console → `state_opencodefree.md`;OpenCode Go 條目／用量／輸出上限與截斷偵測／型錄漂移 → `state_opencodego.md`;spawn 守門／`quotaGate`／`minGapMs`／暫時性重試 → `state_spawngate.md`;執行殼移入之 AI 件(`resolveCatalogue`、`createAiCaller`、`logAiOutcome`、`oneline`、嚴格解析、契約字面) → `state_aishell.md`;agy `promptVia`／stdin 路徑 → `state_agy.md`;CLI 失敗診斷／日誌對時擷取／`finish`／`outputChars` → `state_diag.md`;opencode 免費池用盡／429 即時終止 → `state_oclimit.md`;封頂逾時／冷卻加長／持久連敗／期限約束重試／`castBudgetMs` → `state_cooling.md`;遮蔽單一來源與既有子進程／userfn／agy → `state_general.md`;內建條目因上游結構性失效而下架(Poolside laguna 兩條目) → `state_providers.md`;次數類／安全 opt／守門取嚴／opencode `denied`／codex 命令事件與 refs 清除(tdai1) → `state_safeopt.md`;opencode `provider`／`useStoredAuth` 與 `env`／`exes` 拒絕(tdai1b) → `state_safeopt.md`;`env` 各值／`exes` 各值／`pick`／`patch` 與影響計費之 opt(tdai2) → `state_safeoptbilling.md`;免費池 2026-11-24 盤點與 `hy4-flash-free` 收錄、agy `readOnly` 真防寫(tdai3) → `state_opencodefree.md`;OpenCode Go 多把金鑰依月額度重置時刻排序 `goKeyOrder`(da977) → `state_spawngate.md`;da762／da762b／da762c／dai799 → `state_cliupdate.md`;beam-free 兩條目下架(dai807) → `state_providers.md`;flint-40b-free 下架與條數由目錄推得之測試輔助(dai1063) → `state_providers.md`;muse-ember／subq-savant／flint-v1.1 與 `ocgo:` subq 收錄(dai1139)、`ocgo:` muse-ember 補收與 4 條付費款移除(dai1139c) → `state_freestanding.md`;`getQuotaClaude` 精確百分比與 `lockedReason`(dai1139c) → `state_quotaprecise.md`.

補(2026-12-13 dai911b):對外入口 `opt` 只讀自有屬性與同輪各項(Go 型錄重查／`beam-contributor`、`label`／`scope` 文件、檔頭措辭) → `state_ownopt.md`.

補(2026-12-14 dai1148c):`ocgo:opencode-go/beam-contributor` 重測全過並收錄、「以請求資料訓練」標註(由使用端決定)、`DEFAULT_FREE_MODELS` 下游盤點(`benchKit` 之 `freeModelsOf` 排除 `ocgo:` 訂閱類條目,不自動納入) → `state_freestanding.md` 六.

補(2026-12-14 dai1158):巢狀物件與內部交接物件只讀自有屬性、合併 `undefined` 視為未給、`readOwnOpt` 一般鍵之 `debug` 提示、REST 非 JSON 診斷之 hex 前綴、`readEnvFile` 之 `opt.missing`、Go 用量端點敘述改寫 → `state_ownopt.md`(規則見 `rulebook_ownoptnested.md`、`rulebook_redact.md` R-REDACT-6).

## 三、已知待辦

待辦與已知缺口分列於各類型檔之 `## 三` 節(無者標「本類型無」):~~次數類(`maxRetries` 等)G17② 順改~~(已於 2026-11-22 tdai1 完成,見 `state_safeopt.md`;餘「僅盤點固定之站點」仍見 `state_timeout.md`);tdai1 之裁示事項(`cleanCodexRefs` 預設、預設格式已有文字之被拒;opencode `provider`／`useStoredAuth` 與 `env`／`exes` 已於 tdai1b 套用;`env`／`exes` 各值、`pick`／`patch` 與影響計費之 opt 已於 tdai2 套用)與下游技能同步清單 → `state_safeopt.md`、`state_safeopt.md`、`state_safeoptbilling.md`(其〈四〉列 `patch` 逐 id 非物件值、`catalogue` 非陣列、`config`／`agent`、邊際項之裁示);~~agy 工作區內寫入未被「防寫」擋下(待裁示;da-hy)~~(已於 2026-11-24 tdai3 以 `readOnly` 處置,餘待辦見 `state_opencodefree.md`、`state_agy.md`);tdai3 待裁示(發布版號、`readOnly` 預設、tidepool／iceman 補測授權、下游技能同步)→ `state_opencodefree.md`;`goKeyOrder` 之已知限制、下游待辦與 `budgetMs` 邊界待裁示(da977) → `state_spawngate.md`;Anthropic 實測回填與已知限制 → `state_anthropic.md`;terra 條目缺口 → `state_codex.md`;免費條目缺口、待收錄 `pulse-alpha-free`、付費跨協定轉譯、`FreeUsageLimitError` 恢復時機、免費池未收之 3 個免費模型 → `state_opencodefree.md`;Go 與輸出上限待辦(含 ke339) → `state_opencodego.md`;spawnGate／quotaGate／minGapMs 待辦與訂閱類用量門檻待辦(ke340;含 Go 免費期條目連坐未處理之待實證條件) → `state_spawngate.md`;da40／da42 待對照處 → `state_aishell.md`;agy 預設是否改 stdin、stdin 路徑未驗證形狀、agy 用量欄位(ke342) → `state_agy.md`;codex／agy／claude `finish` 恆 unknown、agy Usage 傾印尾段、同模型並行日誌歸屬、直呼 REST 無 `finish`／`outputChars`、知識套件 WARN 連動(da110) → `state_diag.md`;真實額度用盡未能本機重現、`--print-logs` 失敗路徑不寫日誌檔為推定、POSIX 樹殺未實測、終止失敗之整合路徑未測、opencode-go 不臆測(wda156) → `state_oclimit.md`;CA 階段之同一發布窗、額度閘等候截斷後之背景查詢、CLI 接管重試不重新守門(di402) → `state_cooling.md`;experience 整理註記與 sgud 檔案大小盤點 → `state_general.md`;下游全域技能 `dispatch-opencode` 須同步已移除之 Poolside 條目、恢復收錄條件(dl583) → `state_providers.md`;da762／da762b／da762c／dai799 → `state_cliupdate.md`;未收新款 5 個、Go 段未收清單過時、flint 下架之下游同步(dai1063) → `state_providers.md`;dai1139 之未測項(flint 脈絡長度已於 dai1139b 補測)、~~`ocgo:` muse-ember 待重測~~(已於 dai1139c 補收)與下游同步(`DEFAULT_FREE_MODELS`、技能 `dispatch-opencode`;dai1139b 起不再裁示排除 flint,隱私由使用端決定) → `state_freestanding.md`;`getQuotaClaude` 精確百分比之已知限制(整數回退時仍為進位值、100% 不等於已拒絕)與下游說明同步 → `state_quotaprecise.md`;dai1158(2026-12-14):〈需另立〉四項已完成,餘 wsemi 擴充提案(自有快照入口等)與殘餘站點待裁示;dai911b(2026-12-13):~~〈需另立〉(巢狀物件、內部選項物件之原型污染、刻意未套之對外函數)~~(已由 dai1158 完成)、~~待測 `beam-contributor`~~(已於 2026-12-14 dai1148c 重測並收錄,見 `state_freestanding.md` 六)、`oc:opencode/beam-free` 與 `oc:opencode/seaglass-alpha-free` 之第二條件待補驗、R-OCFREE-2⑦ 部分 → `state_ownopt.md`.
