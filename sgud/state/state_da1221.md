# 現況(state)(類型:da1221——隨 wsemi 1.9.115 收斂與殘項九項)

索引見 `sgud/state/state.md`.只記現況,過程寫入經驗(`sgud/exp/experience.md`).規則見 `sgud/rule/rulebook_da1221.md`(R-FAILREASON-1、R-OCDENY-2、R-WSEMIREUSE-1、R-FETCHQUOTA-1、R-OWNOPT-5、R-ECHO-1)、`sgud/rule/rulebook_ownoptnested.md`(R-OWNOPT-2 第 5 點、R-OWNOPT-4)、`sgud/rule/rulebook_opencodefree.md`(R-OCFREE-2⑧ 第 g 項).

## 〇之1、索引列原文(2026-12-15 da1221 新增)

以下為 `state.md` 〈一〉表對應列之原文(第 1 欄類型｜第 2 欄檔｜第 3 欄內容).

| 2026-12-15 da1221(主控任務 20261215223757;隨 wsemi 1.9.115 收斂與殘項九項:`execCliOpt` 退場、失敗分類改依 `failReason`、opencode `doom_loop` 判 `denied`、DA1～DA7 改用 wsemi 函數、`content-length` 明確判定、`ownGet`／`ownRead` 不取不可列舉鍵、殘留回顯站點改固定詞彙、文件五項、回饋檔整理) | `sgud/state/state_da1221.md` 〇之1 | 未發布(預計 1.0.159;README 第 133 條;`package.json` 版本號本輪不改,仍為 1.0.158):①`execCliOpt`／`EXEC_CLI_READ_KEYS` 刪除、呼叫處改 `mergeOwn`;②CLI 類失敗結果之 `errorType` 改依 `failReason`(`errorType` 既有值與意義不變);③opencode 離開碼非 0 而 stderr 有 `permission requested: doom_loop` 者回 `errorType: 'denied'`(**行為改變**:原為 `exec`);④環境變數大小寫變體取字典序第一個且注入時全部刪除(**行為改變**)、`readEnvFile` 改 `fsReadText`(不再收 fd、URL、Buffer 路徑)、`cleanCodexRefs` 之 git 呼叫改 `execCli`、指紋改 `shaTag`;⑤`content-length` 非十進位數字視為未給;⑥`ownGet`／`ownRead` 不取不可列舉之自有鍵;⑦殘留回顯站點改固定詞彙、記錄接收函數之成員查找不取 `Object.prototype`;⑧文件;⑨回饋檔整理 |

## 一、版本與未發布之改動

