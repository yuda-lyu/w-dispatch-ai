# 現況(state)(類型:套件通則(已發布版本、sgud 遷移、規則帳本拆檔、遮蔽單一來源、子進程啟動分流／userfn／agy 之既有測試))

本檔自 `state.md` 依功能類型拆出(2026-11-07,全域 §14;逐字搬移,節號與標題不變);索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).

## 〇之1、索引列原文(2026-12-13 自 state.md 搬入)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容),2026-12-13 逐字搬入,順序同原表;`state.md` 現只留索引列.

| 套件通則(已發布版本、sgud 遷移、規則帳本拆檔、遮蔽單一來源、子進程啟動分流／userfn／agy 之既有測試) | `sgud/state/state_general.md` | 已發布版本(1.0.55)與「工作區未發布之改動」總則、2026-10-23 sgud 遷移、2026-10-25 規則帳本拆檔;功能表:遮蔽單一來源、子進程啟動分流／userfn／agy;**2026-11-19 dai492i／dai492i2(未發布):wsemi `^1.9.69` 下游配合(判斷函數只收原始值且不拋錯)、可讀性探針 `probeReadable`(R-USERFN-4,含站點表)、金鑰型 opt `key`／`keys` 給了而無效即 `params` 拒絕(R-KEYOPT-1)**;待辦:sgud 檔案大小盤點、安全／計費純量 opt 給了而無效之處理(待裁示);**2026-11-24 tdai4＋tdai4b(未發布,預計 1.0.114):全庫遮罩改用 wsemi 共用遮罩、字樣 `***`(tdai4);補齊三家 REST、`dispatchOpencode`、`dispatchClaude` env 金鑰與樣式集收斂(tdai4b);帳本 `rulebook_redact.md` R-REDACT-1～3**;**2026-11-25 t628(未發布,1.0.118):三家 REST 與 `api-anthropic` 成功路徑遮蔽、`dispatchClaude` 繼承金鑰遮蔽、假伺服器之伺服器端取證通道(帳本 R-REDACT-4);sgud 逾約 30KB 之規則帳本六檔與 `feedback.md` 已整理(待辦「sgud 檔案大小盤點」已完成)** |
| 2026-12-04 補輪:測試衛生(排程第 846 項) | `sgud/rule/rulebook_testhyg.md` | 全套不對外發請求(每檔 `netGuard()`);連網守門改 `WDA_ONLINE_TESTS=1` 才跑(偵測上游下架須明示開啟);守門案不隨本機負載;README 第 113 條 |
| 2026-12-04 JSDoc 範例與行註解不含個人 email／帳號名(第 863 項) | `sgud/rule/rulebook_privmail.md` | 未發布:三個 `getQuota*` 範例改 `user@example.com`、agy 檔頭註解去帳號名、`docs/` 已重產(`dist/` 逐位不變);新測試 `unit-noPersonalEmail`(4 案);行為無改動(README 無需增列) |
| 2026-12-04 配額換算之缺陷、自寫寫法改用 wsemi(排程第 896 項;wsemi `^1.9.102`) | `sgud/state/state_da896.md` | 未發布(預計 1.0.139;README 第 115～120 條):H5 `isoOfMs`、可讀性探針改 `chkReadable`、對外入口 opt 只讀自有屬性、REST 重試 `pmRetry`、守門鎖 `pmKeyMutex`、`execCli` 之 `truncated` 不採用;帳本 `rulebook_wsemiswap.md` |
| 2026-12-07 Gitea #320(緣起 #319;主入口匯出遞補層所用規則之純函數;使用端建議) | `sgud/rule/rulebook_export.md` | 未發布(預計 1.0.145;README 第 122 條;帳本 R-EXPORT-1):主入口新增 `orderGoKeys`、`agyGroupsOf`、`splitKeys`;`orderGoKeys` 之輸入檢測(非陣列或不可讀即拋固定訊息、稀疏與讀取拋錯之元素視同查不到)、`splitKeys` 之 opt 改經 `readOwnOpt`;遞補層與 `resolveProviders` 行為不變;新測試 `unit-exportHelpers`(13 案);全套 2496 passing／6 pending(連網守門 5、非 win32 案 1)／0 failing(2026-12-07);同輪修 `unit-noPersonalEmail` 掃描器漏略過 `test/tmp` 之平行偶發(E5);待辦:使用端改用(Gitea #320 發布後之續附);使用端盤點表第 4～7、9 列之語意收斂另案 |
| 2026-12-09 負載下之計時型測試(排程第 1028 項) | `sgud/rule/rulebook_testhyg.md` R-TESTHYG-3 | 未發布:只改 `test/`(新增 `test/tools/loadMarginForTest.mjs` 時限常數)與帳本;`src/`、`dist/`、版本號未改、行為不變;4 案皆測試端成因;改過之檔低負載全綠、4 案於有界負載各 6 次 0 紅;全套由主控於凍結碼跑;待辦:`src/` 內固定時限常數之案(codex refs 清理、git 探針 5000 毫秒)與行程內裕度 ≥1 秒者維持原狀 |

