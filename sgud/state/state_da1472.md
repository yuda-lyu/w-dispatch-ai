# 現況:da1472、da1472b、da1472c(2026-12-23)

索引見 `sgud/state/state.md`;規則見 `sgud/rule/rulebook_da1472.md`.版本界定:晚於 1.0.169(README 第 144～149 條).

## 一、功能現況(對應帳本與測試)

| 功能 | 帳本 | 測試 | 狀態 |
|---|---|---|---|
| 額度讀者之端點、開關與 `email`,狀態檔路徑,`envFile`,條目 `envVar`,探測之 `fetch`,冷卻之 `opt`:給了而無效即拒 | R-TARGETOPT-1 | `unit-targetOpts`、`unit-quotaParamsShape`、`unit-quotaReaderArgs` | 完成 |
| 四家 CLI 重試時,判讀用之累積輸出於每次嘗試清空 | R-CLI-RETRYTAIL-1 | `unit-retryTail` | 完成 |
| 共用內部模組:JSON 事件流、陣列物化、標頭合併、環境變數名、狀態檔寫入 | R-JSONLINES-1、R-STRARR-1、R-HEADER-1、R-CALLWSEMI-1、R-STATEFILE-1 | `unit-sharedInternals`、`unit-stateFileKinds` | 完成 |
| 狀態檔(冷卻與游標、逐日用量)暫時無法讀寫時,改動留在行程內,可讀寫後併入檔案;不以空內容覆寫;查詢(`today`)不裁剪日期;日期與計帳鍵只以自有屬性讀寫(2026-12-25,晚於 1.0.174,README 第 163～165 條) | R-STATEREAD-1 | `unit-stateFileUnreadable` | 完成 |
| agy 把 `/usage` 當成 prompt 執行之判定(`num_turns` 只認有限正數) | R-QUOTATIME-1 | `unit-agyNumTurns` | 完成 |
| 內建型錄 42 條(2026-12-24 起 40 條,見 `state_freestanding.md` 八):移除 `agy:gemini-3.8-flash-high`、`agy:gemini-4-argon-high`,新增 `claude:`、`claude-api:`、`anthropic:` 之 `fable-5.2` | R-AGY-1、R-ANTHROPIC-3 | `unit-providersAgyRetiredFable` | 完成 |
| 測試行程之家目錄隔離(守門為每個測試檔之第一個 import) | R-TESTHYG-1 | `unit-netGuard` S1、S4 | 完成 |
| 測試行程之整機負載讀數固定(CPU 10%、RAM 已用 30%);要測高負載者以守門模組之 `withOsLoad` 給讀數 | R-TESTHYG-2 | `unit-netGuard` S5、`unit-cliSpawnGate`、`unit-cliSpawnGateAdapters` | 完成 |

## 二、已知限制與待辦

- Windows 上狀態檔(冷卻、計次)被他行程開著時,該次寫檔於約 0.3 秒之重試後放棄,改動留在行程內,下次寫入補上(R-STATEFILE-1 政策、R-STATEREAD-1);行程於補上前結束者,該段改動遺失.
- 狀態檔持續讀不到時,`createFileStore` 與 `createUsageCounter` 之每次作業同步等待約 0.1 秒(整機忙碌時較長)再放棄(R-STATEREAD-1 第 2 點).
- 多個行程同時寫同一狀態檔者,後寫者蓋掉先寫者之改動(R-STATEREAD-1 第 5 點,不處置).
- `createFileStore` 首次讀不到時,呼叫端另作副本修改再 `set`,可能整鍵取代檔案原有之游標與冷卻;應就地修改 `get` 所回之物件(R-STATEREAD-1 第 5 點,不處置).
- `claude-api:fable-5.2`、`anthropic:fable-5.2`(API 計費)未以真實金鑰實測;`claude:fable-5.2`(訂閱)由主控實際呼叫一次成功.
- 最近一次全套(2026-12-24,wsemi 1.9.125、w-package-tools 1.1.42):3432 passing、7 pending、0 failing.略過者:連網比對官方型錄 5 案、非 Windows 專屬 1 案、建立檔案符號連結需額外權限 1 案.
- 機械變異檢查(改動行全數 1058 個,59 檔)已跑完,存活與逾時 188 個皆已處置(補案 157、等價 31).
- Claude Code 之 `--bare` 將成為 `-p` 之預設:待辦列於 `state.md`〈三〉.
- 下游(四個 dispatch-* 技能、使用端設定)仍引用已移除之兩個 agy id 或範例 slug 者,由主控通知.