- 未發布(2026-12-15 da1221;`package.json` 版本號本輪不改,仍為 1.0.158,預計 1.0.159;`dist/`、`docs/` 由發布流程產製,`docs/` 內之 `execCliOpt` 字樣為舊產物):
  - **第 1 項**:`src/ownObj.mjs` 刪 `execCliOpt`、`EXEC_CLI_READ_KEYS`;`checkAgyStdinSupport`、`quota/getQuotaAntigravity`(2 處)、`runExecCli`(3 處)改 `mergeOwn`;`unit-execCliOptRetired` 7 案.
  - **第 2 項**:新 `src/failReason.mjs`(`failReasonOf`、`isTimeoutFail`);`getErrorType`、`runExecCli.isTransientFailure`、`attemptDeadline.isTimeoutLike`、`failureKind`、`dispatchAiFallback`、`getQuotaAntigravity` 改依 `failReason`;`unit-failReasonClass` 40 案.
  - **第 3 項**:`opencodeDeny.createDenyWatch().doom()`、`dispatchOpencode` 之判定;`unit-opencodeDoomLoop` 17 案;其他權限類別於離開碼非 0 時維持 `exec`(R-OCDENY-2 第 2 點).
  - **第 4 項**:DA1 `genTmpFilePath`、DA2 `getEnvValue`(含刪除全部大小寫變體)、DA3 `cleanCodexRefs` 改 `execCli`、DA5 `castPintOr`、DA6 `shaTag`(4 站;`cliSpawnGate` 刻意不轉)、DA7 `fsReadText`;`unit-shaTag` 8 案、`unit-envCaseVariants` 7 案、`unit-wsemiReuseDa` 12 案.
  - **第 5 項**:`fetchQuotaJson.parseContentLength`;`unit-fetchQuotaJsonContentLength` 7 案.
  - **第 6 項**:`ownGet`／`ownRead` 不取不可列舉鍵;`unit-ownObj` O8 組 7 案.
  - **第 7 項**:`callUserFn` 三個固定詞彙常數;四個 REST 轉接器、`dispatchOpencode`、`readSafeOpt`、`readKeyOpt`、`dispatchAiFallback`、`callAiWithFallback`、`probeAnthropicKeys` 之 catch 改固定詞彙;`logAiOutcome.loggerMember`;`unit-echoFixedVocab` 16 案.
  - **第 8 項**:`readOwnOpt` 之 `keys`／`general` 差異入檔頭、JSDoc 與 README,`unit-readOwnOptDebug` 新增 1 案;`ownObj.mjs` 與 sgud 之「過渡」「待 wsemi」改記單一使用端;README 補 1M 級條目可用輸入約 92 萬 token;R-OCFREE-2⑧ 增第 g 項、`unit-providersOpencodeGoDocs` 之錨定表一律帶 `catalog` 欄並新增 3 案;README 19 個「未發布」標籤依發布提交核對後改為實際版號.
  - **第 9 項**:`sgud/feedback/feedback.md` 90801 B → 先附加本輪 8 列再抽出 12 列(有處置列者)至 `feedback_20261215.md`;主檔 89237 B,仍逾約 30KB 門檻(餘列多尚無處置列,不得抽出;dispatch-opencode 同步請求鏈 4 列判斷不抽,理由記於檔頭).
  - **本輪驗證(2026-12-16,最終樹)**:全套 `npm test` 3092 passing／6 pending／0 failing(基準 2966／6／0;pending 六案名單逐一相同;移除 10 個案名皆為 `execCliOpt`／`EXEC_CLI_READ_KEYS` 退場或固定詞彙改斷言所致之改名或刪除,新增 136 案名);機械變異(`mutcheck`)分三批共 200 項:殺 160／存活 38／逾時 2,存活與逾時共 40 項處置為補案 32(新增或修改案 23、既有案於擴大測試檔後轉殺 9)、等價 6(`checkAgyStdinSupport:92` 之 `maxRetries 0→-1`〔該站無 `debug` 鍵〕、`failReason.mjs:37` 之 `||→&&`、`getQuotaAntigravity:68` 之預設字串、`cleanCodexRefs:71`／`73` 三處)、逾時列以 `--bail --test-timeout` 重跑轉殺 2;補案後重跑 0 存活(等價 6 項除外).補案含:`unit-runExecCliRetrySeam` 新案(交 `execCli` 之 `retryDelayMs`／`maxRetries` 為本層判定之有效值;探針 `test/tools/probeRetryDelayWarnForTest.mjs` 每情境一子行程,因 `execCli` 之無效值警告同一參數每行程只一次)、`unit-echoFixedVocab` E7b／E8、`unit-wsemiReuseDa` T4 之 `execCli` 拋錯案、`unit-outputTokenMax` S3、`unit-opencodeDoomLoop` D5、`unit-execCliOptRetired` E4.