## 一、版本與未發布之改動

- 已發布:1.0.55(`99a33bc`,2026-10-20).
- **工作區未發布之改動**,下次發布時一併帶出(使用者指示「更新 w-dispatch-ai 等下次再發布」):
  - (2026-10-23,主控直辦)指引要求文件遷移為 sgud 配置(`CLAUDE_experience.md` → `sgud/exp/experience.md`、`CLAUDE_rulebook.md` → `sgud/rule/rulebook.md`;`.gitignore` 調整、新建 `.npmignore`);`src/providers.mjs`:`oc:opencode/beam-free` 加脈絡長度實測註記(完整 1,048,576,不覆寫)、`oc:opencode/nemotron-3.5-super-vl-free` 覆寫 `limit`(context 1000000、input 950000、output 131072)並加實測註記.
  - 2026-10-25 規則帳本依全域 sgud 規則拆檔(`rulebook.md` 只留索引;內容逐字搬移,節號與標題不變).
  - (2026-11-19,dai492i 修正輪)`wsemi` 升至 `^1.9.69`(`isestr` 等判斷函數只收原始值:String 包裝物件為 `false`;判斷函數對任何輸入皆不拋錯,含已撤銷之 Proxy):`src/opencodeLimit.mjs`(`printLogsOn`、`logFlagsToAdd`)與 `src/dispatchAiFallback.mjs`(`keyFingerprint`)改為直接用原始字串、註解依新語意改寫;`unit-opencodeLimit`、`unit-dispatchAiFallbackKinds` 之包裝物件案依新語意改寫(包裝旗標／包裝金鑰視同未給);`asText`(轉型取文字,String 包裝物件仍拆包)行為未改.當時未完成者(全套 6 案紅:注入之物件已撤銷之 Proxy／toStringTag 拋錯之敵意輸入案,原靠判斷函數拋錯而轉 `params`;「keys 全為包裝物件」之 `claude` CLI 條目改走登入態計費)已由下一項(dai492i2)處理.
  - (2026-11-19,dai492i2 接續修正輪,同一工作樹未提交)**可讀性探針與金鑰型 opt 收嚴**:①新 `probeReadable`／`assertReadable`(`src/callUserFn.mjs`;帳本 `rulebook_userfnprobe.md` R-USERFN-4,附站點表):呼叫端給的物件／陣列之「不可讀」先經明確探針(內部標籤＋`Reflect.ownKeys`),不再借 wsemi 判斷函數對敵意輸入拋錯;站點:`readCallerObj`(含函數型)、`dispatchAiFallback`(providers 陣列與條目、`initState`、`keysAreActualAuth`、`isOfficialAnthropicEntry`)、`callAiWithFallback`(`buildChain`、`spec.fallback`)、`dispatchOpencode` 之 `config`、`filterOpencodeFree` 之 `env`、`resolveProviders`／`resolveCatalogue`(同步 throw);原 6 案紅依原規格轉綠(期望未改).②新 `src/readKeyOpt.mjs`(R-KEYOPT-1,見 `state_anthropic.md`):`key`／`keys` 給了而無效即 `params`、不起子進程不送請求.③新測試 `unit-probeReadable`／`unit-probeSites`／`unit-keyOptReject`;改寫 `unit-dispatchClaudeKey` R03／R08、`unit-dispatchAiFallbackKinds`(keys 全為包裝物件);README 行為變更紀錄第 77 項.④`sgud/exp/experience.md` 逾 30KB,依 role-writer-for-sgud 逐字抽出八節至 `experience_20261119.md`(主檔約 25KB).**未改、待裁示**:契約外之純量設定值(`sandbox`／`skipPermissions`／`addDirs`／`baseURL`／`exe` 等)於敵意值時視同未給／預設(依 dspec §11 影響安全／計費者應拒絕),見 R-USERFN-4〈契約外之純量設定值〉.

  - (2026-11-24,tdai4〔排程第 625 項,第 486 項之使用端〕,**未發布,預計 1.0.114**,`package.json` 之 `version` 與 `script.txt` 未動;`wsemi` 須 ≥1.9.73)**全庫遮罩改用 wsemi 共用遮罩、字樣統一為 `***`**:①`src/redactText.mjs` 重寫為對 wsemi `genDiagStreamMasker` 之薄包裝(單一入口;非串流入口整段 push＋flush,不用 `maskDiagText` 以免截斷超過 20000 字元之模型輸出);精確家族(`redactText`、串流 stdout)與診斷家族(`redactApiKeyText`、`maskApiKeys`、串流 stderr;另遮 `sk-ant-` 與內建憑證樣式);`REDACT_MASK` 常數與 `[REDACTED]` 字樣全數移除;②`opencodeGoUsage` 最後防線由自寫 `split/join` 改經入口;③`dispatchClaude` 帶 `key` 時 `onStdout`／`onStderr` 改以列為單位(wsemi 串流遮罩器,flush 補送;帳本 R-REDACT-2);④`errField(err,'cause.code')` 不改 `getDiagBriefErr`(型別與覆蓋不同,見帳本 R-REDACT-1「刻意不改」);⑤README 行為變更紀錄第 91～93 條(未發布,預計 1.0.114);⑥測試:`unit-redactText` 重寫(S1～S6)、新 `unit-redactSites`(盤點)、`unit-dispatchClaudeKey`／`unit-dispatchApiAnthropic`／`unit-probeAnthropicKeys`／`unit-fetchQuotaJson`／`unit-opencodeGoUsage` 新增最後防線與成功路徑案,其餘 8 個測試檔之 `[REDACTED]` 期望改 `***`。**驗證**:修前紅 47 項、修後綠;變異 56 項(55 殺死、1 等價);全套(`--no-parallel`、PATH 移除真 CLI)本庫與 `npm pack` 發布包解開目錄(自建 `node_modules`)皆 2201 passing／13 pending／0 failing;5 個 `api-` 測試以真 PATH 單跑 19 passing;eslint 0 新增(既有 3 項於未動之 2 檔);private-guard CLEAN;L0e 必修 0。tdai4 當時列為待裁示之「既有未涵蓋路徑」已由主控裁定於 tdai4b 補齊(見下條)。
  - (2026-11-24,tdai4b〔承 tdai4,主控裁定,與 tdai4 一次發布 1.0.114,**未發布**;`package.json` 之 `version`、`script.txt` 未動〕)**補齊四條秘密外洩路徑**(帳本 `rulebook_redact.md` R-REDACT-2～3):①(a)三家 REST(`api-openai-compat`／`api-openai-responses`／`api-typesafe-systemone`)錯誤路徑全部經 `red`／`redEarly`(遮蔽集合＝全部機密標頭值＋key);②(b)`dispatchOpencode` 遮蔽 `OPENCODE_AUTH_CONTENT` 所含之金鑰(`authSecretsOf`;結果、`failureDetail`／`deniedRule`、回調,回調以列為單位);③(c)`dispatchClaude` 只給 `opt.env.ANTHROPIC_API_KEY` 時與 `opt.key` 同一路徑(`maskKeys`,大小寫並存全遮);④(d)診斷家族併入 `DIAG_PATTERNS`(單一定義於 `redactText.mjs`,`failureDiag` 共用同一陣列);另 `redactResult`／`maskStreamCallbacks` 自 `dispatchClaude` 移入 `redactText.mjs` 共用、機密值變體(去空白、去 Bearer)、非憑證標頭排除表。測試:新 `unit-dispatchApiRestRedact`(21 案)、`unit-dispatchOpencodeRedact`(12 案),`unit-redactText`／`unit-redactSites`／`unit-dispatchClaudeKey`／`unit-logAiOutcome` 擴充,假 CLI 新增側通道報告 `lastReport()`(14 個既有測試改讀之)。**驗證**:修前紅(tdai4 完成後之 `src` 快照疊新測試)26 項失敗;變異 116 項:108 殺死、8 項等價;全套(`--no-parallel`、PATH 移除真 CLI)本庫與 `npm pack` 發布包解開目錄(自建 `node_modules`)皆 2240 passing／13 pending／0 failing;5 個 `api-` 測試以真 PATH 單跑 19 passing(其中一次 `fetch failed` 之連網守門略過,重跑通過);新測試連跑 20 次 0 敗;eslint 0 新增(既有 3 項於未動之 2 檔);private-guard CLEAN;L0e 必修 0。獨立複審(sonnet,唯讀)找出之 5 個欄位漏網與 README 矛盾已修(見經驗檔)。**sgud 整理**:`experience.md` 54KB 抽出為 `experience_20261124.md`／`experience_20261124b.md`(主檔約 12KB),`rulebook_spawn.md` 35KB 之 R-REDACT 區段抽出為 `rulebook_redact.md`(自驗逐字)。**待辦(既有)**:`feedback.md` 約 48KB、`rulebook_opencodego.md`／`rulebook_spawngate.md`／`rulebook_userfn.md` 等逾約 30KB 門檻,另輪整理(**2026-11-25 t628 已整理**,見下一條)。
  - (2026-11-25,t628〔排程第 628 項,tdai4b 需裁示①②②之主控裁定執行〕,**未發布,1.0.118**,`package.json` 之 `version`(現 1.0.117)與 `script.txt` 未動)**成功路徑遮蔽與繼承金鑰遮蔽**(帳本 `rulebook_redact.md` R-REDACT-4):①三家 REST 與 `api-anthropic` 之成功 `stdout`／`answers`(精確家族)與 `usage`／`finishReason`／`modelResolved`(診斷家族)遮蔽;新增 `redactDeep`(遞迴走訪字串值與屬性名,永不拋錯、失敗為 `null`)、`secretList` 之 JSON 跳脫形變體、`finishReason` 先遮再正規化再遮、`secretHeaderValues` 排除值為 `undefined`／`null` 之標頭;②`dispatchClaude` 之 `inheritedKeyOf`(繼承自 `process.env.ANTHROPIC_API_KEY`,僅遮蔽、不參與失敗分類);③**假 API 伺服器之伺服器端取證通道**(`requests()`／`lastRequest()`／`clearRequests()`),12 案以成功回聲驗標頭之測試改讀之(其中 9 案於遮蔽後轉紅);④README 行為變更第 98～100 條(未發布,1.0.118;第 94、96、97 條加指標);⑤sgud 整理:六個逾約 30KB 之規則帳本抽出節至 `rulebook_ocoutputcap.md`／`rulebook_spawngap.md`／`rulebook_userfnprobe.md`／`rulebook_agyreadonly.md`／`rulebook_keyopt.md`／`rulebook_safeoptbilling.md`(主檔留標題與指標,腳本自驗逐字),`feedback.md` 47KB 把已有處置列之 25 列抽出至 `feedback_20261125.md`(27KB)。**驗證**:修前紅(開始前 `src`〔HEAD,LF〕疊新測試,9 檔 276 案)238 passing／38 failing:`unit-dispatchApiRestRedact` 30 紅(57 案)、`unit-dispatchClaudeKey` R09 5 紅、`unit-dispatchApiAnthropic` 2 紅、`unit-redactSites` S5 紅、`unit-redactText` 載入即失敗,修後綠;遮蔽改動後原測試轉紅 10 案(9 案取證通道、1 案 `redactSites` S1 字面值)已改;變異 47 項:45 殺死、2 等價;獨立複審(sonnet,唯讀,412 探測格)之 L1、L2、C3、M1(部分)已修,餘列已知限制(帳本 R-REDACT-4);全套(`--no-parallel`、PATH 移除真 CLI)本庫、環境設有 `ANTHROPIC_API_KEY` 之敵意配置、`npm pack` 發布包解開目錄(自建 `node_modules`、解析守門)皆 2295 passing／13 pending／0 failing;新測試與改讀之測試共四組各連跑 20 次(80 次)0 敗;5 個 `api-` 測試以真 PATH 單跑 19 passing;eslint 0 新增(既有 3 項於未動之 2 檔);private-guard CLEAN;L0e 必修 0。**需主控裁示**:成功路徑是否限縮自給標頭值之遮蔽(M1,見帳本)。

  - (2026-11-27,dai650〔排程第 650 項,wsemi 1.9.82 起遮罩器內建機密值之 JSON 跳脫形之下游收斂〕,**未提交未發布**,`package.json` 之 `version`(1.0.120)與 `script.txt` 未動;`wsemi` 依賴下限 `^1.9.81` → `^1.9.82`,`package-lock.json` 同步)**`secretList` 刪除自行展開之 JSON 跳脫形**(`src/redactText.mjs`):保留原值、去空白、去 `Bearer` 前綴三變體、長度下限 6、去重(去重為冗餘,wsemi 以 `Set` 去重,同修前保留);三個呼叫點(`maskFull`、`redactDeepCore`、`createStreamRedactor`)照舊以 `genDiagStreamMasker(secretList(secrets), …)` 建立。遮蔽結果不變(對拍 1327 案:改前＋wsemi 1.9.81 對改後＋1.9.82 為 0 差異;唯「改前＋1.9.82」之過渡組合比改後多遮兩層跳脫形 `J(J(x))` 126 案,屬碰巧而非規格,見帳本 R-REDACT-4 刻意不套)。新增 `unit-redactText` S9b(10 類金鑰×3 種登錄形態×3 種文字形態×4 個入口);wsemi 退化變異 M1～M6 於新根轉紅(M5、M6 只有 S9b 抓得到)、對舊根全存活。帳本 `rulebook_redact.md` R-REDACT-5、`rulebook_redactmut.md` R-REDACT-5 變異驗證;README 第 98 條述及處同步。全套結果見 `sgud/state/state.md` 索引之最近驗證。

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 遮蔽單一入口 `src/redactText.mjs`(經 wsemi 共用遮罩、字樣 `***`、精確／診斷兩家族、金鑰樣式集 `DIAG_PATTERNS` 單一定義、站點全集 12 檔)與串流遮罩以列為單位;四條補齊路徑(三家 REST、`dispatchOpencode`、`dispatchClaude` 之 env 金鑰、樣式集) | R-REDACT-1～3(`rulebook_redact.md`)、R-ANTHROPIC-1 | `test/unit-redactText.test.mjs`、`test/unit-redactSites.test.mjs`(盤點)、`unit-dispatchApiRestRedact`、`unit-dispatchOpencodeRedact`、`unit-dispatchClaudeKey`(R05)、各站點既有測試(字樣 `***`) |
| 子進程啟動分流、validate、注入函數、agy | `rulebook_spawn.md`／`rulebook_userfn.md`／`rulebook_agy.md` | 既有測試(全綠) |
| 可讀性探針(不借判斷函數拋錯之防線;wsemi 1.9.69 下游) | R-USERFN-4(`rulebook_userfnprobe.md`,含站點表) | `unit-probeReadable`、`unit-probeSites`、`unit-userFnHostile`／`unit-userFnValidate`／`unit-userFnWorkflow`(原 6 案) |
| 金鑰型 opt(`key`／`keys`)給了而無效即拒絕 | R-KEYOPT-1(`rulebook_keyopt.md`) | `unit-keyOptReject`、`unit-dispatchClaudeKey`(R03／R08)、`unit-dispatchAiFallbackKinds`(keys 全為包裝物件) |

