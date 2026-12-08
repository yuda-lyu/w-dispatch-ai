# 現況(state)

本檔記本套件**目前已開發功能之最新狀態**之**索引**;接續工作時先讀此檔,依類型開對應 `state_<類型>.md`,與規則帳本(`sgud/rule/rulebook.md` 索引 → 各 `rulebook_<類型>.md`)比對即知尚未做到者.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

> 2026-11-07 整理(第 325 項;本檔約 55KB,超過全域 §14 約 30KB 門檻):依功能類型拆為下列 `state_<類型>.md`,逐字搬移,節號與標題不變,不刪內容;本檔只留索引.每個類型檔皆保留 `## 一、版本與未發布之改動`／`## 二、功能現況(對應帳本與測試)`／`## 三、已知待辦` 三節.

> 版本註記:`state_general.md` 所載「已發布:1.0.55(2026-10-20)」為 2026-10-23 前後之記載,**已過時**(現 `package.json` 之 `version` 為 1.0.77);實際發布狀態以 npm 與 `package.json` 為準,本檔不代為更新.

## 一、版本與未發布之改動

| 類型 | 檔 | 內容(依時序之任務輪次) |
|---|---|---|
| 套件通則(已發布版本、sgud 遷移、規則帳本拆檔、遮蔽單一來源、子進程啟動分流／userfn／agy 之既有測試) | `sgud/state/state_general.md` | 已發布版本(1.0.55)與「工作區未發布之改動」總則、2026-10-23 sgud 遷移、2026-10-25 規則帳本拆檔;功能表:遮蔽單一來源、子進程啟動分流／userfn／agy;**2026-11-19 dai492i／dai492i2(未發布):wsemi `^1.9.69` 下游配合(判斷函數只收原始值且不拋錯)、可讀性探針 `probeReadable`(R-USERFN-4,含站點表)、金鑰型 opt `key`／`keys` 給了而無效即 `params` 拒絕(R-KEYOPT-1)**;待辦:sgud 檔案大小盤點、安全／計費純量 opt 給了而無效之處理(待裁示);**2026-11-24 tdai4＋tdai4b(未發布,預計 1.0.114):全庫遮罩改用 wsemi 共用遮罩、字樣 `***`(tdai4);補齊三家 REST、`dispatchOpencode`、`dispatchClaude` env 金鑰與樣式集收斂(tdai4b);帳本 `rulebook_redact.md` R-REDACT-1～3**;**2026-11-25 t628(未發布,1.0.118):三家 REST 與 `api-anthropic` 成功路徑遮蔽、`dispatchClaude` 繼承金鑰遮蔽、假伺服器之伺服器端取證通道(帳本 R-REDACT-4);sgud 逾約 30KB 之規則帳本六檔與 `feedback.md` 已整理(待辦「sgud 檔案大小盤點」已完成)** |
| Anthropic API 金鑰計費與失敗細分類(dispatch-run01／run02／run03) | `sgud/state/state_anthropic.md` | 2026-10-24～25 dispatch-run01／run02／run03:Anthropic Console API 金鑰計費、`api-anthropic`、父 session 變數移除、`failureKind`、CLI「沒額度」REST 交叉確認、金鑰探測、`*_KEYS` 分號;尚未驗證項;待主控實測回填之待辦 |
| codex 條目(wda-run01) | `sgud/state/state_codex.md` | 2026-10-28 wda-run01:內建 `codex:gpt-6.1-terra`(luna → terra → sol) |
| opencode 免費條目漂移與 `filterOpencodeFree`、OpenCode Console(原 Zen)端點與文件對齊 | `sgud/state/state_opencodefree.md` | 2026-10-30 run01(Gitea #25):免費條目漂移與 `filterOpencodeFree`;2026-11-03 da63(Gitea #63):OpenCode Console 端點與文件對齊;2026-11-18 wda530:`oc:opencode/glm-5.3-flash-free` 自 `opencode models` 消失而下架(連網守門紅燈;內建 38 → 37 條,未發布);待辦:免費池未收之免費模型(2026-11-24 tdai3 起 2 個:tidepool-alpha-free、iceman-free;hy4-flash-free 已收,見 `state_tdai3.md`) |
| OpenCode Go 月費訂閱(條目與用量查詢)、單次輸出上限與截斷偵測、Go 型錄漂移對齊 | `sgud/state/state_opencodego.md` | 2026-11-03 da65(Gitea #65):OpenCode Go 8 條 `ocgo:`、`opencodeGoUsage`;2026-11-04 da78(Gitea #78):輸出上限與截斷偵測;2026-11-07 ke339(Gitea #92):Go 型錄漂移對齊、新增 `crouton-alpha-free`(38 條);2026-11-10 da405:該條因上游下架移除(37 條,`ocgo:` 8 條) |
| CLI spawn 守門、Go 用量冷卻、放行最小間隔與暫時性重試、訂閱類用量門檻與額度帳(da67／da320／ke340／da116) | `sgud/state/state_spawngate.md` | 2026-11-04 da67(Gitea #67):`cliSpawnGate`、`quotaGate`;2026-11-05 da320(Gitea #85):`minGapMs` 與 `database is locked` 暫時性重試;2026-11-07 ke340(Gitea #93):`quotaGate` 擴及 claude 無金鑰者／codex／antigravity(預設開啟)、額度帳 `store.quota`、`quota-skip` 加 `source`、與 Go 共用判定件;2026-11-09 da116(Gitea #116):額度帳記帳號識別 `account`(email 雜湊)、帳命中後依節流判準定期重探、帳號改變或用量已低於門檻即作廢(`quota-ledger-void` 事件)、`forgetQuota` 明示清帳;待辦:無 CLI 入口、`account` 雜湊之待裁示、真實換帳號端到端待使用端觀察 |
| agy 提示詞傳法 `promptVia` 與 stdin 路徑(stream-json)(ke342);Gemini 4 Hydrogen 條目(da-hy,Gitea #137) | `sgud/state/state_agy.md` | 2026-11-13 da-hy(Gitea #137):內建新增 `agy:gemini-4-hydrogen-high`(37 → 38 條),本機實測(簡答、寫檔金絲雀分工作區內外、額度對照)寫入條目註解,未發布;2026-11-07 ke342(Gitea #94):`dispatchAntigravity` 新增 `promptVia`(argv／stdin／auto,預設 auto)與結果欄 `raw`;stdin 路徑只看 `result` 事件判成敗、無 result 一律失敗、extraArgs 衝突旗標拒絕、agy 最低版本 1.1.15 與舊版明確錯誤;待辦:是否改預設 stdin、未驗證形狀、用量欄位;2026-11-24 tdai3:新增 `readOnly` 真防寫(內建 5 條目自帶,見 `state_tdai3.md`、R-AGY-5) |
| CLI 失敗診斷 errorDetail、opencode 日誌對時擷取、成功結果 finish／outputChars(da110) | `sgud/state/state_diag.md` | 2026-11-08 da110(Gitea #110):四家 CLI 失敗結果加 `errorDetail` 與 `Exit code N: <尾段>`、opencode 失敗讀日誌對時擷取 `errorDetail.upstream`(`opencodeLog`)、成功結果 `finish`／`outputChars`、`baseErrorOf` 守住既有分類;待辦:codex／agy／claude 之 `finish` 恆 unknown、agy Usage 傾印、並行歸屬、直呼 REST 無此二欄、知識套件 WARN 連動(主控) |
| 冷卻、健康與預算之語意邊界(排程第 402 項、併 Gitea #130;di402) | `sgud/state/state_cooling.md` | 2026-11-11 di402(+ di402b:`envDown` 等待不以剩餘預算封頂、`callAiWithFallback` 帶出 `envDown`):封頂逾時 `budget-cut`、冷卻紀錄 `{at,n,reason}` 與加長(#130)、持久連敗與 `envDown`、期限約束一切重試、`castBudgetMs`(D11 甲)、`createFileStore` 同檔共用物件、匯出 `coolEntry`／`coolingOf`／`streakOf`;未發布,須與 CA 階段同一發布窗 |
| `timeoutMs` 與其餘毫秒設定之判定單一來源 `castTimerMs`／`castPintOr`(排程第 438 項;da-hy) | `sgud/state/state_timeout.md` | 2026-11-13 da-hy:32 站點(27 檔)由 `castPintOr` 改 `castTimerMs`(1～2147483647 之整數才採用,其餘用各入口預設,不夾上限;與 wsemi 1.9.59 `execCli` 判定一致);`castPintOr` 內部改 `iseint`(其餘毫秒設定同判定);由期限導出之逾時取整;`--print-timeout` 推導不再封頂;`unit-dispatchAntigravity` 之 printTimeout 案不再依賴子進程啟動速度;未發布;待辦:次數類(`maxRetries` 等)G17② 順改、僅盤點固定之站點 |
| opencode 免費池用盡／免費層 429 即時終止(wda156,Gitea #156) | `sgud/state/state_oclimit.md` | 2026-11-15 wda156:`dispatchOpencode` 預設補 `--print-logs --log-level ERROR`(`stopOnLimit`)、逐行監看 stderr、主要請求之 `Free usage limit reached`／`Rate limit exceeded` 列即樹狀終止、回 `quota`／`rate-limit`、不重試(`runExecCli` 之 `stopRetryIf`)、上游原因改取 stderr;遞補層無金鑰條目以 `reason 'quota'` 冷卻改派;2026-11-16 wda158(Gitea #158):訂閱 `opencode-go` 到頂(`OpenCode Go usage limit reached`)同樣終止並回 `quota`＋`limitScope 'key'`／`limitWindow`／`limitResetsInMs`／`limitUntil`、工作區代號遮蔽、遞補層對「有金鑰之訂閱到頂」改換組內下一把;未發布;待辦:真實額度用盡未能本機重現(訂閱到頂已有使用端實測)、POSIX 樹殺未實測、額度帳入帳與跨條目共享略過未做、其他視窗到頂與 429 不臆測 |
| 內建條目因上游結構性失效而下架(排程第 583 項;Poolside laguna 兩條目) | `sgud/state/state_providers.md` | 2026-11-21 dl583:移除 `oc:poolside/poolside/laguna-s-2.1` 與 `poolside:laguna-s-2.1`(`POST /chat/completions` 一律 HTTP 400 deactivated,`/models` 仍列;內建 37 → 35 條,未發布);`POOLSIDE_KEYS` 已無內建條目使用、通用機制不改;檔頭漂移紀錄、README 第 78 條、守門測試 `unit-providersPoolsideRemoved`(修前紅 11);待辦:下游全域技能 `dispatch-opencode` 同步(主控)、恢復條件 |
| 2026-11-22 tdai1 維護批次(排程第 446、553、386、422、454、448③、388②、345 項;次數類 `castCountOr`、安全 opt 給了無效即拒絕 `readSafeOpt`、守門兩來源取嚴、opencode `denied`、codex `raw`／`commands` 與 `refs/codex/*` 清除、README 版號) | `sgud/state/state_tdai1.md` | 2026-11-22 tdai1(未發布,預計 1.0.109):各項現況核實(386 已於 1.0.108 處理)、處置、帳本與測試對照、驗證(修前紅、變異、全套、負載重跑、複審);待辦:額度讀者 `exe`／`cwd` 與 opencode `config` 是否比照拒絕、`cleanCodexRefs` 預設、預設格式已有文字之被拒無從確認、下游技能同步清單(主控) |
| 2026-11-23 tdai1b 修正輪(承 tdai1 之裁示②;`dispatchOpencode` 之 `provider`／`useStoredAuth`、四家 CLI 與 `resolveProviders`／`resolveCatalogue` 之 `env`／`exes` 給了而非物件即拒絕;發布包配置全套) | `sgud/state/state_tdai1b.md` | 2026-11-23 tdai1b(未發布,同 tdai1 之 1.0.109 發布窗;README 第 85、86 條):`readSafeOpt` 增 `readProviderOpt`、`checkObjOpt`、`assertObjOpt`;起子行程之前判;全套 2083／13 pending／0 failing(本庫 `--parallel`×3、serial×1、發布包解開目錄×1);變異 47(4 存活皆等價);待辦:`exes`／`env` 各值、`pick`／`patch`、一般計費項、下游技能同步(主控) |
| 2026-11-23 tdai2(承 tdai1b 之裁示;`env` 各變數值、`exes` 各 kind 值、`pick`／`patch` 給了而無效即拒絕;影響計費之 opt 盤點與處置) | `sgud/state/state_tdai2.md` | 2026-11-23 tdai2(未發布,預計 1.0.110;README 第 87、88 條):`env` 值須為字串(`undefined` 合法＝移除,實測)、`exes` 值須為非空字串、`pick` 須為陣列、`patch` 須為物件(同步 throw);`model`〔四家 CLI 與 Typesafe〕、agy `effort`、opencode `outputTokenMax`、Anthropic `effort`／`fetch`、四個 REST `body`、claude `crossCheck`／`fetch` 給了而無效以 `params` 拒絕;盤點表含維持 K3 者;變異 70 終局全殺死;tdai2b 收尾(主控裁定):`patch` 逐 id 之值、`resolveCatalogue.catalogue`、`dispatchOpencode.config` 給了而無效即拒絕,`fetch`／`crossCheck` 保留,README 第 87、88 條;待辦:下游技能同步(主控)、全庫訊息字首統一 V19(另案) |
| 2026-11-24 tdai3(排程第 341、445 項;免費池重新盤點與收錄 `oc:opencode/hy4-flash-free`、tidepool／iceman 不收;agy 真防寫 `readOnly`) | `sgud/state/state_tdai3.md` | 2026-11-24 tdai3(未發布,預計 1.0.112;1.0.111 已於 11-23 發布):內建 providers 35 → 36(新增 hy4-flash-free);`dispatchAntigravity` 新增 `readOnly`(`--settings` deny `write_file(*)`＋`command(*)`),內建 5 個 agy 條目自帶 `true`(行為變更:工作區內寫入被擋);README 第 89、90 條;外部呼叫 opencode 15 次、agy 13 次;待辦:發布版號、`readOnly` 預設是否隨 `skipPermissions:false`、tidepool／iceman 補測授權、下游技能同步(主控) |
| 2026-11-30 da762／da762b／da762c(四家 CLI 更新調研與已驗證版本;opencode free 模型收錄與補測;agy 群組候選;codex／agy 新模型條目;OpenCode Go 實測與收錄) | 本檔〈一〉〈二〉〈三〉之「da762／da762b」「da762c」小節(原 `state_da762.md` 已併入本檔並刪除) | 未發布(預計 1.0.127;README 第 101～108 條與「各 CLI 之已驗證版本」節):claude、codex、opencode 不需改程式;agy 1.5.20 → 群組候選;新增 `oc:opencode/iceman-free`、`seaglass-alpha-free`(殿後、已補測)、`codex:gpt-6.2-sol`、`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`、`ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`;內建 36 → 43 條(其中 Go 路徑兩條已於 2026-12-01 dai799 移除,見下列);待辦見〈三〉 |
| 2026-12-01 dai799(連網守門紅燈:Go 型錄已下架之 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free` 自目錄移除) | 本檔〈一〉〈二〉〈三〉之「dai799」小節 | 未發布(1.0.129 已發布後之工作區改動;README 第 109 條;其後 2026-12-02 dai807 再 41 → 39,見下列):內建 43 → 41(`ocgo:` 10 → 8;未設 `OPENCODE_GO_KEYS` 者仍 33);付費之 `hy4-flash` 不收;Console 之 `oc:opencode/hy4-flash-free` 等 10 條順查仍在、零改動 |
| 2026-12-02 dai807(連網守門紅燈:`oc:opencode/beam-free` 與 `ocgo:opencode-go/beam-free` 已自 Console 與 Go 型錄及 `opencode models` 消失而自目錄移除;新見 `beam-contributor` 單價 0 而不收) | `sgud/state/state_dai807.md` | 未發布(1.0.133 已發布後之工作區改動;README 第 110 條):內建 41 → 39(`oc:opencode/*` 10 → 9、`ocgo:` 8 → 7;未設 `OPENCODE_GO_KEYS` 者 33 → 32);新測試 `unit-providersBeamFreeRemoved`(14 案)、全套 2358 passing／1 pending／0 failing;待裁示:`beam-contributor` 是否收錄與任務書「付費款」之說法;下游同步(w-knowledge-capture 之 `DEFAULT_FREE_MODELS`、主控外審 C 類鏈之 beam、技能 `dispatch-opencode`) |
| 2026-12-03 da837(排程第 837 項;wsemi 1.9.95:CLI 非驗證失敗重試改用 `execCli` 之 `stopRetryIf`／`beforeRetry` 接縫、`dispatchOpencode` 判中之樹殺改用 `execProcessKillPid`;刪 `killProcessTree.mjs`) | `sgud/state/state_retryseam.md` | 未發布(預計 1.0.135;README 第 111 條;帳本 R-RETRYSEAM-1～2):對呼叫端行為不變(`done.reason` 之 `'stopped'` 對應回 `'exhausted'`;呼叫端之 `beforeRetry` 不轉傳);有驗證且有期限之路徑保留接管(三項無法等價);新測試 `unit-runExecCliRetrySeam`(26 案)、變異 21／21 殺死、全套 2377 passing／1 pending;待辦:POSIX 樹殺屬 wsemi 未實測、docs 殘留頁、下游技能清單(主控) |
| 2026-12-04 補輪:測試衛生(排程第 846 項) | `sgud/rule/rulebook_testhyg.md` | 全套不對外發請求(每檔 `netGuard()`);連網守門改 `WDA_ONLINE_TESTS=1` 才跑(偵測上游下架須明示開啟);守門案不隨本機負載;README 第 113 條 |
| 2026-12-04 JSDoc 範例與行註解不含個人 email／帳號名(第 863 項) | `sgud/rule/rulebook_privmail.md` | 未發布:三個 `getQuota*` 範例改 `user@example.com`、agy 檔頭註解去帳號名、`docs/` 已重產(`dist/` 逐位不變);新測試 `unit-noPersonalEmail`(4 案);行為無改動(README 無需增列) |
| 2026-12-04 日期處理用 wsemi 日期函數(排程第 846、866 項) | `sgud/state/state_date.md` | 846 已發布(1.0.137);866 未發布(預計 1.0.138;README 第 114 條;帳本 R-DATE-1):`claudeLimitUntil` 之時區換算改 `time2msTZ`、`wsemi` `^1.9.98`、dist 已重建 |
| 2026-12-04 配額換算之缺陷、自寫寫法改用 wsemi(排程第 896 項;wsemi `^1.9.102`) | `sgud/state/state_da896.md` | 未發布(預計 1.0.139;README 第 115～120 條):H5 `isoOfMs`、可讀性探針改 `chkReadable`、對外入口 opt 只讀自有屬性、REST 重試 `pmRetry`、守門鎖 `pmKeyMutex`、`execCli` 之 `truncated` 不採用;帳本 `rulebook_wsemiswap.md` |
| 2026-12-07 da977(排程第 977 項;OpenCode Go 多把金鑰依月額度重置時刻排序,新選項 `goKeyOrder`) | `sgud/state/state_da977.md` | 已發布 1.0.143(2026-12-07;README 第 121 條;帳本 R-GOKEYORDER-1):有 2 把以上金鑰之 `ocgo:` 條目預設(`'monthlyReset'`)嘗試前並行查各把用量(共用 `quotaGate` 快取)、依月視窗 `resetsAt` 由早到晚排序、缺漏或失敗者排後、並列穩定,排序結果即嘗試順序(不輪轉);`'given'` 同修前;單把／非 Go／`quotaGate: false` 不查不排;`key-order` 事件;**預設行為變更**(Breaking changes);新測試 `unit-goKeyOrder`(43 案;排序受預算與中止約束);與使用端既有取法對拍規格內 0 不一致;`budgetMs` 邊界主控裁 (a) 維持並寫明(README 第 121 條⑦);待辦:下游同步(使用端、主控) |
| 2026-12-07 Gitea #320(緣起 #319;主入口匯出遞補層所用規則之純函數;使用端建議) | `sgud/rule/rulebook_export.md` | 未發布(預計 1.0.145;README 第 122 條;帳本 R-EXPORT-1):主入口新增 `orderGoKeys`、`agyGroupsOf`、`splitKeys`;`orderGoKeys` 之輸入檢測(非陣列或不可讀即拋固定訊息、稀疏與讀取拋錯之元素視同查不到)、`splitKeys` 之 opt 改經 `readOwnOpt`;遞補層與 `resolveProviders` 行為不變;新測試 `unit-exportHelpers`(13 案);全套 2496 passing／6 pending(連網守門 5、非 win32 案 1)／0 failing(2026-12-07);同輪修 `unit-noPersonalEmail` 掃描器漏略過 `test/tmp` 之平行偶發(E5);待辦:使用端改用(Gitea #320 發布後之續附);使用端盤點表第 4～7、9 列之語意收斂另案 |
| 2026-12-09 負載下之計時型測試(排程第 1028 項) | `sgud/rule/rulebook_testhyg.md` R-TESTHYG-3 | 未發布:只改 `test/`(新增 `test/tools/loadMarginForTest.mjs` 時限常數)與帳本;`src/`、`dist/`、版本號未改、行為不變;4 案皆測試端成因;改過之檔低負載全綠、4 案於有界負載各 6 次 0 紅;全套由主控於凍結碼跑;待辦:`src/` 內固定時限常數之案(codex refs 清理、git 探針 5000 毫秒)與行程內裕度 ≥1 秒者維持原狀 |
| 自專案端執行殼移入之 AI 件(da40／da42／da52／r3da) | `sgud/state/state_aishell.md` | 2026-11-01 da40／da42(Gitea #40／#42):自專案端執行殼移入之 8 個匯出與契約字面;2026-11-02 da52:逐次 `budgetMs`;r3da:`oneline` 與 `strTruncate` 站點 |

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

功能表(功能 → 帳本 → 測試)分列於各類型檔之 `## 二` 節:`timeoutMs` 判定單一來源 → `state_timeout.md`;Anthropic／failureKind → `state_anthropic.md`;codex → `state_codex.md`;opencode 免費條目與 Console → `state_opencodefree.md`;OpenCode Go 條目／用量／輸出上限與截斷偵測／型錄漂移 → `state_opencodego.md`;spawn 守門／`quotaGate`／`minGapMs`／暫時性重試 → `state_spawngate.md`;執行殼移入之 AI 件(`resolveCatalogue`、`createAiCaller`、`logAiOutcome`、`oneline`、嚴格解析、契約字面) → `state_aishell.md`;agy `promptVia`／stdin 路徑 → `state_agy.md`;CLI 失敗診斷／日誌對時擷取／`finish`／`outputChars` → `state_diag.md`;opencode 免費池用盡／429 即時終止 → `state_oclimit.md`;封頂逾時／冷卻加長／持久連敗／期限約束重試／`castBudgetMs` → `state_cooling.md`;遮蔽單一來源與既有子進程／userfn／agy → `state_general.md`;內建條目因上游結構性失效而下架(Poolside laguna 兩條目) → `state_providers.md`;次數類／安全 opt／守門取嚴／opencode `denied`／codex 命令事件與 refs 清除(tdai1) → `state_tdai1.md`;opencode `provider`／`useStoredAuth` 與 `env`／`exes` 拒絕(tdai1b) → `state_tdai1b.md`;`env` 各值／`exes` 各值／`pick`／`patch` 與影響計費之 opt(tdai2) → `state_tdai2.md`;免費池 2026-11-24 盤點與 `hy4-flash-free` 收錄、agy `readOnly` 真防寫(tdai3) → `state_tdai3.md`;OpenCode Go 多把金鑰依月額度重置時刻排序 `goKeyOrder`(da977) → `state_da977.md`;da762／da762b → 本檔下列小節.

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

待辦與已知缺口分列於各類型檔之 `## 三` 節(無者標「本類型無」):~~次數類(`maxRetries` 等)G17② 順改~~(已於 2026-11-22 tdai1 完成,見 `state_tdai1.md`;餘「僅盤點固定之站點」仍見 `state_timeout.md`);tdai1 之裁示事項(`cleanCodexRefs` 預設、預設格式已有文字之被拒;opencode `provider`／`useStoredAuth` 與 `env`／`exes` 已於 tdai1b 套用;`env`／`exes` 各值、`pick`／`patch` 與影響計費之 opt 已於 tdai2 套用)與下游技能同步清單 → `state_tdai1.md`、`state_tdai1b.md`、`state_tdai2.md`(其〈四〉列 `patch` 逐 id 非物件值、`catalogue` 非陣列、`config`／`agent`、邊際項之裁示);~~agy 工作區內寫入未被「防寫」擋下(待裁示;da-hy)~~(已於 2026-11-24 tdai3 以 `readOnly` 處置,餘待辦見 `state_tdai3.md`、`state_agy.md`);tdai3 待裁示(發布版號、`readOnly` 預設、tidepool／iceman 補測授權、下游技能同步)→ `state_tdai3.md`;`goKeyOrder` 之已知限制、下游待辦與 `budgetMs` 邊界待裁示(da977) → `state_da977.md`;Anthropic 實測回填與已知限制 → `state_anthropic.md`;terra 條目缺口 → `state_codex.md`;免費條目缺口、待收錄 `pulse-alpha-free`、付費跨協定轉譯、`FreeUsageLimitError` 恢復時機、免費池未收之 3 個免費模型 → `state_opencodefree.md`;Go 與輸出上限待辦(含 ke339) → `state_opencodego.md`;spawnGate／quotaGate／minGapMs 待辦與訂閱類用量門檻待辦(ke340;含 Go 免費期條目連坐未處理之待實證條件) → `state_spawngate.md`;da40／da42 待對照處 → `state_aishell.md`;agy 預設是否改 stdin、stdin 路徑未驗證形狀、agy 用量欄位(ke342) → `state_agy.md`;codex／agy／claude `finish` 恆 unknown、agy Usage 傾印尾段、同模型並行日誌歸屬、直呼 REST 無 `finish`／`outputChars`、知識套件 WARN 連動(da110) → `state_diag.md`;真實額度用盡未能本機重現、`--print-logs` 失敗路徑不寫日誌檔為推定、POSIX 樹殺未實測、終止失敗之整合路徑未測、opencode-go 不臆測(wda156) → `state_oclimit.md`;CA 階段之同一發布窗、額度閘等候截斷後之背景查詢、CLI 接管重試不重新守門(di402) → `state_cooling.md`;experience 整理註記與 sgud 檔案大小盤點 → `state_general.md`;下游全域技能 `dispatch-opencode` 須同步已移除之 Poolside 條目、恢復收錄條件(dl583) → `state_providers.md`;da762／da762b → 本檔下列小節.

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
- 官方 Go 頁已載用量端點與回應形狀(改址 `/docs/console/go/`):`providers.mjs` 檔頭、`opencodeGoUsage.mjs` 檔頭、README 之「端點官方文件未載」句與釘住該句之文字守門(`unit-providersOpencodeGoDocs`)待改寫.
- ~~hungerg-free、hy4-flash-free:是否 Unlimited 未核實(公開型錄 `monthly_usage` null);脈絡長度未測;限時免費,會下架(R-OCGO-1⑩).~~(2026-12-01 dai799 已下架移除.)

### dai799 待辦

- 付費 `hy4-flash`(疑為 hy4-flash-free 之付費款)是否收錄:須以已訂閱之金鑰依 R-OCGO-1⑩ 實測後由主控／使用者定(本輪未收).
- 下游同步(屬主控;只列不改):AI 設定庫技能 `dispatch-opencode` 之條目表與條數(43／`ocgo:` 10 → 41／8)、`references/opencode-check-history.md` 之版本列;使用端 w-knowledge-capture 之 `DEFAULT_FREE_MODELS` 不受影響(其判準排除 `ocgo:`).
- 下架判準⑩之「依條目呼叫回 `ProviderModelNotFoundError`」仍屬推定(本輪禁用金鑰,未呼叫驗證).
- 5 小時、週視窗到頂時免費期模型是否仍可呼叫未測(只測了月視窗).