## 二、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 |
|---|---|---|
| `execCliOpt` 退場 | R-OWNOPT-5 第 4 點 | `unit-execCliOptRetired`(7);改寫之既有案:`unit-ownObj`(2 案改為匯出面)、`unit-ownOptPollution`(P4 組改為盤點行為)、`unit-ownOptSites`(1 案更名) |
| CLI 類失敗結果改依 `failReason` | R-FAILREASON-1 | `unit-failReasonClass`(40) |
| opencode `doom_loop` 判 `denied` | R-OCDENY-2 | `unit-opencodeDoomLoop`(17) |
| wsemi 函數改用(DA1～DA7) | R-WSEMIREUSE-1 | `unit-shaTag`(8)、`unit-envCaseVariants`(7)、`unit-wsemiReuseDa`(12);改寫之既有案:`unit-codexRefsClean` S4 |
| `fetchQuotaJson` `content-length` | R-FETCHQUOTA-1 | `unit-fetchQuotaJsonContentLength`(7) |
| `ownGet`／`ownRead` 不取不可列舉鍵 | R-OWNOPT-5 第 1 點 | `unit-ownObj` O8(7) |
| 殘留站點固定詞彙、記錄接收函數成員查找 | R-ECHO-1、R-OWNOPT-5 第 3 點 | `unit-echoFixedVocab`(16);改寫之既有案:`unit-dispatchApiAnthropic`(金鑰不外洩案)、`unit-dispatchApiRestRedact` S5、`unit-keyOptReject`(`length-getter-boom`) |
| `readOwnOpt` `keys`／`general` 文件 | R-OWNOPT-4 | `unit-readOwnOptDebug`(11,新增 1) |
| 條目註解型錄來源標示須與實際查詢相符 | R-OCFREE-2⑧ 第 g 項 | `unit-providersOpencodeGoDocs`(54,新增 3) |
| 回饋檔整理 | role-writer-for-sgud §3 | `unit-providersFreeStandingRule` F3(讀 `feedback_20261215.md`)、`unit-providersMuseSubqFlintFree`(README 第 125 條標題) |

## 二之1、外審後修正(2026-12-16 da1221b;README 第 134 條,併入同一「未發布(預計 1.0.159)」節)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 最後防線固定詞彙(`filterOpencodeFree` 末道與 `query threw:` 遮蔽、`cliSpawnGate` fail-open) | R-ECHO-1 第 1、2 點 | `unit-echoFixedVocab` E9～E11(4) |
| `ownRead` 單一描述子 | R-OWNOPT-5 第 6 點 | `unit-ownObj` O8 組(+2) |
| `snapChain` 走訪上限、`runExecCli` 取原型入 `try` | R-OWNOPT-5 第 7 點 | `unit-ownObj` O9 組(5);`test/tools/probeSnapChainForTest.mjs` |
| `getQuotaAntigravity` 不 reject(整體最後防線、暫存檔名失敗降級) | R-QUOTATIME-1 第 5 點 | `unit-getQuotaAntigravity`(+2) |
| 文件:`path is a directory`、記錄器呼叫形式、分類依據、`doom_loop` 條件 | — | README 守門四檔 |

本節之驗證於續作(da1221c)補完,見 〈二之2〉.

## 二之2、續作:驗證收尾(2026-12-16 da1221c)

| 功能 | 帳本 | 測試 |
|---|---|---|
| 單元測試自帶外部 AI CLI 守門(PATH 移除真 CLI 並斷言解析不到) | R-TESTGUARD-1 | `test/tools/cliGuardForTest.mjs`;`unit-cliGuard`(S1～S3 與盤點器自測) |
| `api-openai-responses` 回應值為不可轉字串之物件時不 reject | R-RESTTEXT-1 | `unit-dispatchApiOpenaiResponses`(+2) |

機械變異:`getQuotaAntigravity` 原存活與逾時 9 項皆殺;`ownObj` 54 項殺 54(其中 1 項須 `--bail`);`runExecCli` 21 項殺 17,其餘 4 項補案後皆殺;`api-openai-responses` 改動行 34 項殺 30、等價 4(`get` 之預設 `''` 改為未給,經 `textOrNone` 同回 `''`).

## 三、已知待辦

- `spec.fallback` 為陣列而元素之 getter 拋錯時,`isearr` 回 `false`、`callAiWithFallback` 把 `fallback` 視為未給(既有行為,本輪未改;提案列見 `feedback.md` 2026-12-15 `isearr` 列,待主控裁示).
- 其他權限類別於離開碼非 0 時是否判 `denied`:無證據可分「被拒而結束」與「過程中一次被拒」,維持 `exec`(R-OCDENY-2 第 2 點);日後取得實際簽章行證據再議.
- 回饋檔主檔仍逾約 30KB 門檻:待主控對各列回處置列後可再抽出.
- 發布:預計 1.0.159(由使用者之發布流程執行);發布後 `dist/`、`docs/` 由流程產製,`docs/` 內 `execCliOpt` 之舊字樣隨之更新.