## 三、已知待辦

- **(已於 2026-11-22 tdai1〔排程第 553 項,主控裁示照辦〕處理,見 `state_tdai1.md` 與 `rulebook_safeopt.md` R-SAFEOPT-1;併處 A3、B2、C1、A5、A7;原文保留供對照)(2026-11-19 dai492i2,待主控裁示)影響安全／計費之純量設定值「給了而無效」之處理**:codex `sandbox`(退回 `workspace-write`)、claude／agy `skipPermissions`(退回 true)、agy `addDirs`(退回 `[cwd]`)、REST `baseURL`(退回官方端點,金鑰改送官方)、各家 `exe`／`cwd`,於給了一般無效值(如數字)時修前即退回預設;1.9.69 起已撤銷之 Proxy 等敵意值亦同(修前為 reject)。依 dspec §11 應「給了而無效即拒絕」,本套件僅對 `key`／`keys` 落實(R-KEYOPT-1),其餘待裁示是否比照並另派。
- **(2026-11-19 dai492i2,已知、未改)**:`createAiCaller` 之 `onUsage` 於 `try` 事件入帳,條目因 params 失敗(無效 `kind`、不可讀條目、`keys`／`key` 給了而無效)未實際送出仍發 `try`(既有行為);`getQuotaClaude`／`getQuotaCodex` 之不可讀 `opt.env` 改查預設帳號;`probeAnthropicKeys` 之不可讀 `keys` 引數回空結果;`makeArrayCoverageValidator` 之不可讀 `contentFields`／`maxLengths` 放寬驗證器;`callAI(prompt, o)` 之不可讀 `o` 視同 `{}`;`dispatchClaude` 等之頂層 `opt` 為已撤銷之 Proxy 或 `opt.key` 為拋錯 getter 時於 try 外 reject(修前即有,契約外);`resolveProviders` 條目同時帶 `envVar` 與無效 `keys` 時以 env 金鑰覆蓋(`isearr` 與 `readKeys` 語意不同)。
- 2026-11-19(dai492i2):`sgud/exp/experience.md` 約 51KB 逾門檻,八節(da405、ke339、ke340、ke342、da110、da116、di402、d417)逐字抽出至 `experience_20261119.md`(約 33KB,**本檔亦已逾約 30KB 門檻**,是否再依類型拆分待主控安排),主檔約 25KB.

