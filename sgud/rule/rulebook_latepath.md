# 規則帳本(類型:相對路徑於呼叫當時定案)

> 2027-01-01 dd2074 建立(跨套件規格〈輸入參數之檢測機制〉V25).主檔索引見 `sgud/rule/rulebook.md`.

## R-LATEPATH-1 收路徑之入口於檢測之後、任何等待之前轉為絕對路徑,其後只用該值

1. **為何**:等待(守門、版本探測、前一次嘗試、額度查詢)之後才由系統解析相對路徑者,其間使用端切換工作目錄,就會在他處執行 CLI、刪他處之 `refs/codex/*`、覆寫他處之同名檔.
2. **轉法單一來源** `src/toAbsPath.mjs`:已為完整路徑者原樣交回;Windows 之其餘者以 `path.resolve`;其他平台只接上工作目錄,不消去 `..`(其前為目錄連結時,系統由連結所指之處往上).非字串、空字串原樣交回(**先檢測再轉**,不使無效輸入變成有效).派工選項用 `src/fixPaths.mjs`(`cwd`、`opencodeLog`、`spawnGate.ticketDir`).
   - **不換用 wsemi `fsGetAbsPath`**(2027-01-02 逐值對拍 43 種輸入,12 種不同):它保留結尾之分隔字元(`./a/`、`a/`、`./`、`../`),本函數去除;只含空白者、`//a`、`\\a` 之結果亦不同;不能指定平台之 path 模組.`./a/` 等為有效輸入,換用會改變交給子行程與寫入票檔之路徑字串.
3. **`spawnGate` 為使用端之動態物件**:只有 `ticketDir` 為相對路徑時才換成轉讀物件,其餘鍵仍於每次讀取時取自原物件.
4. **回傳值與訊息用使用端所給之原字串**(`createFileStore`、`createUsageCounter` 之 `file`,`getQuotaCodex` 訊息內之路徑).例外:`dispatchAntigravity` 由 `cwd` 推得之 `--add-dir` 與子行程工作目錄須為同一處,故為絕對路徑.
5. **基準**:函數以呼叫當時為準;建構函數(`createAiCaller`、`dispatchAiWkf`、`createFileStore`、`createUsageCounter`)以建立當時為準.遞補層與工作流有前後段者,由最外層以內部鍵 `pathBase`(本次呼叫之選項)、`entryPathBase`(條目)往下傳;二者列於 `FALLBACK_KEYS`,不轉傳轉接器.未給 `cwd` 者亦固定為該基準.

### 站點全集(2027-01-01;全部收路徑之對外入口)

| 站點 | 改前於何時解析 | 處置 |
|---|---|---|
| `runExecCli`:`cwd`、`spawnGate.ticketDir` | 守門、重試之後 | 已套(入口 `fixPaths`) |
| `cliSpawnGate`(`resolveSpawnGate`):`ticketDir` | 取樣之後寫票 | 已套 |
| `cleanCodexRefs`(`removeNewCodexRefs`):`cwd` | 多次 git 呼叫之間 | 已套(改前會刪他處之 ref) |
| `dispatchCodex`:`cwd` | 列舉、派工、收尾三段之間 | 已套 |
| `dispatchAntigravity`:`cwd`、`--add-dir` 預設值 | 版本探測之後 | 已套 |
| `dispatchOpencode`:`cwd`(含 `PWD`)、`opencodeLog` | 守門之後;執行結束之後 | 已套 |
| `dispatchAiFallback`:條目與共用選項之 `cwd`、`opencodeLog`、`spawnGate.ticketDir` | 前一次嘗試之後 | 已套 |
| `createAiCaller`、`dispatchAiWkf`:建構設定與條目 | 每次呼叫 | 已套(建立當時) |
| `runFanout`、`runRolePipeline`、`runFanoutPipeline` | 前段完成之後 | 已套(`pathBase`) |
| `createFileStore`:`file`(經 `readStateJson`、`writeStateJson`) | 每次讀寫 | 已套(建立當時) |
| `createUsageCounter`:`dir` | 每次讀寫 | 已套(建立當時) |
| `getQuotaCodex`:`codexHome`;`getQuotaAntigravity`:`cwd` | 起 CLI 之後;探測之後 | 已套 |
| `dispatchClaude`、`filterOpencodeFree`:`cwd` | 起行程前無等待 | 不需另改(由 `runExecCli` 入口定案) |
| `listCodexRefs`、`getQuotaClaude`、`readEnvFile`、`resolveCatalogue` 之 `envFile`、`readStateJson`、`writeStateJson` | 同步讀寫,或同步交 wsemi | 無此缺陷 |
| `addDirs`、`extraArgs`、`env` 內之路徑;含相對路徑之 `exe` | 由 CLI 或系統依子行程之工作目錄解讀 | 刻意不套(該工作目錄已定案) |

- 盤點指令:`rg -n "toAbsPath|fixPaths|cwdNow|pathBase|entryPathBase" src`;新增收路徑之入口時,比對上表並於其等待之前接上.
- 對應測試:`test/unit-latePath.test.mjs`(各 CLI 轉接器、守門、refs 清除、額度讀者)、`test/unit-latePathFlow.test.mjs`(遞補層、工作流、狀態檔)、`test/unit-toAbsPath.test.mjs`(轉換函數).切換工作目錄影響整個行程,故前二檔一律於子行程(`test/tools/latePathProbeForTest.mjs`,由 `latePathWorldForTest.mjs` 起)內做:甲夾呼叫後立即切到放有同名項目之乙夾,斷言結果在甲夾而乙夾不變.新增入口時於 `latePathProbeForTest.mjs` 加一情境.