- `sgud/exp/experience.md` 已於 2026-11-03(da65)依全域設定 §14 整理:舊經驗抽出為 `experience_20261103.md`(逐字搬移,節號與標題不變),主檔約 14KB(加 da65 一節後約 18KB).
- 2026-11-08(da110):`sgud/exp/experience.md` 加 da110 一節後逾門檻(約 34KB),已把 2026-10-23～11-05 之四節逐字抽出至 `experience_20261108.md`(約 18KB),主檔約 17KB;上列三檔仍未動.
- **sgud 檔案大小**(2026-11-07 盤點,全域 §14 約 30KB 門檻):`sgud/rule/rulebook_spawngate.md`(約 35KB)、`sgud/rule/rulebook_opencodego.md`(約 34KB,本輪加入 ke339 後)、`sgud/exp/experience_20261103.md`(約 31.5KB)已逾門檻;第 325 項僅要求整理 `state.md`／`experience.md`,上列三檔未動,是否依類型再拆待主控安排.

## 〔併入〕state_da896.md(2026-12-13 自 state_da896.md 逐字併入)

# 現況(state):配額換算之缺陷、自寫寫法改用 wsemi(排程第 896 項,2026-12-04)

只記現況,過程寫入經驗.索引見 `state.md`;規則見 `sgud/rule/rulebook_wsemiswap.md`(R-QUOTATIME-1、R-OWNOPT-1、R-RESTRETRY-1、R-UPGRADE-1、R-CALLWSEMI-1)與 `rulebook_userfnprobe.md`(R-USERFN-4).

## 一、版本與未發布之改動

- `package.json` 之 `version` 為 1.0.138(已發布);本節改動**未發布**(預計 1.0.139;README 第 115～120 條;版號與發布由主控處理).
- 相依:`wsemi` `^1.9.102`(自 `^1.9.98`);`dist/`、`docs/` 未重建(發布流程自動產製).
- 新增 `src/quota/isoOfMs.mjs`、`src/readOwnOpt.mjs`、`src/retryRestCall.mjs`;刪除 `src/buildValidator.mjs`(改用 wsemi `buildOutputValidator`).
- 最近一次驗證(2026-12-05):全套平行與串行皆 2439 passing／6 pending／0 failing(pending 為 5 個需 `WDA_ONLINE_TESTS=1` 之線上守門案與 1 個非 win32 案).

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 配額時間換算之上界與有效數字(H5) | R-QUOTATIME-1 | `test/unit-quotaTimeBounds.test.mjs` |
| 可讀性探針改 `chkReadable`(固定詞彙) | R-USERFN-4 | `unit-probeReadable`、`unit-keyOptReject` |
| 對外入口 opt 只讀自有屬性(2026-12-13 第 911 項已套於全部派工入口;現況見 `state_ownopt.md`) | R-OWNOPT-1 | `test/unit-ownOptEntrances.test.mjs`(122 案)、`test/unit-wsemiSwap.test.mjs`(W5) |
| REST 四家重試(`pmRetry`) | R-RESTRETRY-1 | `unit-wsemiSwap`(W8)、`unit-retryDeadline`、各 REST 測試 |
| 守門互斥鎖(`pmKeyMutex` `waitMs`) | `rulebook_spawngate.md` | `unit-cliSpawnGate*`、`unit-gateHintsMerge` |
| `execCli` 之 `truncated` 不採用 | R-UPGRADE-1 | `test/unit-execCliMaxBuffer.test.mjs` |
| 其他 A／B 類改用 wsemi 之站點與刻意不改者 | R-CALLWSEMI-1 | 各原有測試、`unit-wsemiSwap`(W1～W4、W6、W7、W9)、`unit-strTruncateSites` |

## 三、已知待辦

- 外審(2026-12-05)未改之三項與可接受差異見 `rulebook_wsemiswap.md` R-CALLWSEMI-1 第 4 點.
- ~~派工入口之 opt 尚未改「只讀自有屬性」~~、~~讀嚴格鍵之入口對原始值／陣列 `opt` 仍視為 `{}`~~:兩項已於 2026-12-13 第 911 項(dai911／dai911b)完成並經主控裁定(嚴格僅及讀取;`makeArrayCoverageValidator` 為已裁定之例外),現況與〈需另立〉見 `state_ownopt.md`、規則見 R-OWNOPT-1.
- 下游同步:本套件發布後,AI 設定庫之全域技能執行依賴由主控連帶更新;`dispatch-codex` 等技能描述中 `src/buildValidator.mjs` 之字樣已過時(該檔刪除).
