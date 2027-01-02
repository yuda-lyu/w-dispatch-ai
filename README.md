# w-dispatch-ai
A tool for dispatch ai.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-dispatch-ai.svg?style=flat)](https://npmjs.org/package/w-dispatch-ai) 
[![license](https://img.shields.io/npm/l/w-dispatch-ai.svg?style=flat)](https://npmjs.org/package/w-dispatch-ai) 
[![npm download](https://img.shields.io/npm/dt/w-dispatch-ai.svg)](https://npmjs.org/package/w-dispatch-ai) 
[![npm download](https://img.shields.io/npm/dm/w-dispatch-ai.svg)](https://npmjs.org/package/w-dispatch-ai) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-dispatch-ai.svg)](https://www.jsdelivr.com/package/npm/w-dispatch-ai)

## 定位
派發AI CLI與REST服務執行任務之轉接器,含多家遞補與工作流

## 何時用 / 不適用
- 適用:以同一介面呼叫claude、codex、opencode、antigravity之CLI,或OpenAI相容、Anthropic之REST端點
- 適用:一家失敗時自動換金鑰或遞補下一家(`dispatchAiFallback`)
- 適用:把任務分派給多個代理扇出或角色接力(`dispatchAiWkf`)
- 不適用:需要各家SDK層級之串流或自訂工具呼叫迴圈者,請直接用該SDK;REST類不能讀檔或跑指令,需要者用CLI類
- 不適用:以評估回饋反覆改進之迴圈請用`w-recursi`

## API 一覽
<!-- wpt:api:start files=WDispatchAi.mjs -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WDispatchAi.dispatchAi | kind, prompt, [opt] | 依供應商種類(kind)分派至對應之轉接器 |
| WDispatchAi.dispatchAiFallback | prompt, [opt], opt.providers, [opt.providers[].id], [opt.providers[].keys], [opt.providers[].goKeyOrder], [opt.providers[].meta], [opt.budgetMs], [opt.minAttemptMs], [opt.store], [opt.cooldownMs], [opt.cooldownGrowth], [opt.cooldownMaxMs], [opt.coolAfterFails], [opt.envDown], [opt.coolDetect], [opt.spawnGate], [opt.quotaGate], [opt.goKeyOrder], [opt.quotaUntilOf], [opt.shouldStop], [opt.meta], [opt.onEvent], [opt.timeoutMs], [opt.validate], [opt.acceptTruncated], [opt.maxRetries] | 依供應商清單順序自動遞補調用AI，組內多金鑰以游標輪替 |
| WDispatchAi.dispatchAiWkf | opt, opt.providers, [opt.defaults] | 建立AI工作流執行環境(工廠)，注入provider定義表與共用預設後回傳綁定版API |
| WDispatchAi.dispatchOpencode | prompt, [opt], [opt.exe], [opt.model], [opt.key], [opt.provider], [opt.useStoredAuth], [opt.config], [opt.agent], [opt.extraArgs], [opt.env], [opt.outputTokenMax], [opt.continueLoopOnDeny], [opt.detectTruncation], [opt.acceptTruncated], [opt.timeoutMs], [opt.cwd], [opt.validate], [opt.maxRetries], [opt.spawnGate], [opt.stopOnLimit], [opt.onTrace], [opt.opencodeLog] | 以opencode CLI呼叫AI模型 |
| WDispatchAi.dispatchClaude | prompt, [opt], [opt.exe], [opt.model], [opt.key], [opt.crossCheck], [opt.fetch], [opt.crossCheckBaseURL], [opt.crossCheckModel], [opt.skipPermissions], [opt.readOnly], [opt.effort], [opt.extraArgs], [opt.timeoutMs], [opt.cwd], [opt.validate], [opt.maxRetries], [opt.spawnGate] | 以Claude Code CLI呼叫Claude模型 |
| WDispatchAi.dispatchCodex | prompt, [opt], [opt.exe], [opt.model], [opt.sandbox], [opt.extraArgs], [opt.cleanCodexRefs], [opt.timeoutMs], [opt.cwd], [opt.validate], [opt.maxRetries], [opt.spawnGate] | 以OpenAI Codex CLI呼叫GPT模型 |
| WDispatchAi.dispatchAntigravity | prompt, [opt], [opt.promptVia], [opt.exe], [opt.model], [opt.effort], [opt.skipPermissions], [opt.readOnly], [opt.printTimeout], [opt.addDirs], [opt.extraArgs], [opt.timeoutMs], [opt.cwd], [opt.validate], [opt.maxRetries], [opt.spawnGate] | 以Google Antigravity CLI(agy)呼叫AI模型 |
| WDispatchAi.dispatchApiOpenaiCompat | prompt, [opt], opt.baseURL, opt.model, [opt.key], [opt.system], [opt.body], [opt.headers], [opt.timeoutMs], [opt.validate], [opt.acceptTruncated], [opt.maxRetries], [opt.retryDelayMs] | 以fetch直呼OpenAI相容API(chat/completions)呼叫AI模型 |
| WDispatchAi.dispatchApiOpenaiResponses | prompt, [opt], opt.baseURL, opt.model, [opt.key], [opt.system], [opt.body], [opt.headers], [opt.timeoutMs], [opt.validate], [opt.acceptTruncated], [opt.maxRetries], [opt.retryDelayMs] | 以fetch直呼OpenAI Responses API(/responses)呼叫AI模型 |
| WDispatchAi.dispatchApiAnthropic | prompt, [opt], opt.model, [opt.key], [opt.baseURL], [opt.system], [opt.effort], [opt.body], [opt.headers], [opt.timeoutMs], [opt.validate], [opt.acceptTruncated], [opt.fetch], [opt.maxRetries], [opt.retryDelayMs] | 以fetch直呼Anthropic Messages API(POST /v1/messages)呼叫Claude模型，以Console之API金鑰計費 |
| WDispatchAi.dispatchApiTypesafeSystemone | prompt, [opt], opt.questions, [opt.baseURL], [opt.model], [opt.key], [opt.body], [opt.headers], [opt.timeoutMs], [opt.validate], [opt.maxRetries], [opt.retryDelayMs] | 以fetch直呼TypeSafe AI之System One API(POST /v1/systemone)，對prompt(即state)回答型別化問題 |
| WDispatchAi.probeAnthropicKeys | keys, [opt], [opt.fetch], [opt.baseURL], [opt.model], [opt.timeoutMs] | 對每把Anthropic API金鑰送極小請求(max_tokens: 1)，回報每把「此刻能否呼叫」之分類與每分鐘限額標頭 |
| WDispatchAi.filterOpencodeFree | [providers], [opt], [opt.exe], [opt.refresh], [opt.timeoutMs], [opt.env], [opt.query] | 以`opencode models`之輸出過濾目錄(providers)之opencode免費條目，回報目前確實供應與已下架者 |
| WDispatchAi.opencodeGoUsage | [opt], opt.key, [opt.baseURL], [opt.timeoutMs] | 查詢 OpenCode Go 訂閱之用量(5小時／週／月三視窗) |
| WDispatchAi.resolveProviders | providers, [opt], [opt.env], [opt.splitSemicolon], [opt.pick], [opt.exes], [opt.patch] | 展開providers定義條目：envVar → keys，並可依id自選子集 |
| WDispatchAi.resolveCatalogue | [opt], [opt.catalogue], [opt.extraProviders], [opt.pick], [opt.env], [opt.envFile], [opt.exes], [opt.patch], [opt.providerTimeouts], [opt.timeoutMs] | 目錄展開：合併安裝方自帶條目、逾時三層取值寫進patch、交resolveProviders展開(envVar → keys、pick、exes、patch) |
| WDispatchAi.readEnvFile | file, [opt], [opt.missing] | 讀取.env檔為鍵值物件(金鑰來源, 不寫入process.env) |
| WDispatchAi.budgetFor | providers | 計算遞補鏈走滿所需之時間預算(＝各條目timeoutMs之總和, 未帶者以套件統一預設計) |
| WDispatchAi.createAiCaller | [opt], [opt.pick], [opt.env], [opt.envFile], [opt.catalogue], [opt.extraProviders], [opt.exes], [opt.patch], [opt.providerTimeouts], [opt.timeoutMs], [opt.maxRetries], [opt.budgetMs], [opt.minAttemptMs], [opt.cooldownMs], [opt.cooldownGrowth], [opt.cooldownMaxMs], [opt.coolAfterFails], [opt.envDown], [opt.coolDetect], [opt.cwd], [opt.store], [opt.spawnGate], [opt.quotaGate], [opt.quotaUntilOf], [opt.goKeyOrder], [opt.onUsage], [opt.onEvent] | 建立原始遞補呼叫器：條目於建構時由resolveCatalogue解析一次，callAI回dispatchAiFallback之原始結果 |
| WDispatchAi.createFileStore | [opt], [opt.file], [opt.dir], [opt.name], [opt.ownKeys], [opt.stamp] | 建立dispatchAiFallback之store的檔案持久化(游標與冷卻跨行程有效) |
| WDispatchAi.createUsageCounter | [opt], [opt.file], [opt.dir], [opt.name], [opt.getDate], [opt.keepDays], [opt.keyOf] | 建立逐日、逐鍵之用量計數器(純觀測, 不參與任何判斷) |
| WDispatchAi.logAiOutcome | opt, opt.result, opt.log, [opt.tag] | 把一次dispatchAiFallback(或createAiCaller.callAI)之結果渲染成日誌 |
| WDispatchAi.createAiEventLogger | opt, opt.log, [opt.tag] | 建立遞補事件記錄函數(目前處理cooled事件：供應商或金鑰進入冷卻；與quota-skip事件之額度帳命中)，可直接掛進onEvent |
| WDispatchAi.salvageTruncatedArray | text | 自截斷的JSON陣列文字搶救出前段完整元素(頂層元素須為物件) |
| WDispatchAi.parseJsonArray | stdout | 嚴格解析AI回覆中之JSON陣列：取第一個完整片段，非陣列或括號未閉合(截斷)一律回null |
| WDispatchAi.parseIndexList | text, [opt], [opt.min], [opt.max], [opt.topN] | 自AI回覆文字取編號清單：取逗號或頓號分隔之數字串中個數最多者(同長度取最先)，單一個0視為空集合 |
| WDispatchAi.makeArrayCoverageValidator | [opt], [opt.indices], [opt.indexField], [opt.contentFields], [opt.maxLengths], [opt.onReject] | 建立逐項編號之JSON陣列涵蓋率驗證器，回傳可直接作validate之函數 |
| WDispatchAi.getQuotaClaude | [email], [opt], [opt.configDir], [opt.homeDir], [opt.userAgent], [opt.profileFallback], [opt.useProfile], [opt.usageUrl], [opt.profileUrl], [opt.env], [opt.timeoutMs] | 查詢Claude(Claude Code訂閱)帳號之當前額度 |
| WDispatchAi.getQuotaCodex | [email], [opt], [opt.exe], [opt.useAppServer], [opt.fallbackHttp], [opt.codexHome], [opt.homeDir], [opt.userAgent], [opt.originator], [opt.usageUrl], [opt.env], [opt.timeoutMs] | 查詢Codex(ChatGPT訂閱)帳號之當前額度 |
| WDispatchAi.getQuotaAntigravity | [email], [opt], [opt.exe], [opt.checkVersion], [opt.withCredits], [opt.cwd], [opt.timeoutMs] | 查詢Antigravity(Google側, agy CLI)帳號之當前額度 |
| WDispatchAi.forgetQuota | state, familyKey | 明示清除額度帳：換訂閱帳號後供使用端立即讓該家族之條目重新判定(改查用量讀者)，而不等帳號比對或定期重探 |
| WDispatchAi.castBudgetMs | v | 執行期剩餘時間(budgetMs)之正規化：有限數或數字字串為有效，≤0回0(已無時間)、小數向下取整，+Infinity、未給或非數值回null(不限) |
| WDispatchAi.coolEntry | state, id, opt, opt.cooldownMs, [opt.reason], [opt.cooldownGrowth], [opt.cooldownMaxMs], [opt.now] | 以遞補層之同一規則寫入一次條目冷卻(供呼叫端之額度池等寫入者使用，不另寫時間戳) |
| WDispatchAi.coolingOf | state, id, [opt] | 讀出條目之冷卻紀錄(唯讀，不改寫store；舊格式數字以{ n: 1, reason: 'timeout' }呈現) |
| WDispatchAi.streakOf | state, id | 讀出條目之持久連敗次數(無紀錄回0) |
| WDispatchAi.orderGoKeys | decisions | 依月額度重置時刻由早到晚排序多把Go金鑰，回傳嘗試順序之索引陣列(穩定排序；純函數，不改輸入) |
| WDispatchAi.agyGroupsOf | model | 由agy的model名稱對到/usage之額度群組候選名稱陣列(依序，判定時取視窗清單中實際出現之第一個)，對不到回傳null |
| WDispatchAi.splitKeys | value, [opt], [opt.splitSemicolon] | 把金鑰清單字串拆成陣列：逗號分隔，可選地將分號視同逗號；修剪空白並濾除空項 |

<!-- wpt:api:end -->

## Installation

### Using npm(ES6 module):
```alias
npm i w-dispatch-ai
```

Note:
- `dispatchClaude` needs [Claude Code CLI](https://claude.com/claude-code) (`claude`) in system PATH, and uses its existing login state.
- `dispatchCodex` needs [OpenAI Codex CLI](https://github.com/openai/codex) (`codex`) in system PATH, and uses its existing login state.
- `dispatchOpencode` needs [opencode CLI](https://opencode.ai/) (`opencode`) in system PATH. Unlike the other two, it accepts a per-call `key`+`provider`, injected through `OPENCODE_AUTH_CONTENT`, so multiple api keys can be rotated without rewriting `auth.json`.
- `dispatchAntigravity` needs [Google Antigravity CLI](https://antigravity.google/) (`agy`, not `antigravity`) in system PATH, and uses its existing OAuth login state (first login requires an interactive desktop session). Unlike the other three, agy's default prompt path is the `--print` flag, which is capped at about 30000 chars by the Windows command line limit; with the default `promptVia: 'auto'`, longer prompts are sent through stdin as `--input-format stream-json` instead (needs agy >= 1.1.15; `promptVia: 'argv'` keeps the old behavior and returns an error result for longer prompts).
- `dispatchApiOpenaiCompat` needs **no cli and no login**: it calls any OpenAI-compatible endpoint directly by fetch. Known-working gateways (verified 2026-08-11): [OpenCode Console](https://opencode.ai/v2/docs/console/api/inference/) (formerly Zen) `https://opencode.ai/inference/openai/v1` (the official docs split the gateway by protocol under `https://opencode.ai/inference`, so the old `https://opencode.ai/zen/v1` and `https://opencode.ai/inference/v1` bases are no longer documented; `oc_sk_...` keys from the Console, model names without the `opencode/` prefix, e.g. `kimi-k2.7-code`; **most of its free models reject REST since 2026-09-17 with 403 FreeTierError and must go through the opencode cli instead** (the gate is applied per model: `jev-1.13-free` on `/systemone` still accepts REST; `space-bunny-free` also did until the exception was revoked on 2026-10-13)) and Agnes `https://apihub.agnes-ai.com/v1` (model `agnes-3.0-flash`). Note claude/codex use subscription login state, not api keys, so they cannot be called this way.
- Each cli adapter also accepts an `exe` option to pin the executable path, useful when the CLI is not in PATH (e.g. Windows Task Scheduler environments).
- For the other three adapters the prompt is always passed through stdin, never as a positional argument, so a prompt of tens of thousands of characters will not cause `ENAMETOOLONG`.
- All functions never reject. Success or failure is reported by the `ok` and `error` fields of the result object. Since 1.0.49 this also holds when injected callbacks (`validate`, workflow `check`／`parse`／`prompt`, `shouldStop`, `coolDetect`, `onEvent`, `store`, `stamp`, `getDate`, `keyOf`) throw, reject or never settle, and when caller objects cannot be read (a throwing getter or revoked Proxy in `env`／`headers`／`body`／provider entries → `errorType: 'params'`). Out of contract (may still reject, crash or hang): `opt` itself being a hostile Proxy (including throwing getters on `opt`); scalar or array option values that are revoked Proxies or whose `Symbol.toStringTag` throws (e.g. `model`, `extraArgs`, `addDirs`, an entry's `keys`／`id`, the `stages`／`agents` arrays themselves; `prompt`／`task` are read as primitive strings and reported as `params` when unreadable); injected functions that are themselves hostile objects (a function whose `Symbol.toStringTag` getter throws); a rejected native Promise whose `constructor` getter throws (its rejection cannot be handled from JavaScript); synchronous infinite loops or endless microtask chains inside a callback (timeouts need the event loop to advance); errors thrown in `onStdout`／`onStderr` (not intercepted, see Options shared); and a `store` that violates its contract (see the `store` row).
- **Security**: `dispatchClaude` passes `--dangerously-skip-permissions` by default, so the non-interactive `-p` mode will not hang on permission prompts. If the prompt embeds untrusted content (e.g. a web page to summarize), instructions inside that content would also run without the permission gate. Pass `skipPermissions: false` to keep the CLI permission gate.

#### Functions:
| function | description |
| --- | --- |
| `dispatchAi(kind, prompt, opt)` | dispatch to the adapter of `kind`, one of `'opencode'`、`'claude'`、`'codex'`、`'antigravity'`、`'api-openai-compat'`、`'api-openai-responses'`、`'api-anthropic'`、`'api-typesafe-systemone'` |
| `dispatchAiFallback(prompt, opt)` | call ai with an ordered provider list, auto rotating keys within a group and falling back to the next group |
| `dispatchAiWkf(opt)` | workflow factory: inject a named provider table once, returns bound `callAi`／`runFanout`／`runRolePipeline`／`runFanoutPipeline` |
| `createAiCaller(opt)` | **raw fallback caller** (alongside the workflow factory, not a replacement): builds the provider chain once from the built-in catalogue + your own entries (`resolveCatalogue`), `callAI(prompt, { validate, acceptTruncated, ... })` returns the **raw** `dispatchAiFallback` result (no JSON parsing, no prompt prefix; unknown picked ids are reported in `missing`/`providersMissing`, not thrown); see "原始呼叫器 vs 工作流（選型）" |
| `dispatchOpencode(prompt, opt)` | call an ai model by opencode cli, supports per-call api key and provider config |
| `dispatchClaude(prompt, opt)` | call a claude model by claude code cli (subscription login by default; give `opt.key` to bill an Anthropic Console API key instead, see "Claude以API金鑰計費") |
| `dispatchCodex(prompt, opt)` | call a gpt model by openai codex cli |
| `dispatchAntigravity(prompt, opt)` | call an ai model by google antigravity cli (`agy`), a multi-model gateway (gemini, claude, gpt-oss) |
| `dispatchApiOpenaiCompat(prompt, opt)` | call an ai model by direct fetch to any OpenAI-compatible API (`baseURL`+`key`+`model`), no cli and no login required |
| `dispatchApiOpenaiResponses(prompt, opt)` | same, but for the OpenAI **Responses API** (`/responses`) — required by model families that are not served on `/chat/completions` (e.g. OpenCode Console's GPT and Grok families) |
| `dispatchApiAnthropic(prompt, opt)` | call a claude model by direct fetch to the **Anthropic Messages API** (`POST /v1/messages`, `x-api-key` + `anthropic-version`), text generation only, billed to an Anthropic Console API key (`.env` `ANTHROPIC_KEYS`) |
| `dispatchApiTypesafeSystemone(prompt, opt)` | call TypeSafe's **jev** decision model (`POST /v1/systemone`): not text generation — the prompt is the state to evaluate and `opt.questions` defines typed yes/no, choice and score questions; returns typed `answers` with probabilities (API only, TypeSafe has no cli) |
| `providers` | curated provider entries verified by real tests (cli and rest paths), pick or use all via `resolveProviders` |
| `resolveProviders(providers, opt)` | expand `envVar` → `keys` from env (comma-separated; a `;` in a `*_KEYS` variable is treated as a comma with a `warnings` entry, see "ANTHROPIC_KEYS 的分隔符"; missing vars auto-skipped), supports `pick` subset by id, `exes` per-kind exe injection and `patch` per-id field override; unknown picked ids are reported in `missing` with fuzzy spelling `hints`; a given-but-invalid `env` (not an object, or a non-string variable value), `exes` (not an object, or a kind value that is not a non-empty string), `pick` (not an array) or `patch` (not an object) throws synchronously instead of being treated as unset (behavior change 86, 87) |
| `resolveCatalogue(opt)` | catalogue expansion in one call: merge your own `extraProviders` into the built-in catalogue (new id appended, same id overridden field by field), resolve the three-layer timeout (`providerTimeouts[id]` → entry's own `timeoutMs` → global `timeoutMs`) into `patch`, then `resolveProviders` (`env`／`envFile`, `pick`, `exes`, `patch`); returns `{ merged, env, resolved }`; see "目錄展開：`resolveCatalogue`" |
| `probeAnthropicKeys(keys, opt)` | probe each Anthropic API key with a tiny request (`max_tokens: 1`, default `claude-haiku-5-5`): returns per key `ok`／`no-credit`／`key-invalid`／`no-permission`／`rate-limit`／`overloaded`／`network`／`other` and the per-minute rate-limit headers; only index and length are returned, never the key. Anthropic has **no balance endpoint** for ordinary keys — this only tells whether a call works *right now* |
| `filterOpencodeFree(providers, opt)` | filter the catalog's opencode free entries (id or model contains `free`, plus `big-pickle`) by the output of `opencode models`: returns `available` (still served), `removed` (not in the list = delisted, 1 of the 2 conditions in the `providers.mjs` header's precedent), `unchecked` (free-looking but not an `opencode/<id>` CLI entry, e.g. `zen:` REST entries) and `uncatalogued` (free ids the list has but the catalog lacks). Call it once before building a fallback chain or a benchmark roster. **A failed query (`opencode` missing, non-zero exit, timeout, empty output) returns `ok: false` with `errorType` and `null` lists — never an empty list that could be mistaken for "all delisted"**; `query` is injectable for tests; `refresh: true` appends `--refresh` (`opencode models` has a local cache). Only reads the list, calls no model, spends no free quota |
| `opencodeGoUsage({ key, baseURL, timeoutMs })` | read an **OpenCode Go** subscription's usage by `GET https://opencode.ai/inference/go/v1/usage` + `Authorization: Bearer`: returns the three windows (`rolling` = 5 h, `weekly`, `monthly`) as received (`status`, `percent`, `resetsAt`; no money conversion), `limited` / `limitedWindows`, `unknownStatus`, **`available`** (all three windows are `'ok'`; an unknown status is never treated as normal) and `nextResetAt` (when every rate-limited window has cleared = the latest of their `resetsAt`). **The endpoint is documented on the official Go page (https://opencode.ai/docs/console/go/, section "Usage"; re-read 2026-12-14): the same Go key as Bearer token, one meter per limit (`rolling` = 5 h, `weekly`, `monthly`) with `status` (`ok`, or `rate-limited` once the limit is used up), `percent` (a whole number 0–100) and `resetsAt` (ISO 8601), HTTP 401 without a valid key, HTTP 403 (e.g. `EntitlementError`) for a key Go does not cover. What that section does not state — the `/zen/go/v1/usage` alias, other paths returning 404, `x-api-key` returning 401, when a rate-limited window actually recovers — remains local observation (2026-11-03 onward), not a promise; the response shape changed once upstream, so it is still verified field by field.** Never rejects (timeouts, network errors, 401 `auth`, 403 `forbidden` with `noGoSubscription: true` for a key whose workspace has no Go subscription, non-JSON and unexpected shapes are all `ok: false` with `errorType`); the key is never printed, written or returned. Read-only, spends no quota. See "OpenCode Go（月費訂閱）" |
| `readEnvFile(file, opt)` | read a `.env` file into a plain object for `resolveProviders`'s `opt.env`, without polluting `process.env`; `opt.missing`: `'empty'` (default — an unreadable file gives `{}`) or `'throw'` (an unreadable file throws a fixed-wording error) |
| `budgetFor(providers)` | derive the time budget to walk a whole fallback chain (sum of per-entry `timeoutMs`, defaults applied; async `validate` time is counted within each attempt, not added) |
| `createFileStore(opt)` | file-persisted `store` for `dispatchAiFallback` (cursors and cooling survive across processes), exclusion-style passthrough |
| `createUsageCounter(opt)` | per-day per-key usage counter fed by `onEvent` (observation only, never throttles) |
| `salvageTruncatedArray(text)` | salvage the complete leading elements of a truncated JSON array (opt-in, not part of default parsing) |
| `logAiOutcome({ result, log, tag })`／`createAiEventLogger({ log, tag })`／`OUTCOME_TEXT` | render one call's result into the log (which provider answered with key#/model/tokens, the fallback history, providers left out for missing keys, invalid `pick` ids) and cooldown events; accepts `log／logWarn／logError` or `info／warn／error` loggers, invoked as member calls; Anthropic key patterns (`sk-ant-…`) and credential patterns (URL credentials, `password=`/`token=` pairs, `Bearer`) are masked as `***` in every line; see "把一次呼叫之結果寫進日誌" |
| `parseJsonArray(text)`／`parseIndexList(text, opt)`／`makeArrayCoverageValidator(opt)` | strict parsing for per-item tasks, kept **alongside** the loose/salvaging parsers: first complete JSON array or `null` (no salvage); the longest comma/頓號-separated number run as an index list (single `0` = empty set); a `validate` that checks every expected index is covered with content and no field is over its length limit; see "嚴格解析與涵蓋率驗證" |
| `NO_SIDE_EFFECT` | the no-side-effect prompt prefix (single source), auto-applied by workflow `callAi`, prepend manually for direct `dispatchAiFallback` calls |
| `getQuotaClaude(email, opt)` | read the current subscription quota windows (5h / 7d / per-model 7d) of the locally logged-in Claude Code account via Anthropic's OAuth usage API; `email` is compared against the local account, not used to look one up; `opt.useProfile: true` takes the account from the profile endpoint (the owner of the access token) instead of the local account file |
| `getQuotaCodex(email, opt)` | same for the Codex CLI account: primary path `codex app-server` JSON-RPC (auth handled by codex), fallback to chatgpt.com's usage endpoint |
| `getQuotaAntigravity(email, opt)` | same for the Antigravity CLI (`agy`) account via its headless `-p "/usage" --output-format json` (agy ≥ 1.1.11, version-gated) |
| `KINDS` | array of available kinds, `['opencode', 'claude', 'codex', 'antigravity', 'api-openai-compat', 'api-openai-responses', 'api-anthropic', 'api-typesafe-systemone']` |

#### Example:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-dispatch-ai/blob/master/g.mjs)]
```alias
import wdi from 'w-dispatch-ai'


//由.env載入金鑰, AGNES_KEYS等以逗號分隔多把; opencode自家免費模型免金鑰(以useStoredAuth:false匿名存取)
try {
    process.loadEnvFile('./.env')
}
catch {}
let agnesKeys = (process.env.AGNES_KEYS || '').split(',').filter(Boolean)


//agnes-ai為opencode未內建之第三方provider, 須另給其provider定義
let configAgnes = {
    provider: {
        'agnes-ai': {
            npm: '@ai-sdk/openai-compatible',
            name: 'Agnes',
            options: { baseURL: 'https://apihub.agnes-ai.com/v1' },
            models: { 'agnes-2.0-flash': { name: 'Agnes 2.0 Flash' } },
        },
    },
}


let test = async () => {

    //可用之AI供應商種類
    console.log('KINDS:', wdi.KINDS)
    // => KINDS: [ 'opencode', 'claude', 'codex', 'antigravity', 'api-openai-compat', 'api-openai-responses', 'api-anthropic', 'api-typesafe-systemone' ]

    let prompt = '請只回覆兩個字：完成，不要有任何其他文字'

    //以Claude Code CLI呼叫, 沿用CLI既有登入狀態
    let r1 = await wdi.dispatchClaude(prompt, { model: 'sonnet' })
    console.log('claude:', r1.ok, r1.stdout.trim())
    // => claude: true 完成

    //以Codex CLI呼叫, 可指定沙箱模式
    let r2 = await wdi.dispatchCodex(prompt, { model: 'gpt-5.6-luna', sandbox: 'read-only' })
    console.log('codex:', r2.ok, r2.stdout.trim())
    // => codex: true 完成

    //以opencode CLI呼叫, 未給key與provider即沿用CLI既有登入狀態(auth.json);
    //opencode自家免費模型另建議帶useStoredAuth:false以匿名存取, 免得結果隨本機登入帳號之工作區設定而異
    let r3 = await wdi.dispatchOpencode(prompt, { model: 'opencode/deepseek-v4.1-flash-free', useStoredAuth: false, timeoutMs: 180000 })
    console.log('opencode:', r3.ok, r3.stdout.trim())
    // => opencode: true 完成

    //以antigravity CLI(agy)呼叫, 預設(promptVia:'auto')不超過30000字元走--print旗標、超過改走stdin(stream-json, 需agy>=1.1.15), model須為`agy models`第一欄slug
    let r3b = await wdi.dispatchAntigravity(prompt, { model: 'gemini-4-neon-low' })
    console.log('antigravity:', r3b.ok, r3b.stdout.trim())
    // => antigravity: true 完成

    //以OpenAI相容API直呼(免CLI免登入), 給baseURL+key+model即可; Zen端點即opencode CLI之自家閘道
    let r3c = await wdi.dispatchApiOpenaiCompat(prompt, {
        baseURL: 'https://apihub.agnes-ai.com/v1',
        key: agnesKeys[0],
        model: 'agnes-2.0-flash',
    })
    console.log('api-openai-compat:', r3c.ok, r3c.code, r3c.stdout.trim())
    // => api-openai-compat: true 200 完成

    //以供應商條目輪替, 一個條目即一組(kind, model, 可選的key與provider與config), 輪到誰就用誰的CLI與模型
    //opencode支援逐次注入金鑰, 故同一provider之多把金鑰可各成一個條目
    let items = [
        { kind: 'claude', model: 'sonnet' },
        { kind: 'codex', model: 'gpt-5.6-luna', sandbox: 'read-only' },
        { kind: 'opencode', model: 'opencode/deepseek-v4.1-flash-free', useStoredAuth: false, timeoutMs: 180000 },
        { kind: 'opencode', model: 'opencode/big-pickle', useStoredAuth: false, timeoutMs: 180000 },
        { kind: 'opencode', model: 'agnes-ai/agnes-2.0-flash', provider: 'agnes-ai', key: agnesKeys[0], config: configAgnes, timeoutMs: 180000 },
        { kind: 'antigravity', model: 'gemini-4-neon-low' },
    ]
    for (let item of items) {
        let r = await wdi.dispatchAi(item.kind, prompt, item)
        console.log('dispatchAi ' + item.model + ':', r.ok, r.stdout.trim())
        // => dispatchAi sonnet: true 完成
        // => dispatchAi gpt-5.6-luna: true 完成
        // => dispatchAi opencode/deepseek-v4.1-flash-free: true 完成
        // => dispatchAi opencode/big-pickle: true 完成
        // => dispatchAi agnes-ai/agnes-2.0-flash: true 完成
        // => dispatchAi gemini-4-neon-low: true 完成
    }

    //未知供應商回傳error結果物件, 不會reject
    let r4 = await wdi.dispatchAi('gemini', prompt)
    console.log('invalid kind:', r4.ok, r4.error)
    // => invalid kind: false unknown ai kind (available: opencode, claude, codex, antigravity, api-openai-compat, api-openai-responses, api-anthropic, api-typesafe-systemone)

    //prompt非有效字串亦回傳error結果物件
    let r5 = await wdi.dispatchClaude('')
    console.log('invalid prompt:', r5.ok, r5.error)
    // => invalid prompt: false prompt must be a non-empty string

    //執行失敗時, 由ok、code、error與stderr判斷原因
    //REST路徑之錯誤依HTTP狀態碼分流(401金鑰無效、429限流、5xx服務端), 判別比CLI之stderr字串可靠
    let r6 = await wdi.dispatchApiOpenaiCompat(prompt, {
        baseURL: 'https://apihub.agnes-ai.com/v1',
        model: 'agnes-2.0-flash',
        key: 'sk-invalid-key',
    })
    console.log('invalid key:', r6.ok, r6.code, r6.error, r6.stderr.includes('无效的令牌'))
    // => invalid key: false 401 HTTP 401 true

    //多供應商自動遞補: providers順序即優先序, 組內keys以游標輪替
    //此例第1把金鑰無效 → 自動換組內下一把成功; 若整組用盡會遞補下一組, 依序往下
    //
    //【id命名】id為游標鍵與日誌標籤, 須區分到「模型」而非只到「廠商」——
    //  取'claude'則日後無法同時掛sonnet與opus, 且日誌看不出實際用了哪個模型;
    //  同一模型經不同路徑(REST／CLI／不同閘道)取得時額度池與故障域各自獨立,
    //  屬不同供應商, 故id須帶上路徑前綴加以區分
    let r7 = await wdi.dispatchAiFallback(prompt, {
        providers: [
            //REST版排前面: 免CLI、快3~5倍, 純文字任務優先走此路
            {
                id: 'agnes:agnes-2.0-flash',
                kind: 'api-openai-compat',
                baseURL: 'https://apihub.agnes-ai.com/v1',
                model: 'agnes-2.0-flash',
                keys: ['sk-invalid-key-demo', agnesKeys[0]], //第1把無效, 示範組內輪替
            },
            //同一個agnes模型之CLI版: 有工具能力但較慢, 額度池亦不同, 屬另一個供應商
            {
                id: 'oc:agnes-ai/agnes-2.0-flash',
                kind: 'opencode',
                model: 'agnes-ai/agnes-2.0-flash',
                provider: 'agnes-ai',
                keys: agnesKeys,
                config: configAgnes, //第三方provider須另給定義
                timeoutMs: 180000,
            },
            { id: 'claude:sonnet', kind: 'claude', model: 'sonnet' },
            { id: 'codex:gpt-5.6-luna', kind: 'codex', model: 'gpt-5.6-luna', sandbox: 'read-only' },
            { id: 'agy:gemini-4-neon-low', kind: 'antigravity', model: 'gemini-4-neon-low' },
        ],
        budgetMs: 600000,
        onEvent: (ev) => console.log('  event:', ev.type, ev.keyId, ev.error || ''),
    })
    console.log('fallback:', r7.ok, r7.providerId, r7.keyIndex, r7.stdout.trim())
    console.log('tried:', r7.tried.map((x) => `${x.keyId}:${x.outcome}`).join(', '))
    // =>   event: try agnes:agnes-2.0-flash#0
    // =>   event: next-key agnes:agnes-2.0-flash#0 HTTP 401
    // =>   event: try agnes:agnes-2.0-flash#1
    // =>   event: ok agnes:agnes-2.0-flash#1
    // => fallback: true agnes:agnes-2.0-flash 1 完成
    // => tried: agnes:agnes-2.0-flash#0:next-key, agnes:agnes-2.0-flash#1:ok

}
await test()
    .catch((err) => {
        console.log(err)
    })
```

#### 行為變更紀錄（依賴方升版前請檢查）:
**1.0.37 起**（皆為安裝方驗收時需逐一檢查之既有呼叫結果變化）：
1. **REST 文字類截斷預設失敗**：`finish_reason`為`length`／`content_filter`（Responses API 為`status: 'incomplete'`）時，於`validate`之前回`errorType: 'incomplete'`；此前會回`ok`或交`validate`判斷（不過時為`validation`）。**直接呼叫`dispatchAiFallback`或轉接器、且`validate`內含搶救策略者，須自行給`acceptTruncated: true`**；工作流`callAi`有自訂`parse`者自動同意、不必改。
2. 截斷與`tool-unsupported`改為**整組跳過**（此前逐把換金鑰）；截斷不重試。
3. `validate`（及工作流之`parse`／`check`）拋錯改回驗證失敗（`validation`），不再令整條鏈 reject。
4. 工作流層：條目自帶`validate`與工作流`validate`取交集（兩者皆過才算過）。
5. 三個 REST 轉接器預設帶`Accept-Encoding: identity`。
6. 依`errorType`做健康計數或監控者：截斷且驗證不過者由`validation`改為`incomplete`，須一併納入；結果另帶`finishReason`與`truncated`。

**1.0.38 起**：
7. HTTP 200 但本體非 JSON，另報`INVALID_RESPONSE: body is not JSON (<位元組數>, first bytes <前16位元組hex>, content-encoding=…, content-type=…)`（此前與「JSON 缺欄位」同一句），並改為**整組跳過**；`errorType`仍為`invalid-response`，「JSON 缺欄位」維持換金鑰。依`errorType`計數者若要把此類整組失敗計入，須納入`invalid-response`。

**1.0.39 起**：
8. `dispatchAiFallback`之`onEvent`新增事件`'group-exhausted'`：一組試完仍無成交時發出（每次呼叫每組恰一次，位於該組最後一個`next-key`／`skip-group`之後、下一組首個`try`之前），欄位見下方 Options for dispatchAiFallback 之`onEvent`；成交、預算用盡、中止之組不發，`tried`不變，既有 7 種事件之順序、欄位與觸發條件不變。**逐事件寫日誌者每個試完的組多一行**；只認特定`ev.type`者不受影響。以「本次呼叫整組全敗」計數（如健康層降序）者，改為每收到一次此事件計一次，不必再以金鑰數與逐把失敗次數重建（並行下不精確）。

**1.0.40 起**：
9. 內建 providers：`codex:gpt-6-sol` 改為 `codex:gpt-6.1-sol`（id 與 model 皆換）。以舊 id 做 `pick` 者會落入 `missing`（`hints` 會提示新 id），須改用新 id。
10. 內建 providers 之思考強度一律明給 high：claude 條目加 `--effort high`（此前未給，`-p` 實測為 medium）；codex 條目加 `--config model_reasoning_effort="high"`（此前沿用執行機之 `config.toml`）；opencode 之 muse-spark-1.2／1.3 與 space-bunny 加 `--variant high`；`zen:space-bunny-free` 之 body 加 `reasoning_effort: 'high'`；`poolside:laguna-s-2.1` 由關閉思考改為開啟（`enable_thinking: true`，`max_tokens` 由 8192 改 32768）。**耗時會增加**（poolside 實測推理題由 3.8s 增為 15～28s，但關閉時該題答錯；〔`poolside:laguna-s-2.1` 已於 2026-11-21 移除，見第 78 條〕）。以 `patch` 覆寫條目 `extraArgs` 者，須自行一併帶上防寫與思考強度旗標（〔`claude:` 與 `claude-api:` 條目自第 151 條起不需也不得重帶，重帶者以 `params` 失敗〕）。

**1.0.42 起**：
11. 內建 providers 新增三條 opencode 免費模型：`oc:opencode/ling-3.1-flash-free`、`oc:opencode/longcat-2.5-preview-free`、`oc:opencode/fledge-alpha-free`（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目），排在 `oc:opencode/space-bunny-free` 之後、`agy:` 之前。以 `pick` 自選者不受影響；**全取者遞補鏈變長**，原排其後之條目（agy、claude、codex 等）要在這三條也失敗後才輪到。三者之 REST 遭 Zen 免費層閘門擋下（403），故無 `zen:` 版。
12. 內建 providers 移除 `oc:opencode/muse-spark-1.2-contributor-free`：該模型已自 opencode CLI 模型清單消失，呼叫持續回 `UnknownError`（2026-09-30 起）。以此 id 做 `pick` 者會落入 `missing`（`hints` 提示 `oc:opencode/muse-spark-1.3-contributor-free`），請改用 1.3；全取者遞補鏈少一條。

**1.0.43 起**：
13. 內建 providers 新增 `agy:claude-sonnet-5-5-high`、`agy:claude-opus-5-5-high`（經 agy 呼叫 Claude 5.5；唯讀閘門與 `addDirs` 同 `agy:gemini-3.8-flash-high`），排在其後、`claude:sonnet` 之前。與 `claude:` 條目為同模型之不同路徑：額度走 agy 之「Claude and GPT models」群組（與 Claude Code 訂閱無關），故可在 `claude:` 受限時遞補。全取者遞補鏈多兩條；agy 單次實測 10～100 秒，前面全敗而走到這兩條時會明顯變慢。

**1.0.46 之後**：
14. 內建 providers 新增 `oc:opencode/cat-jam-free`、`oc:opencode/step-5-preview-free`（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目），排在 `oc:opencode/longcat-2.5-preview-free` 之後、`agy:` 之前。兩者之 REST 遭免費層閘門擋下（403），故無 `zen:` 版。全取者遞補鏈多兩條。**step-5 遇極短答案時偶會回空字串卻 `ok: true`**（2026-10-13 簡答題 14 次中 3 次，集中於同一時段；答案被寫進推理區塊而正文為空，需推理之題目則正常），呼叫端宜帶 `validate: 'nonempty'` 令空回覆判失敗而換家。
15. 內建 providers 移除兩條：`oc:opencode/fledge-alpha-free`（已自 CLI 模型清單與官方文件消失，呼叫回 `UnknownError`）與 `zen:space-bunny-free`（免費層閘門之例外已收回，REST 一律 403）。以這兩個 id 做 `pick` 者會落入 `missing`：`zen:space-bunny-free` 之 `hints` 提示 `oc:opencode/space-bunny-free`（同模型之 CLI 版，可直接改用）；fledge 無替代模型，`hints` 所示僅為字串最接近者。
16. `zen:jev-1.13-free` 之 `baseURL` 改為官方新基底 `https://opencode.ai/inference/v1`（原 `https://opencode.ai/zen/v1`；2026-10-13 新舊皆實測可用、答案相同），id 不變。

**1.0.48 起**（子進程未能啟動與呼叫無法開始之回報；需 wsemi ≥1.9.15）：
17. 子進程未能啟動之`errorType`改以結構判定（execCli 結果之`code`為`null`且帶`pid`鍵而值為`undefined`）：非有效執行檔（UNKNOWN／EFTYPE）、權限（EPERM／EACCES）、命令列過長、參數或環境變數含空字元等一律為`spawn`（此前只認 ENOENT／ENAMETOOLONG，其餘歸`exec`）；`dispatchClaude`／`dispatchCodex`／`dispatchOpencode`於這些情形此前（wsemi 1.9.12）會 reject，現回結果物件；`dispatchAntigravity`之命令列過長等`attempts`由 0 改為 1（execCli 實際嘗試 1 次）。已知例外：`env`物件之 getter 拋錯（病態輸入）時 wsemi 1.9.15 之 execCli 仍會 reject，`dispatchAntigravity`此前以自身 try/catch 攔截，移除後與另三家一致為 reject（已交 wsemi 修正）。**1.0.49 起改回`params`錯誤結果，見第 28 條。**
18. `dispatchAiFallback`：`errorType`為`spawn`（子進程未能啟動，含命令列過長）或`params`（參數或設定檢核失敗，如 REST 條目缺`baseURL`／`model`、opencode 之`config`不可序列化）者改為**整組跳過**（此前除 ENOENT 與未知 kind 外逐把換金鑰）；依`group-exhausted`之`by`／`attempted`／`errorTypes`，或依逐次`next-key`／`skip-group`計數者，多金鑰條目之數字會變小。
19. CLI 類轉接器之自訂`validate`函數拋錯改回驗證失敗（`errorType: 'validation'`，`stderr`前綴`validate threw: <訊息>`）；第 3 條此前只在 REST 類與工作流成立，CLI 類會成為未捕捉例外而使行程崩潰。
20. REST 類之送出前錯誤（如金鑰含換行致標頭非法）之`error`改為遮蔽標頭值（`[REDACTED]`），此前會帶出完整金鑰並經遞補流入`tried`與事件；額度查詢（`getQuotaClaude`／`getQuotaCodex`之 HTTP 路徑）之網路錯誤訊息另附`cause.code`（如`network error: fetch failed (ECONNREFUSED)`）。
21. `dispatchOpencode`之`config`不可序列化（BigInt、循環參照）改回`params`錯誤結果（此前 reject）；`runRolePipeline`之階段 prompt 函式拋錯、`runFanout`之整合 prompt 函式拋錯或名額規格非物件，改回失敗結果並保留已完成成果（此前整體 reject）。
22. `getQuotaAntigravity`：執行檔未能啟動一律`notfound`（含`checkVersion: false`，此前為`exit`）；版本把關（`agy --version`）之逾時與非零離開改為`timeout`／`exit`（此前一律`notfound`），訊息皆附安裝指引。

**1.0.49 起**（呼叫端注入之函數與物件：非同步、拋錯、永不落定；需 wsemi ≥1.9.16）：
23. `validate`之自訂函數可回傳 Promise（CLI 四家、REST 三家、截斷放行、遞補條目、工作流皆同）：以 resolve 值之真假判定；**此前回傳 Promise 者恆視為通過**（含 resolve 假），其 reject 會使行程以離開碼 1 結束。驗證與子進程／HTTP **共用該次嘗試之`timeoutMs`**；逾時亦為`OUTPUT_VALIDATION_FAILED`（`errorType: 'validation'`，不觸發冷卻），`stderr`前綴`validate timed out: did not settle within <N>s`（拋錯與 reject 仍為`validate threw: <訊息>`）。CLI 類之驗證改由本套件判定（不交 wsemi 之 execCli，判定不依賴 wsemi 版本）；重試時`stderr`不再殘留前次之`validate threw`註記；拋錯訊息截斷至 500 字元（此前未截斷）。
24. `durationMs`（含`tried[].durationMs`）改為含驗證時間（CLI、REST 同）；`validate`耗時者數字會變大。
25. 工作流（`callAi`／`runFanout`／`runRolePipeline`／`runFanoutPipeline`）：`check`、`parse`可為 async（此前 async `check`恆不過、async `parse`之成果`json`為 Promise）；`prompt`函式可為 async（此前判為空），等待上限為該段`timeoutMs`與`budgetMs`取小，耗時自`budgetMs`扣除；**呼叫層`validate`改為生效**並與工作流驗證取交集（此前被靜默忽略）——例如`callAi(p, { validate: 'min:100' })`或`dispatchAiWkf({ defaults: { validate: 'json' } })`此前不作用，現會擋下短於 100 字或非嚴格 JSON（寬鬆解析可過）之回覆而換家；條目之`validate`鍵為`undefined`／`null`／`''`時不再繞過工作流之`parse`＋`check`（此前不過之回覆亦`ok: true`且不遞補）；成果`json`為通過驗證時之解析結果（不重解析，`check`就地修改之物件會帶出）。
26. `dispatchAiFallback`之控制類回調為**同步契約**：`shouldStop`／`coolDetect`回傳 Promise 視同`false`，`onEvent`／`store.set`之 rejection 被承接（此前任一回調之 reject 會使行程結束）；`store.get`拋錯、回傳 Promise 或不可讀之物件時本次以全新狀態執行且**不回寫**（此前以全新狀態寫回，抹除既有游標與冷卻）；`store`本身或`providers`陣列不可讀時不再 reject。
27. `createFileStore`之`stamp`、`createUsageCounter`之`getDate`／`keyOf`拋錯或回傳 Promise 時退用預設（此前同步拋錯外拋；回傳 Promise 時`stamp`寫入`"at": {}`、`getDate`以`"[object Promise]"`為日期鍵、`keyOf`不計數）；`stamp`回傳不可序列化之值（BigInt、循環參照）時退用預設時間戳（此前整份寫檔靜默失敗）；`getDate`回傳非字串非數值者退用預設日期；`keyOf`回傳非字串者照舊不計數（判型不再執行使用者程式碼）。
28. 呼叫端物件不可讀（拋錯之 getter、已撤銷之 Proxy）改回`errorType: 'params'`（此前 reject）：四家 CLI 之`env`（`env is not readable: <訊息>`，`attempts: 0`；改寫第 17 條之已知例外，claude／codex／antigravity 於 wsemi 1.9.16 下此前為`spawn`）、REST 三家之`headers`／`body`、`dispatchApiTypesafeSystemone`之`questions`、`dispatchOpencode`之`config`（已撤銷之 Proxy）、`dispatchAiFallback`之條目與`providers`陣列（條目不可讀則該組以`params`整組跳過、續試下一組）、`callAi`之定義表條目；REST 之`body`不可序列化（BigInt、循環參照）改於送出前回`params`（此前歸`fetch`並逐把換金鑰）；REST 之`body`改為送出前序列化一次、重試共用（`toJSON`與 getter 只執行一次），標頭值於送出前以`String()`物化一次（同 fetch 之轉換；轉換拋錯回`params`，以`toString`交出秘密之包裝物件亦納入錯誤訊息之遮蔽）。工作流之規格物件（`runFanout`之各名額規格與`integrate`、`runRolePipeline`之各階段、兩者與`dispatchAiWkf`之`callOpt`、`callAi`之`providers`定義表與`spec`）不可讀時改回該段失敗結果並保留已完成成果（此前 reject，`dispatchAiWkf`之`callOpt`不可讀時更為同步拋錯）；`dispatchAiFallback`啟用冷卻時，條目之讀取改於重排前一次物化（此前`id`之 getter 會被讀兩次、拋錯即 reject），已撤銷之條目不再被悄悄濾除而留下`params`歷程。頂層`prompt`（各轉接器、`dispatchAiFallback`、`callAi`）與`runFanout`之`task`改以原始字串判讀：String 包裝物件取其值照常執行（此前 claude／codex／opencode 經 stdin 寫入而 reject）、空包裝與不可讀者回`params`（此前空包裝可繞過非空檢核）；`dispatchAi`之`kind`為物件時回`params`（此前`toString`拋錯者 reject）；`agents`／`stages`恰含 1 個不可讀元素時與多個元素時同樣逐一回報（此前長度 1 時整輪 reject）；`dispatchAiWkf`之`defaults`不可讀時於組裝期 throw（同`providers`；此前於各綁定函數呼叫時同步拋錯）。依`errorType`計數者（如健康層）之數字會由`spawn`／`fetch`移至`params`。物件以淺層副本讀取一次（自有可列舉屬性，同物件展開），**一般資料物件之送出內容不變**；`providers`條目須為一般物件（原型鏈上之屬性，如 class 之 getter，不再讀取）。
29. wsemi 1.9.16 連動：不存在之`.cmd`／`.bat`（絕對、相對、只給檔名）由`exec`（離開碼 1、依`maxRetries`重試）改為`spawn`且不重試；`getQuotaCodex`之 app-server 未能啟動由`exit`改為`notfound`；cwd 不存在之訊息改為`ENOENT: cwd is not an existing folder: <cwd>`；只給檔名之批次檔先搜子進程`cwd`（見`exe`列）。npm shim 形狀之`.cmd`而入口缺失者於 wsemi 1.9.16 仍為`exec`，wsemi ≥1.9.17 起改為`spawn`且不重試（見第 35 條）。
30. 深層匯入者：`src/checkTruncation.mjs`之`safeValidate`維持同步簽章，回傳 Promise 之驗證函數改視為拒絕（此前恆通過；本套件內部改用非同步版）；`judgeTruncated`改為 async。

**1.0.50 起**（agy 型錄與額度結構：Gemini 4 Argon、逾時階梯、格式漂移；wsemi 連動，需 wsemi ≥1.9.17）：
31. 內建 providers 新增 `agy:gemini-4-argon-high`（經 agy 呼叫 Gemini 4 Argon，檔位 high；唯讀閘門與 `addDirs` 同 `agy:gemini-3.8-flash-high`），排在其後、`agy:claude-sonnet-5-5-high` 之前；**不取代也不刪除** `agy:gemini-3.8-flash-high`（下游以 id 引用）。其額度為 `/usage` 之獨立群組「Gemini 4 Argon」（只有 7 天窗口、無 5 小時窗口），Pro 方案與「Gemini Models」群組分開（2026-10-16 本機以前後對照實測獨立）；Ultra 方案依官方描述計入較大之 Gemini 額度桶（**未驗證**，若屬實則與 3.8 條目共池）。全取者遞補鏈多一條（agy 單次實測 8~20 秒）；以 `pick` 自選者不受影響。全取鏈中四條 agy 條目相鄰（2026-11-13 新增 Hydrogen 後為五條，見第 73 條），agy 整體卡頓時會連續逾時 4 次（約 4×`timeoutMs`；現 5 次），宜搭配 `budgetMs` 與 `cooldownMs`。**未給 `model` 時 agy 1.4.0 預設即 Gemini 4 Argon (Medium)**（2026-10-16 實測），會耗用 Argon 之額度；內建條目皆明給 `model`，不受影響。
32. `dispatchAntigravity`：`printTimeout` 未給時之推導值由「`max(30, floor(timeoutMs/1000)−30)` 秒」改為「`floor(timeoutMs/1000)+30` 秒」（預設 300000 時 `--print-timeout` 由 `270s` 改為 `330s`；`timeoutMs` 須為 1 至 2147483647 之整數〔計時器上限〕，超過者視為未給而用預設 300000、不夾至上限〔2026-11-13 起，見第 73 條；原載「外層本就夾至此值、推導同樣封頂」已不成立〕，故推導值最大為 `2147513s`，不超出 agy 可解析之 Go duration 範圍〔`invalid duration`，exit 2，實測 `9007199254770s`、`9223372037s` 皆拒〕）。原因：agy 自身逾時是**離開碼 0 交回部分輸出**（stderr `[agy] print timeout after Ns with turn in progress; returning partial output`，stdout 為已產出之部分、可能為空），原設計令它先於外層到時，故 `timeoutMs` 大於 30 秒時，**自然耗時超過舊內層截止點（`max(30, floor(timeoutMs/1000)−30)` 秒，自 agy 啟動後起算）的回合一律被截斷並回 `ok: true`**——連超過 `timeoutMs` 者亦然，外層 `TIMEOUT`、整組跳過與冷卻皆不可達（該次「成功」還會解除既有冷卻）。現改由外層先逾時，行為變更為：**自然耗時介於舊內層截止點與 `timeoutMs` 之間的回合，由截斷之部分輸出改為完整成功；自然耗時達 `timeoutMs` 者，由「部分輸出 `ok: true`」改為 `TIMEOUT` 失敗**（`stdout` 只留 500 字元；`maxRetries`>0 時 `TIMEOUT` 會被 `execCli` 重試，每次耗滿 `timeoutMs`，**直接呼叫轉接器時不受 `budgetMs` 約束（經 `dispatchAiFallback` 且有 `budgetMs` 時，重試之逾時以剩餘預算封頂、剩餘不足 `minAttemptMs` 即不再重試，見第 72 條與帳本 R-COOL-4）**；於 `dispatchAiFallback` 中該次嘗試整組跳過，**有明給 `id` 且 `cooldownMs`>0 才記冷卻**，整輪仍可能因 `budgetMs` 用盡而回 `budget`）。仍要部分輸出者，明給小於 `timeoutMs` 之 `printTimeout`（回到舊語意，並自行驗證輸出完整性；`nonempty` 擋不住非空之部分輸出）或以 `onStdout` 串流收集。agy 1.4.0 之 `--print-timeout` 預設為 `0s`（等到完成），文件此前稱預設 5m0s 已不符（舊版預設未驗證）。
33. `getQuotaAntigravity`／`toQuotaWindow`：①回應無 `groups` 陣列、有群組卻無任何群組帶 `buckets` 陣列、或有桶卻一個窗口也讀不出（`groups`／`buckets`／`id` 改名）者改回 `errorType: 'parse'`（此前 `ok: true` 與 0 個窗口，會被誤認為沒有限額；`withCredits` 已查得之點數仍保留）；`groups: []` 與所有群組 `buckets` 皆空陣列（結構完整）仍為 `ok: true`、`windows: []`＝agy 未回報任何限額（各 `scope` 皆缺席＝未知）；只有部分群組改名者不報錯，表現為該 `scope` 缺席；②`remaining_fraction` 無法解讀（非數值字串、非十進位字串如 `'0x10'`、null、缺鍵、`'Infinity'`、`1e400`）者 `usedPercent`／`remainingPercent` 為 `null` 且 `severity` 為空字串（`disabled: true` 之桶仍為 `disabled`；此前未知者 `severity` 為 `normal`，`Infinity` 類被當成剩餘 100%、`-1e400` 被當成用罄、`'0x10'` 被當成 16）；有限但越界者（`1.7`、`1e306`、`-0.2`）夾至 0~1 再換算；③共享層 `toQuotaWindow` 對非有限 `usedPercent`（`Infinity`、`'Infinity'`、`1e400`、`-Infinity`）改視為未知（`null`、`severity` 空字串；此前被夾成 100%／0%，三家共用，供應商正常回應不受影響）；④群組與窗口隨 agy 方案與型錄變動不需改碼（見額度段）。
34. 文件：範例 slug `gemini-3.6-flash-low`、`gemini-3.1-pro` 於 agy 1.4.0 已不在型錄（`not recognized as a known model`），改以 `gemini-3.8-flash-low`、`gemini-4-argon`（去掉檔位之基礎 slug，agy 接受、預設檔位 medium，可搭配 `effort`；2026-10-16 以 `/effort` 與生成呼叫實測）；agy 被權限閘門擋下時 `stderr` 帶說明（仍以空輸出判別）；內建 providers 量級感受由「9 條」更正為 22 條。
35. wsemi 1.9.17 連動：npm shim 形狀之`.cmd`存在而其入口檔缺失（如 npm 套件被部分移除）者，由 wsemi 1.9.16 之「經 cmd.exe 退路啟動、node 報 Cannot find module、`Exit code 1`、帶 pid、依`maxRetries`重試」改為`ENOENT: spawn <入口> ENOENT`（`<入口>`為 shim 內指向之 JS 入口路徑而非`.cmd`本身；`code`為`null`、`attempts`為 1、不重試）。影響：①四家 CLI 轉接器之`errorType`由`exec`改為`spawn`；②`dispatchAiFallback`對此情境由「逐把換組內下一把金鑰」（`next-key`，`errorTypes`為`exec`）改為**整組跳過**（`skip-group`，`errorTypes`為`spawn`），依逐次`next-key`／`skip-group`或`group-exhausted`之`attempted`／`errorTypes`計數者，多金鑰條目之數字會變小；③`getQuotaCodex`（app-server 路徑，原樣轉出 wsemi `execCliJsonRpc`之`errorType`）與`getQuotaAntigravity`（版本把關與`checkVersion: false`之`agyPrint`，依`isSpawnFail`歸類）由`exit`改為`notfound`：`getQuotaAntigravity`之錯誤訊息開頭由`agy --version failed`改為`agy not found or not executable`，`checkVersion: false`時並改附安裝指引；`getQuotaCodex`於`fallbackHttp`為`true`（預設）時照舊改走 HTTP 備援，只有`raw.appServer.errorType`與備援也失敗時訊息所附之 app-server 失敗字樣隨之改變。本套件程式未改（`isSpawnFail`以結構判定自動歸類）。
36. 內建 providers 新增 `oc:opencode/beam-free`（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目；context 1M），排在 `oc:opencode/step-5-preview-free` 之後、`agy:` 之前；其 REST 遭免費層閘門擋下（403），故無 `zen:` 版。同時移除 `oc:opencode/muse-spark-1.3-contributor-free`：該免費變體已自 opencode CLI 模型清單消失、呼叫即敗，官方文件改列付費之 `muse-spark-1.3`。以此 id 做 `pick` 者會落入 `missing`（無替代之免費 muse，`hints` 所示僅為字串最接近者）；全取者遞補鏈條數不變（仍 22 條），但原排第一之 opencode 免費條目改為 `oc:opencode/big-pickle`。文件與 JSDoc 範例之 opencode 免費模型同步由 muse-spark-1.3 改為 beam-free（2026-10-18 以 opencode 1.19.3 實跑）。
37. 內建 providers 新增 `oc:opencode/deepseek-v4.1-flash-free`、`oc:opencode/glm-5.3-flash-free`（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目；context 皆 200K），排在 `oc:opencode/beam-free` 之後、`agy:` 之前；兩者之 REST 遭免費層閘門擋下（403），故無 `zen:` 版。**glm-5.3-flash-free 上游不穩**（2026-10-18 共 10 次中 4 次於約 80 秒後回 `Upstream request failed: Endpoint is unavailable`），全取者輪到它而失敗時約多耗 80 秒才換家。同時移除 `oc:opencode/ling-3.1-flash-free`、`oc:opencode/cat-jam-free`、`oc:opencode/step-5-preview-free`：三者已自 opencode CLI 模型清單與官方文件消失，呼叫回 `UnknownError`。以這三個 id 做 `pick` 者會落入 `missing`（無替代模型，`hints` 所示僅為字串最接近者）。內建 providers 由 22 條改為 21 條（量級感受隨之更正）。
38. 內建 providers 新增 `oc:opencode/nemotron-3-ultra-free`、`oc:opencode/nemotron-3.5-lightning-free`、`oc:opencode/nemotron-3.5-super-vl-free`（匿名免費存取、防寫同其餘 `oc:opencode/*` 條目；只有 super-vl 有檔位而帶 `--variant high`，另兩條無檔位不帶），排在 `oc:opencode/glm-5.3-flash-free` 之後、`agy:` 之前（額度少且偏慢，故置於 opencode 免費條目之末）；三者之 REST 遭免費層閘門擋下（403），故無 `zen:` 版。官方載明為 NVIDIA 免費端點、僅供試用，**勿送個人或機密資料**。全取者遞補鏈多三條，內建 providers 由 21 條改為 24 條（量級感受隨之更正）。
39. 內建 providers 以 `oc:opencode/minimax-m3.1-flash-free` 取代 `oc:opencode/space-bunny-free`：opencode 之 stealth 模型 Space Bunny 恢復真名為 MiniMax M3.1 Flash Free，`space-bunny-free` 已自 CLI 模型清單與官方文件消失、呼叫回 `UnknownError`。新條目置於原位（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目），全取者遞補順序與條數不變（仍 24 條）；以舊 id 做 `pick` 者會落入 `missing`，請改用新 id。上下文實測約 1M（以預設設定至 949K token 仍正確作答）；REST 遭免費層閘門擋下（403），故無 `zen:` 版。

**1.0.56 起**（Anthropic Console API 金鑰計費：CLI 帶 key 與新 kind `api-anthropic`；皆為新增，**既有 provider 條目與 kind 之行為不變**，下列僅供依賴方檢查列舉式比對與錯誤分類）：
40. `dispatchClaude` 新增選用參數 `key`：給有效字串才改以 API 金鑰計費（子進程環境設 `ANTHROPIC_API_KEY`、移除 `ANTHROPIC_AUTH_TOKEN`／`CLAUDE_CODE_USE_*`／`CLAUDE_CODE_OAUTH_TOKEN`／`ANTHROPIC_PROFILE`／`ANTHROPIC_FEDERATION_RULE_ID`，並遮蔽結果中的 key，見「Claude以API金鑰計費」）；**未給或非字串時行為與此前完全相同**（env 原樣交 execCli、結果不遮蔽）。此前 `key` 屬「未知鍵」被原樣轉傳 execCli 而無作用（`OWN_KEYS` 不含），現在起給字串即有上述作用——曾對 `claude` 條目誤給 `key`（例如把 `opencode` 條目的金鑰欄位整包展開）者，請檢查。
41. 新增 kind `api-anthropic`（`dispatchApiAnthropic`，直呼 `POST /v1/messages`）：`Object.keys(adapters)`／`WDispatchAi.KINDS` 由 7 個變 8 個（插在 `api-openai-responses` 與 `api-typesafe-systemone` 之間）；`dispatchAi` 對未知 kind 之錯誤訊息 `(available: …)` 清單相應多 `api-anthropic`；`WDispatchAi` 多匯出 `dispatchApiAnthropic`。依賴上述清單做完整比對者請更新。
42. 新增 `errorType: 'refusal'`（僅 `api-anthropic`：HTTP 200 且 `stop_reason` 為 `refusal`）：失敗、不重試，`dispatchAiFallback` 視為與金鑰無關而**整組跳過**；依 `errorType` 做監控或分類者請納入。HTTP 非 2xx 之結果另帶 `apiErrorType`（取自錯誤本體 `error.type`）。
43. `redactText.mjs` 新增匯出 `maskApiKeys`（遮蔽 `sk-ant-` 樣式）、`redactApiKeyText`（先遮蔽指定機密值再遮蔽樣式）與 `createStreamRedactor`（串流遮蔽器，處理被切在兩塊之間的機密值）；既有 `redactText`／`secretHeaderValues` 行為不變。
44. 內建 providers 新增 6 條：`claude-api:opus-5.5`／`claude-api:sonnet-5.5`／`claude-api:haiku-5.5`（kind `claude`，`envVar: 'ANTHROPIC_KEYS'`）與 `anthropic:opus-5.5`／`anthropic:sonnet-5.5`／`anthropic:haiku-5.5`（kind `api-anthropic`，`envVar: 'ANTHROPIC_KEYS'`），六條依序集中於清單末端（原接於 `poolside:laguna-s-2.1` 之後，該條已於 2026-11-21 移除而改接於 `agnes:agnes-3.0-flash` 之後，見第 78 條；先 CLI 後 REST）。**全取（不給 `pick`）且 `.env` 有 `ANTHROPIC_KEYS` 者，這 6 條會進入遞補鏈並耗用 API 額度（計費）**；沒有該變數則進 `skipped`，行為與此前相同。需要避免者以 `pick` 自選。`resolveProviders` 輸出之 `providers.length`、`skipped` 因而可能多 6 項。
45. 文件：新增「Claude以API金鑰計費」與「Options only for dispatchApiAnthropic」；`dispatchAiFallback` 之 `keys` 說明、`adapters.mjs` 選型判準與 `getErrorType.mjs` 之 errorType 一覽同步補述。
46. `dispatchClaude` 給 `key` 時，子進程環境額外移除**繼承自 `process.env` 之父 Claude Code session 連結變數**：前綴 `CLAUDE_CODE_`、`CLAUDE_AGENT_SDK_` 與完整名稱 `CLAUDECODE`、`CLAUDE_PID`、`CLAUDE_EFFORT`、`CLAUDE_JOB_DIR`（保留 `CLAUDE_CODE_GIT_BASH_PATH`；`opt.env` 明確傳入者保留）。原因：在 Claude Code 工作階段內呼叫時（例如 agent 派工），子 `claude`（2.1.302 實測）會因這些變數沿用父 session 登入而無視 `ANTHROPIC_API_KEY`（`apiKeySource=none`，實走訂閱額度）。**未給 key 時行為不變**（不移除任何變數）。**影響**：給 key 且依賴「繼承自 shell 之 `CLAUDE_CODE_*` 使用者設定」（如 `CLAUDE_CODE_EFFORT_LEVEL`、`CLAUDE_CODE_USE_POWERSHELL_TOOL`、`CLAUDE_CODE_TMPDIR`）者，請改由 `opt.env` 明確傳入；見「Claude以API金鑰計費」。
47. **失敗細分類 `failureKind`／`failureDetail`**（`api-anthropic` 之全部失敗結果，與 `claude` 在 API 金鑰在場〔`key`，或不建議的 `opt.env.ANTHROPIC_API_KEY`〕且已進入執行階段之失敗結果，另加「`key` 含 NUL 字元而在啟動前被拒」〔`INVALID_KEY`，`failureKind: 'key-invalid'`，`attempts: 0`〕）：值為 `no-credit`／`context-too-long`／`rate-limit`／`overloaded`／`key-invalid`／`no-permission`／`network`／`env-error`／`other`（判準、依據與未實測者見「Claude以API金鑰計費」）。`errorType`／`error`／`apiErrorType`／`stderr` 照舊；**成功結果、訂閱路徑〔`claude` 未給金鑰〕與其他 kind 不帶這些欄位**。依賴「結果物件欄位完全相等」做比對者請注意 `api-anthropic` 之 `params` 失敗亦多一欄 `failureKind: 'other'`。
48. **`dispatchAiFallback` 依 `failureKind` 處置**（僅有 `failureKind` 者；其餘維持原規則）。**會改變行為的部分**：①**脈絡過長**（400「prompt is too long」、413、CLI「Prompt is too long」）此前逐把換金鑰、再逐條目重試，現**立即結束整個呼叫**，最終 `error` 為 `CONTEXT_TOO_LONG: …`、`tried` 於先前歷程之後追加一筆 `outcome: 'context-too-long'` 即結束；要改試更大脈絡的條目請由呼叫端以另一組 `providers` 再呼叫。②**沒額度**：仍換下一把，但本次呼叫內同為 Anthropic 官方端點之後續條目（`claude-api:`／`anthropic:`）遇已證實沒額度之金鑰**直接略過**（`tried[].outcome: 'skip-key'`、事件 `skip-key`，不送請求）；組內每把皆沒額度時 `group-exhausted` 事件帶 `quotaExhausted: true`，最終結果帶 `quotaExhausted: [id…]`，最後一筆為此情形時 `error` 由 `HTTP 400`／`Exit code 1` 變為 `QUOTA_EXHAUSTED: provider "<id>" has no credit on all N key(s) (…)`——**依 `error === 'HTTP 400'` 字面比對者請改依 `failureKind`／`quotaExhausted`**。③**網路**（`api-anthropic` 之帶 `cause.code` 的 `fetch` 例外〔連線拒絕、DNS、重設、TLS〕、逾時、504；`claude` 帶 key 之逾時與連線字樣）此前 `fetch` 例外逐把換金鑰，現**整組跳過**（不換金鑰，已依 `maxRetries` 在轉接器內重試）；標頭值非法（金鑰含換行）改為 `key-invalid`（仍換把）、其餘無法判定之 `fetch` 例外為 `other`（維持逐把換金鑰）。REST 另對**沒額度（含月花費上限 429）與脈絡過長不再重試**（此前 429 依 `maxRetries` 重試）。④**呼叫方式或環境錯誤**（`env-error`）整組跳過，最終 `error` 為 `ENV_ERROR: …`。⑤限流（`rate-limit`）之內建冷卻觸發新增「`failureKind === 'rate-limit'`」（`claude` 帶 key 之 CLI 限流字樣不需 `coolDetect` 即冷卻；僅 `cooldownMs>0`）；`coolDetect` 與內建為「或」，不能否決內建觸發。⑥`cooldownMs>0` 時沒額度之金鑰另記入 `store.keyCooling`（只存 sha256 前 16 碼指紋）並降序至組內最後，整組沒額度之條目比照條目冷卻；`createFileStore` 等整包存還之 `store` 不受影響，**自行挑欄位存還之 `store` 請連 `keyCooling` 一併存還**。⑦`group-exhausted` 之 `attempted`／`errorTypes` 不含 `skip-key`；`cooled` 事件新增 `scope`（`key`／`entry`）；`onEvent` 若以 `switch (ev.type)` 窮舉者請納入 `skip-key`、`context-too-long`。
49. **`dispatchClaude` 在 API 金鑰在場時，CLI 稱沒額度須經 REST 交叉確認**：新增選用參數 `crossCheck`（預設 `true`）、`fetch`、`crossCheckBaseURL`、`crossCheckModel`（見 Options only for dispatchClaude）；失敗結果另帶 `crossCheck: { done, restKind, restStatus }`。REST 對同一把金鑰的極小請求（`max_tokens: 1`，預設 `claude-haiku-5-5`）成功即判 `env-error`，**不再被當成沒額度**。每次「CLI 稱沒額度」多一次極小 REST 請求（費用 ≈ 0）；其耗時與 CLI 共用同一次嘗試之期限（只用 `timeoutMs` 扣除 CLI 已耗時後之剩餘時間，且至多 30 秒，故遞補層的 `budgetMs` 契約不破），並**併入 `durationMs`**。CLI 的 `maxRetries` 重試由 `execCli` 在分類之前進行（分類只看最後一次嘗試之輸出），故決定性失敗（脈絡過長、沒額度）在 `maxRetries>0` 時仍會重送 CLI（預設 `maxRetries` 為 0，建議維持）；REST 轉接器則已不重試沒額度與脈絡過長。金鑰在場時 `onStdout`／`onStderr` 恆被包一層以記錄輸出尾段供分類（呼叫端所見文字不變）。未給 `key` 且 `opt.env` 為物件時，`env` 改以物化之副本交 execCli（內容相同，呼叫端 getter 仍只讀一次）。**未給金鑰之訂閱路徑結果物件不變。**
50. **新增匯出 `probeAnthropicKeys(keys, opt)`**（`WDispatchAi` 鍵由 23 個變 24 個）：對每把金鑰送極小請求，回報 `ok`／`no-credit`／`key-invalid`／`no-permission`／`rate-limit`／`overloaded`／`network`／`other` 與每分鐘限額標頭；只回序號與長度，不回金鑰。**Anthropic 一般金鑰沒有查餘額端點，只判斷「此刻能否呼叫」。** `fetch` 可注入。`dispatchApiAnthropic` 新增選用參數 `fetch`。
51. **`resolveProviders` 對 `*_KEYS` 變數遇分號視同逗號並回報**：此前分號分隔之 `ANTHROPIC_KEYS`（`sk-ant-aaa;sk-ant-bbb`）整串被當成一把金鑰；現拆成多把，回傳多一個 `warnings` 鍵（`[{ envVar, code: 'KEYS_SEMICOLON', message, ids }]`，無疑慮時為 `[]`，**不含金鑰值**）。名稱不以 `_KEYS` 結尾之變數與條目自帶 `keys` 不受影響；某供應商金鑰確實含分號者傳 `splitSemicolon: false` 關閉。依賴回傳物件鍵清單完全相等者請納入 `warnings`。
52. 文件：新增「失敗細分類 `failureKind`」「CLI『沒額度』須經 REST 交叉確認」「遞補層依 `failureKind` 的處置」「金鑰探測 `probeAnthropicKeys`」「`ANTHROPIC_KEYS` 的分隔符」「勿用 `--bare` 與 `env` 傳金鑰（重現紀錄）」；`getErrorType.mjs` 之 errorType 一覽補述 `failureKind` 與其並存。

**1.0.59（同批次）**（Codex 新增 `gpt-6.1-terra`；僅新增條目，**既有條目之 id、欄位與行為不變**）：
53. 內建 providers 新增 `codex:gpt-6.1-terra`（kind `codex`；`sandbox: 'read-only'` 與思考強度 `--config model_reasoning_effort="high"` 皆同 `codex:gpt-6.1-sol` 條目，除 `id`、`model` 外欄位相同）。Codex CLI 0.163.0 之 `codex debug models` 已列此模型（脈絡 500K、支援 low～max 與 ultra），**但型錄預設強度為 low**（未明給且執行機 `config.toml` 未設定時即跑最淺），故條目明給強度（沿用統一之 high 常數，不另寫 max）。排在 `codex:gpt-5.6-luna` 之後、`codex:gpt-6.1-sol` 之前（codex 群組內 terra 先於 sol；luna 仍在最前，其餘條目之相對順序不變）。以既有 id 做 `pick` 者，選出之條目與順序不變（`pick` 查無 id 時之 `hints` 候選集多一條）；**全取者遞補鏈多一條**（內建 `providers` 由 30 條變 31 條；此條無 `envVar`，故 `resolveProviders` 輸出之 `providers.length` 不論 `.env` 內容為何皆多 1），原排其後之 `codex:gpt-6.1-sol` 在未啟用 `cooldownMs` 重排（terra 遇限流或逾時被移至鏈尾時，sol 可先被嘗試）且遞補持續進行時，要在 terra 失敗後才輪到。需要 max 強度者（如外審）以 `patch` 覆寫該條 `extraArgs` 為 `['--config', 'model_reasoning_effort="max"']`，唯讀檔位（`sandbox` 欄位）不受影響。`dispatchCodex` 之 `model` 說明例示補列 `'gpt-6.1-terra'`。實測紀錄（使用者2026-10-27 改以 terra 為首選）：主控以 Codex CLI 0.163.0 `-m gpt-6.1-terra -c model_reasoning_effort="max"` 實跑通過，並以 `dispatchCodex`＋`sandbox: 'workspace-write'` 讀中文檔並寫檔通過；本套件之測試全程使用假 codex 執行檔、未對 terra 發真實請求，唯讀沙箱之寫檔金絲雀未對 terra 重測（沿用 sol 條目之實測）。

**1.0.60（同批次，2026-10-30 opencode 免費條目漂移修正；Gitea issue #25）**（**含破壞性變更：三個 id 被移除，指名者將失敗**）：
54. **內建 providers 移除三條 opencode 免費條目**：`oc:opencode/minimax-m3.1-flash-free`、`oc:opencode/longcat-2.5-preview-free`、`oc:opencode/nemotron-3-ultra-free`。當日重查（opencode 1.19.5）三者皆不在 `opencode models`（含 `--refresh`），依條目呼叫 6 次皆約 1.5 秒即回 `UnknownError`（離開碼 1），符合 `providers.mjs` 檔頭先例之兩條件。**以這三個 id 做 `pick` 者會落入 `missing`**（`resolveProviders` 不靜默忽略）；遞補鏈設定若指名這三個 id 者請改指（無同模型之替代；`oc:opencode/glm-5.3-flash-free`、`oc:opencode/beam-free` 等仍在）；**全取者遞補鏈少三條**。下游若自備免費名單（如評比工具之預設免費模型清單），請同步剔除。注意 `nemotron-3-ultra-free` 曾於同日第 1 次不帶 `--refresh` 之 `opencode models` 仍被列出（本機快取未同步），但依條目呼叫已失敗。
55. **內建 providers 新增 `oc:opencode/flint-40b-free`**（匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目），排在 `oc:opencode/glm-5.3-flash-free` 之後、`oc:opencode/nemotron-3.5-lightning-free` 之前。實測（2026-10-30，opencode 1.19.5）：簡答 5.1～6.2 秒、讀檔 24.8 秒正確、寫檔金絲雀被 `OC_READONLY` 擋下未落地（回空字串而 `ok: true`，呼叫端宜帶 `validate`）；context 262144（含 completion 預留，輸入實際上限約 230K；191K token 針在乾草堆答對）、僅文字輸入、有 high 檔位；REST 無 `zen:` 版（匿名 REST 回 429 `FreeUsageLimitError`，同時段 `beam-free`、`big-pickle` 亦同）。全取者遞補鏈多一條；內建 providers 由 31 條改為 29 條（-3 +1；量級感受隨之更正）。
56. **新增匯出 `filterOpencodeFree(providers, opt)`**（`WDispatchAi` 鍵由 24 個變 25 個）：以 `opencode models` 之輸出過濾目錄之 opencode 免費條目（免費＝id 或 model 含 `free`，另加 `big-pickle`；只判 kind 為 `opencode` 且 model 為 `opencode/<id>` 者），回傳 `available`／`removed`／`unchecked`／`uncatalogued`／`listed`；**查詢失敗（`opencode` 不存在 `notfound`、非零離開 `exit`、逾時 `timeout`、輸出解析不出任何 id `empty`、注入之 `query` 出錯 `query`、輸入不合規 `params`）回 `ok: false` 與 `errorType`，各清單為 `null` 而非空陣列**，不會被誤讀為「全部下架」；`query` 可注入（單元測試用），`refresh: true` 附 `--refresh`。不呼叫任何模型、不耗免費額度。用法見「免費條目漂移檢查」。新增連網守門測試 `test/api-providersOpencodeFree.test.mjs`（`npm test` 時對當日 `opencode models --refresh` 比對；opencode 不存在或離線時略過而非通過）。

**1.0.63（同批次，2026-11-01 Gitea #40，自專案端執行殼移入；皆為新增，既有函數之行為不變）**：
57. **新增匯出 8 個**（`WDispatchAi` 鍵由 25 個變 33 個）：`resolveCatalogue`（目錄展開，另自 `src/resolveCatalogue.mjs` 具名匯出 `mergeCatalogue`、`timeoutPatch`）、`createAiCaller`（原始遞補呼叫器，與 `dispatchAiWkf`／`callAiWithFallback` **並存**、語意不同，見「原始呼叫器 vs 工作流（選型）」）、`logAiOutcome`／`createAiEventLogger`／`OUTCOME_TEXT`（結果日誌）、`parseJsonArray`／`parseIndexList`／`makeArrayCoverageValidator`（嚴格解析與涵蓋率驗證，與 `extractJsonLoose`／`salvageTruncatedArray` 之寬鬆／搶救版並存）。依賴 `WDispatchAi` 鍵清單完全相等者請納入。
58. 移入時沿用原行為契約與訊息字面：`ai.extraProviders 須為陣列`、`ai.extraProviders[i] 須為含 id 之條目物件`、`timeoutPatch 需要 merged（條目陣列）`、`logAiOutcome 需要 log（記錄器）`、日誌之 `providerPick 有無效 id`／`AI 遞補歷程`／`AI 供應商未納入`／`AI 供應商進入冷卻` 等字樣**不改字**（使用端有以字樣比對之測試）；`createAiCaller` 與 `logAiOutcome` 不依賴 w-data-pipeline（日誌之 `oneline` 以 wsemi `strTruncate` 內嵌）。**移入時補強之處**（皆為原契約未載明或原契約之邊界）：①`logAiOutcome` 對每一行套 Anthropic 金鑰樣式遮蔽、記錄器自身失敗吞掉；②`createAiEventLogger` 對 `scope: 'key'` 之 `cooled` 事件如實寫「降至組內最後」；③`timeoutPatch` 某層無效（非正整數）時落到下一層、數字字串轉為數字使用。（原④「零供應商失敗之括號內列出缺金鑰略過者與 `pick` 查無者」及 `tag` 之 `[tag] ` 前綴等 1.0.63 之推定處，已於第 59 條改回原契約。）

**1.0.64（Gitea #42，專案方使用端以執行殼原始碼與測試核對 1.0.63；依「行為與契約隨件移動、不改語意」改回原契約字面。**含行為變更**：1.0.63 已使用下列任一字面者請對照）**：
59. 五處改回執行殼原契約（其餘行為不變）：①`logAiOutcome`／`createAiEventLogger` 之 `tag` **原樣接在每行訊息之前**（1.0.63 為 `[tag] `；現為不加括號與空白，分隔符由呼叫端自帶，如 `tag: '步驟6：'` → `步驟6：使用 AI …`；非字串視為 `''`）。②「使用 AI」行**以 `result.providerId` 有值為準，不再要求 `ok === true`**（1.0.63 要求 `ok === true`；注意 `dispatchAiFallback` 全數失敗之結果亦帶最後嘗試之 `providerId`，故失敗結果也會有此行，其後接遞補歷程；`kind`／`model` 皆缺時仍省略括號，避免印出 `undefined`）。③遞補歷程耗時改為 `toFixed(1)`（1234 ms → `1.2s`，1.0.63 為 `1.234s`；整秒為 `2.0s`、`300.0s`）；`createAiEventLogger` 之冷卻分鐘數改為 `Math.round(cooldownMs / 60000)`（90000 → `2 分鐘內`，1.0.63 為一位小數 `1.5 分鐘內`）；金鑰冷卻行（`scope: 'key'`）與 `冷卻視窗內` 字樣之擴充保留。④`createAiCaller.callAI` 零供應商之 `error` 為 `無可用的 AI 供應商` 後接 `（<providersSkipped 以「、」相接>）`，**無 `providersSkipped` 則無括號**，`pick` 查無者不進 `error`（1.0.63 為 `（缺金鑰略過：…；pick 查無：…）`，皆無時 `（條目清單為空）`；`providersSkipped`／`providersMissing`／`attempts`／`tried` 不變）。⑤`makeArrayCoverageValidator` 之 `indices` 非陣列之 `TypeError` 訊息改為 `makeArrayCoverageValidator 之 indices 須為陣列`（1.0.63 為 `makeArrayCoverageValidator: opt.indices 須為陣列`）。

**1.0.66（Gitea #52，專案方使用端建議；純新增選項，未給逐次 `budgetMs` 之既有呼叫行為不變）**：
60. `createAiCaller(...).callAI(prompt, { budgetMs })` 新增**逐次預算**：`budgetMs` 為有效（正整數）時，本次整輪遞補預算＝`min(建構 budgetMs（未給或非法視為不限）, 逐次 budgetMs)`，即**逐次值只能收緊、不得放寬**建構預算；未給、`null` 或非法（非正整數）視為未給，沿用建構值（判定與逐次 `timeoutMs` 同法）。用途：整輪有總時間預算時，以「剩餘時間」封頂單次呼叫，免為逐次預算另建一次性 caller（另建會重跑 `resolveCatalogue`，且 `store`／用量計數器須自行共用）。逐次值只作用於該次呼叫，不改建構期設定；`dispatchAiFallback` 之 `budgetMs`／`minAttemptMs` 語意不變（逐次預算小於 `minAttemptMs` 時依其既有規則回 `budget exhausted`，是否「不開工」由呼叫端先判）。

**1.0.71（Gitea #63，專案方使用端建議；OpenCode Zen 已改名 Console，對齊官方路徑與文件；僅一個條目之網址改變，id、kind、回應格式不變）**：
61. `zen:jev-1.13-free` 之 `baseURL` 改為官方〈Models〉頁端點欄之 `https://opencode.ai/inference/systemone/v1`（實際送往 `/inference/systemone/v1/systemone`；原 `https://opencode.ai/inference/v1`，不留舊路徑退路；2026-11-03 新舊路徑匿名各 1 次皆實測 200、答案一致，新路徑帶金鑰亦 200）。連帶：`dispatchApiOpenaiCompat`／`dispatchApiOpenaiResponses` 之 JSDoc 範例與本檔端點表改為官方分流路徑（`/inference/openai/v1`）與金鑰前綴 `oc_sk_`；`providers.mjs` 檔頭之權威來源、診斷段（`429` 分 `FreeUsageLimitError`〔免費額度用盡，CLI 與 REST 共用，改走 `oc:` 無濟於事〕與 `Policy budget exceeded`〔預算用盡，非限流〕；補 `400 MissingSessionID`）依 Console 現況改寫。內建 providers 條目數不變（29 條）；`oc:opencode/pulse-alpha-free` **未收**（當日免費額度用盡，R-OCFREE-2 之收錄實測做不完，列待辦）。自行以舊網址組 `zen:jev-1.13-free` 同類條目者請改用新 `baseURL`。

**1.0.72（Gitea #65，專案方使用端建議；OpenCode Go 支援；皆為新增，既有 29 條 provider 條目與既有函數之行為不變）**：
62. 內建 providers 新增 **8 條 OpenCode Go 之 CLI 類條目**（`ocgo:opencode-go/` 之 `beam-free`、`deepseek-v4.1-flash`、`minimax-m3.1-flash`、`qwen3.8-flash`、`glm-5.3-flash`、`mimo-v2.6-flash`、`iceman-contributor-free`、`muse-spark-1.3-contributor`；`provider: 'opencode-go'`；金鑰變數 **`OPENCODE_GO_KEYS`**，不沿用 `OPENCODE_KEYS`），置於 `oc:opencode/*` 之後、`agy:` 之前，會以請求資料訓練之 iceman、muse 殿後。**未設 `OPENCODE_GO_KEYS` 者只在 `skipped` 多 8 筆，遞補順序與其餘條目不變；有設者全取遞補鏈多 8 條**（建議仍以 `pick` 自選）。內建條目 29 → 37（「量級感受」更新）。`qwen3.8-flash` 之型錄檔位為 low／medium／xhigh（無 high），條目取 `--variant xhigh`，是目錄內唯一不為 `high` 者。新增匯出 **`opencodeGoUsage({ key, baseURL, timeoutMs })`**（`WDispatchAi` 鍵 33 → 34；`src/opencodeGoUsage.mjs`），查三視窗用量（端點之出處見第 130 條）。**不收 REST 類 Go 條目**（Go 基底必帶 `x-opencode-session`，一般 REST 呼叫是否被允許官方未載）；**遞補層不接用量**（遞補層之用量門檻見第 63 條，Go 額度到頂時 `opencode run` 之行為見第 75 條）。其餘為 `providers.mjs`／`dispatchOpencode.mjs` 檔頭之【OpenCode Go】段（provider 分流、錯誤字樣對照、隱私前提）與本檔「OpenCode Go（月費訂閱）」段。

**1.0.73（Gitea #67，專案方使用端建議；CLI 類 spawn 前之機器級守門與 OpenCode Go 用量冷卻。**含行為變更**：`opencode` 條目預設會在機器上已有 `max(1, 核心數−1)` 個 `opencode.exe`、或 RAM 已用 >85%、CPU >90% 時等待，見下）**：
63. ①**新增 `spawnGate`（四個 CLI 轉接器 `dispatchOpencode`／`dispatchClaude`／`dispatchCodex`／`dispatchAntigravity` 之選項，經 `dispatchAiFallback`／`createAiCaller`／工作流之 `opt`、`defaults`、條目照既有覆寫順序傳到轉接器）**：每次 spawn 前查「機器上實際存在之該 CLI 行程數」（Windows 以 `tasklist /FI "IMAGENAME eq <image>"`、其他以 `ps -eo comm=`；跨行程、跨專案、含使用者自開之 TUI）與 RAM、CPU，達上限即每 `pollMs`（10 秒）再查，等待逾 `gateWaitMaxMs`（10 分鐘）**放行（fail-open）**，計數或取樣本身失敗亦放行，不使派工失敗。**預設只對 `opencode` 啟用，且只守「真的 opencode」（未給 `exe`，或 `exe` 去目錄與副檔名後為 `opencode`；假 CLI 與包裝腳本不守，明給 `spawnGate: true` 或物件才不受此限）**；`claude`／`codex`／`antigravity` **預設不限**（守門為 no-op，不查 `tasklist`、不取樣、零成本）——與 issue 原案「四家共用同一上限」不同，理由與實測見「CLI spawn 守門」。`spawnGate: false` 整個關閉，結果與修前逐位元相同（`diff` 比對 56 組情境 0 差異）。②**守門等待在 spawn 之前，不計入該次嘗試之 `timeoutMs`（逾時自 spawn 起算）；經 `dispatchAiFallback` 且有 `budgetMs` 時，等待計入 `budgetMs`**（等待不超過「剩餘預算 − `minAttemptMs`」，放行後 `timeoutMs` 以剩餘預算封頂）；`shouldStop` 於等待中亦生效（回 `ABORTED`，`errorType: 'aborted'`，不當作一般失敗換金鑰）。③實際等過或 fail-open 時，失敗與成功結果另帶 `gateWaitedMs`（毫秒），fail-open 者另帶 `gateFailOpen: true`，`tried` 各項同；**未等待者結果不加欄位**。④**新增 `quotaGate`（`dispatchAiFallback`／`createAiCaller` 之選項，條目可覆寫）**：選到 `provider: 'opencode-go'` 之條目（即 `ocgo:` 條目）某把金鑰前先查 `opencodeGoUsage`（該金鑰所屬工作區之三視窗用量），任一視窗 `percent ≥ 95`（`rollingMax`／`weeklyMax`／`monthlyMax` 各一鍵，預設各 95，可給 `false` 關閉該視窗）或端點明說該視窗被限（`rate-limited`）即**略過該把金鑰、不派**；查詢結果快取 60 秒；**端點失敗、視窗或 `percent` 欄位缺少、`percent` 非數字、未知狀態字一律不擋**（不得誤判到頂），失敗另發 `quota-gate-error` 事件。**預設開啟**（`quotaGate: false` 關閉）：有設 `OPENCODE_GO_KEYS` 者，每把金鑰每 60 秒多打一次 `GET …/inference/go/v1/usage`（逾時 5 秒）。被略過之金鑰記為「沒額度」（`tried[].outcome: 'quota-skip'`、事件 `quota-skip`、組內每把皆略過即 `quotaExhausted`、`cooldownMs>0` 時條目降至鏈尾，最終 `error` 為 `QUOTA_EXHAUSTED: … (QUOTA_COOLDOWN: …)`、`errorType: 'quota'`）。⑤跨行程「整點同時起跑」：放行時另在 `os.tmpdir()/w-dispatch-ai-spawngate/` 寫一張空檔案「預約票」，他行程之檢查把 `settleMs`（3 秒）內之票併入估計（`spawnGate.ticketDir: false` 關閉；檔案系統錯誤靜默忽略）。⑥`cliSpawnGate`、`goQuotaGate` 為內部模組，**不新增 `WDispatchAi` 匯出**。**已知限制**：`execCli` 自理之非驗證失敗重試（`maxRetries>0` 且未給 `validate`）不重新守門（整輪只守一次；驗證不過而重試者每次重守）；預約票為提示而非鎖，兩行程於同一毫秒內讀寫仍可能各放行；預約為保守估計，放行後 3 秒內若他個行程恰好結束，空出之名額至多晚 3 秒才被取用。**對使用端之影響**：既有使用 `oc:`／`ocgo:` 條目之呼叫在機器忙碌時會多等（最久 10 分鐘後照常放行）；測試若以真實 `opencode` 為對象且不想被守門影響，傳 `spawnGate: false`；claude／codex／antigravity 與 REST 類不受影響。

**1.0.75（Gitea #78，專案方使用端建議；opencode 單次輸出上限與截斷偵測。**含行為變更**：所有 `dispatchOpencode` 呼叫（`oc:`、`ocgo:` 條目與直呼）預設把單次輸出上限調為 128000，`ocgo:` 8 條 argv 多 `--format json`）**：
64. ①**根因查明（原提案稱「Go 閘道 32,000 token 上限，未查證是閘道還是 CLI」）：32,000 是 opencode CLI 端預設**——請求之 `max_tokens` ＝ `min(模型型錄 limit.output, 環境變數 OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX 或預設 32000)`，推理模型之 reasoning 與 output 共用此額度（本機假 OpenAI 相容服務攔截請求實測，並以 Go 金鑰實呼：預設上限下 glm-5.3-flash、deepseek-v4.1-flash 於 3 萬字元提示詞＋`--variant high` 皆 `finish=length`、reasoning 恰 32000、output 0、stdout 空、離開碼 0；上限設 128000 後同一提示詞皆 `finish=stop`，reasoning 分別為 32768、70358）。**故主修法是調高上限，不是降檔位；「思考強度一律 high」維持。**②**`dispatchOpencode` 新增 `opt.outputTokenMax`，並預設注入 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX=128000`**（呼叫端環境已設有效值者保留；優先序、無效值規則見 Options 表）。**行為變更**：①opencode 呼叫可能比修前**更久、單次 token 用量更高**（以前被 32000 截掉的長推理現在完整產出；`timeoutMs` 須自行給足，預設 300000 對 3 萬字元＋high 不夠）；②context 26 萬級模型之可用輸入約少 96K（目錄內三條 `oc:flint-40b-free`、`oc:nemotron-3.5-lightning-free`、`ocgo:iceman-contributor-free` 已明給 `outputTokenMax: 32000` 維持原輸入餘裕）。要回到修前行為：呼叫端或條目給 `outputTokenMax: 32000`。③**新增 `opt.detectTruncation`（預設 `false`）與 `opt.acceptTruncated`**：開啟時自加 `--format json`、還原輸出並讀出最後一步之終止原因；`length` 回 `errorType: 'incomplete'`（與 REST 轉接器同類，非新增類別）、`truncated: true`、`finishReason`、`tokens`，不驗證不重試，`dispatchAiFallback` 依 `truncated` 旗標整組跳過（不逐把換金鑰）、換下一個條目，`tried[]` 記錄帶 `truncated`／`finishReason`。**內建 `ocgo:` 8 條已開**：其 argv 多 `--format json`、`stderr` 不再含 `> agent · model` 標頭與工具進度行（`stdout` 與修前逐位元相同；錯誤訊息仍在 `stderr`，形如 `Error: <訊息>`）；修前 `ocgo:` 長提示詞截斷回 `ok: true`＋空 `stdout`，修後回失敗並整組跳過。`oc:` 條目未開，行為不變。④`providers.mjs` 檔頭新增【輸出上限與截斷診斷】段（症狀、根因、`opencode session list`／`opencode export` 診斷法、處置、仍未查證處）。**未實測**：minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor、beam-free 於 128000 上限之接受度與耗時；`oc:` 免費池調高上限後之行為。

**1.0.77（Gitea #85；CLI 類 spawn 守門加放行最小間隔，並對 opencode 資料庫鎖競爭多給一次同家重試。**含行為變更**：`opencode` 預設在同行程併發呼叫之放行之間多等至少 1500 毫秒；`opencode` 失敗且訊息含 `database is locked` 者多重試一次，`attempts` 多計一次，見下）**：
65. ①**`spawnGate` 新增 `minGapMs`（放行最小間隔）**：距上一次放行（本行程＋他行程預約票）不足即補足剩餘時距再放行；等待在互斥臨界區內（併發呼叫 FIFO 依序錯開）、檢查之前；**預設只對 `opencode` 生效（1500 毫秒）**，`claude`／`codex`／`antigravity` 預設不錯開（行為不變），`false` 或 `spawnGate: false` 關閉；鍵之驗證同其他毫秒鍵（非預期之值改用預設而不報錯）；歸屬同守門等待（不計入 `timeoutMs`、計入 `budgetMs`、`shouldStop` 生效，見「CLI spawn 守門」）；`onTrace` 新增 `gap-wait` 事件 `{ ms, minGapMs, sinceLastMs, capped }`；明給 `minGapMs` 才使「行程數／RAM／CPU 皆 `false`」之守門成為只錯開之守門（未明給則仍不守門，與修前相同）；跨行程預約票之寫入條件由「限行程數」擴為「限行程數或錯開間隔」。**含行為變更**：`opencode` 預設在同一行程併發呼叫之放行之間多等至少 1500 毫秒（N 個併發最後一個多等約 (N−1)×1.5 秒），不要者給 `minGapMs: false`。②**`dispatchOpencode` 對暫時性錯誤多重試一次**（實作於 `runExecCli`，只在 `spawnGateKind` 為 `opencode`）：失敗、非逾時、耗時 <15 秒、`stderr`（或 `--format json` 之 `error` 事件行）含 `database is locked`（不分大小寫）者，等 2 秒、再過守門後單獨重跑一次；**獨立於 `maxRetries`、不佔其次數**（`maxRetries: 0` 時其他失敗仍只一次），每次呼叫至多一次，`attempts` 照實累計；`shouldStop` 成立或遞補層預算不足時不重試；仍失敗原樣交遞補層（`errorType` 仍為 `exec`）。**含行為變更**：此類失敗原本 `attempts` 為 1 且立即換家，現為 2。辨識字樣為內部常數、不開放配置（提案之 `transientRetryRe` 未採：目前只有此一個已知字樣）。③**與提案之差異**：提案稱「兩個 opencode 同一毫秒級先後 spawn」——實測同行程相鄰放行已隔約 70～100 ms（一次 `tasklist`）；問題在 70～100 ms 遠小於 opencode 啟動時對資料庫之競爭窗口（約 1 秒）。預設值 1500 與提案相同，但依據為量測推論（見 `sgud/rule/rulebook_spawngate.md` R-SPAWNGATE-4）。本機未能重現回報之 `database is locked` 字樣：只重現了冷資料庫（新資料夾、首次啟動建表）併發啟動時首個實例以離開碼 1 失敗（訊息為建表 SQL 之 `Failed query`，不含該字樣），故②之辨識對該形狀不作用。

**1.0.78（Gitea #92，專案方使用端建議；OpenCode Go 型錄漂移對齊。該批次內建 providers 曾增為 38 條〔+1，新增 `ocgo:` 條目〕，該條已於 2026-11-10 因上游下架移除而回到 37 條，見第 71 條〔2026-11-13 新增 Hydrogen 條目後現為 38 條，見第 73 條〕；`oc:`／`zen:` 條目與既有 8 條 `ocgo:` 之內容與順序不變，對外 API 不變）**：
66. ①**曾新增內建條目 `ocgo:opencode-go/crouton-alpha-free`**（限時免費之 stealth 推理模型；本機金絲雀 2026-11-07，opencode 1.19.5，簡答、推理、read、寫檔被擋皆通過）：**該條已於 2026-11-10 因上游下架移除**（官方 Go 型錄、官方 Go 頁〈Usage limits〉表與 `/zen/v1/models` 皆已無此 id），見第 71 條；指名此 id 者的行為見第 71 條。②`providers.mjs` 檔頭【OpenCode Go】段：Go 型錄漂移紀錄（2026-11-07 匿名型錄 30 個；新增 `hy4` 與上述限時免費模型，下架 `mimo-v2.5`／`mimo-v2.5-pro`）、未收清單、官方月額表（標明未實測、依官方表、抄錄日期 2026-11-07）、用量端點限制；`goQuotaGate.mjs`／`opencodeGoUsage.mjs` 檔頭註明「用量端點只回整把金鑰之三視窗百分比、無逐模型分項，`quotaGate` 以單一百分比擋該把金鑰之全部 `ocgo:` 條目」（**不改行為**）。③診斷段「免費額度」敘述依提出端實測（2026-11-07）改為**逐模型計**（非整個免費層共用一池；單一模型見 `FreeUsageLimitError` 只代表該模型當日用盡，其他免費條目仍可能可用），不改程式行為。④免費池核對：目錄 8 個 `oc:opencode/*` 皆仍在清單，但 `opencode models opencode --refresh` 另列 3 個目錄未收之免費模型（其一為上述已於 2026-11-10 下架者；另二為 `opencode/iceman-free`、`opencode/inkling-2-small-free`），未收、列待辦。內建條目當時 37 → 38（「量級感受」更新），2026-11-10 起回到 37（第 71 條）。
67. ①**`quotaGate` 擴及訂閱類條目（`claude` 無金鑰者、`codex`、`antigravity`），預設開啟**（Gitea #93，使用端建議）：遞補層選到該條目、呼叫轉接器前先看**額度帳**（`store.quota`，`now < until` 即略過、不查不派），再以三家既有讀者（`getQuotaClaude`／`getQuotaCodex`／`getQuotaAntigravity`，唯讀、不耗額度）查用量，**任一視窗 `usedPercent ≥ 95` 即略過、不派**——事件 `quota-skip`（新增 **`source`** 欄：`'usage-api'`／`'ledger'`／`'limit-text'`）、`tried[].outcome: 'quota-skip'`（亦帶 `source`）、合成失敗結果 `errorType: 'quota'`、`failureKind: 'no-credit'`、`error` 以 `QUOTA_COOLDOWN:` 開頭、`attempts: 0`；此前這三類條目撞額度時走「失敗 → `cooldownMs` 降鏈尾 → 之後每輪再試一次」，額度滿期間每輪每席都先空試一次（Claude 數秒、codex／agy 可達逾時）。**升版後的行為變化**：訂閱額度 ≥95%（任一視窗）時，這些條目**不再被嘗試**，遞補鏈直接往後；額度恢復（重置時刻已過，或用量降回門檻以下）後自動恢復派工。讀者失敗、未授權（如 Claude 權杖逾 8 小時未刷新）、欄位缺漏、逾時一律**不擋**（fail-open，另發 `quota-gate-error` 事件）。**預設只作用於 `exe` 為 `claude`／`codex`／`agy`（或未給 `exe`）之條目**——假 CLI 與包裝腳本不被預設查詢（它們用的未必是本機登入的那個帳號）；明給 `quotaGate: true` 或物件則不論 `exe`。帶金鑰之 `claude`（API 計費）、有 `keys` 之 `codex`／`antigravity` 不適用，行為不變。**關閉方式**：`quotaGate: false`（`dispatchAiFallback`／`createAiCaller` 頂層，或單一條目的 `quotaGate: false`），三處（查用量、讀帳、寫帳）全關；只想調門檻用 `claudeMax`／`codexMax`／`antigravityMax`（`false` 關閉該家）或 `windowMax`。②**重置時刻入帳**：判定 blocked 且被擋視窗之 `resetAt` 皆可解析時，寫入 `store.quota[<家族>]`（`{ until, at, source, windows }`；`until` 為被擋視窗重置時刻之最晚者，**上限現在＋8 天**，逾者截斷），之後的呼叫（含**下一個行程**，經既有 `store` 持久化；`store` 無效時退回行程內記憶體）在 `now < until` 時**不再查詢**，過期才重查；讀帳時以現行門檻重判帳內視窗（視窗帶 `scope`，只重判適用於該條目 model 者）：調高門檻、或帳內只有他 model 之視窗（如 Fable 條目寫的帳之於 sonnet 條目）時，該條目略過此帳、改查讀者，帳不刪、待到期清除。`claude` 條目失敗結果命中 Claude Code 官方額度字樣（`You've hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)`，以括號內 IANA 時區解析）、或呼叫端注入之 `quotaUntilOf(r)` 回傳時刻，以 `entry:<id>` 入帳（事件 `source: 'limit-text'`）；`codex`／`antigravity` 之額度字樣本套件未見過、**不內建**。③`createAiEventLogger` 對額度帳命中（`quota-skip` 且 `source: 'ledger'`）寫一行 WARN「額度帳：<id> 至 <until> 略過」，每行程每條目（同一重置時刻）一次。④**限制**：`agy -p "/usage"` 較慢（實測 10～60 秒），首次呼叫（及之後每 5 分鐘快取到期時）可能多等該查詢；帳在重置前不每次重查，期間若升級方案、補充額度或換訂閱帳號，依第 70 條之節流判準定期重探後自動作廢（不想等以 `forgetQuota` 清除或 `quotaGate: false`）；Go 金鑰因付費模型用量達門檻而整把略過、連 Unlimited 免費期條目一併略過之行為**不變**（缺乏「達門檻時免費期模型仍可呼叫」之實證，見 `goQuotaGate.mjs` 檔頭）。**Go 條目既有判定、快取與事件逐案不變**（視窗判定與快取抽至共用件 `quotaJudge.mjs`），僅 `quota-skip` 事件與 `tried` 項多一個 `source: 'usage-api'`。

**1.0.80（Gitea #94，使用端建議；`dispatchAntigravity` 提示詞可改走 stdin，解除命令列 30000 字元上限。對外 API 僅新增選項 `promptVia` 與結果欄 `raw`，≤ 30000 字元之既有呼叫行為不變）**：
68. ①**新增選項 `promptVia`（`'argv'`／`'stdin'`／`'auto'`，預設 `'auto'`）**：`'argv'` 為舊行為（`--print <prompt>`，超過 30000 字元回 `prompt too long`、errorType `params`、attempts 0，含訊息字面皆不變）；`'stdin'` 以 `--input-format stream-json --output-format stream-json`（不帶 `--print`）自 stdin 送**一行** NDJSON `{"event":"user","message":{"role":"user","content":<prompt>}}`（`JSON.stringify` 保證單行，含換行與引號之 prompt 不破壞單行），不受命令列長度上限與引號轉義膨脹約束（本機 agy 1.5.2 實測 37504 與 36060 字元成交）；`'auto'` 為不超過 30000 字元走 argv、超過走 stdin。②**預設取 `'auto'` 而非 `'stdin'` 之理由**：本套件不安裝亦不鎖定各機 agy 版本，預設 `'stdin'` 會令所有現行呼叫改走新路徑——舊版 agy 上原本可用者變成錯誤、`extraArgs` 自帶 `--output-format` 者變成衝突、輸出由純文字改為 NDJSON 解析；`'auto'` 令不超過上限之呼叫零變更。要全面改走 stdin（連帶消除含大量引號而長度未過上限者的轉義膨脹 `ENAMETOOLONG`）者明給 `promptVia: 'stdin'`（直接呼叫轉接器之 opt，或 provider 條目之欄位；後者經 `dispatchAiFallback` 原樣轉傳，已有測試）。③**stdin 路徑之判成敗只看 `result` 事件**（agy 輸出為 NDJSON：`init`、`step_update`…、末行 `result`）：取最後一個 `result` 事件——`status` 為 `SUCCESS` → `ok: true`、`stdout` 為 `result.response`（純回覆文字，`validate`／`nonempty`／JSON 解析對它判定，`validate` 在改寫之後才判）、原始 NDJSON 放結果之新欄位 `raw`；`status` 不為 `SUCCESS`（如 `ERROR`）→ `ok: false`、errorType `exec`；**無 `result` 事件一律 `ok: false`**（errorType `exec`，`error` 含 `no result event` 與 stderr 尾段）——agy 對不認得之輸入事件只在 stderr 印 warning、stdout 只留 `init`、**離開碼為 0**，故不得以離開碼 0 或 stdout 非空判成功。此失敗是在 execCli 回報成功之後才判定，**不受 `maxRetries` 重試**。④**stdin 路徑下 `extraArgs` 不得含 `--output-format`、`--input-format`、`--print`／`-p`／`--prompt`、`-i`／`--prompt-interactive`**（含 `=值` 與單橫線寫法）：一律回 `params` 錯誤、不 spawn（不依賴 agy 對重複旗標的 last-wins 行為，該行為未實測）；argv 路徑之 `extraArgs` 不受影響。⑤**agy 最低版本 1.1.15**（`agy changelog` 載明 1.1.15 起有 `--input-format stream-json`；**輸入訊息形狀僅在 1.5.2 實測**，1.1.15～1.5.1 未驗證）：stdin 路徑 spawn 前先以 `agy --version`（約 0.15 秒）探測並快取已確認支援者，低於門檻直接回 `params` 錯誤（`error` 寫明 `needs agy >= 1.1.15`、`run [agy update]`，attempts 0、不送出 prompt）；探測不確定（`--version` 失敗或解析不出版本號）時放行，若 agy 回「flags provided but not defined: -input-format」則 `error` 改寫為同樣的升級指引（errorType `params`）。⑥**升版後的行為變化**：≤ 30000 字元之呼叫逐位元不變；> 30000 字元者此前整個被擋（`params`、attempts 0，遞補層整組跳過），現在真的派給 agy（耗額度、耗時）——**依賴「超長必失敗」而讓遞補鏈略過 agy 的呼叫端，升版後該條目會被實際嘗試**，不要的明給 `promptVia: 'argv'`。⑦stdin 路徑之 `usage` 等 agy 自帶資訊留在 `raw`（不放結果之 `usage` 欄：該欄在遞補層與工作流中以 API 類形狀被消費）。`quotaGate`、`--effort` 與 slug 檔位之既有規則在兩條路徑相同。

**1.0.81（Gitea #110，使用端建議；CLI 失敗時把原因帶回、opencode 日誌對時擷取、成功結果帶 `finish`／`outputChars`。**含行為變更**：CLI 類失敗結果之 `error` 文字改變，見下）**：
69. ①**非零離開碼、訊號結束與逾時的失敗結果，`error` 文字帶 stderr 尾段，並新增 `errorDetail`**（四家 CLI 轉接器皆然，由共用的 `runExecCli` 統一補）：`error` 由 `Exit code 1` 改為 `Exit code 1: <stderr 最後約 300 字元>`（`Signal: SIGTERM`、`TIMEOUT after 300s` 同理；`TIMEOUT` 與 `Exit code` 開頭不變，尾段內換行折為單一空白、去 ANSI 色碼）；結果另帶 `errorDetail: { exitCode, stderrTail, stdoutTail? }`（`exitCode` 為數字或 `null`〔逾時被強殺等〕；`stderrTail`／`stdoutTail` 為遮蔽後之最後至多 300 字元，保留換行；`stdoutTail` 僅 stdout 非空時才有）。尾段取子進程**真正的尾端**（本層以回調擷取每次嘗試最後 4096 字元；`stderr` 欄位仍是 execCli 原樣：失敗時只留前 1000 字元、逾時前 500 字元，長輸出之錯誤行常在末端）。**stderr 為空且為 `Exit code N` 時，`error` 文字退用 stdout 尾段**——`claude -p` 把失敗訊息（如 `API Error: Connection refused …`、`Credit balance is too low`）印在 stdout、stderr 為空（2026-11-08 本機實查）；逾時與訊號結束不退用。`spawn`／`params`／`validation`／`incomplete`／`aborted` 與成功結果不加；agy／opencode 轉接器自組之 `error`（如 `Exit code 1 | agy stream-json: …`）文字不變，仍附 `errorDetail`。**遮罩**：不另寫一份，全部交 wsemi 之 `maskDiagText`（本次注入之金鑰、網址帳密、`password`／`token`／`secret`／`authorization`／`api-key` 鍵值對、`Bearer` 憑證），並以 `opt.patterns` 宣告本套件之金鑰樣式（`sk-ant-`〔沿用 `redactText.mjs` 之樣式單一來源〕、`sk-`／`oc_sk_`／`AIza`／`ghp_`／JWT；`dspec〈診斷輸出與遮罩〉` D1），一律以 `***` 取代；`errorDetail` 與 `error` 文字皆已遮；結果之 `stdout`／`stderr` 欄位維持既有行為（不新增遮罩）。已知限制：`maskDiagText` 以子字串比對鍵名，輸出中的 `PWD=…`、`"PWD":"…"` 會被當密碼值遮成 `***`（寧可多遮）；agy 參數錯誤時第一行為錯誤、其後接整份 Usage，尾段落在 Usage 末端（轉接器自身固定旗標不會觸發，僅 `extraArgs` 誤給時發生）。②**`dispatchOpencode` 失敗（exec 或逾時）時對時擷取 opencode 日誌之上游原因**：讀 `<XDG_DATA_HOME 或 ~/.local/share>/opencode/log/opencode.log` 檔尾（至多 2 MiB，只在失敗時讀一次），取**失敗時刻前後各 60 秒內**（失敗耗時超過 60 秒者，下界延至該次嘗試起點）`providerID`／`modelID` 與 `-m` 相符之 `level=ERROR` 行的 `error.error`（多筆時優先 `agent` 非 `title` 者、其次時戳最晚者），遮蔽並折為單行（至多 300 字元）後附入 `errorDetail.upstream`，並把簡短分類放進 `error` 文字：`Exit code 1 [overloaded]: <stderr 尾段>`（分類取方括號詞如 `[overloaded]`、`[prefill_cap_refused]`，或已知字樣如 `Free usage limit`、`Model access is disabled`、`Invalid API key`；無法分類則 `error` 不加方括號）。找不到相符行、檔案不存在或不可讀、`model` 無 `provider/` 前綴者一律略過（欄位缺、`error` 文字同無日誌時），不影響成敗、不拋錯。新增選項 `opencodeLog`（`String` 覆寫日誌檔路徑；`false` 關閉；預設依平台推得，`opt.env.XDG_DATA_HOME` 優先於 `process.env`；找不到 `opencode.log` 時退用同資料夾最新之 `*.log`）。③**成功結果新增 `finish` 與 `outputChars`**：`outputChars` 為 `stdout` 字元數；`finish` 為終止原因簡值（`stop`／`length`／其他原值／`unknown`）——CLI 類僅 `dispatchOpencode` 開 `detectTruncation` 時取得最後一步之終止原因，其餘 CLI 恆為 `unknown`（輸出格式不揭露）；REST 類由 `finishReason` 換算（`end_turn`／`completed` 等為 `stop`，`max_tokens` 為 `length`，缺值 `unknown`），由 `dispatchAi`（與經它的 `dispatchAiFallback`）補，**直呼 `dispatchApi*` 轉接器者不帶這兩欄**。既有截斷偵測不變：`incomplete` 失敗結果（含 `truncated`、`finishReason`、`tokens`）不加 `finish`／`outputChars`、不加 `errorDetail`。④**既有分類與配額判定不變**：`errorType` 於補原因之前已決定；`getErrorType`、`dispatchAiFallback` 之整組跳過判定（`error` 含 `ENOENT`）、`claude` 額度字樣入帳（`error`／`stderr`／`stdout` 串接判讀）對 `error` 一律只看原始部分（`Exit code N`／`TIMEOUT after Ns`，不含尾段）；`failureKind` 判讀之 `stdout`／`stderr` 欄位不變。**升版後的行為變化**：①依 `error === 'Exit code 1'` 字面比對者請改比對 `errorDetail.exitCode` 或 `error` 前綴（原始部分＝`error` 開頭至第一個 ` [`／`: ` 之前，如 `Exit code 1`、`TIMEOUT after 300s`、`Signal: SIGTERM`）；②自給之 `coolDetect`／`quotaUntilOf` 收到完整結果，其字樣判讀請讀 `stderr`／`stdout` 欄位而非 `error`（`error` 現含尾段）；③`onStdout`／`onStderr`／`onTrace` 現由本層包一層後再呼叫自給回調（內容與時機不變，非函數者視同未給），`onTrace` 恆被啟用故 `execCli` 會多發 `data` 事件（成本可忽略）；④`health` 之 `lastError` 等由 `error` 文字衍生之字樣隨之帶原因（本套件不維護該帳，由調度層取用）。

**1.0.82（Gitea #116，使用端建議；額度帳記帳號識別、帳號改變即作廢、長視窗定期重探、明示清帳 `forgetQuota`。**含行為變更**：換訂閱帳號後，舊帳不再擋到原重置時刻，見下）**：
70. ①**入帳時記帳號識別 `account`**：讀者回應之 `email`（其次 `account.email`、字串 `account`、`accountId`）去空白、轉小寫後取 sha256 前 16 碼十六進位，無則 `null`——**帳內不存 email 本文**，事件與日誌亦只帶其前 8 碼；`store.quota[<鍵>] = { until, at, source, windows?, account, rechecked?, family? }`（`rechecked`＝最近一次以讀者重探之時刻，成功或失敗皆記；`family` 僅 `entry:<id>` 帳有，供 `forgetQuota` 依家族清除）。三家（`claude`、`codex`、`antigravity`）一致處理；`entry:<id>`（CLI 文字入帳）只知 CLI 之回覆、不查讀者，`account` 為 `null`。②**讀帳命中後，依節流判準到期才以讀者重探**（沿用家族快取、並行共用）：**有 `account` 之帳每 `accountCheckMs`（預設 30 分鐘）一次；無 `account` 而 `until − now > 6 小時` 之長視窗帳（舊格式帳、CLI 文字入帳）每 `recheckEveryMs`（預設 6 小時）一次；短視窗（≤ 6 小時）且無 `account` 者不重探**；起算點為 `rechecked`（無則 `at`），持久化於帳、跨行程有效，故不會每次派工（或每個新行程）都打讀者。重探結果：登入帳號與入帳時不同 → **作廢**（`reason: 'account-changed'`）；對本條目之適用視窗已有明確證據低於門檻（有效 `percent` 且門檻啟用、不擋）→ **作廢**（`'recheck-below'`）；其餘維持（只更新 `rechecked`）。作廢後同一次判定直接沿用已取得之讀者結果走「查用量」，新帳號未達門檻即照常派工、達門檻則以新帳號重新入帳。③**讀者失敗不作廢、維持帳**（逾時、拋錯、`ok: false`、取不到帳號、無可用視窗：失敗不擋亦不解擋），失敗亦記 `rechecked`（下一個間隔才再試，免對壞掉之讀者每次派工都打）。④**舊格式帳可讀**（無 `account`、`rechecked`、`family`）：維持舊行為（不比對帳號），只靠 ②之定期重探。⑤**新增事件 `quota-ledger-void`**（帶 `providerId`、`key`、`reason`、`until`、`source`、`accountFrom`／`accountTo`〔前 8 碼或 `null`〕，先於該次之 `quota-skip` 或 `try`）；`createAiEventLogger` 寫一行 WARN「額度帳：<id> 之帳因登入帳號改變（舊 → 新）而作廢，改查用量讀者」或「…之帳經重探確認用量已低於門檻而作廢…」。既有 `quota-skip` 之訊息字面不變。⑥**新增匯出 `forgetQuota(state, familyKey)`**（`WDispatchAi.forgetQuota`）：換帳號後不想等 ②時，明示清除該家族之額度帳（`'claude'`／`'codex'`／`'antigravity'` 涵蓋該家族全部帳含 `claude@<雜湊>`、`antigravity:<群組>` 與帶 `family` 之 `entry:<id>`；其他字串只清該精確鍵；`'*'` 清全部）；不動游標與冷卻；第一個參數可為 state 物件或 store（`createFileStore` 之回傳）；`state` 非物件、`familyKey` 非空字串以外者**同步 throw Error（先於任何副作用）**，參數有效但清不掉（state 凍結、store 讀寫失敗）時不 throw、如實回傳實際清除之鍵（通常為 `[]`）；回傳被清除之鍵陣列。套件無命令列入口，使用端以一行呼叫之。**升版後的行為變化**：①使用端換訂閱帳號後，帳於**最長 `accountCheckMs`（預設 30 分鐘）**內自動作廢（舊格式帳無 `account`，最長 6 小時；帳在升版後下一次入帳才帶 `account`）；②有額度帳期間，每家族**每 30 分鐘至多多一次**讀者查詢（`antigravity` 之 `agy -p "/usage"` 實測約 10 秒，計入當次判定耗時與 `budgetMs`）；③可由 `quotaGate.accountCheckMs`／`recheckEveryMs` 調整間隔，`quotaGate: false` 全關。已知限制：偵測延遲上限為間隔本身；讀者取不到帳號（如 agy 日誌無 email）時無從比對，只靠用量證據；`entry:<id>` 帳無帳號識別，換帳號後最長 6 小時（或以 `forgetQuota` 清除）。

**1.0.85（上游下架對齊，2026-11-10；`ocgo:` 條目與官方 Go 型錄不一致，連網守門 `test/api-providersOpencodeGo.test.mjs` 紅燈。**含條目移除**：指名該 id 者見下）**：
71. ①**移除內建條目 `ocgo:opencode-go/crouton-alpha-free`**（第 66 條 2026-11-07 所增）：2026-11-10 匿名 GET 官方 Go 型錄 `https://opencode.ai/inference/go/v1/models`（30 個）、`/zen/v1/models`（84 個）與官方 Go 頁〈Usage limits〉表皆已無此 id，亦無可判定之改名後繼者（名稱無對應，不以名稱推測）；依帳本 R-OCGO-1⑩（免費期模型會下架），目錄與官方型錄一致為準，自目錄移除。內建 providers 38 → 37 條（其中 `ocgo:` 9 → 8 條，`oc:`／`zen:` 與其餘 `ocgo:` 之內容與順序不變，`oc:opencode/*` 本無同名條目、不受影響）。同日型錄新增 `longcat-2.5-free`（限時免費、Regions 須選 Global），未依 R-OCGO-1⑩ 做本機金絲雀，**未收**。②**升版後的行為變化**：`resolveProviders` 的 `pick` 指名 `ocgo:opencode-go/crouton-alpha-free` 者，該 id 列入 `missing`（不拋錯、附拼寫提示 `hints`）；`patch` 指名此 id 者靜默無作用；全取者遞補鏈少 1 條、未設 `OPENCODE_GO_KEYS` 者 `skipped` 少 1 筆（共 8 筆）；已以 `extraProviders` 自帶同名條目者不受影響（可否呼叫以上游為準，目前已不在型錄）。③`providers.mjs` 檔頭【OpenCode Go】段新增 2026-11-10 漂移紀錄（公開型錄 30 個＝已收 8＋未收 22）與 zen 免費池核對；`goQuotaGate.mjs` 檔頭 Unlimited 免費期模型清單同步。內建條目共 37 條。

**1.0.86（排程第 402 項，併 Gitea #130；冷卻／健康／預算之語意邊界與單一擁有者。**含破壞性變更（Breaking changes）**：持久 store 之冷卻紀錄格式改變、`budgetMs` 之 0／負／小數改為「已無時間」、被預算封頂之逾時不再記為條目故障，見下）**：
72. **Breaking changes**（升版前請逐條核對）：①**`store` 之 `cooling[id]` 由時間戳數字改為 `{ at, n, reason }`**；舊數字讀入視為 `{ at, n: 1, reason: 'timeout' }`（資料遷移），**但修前版本讀到新格式會當過期而刪除**——共用同一份持久 store（如 `createFileStore` 之同一檔）之所有使用者（含知識管線之健康層與免費池）須**同一次升版**，混用即互相覆寫。②**`budgetMs` 為「執行期之剩餘時間」（`castBudgetMs`，主控裁示 D11 甲）**：`dispatchAiFallback` 之 `budgetMs`、`createAiCaller` 之 `callAI` 逐次 `budgetMs`、工作流扣除 `prompt` 等待後之值——有限數或數字字串有效，**≤0 為已無時間（不送出、回 `budget exhausted`）**、小數向下取整（0～1 毫秒為 0）；`+Infinity`、未給、非數值為不限。修前 0、負、小數皆被當「不限」（剩 0 秒仍照跑整條鏈）、`+Infinity` 得 1.797e308。**設定值**（`createAiCaller` 之建構 `budgetMs`）非正整數仍視為未給（不限）。工作流之扣除後預算不再夾至 ≥1。③**封頂逾時 `budget-cut`**：嘗試以逾時結束（含驗證等待逾時），且整鏈預算確已用盡（剩餘 < `minAttemptMs`）、該次逾時由遞補層期限決定（轉接器標記；非呼叫端自給之 `spawnGate.deadlineAt` **嚴格早於**遞補層期限所致〔兩者取較早者，見⑨〕、同一嘗試內先前之重試未以足額逾時）、差額（條目逾時 − 實給逾時）≥ `minAttemptMs` 者，`tried` 記 `outcome: 'budget-cut'`（保留 `error`、`errorType`、`durationMs`，另帶 `appliedTimeoutMs`、`entryTimeoutMs`）、發事件 `budget-cut`、**不寫冷卻、不發 `skip-group`／`group-exhausted`、不計連敗**，最終回 `{ error: 'budget exhausted', errorType: 'budget' }`（修前為 `timeout`、冷卻、組盡）。例外：被封頂者為本次第一個實際嘗試時以 `reason: 'budget'` 降序一個固定視窗（不動 n）。差額 < `minAttemptMs` 者照條目自己之逾時處置。④**`cooled` 事件每次呼叫每條目至多一則**（修前同一條目多把金鑰各 429 時各發一則），`cooldownMs` 為本次有效視窗，另帶 `n`、`reason`，以及布林 `renewed`（排程第 421 項：寫入前該條目已在有效視窗內＝視窗內之重申〔只更新 `at`，`n` 與 `reason` 不變〕為 `true`，新建或視窗外之新觸發為 `false`；僅條目層事件，`scope: 'key'` 之金鑰冷卻無此欄，整組沒額度之事件於冷卻紀錄寫不進時同 `n` 不帶此欄；既有欄位不變，`onEvent` 若以嚴格相等比對整個事件物件者須納入此新欄）。⑤**期限約束一切重試**：有 `budgetMs` 時，`maxRetries` 之重試（CLI 四家與 REST 四家）與 opencode 之暫時性錯誤重試每次之逾時以剩餘預算封頂、「剩餘 − 退避 < `minAttemptMs`」即不再重試（修前不看期限：預算 1500 之呼叫實測牆鐘 3327 毫秒、3 次請求）；CLI 無驗證路徑之重試改由本套件逐次呼叫（不改 wsemi），條目 `onTrace` 所見之事件序列同 `execCli` 自身之重試（`attempt` n 累計、`retry`、單一 `done`）。⑥**視窗內之冷卻觸發只更新 `at`**（所有寫者一律如此）。⑦`createFileStore` 改為同一行程同一檔案共用一個狀態物件（`get` 恆回同一物件；檔案於行程外被改動或刪除時下一次 `get` 重讀並就地換掉內容），並行之呼叫不再各持舊快照整份寫回。⑧提前返回（`budget-out`、`budget-cut`、兩處中止）之結果亦帶已累積之 `quotaExhausted`；每把金鑰先判期限再做額度閘（剩餘不足即 `budget-out`，不等候用量查詢），額度閘之等候以剩餘預算為上限。⑨**呼叫端自給之 `spawnGate.deadlineAt` 與遞補層期限（`budgetMs` 換算）兩者皆有效時取較早者**（排程第 417 項，主控裁示甲；修前呼叫端之值優先〔Gitea #67〕，其值較晚時守門等待可越過 `budgetMs`、放行後首次 spawn 沿用先前算出之逾時）：守門等待不超過「取早後之期限 − `minAttemptMs`」，放行後該次 spawn 之逾時以取早後之剩餘封頂；只給呼叫端之值而遞補層無期限者照用呼叫端之值；呼叫端之值非法（非正數、非數字）視為未給，不再遮蔽遞補層之有效期限；第③點 `budget-cut` 之標記依取早後之來源（呼叫端之值嚴格早於遞補層期限所致者不算封頂，被遞補層期限切短者〔含兩者相等〕算）。`minAttemptMs`、`shouldStop` 之優先序不變（`spawnGate` 物件優先）。期限來源只有 `spawnGate.deadlineAt` 與遞補層經 `spawnGateHints` 傳入者；封頂值與標記取自同一次讀取（呼叫端物件為動態 getter 時不致分叉），暫時性重試輪（含守門未運作時）之標記亦依取早後之來源。
    **新增（預設不改變行為）**：`cooldownGrowth`（≥1，預設 1）、`cooldownMaxMs`（預設 24 小時）——條目於冷卻視窗外再觸發時 n+1，有效視窗＝`min(cooldownMs × cooldownGrowth^(n−1), cooldownMaxMs)`（整組沒額度 `reason: 'quota'` 與鏈首封頂 `reason: 'budget'` 恆為 `cooldownMs`、不動 n）；讀到過期不刪（保留 n），久未觸發者（`現在 − at ≥ 有效視窗 + cooldownMaxMs`）與畸形紀錄清除，成交刪紀錄。每小時一輪之呼叫端如要 #130 之效果，設 `cooldownGrowth: 4`、`cooldownMaxMs: 14400000`。`coolAfterFails`（正整數，預設 0 不計）——組盡（實際送出之嘗試數 > 0、型別不全為 `params`、非整組沒額度）即於 store 之 `failStreak[id] = { k, at }` 累計（跨行程），達門檻以 `reason: 'streak'` 冷卻（事件另帶 `streak`、`errorType`、`keys`、`attempted`），觸發後不歸零、成交歸零。`envDown`（`async () => Boolean`，如本機斷網）——整鏈皆敗且有實際嘗試時詢問一次（上限 5 秒，**不以剩餘預算封頂**：環境歸因屬整鏈結束後之記帳，而斷網時條目常等滿逾時、整鏈結束時剩餘預算 ≈ 0，封頂則呼叫端之真實探測來不及回覆即視同「通」），為真則本次之 n 與連敗遞增不落定（以減去本次增量還原，已被他呼叫刪除之紀錄不復活）、結果帶 `envDown: true`；工作流 `callAiWithFallback` 之回傳亦帶出（為 `true` 時才有此鍵），上層不必另問。連敗不依時間過期。三入口（`dispatchAiFallback`、`createAiCaller` 建構、`dispatchAiWkf` 之 `defaults`／`callOpt`）皆可給。**新增匯出**：`castBudgetMs(v)`、`coolEntry(stateOrStore, id, { cooldownMs, reason, cooldownGrowth, cooldownMaxMs, now })`（回傳 `{ at, n, reason, cooldownMs, until, renewed }`，`renewed` 同 `cooled` 事件：寫入前已在有效視窗內為 `true`〔視窗內之重申〕，新建或視窗外為 `false`；寫不進回 `null`）、`coolingOf(stateOrStore, id, opt?)`、`streakOf(stateOrStore, id)`（供呼叫端以同一規則寫讀；參數無效同步 throw）。`OUTCOME_TEXT` 增 `budget-cut: '預算封頂'`。金鑰層冷卻 `keyCooling` 不變（固定視窗）。

**1.0.92（Gitea #137，使用端建議；內建目錄新增 Gemini 4 Hydrogen 之 agy 條目；併排程第 438 項：`timeoutMs` 之判定與 wsemi 1.9.59 之 `execCli` 一致。**含行為變更**：`timeoutMs` 超過計時器上限 2147483647 者，改為用預設 300000）**：
73. ①**新增內建條目 `agy:gemini-4-hydrogen-high`**（經 agy 呼叫 Gemini 4 Hydrogen，檔位 high；唯讀閘門與 `addDirs` 同 `agy:gemini-3.8-flash-high`），排在 `agy:gemini-3.8-flash-high` 之後、`agy:gemini-4-argon-high` 之前；**不取代也不刪除** `agy:gemini-3.8-flash-high`（下游以 id 引用）；不收 `-xhigh`（未實測，需要者以 `extraProviders` 自帶）。內建條目 37 → 38 條。額度於 agy 1.5.7 之 `/usage` 無 Hydrogen 專屬群組，額度閘依既有規則（`gemini-*`）歸「Gemini Models」，規則未改。使用端原以 `extraProviders` 自帶同 id 條目者，目錄收錄後刪除自帶條目即可（id 相同、不必改席位）。②**`timeoutMs` 之判定改為單一來源 `castTimerMs`，與 wsemi 1.9.59 起 `execCli` 之 `timeoutMs`（`iseint` 之計時器範圍）一致**：須為 1 至 2147483647 之整數（可為十進位數字字串）才採用，**其餘一律視為未給而用預設（轉接器與遞補層為全套件統一之 300000，不夾至上限、不報錯）**。適用入口（32 站點）：四家 CLI 轉接器、四家 REST 轉接器、`runExecCli`、`dispatchAiFallback`（共用與條目）、`createAiCaller`（建構與逐次）、`resolveCatalogue`／`timeoutPatch`（逐層）、`budgetFor`、工作流（`callAi`、`runFanout`、`runRolePipeline`）、額度查詢（`getQuotaClaude`／`Codex`／`Antigravity`、`fetchQuotaJson`）、額度閘之讀者逾時、`opencodeGoUsage`、`probeAnthropicKeys`、`filterOpencodeFree`、`checkAgyStdinSupport`（各自之預設不同）。**行為變更**（升版前請核對）：③`timeoutMs` 超過 2147483647 者，修前 CLI 類原樣交 `execCli`（1.9.59 起對其改用 `execCli` 自有預設 120000，故外層實際為 120 秒而本套件預設為 300 秒）、REST 類原值交 `setTimeout`（Node 視為 1 毫秒，立即 `TIMEOUT`），現一律用預設 300000；④`Infinity`（修前為 `1.797e308`）、`'0x10'`（修前為 16）、`new Number(5000)`（修前為 5000）現為無效、用預設；⑤`dispatchAntigravity` 之 `printTimeout` 推導不再封頂（`timeoutMs` 恆 ≤ 2147483647，推導值最大 `2147513s`，超過上限者改用預設而得 `330s`，修前為 `2147513s`）；⑥`budgetFor` 與 `resolveCatalogue` 之 `timeoutPatch` 同判定（無效層落到下一層、`budgetFor` 以 300000 計）；⑦`dispatchAiFallback` 之逾時改逐層判定（條目自帶 → 共用 `opt.timeoutMs` → 預設）：條目自帶之無效值（如 `2147483648`）不再遮蔽有效之共用值（修前條目之無效值覆蓋共用值而得預設）；⑧**其餘毫秒設定同判定**（當時之 `castPintOr`，第 138 條起併入 `castIntOr`：其內部由 `ispint` 通過後 `cint` 改為 `iseint`，1 至 `Number.MAX_SAFE_INTEGER` 之整數或其十進位數字字串才採用）：`minAttemptMs`、`cooldownMs`、`cooldownMaxMs`、`retryDelayMs`、`transientRetry.fastMs`、`budgetMs` 之建構值、`coolAfterFails`、`maxBodyBytes` 之 `Infinity`（修前為 `1.797e308`，如 `minAttemptMs: Infinity` 使整輪回 `budget exhausted`）、`'0x10'`（修前為 16）、包裝物件現為無效、用預設；交計時器之 `transientRetry.delayMs` 另依計時器上限判定（超過 2147483647 者用預設 2000，修前交 wsemi `delay` 而被改用 10 毫秒）；⑨由期限導出之逾時向下取整（呼叫端自給之小數 `deadlineAt`，修前使 `execCli` 收到小數而改用 120000）；⑩額度閘之**讀者逾時**（`quotaGate` 之 `timeoutMs`、`antigravityTimeoutMs`）改與讀者同判定（整數；小數修前被閘門採用而讀者改用自己之預設），`cacheMs` 等快取間隔仍允許小數。**不在本批**：次數類之 `maxRetries`（`isp0int`＋`cint`，`Infinity` 仍轉為極大有限數）等，見帳本 `rulebook_timeout.md` 規則 5。有效值（1 至 2147483647 之整數及其數字字串）之行為不變。

**1.0.95（Gitea #156，使用端回報；opencode 免費池用盡／免費層 429 時 `opencode run` 不結束，修前每次嘗試空等至 `timeoutMs`。**含行為變更**：`dispatchOpencode` 預設補日誌旗標、新失敗分類）**：

74. ①**`dispatchOpencode` 讀到主要請求之免費池用盡或免費層 429 錯誤列即樹狀終止子行程，數秒內回失敗**（新選項 `stopOnLimit`，預設 `true`）：呼叫端未給任何 `--print-logs` 形式之旗標時，本轉接器補 `--print-logs --log-level ERROR`（已給 `--log-level` 者只補 `--print-logs`；已給 `--print-logs`／`--print-logs=…`／`--no-print-logs` 者一律不補），置於固定旗標之後、`extraArgs` 之前，令 opencode 把 ERROR 級日誌列印到本行程之 stderr；逐行監看（跨區塊之行於收到換行時才判；以頂層 key=value 解析，引號內文字不當欄位），**主要請求**（`agent` 非 `title`——標題用小模型之附帶請求同時段常見同字樣，其失敗不代表主要請求失敗；`mode` 欄存在時須為 `primary`）、`providerID=opencode` 之錯誤列含 `Free usage limit reached`，或 `modelID` 以 `-free` 結尾且含 `Rate limit exceeded`（按量模型之 429 opencode 是否同樣不結束無實例，不判）即終止（Windows `taskkill /F /T`，`windowsHide`；其他平台以 `ps -A -o pid=,ppid=` 列舉後由深至淺 `SIGKILL`，`ps` 不可用時只終止根），等終止完成後回傳；子行程於終止前自行以 0 結束者亦回失敗（不等 `validate`）。**結果**：免費池用盡 → `ok: false`、`errorType: 'quota'`、`failureKind: 'no-credit'`；429 → `errorType` 依既有判定（`'exec'`）、`failureKind: 'rate-limit'`；兩者皆帶 `failureDetail`（遮蔽後之原因）與 `errorDetail.upstream`，`error` 為 `Exit code 1 [Free usage limit]: …`／`Exit code 1 [rate limit]: …`（POSIX 為 `Signal: SIGKILL [...]`），**該次不重試**（`maxRetries` 不再跑、`database is locked` 之暫時性重試不觸發）。呼叫端判定「因額度而未完成」：`r.ok === false && r.errorType === 'quota'`，不必讀 stderr、不必自行終止。觀察回調 `onTrace` 另收事件 `limit-stop { kind, pid }`（先於終止）。訂閱 `opencode-go` 之 429 與免費池字樣其錯誤列不判（無實例，照舊以逾時或其自身之結束回報）；訂閱到頂見第 75 條。②**`dispatchAiFallback`**：條目回 `errorType: 'quota'`（免費池用盡無 `limitScope`，與金鑰無關；訂閱到頂帶 `limitScope: 'key'` 且條目有金鑰者例外，見第 75 條）時，內建冷卻觸發新增 `reason: 'quota'`（固定視窗 `cooldownMs`，不動 n；先於 `coolDetect` 與逾時字樣；`cooldownMs > 0` 且明給 id 時），並**整組跳過、改派下一條目**（不試組內其他金鑰）；不計持久連敗；不判為封頂逾時 `budget-cut`；不標 `quotaExhausted`（仍專指組內每一把皆經確認沒額度）。429 走既有 `rate-limit` 冷卻。`quota-skip`、`quotaGate` 語意不變。③**對既有結果欄之影響**（stderr 多了 ERROR 級日誌列；本機實測成功呼叫之 stderr 不變，只有 session 標頭）：`stderr` 欄位失敗時可含 ERROR 列；子行程自行失敗且最後輸出為 ERROR 列者，`error` 尾段與 `errorDetail.stderrTail` 會是該列（內容更具體，非分類依據）；**`errorDetail.upstream` 改由本次 stderr 之 ERROR 列取，不再讀日誌檔**——opencode 帶 `--print-logs` 時不把本行程之列寫入日誌檔（本機實測：同一匿名成功呼叫，帶旗標者 `opencode.log` 增 0 位元組、不帶者增 17490 位元組），讀檔只會取到他行程者（修前並行時亦可能誤取）；擇一規則不變（非 `title` 優先、其次最後一筆、`provider/model` 相符）；`opencodeLog` 只管讀檔，此時不作用。其餘失敗之 `errorType`／`failureKind` 判定不變。④`maxRetries > 0` 時 `dispatchOpencode` 之非驗證失敗重試改由本套件逐次呼叫（同第 72 條⑤之接管，才能在判中時停止）；無期限（未經 `budgetMs`）時逐項比照修前之 `execCli` 內部重試：先用完 `maxRetries` 才做 `database is locked` 之暫時性重試、暫時性重試輪之失敗不再一般重試、間隔公式與逾時相同、不重新守門、`onTrace` 所見事件序列相同（有無 `validate` 兩路皆然，以測試比對）；`maxRetries` 為 `execCli` 不接受之值（`Infinity`、`'0x10'` 等）者不接管、照舊不重試；暫時性錯誤之判定不看 stderr 之日誌列（同修前，日誌原在日誌檔）。**升版後的行為變化**：①命令列多了 `--print-logs --log-level ERROR`（嚴格比對子行程參數者須納入）；②呼叫端自給 `--log-level DEBUG` 等而未給 `--print-logs` 者，該層級之日誌由日誌檔改印到 stderr；③依 `errorType === 'timeout'` 判定免費池用盡者請改用 `errorType === 'quota'`；④`stopOnLimit: false` 不補旗標、不監看、上游原因照舊讀日誌檔，與修前逐位元相同。
75. ①**訂閱（`opencode-go`）到頂時 `dispatchOpencode` 亦即時終止並回額度類失敗**（Gitea #158，使用端以真實 opencode 1.19.5 實測：週視窗打到 100% 後 `run` 同樣不結束、不重試、不再輸出，原以 `errorType: 'timeout'` 等滿 `timeoutMs` 才回報，與一般逾時無從分辨）：主要請求（`agent` 非 `title`、`mode` 存在時須為 `primary`、`level=ERROR`）之錯誤列 `providerID=opencode-go` 且原因含 `OpenCode Go usage limit reached`（如 `… (weekly, resets in 5h 3m). To keep going now, turn on Extra Usage or upgrade to Go Plus at …`）即終止，結果同免費池用盡之形狀（`errorType: 'quota'`、`failureKind: 'no-credit'`、`failureDetail`、`errorDetail.upstream`，`error` 之分類詞為 `[Go usage limit]`；`r.ok === false && r.errorType === 'quota'` 之契約不變），**另帶四欄**：`limitScope: 'key'`（額度綁該金鑰所屬之訂閱，免費池用盡無此欄）、`limitWindow`（括號內之視窗名，小寫，如 `'weekly'`）、`limitResetsInMs`（`resets in 5h 3m` 之毫秒數）、`limitUntil`（判中時刻加重置所餘之 ISO 字串，精度為分鐘級）——字樣內解析不到者不帶對應欄，判定不依賴解析；**不以視窗名為判準**（5 小時、月視窗到頂之字樣無實例）；`opencode-go` 之 429 與免費池字樣、`providerID=opencode` 出現訂閱字樣者仍不判。診斷文字（`failureDetail`、`errorDetail`、`error` 尾段、`limitWindow`）內之 opencode Console 工作區代號（`wrk_` 後接 8 碼以上英數，錯誤文字之網址必帶）遮蔽為 `***`（此樣式為各 CLI 轉接器之診斷文字共用，故其他 CLI 之診斷文字內形如 `wrk_<8 碼以上英數>` 之詞亦會被遮；結果之 `stderr` 欄與遞補層 `tried[].stderr`／失敗事件之 `stderr` 為子行程原始輸出之前段，不經遮蔽，同既有）。②**`dispatchAiFallback`**：條目回 `errorType: 'quota'`＋`limitScope: 'key'` 且條目有金鑰（並給了 `provider`——金鑰只在 key 與 provider 皆有效時才注入）者，改走既有「該把沒額度 → 換組內下一把」路徑（事件 `next-key`；不整組跳過、不單獨寫條目冷卻、不經 `coolDetect`；即使 `error` 因樹狀終止失敗而以 `TIMEOUT` 開頭亦然），組內每一把皆到頂（或本次呼叫內已被 `quotaGate` 略過）才同既有整組沒額度（`group-exhausted`〔`by: 'all-keys'`〕帶 `quotaExhausted: true`、`cooldownMs > 0` 且明給 id 時以 `reason: 'quota'` 寫條目冷卻、最終 `error` 為 `QUOTA_EXHAUSTED: …`）；免費池用盡（無 `limitScope`）與無金鑰條目維持第 74 條之整組跳過。跨呼叫之略過仍由 `quotaGate`（預設開，查用量端點，到頂之同一秒即回 `limited`；但有 `cacheMs` 快取〔預設 60 秒〕且查詢失敗一律不擋，故中途到頂後快取期內仍可能再派該把一次）負責；不做額度帳（`store.quota`）入帳與金鑰層級之跨條目共享略過（見 sgud 狀態之待辦）。**升版後的行為變化**：訂閱到頂者 `errorType` 由 `'timeout'` 改為 `'quota'`（讀到錯誤列即回傳，原等滿 `timeoutMs`），結果多四欄；以 `errorType === 'timeout'` 判讀此情形之呼叫端須改判 `'quota'`；有多把金鑰之 Go 條目於中途到頂時由「改派下一條目」改為「先換組內下一把」；`stopOnLimit: false` 同修前。

**1.0.102（上游下架對齊，2026-11-18；`oc:` 免費條目與 `opencode models` 不一致，連網守門 `test/api-providersOpencodeFree.test.mjs` 紅燈。**含條目移除**：指名該 id 者見下）**：
76. ①**移除內建條目 `oc:opencode/glm-5.3-flash-free`**（第 37 條 2026-10-18 所增）：2026-11-18 `opencode models opencode --refresh`（opencode 1.19.5）列 11 個，已無此 id（`filterOpencodeFree(providers, { refresh: true })` 回 `removed` 恰此 1 條，其餘 7 個 `oc:opencode/*` 皆仍在清單內）；依條目欄位（匿名、`--variant high`、唯讀鎖）呼叫 2 次皆 3.0～5.2 秒即回離開碼 1 之 `UnknownError`「Unexpected server error」，直呼 `opencode run -m opencode/glm-5.3-flash-free` 亦同——「已自 CLI 清單消失」與「依條目呼叫數秒內即回 `UnknownError`」兩條件同時滿足（同 `providers.mjs` 檔頭先例），依帳本 R-OCFREE-1／R-OCFREE-2 自目錄移除。內建 providers 38 → 37 條（`oc:opencode/*` 由 8 → 7 條；其餘條目內容與順序不變；付費 Go 路徑之同名 `ocgo:opencode-go/glm-5.3-flash` 為不同供應商，不受影響）。②**升版後的行為變化**：`resolveProviders` 的 `pick` 指名 `oc:opencode/glm-5.3-flash-free` 者，該 id 列入 `missing`（不拋錯、附拼寫提示 `hints`）；`patch` 指名此 id 者靜默無作用；全取者遞補鏈少 1 條（此條無 `envVar`，故 `providers.length` 不論 `.env` 內容皆少 1）；已以 `extraProviders` 自帶同名條目者不受影響（可否呼叫以上游為準，目前已不在清單）；下游若自備免費名單（如評比工具之預設免費模型清單），請同步剔除。③`providers.mjs` 檔頭新增 2026-11-18 漂移紀錄。內建條目共 37 條。

**1.0.105（wsemi 1.9.69 之下游配合；金鑰型 opt 收嚴。**含行為變更**：`key`／`keys` 給了而無效即拒絕）**：
77. ①**金鑰型 opt「給了而無效」即以 `params` 拒絕，不再靜默改走另一種計費**（金鑰屬影響計費之 opt）：修前 `key`／`keys` 給了非字串（數字、物件、陣列、`String` 包裝物件、已撤銷之 `Proxy` 等）而濾後無有效字串時，視同未給——`claude` 條目起一個不帶 `ANTHROPIC_API_KEY` 之子進程（改走登入態／訂閱，或繼承之環境值），REST 條目送出不帶認證標頭之請求；現改為**該條目回 `errorType: 'params'`、`attempts: 0`，不起子進程、不送請求**（`dispatchAiFallback` 對該條目整組跳過、續試下一組；用量查詢亦不起）。判定：`key`——`undefined`、`null`、`''` 視為未給（登入態／預設認證），非空原始字串有效，其餘為給了而無效；`keys`——`undefined`、`null`、`[]` 視為未給，陣列內之 `''`、`null`、`undefined` 元素略過，**含有效字串者無效元素照舊略過（混合不拒絕）**，**非陣列之定義值（含字串 `'sk-…'`、`''`）、不可讀之陣列、含「非空且非原始字串」之元素而濾後無有效字串者**為給了而無效。適用 `dispatchClaude`、`dispatchOpencode`、`dispatchApiOpenaiCompat`／`Responses`／`Anthropic`／`TypesafeSystemone` 之 `key` 與 `dispatchAiFallback` 條目之 `keys`／`key`（`codex`、`antigravity` 無金鑰概念，不受影響；有 `keys` 時各把金鑰覆寫 `opt.key`，故不判 `opt.key`）；錯誤訊息只寫型別與個數，不回顯值。**依賴「給了無效金鑰即沿用登入態」者請改為不給該欄**（缺環境變數時傳 `undefined`／`null`／`''` 或 `[]` 皆仍為未給）。②**呼叫端給之物件／陣列不可讀（已撤銷之 `Proxy`、`Symbol.toStringTag` 或 `ownKeys` 陷阱拋錯）之偵測改為本套件內部之可讀性探針**，不再借 wsemi 判斷函數（`isobj`、`isarr` 等）對敵意輸入拋錯來成立防線——wsemi 1.9.69 起判斷函數對任何輸入皆不拋錯而回 `false`，修前依賴其拋錯之站點（`env`／`headers`／`body`／`questions`／`config`／providers 條目與陣列／`spec.fallback`／工作流規格／`store.get()` 之回傳狀態等）於 1.9.69 下把不可讀之輸入當成「非物件」而放行或靜默略過（含 1 案實際 reject）；現一律以 `params` 回報（`store.get()` 回傳不可讀者本次以全新狀態執行且不回寫；函數型之已撤銷 `Proxy` 亦視為不可讀）；同步函數 `resolveProviders`／`resolveCatalogue`／`createAiCaller` 之不可讀 `env`／`pick`／`exes`／`patch`／`catalogue`／`providers` 等**同步 throw** `<名稱> is not readable: …`（修前亦 throw；1.9.69 下曾靜默改用 `process.env`、全取），`filterOpencodeFree` 之不可讀 `env` 回 `params`；以上不可讀之輸入皆不再被當成「非物件／未給」而放行（失敗通道與 wsemi 1.9.68 以前相同；`filterOpencodeFree` 原為 `other`、改為更明確之 `params`）。**`keys` 陣列元素數上限 10000**（超過視為給了而無效）。③`opencode` 之 `extraArgs` 內 `String` 包裝物件旗標視同非字串元素略過（`--print-logs`／`--log-level` 之判定與 `getCliArgs` 一致）；`prompt`／`task` 為 `String` 包裝物件者照舊取其原始字串（轉型取文字，不改）。

**1.0.108（Poolside laguna 條目下架，2026-11-21；含條目移除：`oc:poolside/poolside/laguna-s-2.1`、`poolside:laguna-s-2.1`）**：
78. ①**移除內建條目 `oc:poolside/poolside/laguna-s-2.1` 與 `poolside:laguna-s-2.1`**（poolside 兩條目之全部）：2026-11-21 以 `.env` 之 `POOLSIDE_KEYS` 兩把金鑰直呼 `https://inference.poolside.ai/v1`，`GET /models` 仍列 `poolside/laguna-xs-2.1`、`poolside/laguna-s-2.1`，但 `POST /chat/completions` 以 `poolside/laguna-s-2.1`（最小請求與條目原樣之 body 皆試，兩把金鑰皆然）一律 HTTP 400「`Model version qvml0p9 is deactivated. It needs to be activated before running predictions`」，`poolside/laguna-xs-2.1` 亦 HTTP 400「`Model version wdlvmme is deactivated…`」；使用端於 2026-11-01 已記同一現象，故至遲 11 月初起即停用；Poolside 無公開停用公告而轉售管道仍列此模型，可能為該帳號層之停用——不論何者，以現有金鑰兩條目必失敗，全取遞補時每輪白耗兩格，依使用者指示自目錄移除（前例：2026-09-22 之 `zen:laguna-s-2.1-free`、2026-11-10 之 `crouton-alpha-free`；「`/models` 清單仍列」不等於可用，判可用須以實際 `POST /chat/completions` 為準）。內建 providers 37 → 35 條（`oc:` 群組少 1 條、REST 群組少 1 條；其餘條目之 `id`、內容與順序不變，群組順序為 `oc`→`ocgo`→`agy`→`claude`→`codex`→`typesafe`→`zen`→`agnes`→`claude-api`→`anthropic`）。②**升版後的行為變化**：`resolveProviders` 的 `pick` 指名此兩 id 者列入 `missing`（不拋錯、附拼寫提示 `hints`），`patch` 指名者靜默無作用；全取者遞補鏈少 2 條（兩條原皆帶 `envVar: 'POOLSIDE_KEYS'`：原先缺該變數者列於 `skipped`、有該變數者進鏈，現皆不再出現）；`POOLSIDE_KEYS` 已無內建條目使用（`.env` 內有無該變數皆無影響，使用端 `.env` 不必改）；已以 `extraProviders` 或自行合併自帶 Poolside 條目者不受影響，`readEnvFile`／`resolveProviders`／`splitKeys` 仍接受自訂條目之任意 `envVar`（含 `POOLSIDE_KEYS`）。下游若自備名單或文件列有此兩 id（如評比工具之預設名單、`dispatch-opencode` 技能之條目表），請同步剔除。③`providers.mjs` 檔頭新增 2026-11-21 漂移紀錄；本文以 laguna 為例之處（`id` 命名規則之「同一模型經不同路徑」、`resolveProviders` 之 `pick` 打錯字範例）改用仍存在之條目；「量級感受」改為 35 條（未設 `OPENCODE_GO_KEYS` 者 27 條）。內建條目共 35 條。

**1.0.109（排程第 553、448③、388②、454、446、422、345 項。**含行為變更**：影響安全或計費之純量 opt 給了而無效即拒絕〔含 `dispatchOpencode` 之 `provider`／`useStoredAuth`、四家 CLI 與 `resolveProviders` 之 `env`／`exes`〕、次數類參數判定收嚴、守門兩來源取嚴、ask 被拒結束改標 `denied`）**：
79. ①**影響安全或計費之純量 opt「給了而無效」即以 `params` 拒絕，不再退回較寬或官方之預設**（dspec 安全相關 opt 為 K3 之例外；承第 77 條對 `key`／`keys` 之作法，判定單一來源 `readSafeOpt.mjs`）：`dispatchCodex` 之 `sandbox`（修前退回 `workspace-write`）、`dispatchClaude`／`dispatchAntigravity` 之 `skipPermissions`（修前非布林退回 `true`，即關掉權限閘門）、`dispatchAntigravity` 之 `addDirs`（修前非陣列退回 `[cwd]`，放寬可視範圍）、`dispatchApiAnthropic`／`dispatchApiTypesafeSystemone` 之 `baseURL`（修前退回官方端點，金鑰改送官方；`dispatchApiOpenaiCompat`／`Responses` 之 `baseURL` 本就必填而拒絕）、`probeAnthropicKey(s)` 與 `opencodeGoUsage` 之 `baseURL`（同形）、四家 CLI 之 `exe`（修前退回 PATH 上之預設執行檔）與 `cwd`（修前由 `execCli` 退回 `process.cwd()`，在別的目錄動手）、`getQuotaClaude`／`getQuotaCodex` 之 `env`（修前不可讀或非物件即改用 `process.env`，查了預設帳號；`env` 為 `process.env` 本身者原樣使用）、額度讀者之 `homeDir`／`configDir`／`codexHome`（`getQuotaClaude`／`getQuotaCodex`，修前退回預設目錄而查預設帳號）與 `exe`（`getQuotaCodex`／`getQuotaAntigravity`／`filterOpencodeFree`）、`getQuotaAntigravity` 之 `cwd`、`dispatchCodex` 之 `cleanCodexRefs`（見第 80 條；破壞性開關，給了而非布林修前視同「開」）。**判定**：`undefined`、`null` 視為未給（用預設）；**`''` 視為給了而無效**（與金鑰型 opt 不同：金鑰常取自環境變數，空字串＝缺值而預設為登入態；本批各 opt 之空字串退回預設即悄悄改用預設值）；字串型須為原始非空字串（`String` 包裝物件、數字、物件、函數、已撤銷之 `Proxy` 皆無效）、`skipPermissions` 須為原始布林、`addDirs` 須為陣列（空陣列 `[]` 為合法＝不揭露任何目錄；含有效字串者無效元素照舊略過，非空元素全無效者拒絕）、`env` 須為可讀之一般物件。結果：`ok: false`、`errorType: 'params'`、`attempts: 0`，不起子進程、不送請求；訊息只寫參數名、期望之種類與 `typeof`，不回顯值（K9）；`dispatchAiFallback` 對該條目整組跳過、續試下一組。②併處：`probeAnthropicKeys` 之 `keys`／`opt` 不可讀或陣列 `length` 讀取拋錯，修前回空結果（靜默探測 0 把）或 reject，現回 `{ model, results: [], summary: { total: 0 }, error, errorType: 'params' }`（不 reject、不送請求）；`resolveProviders` 條目帶 `envVar` 而 `keys` 給了無效（字串、物件、數字、元素全無效）者，修前以環境變數之金鑰取代，現原樣通過並留待遞補層以 `params` 拒絕（未給＝`undefined`／`null`／`[]`／元素全空才依 `envVar` 展開）；`createAiCaller` 之 `callAI(prompt, o)` 之 `o` 不可讀（拋錯之 getter、已撤銷之 `Proxy`）修前被當成 `{}`（逐次之 `budgetMs`、`validate` 被靜默略過），現回 `params` 失敗結果（不 reject）；`makeArrayCoverageValidator` 之 `contentFields`／`maxLengths` 給了而不可讀即同步 throw（同 `indices`，不再靜默放寬）；`dispatchAiFallback` 之 `params` 失敗（不可讀之條目、`keys`／`key` 給了而無效、轉接器之安全相關 opt〔`exe`／`cwd`／`sandbox`／`skipPermissions`／`addDirs`／`baseURL`／`cleanCodexRefs`〕給了而無效，後者於發 `try` 前以 `readSafeOpt.checkSafeOpts` 判）**不再發 `try` 事件**（`onUsage`、`createUsageCounter` 於 `try` 入帳，修前此類未送出之嘗試亦入帳；失敗仍進 `tried` 與後續事件；其餘轉接器自身才得知之 `params` 檢核，如 `model` 缺漏，仍發生於 `try` 之後，結果帶 `attempts: 0` 可辨）。**依賴「給了無效值即退回預設」者請改為不給該欄**（傳 `undefined`／`null`）。**不在本條**：`dispatchOpencode` 之 `config` 非物件非字串、`agent` 給了無效（沿用既有設定、`build` 代理；文件載明之預設／常見值維持現狀）；`dispatchOpencode` 之 `provider`／`useStoredAuth` 與四家 CLI、`resolveProviders` 之 `env`／`exes` 另見第 85、86 條。
80. ①**`dispatchCodex` 帶 `--json` 時結果保留命令事件**（排程第 448 項③，比照 agy 之 `raw`）：`extraArgs` 含 `--json` 時 `stdout` 仍為 JSONL 事件流（不改，既有以 JSONL 為 `stdout` 之呼叫端不受影響），結果另帶 `raw`（該次呼叫累積之完整事件流文字；`execCli` 依 `maxRetries` 內部重試時含各次嘗試）與 `commands`（**最後一次嘗試**之各命令完成事件〔`item.completed` 之 `command_execution`；每遇 `thread.started` 重置〕：`id`、`command`、`exitCode`、`status`、`output`〔`aggregated_output`，即 Codex 實際收到之命令輸出，單筆上限 2 MiB，超過標 `outputTruncated`〕）；成功與失敗皆帶（失敗結果之 `stdout` 被裁到 500 字元，`raw` 不裁），事件流無任何已知事件者不帶。用途：審查回覆之引用與原文不符時，分辨「讀檔時內容已失真」或「模型引用錯」。②**`dispatchCodex` 派工結束後清除 Codex 新留下之 `refs/codex/*`**（排程第 388 項②；選項 `cleanCodexRefs`，預設開）：Codex 於目標 repo 留下之 `refs/codex/turn-diffs/checkpoints/*` 曾有指向不存在物件者，使該 repo 之 `git gc` 報 `fatal: bad object`、`failed to run repack`；2026-11-22 以 Codex 0.167.1 查證無關閉該檢查點之設定（`codex features list` 無旗標、執行檔字串無該 ref 前綴），故於收尾清除：派工前列出 `refs/codex/` 下既有 ref 為基準，結束後只刪新出現且前綴恰為 `refs/codex/` 者（含指向不存在物件之壞 ref，修前使 `git gc` 報 `bad object`；以 `git update-ref --stdin` 一次交易刪除、失敗退回逐一刪除），結果帶 `codexRefsRemoved`（有清除時）。最佳努力、`windowsHide`、列舉逾時 5 秒／刪除逾時 15 秒、子行程環境移除 `GIT_DIR`／`GIT_WORK_TREE`／`GIT_INDEX_FILE`；`cleanCodexRefs` 給了而非布林以 `params` 拒絕（不退回「開」）。已知限制：`extraArgs` 帶 `-C`／`--cd` 令 Codex 作用於他目錄者，清除之 repo 仍為 `cwd` 所在者。**升版後的行為變化**：每次 `dispatchCodex` 多兩次本機 `git for-each-ref`（`cwd` 非 repo 或無 git 時即略過），不需要者給 `cleanCodexRefs: false`。
81. **`dispatchOpencode` 對「`ask` 被自動拒絕而整個工作階段結束（離開碼仍為 0）」回專用之 `errorType: 'denied'`**，並提供 `continueLoopOnDeny` 選項（排程第 454 項；依技能 dispatch-opencode〈ask 被自動拒絕〉之判別法）：修前此情形多回 `ok: true`（回覆為空或不完整）或被 `validate: 'nonempty'` 擋下之 `validation`。判讀見 Options 表之 `continueLoopOnDeny` 列；失敗結果之 `error` 以 `PERMISSION_DENIED:` 開頭、帶 `failureDetail`、`deniedTool`、`deniedRule`，不帶 `finish`／`outputChars`；`parseOpencodeEvents` 之結果新增 `denied`。`dispatchAiFallback` 視 `denied` 為與金鑰無關（規則決定，換金鑰必然再被拒）而整組跳過、改派下一條目。`continueLoopOnDeny: true` 才把 `experimental.continue_loop_on_deny: true` 併入注入之 `config`（預設不開；唯讀條目不開，否則被鎖擋下之回覆變成看似成功而遞補鏈不換家；內建條目一律不帶）。**升版後的行為變化**：被拒結束者 `ok` 由 `true`（或 `validation`）改為 `false`／`denied`；`opencode` 預設輸出格式下僅「stdout 為空且 stderr 見簽章行」者改標（已有文字輸出者無從確認會話是否續跑，須開 `detectTruncation` 以事件流判讀）。
82. **次數類參數一律以 wsemi `iseint` 之 `count` 判定並用轉換值**（排程第 446 項；帳本 G17；判定：讀設定鍵走 wsemi `rd.int`、非設定鍵之純量走 `castIntOr`，第 138 條；`keepDays` 之無效值其後改為拒絕，亦見第 138 條）：有效＝0 至 4294967295 之整數或其十進位數字字串（`coolAfterFails`、`keepDays`、`minCandidates`、`maxLengths` 各欄、`topN`、驗證規則 `min:N` 另須 ≥ 1 或 ≥ 0 依參數），其餘（`Infinity`、`'0x10'`、小數、負數、超過 4294967295、包裝物件、布林）一律視為未給而用該參數之預設（K3）。站點：四家 REST 轉接器與 `runExecCli`（四家 CLI 經此入口）之 `maxRetries`、`dispatchAiFallback` 之 `coolAfterFails`、遞補層游標（`iseint` 之 `index`）與金鑰冷卻時間戳（`timestamp`）、`appliedTimeoutMs`（同 `timeoutMs` 判定）、`createUsageCounter` 之 `keepDays`、`makeArrayCoverageValidator` 之 `maxLengths`、`runFanout` 之 `minCandidates`、`parseIndexList` 之 `topN`（`min`／`max` 為 `iseint` 之安全整數）、`buildValidator` 之 `min:N`。**行為變更**：①`maxRetries: Infinity`（修前轉為 `1.797e308`，驗證路徑之重試迴圈近乎無限，`execCli` 自身對其用 0）與 `'0x1'`（修前為 1）、`4294967296` 以上者現視為未給＝不重試；②`minCandidates`／`topN`／`keepDays`／`maxLengths` 同形（`'0x3'` 修前為 3、`Infinity` 修前為 `1.797e308`）；③驗證規則 `min:N` 之 N 須為 count 範圍之整數，`min:1.5`、`min:-3`、`min:0x2` 等修前被 `cint` 轉為數值而照用，現視為規則本身無效（驗證失敗，同 `min:abc`）；④金鑰冷卻時間戳為 `Infinity` 者修前使該把金鑰永遠冷卻，現視為無效紀錄；⑤`keepDays: Infinity`（修前不修剪舊日）當時視為未給＝14 天（下次記帳起修剪 14 天前之日；第 138 條起建立時即拋錯）；`createUsageCounter` 之 `bump(key, n)` 之 `n` 同判定（無效視為 1；修前數字字串串接成 `'02'`、`Infinity` 寫檔變 `null`）。有效值之行為不變。
83. **守門之兩來源提示取嚴**（排程第 422 項；承第 417 項，帳本 R-COOL-5 第 5、6 點）：①呼叫端 `spawnGate.shouldStop` 與遞補層提示之中止判定改以「或」合併（修前呼叫端給了則遞補層之中止請求不能中止守門等待與暫時性重試）；②`minAttemptMs` 取兩來源有效值之較大者，判型統一為正整數（修前守門收正小數、暫時性重試之預算判斷要求正整數否則 20000，且物件之無效值遮蔽提示之有效值）；③有期限（`deadlineAt`）時守門之探針逾時不超過「期限 − `minAttemptMs` − 現在」（期限已到者探針僅給最短逾時；因期限被縮短而逾時者不算探針故障〔不冷卻、不警告〕，以 `fail-open` 放行）、排互斥鎖之等待亦受同一截止約束（到點即 `fail-open` 放行，`trace` 之 `fail-open` 事件 `reason` 為 `'lock-timeout'`／`'deadline'`）；無期限或假時鐘（注入 `now`）者不變。**行為變更**：`minAttemptMs` 之小數（如 1500.5）修前於守門被收下，現視為無效（用預設 20000）；大於 2147483647 者修前於守門用預設、現被收下（上限由「計時器」改為「安全整數」，與遞補層一致）。
84. 文件：本節各條之標題由「未發布」補上實際版號（以各 npm 版本之 README 對照；`test/unit-readmeVersions.test.mjs` 對仍寫「未發布」之標題加提示，見其檔頭）。
85. ①**`dispatchOpencode` 之計費路徑與權限相關 opt 比照「給了而無效即拒絕」**（排程第 553 項主控裁示②，帳本 R-SAFEOPT-1 規則 9；承第 79 條）：`provider` 給了而非原始非空字串（數字、布林、物件、陣列、`String` 包裝物件、已撤銷之 `Proxy` 等）**且 `key` 有效**時以 `params` 拒絕（修前 `provider` 無效即不注入 `OPENCODE_AUTH_CONTENT`，`key` 被悄悄捨棄而改用 `auth.json` 既有登入，計費路徑與所指定之金鑰不同）；`useStoredAuth` 給了而非原始布林（`'false'`、`0`、`1`、`''`、物件等）以 `params` 拒絕（修前視為 `true`，沿用 `auth.json` 之登入）。結果同第 79 條（`ok: false`、`errorType: 'params'`、`attempts: 0`、不起子進程、訊息不回顯值）；`dispatchAiFallback` 於發 `try` 之前即判（條目有有效 `keys` 或 `key` 時才判 `provider`）。**維持現狀**：`provider` 未給（`undefined`／`null`）或 `''`、`provider` 無效而未給 `key`（不影響計費路徑）、`config`、`agent` 給了無效、`useStoredAuth` 為 `true`／`false`／未給。**依賴「`provider` 給了無效值仍沿用既有登入」或「`useStoredAuth` 給字串」者，請改為不給該欄或給布林**。
86. ②**四家 CLI 與 `resolveProviders`／`resolveCatalogue`／`createAiCaller` 之 `env`、`exes` 給了而非物件即拒絕**（排程第 553 項主控裁示②，帳本 R-SAFEOPT-1 規則 10；與第 79 條額度讀者之 `env` 同一判定 `readEnvOpt`）：`dispatchClaude`／`dispatchCodex`／`dispatchOpencode`／`dispatchAntigravity`（連同其共用之 `runExecCli` 與 `filterOpencodeFree`）之 `env` 給了而非物件（字串、數字、布林、陣列、`Map`、函數、`String` 包裝物件，含 `''`）以 `params` 拒絕（`attempts: 0`，於起任何子進程之前判——含 `dispatchCodex` 派工前之 git 基準列舉與 `dispatchAntigravity` 之 `--version` 探測；修前視為未給而令子行程繼承 `process.env`；`dispatchClaude` 之 `key` 模式亦同，訊息仍遮蔽 `key`）；可讀之物件以物化之淺層副本交子進程（只讀一次）。`resolveProviders`／`resolveCatalogue`（`createAiCaller` 建構時經之）之 `env`、`exes` 給了而非物件同步 throw（`env must be an object when given…`／`exes must be an object when given…`；本函數無 `params` 結果通道，同不可讀者之處置；修前 `env` 非物件改用 `process.env`（或 `resolveCatalogue` 之 `envFile`）、`exes` 非物件被略過）；`dispatchAiFallback` 對四家 CLI 條目之 `env` 於發 `try` 之前即判。**未給（`undefined`／`null`）、一般物件（含空物件）、`process.env` 本身照舊**。**不在本條**（維持現狀，待裁示）：`exes` 之各 kind 值為非字串、`env` 之各變數值為非字串、`resolveProviders` 之 `pick`／`patch`、`model`／`effort`／`outputTokenMax` 等一般計費項。**依賴「`env`／`exes` 給了非物件值被當成未給」者，請改為不給該欄**。

**1.0.110（排程第 553 項主控裁定之續。**含行為變更**：`env` 各變數值、`exes` 各 kind 值、`pick`／`patch`（含其內逐 id 之值）、`resolveCatalogue` 之 `catalogue` 給了而無效即拒絕；影響計費之 opt〔各家 `model`、agy `effort`、opencode `outputTokenMax` 與 `config`、Anthropic REST 之 `effort`／`fetch`、四個 REST 之 `body`、claude 之 `crossCheck`／`fetch`〕給了而無效即拒絕）**：
87. ①**`env` 各變數之值、`exes` 各 kind 之值、`resolveProviders`／`resolveCatalogue` 之 `pick`／`patch` 給了而無效即拒絕**（帳本 R-SAFEOPT-1 規則 11；承第 86 條，判定與其同源 `readSafeOpt.mjs`）：**`env` 之變數值須為字串**（`dispatchClaude`／`dispatchCodex`／`dispatchOpencode`／`dispatchAntigravity`、`runExecCli`、`filterOpencodeFree` 與額度讀者）——值為 `null`、數字、布林、物件、陣列、`String` 包裝物件、函數、`Symbol`、`BigInt` 者以 `params` 拒絕（`attempts: 0`，起任何子進程之前；實測 Node `spawn` 會把它們轉成字面字串 `'null'`／`'123'`／`'true'`／`'[object Object]'`，`Symbol` 則拋 `TypeError`；訊息只寫不合規之個數與首個之 `typeof`，不寫值與變數名）；**值為 `undefined` 合法、不變**（wsemi `execCli` 載明「`undefined` 代表移除該變數」、可遮蔽繼承值；實測子行程不收到該變數，與「未給該變數＝繼承 `process.env`」不同，故不是「視同未給」），空字串為合法之字串值。**`exes` 之 kind 值須為非空字串**（`resolveProviders`／`resolveCatalogue`／`createAiCaller` 建構）——`''`、數字、布林、物件等同步 throw（`exes values must be non-empty strings when given…`；修前被略過而令條目之 `exe` 維持未給、子行程用 PATH 上之預設執行檔），`undefined`／`null` 為未給該 kind（照舊）；`exes` 物化一次（getter 只讀一次，檢查之值即注入之值）。**`resolveProviders` 之 `env`**：資料屬性之值須為字串（`undefined` 為缺值），被取用之變數（含 getter 回傳者）亦須為字串，值為 `null`／數字等同步 throw（修前 `String()` 轉成金鑰、`null` 被當缺值而悄悄停用條目）。**`pick` 給了而非陣列**（字串、數字、布林、物件、函數等，含 `''`）同步 throw（修前視同未給而**全取、含付費條目**；`pick: 'claude:sonnet'` 即全取）；**`patch` 給了而非物件**（字串、數字、陣列、`Map` 等）同步 throw（修前整份略過）；空陣列 `pick`、未給（`undefined`／`null`）、一般物件 `patch` 照舊。`dispatchAiFallback` 對四家 CLI 條目之 `env` 資料屬性之值於發 `try` 之前即判（getter 不執行，由轉接器物化時判）。**`patch` 內逐 id 之值給了而非一般物件**（字串、數字、布林、陣列、`Map`、函數、包裝物件、`Symbol`、`BigInt`、`''`）同步 throw（`patch values must be objects when given (N invalid, first got <typeof>)…`，與 `patch` 非物件同一判定 `readPatchOpt`，訊息不含 id 與值；修前被略過而丟掉覆寫之欄位如 `model`）；`undefined`／`null` 為未給該 id，未列之 id 照舊；`patch` 物化一次（getter 只讀一次，檢查之值即套用之值）。**`resolveCatalogue`／`createAiCaller` 之 `catalogue` 給了而非陣列**（字串、數字、物件等，含 `''`）同步 throw（`catalogue must be an array when given…`；修前改用含付費條目之內建目錄）；未給（`undefined`／`null`）才用內建目錄，空陣列為合法之空目錄（只用 `extraProviders`）；`mergeCatalogue` 單獨呼叫之行為不變（非陣列用內建目錄）。**依賴「`env` 值為 `null`／數字被轉成字串」、「`exes` 值為空字串被略過」、「`pick` 為字串而全取」、「`patch` 為字串而略過」者，請改為不給該欄或給有效值**。
88. ②**影響計費之 opt 給了而無效即以 `params` 拒絕，不再悄悄改用 CLI 預設模型、預設檔位、預設輸出上限或預設 `max_tokens`**（dspec〈輸入參數之檢測機制〉§11「影響下單數量或金額之 opt 視同安全相關 opt」；帳本 R-SAFEOPT-1 規則 11；盤點見 `sgud/state/state_tdai2.md`）：①**`model`**（`dispatchClaude`／`dispatchCodex`／`dispatchOpencode`／`dispatchAntigravity`，與 `dispatchApiTypesafeSystemone`）給了而非原始非空字串（數字、物件等）→ `params`（修前整段 `--model`／`-m` 旗標悄悄不出現而改用 CLI 預設模型、Typesafe 改用 `jev-latest`）；未給（`undefined`／`null`）與 `''`（文件載明之預設）照舊不帶旗標；其餘三個 REST 轉接器之 `model` 本為必填、本就拒絕。②**`dispatchAntigravity.effort`** 同上（修前改用 agy 預設檔位）。③**`dispatchOpencode.outputTokenMax`** 給了而非正整數（數字或數字字串；`0`、負數、小數、`''`、`Infinity`、布林、物件等）→ `params`（修前悄悄改用呼叫端環境之值或預設 128000）；未給照舊。④**`dispatchApiAnthropic.effort`** 給了而不在 `low`／`medium`／`high`／`xhigh`／`max` 內 → `params`（修前不送而由 API 依模型決定檔位）；未給與 `''` 照舊不送。⑤**四個 REST 轉接器之 `body`** 給了而非一般物件（字串、數字、布林、陣列、`Map`、函數等）→ `params`（修前被略過而用預設 `max_tokens`／伺服器預設輸出上限）；未給照舊。⑥**`dispatchApiAnthropic.fetch`** 與 **`dispatchClaude.fetch`**（交叉確認）給了而非函數 → `params`（修前改走全域 `fetch` 而發出真實請求）；**`dispatchClaude.crossCheck`** 給了而非布林（`0`、`''`、`'false'` 等）→ `params`（修前視為 `true` 而多發一則交叉確認請求）。皆於起子進程／送請求之前判，訊息不回顯值；`dispatchAiFallback` 對各條目於發 `try` 之前以同一判定（`checkSafeOpts`）拒絕。**⑦**`dispatchOpencode.config`** 給了而非字串亦非一般物件（數字、布林、陣列、`Map`、函數、包裝物件等）→ `params`（`config must be a string or an object when given…`，不起子進程；修前被略過而沿用使用者既有設定，其內可載 model 與 provider 之預設，計費路徑隨之改變）；未給（`undefined`／`null`）、`''`、字串（含非 JSON 之字串，原樣注入）、一般物件（序列化為 JSON 注入）照舊；不可讀（已撤銷之 `Proxy` 等）者之訊息同前（`config is not JSON-serializable: …`）；`dispatchAiFallback` 於發 `try` 之前同源判定。**維持 K3 者**（不改變計費，給了無效視為未給）：`maxRetries`、`timeoutMs`、`retryDelayMs`、`agent`、`promptVia`、`printTimeout`、`stopOnLimit`、`detectTruncation`、`continueLoopOnDeny`、`acceptTruncated`、`system`、`headers`、`crossCheckModel`、`crossCheckBaseURL`、`extraArgs`、`spawnGate` 等。**依賴「`model` 無效即用預設模型」、「`config` 為數字或布林而沿用既有設定」者，請改為不給該欄或給有效值**。

**1.0.112（排程第 341、445 項（tdai3）。**含行為變更**：內建 agy 條目之工作區內寫入由放行落地改為被擋〔新選項 `readOnly`，內建 5 個 agy 條目皆自帶 `true`〕；另新增內建條目 `oc:opencode/hy4-flash-free`，條目數 35 → 36）**：
89. ①**新增內建條目 `oc:opencode/hy4-flash-free`**（排程第 341 項；匿名免費存取、防寫與 `--variant high` 同其餘 `oc:opencode/*` 條目，帳本 R-OCFREE-2）：2026-11-24 以 `opencode models opencode --refresh --verbose` 重新盤點，清單列 10 個免費模型（單價皆 0），目錄原有之 7 個 `oc:opencode/*` 皆仍在清單、單價仍為 0（無下架）；清單有列而目錄未收者 3 個（`hy4-flash-free`、`iceman-free`、`tidepool-alpha-free`；11-18 紀錄之 `inkling-2-small-free`、`longcat-2.5-free` 已不在清單）。**收 `hy4-flash-free`**（官方載明供應商零保留且不以資料訓練；CLI 目錄 release 2026-11-16、context 1048576、輸出 65536、檔位 none／high、可輸入圖片）：匿名 CLI 簡答 11.7s、推理題 8.8s 答對、read 工具 24.2s 正確、寫檔金絲雀 21.0s 被唯讀鎖擋下未落地、匿名 REST 回 429 `FreeUsageLimitError`（對照組 big-pickle 同，故無 `zen:` 版）、針在乾草堆 278235 與 950292 token（型錄上限之 90.6%）皆答對；置於 `deepseek-v4.1-flash-free` 之後、`flint-40b-free` 之前。**不收 `tidepool-alpha-free` 與 `iceman-free`**：官方〈Privacy〉載明二者「資料保留並用於改進模型」，本輪實測不對可能以資料訓練者送大量內容（僅送無害之固定短提示詞；tidepool 於得知此事前已做簡答、推理題、read、寫檔金絲雀四項，iceman 只做簡答），R-OCFREE-2② 之脈絡長度（及 iceman 之推理題、read、寫檔金絲雀）缺項，故不收；日後若收須殿後（置於 nemotron 兩條之後）並於條目註解標隱私。內建 providers 35 → 36 條（`oc:opencode/*` 7 → 8 條；全取者遞補鏈多一條，位於 deepseek 之後、flint 之前），其餘條目之 id、內容與順序零改動；`pick` 指名未收之 `oc:opencode/tidepool-alpha-free`、`oc:opencode/iceman-free` 者落入 `missing`。
90. ②**`dispatchAntigravity` 新增選項 `readOnly`（agy 真防寫），內建 5 個 agy 條目皆自帶 `readOnly: true`**（排程第 445 項；帳本 R-AGY-5；**行為變更**：以內建 agy 條目派工者，工作區內之寫入〔檔案工具與 shell 指令〕由修前之放行落地改為被擋）：agy 之 `skipPermissions: false` 只擋工作區外之寫入（官方〈Agent permissions〉頁：`write_file` 與工作區內 shell 指令預設為「Ask（工作區內自動允許）」；agy 1.5.7 本機實測工作區內寫入 Hydrogen、3.8、Argon 皆放行落地，1.5.12 重測 Hydrogen 同）。`readOnly: true` 加 `--settings '{"permissions":{"deny":["write_file(*)","command(*)"]}}'`（本次工作階段限定、不存檔）：agy 1.5.12 本機實測，經轉接器 Hydrogen、Argon、3.8 要求寫入工作區內檔皆被擋未落地、讀取照常；只 deny `write_file` 時模型改用 shell 繞過而落地，故兩條缺一不可；併 `skipPermissions: true` 仍被擋。預設 `false`（直接呼叫者行為同 1.0.110）；`extraArgs` 自帶 `--settings` 與 `readOnly: true` 並用以 `params` 拒絕；`readOnly` 給了而非布林以 `params` 拒絕（遞補層於發 `try` 事件前即判，帳本 R-SAFEOPT-1）；被擋時 agy 回 `ok: true` 與說明文字（非空，不同於「工作區外寫入被自動拒絕」之空輸出）。**依賴內建 agy 條目能寫入工作區者**：以 `patch` 覆寫 `{ readOnly: false, skipPermissions: true }`。細節與限制見「內建 CLI 條目之防寫機制對照」。

**1.0.114（排程第 625 項〔第 486 項之使用端；tdai4 與 tdai4b 兩輪合併，一次發布〕；wsemi 須 ≥1.9.73。**含行為變更**：全庫遮罩字樣由 `[REDACTED]` 統一為 `***`；診斷家族之金鑰樣式集收斂為一份並另遮內建憑證樣式；`dispatchClaude` 帶金鑰時與 `dispatchOpencode` 注入金鑰時，`onStdout`／`onStderr` 回調改以列為單位；三家 REST 之錯誤路徑、`dispatchOpencode` 之輸出、只給 `opt.env.ANTHROPIC_API_KEY` 之 `dispatchClaude` 輸出新增遮蔽）**：
91. ①**遮罩字樣統一為 `***`**（dspec〈診斷輸出與遮罩〉D1 單一實作；帳本 R-REDACT-1、R-REDACT-2）：修前本套件之機密值遮蔽（`redactText`、`redactApiKeyText`、`createStreamRedactor`、`opencodeGoUsage` 最後防線之自寫取代）字樣為 `[REDACTED]`，與 `failureDiag` 已用之 wsemi `maskDiagText`（`***`）並存；現全部經 `src/redactText.mjs`（單一入口）交 wsemi 之遮罩（`genDiagStreamMasker`，規則與 `maskDiagText` 同一套，另不截斷長度；`failureDiag` 之診斷尾段仍直接呼叫 `maskDiagText`，與診斷家族共用同一份金鑰樣式集），字樣一律 `***`。受影響之輸出（字串內之 `[REDACTED]` 改為 `***`）：`api-anthropic` 之 `error`／`stderr`／`stdout`／`failureDetail`／`apiErrorType` 與 `tried`、事件；三家 REST 之 fetch 例外訊息；`dispatchClaude` 帶 `key` 時之 `stdout`／`stderr`／`error`／`failureDetail`／`errorDetail` 與回調；額度查詢（`getQuotaClaude`／`getQuotaCodex` 之 HTTP 路徑與 `opencodeGoUsage`）之錯誤訊息；`probeAnthropicKey(s)` 之 `detail`／`apiErrorType`／`limits.*.reset`；`logAiOutcome`／`createAiEventLogger` 之日誌行。**依賴方檢查**：以字串比對 `[REDACTED]` 判定「已遮蔽」者須改比對 `***`（本套件自身之測試已同步）。診斷家族（見下條）之文字中，與金鑰相接而屬樣式字元集（如 `sk-ant-` 之 `[A-Za-z0-9_-]`）之字元併入同一個 `***`（例 `echo-<金鑰>-tail` 由 `echo-[REDACTED]-tail` 變為 `echo-***`；只會多遮、不會漏遮）；精確家族（成功之 `stdout`、`stdout` 回調）不套樣式，維持 `echo-***-tail`。
92. ②**診斷家族：金鑰樣式集收斂為一份，並另遮蔽 wsemi 內建憑證樣式**（修前診斷家族〔`redactApiKeyText`、`maskApiKeys`、串流 stderr〕只遮已知機密值與 `sk-ant-` 樣式，而 `failureDiag` 之診斷尾段另有 `sk-`／`oc_sk_`／`AIza`／`ghp_`／JWT／`wrk_` 樣式，兩組並存；現單一定義於 `redactText.mjs` 之 `DIAG_PATTERNS`，兩處共用同一個陣列）：診斷家族遮已知機密值＋`DIAG_PATTERNS`（`sk-ant-`、`sk-`／`oc_sk_`／`pk-`／`rk-` 後接 12 字元以上、`AIza`、`ghp_` 等 GitHub 權杖、JWT、`wrk_` 工作區代號）＋內建憑證樣式（網址帳密 `scheme://帳密@`、`password`／`token`／`secret`／`authorization`／`api-key` 鍵值對、`Bearer` 憑證）；作用於 `dispatchClaude`／`dispatchOpencode` 注入金鑰時之 `stderr`／`error`／失敗之 `stdout`／`failureDetail`、四家 REST 之錯誤路徑、`probeAnthropicKey(s)` 之文字欄位、日誌行。**多遮之誤遮風險**：樣式屬子字串規則，一般文字如 `pk_users_id_primary_key`（SQL 約束名，`pk_` 後接 12 字元以上）、`Bearer token required`（Bearer 後之詞）、`invalid token: JWT expired`（鍵值對）亦會被遮為 `***`。**成功之 `stdout`（模型輸出）仍只精確遮蔽本次金鑰**，不套任何樣式（合法內容可含 `password=…`、`sk-ant-api03-…` 範例字樣）；額度查詢（`fetchQuotaJson`）仍只遮蔽已登錄之機密值。機密值各變體（去頭尾空白、去 `Bearer` 前綴）皆遮蔽（fetch 送出前會去掉標頭值頭尾空白，伺服器回顯去空白者）；`redactText.mjs` 各入口對長度不足 6 之機密值（含變體）仍不遮蔽（`failureDiag` 之診斷尾段不設長度下限，同修前）。請求標頭之遮蔽集合（`secretHeaderValues`）新增已知非憑證標頭之排除：`Accept`、`Accept-Language`、`User-Agent`、`Referer`、`HTTP-Referer`、`X-Title`、`Origin`、`Host`、`Connection`、`Cache-Control`、`Content-Length`（連同原有之 `Content-Type`、`Accept-Encoding`）之值不再視為機密（修前其值若出現於 fetch 例外訊息會被遮）；其餘標頭一律視為機密。
93. ③**串流回調（`onStdout`／`onStderr`）以列為單位**（適用 `dispatchClaude` 帶金鑰時、`dispatchOpencode` 注入金鑰時，見第 95、96 條；修前 `dispatchClaude` 為逐塊即時，只保留可能為金鑰開頭之尾端，`dispatchOpencode` 回調為原樣）：收到換行才收到該列（含換行），結尾無換行之一段於子進程結束後補送（以非空字串呼叫）；跨塊或跨列之金鑰整段遮到。依賴逐塊即時落檔者（如 `stdout.log` 之即時 tail）：輸出延遲至該列結束，子進程輸出長時間不換行者（進度列）延遲至其下一個換行或結束（單列超過約 20000 字元者每約 16000 字元分段交出）；`maxRetries` 大於 0 時，前一次嘗試結尾無換行之一段延遲至下一次嘗試之第一個換行或結束（合併後之文字不變）；呼叫端行程若在子進程結束前被外力終止，最後未滿一列之文字不會落檔；子進程被逾時終止者，結束後照常補送。stdout 回調只遮蔽金鑰、stderr 回調另遮蔽 `DIAG_PATTERNS` 與內建憑證樣式（與結果欄位同規則）。**無金鑰可遮時回調原樣、行為不變**（`dispatchClaude` 未給 `key` 且 `opt.env` 無 `ANTHROPIC_API_KEY`〔1.0.118 起另須本行程環境無該變數，見第 99 條〕；`dispatchOpencode` 未注入金鑰且環境無 `OPENCODE_AUTH_CONTENT`）。
94. ④**三家 REST（`api-openai-compat`、`api-openai-responses`、`api-typesafe-systemone`）之錯誤路徑比照 `api-anthropic` 遮蔽金鑰**（排程第 625 項主控裁定；帳本 R-REDACT-3）：HTTP 錯誤本體（`stderr`）、HTTP 200 非 JSON 之診斷（`error` 含回應標頭值與 `stderr`）、HTTP 200 JSON 無可用欄位之 `stderr`、`tool_calls`／截斷／未完成／驗證失敗之 `stdout` 與 `stderr`、`INCOMPLETE_RESPONSE` 與截斷裁定之 `error`（含伺服器回傳之 status 與原因）、呼叫端 `validate` 之例外訊息、fetch 例外訊息、啟動前 params 錯誤之外來例外訊息（`body` 之 `toJSON`、標頭值之 `toString` 等）、`api-typesafe-systemone` 之 `modelResolved`，一律先遮蔽再截短；遮蔽對象為全部機密標頭值（`Authorization: Bearer <key>`、呼叫端自給之憑證類標頭）與 key 本身（伺服器常回顯去掉 `Bearer` 前綴之本體）。修前這些欄位原樣帶出，經 `dispatchAiFallback` 流入 `tried` 與事件。**不遮蔽**：成功之 `stdout`／`answers`（模型輸出；`validate` 亦收原文）、`usage`、`finishReason`（**1.0.118 起成功路徑亦遮蔽，見第 98 條**）。
95. ⑤**`dispatchOpencode` 遮蔽 `OPENCODE_AUTH_CONTENT` 所含之金鑰**（帳本 R-REDACT-2、R-REDACT-3）：本次子進程實際收到之 `OPENCODE_AUTH_CONTENT`（`key` 與 `provider` 皆給時本轉接器注入者、呼叫端以 `opt.env` 自給者，或 `opt.env` 未給而繼承自本行程環境者；`opt.env` 以 `undefined` 移除者不取）所含之金鑰（各層字串值，屬性名 `type` 之字串值與不足 6 字元者除外）與 `key` 本身，於結果之 `stdout`／`stderr`／`error`／`failureDetail`／`deniedRule`／`errorDetail` 與 `onStdout`／`onStderr` 回調一律遮蔽（成功之 `stdout` 只遮機密值本身，失敗之輸出另遮 `DIAG_PATTERNS` 與內建憑證樣式）；回調以列為單位（見第 93 條）。內部之事件流累積（`detectTruncation`）、免費池用盡／免費層 429 監看與 ask 被拒監看仍收原文，判定不受影響。修前結果與回調原樣帶出。**未涵蓋**：`OPENCODE_CONFIG_CONTENT` 內第三方 provider 之 `options.apiKey` 等；啟動前 params 錯誤（`env`、`config` 例外）之外來例外訊息。
96. ⑥**`dispatchClaude` 只給 `opt.env.ANTHROPIC_API_KEY`（不給 `opt.key`）時，結果與回調亦遮蔽該金鑰**（與給 `opt.key` 同一路徑；名稱不分大小寫，大小寫不同之多個名稱並存時全部之值皆遮蔽）：修前此用法（檔頭註明不建議）之 `stdout`／`stderr` 與回調原樣帶出，只有 `error`／`errorDetail` 遮蔽。**未涵蓋**：金鑰只繼承自本行程環境之 `ANTHROPIC_API_KEY`（`opt.key` 與 `opt.env` 皆未給）者（**1.0.118 起已涵蓋，見第 99 條**）。
97. ⑦**已知限制（發布說明用）**：①CLI 失敗結果之 `stdout`（500 字元）與 `stderr`（1000 字元）由 wsemi `execCli` 先截斷、本套件後遮蔽，金鑰恰被截在邊界時殘段（不屬任何金鑰樣式者）可能留在結果；②`validate` 函數收到未遮蔽之原始輸出；③三家 REST 之成功 `stdout`（模型輸出）不遮蔽，閘道若回顯金鑰會原樣帶出（**1.0.118 起已遮蔽，見第 98 條**）；④樣式遮蔽屬子字串規則（見第 92 條之誤遮例）。

**1.0.118（排程第 628 項〔t628；承 1.0.114 之 tdai4b 需裁示①②〕。**含破壞性變更（Breaking changes）**：三家 REST 與 `dispatchApiAnthropic` 之成功路徑〔`stdout`／`answers`／`usage`／`finishReason`〕遮蔽金鑰（呼叫端自給之非白名單標頭值之字樣於成功輸出亦被遮）；`dispatchClaude` 遮蔽繼承自本行程環境之 `ANTHROPIC_API_KEY`）**：
98. ①**Breaking changes：三家 REST（`api-openai-compat`、`api-openai-responses`、`api-typesafe-systemone`）之成功路徑亦精確遮蔽金鑰，比照 `api-anthropic`**（帳本 R-REDACT-3；第 94 條只涵蓋錯誤路徑）：遮蔽對象同錯誤路徑（全部機密標頭值與 key 本身，及其去頭尾空白、去 `Bearer` 前綴之變體）。成功之 `stdout`（含 `acceptTruncated` 放行之截斷成功）與 `api-typesafe-systemone` 之 `answers`（遞迴走訪：字串值、屬性名、陣列元素；`stdout` 由遮蔽後之 `answers` 序列化）只精確遮蔽本次機密值、不套樣式集（合法內容可含 `sk-ant-api03-…`、`password=…` 範例字樣）；取自伺服器回應之中介資料——`usage`（遞迴）、`finishReason`（先遮原值、正規化為小寫、再遮一次）——與 `modelResolved` 走診斷家族（另遮金鑰樣式集與內建憑證樣式）。機密值之 JSON 跳脫形亦遮蔽（金鑰含引號、反斜線、換行者，於伺服器回應之 JSON 文字或轉接器序列化之結果內已被跳脫，原值比對不到；此形本套件 1.0.118 起遮蔽；wsemi 1.9.82 起之遮罩器內建此形，本套件改交 wsemi、不再自行展開〔依賴下限 `wsemi ^1.9.82`；遮蔽結果不變〕；修前錯誤路徑之 `stderr` 亦漏）。`dispatchApiAnthropic` 之 `usage`／`finishReason` 同步（修前原樣透傳）。`validate` 仍收原文（它需要原文判斷）。**依賴方檢查**：①閘道若在回覆中回顯 `Authorization` 或金鑰本體（測試用之回聲伺服器、除錯用閘道等），修前自成功 `stdout`／`answers` 取得之回聲現為 `***`——以「成功回聲」驗證請求標頭者須改由伺服器端取得請求（本套件測試改讀假伺服器之取證通道 `lastRequest()`）；②**預設拒絕之副作用**：呼叫端以 `headers` 自給之非白名單標頭（白名單見第 92 條）之值，其字樣若出現於合法之模型輸出，現亦被遮為 `***`（如 `X-Env: production` 使輸出中之 `production` 變 `***`；錯誤路徑修前即如此、僅供診斷，成功路徑為新增）；值為 `undefined`／`null` 之標頭（送出時字串化為字面 `undefined`／`null`）不登錄，不受影響；`api-anthropic` 修前即如此；③結果之欄位集合與型別不變，`usage` 之數值與不含金鑰且不符診斷樣式（如 `token=…`、`pk_…` 後接 12 字元以上）之字串不變；僅超過 64 層之巢狀值（真實回應不可能）整段序列化後遮蔽為字串。
99. ②**Breaking changes：`dispatchClaude` 遮蔽繼承自本行程環境之 `ANTHROPIC_API_KEY`**（帳本 R-REDACT-3；與 `dispatchOpencode` 對 `OPENCODE_AUTH_CONTENT` 之處理對稱，第 96 條「未涵蓋」之項）：`opt.key` 未給、且 `opt.env` 未給或未含該名稱（不分大小寫）時，子進程自本行程環境繼承之 `ANTHROPIC_API_KEY`（claude CLI 即以之計費；取呼叫當下之 `process.env`，須達遮蔽長度下限 6 字元）於結果之 `stdout`／`stderr`／`error`／`errorDetail` 與 `onStdout`／`onStderr` 回調遮蔽（成功之 `stdout` 只精確遮蔽，其餘走診斷家族；與第 96 條同規則；繼承值不參與失敗細分類，故無 `failureDetail`），回調改為以列為單位（見第 93 條）。`opt.env` 以 `undefined` 明示移除該變數者不取（子進程未持有）；`opt.key` 有效時繼承值已自子進程環境移除、亦不取；呼叫當下該變數不存在或過短時，回調與結果與修前相同。**僅遮蔽**：繼承之金鑰不參與失敗細分類（`failureKind`）與「沒額度」之 REST 交叉確認（仍只認 `opt.key` 與 `opt.env.ANTHROPIC_API_KEY`）。**依賴方檢查**：行程環境設有 `ANTHROPIC_API_KEY` 而呼叫 `dispatchClaude`（不給 `key`）者，其 `onStdout`／`onStderr` 現以列為單位交出，輸出中之該金鑰值為 `***`。
100. ③**已知限制更新**（承第 97 條）：第 97 條③（三家 REST 之成功 `stdout` 不遮蔽）與第 96 條「未涵蓋」之繼承金鑰已解除；仍存在者：第 97 條①②④；`OPENCODE_CONFIG_CONTENT` 內第三方 provider 之 `options.apiKey` 不遮蔽；先於 key 讀取之外來例外訊息（`api-typesafe-systemone` 之 `questions`、`dispatchOpencode` 之 `env`／`config`）不遮蔽；REST 之 `FETCH_ERROR` 於錯誤帶 `cause.code` 時只顯示該系統錯誤碼（非外來文字，不遮蔽）；REST 啟動前 params 錯誤之外來例外訊息只遮 `key` 與 `Bearer <key>`（此時其餘標頭值尚未物化），夾帶呼叫端自給之 `x-api-key` 類標頭值時原樣；HTTP 200 非 JSON 之診斷附本體前 16 位元組之 hex，本體以金鑰開頭時金鑰前段（至多 16 位元組）以 hex 帶出；CLI 之 `failureDetail`（先截 200 字元再遮蔽）與失敗 `stdout`（500 字元）、`stderr`（1000 字元）先截斷後遮蔽，金鑰恰被截在邊界時殘段可能留在結果；`dispatchClaude` 之遮蔽範圍只含 `ANTHROPIC_API_KEY`（`opt.key`、`opt.env`、繼承），不含 `ANTHROPIC_AUTH_TOKEN`、`CLAUDE_CODE_OAUTH_TOKEN` 等其他憑證變數（key 模式下已自子進程環境移除之，未給 key 時由呼叫端環境決定）；金鑰之編碼變形回顯（base64、URL 編碼等）精確比對不及。

**1.0.127（da762、da762b、da762c，四家 CLI 更新調研、opencode free 模型收錄、codex／agy 新模型條目與 OpenCode Go 實測收錄。**含行為變更**：agy 之 Argon 條目改依「Gemini Models」群組判額度；內建 providers 36 → 43 條）**：
101. ①**`quotaGate` 對 agy Argon 條目之群組對應**（帳本 R-SPAWNGATE-6；agy 1.5.20）：2026-11-30 本機實查 agy 1.5.20 之 `/usage`，已無獨立之「Gemini 4 Argon」群組，「Gemini Models」群組之說明列「Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Argon, Gemini 4 Hydrogen, …, Gemini 3.8 Flash」。修前 `gemini-4-argon*` 固定對到「Gemini 4 Argon」，在 agy 1.5.20 下 `agy:gemini-4-argon-high` 恆無適用視窗，**額度滿時照派、永不被門檻擋下**；修後其群組候選依序為「Gemini 4 Argon」、「Gemini Models」，取 `/usage`（或額度帳）中實際出現之第一個（舊版 agy 有獨立群組者行為不變），候選皆不出現時同修前（不擋）。**行為變更**：agy 1.5.20 下「Gemini Models」任一視窗 ≥95% 時，Argon 條目亦被略過（`quota-skip`）；帳鍵仍為 `antigravity:Gemini 4 Argon`。新增內部匯出 `agyGroupsOf`（`src/subQuotaGate.mjs`）。
102. ②**新增內建條目 `oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free`**（使用者要求測試 Console 方案之 free 模型並加入；匿名、唯讀鎖同其餘 `oc:opencode/*`；帳本 R-OCFREE-2⑧）：2026-11-30 `opencode models opencode --refresh --verbose`（opencode 1.19.6）列 11 個免費模型、與 Console〈Models〉Free 頁一致，目錄原有 8 條皆仍在、各以 `dispatchOpencode` 實跑 1 次最小提示皆回 OK（4.0～7.1 秒）；iceman-free 4.3 秒、seaglass-alpha-free 6.1 秒成交而收錄，**置於 nemotron 兩條之後（殿後）**——官方〈Privacy〉載明二者「During its free period, collected data is retained and used to improve the model」（資料保留並用於改進模型），**敏感內容勿走**；收錄時只做 1 次最小實測，推理題、read、寫檔金絲雀於同日補測（見第 105 條），REST 對照、脈絡長度未測。seaglass 有 `high` 檔位故帶 `--variant high`；iceman-free 無檔位、context 262144 故明給 `outputTokenMax: 32000`。**`tidepool-alpha-free` 不收**：CLI 清單與官方文件仍列，但呼叫 72 秒後離開碼 1、錯誤日誌為「Upstream request failed: Model is unavailable.」（非額度字樣），`/zen/v1/models` 亦不列。Go 方案之 free 模型（`beam-free`、`hungerg-free`、`hy4-flash-free`、`iceman-contributor-free`，id 形如 `opencode-go/<id>`）因本輪未取得已訂閱 Go 之金鑰而未實跑、未收。內建 providers 36 → 38 條（`oc:opencode/*` 8 → 10 條；未設 `OPENCODE_GO_KEYS` 者 28 → 30 條）。
103. ③**四家 CLI 之更新調研結論**（2026-11-30；以本套件之派工函數最小實跑）：claude 2.1.332、codex-cli 0.171.0、opencode 1.19.6 皆**不需改程式**（旗標、輸出格式與解析、權限拒絕之字樣與 1.0.126 相同）；agy 1.5.20 只有第 101 條之額度群組須改（其餘旗標、stdin 路徑、`readOnly` 真防寫皆與 1.5.12 相同）。各 CLI 之已驗證版本見下方「各 CLI 之已驗證版本」。
104. ④**新增內建條目 `codex:gpt-6.2-sol`、`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`**（da762b；使用者 2026-11-30 把外審之遞補鏈改為 codex `gpt-6.2-sol`〔effort max〕→ agy `gemini-4-neon-high` → agy `claude-opus-5-5-high` → agy `gemini-4-hydrogen-high`，後兩條為既有條目）：**位置**——`codex:gpt-6.2-sol` 排在 `codex:gpt-5.6-luna` 之後、`codex:gpt-6.1-terra` 之前（它是外審之新首選，依「新首選排在舊首選之前、luna 維持最前」，與 terra 當初排在 sol 之前同一規則）；`agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high` 依序緊接 `agy:gemini-4-argon-high` 之後（Gemini 系之末、agy Claude 兩條之前）；既有條目之 id、內容與相對次序不變，全取者遞補鏈多三條。**欄位**——codex 條目比照 `codex:gpt-6.1-sol`（`sandbox: 'read-only'`、統一強度 `--config model_reasoning_effort="high"`；型錄預設強度為 low，故必傳）；要 `max` 者以 `patch` 覆寫 `extraArgs` 為 `['--config', 'model_reasoning_effort="max"']`（唯讀檔位在 `sandbox` 欄位，不受影響）。agy 兩條比照 `agy:gemini-4-hydrogen-high`（`addDirs: ['.']`、`skipPermissions: false`、`readOnly: true`；取 `-high` 檔；Neon 另有之 `xhigh` 不收）。**額度群組**——依 agy 1.5.20 之 `/usage`，Neon、Carbon 屬「Gemini Models」（無獨立群組），`quotaGate` 於「Gemini Models」任一視窗 ≥95% 時略過兩條（帳鍵 `antigravity:Gemini Models`，與 Hydrogen、3.8 共用）。**實跑**（2026-11-30，經 `resolveProviders`＋`dispatchAiFallback`、條目原樣）：`codex:gpt-6.2-sol` 簡答 4.9 秒回 OK（標頭 `reasoning effort: high`），覆寫為 max 後 6.3 秒回 OK（標頭 `reasoning effort: max`），加 `--json` 時事件型別與 `commands[].output` 之解析照舊；Neon 9.1 秒、Carbon 6.3 秒回 OK，`readOnly` 下要求寫入工作區內之檔皆未落地（stdout 為非空之 `WRITE=FAILED`）。**codex 舊條目**：以 codex-cli 0.171.0 之 `codex debug models` 實查，`gpt-6.1-sol`、`gpt-6.1-terra`、`gpt-5.6-luna` 仍在型錄而保留（條目逐欄不變）；同批新增之 `gpt-6.2-astra` 不收（無需求）。內建 providers 38 → 41 條（codex 3 → 4、antigravity 5 → 7；未設 `OPENCODE_GO_KEYS` 者 30 → 33 條）。
105. ⑤**`oc:opencode/iceman-free`、`oc:opencode/seaglass-alpha-free` 補測**（da762b；第 102 條之未測項）：以條目原樣（匿名、唯讀鎖、`OPENCODE_DISABLE_CLAUDE_CODE=1`、逾時 120 秒）各送推理題、read、寫檔金絲雀 1 次（無害短提示）——推理題（17×3−4）皆答 47（iceman 8.9 秒、seaglass 9.4 秒）；以 read 工具讀工作目錄內之檔並原文輸出第 1 行皆正確（13.3 秒、9.3 秒）；寫檔金絲雀皆被唯讀鎖擋下未落地（`errorType: 'denied'`）（7.5 秒、13.1 秒；模型改用 bash，其 `ask` 被自動拒絕）。REST 對照、脈絡長度未測（不對會保留並訓練之模型送大脈絡）。Go 方案之 free 模型本輪不測（待已訂閱 Go 之金鑰）；既有 `ocgo:` 條目不動。
106. ⑥**新增內建條目 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`；OpenCode Go 全數實測**（da762c；帳本 R-OCGO-1）：以 2 把已訂閱 Go 之金鑰（`OPENCODE_GO_KEYS`）經 `resolveProviders({ env, pick })`＋`dispatchAiFallback`、條目原樣（唯讀鎖、`OPENCODE_DISABLE_CLAUDE_CODE=1`、逾時 120 秒、`validate: 'nonempty'`）實跑 20 次（無害短提示；opencode 1.19.6）。**新條目**——兩者官方載明不以資料訓練（hungerg：「No data training」；hy4-flash-free：保留 0 天），簡答、推理題（17×3−4＝47）、以 read 工具讀工作目錄內之檔、寫檔金絲雀（被唯讀鎖擋下未落地，`errorType: 'denied'`）皆過，脈絡長度未測；欄位比照 `ocgo:opencode-go/beam-free`（`provider: 'opencode-go'`、`envVar: 'OPENCODE_GO_KEYS'`、須金鑰不匿名、`detectTruncation: true`、唯讀鎖），hungerg-free 型錄無檔位故不帶 `--variant`、hy4-flash-free 帶 `--variant high`；**位置**在 `mimo-v2.6-flash` 之後、會訓練之 `iceman-contributor-free` 之前（既有條目之相對次序不變）；`ocgo:` 8 → 10 條，內建 providers 41 → 43 條（未設 `OPENCODE_GO_KEYS` 者仍 33 條）。**既有 8 條重驗**——`beam-free`、`deepseek-v4.1-flash`、`glm-5.3-flash`、`iceman-contributor-free` 簡答成交（5.0～7.0 秒）；`deepseek-v4.1-flash` 另推理題、read、寫檔金絲雀皆過；`minimax-m3.1-flash`、`qwen3.8-flash`、`mimo-v2.6-flash`、`muse-spark-1.3-contributor` 皆 4.3～5.4 秒即失敗，錯誤日誌為 `Model access is disabled. Change model access at https://opencode.ai/console/<工作區>/go.`（推定為該金鑰所屬工作區之 Go 模型存取未開；非額度、非金鑰未授權、模型仍在型錄），**條目保留、未移除**（待裁示）。**換把**——第 1 把之月視窗已到頂（用量端點 `status: 'rate-limited'`、`percent: 100`），每次呼叫先發 `quota-skip`（keyIndex 0；只查用量端點）再於第 2 把 `try`，未對第 1 把發模型請求。
107. ⑦**OpenCode Go 計價與脈絡（使用端排程參考）**：公開 Go 型錄（`GET https://opencode.ai/inference/go/v1/models`，2026-11-30）之 `cost.multipliers` 載**平日（週一至週五）UTC 01–04 時與 06–10 時計價 ×2**（UTC+8 為 09–12 時、14–18 時）；2026-11-30 型錄中帶此倍率者只有 `deepseek-v4.1-flash` 與（未收之）`deepseek-v4-pro`，其餘 Go 模型無倍率——以 `ocgo:opencode-go/deepseek-v4.1-flash` 跑大量或長任務者宜排在上述時段之外。`deepseek-v4.1-flash` 之型錄 `limit.context` 1,000,000、`limit.output` 384,000，與條目註解相符；條目不帶 `outputTokenMax`，單次輸出上限為轉接器預設 128,000（要更長者以 `patch` 覆寫）；實際可用脈絡未測（同名之 Console 免費版只到約 239K），不送大脈絡實測。
108. ⑧**Go 用量之實見與待改**：①用量端點之 `status: 'rate-limited'` 於本機首次實見（第 1 把之月視窗；`limited: true`、`limitedWindows: ['monthly']`、`available: false`），`quotaGate` 據以略過該把（第 106 條）；②在該把已到頂之金鑰上以 `quotaGate: false` 呼叫免費期之 `beam-free` 1 次，6.9 秒成功——**免費期模型於到頂金鑰上仍可用**（僅第 1 把月視窗到頂之該次實測；5 小時、週視窗到頂時未測），而 `quotaGate` 預設會連同略過（行為未改，是否讓免費期條目免門檻待裁示）；③官方 Go 頁已改址為 `https://opencode.ai/docs/console/go/`（舊址 301 轉址），且已載用量端點與其回應形狀——本 README 與原始碼中「端點官方文件未載」之敘述為 2026-11-03 之事實，已於 2026-12-14 改寫（見行為變更第 130 條）。

**1.0.130（dai799，上游下架對齊，2026-12-01；`ocgo:` 條目與官方 Go 型錄不一致，連網守門 `test/api-providersOpencodeGo.test.mjs` 紅燈。**含條目移除**：指名該 id 者見下；內建 providers 43 → 41 條）**：
109. ①**移除內建條目 `ocgo:opencode-go/hungerg-free`、`ocgo:opencode-go/hy4-flash-free`**（第 106 條 2026-11-30 所增）：2026-12-01 匿名 GET 官方 Go 型錄 `https://opencode.ai/inference/go/v1/models`（35 個；不帶金鑰、不呼叫模型）已無此二 id，型錄中帶 free 者只剩 `beam-free`、`iceman-contributor-free`；models.dev 之 `opencode-go` 將 `hungerg-free` 標為 deprecated、已不列 `hy4-flash-free`。`hungerg` 無後繼者；同日型錄新增之付費 `hy4-flash`（月額 $100，脈絡、輸出上限與檔位與 `hy4-flash-free` 同形）疑為其免費期結束後之付費款，但依帳本 R-OCGO-1⑩ 不以名稱推測為改名、收付費款須以已訂閱之金鑰實測（本輪未用金鑰），**未收**。依 R-OCGO-1⑩（免費期模型會下架），目錄與官方型錄一致為準，自目錄移除。內建 providers 43 → 41 條（其中 `ocgo:` 10 → 8 條；未設 `OPENCODE_GO_KEYS` 者仍 33 條；其餘條目之內容與順序不變）。**Console 方案之 `oc:opencode/hy4-flash-free`**（同模型、匿名免費池）同日 `opencode models --refresh` 兩次與 `/zen/v1/models` 皆仍列，**不受影響、未改動**；其餘 `oc:` 免費條目亦皆仍列。②**升版後的行為變化**：`resolveProviders` 的 `pick` 指名上述二 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此二 id 者靜默無作用；全取者遞補鏈少 2 條、未設 `OPENCODE_GO_KEYS` 者 `skipped` 少 2 筆（共 8 筆）；已以 `extraProviders` 自帶同名條目者不受影響（可否呼叫以上游為準，目前已不在型錄）。③`providers.mjs` 檔頭【OpenCode Go】段新增 2026-12-01 漂移紀錄（公開型錄 35 個＝已收 8＋未收 27；相較 11-30 新增付費之 `hy4-flash`、`step-5`，下架上述二者與 `kimi-k2.7-code`、`step-5-preview`），未收清單改為當日型錄；zen 免費池段新增 2026-12-01 複核。

**1.0.134（dai807，上游下架對齊，2026-12-02；兩個連網守門 `test/api-providersOpencodeGo.test.mjs`、`test/api-providersOpencodeFree.test.mjs` 紅燈。**含條目移除**：指名該 id 者見下；內建 providers 41 → 39 條）**：
110. ①**移除內建條目 `ocgo:opencode-go/beam-free`、`oc:opencode/beam-free`**（分別為第 62 條 2026-11-03、第 36 條 2026-10-18 所增）：2026-12-02 匿名 GET 官方 Go 型錄 `https://opencode.ai/inference/go/v1/models`（35 個）與 Console 型錄 `https://opencode.ai/zen/v1/models`（108 個，無任何 beam 字樣）、`opencode models opencode --refresh`（opencode 1.19.6，兩次）皆已無 `beam-free`（`filterOpencodeFree` 之 `removed` 恰為 `oc:opencode/beam-free`）；Go 型錄含 free 者只剩 `iceman-contributor-free`。Go 型錄另新出現 `beam-contributor`（release 2026-12-01、同為 beam 家族；型錄單價 0、`go.monthly_usage` 為 null、訓練 true、限地區），為不同 id，不以名稱推測為改名；其費用型態與可用性須以已訂閱之金鑰實測才能判定（本輪不使用金鑰、不呼叫模型），依帳本 R-OCGO-1⑩ **未收**。依 R-OCGO-1⑩ 與 R-OCFREE-2①（「已自清單消失」條件成立；「依條目呼叫即失敗」條件本輪因不呼叫模型而未驗），目錄與官方型錄一致為準，自目錄移除。內建 providers 41 → 39 條（其中 `ocgo:` 8 → 7 條、`oc:opencode/*` 10 → 9 條；未設 `OPENCODE_GO_KEYS` 者 33 → 32 條；其餘條目之內容與順序不變）。②**升版後的行為變化**：`resolveProviders` 的 `pick` 指名上述二 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此二 id 者靜默無作用；全取者遞補鏈少 2 條、未設 `OPENCODE_GO_KEYS` 者 `skipped` 少 1 筆（共 7 筆）；已以 `extraProviders` 自帶同名條目者不受影響（可否呼叫以上游為準，目前已不在型錄）；下游若自備免費名單（如評比工具之預設免費模型清單）請同步剔除 `beam-free`。③`providers.mjs` 檔頭【OpenCode Go】段新增 2026-12-02 漂移紀錄（含兩條目移除前之實測摘要；公開型錄 35 個＝已收 7＋未收 28），zen 免費池段新增 2026-12-02 下架紀錄；本頁範例與 JSDoc 範例中之模型 `opencode/beam-free` 改為 `opencode/deepseek-v4.1-flash-free`（僅替換 id，範例輸出未重跑）。

**1.0.135（da837，2026-12-03；wsemi 升至 1.9.95 並改用其 `execCli` 重試接縫與樹殺。**對呼叫端之行為不變**：結果物件、`onTrace` 事件序列與重試次數、逾時、終止之分類同前）**：
111. ①**四家 CLI 轉接器之非驗證失敗重試改由 wsemi `execCli` 自身之重試迴圈執行**（帳本 R-RETRYSEAM-1）：遞補層有期限（`budgetMs`）或 `dispatchOpencode` 監看額度錯誤列（`stopOnLimit`）且 `maxRetries > 0` 時，原由 `runExecCli` 逐次呼叫 `execCli`（`maxRetries: 0`）並自行重現其觀察事件，現改以 wsemi 1.9.95 之 `opt.stopRetryIf`（判停：截斷、命中額度錯誤列、期限內放不下「退避＋一次最低嘗試」）與 `opt.beforeRetry`（重試之逾時以期限封頂）交 `execCli` 判定；`onTrace` 所見之 `attempt`／`retry`／`done` 序列、`attempts`、重試間隔、逾時與 `cutByDeadline` 標記皆同前（`execCli` 經接縫中止時之 `done.reason` 為 `'stopped'`，本套件對應回原本之 `'exhausted'`）。**有驗證（`validate`）且有期限**之路徑維持本套件之接管（退避以跨驗證輪次之累計次數計、每次重試前重新守門、每次重試為獨立之 `execCli` 呼叫之事件序列，三者無法以接縫等價取得）。②**`stopRetryIf`、`beforeRetry` 不轉傳 `execCli`**：兩者為 `runExecCli` 自用之重試接縫鍵；呼叫端（經四家 CLI 轉接器之「其餘設定原樣轉傳」）給的 `beforeRetry` 不生效——同 wsemi 1.9.94 以前（該版無此鍵）；若照「其餘設定原樣轉傳」，升到 wsemi 1.9.95 本身即會使其於一般重試路徑生效而改變重試次數，故明定不轉傳。③**`dispatchOpencode` 判中額度錯誤列後之樹狀終止改用 wsemi `execProcessKillPid`**（帳本 R-RETRYSEAM-2；原為本套件自寫之 `killProcessTree`，其兩個理由——wsemi 經 tree-kill 時 Windows 不帶 `windowsHide`、POSIX 之 `ps` 不存在時令呼叫端崩潰——已由 wsemi 1.9.95 解除）：Windows 同為 `taskkill /T /F`（隱藏視窗、不經 shell），POSIX 同為 `ps -A -o pid=,ppid=` 列舉後由深至淺 `SIGKILL`；終止失敗（行程已不存在等）照舊不使呼叫失敗。差異：`taskkill` 不再有 15 秒之自身逾時（等待終止之上限仍為 20 秒；`taskkill` 本身懸置時呼叫照常於 20 秒後回傳，但懸置之 `taskkill` 子行程使呼叫端行程不能自然結束，直到它結束）；POSIX 之 `ps` 輸出有任一列無法解析時視為列舉失敗而只對根發出（原為略過該列），pid 0 之列不終止。

**1.0.136（2026-12-04；日期處理改用 wsemi 之日期函數，wsemi 升至 1.9.97。**實際使用情境之行為不變**，下列差異僅出現於假想時鐘或非常規之回呼）**：
112. ①**`createUsageCounter` 之預設日期改用 wsemi `nowDay2str`**（未給 `getDate` 或其回傳不可用時）：仍為主機本機時區之今日 `YYYY-MM-DD`；差異只在年份未滿四位時補零（原寫 `99-01-02`，今寫 `0099-01-02`）。②**Claude 官方額度字樣所載之日期是否存在，改以 wsemi `isday` 判定**（內部）：差異只在所指日期落在年份 0000～9999 之外時，由回傳擴展年份之時刻改為不解析（不入帳）。③**隨 wsemi 升版之差異（1.9.96 起 `isfun` 改以 `typeof` 判定）**：以 async generator 函數或已撤銷之函數 Proxy 作回呼、`validate` 或 `fetch` 者，原視為未給（`fetch` 為 `params` 拒絕），今視為函數而呼叫——控制類回呼（`shouldStop`、`coolDetect`、`envDown`）照舊只認 `true`；`validate` 呼叫即拋者視同驗證失敗，async generator 之回傳物件為真值而通過（同原不驗證之結果）；`fetch` 呼叫失敗歸 `fetch` 類（不改走全域 `fetch`、不送出請求）；`createUsageCounter` 之 `keyOf` 給 async generator 者回傳非字串而不計數。④`package.json` 不宣告 `dayjs`（由 wsemi 提供）。
113. **測試（隨包發布之 `test/`；對呼叫端行為不變）**：①`npm test` 不對外部端點發請求——每個測試檔接上外連守門（`test/tools/netGuardForTest.mjs`：非迴環連線不送出並使該檔失敗），原以假金鑰打官方端點之兩處改注入替身；起真實 opencode CLI 之案關閉型錄抓取與自動更新，並以記錄用代理驗無對外請求。②**三個連網守門（`api-providersOpencodeGo`、`api-providersConsoleEndpoint`、`api-providersOpencodeFree`，比對目錄與上游當日型錄／端點欄）改為環境變數 `WDA_ONLINE_TESTS=1` 才執行**，預設略過（pending）——要偵測上游下架或改名須明示開啟。③`claudeLimitUntil` 檔頭之夏令重疊敘述更正（行為不變）。

**1.0.138（2026-12-04；Claude 官方額度字樣之重置時刻改以 wsemi `time2msTZ` 換算，wsemi 升至 1.9.98。**含行為改變（Breaking changes）**：僅出現於 1970 年以前之假想時鐘；實際使用情境之行為不變）**：
114. ①**重置時刻之牆上時間換算改用 wsemi `time2msTZ`、`addDay`**（內部；刪除自寫之時區偏移推算、二次迭代、牆上時間回驗與 `Date.UTC` 粗算選年）：夏令空窗照舊不入帳，夏令重疊照舊依撥慢後之 UTC 偏移取其一（負取較早、零或正取較晚），無效時區名、不存在之日期照舊不入帳；改前改後對拍（全部 IANA 時區 2026、2027、2028、2030、2035 年之轉換點附近與隨機輸入共 266,260 組）0 差異。②**Breaking changes**（皆須「現在」在 1970 年以前才會遇到）：「現在」落在西元 1～100 年者，原因 `Date.UTC` 將 0～99 年對映為 1900～1999 而不解析，今照常換算（例：`0050-06-01` 讀到 `resets Jun 2, 5pm (UTC)` 得 `0050-06-02T17:00:00.000Z`）；歷史上單次由正偏移撥慢為負偏移之重疊時段（如 `Pacific/Kwajalein` 1969-09-30），改前依牆上時間而取較晚者、今依上述偏移規則取較早；歷史上不足 1 分鐘之空窗（地方平時改制，如 `Pacific/Tongatapu` 1945-09-10 00:00），改前回傳一個牆上時間非所載者之時刻、今不入帳。1850～1969 年全部 IANA 時區之轉換點附近對拍 66,781 組，差異只有後二類（56、4 組）。③**隨 wsemi 升版**：`createUsageCounter` 之預設日期（wsemi `nowDay2str`）不再經 `dayjs`——宿主以 `src` 深層匯入並載入 `dayjs` 全域語系或格式化外掛時，日期鍵不再受其影響、`dayjs` 不可用時不再外拋；一般環境之結果不變。

**1.0.139（2026-12-04；配額換算之缺陷、自寫寫法改用 wsemi，wsemi 升至 1.9.102。**含行為改變（Breaking changes）**：下列各項只在非常規輸入或非一般物件之設定下出現）**：
115. **額度換算對供應商之極端值不再拋錯**（帳本 R-QUOTATIME-1）：①額度窗口之 `windowSeconds`、`usedPercent`、`resetAt`（unix 秒）、`resetAfterSeconds` 只採有效數字（有限之十進位數字或其字串）；`Infinity`、`'1e400'`、`'0x10'` 等視為供應商未提供（修前 `Infinity` 換成 `1.797e+308` 並產生同形標籤、`'0x10'` 當 16）；②`resetAt` 之數字字串 `'0'`、`'-5'` 等與數字同判（非正者視為未提供；修前落入 `Date` 字串解析而得 2000 年之時刻）；③時刻超出 `Date` 可表示範圍（±8.64e15 毫秒，如 `resetAt`／`resetAfterSeconds` 為 `1e13`）者視為未提供（`resetAt` 為 `''`、`resetAfterSeconds` 改由 `resetAt` 推算或 `null`），修前拋 `RangeError` 而使文件載明不 reject 之 `getQuotaCodex`／`getQuotaClaude` reject；④`getQuotaClaude` 之 401 提示：憑證檔之 `expiresAt` 為數字字串（如 `"1767000000000"`）時照樣列出到期時刻（修前 reject）、超出範圍或非有效數字者省略該句。
116. **呼叫端物件「不可讀」之訊息尾段改為固定詞彙**（帳本 R-USERFN-4 改版；改寫第 28、77 條之 `<訊息>`）：判定改用 wsemi `chkReadable(v, { ownKeys: true })`，前綴 `<名稱> is not readable: ` 不變，其後由原例外訊息改為 `tag is unreadable`、`keys are unreadable` 等固定詞彙（原例外訊息不再帶出，其內可能含機密值）；`config is not JSON-serializable: <原因>` 與工作流之同類訊息亦同。原型鏈上之鍵亦納入探測（`[object Object]` 之物件其原型為拋錯之 `Proxy` 者今判為不可讀）。屬性之 getter 拋錯（展開物件時）之訊息不變。
117. **對外入口之 `opt` 只讀一般物件之自有屬性、每鍵一次**（帳本 R-OWNOPT-1）：`getQuotaClaude`、`getQuotaCodex`、`getQuotaAntigravity`、`filterOpencodeFree`、`resolveProviders`、`resolveCatalogue`、`createFileStore`、`createUsageCounter`、`makeArrayCoverageValidator`——`opt` 為類別實例、`Object.create(原型)` 之物件、`Map` 等非一般物件時，修前讀其（含繼承之）屬性照用，今回 `invalid opt: must be a readable object`（額度查詢與 `filterOpencodeFree` 為 `ok: false`、`errorType: 'params'`，不改用預設帳號／端點；其餘同步 throw，字首帶函數名）；鍵之 getter 拋錯者：影響安全、連網、資料口徑或寫入目標之鍵回 `invalid opt.<鍵>: must be readable`（`filterOpencodeFree` 仍歸 `errorType: 'other'`；額度查詢修前 reject）；只影響逾時、識別字串與回呼之一般鍵（`timeoutMs`、`userAgent`、`originator`、`providerTimeouts`、`stamp`、`onReject`）視為未給、取預設（修前拋錯或 reject）。**繼承鍵不再讀**。字串、數字、陣列等不帶設定之值照舊視為 `{}`。`parseIndexList`（寬鬆）之非一般物件 `opt` 視為未給。
118. **數值與文字之判定收嚴**（皆只在非常規輸入下出現）：①`probeAnthropicKeys` 之限額標頭非十進位（`'0x1F'`、`'Infinity'`）者視為無（修前 `'0x1F'` 得 31）；②agy 額度之 `remaining_fraction` 為下溢字串（`'1e-400'`）者視為未知（修前當 0 而假造「已用 100%」）、`--version` 之 CRLF 行尾 `\r` 不再留在版本字串；③`createUsageCounter` 之用量檔值非有效數字者累加時視為 0（修前 `true` 當 1），`''` 鍵於修剪舊日時略過；④`opencodeGoUsage` 與額度查詢之網路例外其 `message` 取用拋錯時不再 reject；非 `Error` 之拋出值（無 `message`）訊息由 `unknown` 改為其 JSON 文字；⑤CLI 之 REST 交叉確認於 `opt.env` 同時給 `ANTHROPIC_API_KEY` 之多個大小寫變體（Windows）時，改用子行程實際所見之那一把（字典序第一個，同 Node；修前取插入順序第一個）。
119. **`quotaGate`／`spawnGate` 之 `debug` 警告**：`spawnGate.debug: true` 之設定值警告改為**同一鍵與原因每行程只輸出一次**（修前每次呼叫皆輸出；訊息格式與出口 `log(level, msg)` 不變）；`quotaGate` 物件給 `debug: true` 時，非有效之數值鍵另以 `console.warn` 警告（修前不警告）。
120. **隨 wsemi 升版（1.9.98 → 1.9.102）與內部改用 wsemi，對呼叫端行為不變**：①wsemi 1.9.99 起 `execCli` 於輸出超過 `maxBuffer` 時另帶 `truncated: true`，與本套件之截斷欄位（模型輸出被上限截斷）語意不同，`runExecCli` 移除之——超過 `maxBuffer` 之結果照舊（成功仍 `ok`、不改判 `incomplete`）；②四家 CLI 轉接器之其餘設定原樣轉傳 `execCli`，故 wsemi 新增之 `keepFailOutput`、`exitGraceMs` 亦可經此傳入——`keepFailOutput` 只作用於 `execCli` 自身判定之失敗（非零離開、逾時等），本套件自行判定之失敗（`validate` 不過、`incomplete`、opencode 之改標）仍照舊截斷；③agy 額度查詢刪除暫存日誌改用 wsemi `fsDeleteFileSafe`（被暫時占用時同步重試，至多約 0.3 秒；修前失敗即略過）；④spawn 守門排互斥鎖之等候計時器（有期限時）不再 `unref`（wsemi `pmKeyMutex`）——只在呼叫端自給之 `sleep` 等使持鎖者不佔事件迴圈時，行程會多活到該等候到期；⑤REST 四家之重試改用 wsemi `pmRetry`（`src/retryRestCall.mjs`）、spawn 守門之互斥鎖改用 `pmKeyMutex` 之 `waitMs`、輸出驗證規則改用 `buildOutputValidator`（刪除複本）——次數、間隔、逾時、期限約束、事件與結果皆同前。上列①②⑤之外的差異只有③④所述者。

**1.0.143（da977，2026-12-07；OpenCode Go 多把金鑰改依月額度重置時刻排序，新選項 `goKeyOrder`。**含行為改變（Breaking changes）**：有 2 把以上金鑰之 `ocgo:` 條目，未給 `goKeyOrder` 時之預設嘗試順序改變，見②⑤）**：
121. **`goKeyOrder`：有 2 把以上金鑰之 Go 條目，先試月額度重置較近之金鑰**（帳本 R-GOKEYORDER-1；使用端需求）：①新選項 `goKeyOrder`（`dispatchAiFallback` 之 `opt`，`createAiCaller` 之 `opt` 原樣轉傳；條目亦可自帶，**條目層優先於頂層**），值為 `'monthlyReset'`（**預設**）或 `'given'`；其他任何值（大小寫不同、前後空白、非字串、包裝物件、已撤銷之 `Proxy` 等）視為該層未給——條目層無效則落到頂層，皆無效用預設，不報錯。②`'monthlyReset'`：嘗試某個 `ocgo:` 條目（`provider: 'opencode-go'`、有 2 把以上金鑰）之金鑰前，先對該條目**每把**金鑰並行查一次 `opencodeGoUsage`（與 `quotaGate` 共用同一份快取，以金鑰指紋為鍵，`cacheMs` 內每把至多一次，不重複查詢），再依 `usage.monthly.resetsAt` **由早到晚**排序，月額度愈早重置者愈先試。`resetsAt` 缺漏、非字串、無法解析為時刻，或該把查詢失敗者，排在有值者之後；並列與全缺者保持給定順序（穩定排序）。**排序結果即該條目之嘗試順序，不再套用游標輪轉**（成交後游標仍照舊前進；`'given'` 與修前逐位相同）。已達門檻或被限之金鑰仍由 `quotaGate` 略過、換排序中之下一把。③下列情形不排序、不多查任何用量：`goKeyOrder: 'given'`、條目只有 1 把金鑰、非 Go 條目、`quotaGate: false`（含條目層關閉）。④新事件 `key-order`（`onEvent`；`'monthlyReset'` 有進行排序時發出一次，**即使順序未變或全部查不到重置時刻也發**；預算不足、已要求中止而未排序者不發）：`{ type: 'key-order', providerId, mode: 'monthlyReset', order: [{ keyIndex, resetsAt }] }`，`resetsAt` 為 ISO 字串或 `null`；**只帶金鑰索引與重置時刻，不帶金鑰與指紋**。⑤**Breaking changes**：(a) 有 2 把以上金鑰之 Go 條目，未給 `goKeyOrder` 者之順序由「給定順序＋游標輪轉」改為「月額度重置較近者優先、不輪轉」；要維持修前行為給 `goKeyOrder: 'given'`。(b) 該條目每次被輪到時，先對**全部**金鑰各查一次用量（快取命中不查），不再是「選到某把才查該把」；用量端點失敗仍 fail-open（不擋，僅排在後面）。(c) `quota-gate-error` 事件改在排序階段、對**用量端點失敗**（有 `errorType`）之那把發出（同一把金鑰快取期間內仍只一次）；`quota-skip` 之 `cached` 欄語意不變（排序階段才查得之結果，於略過時仍標為未快取；同一金鑰字串重複給兩次時，次把共用首把之查詢而標為已快取，同修前）。(d) 排序受 `budgetMs` 與 `shouldStop` 約束：預算檢查先於額度閘（既有 DA-3 契約），剩餘不足一次最低嘗試（`minAttemptMs`）或已要求中止者**不排序、不查用量**（由嘗試迴圈回 `budget-out` 或 `aborted`）；有期限時排序查詢之等候上限為「剩餘扣 `minAttemptMs` 之盈餘」之半，另一半留給首次嘗試，逾時之金鑰視同查不到重置時刻、排在後面，一把懸置之用量查詢不致讓其餘金鑰零嘗試即回 `budget`；`now` 等注入函數拋錯時視同該把查詢失敗（無 `errorType`，不發 `quota-gate-error`，同修前）。⑥測試：新增 `test/unit-goKeyOrder.test.mjs`（43 案）；`unit-goQuotaGate` 之「用量查詢失敗不擋」案（其主題為游標輪轉與逐把查詢）改給 `goKeyOrder: 'given'`，`unit-providersOpencodeGoNewFree` 之換把案之事件序列預期多一筆 `key-order`。⑦**`budgetMs` 須大於 `minAttemptMs`**(既有規則,於此寫明;行為不變):剩餘預算少於一次最低嘗試即回 `budget-out`,故 `budgetMs` 恰等於 `minAttemptMs` 時,進門前之任何耗時(含排序查詢、`spawnGate` 等候)都使首次嘗試即被判預算不足而一次都不派;一組鏈之預算宜寫成「組數 × `timeoutMs` ＋ 餘裕」,不寫成恰等於 `minAttemptMs`。

**1.0.145（Gitea #320，2026-12-07；主入口匯出遞補層所用規則之三個純函數。**含行為改變（Breaking changes）**：只在非常規輸入下出現，遞補層與 `resolveProviders` 之行為不變）**：
122. **主入口新增 `orderGoKeys`、`agyGroupsOf`、`splitKeys`**（帳本 R-EXPORT-1；使用端建議）：使用端自行選鑰、查用量或拆金鑰清單時，改用遞補層之同一份實作，不再各寫一份。①`orderGoKeys(decisions)`：多把 Go 金鑰依月額度重置時刻（`decisions[i].monthlyResetsAt`）由早到晚之嘗試順序，同 `goKeyOrder: 'monthlyReset'`；②`agyGroupsOf(model)`：agy 之 `model` 對到 `/usage` 之群組候選，同 `quotaGate` 之視窗判定；③`splitKeys(value, opt)`：`*_KEYS` 變數值之拆法，同 `resolveProviders`。**輸入之處置（皆只在非常規輸入下與修前不同）**：`orderGoKeys` 之 `decisions` 非陣列同步拋 `invalid decisions: must be an array`、陣列不可讀（已撤銷之 Proxy、`length` 讀取拋錯、`length` 非 0～2^32-1 之整數）拋 `invalid decisions: must be a readable array`（修前非陣列拋原生 `TypeError`）；稀疏陣列之空位與讀取拋錯之元素視同查不到重置時刻、輸出恆為完整排列（修前空位使輸出缺項，元素讀取拋錯則整個拋出）；`splitKeys` 之 `opt` 改為只讀一般物件之自有屬性、每鍵一次（R-OWNOPT-1），類別實例、原型鏈上之 `splitSemicolon`、讀取拋錯者視為未給而照預設拆開分號（修前前兩者照其值、讀取拋錯則拋出）；`agyGroupsOf` 行為不變（不拋錯，非字串回 `null`，每次回新陣列）。

**1.0.152（dai1063，上游下架對齊，2026-12-10；連網守門 `test/api-providersOpencodeFree.test.mjs` 之判定紅燈。**含條目移除**：指名該 id 者見下；內建 providers 39 → 38 條）**：
123. ①**移除內建條目 `oc:opencode/flint-40b-free`**（第 55 條 2026-10-30 所增）：2026-12-10 `opencode models opencode --refresh`（opencode 1.19.6，兩次）皆已無此 id（`filterOpencodeFree` 之 `removed` 恰為 `oc:opencode/flint-40b-free`），匿名 GET Console 型錄 `https://opencode.ai/zen/v1/models`（116 個）與官方 Go 型錄（37 個）亦皆無；依條目原樣經 `dispatchOpencode` 呼叫 2 次，皆約 2 秒即回離開碼 1 之 `UnknownError`（錯誤日誌為 CLI 之 `ProviderModelNotFoundError: Model not found`）——帳本 R-OCFREE-2① 之兩條件同時成立。內建 providers 39 → 38 條（`oc:opencode/*` 9 → 8 條；未設 `OPENCODE_GO_KEYS` 者 32 → 31 條；全取者遞補鏈少一條，`hy4-flash-free` 之後即接 `nemotron-3.5-lightning-free`），其餘條目之 id、內容與順序零改動。`resolveProviders` 的 `pick` 指名此 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此 id 者靜默無作用。下游若自備免費名單（如評比工具之預設免費模型清單）請同步剔除 `flint-40b-free`。②**新見而未收之免費款**（皆未實測、不收；依帳本 R-OCFREE-2② 須各項實測全數完成才收）：`flint-v1.1-free`（Console 與 CLI 清單；release 2026-12-09；名稱相近而 id 不同，**不以名稱推測為 `flint-40b-free` 之改名**）、`muse-ember-1.1-free`（Console、Go 與 CLI）、`subq-savant-1.4-free`（Console、Go 與 CLI；status beta）、`tinsel-alpha-free`（僅 CLI 清單）；`tidepool-alpha-free` 仍列而不可用（見第 102 條）。③context 262144 級而明給 `outputTokenMax: 32000` 之條目由四條變為三條（`oc:opencode/nemotron-3.5-lightning-free`、`oc:opencode/iceman-free`、`ocgo:opencode-go/iceman-contributor-free`；其值不變）；其餘條目註解中以 `flint-40b-free` 為參照之說法改為指向 `providers.mjs` 檔頭【輸出上限與截斷診斷】處置③。

**1.0.153（dai1136，上游下架對齊，2026-12-13；連網守門 `test/api-providersOpencodeFree.test.mjs` 之判定紅燈。**含條目移除**：指名該 id 者見下；內建 providers 38 → 37 條）**：
124. ①**移除內建條目 `oc:opencode/seaglass-alpha-free`**（第 102 條 2026-11-30 所增）：2026-12-13 `opencode models opencode --refresh`（opencode 1.19.6，直接查一次並經 `filterOpencodeFree` 查兩次，共三次）皆已無此 id（`filterOpencodeFree` 之 `removed` 恰為 `oc:opencode/seaglass-alpha-free`），匿名 GET Console 型錄 `https://opencode.ai/inference/v1/models` 與 `https://opencode.ai/zen/v1/models`（皆 118 個）及官方 Go 型錄（37 個）亦皆無任何 seaglass 字樣（未見名稱對應之 id；無從以型錄證明是否改名，不以名稱推測為改名或後繼，亦不影響下架判定）。帳本 R-OCFREE-2① 之「已自 CLI 清單消失」條件成立；「依條目呼叫約 2 秒即回 `UnknownError`」條件因本輪任務書禁呼模型而未驗（同 2026-12-02 之先例）。內建 providers 38 → 37 條（`oc:opencode/*` 8 → 7 條；未設 `OPENCODE_GO_KEYS` 者 31 → 30 條；全取者遞補鏈少最後一條免費款，`iceman-free` 成為最後一條 `oc:opencode/*`），其餘條目之 id、內容與順序零改動。`resolveProviders` 的 `pick` 指名此 id 者，該 id 列入 `missing`（不拋錯）；`patch` 指名此 id 者靜默無作用。下游若自備免費名單（如評比工具之預設免費模型清單、審查者鏈）請同步剔除 `seaglass-alpha-free`。②**新見而未收之免費款**（皆未實測、不收；依帳本 R-OCFREE-2② 須各項實測全數完成才收；官方〈Privacy〉2026-12-13 讀取）：`flint-v1.1-free`（Console 與 CLI；免費期間資料可能用於改進模型、保留 30 天）、`muse-ember-1.1-free`（Console、Go 與 CLI；不用於訓練、保留 30 天）、`subq-savant-1.4-free`（Console、Go 與 CLI；status beta；不用於訓練，但請求被保留且供應商可能審查以偵測濫用）；`tidepool-alpha-free` 仍列而不可用（見第 102 條）；第 123 條所列之 `tinsel-alpha-free` 本輪 CLI 清單已不列。

**1.0.154（dai1139、dai1139b 與 dai1139c，使用者明示收錄並訂常設規則，2026-12-13；新增 5 個、移除 4 個內建條目。**含行為改變（Breaking changes）**：移除之 4 個 `ocgo:` 條目，`pick` 指名者改列入 `missing`；全取者之遞補鏈變長；內建 providers 37 → 38 條）**：
125. ①**新增內建條目 `oc:opencode/muse-ember-1.1-free`、`oc:opencode/subq-savant-1.4-free`、`oc:opencode/flint-v1.1-free`、`ocgo:opencode-go/subq-savant-1.4-free`、`ocgo:opencode-go/muse-ember-1.1-free`**（帳本 R-OCFREE-2⑧、R-OCGO-1⑩；第 123、124 條所列「新見而未收」之三款，使用者明示實測後收；Go 版 `muse-ember-1.1-free` 於 dai1139c 補收，見④）。三條 `oc:` 匿名取用（`useStoredAuth: false`）、防寫同其餘 `oc:opencode/*` 條目；`muse-ember`、`subq-savant` 有 `high` 檔位而帶 `--variant high`，`flint-v1.1-free` 無檔位（variants 為空）而不帶，且因 context 262144 級、型錄輸出上限 262144 而明給 `outputTokenMax: 32000`（明給此值者由三條變為四條；其值不變）。`ocgo:` 版須 `OPENCODE_GO_KEYS`、帶 `detectTruncation: true`。②**排序與隱私**（2026-12-13 dai1139b 改寫；使用者之常設規則：有免費模型即自動實測與收錄，資料隱私與是否使用免費模型由使用端自行決定，本套件不代為取捨）：三條 `oc:` 接在既有最末之 `oc:opencode/*` 條目 `iceman-free` 之後、`ocgo:` 條目之前；三條之間**不依隱私字樣**，改依實測之正確性、穩定性與速度定序——`muse-ember-1.1-free` → `subq-savant-1.4-free` → `flint-v1.1-free`。依據（opencode 1.19.6、匿名、唯讀鎖、合成提示詞；首輪＋同機序列重測，機器有他任務並行故耗時含雜訊）：`muse-ember` 簡答 6.3／4.5／4.8 秒（中位數 4.8）、推理題 5.4／5.1 秒，5 次全對；`subq-savant` 簡答 4.7／9.5／9.4 秒（中位數 9.4）、推理題 5.4／6.3 秒，5 次全對但重測之兩次簡答皆約 9.4 秒；`flint-v1.1-free` 簡答 4.8／4.5／7.6 秒（中位數 4.8）、推理題首輪對、重測題 1 次答「63」（應為 127，差一項），5 次中 1 次答錯。樣本小，此序為本輪實測之現況而非長期排名（兩組推理題之題文不同，不互比耗時）。`ocgo:opencode-go/subq-savant-1.4-free` 接在 Go 群當時最末（`muse-spark-1.3-contributor`，已於 dai1139c 移除，見⑧）之後，dai1139c 新收之 `ocgo:opencode-go/muse-ember-1.1-free` 再接其後而為最末；既有 `oc:` 與 `ocgo:` 條目之內容與相對順序不動（含 `iceman-free`、`iceman-contributor-free` 等先前依隱私分組定序者，屬歷史沿革）。**官方〈Privacy〉原文（2026-12-13 讀取；可送何種資料由使用端自行決定，本套件不代為取捨）**：`muse-ember`「Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.」；`subq-savant`「SubQ Savant 1.4 Free: Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.」；`flint-v1.1-free`「Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.」；既有 `iceman-free`「Iceman Free: During its free period, collected data is retained and used to improve the model.」；Go 版 `subq-savant`（〈Go privacy〉）「No data training: your prompts and completions are not used to train models, but requests are retained and may be reviewed by the provider to detect misuse.」；Go 版 `muse-ember`（〈Go privacy〉）「Muse Ember 1.1 Free: Free for a limited time. No data training: your prompts and completions are not used to train models. Data is retained for 30 days. Availability is limited to regions permitted by Meta’s Geographic Use Policy.」。③**實測**（opencode 1.19.6，條目原樣、匿名或金鑰、唯讀鎖、逾時 120 秒，只送無意義測試內容）：三條 `oc:` 皆簡答、推理題、read 工具讀相對路徑正確，寫檔金絲雀未落地；脈絡長度（針在乾草堆，由伺服器自判）——`muse-ember` 至 1,029,714 token 答對（伺服器實際上限 1,048,570，略低於型錄 1,048,576）、`subq-savant` 至 1,006,857 token 答對（**只測到約 100 萬，未測到型錄上限 4,194,304**）、`flint-v1.1-free`（dai1139b 補測）條目原樣 109,261 token、245,941 token（型錄上限之 93.8%）與 252,781 token（96.4%）皆答對，輸入 260,461 加 completion 上限 8,000 共 268,461 token 時伺服器回 400 `ContextOverflowError`——**伺服器實際上限即型錄 262,144，且「輸入加 completion 上限」合計不得超過**，條目原樣（`outputTokenMax: 32000`）實測 224,581 token 答對，可用輸入約 230,144 token（推論值）；匿名 REST 三者與對照組皆回 429 `FreeUsageLimitError`，無法區分，故不收 `zen:` 版；`ocgo:opencode-go/subq-savant-1.4-free` 以已訂閱金鑰簡答、推理題、read 通過，寫檔金絲雀被唯讀鎖擋下。④**`ocgo:opencode-go/muse-ember-1.1-free` 之收錄**（dai1139c 改寫；dai1139 當時未收）：dai1139 當日兩把已訂閱金鑰各實測皆回 `Model access is disabled`（金鑰所屬工作區之 Go 模型存取設定未開此模型，非額度、非下架），依帳本 R-OCGO-1⑩ 當時不收；dai1139c（2026-12-13）以第一把金鑰依條目原樣實測四項（簡答、推理題、read、寫檔金絲雀）皆通過（簡答 4.0 秒回 OK、推理題 4.2 秒答對、read 5.6 秒正確、寫檔金絲雀 8.8 秒未落地），收為 `ocgo:` 群最末條，第二把金鑰未用；兩次結果之差異原因未查明（推測為工作區之 Go 模型存取設定其間已開，未證）；脈絡長度未重測，引同名 `oc:` 版 1,029,714 token 答對；官方〈Go privacy〉限 Meta 地理使用政策允許之地區（原文見上），可送何種資料由使用端自行決定，本套件不代為取捨。⑤**使用上限**：`muse-ember-1.1-free` 官方載明僅限部分地區供應，且與 `subq-savant-1.4-free` 皆各有每日請求上限，`subq-savant-1.4-free` 為 beta；三者皆限時免費，日後可能撞額度或下架（屆時依第 123、124 條之流程）。⑥內建 providers 37 → 38 條（其中 `ocgo:` 7 → 5 條、`oc:opencode/*` 7 → 10 條；未設 `OPENCODE_GO_KEYS` 者 30 → 33 條），另 dai1139 至 dai1139b 之未發布中間態曾為 41 條，dai1139c 移除 4 條付費款後為 38 條，對已發布 1.0.153 之淨增為 1 條；其餘條目之 id、內容與相對順序零改動；全取者遞補鏈淨多一條（新增 5 條、移除 4 條；未設 Go 金鑰者多三條）。下游若以目錄導出免費名單（如評比工具之預設免費模型清單），新條目會自動納入；可送何種資料由使用端自行決定，本套件不代為取捨；自備名單者請自行增補。⑦**`tidepool-alpha-free` 重測仍失敗（不收）**（dai1139b，依常設規則逐項重測；2026-12-13、opencode 1.19.6）：CLI 簡答 79.9 秒、推理題 72.6 秒、read 71.7 秒、寫檔金絲雀 74.1 秒，皆以離開碼 1 結束（`errorType: 'exec'`，「Upstream request failed: Model is unavailable.」，CLI 內部重試約 70～80 秒後放棄）；匿名與第一把 `OPENCODE_KEYS` 金鑰之 REST 各 2 次皆約 0.3～0.5 秒回 HTTP 400 `server_error`（同訊息），對照組 `big-pickle` 為 429。CLI 型錄列有而 Console 型錄不列；失敗原因是上游不可用而非隱私考量，故不收。⑧**移除 4 個付費 `ocgo:` 條目**（dai1139c；2026-12-13；Breaking change）：`ocgo:opencode-go/minimax-m3.1-flash`、`ocgo:opencode-go/qwen3.8-flash`、`ocgo:opencode-go/mimo-v2.6-flash`、`ocgo:opencode-go/muse-spark-1.3-contributor`。依據：使用者 2026-12-13 裁定「非免費,除 muse 外 CP 值不如 deepseek;muse 不是免費即不收」；此 4 條自 2026-11-30 實測即回 `Model access is disabled`（當時註明「能否成功未證、條目保留待裁示」），兩個工作區皆回 `Model access is disabled`，故依裁定移除。官方 Go 型錄（匿名 GET `https://opencode.ai/inference/go/v1/models`，2026-12-13；每百萬 token 美元，入／快取讀／出；月額為全部 Go 模型共用額度下「只用該模型時」之月額）：`deepseek-v4.1-flash` $0.15／$0.003／$0.60、月額 $100（平日 UTC 01-04 與 06-10 計價 ×2）；`mimo-v2.6-flash` $0.14／$0.0028／$0.28、月額 $60；`qwen3.8-flash` $0.15／$0.016／$0.47、月額 $30；`minimax-m3.1-flash` $0.15／$0.015／$0.60、月額 $20；`muse-spark-1.3-contributor` $0.10／$0.002／$0.20、月額 $60（以訓練資料換折價）。**改前**：`pick` 指名這 4 個 id 者展開為條目（有 `OPENCODE_GO_KEYS` 時；工作區未開該模型時實際呼叫回 `Model access is disabled`）；全取而備齊 Go 金鑰者遞補鏈含此 4 條。**改後**：這 4 個 id 列入 `missing`（不拋錯、附拼寫提示 `hints`），全取者遞補鏈少此 4 條；`patch` 指名此 4 個 id 者靜默無作用；其餘條目之內容與相對順序零改動。**使用端須做**：自備之 `pick` 清單、遞補鏈設定或條目對照表若列此 4 個 id，請移除或改用仍在之 `ocgo:opencode-go/deepseek-v4.1-flash`（付費）、`ocgo:opencode-go/glm-5.3-flash`（付費）或免費款（`ocgo:opencode-go/iceman-contributor-free`、`ocgo:opencode-go/subq-savant-1.4-free`、`ocgo:opencode-go/muse-ember-1.1-free`）；以 `missing` 判定缺漏者留意此 4 個 id 現在會出現於其中；下游若以目錄導出 Go 條目名單，請同步剔除此 4 條。

**1.0.154（dai1139c，排程第 1144 項(a)，2026-12-13；`getQuotaClaude` 之 `usedPercent` 改取端點之精確值。**含行為改變（Breaking changes）**：Claude 窗口之 `usedPercent`／`remainingPercent` 由整數變為可帶小數，窗口新增 `lockedReason` 欄）**：
126. **`getQuotaClaude` 之已用百分比改取精確值，並新增 `lockedReason`**（帳本 R-QUOTAPREC-1）：①**問題**：Anthropic 額度端點之整數百分比為**無條件進位**——2026-12-13 本機唯讀實查，同一回應 `limits[]` 之 `percent` 為 74 而 `percent_precise` 為 73.4，頂層舊欄位亦然（`seven_day.utilization` 74、`utilization_precise` 73.4）；修前 `usedPercent` 取整數欄位，故高估至多 1 個百分點，且「73.4% 實際尚有餘裕」與「74%」於呼叫端之整數門檻比較（如 `>= 74`）判定不同。②**改前**：`usedPercent` 恆為整數（取 `percent`／`utilization`），`remainingPercent` 亦為整數，例 74／26；窗口無 `lockedReason` 欄。**改後**：`usedPercent` 取精確值（`limits[]` 之 `percent_precise`、頂層舊欄位之 `utilization_precise`；端點給小數一位），`remainingPercent` 由其推得（四捨五入至小數 2 位，例 73.4／26.6）；**精確值只在為有限之 number 時才採**，字串（`'73.4'`）、`NaN`、`Infinity`、`null`、缺漏皆不採而退回整數欄位（即修前之行為，此時仍屬進位值、可能高估至多 1 個百分點），精確值為 `0` 即取 `0`；其餘窗口欄位（`key`、`label`、`windowSeconds`、`resetAt`、`scope`、`active`）不變。窗口新增 `lockedReason`（字串，**Claude 窗口獨有**，Codex、agy 之窗口形狀不變）：只有頂層舊欄位帶 `locked_reason`，值為字串才取、否則空字串；`limits[]` 端點無此欄，恆為空字串；頂層舊欄位之 `severity` 為字串即用，否則由 `usedPercent` 推導（沿用既有規則）。③**到 100% 不等於伺服器已拒絕**：確知額度用盡之訊號是推論回應之標頭 `anthropic-ratelimit-unified-status: rejected`（Claude Code 以 `--output-format stream-json` 輸出時為 `rate_limit_event.rate_limit_info.status`）；`getQuotaClaude` 只讀額度端點，讀不到該訊號，故窗口 `usedPercent: 100`、`severity: 'exhausted'` 只是端點之用量讀數，**不證明**下一次請求會被拒（亦不證明不會）；用 100% 當「已用盡」之門檻者須自行承擔誤擋或誤放。④**使用端須做**：以整數門檻比較者（`usedPercent >= N`、`remainingPercent <= N`）無須改，語意只變得略寬鬆（同一用量下 `usedPercent` 不高於修前）；以 `===` 比對整數、以字串化或 `Number.isInteger` 判斷、或把數值直接排版進固定欄寬之顯示者，請改容許小數（`usedPercent` 可能是 73.4）。⑤**跨套件使用端盤點**（Grep 同機全部自有套件原始碼目錄下呼叫 `getQuotaClaude` 或讀其窗口者；只讀、未改他套件）：`w-manage-ai` `src/claudeRotate.mjs`（約第 20、26、41 行）、`w-trade-adaptivess` `src/arsi/dispatchers.mjs`（約第 165 行 `pctOf`、199、705、781～792 行）與 `src/tools/quota.mjs`（約第 44 行）皆為數值之整數門檻比較，仍正確且略寬鬆；顯示字串現會帶小數，`w-trade-adaptivess` 內「進位後之顯示值」之說明部分過時，由該套件維護方自行更新；其餘套件無使用。⑥測試：`test/unit-getQuotaClaude.test.mjs` 新增 12 案（前 8 案釘住新行為：`limits[]` 與頂層舊欄位各：精確值優先與 `remainingPercent` 由其推得、無效精確值〔字串、`NaN` 字串、`null`、`Infinity`〕退回整數欄位、精確值 0 取 0、只有精確值亦可用；`limits[]` 之 `lockedReason` 恆為空字串；頂層 `lockedReason` 非字串取空字串；頂層 `severity` 有給即用，精確值 99.6 不再被推導為 `exhausted`；僅有整數欄位之既有夾具行為不變；後 4 案為 mutcheck 補案，釘住 `limits[]` 與頂層舊欄位各窗口欄位之傳遞〔`key`、`windowSeconds`、`resetAt`、`scope`、`active`、`severity`〕與欄位缺漏之預設，屬修前即存在之行為），夾具 `test/tools/fakeServerForQuotaTest.mjs` 新增 `FIXTURES_CLAUDE_PRECISE`。

**1.0.155（dai911 與 dai911b，排程第 911 項，2026-12-13；對外入口之 `opt` 一律只讀一般物件之自有屬性，給了而非一般物件即拒絕。**含行為改變（Breaking changes）**：下列入口對「給了而非一般物件」之 `opt` 由「當作 `{}` 或讀其繼承鍵」改為拒絕；三個工作流函數之失敗結果新增 `errorType: 'params'` 欄）**：
127. **對外入口之 `opt`：只讀自有屬性、給了而非一般物件即拒絕**（帳本 R-OWNOPT-1；dspec〈輸入參數之檢測機制〉V4、V5、V11、K3、K9）：①**改前**：多數入口以 lodash `get` 讀 `opt`（連原型鏈上之鍵一併讀到），`opt` 為字串、數字、陣列、類別實例、`Object.create(…)` 之物件、`Map` 等時多被當作 `{}`（退回預設執行檔、預設端點、預設帳號與預設金鑰環境變數）或讀到繼承而來之 `exe`、`key`、`baseURL`、`env` 等。②**改後**：`undefined`、`null` 為未給（照舊）；一般物件與無原型物件照舊；**其餘一律拒絕**（原始值〔字串、數字、布林、`Symbol`、`BigInt`〕、陣列、類別實例、`Object.create(…)` 之物件、`Map`、函數、已撤銷之 `Proxy`）：**派工、額度、探測、Go 用量、目錄類入口回 `ok: false`、`errorType: 'params'`，不起子行程、不送請求、不寫檔**；同步工廠與函數 throw（訊息固定為 `invalid opt: must be a readable object`，建構類加前綴如 `createAiCaller: `、`dispatchAiWkf: `、`createFileStore: `、`createUsageCounter: `）；訊息不回顯該值。③**只讀自有屬性、每鍵一次**：由原型或類別帶進來之設定（`Object.create({ exe })`、類別之原型方法或 getter、被污染之 `Object.prototype` 上之同名鍵）不再被最外層 `opt` 讀到；讀得之值以快照交內部，其後之展開、`omit`、轉傳下層讀快照而不回頭讀原物件（getter 只被呼叫一次）。④**鍵層**：派工類入口讀其**全部**自有鍵，任一自有鍵之 getter 拋錯或 `ownKeys` 拋錯即 `params`（修前多視為未給或直接拋出）；**值層不變**：一般鍵給了而值無效（如 `timeoutMs: 'abc'`、`-1`、`0`）照舊視為未給、取預設，不因本項改為拒絕。⑤**涵蓋之入口**（共 27 個實作檔、29 處）：`dispatchClaude`、`dispatchCodex`、`dispatchOpencode`、`dispatchAntigravity`、`dispatchAi`（經所選轉接器）、`dispatchApiAnthropic`、`dispatchApiOpenaiCompat`、`dispatchApiOpenaiResponses`、`dispatchApiTypesafeSystemone`、`dispatchAiFallback`（失敗結果另帶 `tried: []`）、`createAiCaller`（建構與 `callAI` 逐次選項）、`dispatchAiWkf`（工廠與 `callAi`、`runFanout`、`runRolePipeline`、`runFanoutPipeline`）、`probeAnthropicKeys`、`opencodeGoUsage`；`getQuotaClaude`、`getQuotaCodex`、`getQuotaAntigravity`、`filterOpencodeFree`、`resolveProviders`、`resolveCatalogue`、`createFileStore`、`createUsageCounter` 於先前輪次已只讀自有屬性，本項把「原始值與陣列視為 `{}`」之舊契約改為拒絕（取代第 117 條該句；`splitKeys` 與 `makeArrayCoverageValidator` 例外，見⑦）。⑥**三個工作流函數（`runFanout`、`runRolePipeline`、`runFanoutPipeline`，含經 `dispatchAiWkf` 綁定者）之失敗結果新增 `errorType: 'params'`**：新欄位，既有欄位（`ok`、`result`、`error`、`totalMs` 等）不變，僅於最外層 `opt` 不合格時出現。⑦**例外**：`makeArrayCoverageValidator` 之原始值與陣列仍視為未給（其鍵不涉安全、寫入目標、憑證去向或計費；修前契約由 `test/unit-makeArrayCoverageValidator.test.mjs` 釘住），類別實例、`Object.create(…)` 之物件、`Map`、函數與已撤銷之 `Proxy` 仍拒絕（`TypeError`）；`splitKeys`（純函數，契約為不拋錯，其唯一之鍵 `splitSemicolon` 只決定呼叫端自己所給字串如何切分）與 `parseIndexList` 維持寬鬆：不合格之 `opt` 照舊視為未給（`unit-exportHelpers` 釘住 `splitKeys`）。⑧**不在本項（另立）**：`opt` 內之巢狀物件（`env`、`body`、`headers`、`spawnGate`、`quotaGate`、`defaults`、`callOpt`、provider 條目）之原型鏈讀取，與本庫內部交接之選項物件於 `Object.prototype` 被污染時讀到繼承鍵（例：污染 `validate` 後派工函數回 `errorType: 'validation'`）。⑨**使用端須做**：以類別實例或原型帶設定者，改傳一般物件（`{ ...instance }` 只取自有可列舉鍵，原型方法與 getter 不會帶入，須自行列出所需之鍵）；以字串、數字、陣列或 `Map` 當 `opt` 者改傳一般物件或不給；以物件字面值、展開（`{ ...base, key }`）與無原型物件組 `opt` 者不受影響（本機 6 個使用本套件之自有套件之呼叫點逐一盤點，皆屬此類；技能附帶之派工腳本範本與未納入盤點之使用端專案未查，升版前請自行檢查）。⑩測試：新增 `test/unit-ownOptEntrances.test.mjs`（122 案：27 個入口之未給、拒絕、只讀自有屬性、鍵層、值層不變、例外、每鍵只讀一次；修前鏡像 66 紅／56 綠，56 綠為行為本就不變之釘住）；原釘住舊行為之 6 案（`unit-createAiCaller` 2、`unit-resolveCatalogue`、`unit-safeOpts`、`unit-wsemiSwap` W5、`unit-opencodeGoUsage`）改寫為新契約，未刪案。

**1.0.156（dai1158，排程第 1158、1159、989 項，2026-12-14；第 127 條⑧所列「另立」之兩項：巢狀物件與內部交接物件之自有屬性讀取；另含各層合併時 `undefined` 視為未給、一般鍵之 `debug` 除錯提示。**含行為改變（Breaking changes）**：各層合併處，後一層之值為 `undefined` 之鍵改為「視為未給、保留前一層之值」（②）；巢狀物件不可讀時之訊息改為固定詞彙，不再轉述例外文字（①）；其餘不改變 `opt` 之可用形式與公開結果之形狀）**：
128. **巢狀物件與內部交接物件只讀自有屬性；合併時 `undefined` 視為未給；`debug` 時一般鍵無效有提示**（帳本 R-OWNOPT-1 延伸、R-USERFN-1；dspec〈輸入參數之檢測機制〉V4、V11、V20、K3、K9）：①**巢狀物件**（`env`、`body`、`headers`、`spawnGate`、`quotaGate`〔Go 與訂閱類兩套〕、`defaults`、`callOpt`、`integrate` 與階段規格、provider 條目）：逐個以測試釘住「原型鏈上之鍵（`Object.create({ 鍵 })`、類別之原型存取器與方法）不被讀到、getter 型自有鍵每鍵只讀一次、類別實例只取其自有可列舉字串鍵、原始值與陣列與函數依各鍵既有處置（`env`、`body` 給了而非物件以 `params` 拒絕；`headers`、`defaults`、`callOpt`、`spawnGate`、`quotaGate` 視為未給）」；其中修前即正確者（解析形式本身）以釘住保留，**本輪修正者**：`readCallerObj` 回傳之快照改為無原型物件，讀不到時之訊息為固定詞彙（`<名> is not readable: a property is unreadable`，不轉述例外文字）；`resolveSpawnGate`、`resolveQuotaGate`、`resolveSubQuotaGate` 於巢狀物件**未給**時，其後讀 `pid`、`ticketDir`、`images`、`log`、`now`、`state`、`readers`、`usage` 等不再讀到被污染之 `Object.prototype` 同名鍵（修前回退物件為一般物件）；`spawnGate.state` 判定是否為狀態物件時 `mutex`、`queue` 只認自有鍵。②**合併時 `undefined` 視為未給**（K3）：同一工廠內，後一層之值為 `undefined` 之鍵不蓋掉前一層之值，函數與其他值照常覆寫；涵蓋 `dispatchAiWkf` 之 `defaults` ← `callAi` 逐次設定、`runFanout`／`runRolePipeline`／`runFanoutPipeline` 之 `defaults` ← `callOpt` ← 名額規格（`agents[i]`）、整合規格（`integrate`）與階段規格、`dispatchAiFallback` 之共用設定 ← 條目、`mergeCatalogue` 之同 id 逐欄覆蓋、`resolveCatalogue` 與 `resolveProviders` 之 `patch`、`getQuotaCodex`、`runExecCli`（本庫共 24 處以 `mergeOwn` 合併，分布於 11 檔；其餘為合併結果不涉 `undefined` 者，如把已讀得之 `env` 併入）。**使用端須注意**：修前以 `{ validate: undefined }` 或 `{ timeoutMs: undefined }` 蓋掉共用預設者，現在蓋不掉（前一層之值保留）；要關閉某項功能者，依各鍵既有之關閉值（如 `quotaGate: false`、`spawnGate: false`），不靠 `undefined`。③**內部交接物件**（第 1159 項）：本庫內部把選項物件交給下一層時，於 `Object.prototype` 被污染之下，未給之鍵不得讀到繼承鍵（例：污染 `validate` 後派工函數回 `errorType: 'validation'`；第 127 條⑧所述）。涵蓋 `runExecCli`（入口快照；`validate`、`env`、`cwd`、`input` 與全部轉傳 `execCli` 之鍵）、`logAiOutcome`、`createAiEventLogger`、`coolEntry`、`coolingOf`、`cliSpawnGate`（入口快照）、`checkAgyStdinSupport`、`getQuotaAntigravity`，公開結果之形狀不變（輸出一律為一般物件）。**wsemi `execCli` 以 rest 解構取一般物件 `onceOpt`，其讀 `cwd`、`input`、`env`、`validate`、`onStdout`、`onStderr`、`maxBuffer`、`exitGraceMs`、`stopRetryIf`、`beforeRetry`、`onTrace` 十一鍵會讀到原型鏈**：本套件於三處呼叫邊界以 `execCliOpt`（`src/ownObj.mjs`）把未給之鍵補為自有 `null` 遮住（暫行；已列 wsemi 擴充提案於 `sgud/feedback/feedback.md`，由 wsemi 提供「只讀自有屬性」之入口快照後移除）。④**一般鍵之 `debug` 除錯提示**（第 989 項）：`opt.debug === true` 時，`readOwnOpt` 之一般鍵（`timeoutMs`、`userAgent`、`originator`、`providerTimeouts`、`splitSemicolon`、`stamp`、`onReject`）若「給了而無效」（格式不符或讀取拋錯；下游照舊視為未給取預設），對**每個鍵每個行程至多一則**輸出 `[w-dispatch-ai <入口>] invalid opt.<鍵>: must be <格式>, ignored`，訊息只含入口標籤、鍵名與格式描述（程式常數），**不含傳入之值**（V20）；出口為 `opt.funLog`（以 `(msg, { fn, reason, key })` 呼叫），未給則 `console.warn`；未給、`null`、有效值、`debug` 非 `true` 皆不提示；嚴格鍵之拒收訊息不變。⑤測試：新增 `test/unit-ownObj.test.mjs`（20 案：自有快照、合併、省略、單鍵讀取之契約；修前無此模組，整檔載入失敗）、`test/unit-ownOptNested.test.mjs`（47 案；修前鏡像 18 紅／29 綠，29 綠為修前即正確之釘住）、`test/unit-ownOptPollution.test.mjs`（46 案；修前鏡像 37 紅〔含 P4 組 `before` 之 1 個 hook 失敗，其下 2 案因而未執行〕／8 綠）、`test/unit-ownOptSites.test.mjs`（26 案，逐站：每案只動一個站點之輸入；修前鏡像 24 全紅，另 2 案為原生變異核查之補案：內部交接物件不可讀時之固定訊息）、`test/unit-readOwnOptDebug.test.mjs`（10 案；修前 6 紅／4 綠）、`test/tools/pollutedProtoForTest.mjs`（污染 `Object.prototype` 之輔助，於 `finally` 與 `after` 還原並回驗）；`unit-userFnHostile`、`unit-dispatchClaude`／`Codex`／`Opencode`／`Antigravity`、`unit-dispatchApiAnthropic`、`unit-dispatchClaudeKey`、`unit-subQuotaGate`、`unit-probeReadable`、`unit-envExesValues`、`unit-patchCatalogueConfig` 中釘住舊行為之案依新契約改寫（案數未減；僅 `unit-dispatchClaudeKey` 之 R05 一案因訊息改為固定詞彙而改標題）；盤點型測試 `unit-castTimerMs`（站點全集加 `readOwnOpt.mjs`）、`unit-redactSites`（站點全集加 `describeNonJsonBody.mjs`）同步。
**1.0.156（dai1158，排程第 649 項，2026-12-14；REST 轉接器之非 JSON 診斷不外顯含機密值前綴之 hex；`readEnvFile` 新增 `opt.missing`。**行為改變**：四個 REST 轉接器於 HTTP 200 而本體非 JSON 時之錯誤訊息，在本體前綴含本次請求所用之機密值時不再附 hex）**：
129. **①REST 非 JSON 診斷不附含機密值前綴之 hex；②`readEnvFile` 之 `opt.missing`**：①`dispatchApiAnthropic`、`dispatchApiOpenaiCompat`、`dispatchApiOpenaiResponses`、`dispatchApiTypesafeSystemone` 於 HTTP 200 而本體非 JSON 時，錯誤訊息（`INVALID_RESPONSE: body is not JSON (…)`）原附「位元組數、前 16 位元組之 hex、`content-encoding`、`content-type`」；hex 是同一內容之另一種編碼，文字遮罩比對不到，伺服器回顯金鑰時其前綴會原樣外顯。**改為**：本體前綴（前 16 位元組）與本次請求所用之任一機密值（金鑰、權杖；含其變體：原值、去頭尾空白、去 `Bearer ` 前綴〔不分大小寫〕、JSON 跳脫形；比對不分大小寫，沿用 `redactText` 之同一遮罩實作，不另寫）重疊時不附 hex，改附固定說明 `first bytes omitted: body prefix overlaps a credential used for this request`，訊息其餘部分（`BODY_NOT_JSON` 前綴、位元組數、`content-encoding`、`content-type`）不變；不重疊者照舊附 hex（排查壓縮漏標 `Content-Encoding` 之用途不變）。②`readEnvFile(file, opt)` 新增 `opt.missing`：`'empty'`（預設，**行為不變**：讀不到〔不存在、無權限、是資料夾、其他讀取失敗〕回空物件）或 `'throw'`（讀不到即 throw 固定訊息 `readEnvFile: env file is not readable: <原因>`，原因只分 `file not found`、`permission denied`、`path is a directory`、`read failed` 四類，不含路徑與系統例外原文）。**設計理由**：預設回空物件，是因金鑰缺失由 `resolveProviders` 之 `skipped` 機制回報（部分供應商無金鑰不應升級為整體啟動失敗）；但對「整個金鑰檔必須在」之呼叫端（單機部署、CI 之唯一金鑰來源），缺檔（路徑打錯、部署漏檔、權限不足）回空物件會被其後之 `skipped` 吞成「全部條目缺金鑰而停用」，與「金鑰檔本來就只放部分供應商」無從分辨，故提供 `'throw'` 使故障當場現形。`missing` 為**嚴格鍵**（K3 之例外：安全相關）：給了而非 `'empty'`、`'throw'` 者拋錯、不當成未給（拼錯如 `'throws'` 靜默退回 `'empty'`，恰使呼叫端以為已設防）；`opt` 給了而非一般物件亦拋錯；檔案讀得到而內容為空者兩者皆回空物件。③測試：新增 `test/unit-describeNonJsonBodySecret.test.mjs`（25 案：單元層之重疊判定〔本體以金鑰起頭、前置空白與換行、`Bearer` 大小寫、金鑰大小寫、起於第 16 個字元內、跳脫形〔含起點與尾端之界線〕、機密值長度下限、含控制字元機密值之解碼視窗、無金鑰〕與四個 REST 轉接器之端到端；修前鏡像 16 紅／5 綠，另 4 案為原生變異核查之補案，其中「解碼視窗」案於補案時為紅，揭出解碼視窗以 4 倍機密值長度計會截斷含控制字元機密值之 JSON 跳脫形〔每字元 6 位元組〕而漏判，已改 6 倍）、`test/unit-readEnvFileMissing.test.mjs`（8 案；修前 6 紅／2 綠，2 綠為預設行為不變之釘住）。
**1.0.156（dai1158，排程第 767 項，2026-12-14；OpenCode Go 用量端點「官方文件未載」之敘述改依官方頁原文。**無行為改變，僅註解與文件**）**：
130. **OpenCode Go 用量端點之敘述改依官方 Go 頁原文**：官方 Go 頁（`https://opencode.ai/docs/console/go/`，2026-12-14 重讀；原 `/v2/docs/console/go/` 301 轉址）〈Usage〉節已載用量端點：`curl https://opencode.ai/inference/go/v1/usage -H "Authorization: Bearer <token>"`、與 Go 相同之金鑰、回應 `{ "usage": { "rolling", "weekly", "monthly" } }`（每個限額一個 meter，含 `status`〔`ok`，用盡後 `rate-limited`〕、`percent`〔0～100 整數〕、`resetsAt`〔ISO 8601〕）、無有效金鑰 HTTP 401、Go 不涵蓋之金鑰 HTTP 403（例：`EntitlementError`）。本 README、`src/providers.mjs`、`src/opencodeGoUsage.mjs` 原寫「端點不在官方文件內、為實測所得、非官方承諾」為 2026-11-03 之事實，已改為「已載於官方 Go 頁〈Usage〉節」並附網址與重讀日；**只寫頁面文字所證者**，該節未載者（`/zen/go/v1/usage` 路徑別名、其餘路徑回 404、`x-api-key` 回 401、撞限後實際何時恢復、端點自身之 429 行為）仍標為 2026-11-03 起之本機實測、非官方承諾。同批更正 `src/providers.mjs` Argon 條目註解之「全取鏈中五條 agy 條目相鄰、連續逾時 5 次」：五條為 2026-11-13 新增 Hydrogen 時之數，現行目錄為七條（連續逾時 7 次）。守門測試 `unit-providersOpencodeGoDocs`（用量端點、檔頭、README 三案）與 `unit-providersHydrogenDocs`（相鄰數改取自現行目錄計算，不寫死）改守新句並斷言舊句不再出現，未放寬（修前鏡像 4 紅，現行 54 綠）。

**1.0.157（dai1148c，排程第 1148 項重測，2026-12-14；新增內建條目 `ocgo:opencode-go/beam-contributor`，會以請求資料訓練。**含行為改變（Breaking changes）**：`pick` 指名此 id 者由列入 `missing` 改為展開為條目；全取而備齊 Go 金鑰者之遞補鏈在 `ocgo:` 群最末多一條；內建 providers 38 → 39 條）**：
131. ①**新增內建條目 `ocgo:opencode-go/beam-contributor`**（帳本 R-OCFREE-2⑦⑧、R-OCGO-1⑩；使用者常設規則：有免費模型即自動實測並收錄，不因訓練字樣而不收、排後或限制；2026-12-13 dai911b 當時因 `Model access is disabled for beam-contributor in this workspace` 依 R-OCGO-1⑩ 不收並列待測，本次重測通過）。**改前**：`pick` 指名此 id 者列入 `missing`；全取而備齊 Go 金鑰者之遞補鏈不含此條。**改後**：有 `OPENCODE_GO_KEYS` 時 `pick` 指名者展開為條目（缺該變數時列入 `skipped`，不拋、不影響其餘條目）；全取者之遞補鏈在 `ocgo:` 群最末多一條（`muse-ember-1.1-free` 之後、`agy:` 條目之前；備齊 Go 金鑰者多一次嘗試，未設 Go 金鑰者不受影響）。條目欄位同其餘 `ocgo:` 條目：`provider: 'opencode-go'`、`envVar: 'OPENCODE_GO_KEYS'`、`detectTruncation: true`、`config.permission` 防寫、帶 `--variant high`（型錄檔位 low／medium／high／xhigh／max），不設 `outputTokenMax`、不覆寫 `limit`。②**【訓練資料】本模型會以請求資料（提示詞與回應）訓練模型**（條目註解首段以【訓練資料】標註）：官方 Go 頁〈Privacy〉原文（2026-12-14 讀取 `https://opencode.ai/docs/console/go/`）「Beam Contributor: Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.」；官方〈費用〉另載不可用之國家與地區清單（含 China〔含香港與澳門〕、Russia 等，原文逐字見 `src/providers.mjs` 條目註解）；工作區須開「Allow paid endpoints that train on request data」。**是否使用此條目、可送何種資料，由專案方／使用方自行決定，本套件不代為取捨**（依使用者 2026-12-14 指示，本套件只標註、不排除、不排後、不限制可送內容；同 `ocgo:opencode-go/iceman-contributor-free`）。③**實測**（opencode 1.19.6，條目原樣、第一把金鑰 key#1、防寫、逾時 120 秒、合成無害內容，共 11 次模型呼叫）：簡答 5.6 秒回 OK（重測 3.6、3.8 秒，中位數 3.8 秒，為 `ocgo:` 群內最快）、推理題 3.7 秒答對（122；重測 3.6 秒答對 109）、read 工具讀相對路徑 5.4 秒正確、寫檔金絲雀 6.6 秒被防寫擋下未落地（`ok: false`、`errorType: 'denied'`、`deniedTool: 'bash'`），簡答 3 次、推理題 2 次、read 1 次共 6 次全對、0 失敗。**脈絡長度**（針在乾草堆，由伺服器自判）：總 token 284,643（型錄上限 1,048,576 之 27.1%）與 891,562（85.0%）答對（12.5、26.2 秒；未見脈絡壓縮），約 100.3 萬 token 被伺服器拒（10.1 秒，400 `context_length_exceeded`：「maximum context length is 1048576 tokens. However, your input and output limit come to at least 1131133 tokens」）。伺服器以「輸入＋max_tokens ≤ 型錄 context」驗請求，條目原樣之 max_tokens 為 `dispatchOpencode` 預設 128000，故可用輸入約 92 萬 token（1,048,576 − 128,000＝920,576，推論值，未逐點二分；已證 89.2 萬答對、約 100.3 萬被拒）；要送更長輸入者以 `patch` 把 `outputTokenMax` 調低（同一輸入 1,008,991 token〔型錄上限之 96.2%〕以 `outputTokenMax: 32000` 答對，21.5 秒）；條目不預設調低、不覆寫 `limit`（同 `ocgo:opencode-go/muse-ember-1.1-free`）。④**用量**：呼叫前後各階段皆讀 `opencodeGoUsage`，key#1 三視窗 rolling 0%／weekly 0%／monthly 81%、key#2 0%／0%／28%，全程不變（未計入可見額度，與官方 Limits 表 Go、Go Plus 皆 ∞ 相符）；dai911b 於 12-13 兩把金鑰皆回 `Model access is disabled`，本次 key#1 通過、key#2 未用，兩次結果之差異原因未查明（推測為該工作區設定其間已開，未證）。⑤**位置**：依 R-OCFREE-2⑦ 新收條目接在 `ocgo:` 群最末，既有 5 條之內容與相對順序零改動；依實測之速度與正確性本可排前，但既有條目不重排。⑥**條數**：內建 providers 38 → 39 條（`oc:` 11 條不變、`ocgo:` 5 → 6 條；未設 `OPENCODE_GO_KEYS` 者 33 條不變）；公開 Go 型錄 2026-12-14 仍 37 個（已收 6、未收 31：對話類 25、決策類 3、嵌入類 3）。⑦**下游影響**（只讀盤點、未改他套件）：評比工具 `w-knowledge-capture` 之 `benchKit.mjs` 以 `freeModelsOf` 自目錄導出預設免費名單，該函數排除訂閱類條目（id 以 `ocgo:` 起、provider 為 `opencode-go*`、或 `envVar` 為 `OPENCODE_GO_KEYS`，三者任一）且只收 id 或 model 含 `free` 者，故 `beam-contributor`（`ocgo:`、id 不含 free）**不會**自動納入其預設免費名單；自備 `pick` 清單、遞補鏈設定或名單者，如需此條請自行加入。**使用端須做**：此條目會以請求資料訓練，是否放入遞補鏈或 `pick`、可送何種資料請自行決定；全取而備齊 Go 金鑰者之遞補鏈多一條（前面各條皆失敗才輪到）。⑧**測試**：新增 `test/unit-providersBeamContributorGo.test.mjs`（18 案：條目整物件欄位與檔位表、位置、【訓練資料】首段與官方原文並與 iceman-contributor 之寫法一致、README 與本條數字和條目註解互核、`resolveProviders` 展開與 `skipped`、假 opencode 派工、條數 39／6／33、檔頭紀錄與 sgud 同步）；`unit-providersFreeStandingRule` 於 A2b 增 1 案而為 35 案；同步改 `unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoNewFree`、`unit-providersBeamFreeRemoved`、`unit-providersMuseSubqFlintFree`、`unit-providersOpencodeGoDocs` 之條數、清單、順序與字串（38 → 39、`ocgo:` 5 → 6）。

**1.0.158（lh1252，2026-12-15；新增內建條目 `claude:haiku-5.5`、`codex:gpt-6-luna`。**含行為改變**：全取（不給 `pick`）者之遞補鏈多兩條，且 codex 群之第一條由 `codex:gpt-5.6-luna` 改為 `codex:gpt-6-luna`；內建 providers 39 → 41 條）**：
132. ①**新增內建條目 `claude:haiku-5.5`**（kind `claude`、`model: 'claude-haiku-5-5'`，訂閱登入態，欄位比照 `claude:opus-5.5`）：置於 `claude:` 群最末（`claude:opus-5.5` 之後、codex 群之前）。原只有 API 計費版 `claude-api:haiku-5.5`、`anthropic:haiku-5.5`（兩者不變）。②**新增內建條目 `codex:gpt-6-luna`**（欄位、唯讀沙箱與強度 high 比照既有 codex 條目）：置於 codex 群最前、`codex:gpt-5.6-luna` 之前；`codex debug models`（codex-cli 0.174.0）仍列 `gpt-5.6-luna`（說明為 Legacy），故該條保留、內容不變；terra 之最新版仍為 `gpt-6.1-terra`（已內建）。③**改前**：`pick` 指名此二 id 者列入 `missing`。**改後**：展開為條目（皆無 `envVar`，不需金鑰）。全取者之遞補鏈於 `claude:opus-5.5` 之後依序多 `claude:haiku-5.5`、`codex:gpt-6-luna`；要維持原鏈者以 `pick` 自選。④**實測**（Claude Code 2.1.347、codex-cli 0.174.0，經 `dispatchAiFallback`、條目原樣、合成無害內容）：簡答、推理題、讀中文檔皆正確（haiku 4.4／2.6／3.2 秒，gpt-6-luna 5.4／5.3／16.6 秒）；要求寫檔皆未落地（haiku 因 Write 未開放、gpt-6-luna 因唯讀沙箱）；haiku 另以 `modelUsage` 確認服務模型為 `claude-haiku-5-5`。⑤**CLI 類失敗結果多一個 `failReason` 欄位**（隨 wsemi 升至 1.9.115）：凡由 wsemi `execCli` 產生之失敗（未能啟動、逾時、非零離開碼、被訊號終止）帶 `failReason`（`error`／`timeout`／`stuck`／`exit`／`signal`），未能啟動者另帶作業系統之 `errorCode`；本套件自判之驗證失敗（`OUTPUT_VALIDATION_FAILED`）同樣帶 `failReason: 'validate'`。參數檢核、守門、截斷等本套件自產之失敗不帶此欄。判別失敗類別仍以 `errorType` 為準，其值與原有各欄位不變；以整個結果物件逐欄比對者須納入新欄位。

**1.0.159（da1221、da1221b、da1221c，2026-12-15、12-16；隨 wsemi 1.9.115 收斂：CLI 類失敗改依 `failReason` 分類、opencode `doom_loop` 判為 `denied`、環境變數大小寫變體、數項殘留之固定詞彙與文件，以及外審後之修正。**含行為改變**：第 133 條①～⑥、⑧與第 134 條①～⑤、⑧所列各項；`errorType` 既有值之意義與內建條目不變）**：
133. ①**CLI 類失敗結果之 `errorType` 改依 `failReason` 判別**（帳本 R-FAILREASON-1；wsemi 1.9.114 起 `execCli` 失敗結果帶結構化欄位 `failReason`、`errorCode`，`errorCode` 只原樣交給呼叫端、不參與分類）：帶 `failReason` 者，逾時（`timeout`、`stuck`）、未能啟動（`error`，或結構上之未啟動）、驗證失敗（`validate`）不再比對 `error` 文字，其餘為 `exec`；`errorType` 之值與意義**不變**，差別只在「錯誤文字恰含 `TIMEOUT`、`ENOENT` 字樣而實際非該類」者（如非零離開碼而輸出文字含 `ENOENT`）不再被誤判為 `timeout`／`spawn`。api 類結果（REST 轉接器，無 `failReason`）與本套件合成之失敗結果照舊依 `error` 文字與結構。遞補層之暫時性判定、`failureKind`、`getQuotaAntigravity` 之逾時判定同改。②**opencode 之 `doom_loop` 判為 `denied`**（帳本 R-OCDENY-2）：opencode 見同一工具以相同輸入連續 3 次即詢問 `doom_loop`，非互動時自動拒絕並以離開碼 1 結束；修前此情形回 `errorType: 'exec'`，使用者看不出成因。**改後**：離開碼非 0、原本判為 `errorType: 'exec'`（非逾時、非驗證失敗、非啟動失敗）且限額偵測未判中（免費額度用盡、429 限流），而 stderr 有 `permission requested: doom_loop` 之拒絕簽章時回 `errorType: 'denied'`、`deniedRule` 為 `doom_loop (<工具名>)`，`error` 寫明成因與處置（於 `config.permission` 加 `doom_loop: 'allow'`，並以 `timeoutMs` 收住真迴圈）；`continueLoopOnDeny` 管不到此情形。其他權限類別於離開碼非 0 時仍為 `exec`（依據：其簽章行格式與離開碼語意只有 `doom_loop` 有實測證據，不擴大）。`dispatchAiFallback` 對 `denied` 整組跳過、不冷卻該條目，對此情形合宜（同規則下重試必再被拒）。③**環境變數大小寫變體**（Windows，環境變數名不分大小寫而 `env` 物件可同時含 `Foo` 與 `FOO`）：`outputTokenMax` 之環境變數偵測與 `dispatchClaude` 之繼承金鑰偵測，改取與子行程實際得到者相同之變體（字典序第一個，同 wsemi `getEnvValue`；修前取插入序第一個，兩者不同時偵測值與子行程所得不同）；`dispatchOpencode` 注入 `outputTokenMax` 而須刪除環境變數時，**大小寫變體全部刪除**（修前只刪一個）。④**`readEnvFile` 之讀檔改用 wsemi `fsReadText`**：錯誤碼對照（`file not found`、`permission denied`、`path is a directory`、`read failed`）不變；路徑須為非空字串且不含 NUL，**檔案描述子（數字）、`URL`、`Buffer` 路徑不再收**（視為讀取失敗，`missing: 'throw'` 時拋 `read failed`）。⑤**其餘行為改變**：`getQuotaAntigravity` 之暫存日誌檔名改由 wsemi `genTmpFilePath` 產生（前綴 `w-dispatch-ai-agy-`）；`dispatchCodex` 派工後之 `refs/codex/*` 清除（`cleanCodexRefs`）之 git 呼叫改經 `execCli`（逾時、`windowsHide`、環境移除 `GIT_DIR`／`GIT_WORK_TREE`／`GIT_INDEX_FILE` 不變；git 輸出超過 16 MiB 視為失敗，最佳努力，不影響派工結果）；`fetchQuotaJson` 對回應之 `content-length` 只收純十進位數字字串，其餘（`1e9`、`Infinity`、`0x10`、小數、含非數字字元者）**視為未給**而仍走串流上限（修前非數字得 `NaN` 而略過預檢，或 `1e9` 被當作超大本體直接拒絕）；各處金鑰、輸入之指紋標籤（`keyFingerprint`、額度閘門之帳號標籤）改經 `str2sha` 之包裝（輸出十六進位字串之格式與長度不變）。⑥**例外文字不再回顯（固定詞彙）**（dspec〈輸入參數之檢測機制〉V20、K9；承第 128 條①）：呼叫端之 getter、`toJSON`、標頭值 `toString`、`Proxy` 陷阱拋出之例外，其文字（可能含金鑰）不再寫進結果之 `error`：四個 REST 轉接器之 `body is not JSON-serializable: serialization threw (a toJSON, a getter, a BigInt or a circular reference)`、`headers is not readable: a header getter or a header value toString threw`（修前為遮蔽後之例外文字）、`dispatchOpencode` 之 `config is not JSON-serializable: …`（同詞彙）、`addDirs`／`keys`／`providers`／`opt`／`spec`／`provider entry`／安全相關 opt 之 `<名> is not readable: a property is unreadable`（修前附例外文字）。**維持不改**：REST 於 HTTP 200 而本體非 JSON 時之 `stderr` 診斷與 `validate` 拋錯之 `note`（經單一來源遮蔽，見第 129 條與〈validate 拋錯〉說明）。⑦**內部**（無使用端可見變化）：第 128 條③之 `execCliOpt`（`src/ownObj.mjs`）已不需要而移除（wsemi 1.9.114 起 `execCli` 只讀 `opt` 之自有屬性）；`ownGet`、`ownRead` 與其他快照函數一致，**不取不可列舉之自有鍵**（站點全集逐一核對，無站點須讀不可列舉鍵）；`ownObj.mjs` 為單一使用端、依 wsemi 收錄原則留在本庫，第二個自有套件需相同語意時再提。⑧**記錄接收函數（`log`）之成員查找**（`logAiOutcome`、`createAiEventLogger`）：沿原型鏈查找至 `Object.prototype` 之前，`Object.prototype` 上被污染之 `info`、`warn`、`log` 等同名成員**不再被當成記錄器之成員**；成員（含存取器）每行日誌只讀一次，`this` 為記錄器；以 `Proxy` 包成之記錄器照用。⑨**文件**：`readOwnOpt` 之 `keys` 與 `general` 差異——只列於 `keys` 者為嚴格鍵（讀取拋錯即回錯誤、不走 `opt.debug` 提示）；同時列於 `general` 者為一般鍵（讀取拋錯視為未給，`opt.debug` 為 `true` 時給了而無效提示一則）；本節各條之版號標題由「未發布」補上實際版號（1.0.127～1.0.158）。⑩**測試**：新增 `unit-failReasonClass`（40 案）、`unit-opencodeDoomLoop`（16 案）、`unit-envCaseVariants`、`unit-shaTag`、`unit-wsemiReuseDa`、`unit-fetchQuotaJsonContentLength`（7 案）、`unit-execCliOptRetired`、`unit-echoFixedVocab`（13 案），並於 `unit-ownObj` 增 O8 組（7 案）、`unit-readOwnOptDebug` 增 1 案；原釘住舊行為之斷言依新契約改寫（`unit-dispatchApiAnthropic`、`unit-dispatchApiRestRedact` S5、`unit-keyOptReject`、`unit-codexRefsClean` S4，以及移除 `execCliOpt` 之 `unit-ownObj`、`unit-ownOptPollution`、`unit-ownOptSites`），詳見 `sgud/state/state.md`。
134. **外審後之修正**（承第 133 條；da1221b，2026-12-16）：①**`filterOpencodeFree`**：最後防線之 `error` 改固定詞彙 `unexpected error (exception text withheld)`（修前附例外文字，可經查詢回傳物件之 getter 觸發）；注入之 `query` 拋錯者 `error` 仍為 `query threw: <訊息>` 供診斷，訊息先經金鑰樣式與 `Bearer` 等憑證樣式遮蔽（修前原樣）。②**`cliSpawnGate`**（主入口未匯出，只深層匯入可見）：守門本身之未預期例外（注入之 `now`、`sleep`、`state.mutex` 拋錯）回傳之 `error` 改同一固定詞彙；注入之計數、取樣函數拋錯本由探測層接住，不受影響。③**`getQuotaAntigravity` 不再 reject**：暫存 log 檔名產生失敗者不帶 `--log-file` 照查（`email` 為空字串）；其餘未預期例外（例如 agy 回應之值無法轉字串）回 `ok: false`、`errorType: 'parse'`、`error: 'agy quota query failed: unexpected error (exception text withheld)'`。④**`runExecCli` 直接呼叫之 `opt` 帶自訂原型鏈**：沿鏈走訪上限 1000 個物件，超過（含 `Proxy` 之 `getPrototypeOf` 陷阱造成之循環）回 `errorType: 'params'`、`opt is not readable: a property is unreadable`（修前無窮迴圈，行程懸置且無任何訊息）；已撤銷之 `Proxy`、`getPrototypeOf` 陷阱拋錯者同樣回此錯誤（修前 reject）。⑤**內部單鍵讀取 `ownRead` 與 `ownGet` 一致**：只取一次屬性描述子（修前先判可列舉、再以 `v[k]` 取值，兩次存取可不一致）；以只實作 `get` 陷阱改寫值之 `Proxy` 作為選項物件者，現取得目標物件之實際屬性值。⑥**文件**：`readEnvFile` 之原因詞彙為 `path is a directory`（第 129、133 條原寫 `is a directory`）；記錄器之呼叫寫明為成員呼叫之等價形式；第 133 條①②補正分類依據與 `doom_loop` 之完整判定條件。⑦**測試**：`unit-echoFixedVocab` 增 4 案、`unit-ownObj` 增 7 案（含以子行程驗「有上限、會結束」之探針 `test/tools/probeSnapChainForTest.mjs`）、`unit-getQuotaAntigravity` 增 2 案；`unit-dispatchApiOpenaiResponses` 增 2 案、`unit-getQuotaAntigravity` 之敵意值案改比對整個結果物件（da1221c）；測試端新增單一守門工具 `test/tools/cliGuardForTest.mjs`（測試行程之 `PATH` 移除含外部 AI CLI 之資料夾並驗證查不到），掛於匯入鏈會到達「依名稱起外部 CLI」模組之單元測試檔，並由 `unit-cliGuard`（4 案）掃描：未掛守門之測試檔、或 `src/` 新增起子行程之模組而未登記即紅；`unit-redactSites` 之站點集補 `filterOpencodeFree.mjs`。⑧**`dispatchApiOpenaiResponses` 遇無法轉字串之回應值不再 reject**（da1221c）：回應之 `status`、`incomplete_details.reason`、`error.message`、`error.code` 只認字串、數值、布林，物件與陣列視為未給（同 `api-anthropic` 對 `category`、各家對 `finishReason` 之處置），回 `errorType: 'incomplete'` 之失敗結果，例如 `INCOMPLETE_RESPONSE: status=incomplete (incomplete)`（修前 `{"toString":1}` 類之值使回傳之 Promise 以 `TypeError` reject；其他物件值修前顯示為 `[object Object]`，現改取下一順位之欄位）。

**1.0.161（da1295，排程第 1295 項，2026-12-17；移除內建條目 `ocgo:opencode-go/muse-ember-1.1-free`。**含行為改變（Breaking changes）**：`resolveProviders` 的 `pick` 指名此 id 者由展開為條目改為列入 `missing`；全取而備齊 Go 金鑰者之遞補鏈在 `ocgo:` 群少一條；內建 providers 41 → 40 條）**：
135. ①**移除內建條目 `ocgo:opencode-go/muse-ember-1.1-free`**（第 125 條 2026-12-13 所增）：官方 Go 型錄（匿名 `GET /inference/go/v1/models`，2026-12-17 09:38〔UTC+8〕，37 個）已無 `muse-ember-1.1-free`，改列付費款 `muse-ember-1.1`（無 `-free`）；型錄中 id 含 `free` 或 `contributor` 者只剩 `beam-contributor`、`iceman-contributor-free`、`subq-savant-1.4-free`（皆仍在目錄）。連網守門 `test/api-providersOpencodeGo.test.mjs`（`WDA_ONLINE_TESTS=1`）於修前紅燈（缺此條），移除後轉綠。依帳本 R-OCGO-1⑩ 之下架判準，「公開型錄已無」一項本輪已證；「CLI 型錄亦無」與「呼叫回 `ProviderModelNotFoundError`」兩項本輪未驗（前者需金鑰、後者需呼叫模型，皆不在本輪許可內），沿 `crouton-alpha-free`（2026-11-10）、`beam-free`（2026-12-02）之前例以公開型錄為據移除。②**不動 `oc:opencode/muse-ember-1.1-free`**（Console 免費池，另一條目）：2026-12-17 09:42 經 `filterOpencodeFree`（`refresh: true`）與匿名 `GET /zen/v1/models`、`GET /inference/v1/models` 查證，該 id 仍在 Console 目錄（`removed` 為空、`available` 含之）；其條目內容、位置與測試皆不變。③**不收付費款 `ocgo:opencode-go/muse-ember-1.1`**（使用者 2026-12-13 裁定不收未選用之付費 Go 款，見第 125 條⑧；新付費款之收錄須使用者裁定）；本輪只記「官方 Go 型錄現列此付費款」之事實。④**改前**：`resolveProviders` 的 `pick` 指名 `ocgo:opencode-go/muse-ember-1.1-free` 者，有 `OPENCODE_GO_KEYS` 時展開為條目，缺該變數時列入 `skipped`；全取而備齊 Go 金鑰者之遞補鏈 `ocgo:` 群共 6 條、最末為此條。**改後**：`resolveProviders` 的 `pick` 指名此 id 者列入 `missing`（不拋錯），`patch` 指名者靜默無作用；`ocgo:` 群 5 條、最末為 `beam-contributor`。內建 providers 41 → 40 條（`ocgo:` 6 → 5 條；未設 `OPENCODE_GO_KEYS` 者維持 35 條）；`oc:` 10 條不變；其餘條目之 id、內容與相對順序零改動（逐條以正規化 JSON 之 sha1 比對移除前後之 41 → 40 條，僅此條消失）。**使用端須做**：下游若以此 id 指名者（`pick`、`patch`、自帶之排序表或免費名單）請同步剔除；其餘不需動作。⑤**文件**：`src/providers.mjs` 檔頭與條目註解之現況句、本 README 之量級感受句、OpenCode Go 段之條數、模型表與月額說明、隱私說明已同步；歷史紀錄（第 125 條等與 `src/providers.mjs` 檔頭之既有日期紀錄）原文保留，並於檔頭新增 2026-12-17 da1295 紀錄（含原條目之實測數據與欄位）。⑥**測試**：新增 `test/unit-providersMuseGoFreeRemoved.test.mjs`（移除之判定、`resolveProviders` 行為、`oc:` 條目不動、條數與順序、原始碼與文件之同步；修前紅、修後綠）；原釘住 6 條 `ocgo:` 或 41 條總數之測試依官方 Go 型錄改守 5 條與 40 條，未放寬（`unit-providersOpencodeGoEntries`、`unit-providersOpencodeGoDocs`、`unit-providersOpencodeGoNewFree`、`unit-providersMuseSubqFlintFree`、`unit-providersFreeStandingRule`、`unit-providersBeamContributorGo`、`unit-providersBeamFreeRemoved`、`unit-providersSeaglassFreeRemoved`、`unit-providersOpencodeFreeEntries`、`unit-providersOutputCap`、`unit-opencodeOutputCapDocs`，共 11 個既有測試檔；`unit-providersFlintFreeRemoved`、`unit-providersCodexAgyNewEntries`、`unit-patchCatalogueConfig` 之條數由目錄與本 README 之量級感受句推得，未動而仍綠）。

**1.0.164（da1374，第 1374 項，2026-12-19；新增內建條目 `agy:gemini-helium-high`。**含行為改變**：全取（不給 `pick`）者之遞補鏈在 `agy:` 群多一條；內建 providers 40 → 41 條）**：
136. ①**新增內建條目 `agy:gemini-helium-high`**（agy 1.6.1 之 `agy models` 列 `gemini-helium-low`／`medium`／`high`／`xhigh`，slug 不帶「4」；`/effort` 之可用檔位為 low／medium／high／xhigh，取 `-high` 與其餘 agy 條目同檔位，`xhigh` 未實測不收，需要者以 `extraProviders` 自帶）。欄位比照 `agy:gemini-4-hydrogen-high`（`addDirs: ['.']`、`skipPermissions: false`、`readOnly: true`）。位置在 `agy:gemini-4-carbon-high` 之後、`agy:claude-sonnet-5-5-high` 之前；其餘條目之 id、內容與相對順序零改動；內建條目 40 → 41 條。②**額度群組**：歸「Gemini Models」（與 Neon、Carbon、Hydrogen 同組），`subQuotaGate` 之歸組規則（`gemini-*`）未改；該群組任一視窗到頂時本條目被 `quotaGate` 擋下。③**agy 版本**：型錄無此模型之舊版 agy，依既有已驗證形狀（未知模型 `exit 1` → `errorType: 'exec'`）遞補下一條（本輪未以舊版實測）。④**本機實測**（2026-12-19，agy 1.6.1，經 `resolveCatalogue({ pick })`＋`dispatchAiFallback`、條目原樣、`quotaGate: false`、工作夾為空夾）：簡答 6.0s 回「完成」；`readOnly` 金絲雀（要求於工作區內建檔）10.6s、stdout `WRITE=FAILED`、檔案未落地；呼叫前後以 `getQuotaAntigravity` 讀值，「Gemini Models」5 小時 0.18 → 1.19 → 1.25%、週 23.47 → 24.47 → 24.49%，「Claude and GPT models」不變（讀數本身會跳動，只作歸屬參考）。⑤**測試**：新增 `test/unit-providersAgyHelium.test.mjs`（條目欄位與解析、群組次序、經假 agy 之旗標、歸組與額度閘門之正反例、文件）。

**1.0.167（da1446，2026-12-22；內建 Claude 條目升為 Opus 5.6／Sonnet 5.6，`dispatchApiAnthropic` 認得 `schema_enforcement_failed`。**含行為改變（Breaking changes）**：五個內建 id 改名而不留舊名；Sonnet 5.6 不收 `thinking.type: 'between_tools'`；Opus 5.6 有資料保留要求）**：
137. ①**內建條目改名並換型號**（官方 2026-12-21 發布 Claude Opus 5.6、Sonnet 5.6；定價與脈絡／輸出上限同 5.5）：

     | 舊 id | 新 id | `model` |
     | --- | --- | --- |
     | `claude:opus-5.5` | `claude:opus-5.6` | `claude-opus-5-6` |
     | `claude-api:opus-5.5` | `claude-api:opus-5.6` | `claude-opus-5-6` |
     | `claude-api:sonnet-5.5` | `claude-api:sonnet-5.6` | `claude-sonnet-5-6` |
     | `anthropic:opus-5.5` | `anthropic:opus-5.6` | `claude-opus-5-6` |
     | `anthropic:sonnet-5.5` | `anthropic:sonnet-5.6` | `claude-sonnet-5-6` |

     **使用端須做**：以舊 id 指名者（`pick`、`patch`、自帶之排序表或名單）請改用新 id——`resolveProviders` 的 `pick` 指名舊 id 者列入 `missing`（附拼寫提示 `hints`，不拋錯），`patch` 指名舊 id 者靜默無作用。`claude:sonnet`（別名條目）之 id 不變，別名現指向 Sonnet 5.6；haiku 三條與 agy 之 Claude 兩條（`agy:claude-sonnet-5-5-high`、`agy:claude-opus-5-5-high`，agy 型錄尚無 5.6）不動。條目次序與其餘欄位（唯讀白名單、`--effort high`、`envVar`）不變。型號於 Claude Code 2.1.354（訂閱登入）以 `modelUsage` 實測相符；API 金鑰計費之兩條路本輪未發真實請求。
     ②**自帶 `opt.body` 者注意**（`dispatchApiAnthropic` 與 `anthropic:` 條目）：Opus 5.6 與 Sonnet 5.6 之 `thinking` 只收省略或 `{ type: 'adaptive' }`；**Sonnet 5.6 對 `{ type: 'between_tools' }` 回 400**（Sonnet 5.5 可用），`disabled` 與 `budget_tokens` 亦回 400。API 預設 effort：Sonnet 5.6 為 `medium`（5.5 為 `high`）——內建條目明給 `high` 不受影響，自帶條目而未給 `effort` 者之思考量與以前不同。
     ③**Opus 5.6 之資料保留要求**：以 API 金鑰計費時（`claude-api:opus-5.6`、`anthropic:opus-5.6`），組織須允許 30 天資料保留，不符者 API 回 400（具零保留資格之組織另計）。
     ④**`dispatchApiAnthropic`：`stop_reason` 為 `schema_enforcement_failed` 改為失敗**（5.6 兩款新增；呼叫端經 `opt.body` 帶結構化輸出或 strict 工具而模型未能產生合 schema 之內容時回傳，HTTP 200）：`ok: false`、`errorType: 'incomplete'`、`error: 'INCOMPLETE_RESPONSE: stop_reason=schema_enforcement_failed'`、`truncated: false`、部分文字在 `stdout`、原始本體在 `stderr`、不重試、不受 `validate`／`acceptTruncated` 改判；遞補層之處置同 `pause_turn`（換組內下一把金鑰，用盡後接下一條目）。改前未知值視為正常結束：有文字者以成功回傳，只有思考區塊者回 `invalid-response`。
     ⑤**測試**：新增 `test/unit-providersClaude56.test.mjs`（新 id 逐欄、舊 id 不存在與 `pick` 行為、次序、除 `id` 與 `model` 外未動）；`test/unit-dispatchApiAnthropic.test.mjs` 增 `schema_enforcement_failed` 之 5 案（有部分文字、無文字、不受 `validate` 改判、遮蔽金鑰、遞補層）。

**1.0.168（rd1458，2026-12-22；`createUsageCounter` 之 `keepDays` 給了而無效即拒；讀設定鍵之次數與毫秒改用 wsemi `rd.int`。**含行為改變（Breaking change）**：`keepDays` 無效時由靜默改用 14 改為建立時拋錯）**：
138. ①**`createUsageCounter` 之 `opt.keepDays` 無效即拒**：它決定寫檔時刪掉哪些較舊之日，故不再靜默改用預設（使用端原想保留 90 天而寫錯格式時，較舊之紀錄於下次寫入即被刪且無訊息）。**改前**：`0`、負數、小數、`NaN`、`Infinity`、`'0x1'`、`''`、`'abc'`、布林、物件、陣列、超過 4294967295 者一律視為未給、保留 14 天；讀取拋錯之存取器回 `createUsageCounter: invalid opt.keepDays: must be readable`。**改後**：上列各值（含讀取拋錯）建立時同步拋 `invalid opt.keepDays: must be an integer between 1 and 4294967295`（訊息不帶傳入之值，不讀寫任何檔案）。**不變**：未給、`undefined`、`null` 取 14；1～4294967295 之整數或其十進位數字字串（可含前後空白）採用轉換值；`file`、`dir` 皆缺時仍先報 `createUsageCounter: file or dir is required`。**使用端須做**：`keepDays` 為外部輸入（環境變數、設定檔）者，先確認其為上述值或不給。
     ②**內部改寫**：讀設定鍵之次數與毫秒改用 wsemi `getOptReader` 之 `rd.int`（判定條件與原自寫函數相同：`iseint` 之 `count`／正整數），原 `castPintOr`、`castCountOr` 併為 `castIntOr`（只用於非設定鍵之純量），除 ① 外行為不變；唯一差異為 `maxRetries` 傳 `-0` 時內部值由 `-0` 正規化為 `0`（`===`、字串化、JSON 皆無差異）。

**1.0.168（dq1467，2026-12-22；訂閱登入之 `claude` 額度用盡改回 `errorType: 'quota'`；`cooldownMaxMs` 給了而無效即拒。**含行為改變（Breaking changes）**：前者由 `'exec'` 改 `'quota'`，後者由靜默改用 24 小時改為拒收）**：
139. ①**訂閱登入之 `claude` 因額度用盡而失敗時回 `errorType: 'quota'`**（Gitea #390，使用端建議）。**改前**：`dispatchClaude` 回 `errorType: 'exec'`，呼叫端分不出「程式出錯」與「額度用盡、等重置即可」；重置文字只有時刻（`You've hit your weekly limit · resets 7am (Asia/Taipei)`，重置在 24 小時內時）者亦不入額度帳。**改後**：訂閱路徑（未給 `key`、子行程環境沒有 `ANTHROPIC_API_KEY`）之執行失敗依序判定，先中先回——(a) stream-json 最後一則 `rate_limit_event` 為 `rejected` 且未走超額用量；(b) 最後一則 `result` 事件 `is_error` 且 `api_error: 'usage_limit_reached'`；(c) `result` 事件無 `api_error` 欄位而文字合官方字樣；(d) 輸出沒有任何 JSON 事件而全文合官方字樣。判中即回 `errorType: 'quota'`、`failureDetail`（遮蔽後之原因），重置時刻解析得到時另帶 `limitUntil`（ISO 字串；解析不到仍為 `'quota'`，不帶此欄）；**不帶 `failureKind`**；`ok`、`code`、`error`、`stdout`、`stderr` 不變。有 JSON 事件時不以全文比對字樣（工具輸出含該字樣不算）。**重置時刻文字增認只有時刻之形**：取該 IANA 時區中晚於現在之最近一次（24 小時內）；所載時刻剛過（10 分鐘內）者不解析，不推到隔日。**遞補層**：`limitUntil` 可得時以 `entry:<條目id>` 入額度帳（重置前直接略過該條目，含下一個行程），不寫條目冷卻、不計持久連敗；不可得時不入帳，與改前相同。**不變**：以 API 金鑰計費者（`key`、`env.ANTHROPIC_API_KEY`、繼承之 `ANTHROPIC_API_KEY`）、成功結果（內文提到該字樣者亦同）、`'validation'`、逾時、`'spawn'`。**使用端須做**：以 `errorType === 'exec'` 判斷訂閱 claude 失敗者（含 `coolDetect` 內之判斷），額度用盡一類改判 `'quota'`。
140. ②**`cooldownMaxMs` 給了而無效即拒**：它決定冷卻紀錄何時被清掉，故不再靜默改用 24 小時（原想設 7 天而寫成 `'7d'` 時，紀錄於 24 小時後即被清掉、加長級數歸零且無訊息）。**改前**：`0`、負數、小數、`NaN`、`Infinity`、`''`、`'0x10'`、布林、物件、陣列等一律用 24 小時；讀取拋錯之存取器，`dispatchAiFallback` 回、`createAiCaller` 建構時拋 `invalid opt.cooldownMaxMs: must be readable`，`coolEntry`／`coolingOf` 原樣拋出存取器之錯誤。**改後**：上列各值（含讀取拋錯）以固定訊息 `invalid opt.cooldownMaxMs: must be a positive integer` 拒收（不帶傳入之值），不論 `cooldownMs` 有無給：`dispatchAiFallback`（含工作流與 `createAiCaller.callAI`）回 `ok: false`、`errorType: 'params'`、`tried: []`，不起任何條目、不讀寫 `store`；`createAiCaller` 僅「讀取拋錯」者於建構時拋 `createAiCaller: invalid opt.cooldownMaxMs: …`；`coolEntry`／`coolingOf` 同步拋 `coolEntry: …`／`coolingOf: …`（`coolingOf` 對無效之 `cooldownMs` 仍如前回原紀錄、不拋）。**不變**：未給、`undefined`、`null` 用 24 小時；正整數（數字或數字字串）照採用，小於 `cooldownMs` 取 `cooldownMs`；`cooldownMs`、`cooldownGrowth` 無效者照舊取預設。**使用端須做**：`cooldownMaxMs` 為外部輸入（環境變數、設定檔）者，先確認其為上述值或不給。
141. ③**測試**：新增 `test/unit-claudeLimitHit.test.mjs`（判定四序與反例）、`test/unit-claudeLimitClockOnly.test.mjs`（只有時刻之文字：同日稍後、隔日、剛過、夏令切換、無效輸入）、`test/unit-dispatchClaudeLimit.test.mjs`（假 CLI 之接線、不改標之情形、遞補層入帳與否）、`test/unit-cooldownMaxMsReject.test.mjs`（逐入口拒收、`store` 不讀寫、既有紀錄不變）；皆不呼叫任何 AI 服務。

**1.0.169（cx1488，2026-12-23；ChatGPT 訂閱之 `codex` 額度用盡改回 `errorType: 'quota'`。**含行為改變（Breaking changes）**：由 `'exec'` 改 `'quota'`）**：
142. ①**訂閱登入之 `codex` 因額度用盡而失敗時回 `errorType: 'quota'`**（Gitea #394，使用端建議）。**改前**：`dispatchCodex` 回 `errorType: 'exec'`，呼叫端分不出「程式出錯」與「額度用盡、等重置即可」，遞補層亦不入額度帳。**改後**：原判為 `'exec'` 之失敗，訊息以官方字樣起頭（`You’ve hit your usage limit`、`Your workspace is out of credits`、`You hit your spend cap set`）者改判——帶 `--json` 取最後一次嘗試之末一則 `turn.failed`（無則末一則 `error`）事件之訊息；不帶 `--json` 取 `stderr` 末一個非空列，且須為 `ERROR: <字樣>`（提示詞整份回顯於 `stderr`，故不以全文比對）。判中即回 `errorType: 'quota'`、`failureDetail`（遮蔽後之原因，400 字元內），重置時刻可得時另帶 `limitUntil`（ISO 字串）；**不帶 `failureKind`**；`ok`、`code`、`error`、`errorDetail`、`stdout`、`stderr`、`raw`、`codexRefsRemoved` 與 `onStdout`、`onStderr`、`onTrace` 回調所見不變。**重置時刻**：取訊息末尾之 `try again at 10:56 AM.`（當日）或 `try again at Oct 21st, 2026 12:40 AM.`（跨日），封至該分鐘之末、上限 8 天。**下列仍為 `'quota'` 但不帶 `limitUntil`**：無時刻（`try again later.`）、時刻無效或已過；只有時刻之形推得距現在逾 23 小時 50 分（印出後跨過午夜才解析）；訊息不帶時區名，以本行程之本地時區解讀，子行程收到之 `TZ` 與本行程之 `process.env.TZ` 不同（`opt.env` 給不同值、給空字串或清除）者不猜。**遞補層**：`limitUntil` 可得時以 `entry:<條目id>` 入額度帳（重置前直接略過該條目，含下一個行程），不寫條目冷卻、不計持久連敗；不可得時不入帳，與改前相同。**不變**：成功結果、`'validation'`、逾時、`'spawn'`、`'params'`。**使用端須做**：以 `errorType === 'exec'` 判斷 codex 失敗者（含 `coolDetect` 內之判斷），額度用盡一類改判 `'quota'`。
143. ②**測試**：新增 `test/unit-codexLimitHit.test.mjs`（假 CLI；重置時刻之各形與跨午夜、時區、夏令、判定來源、重試只看最後一次、遞補層入帳與否），不呼叫任何 AI 服務。

**晚於 1.0.169（da1472、da1472b，2026-12-23；決定連到哪裡、寫到哪裡、用哪把金鑰之設定，給了而無效即拒；重試時不再誤用前一次嘗試之輸出；agy 兩條目下架、Claude Fable 5.2 補收。**含行為改變（Breaking changes）**：見下列各條；內建 providers 41 → 42 條）**：
144. ①**給了而無效之目標與金鑰來源不再改用預設**（帳本 R-TARGETOPT-1；「未給」只指 `undefined`、`null`）。訊息皆不回顯所給之值。
     - **`getQuotaClaude`／`getQuotaCodex` 之 `usageUrl`、`profileUrl`**：改前給 `123` 或 `''` 時改用官方網址並帶權杖送出；改後回 `errorType: 'params'`，不連網。
     - **`getQuotaClaude` 之 `profileFallback`、`getQuotaCodex` 之 `useAppServer`／`fallbackHttp`**：改前 `'false'`、`0` 視為開啟而仍連網或起子行程；改後只收真布林，其餘回 `params`。
     - **`getQuotaClaude`／`getQuotaCodex`／`getQuotaAntigravity` 之第一個引數 `email`**：改前給了而非字串（例如把設定物件誤放在第一個引數）視為「不比對」，設定全數未生效而改查本機預設帳號；改後回 `params`，不讀憑證、不連網、不起子行程。`''` 仍為不比對。
     - **`createFileStore`／`createUsageCounter` 之 `file`、`dir`、`name`**：改前 `{ file: 123, dir: 'X' }` 改寫到 `X/` 下之預設檔名；改後同步 throw，含 NUL 字元者亦同。`file` 與 `dir` 並給時仍以 `file` 為準。
     - **`resolveCatalogue`／`createAiCaller` 之 `envFile`**：改前給 `123`、`''`、陣列時改用 `process.env` 之金鑰；改後同步 throw。
     - **條目之 `envVar`（`resolveProviders`）**：改前無效者（如數字）視同未給，CLI 條目即改走登入態；改後同步 throw（條目已自帶 `keys` 者不判）。
     - **`probeAnthropicKeys`／`probeAnthropicKey` 之 `fetch`**：改前給了而非函數時改用全域 `fetch` 而真的送出；改後不送請求，前者回 `params`，後者之分類為 `other`。
     - **`coolEntry`／`coolingOf` 之 `opt`**：改前非一般物件（陣列、字串、類別實例等）視為未給；改後同步 throw。
     - **使用端須做**：上列各鍵改給有效值，不使用者請勿給或給 `null`；以空字串表示「不設定」者改給 `null`。
145. ②**重試後之失敗原因只看最後一次嘗試**（帳本 R-CLI-RETRYTAIL-1）：`maxRetries` 使四家 CLI 重試時，改前判讀用之輸出尾段可能留有前一次嘗試之字樣（例：第一次額度用盡、第二次以離開碼 1 失敗，結果誤標 `quota` 並帶 `limitUntil`）；改後於每次嘗試開始時清空。回傳之 `stdout`、`stderr`、`raw` 與各回調所見不變。使用端不需處理。
146. ③**移除內建條目 `agy:gemini-3.8-flash-high`、`agy:gemini-4-argon-high`**（帳本 R-AGY-1）：兩模型已自 Antigravity 下架（agy 1.6.1 之 `agy models` 不列）。**使用端仍指名時**：`pick` 指名者列入回傳之 `missing`（附 `hints`），不拋錯；`patch` 指名者無作用。**使用端須做**：改用 `agy:gemini-4-hydrogen-high` 或 `agy:gemini-4-neon-high` 等現行條目；所用之舊版 agy 仍列該模型者，以 `extraProviders` 自帶同形條目（`addDirs: ['.']`、`skipPermissions: false`、`readOnly: true`）。
147. ④**新增內建條目 `claude:fable-5.2`、`claude-api:fable-5.2`、`anthropic:fable-5.2`**（帳本 R-ANTHROPIC-3；`model` 皆為 `claude-fable-5-2`）：欄位比照同群之 opus 條目，各置於其群最末（單價為同群最高，每百萬 token 輸入 $8、輸出 $40，全取遞補時最後才試）；脈絡 1M tokens、最大輸出 128K tokens。訂閱登入（`claude:`）可用；兩條 API 計費條目須設 `ANTHROPIC_KEYS`，未設即略過。**使用此型號須允許 30 天資料保留**：官方文件載「Covered Models require 30-day data retention unless your organization qualifies to use them with zero data retention.」，採標準資料保留之 API 組織已符合，不符者 API 回 400（`invalid_request_error`）。**含行為改變**：全取（不給 `pick`）者之遞補鏈多此三條、少第 146 條之兩條，內建 providers 41 → 42 條（未設 `OPENCODE_GO_KEYS` 者 36 → 37 條）；不要者以 `pick` 排除。
148. ⑤**其他改變**：
     - **REST 四家之 `headers`**：大小寫不同之同名標頭，後者取代前者（呼叫端所給者取代預設）。改前兩者並送，被併成 `X, Y` 一個值。
     - **金鑰變數名之大小寫**：`resolveProviders` 之 `env` 內，Windows 上變數名不分大小寫（同作業系統之規則）；其他平台維持區分。改前 Windows 上大小寫不同者視為未設。額度讀者之 `CODEX_HOME`、`CLAUDE_CONFIG_DIR` 等同。
     - **安全、計費類純量 opt 之訊息**改為固定格式 `invalid opt.<鍵>: must be <種類>`（改前為 `<鍵> must be <種類> when given (got …); …`）；收與拒之範圍不變。比對訊息全文者須改。必填參數之訊息（如 `model must be a non-empty string`）不變。
     - **`spawnGate.debug` 之警告**：鍵名改印完整路徑（`invalid opt.spawnGate.maxCli: …`）；預設為關閉者仍印 `off`。
     - **`createFileStore`／`createUsageCounter` 之寫檔改為原子寫入**（同夾暫存檔寫完再改名；格式逐位元不變，舊檔照讀）：他行程不再讀到寫了一半之檔。Windows 上該檔被他行程開著時，重試約 0.3 秒後放棄該次寫檔而維持舊檔（行程內之狀態不受影響，下次寫入時一併寫出）；改前為就地覆寫。請勿長時間開著狀態檔。
     - **`getQuotaAntigravity`**：agy 回應之 `num_turns` 為 `'0x10'`、`'Infinity'`、`Infinity` 時不再視為正數（agy 實際只回十進位整數）。
149. ⑥**測試**：新增 `test/unit-targetOpts.test.mjs`（第 144 條各鍵；以替身計數證明 0 個請求、未起子行程）、`test/unit-quotaParamsShape.test.mjs`（額度讀者拒收時之完整結果形狀）、`test/unit-quotaReaderArgs.test.mjs`（額度讀者之端點預設、逾時、遮蔽名單）、`test/unit-coolNumKinds.test.mjs`（冷卻紀錄與現在時刻只認有限數值）、`test/unit-stateFileKinds.test.mjs`（狀態檔為連結時之處置、日期鍵）、`test/unit-agyNumTurns.test.mjs`（agy 之 `num_turns` 判定）、`test/unit-retryTail.test.mjs`（第 145 條，四家、兩個方向）、`test/unit-sharedInternals.test.mjs`（內部共用模組）、`test/unit-providersAgyRetiredFable.test.mjs`（第 146、147 條）；測試守門另把家目錄與設定目錄變數指到自建空夾，全套不讀本機憑證、不呼叫任何 AI 服務。

**晚於 1.0.171（2026-12-24；`dispatchClaude` 新增 `readOnly` 與 `effort`，內建 Claude 條目改用此二欄位；`extraArgs` 給了而無效即拒；REST 回應本體設上限。**含行為改變（Breaking changes）**：見下列各條）**：
150. ①**`dispatchClaude` 新增 `opt.readOnly`（機械防寫，預設 `false`）與 `opt.effort`（思考強度，預設不帶）**（帳本 R-CLAUDE-LOCK-1；兩者名稱與 `dispatchAntigravity` 相同）：
     - **`readOnly: true`** 加 `--tools Read,Glob,Grep --strict-mcp-config`：模型只有讀檔三工具，並排除所有 MCP 工具；與 `skipPermissions` 正交。給了而非布林以 `params` 拒絕、不起子進程。未給時引數與改前相同。
     - **`effort`** 可為 `'low'`、`'medium'`、`'high'`、`'xhigh'`、`'max'`，對應 `--effort`；給了而不在其內以 `params` 拒絕、不起子進程。
     - **與 `extraArgs` 並用**：`readOnly: true` 而 `extraArgs` 含 `--tools`、`--allowedTools`（`--allowed-tools`）、`--mcp-config`、`--strict-mcp-config`、`--dangerously-skip-permissions`、`--allow-dangerously-skip-permissions` 之一，或給了 `effort` 而 `extraArgs` 含 `--effort` 者，以 `params` 拒絕（不依賴 CLI 對重複旗標之處置）。
     - **行為改變**：呼叫端原本就在 `opt` 給 `effort` 或 `readOnly` 者，改前對 `claude` 無作用（例如 `dispatchAiFallback` 之共用設定給 `effort` 供 `agy` 用），改後對未自帶該欄之 `claude` 條目生效；值不在可選範圍者該條目回 `params`；自訂 `claude` 條目之 `extraArgs` 已帶 `--effort` 或工具範圍旗標，而共用設定又給有效之 `effort` 或 `readOnly: true` 者，兩者衝突，該條目亦回 `params` 而不派出：刪去旗標或改用欄位。內建條目自帶兩欄，不受共用設定影響。
151. ②**內建 `claude:` 與 `claude-api:` 八條改以 `readOnly: true`、`effort: 'high'` 表示防寫與強度，不再放在 `extraArgs`**（帳本 R-CLAUDE-LOCK-1）。照原樣使用者，實際送出之引數與改前逐位相同。**行為改變（以 `patch` 或 `extraProviders` 覆寫 `extraArgs` 者須檢查）**：
     - 改前覆寫 `extraArgs` 即整組換掉，沒有重帶防寫與強度旗標者兩者同時消失；**改後防寫與強度仍在**，覆寫之 `extraArgs` 接於其後。
     - 改前為保留兩者而於 `extraArgs` 重帶 `--tools …`、`--strict-mcp-config` 或 `--effort …` 者，**改後以 `params` 失敗**：刪去這些旗標即可；要改強度給 `effort: 'max'`，要放寬工具給 `readOnly: false`（需自訂工具範圍者再於 `extraArgs` 自帶 `--tools`）。
     - 覆寫之其他欄位不影響防寫；`readOnly` 給 `null` 視為未給而保留條目原值，只有明給 `readOnly: false` 才解除。**各家之防寫欄位皆同**：`agy:` 之 `readOnly`、`codex:` 之 `sandbox`、opencode 之 `config` 給 `null` 者，改前防寫即消失（codex 變為可寫檔、opencode 不注入權限設定），改後保留原值；共用設定與條目、工作流各層之合併亦同。要改用各 CLI 之預設者明給值（`sandbox: 'workspace-write'`、`config: ''`）。
     - 直接讀內建條目之 `extraArgs` 判斷防寫或強度者，改讀 `readOnly` 與 `effort`（`extraArgs` 現為空陣列）。
152. ③**四家 CLI 之 `extraArgs` 給了而不是字串陣列即以 `params` 拒絕、不起子進程**（帳本 R-SAFEOPT-1 規則 13；`extraArgs` 可載權限、工具範圍、設定檔等旗標）。**改前**：數字、物件等整組略過，陣列內之非字串元素逐一略過（所要之限制旗標悄悄不見），單一字串則當成一個參數。**改後**：上述皆拒絕，元素為 `undefined`、`null` 或巢狀陣列者亦同；未給（`undefined`、`null`）、空陣列照舊。**空字串元素改為原樣轉傳**：改前被略過，`['--tools', '']` 之類以空字串為值之旗標失去其值，會把後一個旗標當成值。**使用端須做**：`extraArgs: '--verbose'` 改為 `['--verbose']`；`[cond ? '--x' : undefined]` 與 `[cond ? '--x' : '']` 改為 `cond ? ['--x'] : []`（後者現會多送一個空參數）。
153. ④**REST 四家（`api-anthropic`、`api-openai-compat`、`api-openai-responses`、`api-typesafe-systemone`）與 `probeAnthropicKeys` 之回應本體設 10 MB 上限**（帳本 R-BODYCAP-1；與命令列輸出之上限同，無選項）。改前不設上限，整份讀入記憶體。改後邊讀邊量，逾限即中止連線並捨棄內容：
     - 轉接器回 `errorType: 'invalid-response'`、`error: 'INVALID_RESPONSE: response body exceeds the 10 MB limit'`，`code` 為 HTTP 狀態碼（非 2xx 亦同；`api-anthropic` 之 `failureKind` 仍依狀態碼）。
     - `dispatchAiFallback`：HTTP 2xx 者視為與金鑰無關而整組跳過；非 2xx 者照舊換下一把金鑰。
     - 金鑰探測：HTTP 2xx 者 `kind` 為 `'other'`（不判為可用），非 2xx 者依狀態碼分類，`detail` 為同一訊息。
154. ⑤**讀 AI 與 CLI 輸出時改去除終端控制序列，不只去色碼**（帳本 R-VT-1；工作流預設解析器 `extractJsonLoose`、`dispatchOpencode` 之權限被拒判讀與事件流錯誤訊息、`filterOpencodeFree`）。**改前**：清行、游標移動、顯隱游標、標題等控制碼留在文字內，其「[」被當成 JSON 陣列起首而取不到其後之 JSON、簽章行或模型名稱比對不到。**改後**：一併去除；字串內之單一字元 U+009B 與其後之文字不受影響。**已知限制**：少數控制序列（`ESC[!p`、`ESC[ q`、`ESC[X`、`ESC[d`、`ESC[@`）留在原處；未終止之標題序列會連同其後文字一併去除，至第一個 BEL 或 ST 為止；ESC 緊接 `[1,2]` 者失去陣列起首。
155. ⑥**測試**：新增 `test/unit-dispatchClaudeReadOnly.test.mjs`（第 150、151 條；內建八條之引數逐條比對、各種覆寫、衝突旗標、遞補層）、`test/unit-extraArgsReject.test.mjs`（第 152 條，四家與遞補層）、`test/unit-readBodyCapped.test.mjs`（第 153 條，本機伺服器）、`test/unit-stripVt.test.mjs`（第 154 條，含各已知限制與一般 JSON 逐字不變之對照）；皆以假執行檔與本機伺服器驗，不呼叫任何 AI 服務。

**晚於 1.0.172（2026-12-24；自回覆取 JSON 時不再改動字串值；上游已下架之兩條目移除；拒收訊息不帶輸入內容。**含行為改變（Breaking changes）**：見下列各條；內建 providers 42 → 40 條）**：
156. ①**`extractJsonLoose` 不再刪除字串值內之 code fence 標記**（帳本 R-LOOSEJSON-1；工作流之預設解析、`parseJsonArray`、`makeArrayCoverageValidator` 皆經此函數）。**改前**：解析前先刪去全文之 `` ``` `` 與 `` ```json ``，回覆之字串值含程式碼片段時其標記一併消失（`{"a":"用 ```js 包起"}` 得 `用 js 包起`），而解析照樣成功，呼叫端看不出來。**改後**：字串值（與鍵）原樣保留；只略過字串外之標記，故包在圍欄內、或一段 JSON 被切成數個圍欄者照舊可取得。其餘不變：只收物件與陣列、取第一個完整片段、截斷或不合法回 `null`。**使用端須做**：以 `check` 比對值內文字而依賴標記已被刪去者，自行去除；其餘不需處理。
157. ②**移除內建條目 `oc:opencode/subq-savant-1.4-free`、`ocgo:opencode-go/subq-savant-1.4-free`**（第 125 條 2026-12-13 所增；帳本 R-OCFREE-2、R-OCGO-1）：2026-12-24 之連網守門（`WDA_ONLINE_TESTS=1`）顯示當日 `opencode models` 清單與官方 Go 型錄皆已無此款，兩份對照之缺席者皆恰此一款；未呼叫模型驗證，同日補查 OpenCode 之公開型錄亦無此款，是否改名或改列付費款未查。內建 providers 42 → 40 條（`oc:opencode/*` 10 → 9 條、`ocgo:` 5 → 4 條；未設 `OPENCODE_GO_KEYS` 者 37 → 36 條），其餘條目之 id、內容與相對順序零改動。**使用端仍指名時**：`pick` 指名者列入回傳之 `missing`（附 `hints`），不拋錯；`patch` 指名者無作用。**使用端須做**：自 `pick`、`patch`、自備之免費名單或排序表剔除此二 id。
158. ③**`dispatchAntigravity` 以衝突旗標拒收時，訊息只列本套件之旗標名稱**（帳本 R-ECHO-1 第 7 點）：`extraArgs` 與 `readOnly: true`（`--settings`）或 stdin 傳法（`--output-format`、`--input-format`、`--print` 等）衝突時，**改前**訊息含所給之原字串（`--settings=值`、`--prompt=值` 之類，值與旗標同在一個字串，可能為機密而隨訊息進入日誌）；**改後**為固定文字。判定範圍、`errorType: 'params'`、`attempts: 0` 與不起子進程皆不變。比對訊息全文者須改。
159. ④**種類、名稱、名額規格不合法時，訊息不含所給之值**（帳本 R-ECHO-1 第 8 點）：把金鑰或整段文字放錯參數者，**改前**該值隨訊息進入日誌。**改後**：
     - `dispatchAi` 之種類不存在：`unknown ai kind (available: …)`（改前為 `unknown ai kind: "所給之值" (available: …)`）。
     - 工作流之 `spec` 無效：`no valid provider for spec`（改前其後附整個 `spec`）。
     - 工作流之名稱查無定義：`unknown provider name(s) in spec: use, fallback[1]`，只報位置（改前列出名稱）。`buildChain` 之回傳新增 `missingAt`（位置），`missing`（名稱）照舊。
     - `runFanout` 之名額規格非物件：`agent spec must be an object`（改前其後附所給之值）。
     - `errorType: 'params'` 與不起任何嘗試皆不變。**使用端須做**：自訊息取回種類或名稱者，改用自己傳入之值；以 `unknown provider name(s):`（含冒號）比對者改為不含冒號。
160. ⑤**測試**：新增 `test/unit-providersSubqFreeRemoved.test.mjs`（第 157 條）；`test/unit-extractJsonLoose.test.mjs`、`test/unit-parseJsonArray.test.mjs`、`test/unit-callAiWithFallback.test.mjs`（第 156 條，含固定種子之隨機輸入）、`test/unit-dispatchAntigravityReadOnly.test.mjs`、`test/unit-dispatchAntigravityStdin.test.mjs`（第 158 條，逐字比對訊息）、`test/unit-echoFixedVocab.test.mjs`（第 159 條，E12～E14）增案；原釘住 42 條、5 條 `ocgo:` 或 10 條 `oc:opencode/*` 之測試改守現況。

**晚於 1.0.173（2026-12-24；`getQuotaClaude` 新增 `useProfile`，確認權杖實際屬於哪個帳號；不含行為改變）**：
161. ①**`getQuotaClaude` 新增 `opt.useProfile`（布林，預設 `false`）**（帳本 R-QUOTAOWNER-1）：結果之 `email` 原取自 Claude Code 之帳號檔，該檔與憑證檔為兩個檔，可能不屬同一帳號。給 `true` 時一律以帳號端點（`profileUrl`）所答者為 `email`，問不到者為 `''` 而不退回帳號檔；結果另帶 `profileError`、`profileErrorType`（問到時皆為 `''`），不影響 `ok`。各情形之值見「訂閱額度查詢」一節之表。給了而非布林者回 `errorType: 'params'`，不連網。**未給或 `false` 時結果逐鍵不變、不多送請求**，使用端不需處理。
162. ②**測試**：新增 `test/unit-getQuotaClaudeOwner.test.mjs`（第 161 條，本機假伺服器）；`test/unit-targetOpts.test.mjs`、`test/unit-quotaParamsShape.test.mjs`、`test/unit-fetchQuotaJson.test.mjs` 增案；不呼叫任何 AI 服務。

**晚於 1.0.174（2026-12-25；`createFileStore`、`createUsageCounter` 遇狀態檔暫時無法讀寫時不再當成沒有資料而覆寫。**含行為改變（Breaking changes）**：見下列各條）**：
163. ①**狀態檔暫時無法讀取時，不再以空內容覆寫**（帳本 R-STATEREAD-1；`createFileStore`、`createUsageCounter`）。**改前**：檔案被他行程占用或權限不足而讀不到（如 Windows 之 `EBUSY`、`EPERM`、`EACCES`）時視同沒有資料，下一次寫入即以本次內容整份取代原檔，既有之冷卻、游標、額度紀錄與先前各日用量全部遺失，且無訊息。**改後**：檔案暫時無法讀取時，更新先留在記憶體，可讀取後再寫入。
     - 讀不到時先同步等待並重試（最多再讀 3 次，等待合計約 0.1 秒；整機忙碌時較長），仍讀不到者本次不寫檔。
     - `createUsageCounter`：未寫入之增量由同一行程內指向同一檔之各計數器共用，`today()` 之回傳含之；之後任一次記帳或 `today()` 讀得到檔案時併入寫回，不重複計。寫檔失敗者亦同（改前該次增量遺失）。讀不到檔案時 `today()` 只含尚未寫入之增量，不含檔案內既有之數。
     - `today()` 僅於有未寫入之增量時寫檔，一般情形仍只讀；其寫檔保留檔案內全部日期，`keepDays` 之裁剪只由記帳（`bump`、`onEvent`）為之，故查詢者之 `keepDays` 小於記帳者（如未給而為 14）時，查詢不會刪去較舊之日。
     - `createFileStore`：`get` 回本行程既有之內容（首次即讀不到者為空物件，不是檔案內容），`set` 只更新記憶體；讀得到後以檔案內容為底，併上本行程新增、改過與刪除者再寫，`cursors`、`cooling` 等以 id 為鍵者逐 id 判定，同一 id 兩方皆改過時取本行程者。寫檔失敗者亦同，`get` 不再退回檔案之舊內容。
     - 不變：檔案不存在、內容非合法 JSON 或非物件者仍視為沒有資料；函數之選項與回傳形狀、檔案格式、檔案可讀寫時之寫檔次數與內容；執行期仍不拋錯。
     - 已知限制：行程結束前一直無法讀寫者，該段更新隨行程消失；多個行程同時寫同一檔時，後寫者仍蓋掉先寫者，須自行加鎖或各用一檔。
     - **使用端不需處理**；曾見冷卻或用量紀錄無故清空者，升版即可。
164. ②**測試**：新增 `test/unit-stateFileUnreadable.test.mjs`（第 163、165 條；五種讀取失敗各於不同時點注入、寫檔失敗、隨機失敗與獨立累加者對照、經 `dispatchAiFallback` 之一案，另以子行程實際占住檔案各一案，後者限 Windows）；不呼叫任何 AI 服務。
165. ③**鍵名與原型成員同名、狀態物件不可擴充**（帳本 R-STATEREAD-1）：
     - `createUsageCounter`：日期（`getDate` 所回者）或計帳鍵為 `__proto__` 者，照一般鍵計數並寫入檔案。**改前**：日期為 `__proto__` 時計數寫到 `Object.prototype` 而不進檔案；計帳鍵為 `__proto__` 時該筆不計。
     - `createFileStore`：未曾 `get` 即以凍結、密封或禁止擴充之物件 `set` 者，該次 `set` 與其後之 `get`、`set` 皆不再拋錯，`get` 所回者為該物件之淺層複本。**改前**：凍結或密封之物件含 `at` 者，`set` 即拋 `TypeError`；三者於檔案其後被他行程改寫時，`get` 拋 `TypeError`。可擴充之物件不變，`get` 仍回傳入者本身。
     - **使用端不需處理**。

**晚於 1.0.177（2026-12-29；用量門檻逐次重判，選項無效之條目不再查用量，自用欄位於寫檔時保留。**含行為改變（Breaking changes）**：見下列各條）**：
166. ①**OpenCode Go 用量門檻：調整門檻立即生效**（帳本 R-SPAWNGATE-2）。**改前**：查得之用量於 `cacheMs`（預設 60 秒）內，沿用第一次呼叫之門檻所作之判定；同一把金鑰於其間以不同之 `rollingMax`／`weeklyMax`／`monthlyMax` 呼叫（不同條目，或調高、調低、以 `false` 關閉）者不生效。**改後**：快取只存用量，每次以該次之門檻判定；查詢次數、快取長度、事件之 `cached` 等欄位不變。**使用端須做**：曾為使新門檻生效而縮短 `cacheMs` 或另給 `state` 者可移除；門檻始終相同者不需處理。
167. ②**選項無效之條目不查用量，錯誤類別維持 `params`**（帳本 R-SAFEOPT-1 規則 14；`dispatchAiFallback` 及以它為底之工作流、`createAiCaller`）。**改前**：Go 條目之選項無效時仍查用量，達門檻者改報 `errorType: 'quota'`；`api-anthropic` 條目之金鑰已知沒額度者同樣被改報為額度問題，並列入 `quotaExhausted`。**改後**：一律以 `params` 整組跳過，不查用量、不起子行程、不送請求、不列入 `quotaExhausted`。
     - 下列三種選項衝突原由轉接器於 `try` 事件之後才回報，現於之前即判定，故不再有 `try` 事件，`onUsage` 與 `createUsageCounter` 不計入該次（訊息、`errorType`、`attempts: 0` 不變）：`antigravity` 之 `extraArgs` 與 `readOnly` 或 stdin 傳法衝突、`antigravity` 以 `promptVia: 'argv'` 傳送過長之提示詞、`opencode` 之 `continueLoopOnDeny: true` 而 `config` 字串不是 JSON 物件。
     - **使用端須做**：以 `errorType: 'quota'` 或 `quotaExhausted` 判斷該換金鑰或等待重置者不需處理（誤報減少）；自行累計 `try` 事件為「嘗試次數」者，上列三種設定錯誤不再計入，改看結果之 `errorType: 'params'`。
168. ③**`envDown` 為真時，冷卻原因一併還原**（帳本 R-COOL-3）。**改前**：本次只改寫冷卻原因而未增加次數者（過期之逾時或限流紀錄遇整組沒額度）不還原，該條目下次改以固定之 `cooldownMs` 計算冷卻時間，而非依次數加長。**改後**：次數與原因皆回到呼叫前。**使用端不需處理**。
169. ④**`createFileStore` 之 `ownKeys`：寫檔時保留檔案內之自用欄位**（帳本 R-STATEREAD-1）。**改前**：`ownKeys` 所列而非 `at` 之欄位，第一次 `set` 即自檔案消失。**改後**：`set` 以寫入當下檔案內之值保留；檔案沒有者不新增；傳入之狀態自帶同名欄位者不採用；`at` 恆為本次之時間戳；檔案暫時讀不到時本次不寫檔，更新留在記憶體待下次寫入。未給 `ownKeys` 者行為與讀檔次數不變。**使用端須做**：曾於每次 `set` 後自行補寫自用欄位者可移除；要改自用欄位之值者直接改檔案，不經 `set`。
170. ⑤**`dispatchAntigravity` 走 stdin 時，版本探測與實際呼叫用同一份 `env`**（帳本 R-AGY-4）。**改前**：探測只用本行程之環境變數；以 `env` 指定另一個 `PATH` 者，可能依另一支 agy 之版本而拒絕或放行。**改後**：探測之環境變數與工作目錄同實際呼叫；「已確認支援」之快取依執行檔、工作目錄與 `PATH`、`PATHEXT` 分開，任一不同即重新探測。未給 `env` 且 `PATH` 未變者不變。**使用端不需處理**。
171. ⑥**工作流自訂之 `parse` 回 `undefined`（含未回傳）視為不過**（帳本 R-USERFN-2）。**改前**：回 `ok: true` 而 `json: undefined`。**改後**：同回 `null`，視為該家失敗而換下一家，全敗時 `errorType: 'validation'`。`false`、`0`、`''` 仍為有效之解析結果；`check` 照舊只認 `true`。**使用端須做**：`parse` 只作檢查而不回傳者，改為回傳解析結果。
172. ⑦**文件補正**：`KINDS` 之說明與範例補上 `api-anthropic`；`errorType` 表補上 `refusal`；數處已過時之內建條目數改為不寫數字；`opencodeGoUsage` 之 JSDoc 改為載明端點出處。程式之值不變。
173. ⑧**測試**：新增 `test/unit-goQuotaGateRejudge.test.mjs`（第 166 條）、`test/unit-entryParamsNoQuota.test.mjs`（第 167 條）、`test/unit-createFileStoreOwnKeys.test.mjs`（第 169 條）、`test/unit-checkAgyStdinSupportEnv.test.mjs`（第 170 條）、`test/unit-readmeLists.test.mjs`（第 172 條，README 之清單與程式逐項相同）；`test/unit-dispatchAiFallbackFailStreak.test.mjs`（第 168 條）、`test/unit-callAiWithFallback.test.mjs`（第 171 條）增案；不呼叫任何 AI 服務。

**晚於 1.0.178（2026-12-31；同一檔案之多個 store 共同保留自用欄位，opt 之各鍵只讀一次。**含行為改變（Breaking changes）**：見第 174 條）**：
174. ①**`createFileStore`：同一行程對同一檔案建立多個 store 而 `ownKeys` 不同者，以各 store 所列者之聯集為準**（帳本 R-STATEREAD-1）。**改前**：各 store 只剔除與保留自己所列之欄位。**改後**：任一 store 之 `get` 皆不含聯集內之欄位，`set` 皆以寫入當下檔案內之值保留；較晚建立之 store 使聯集變大時，先前 `get` 所回之物件隨即不含新列之欄位，下次讀寫先重讀檔案一次，尚未寫入之更新保留。各 store 之 `ownKeys` 相同或皆未給者不變。**使用端須做**：未給 `ownKeys` 之 store 原會讀到他 store 所列之欄位，須用該欄位者改為直接讀檔。
175. ②**遞補層判定選項是否有效時，每個選項只讀一次**（帳本 R-SAFEOPT-1 規則 14）：`claude`、`antigravity` 之 `extraArgs`、`readOnly`、`effort` 與 `opencode` 之 `config`，檢查所用之值即判定衝突所用之值。一般物件與陣列之結果不變。**使用端不需處理**。
176. ③**文件補正**：〈OpenCode Go 用量冷卻〉改依官方 Go 頁與現行實作敘述用量端點之出處，及額度到頂時之處置。程式不變。
177. ④**測試**：`test/unit-createFileStoreOwnKeys.test.mjs`（第 174 條）、`test/unit-entryParamsNoQuota.test.mjs`（第 175 條）、`test/unit-checkAgyStdinSupportEnv.test.mjs`（內部模組之版本探測遇無法讀取之設定時回「無法判定」）增案；不呼叫任何 AI 服務。

**晚於 1.0.179（2026-12-31；新增 1 個內建免費條目；opencode 於任務中途壓縮脈絡時，結果帶 `compacted: true`。既有條目與既有欄位不變）**：
178. ①**新增內建條目 `oc:opencode/crux-alpha-free`**（帳本 R-OCFREE-2；官方標示限時免費）：匿名取用（`useStoredAuth: false`），唯讀鎖同其餘 `oc:opencode/*` 條目，帶 `--variant high`；接在 `oc:opencode/flint-v1.1-free` 之後、`ocgo:` 條目之前，既有條目之內容與相對順序不變。**改前**：`pick` 指名此 id 者列入 `missing`。**改後**：展開為條目，不需任何環境變數；全取者多這一條。內建 providers 40 → 41 條（`oc:opencode/*` 9 → 10 條、`ocgo:` 維持 4 條；未設 `OPENCODE_GO_KEYS` 者 36 → 37 條）。**使用端須做**：全取內建條目而不要此款者，於 `pick` 排除；其餘不需處理。
     - **資料政策**，官方〈Privacy〉原文（2026-12-31 讀取）：「Crux-Alpha Free: Trial use only — do not submit personal or confidential data. During its free period, collected data may be retained and used to improve the model. Hosted outside the US and EU; not available in the US.」可送何種資料由使用端自行決定，本套件不代為取捨。
     - **實測**（opencode 1.19.6，條目原樣，合成內容）：簡答 3 次成功（12.8～36.9 秒）、推理題 3 次答對（5.8～7.8 秒）、讀檔正確（38.7 秒）、要求寫檔 2 次皆被唯讀鎖擋下（`errorType: 'denied'`，檔未落地）。脈絡：總 token 237,365 與 1,043,213 皆答對，約 1,056,000 為伺服器所拒，與型錄之 1,048,576 相符。圖片輸入 2 次皆未得到回覆（1 次改用 bash 核對而被唯讀鎖擋下，1 次 120 秒逾時），需要讀圖者請先自行試過。
179. ②**`dispatchOpencode` 之結果新增 `compacted`**（帳本 R-OCCOMPACT-1）：工作階段之用量逼近模型脈絡上限時，opencode 自動把前文壓成摘要再續跑，離開碼與成敗都看不出來。**改前**：只能從 `stdout` 混入摘要文字（如「## Objective…」）猜測。**改後**：有事件流可讀時（`detectTruncation: true`，或 `extraArgs` 自給 `--format json`），中途壓縮過者結果帶 `compacted: true`，成功與失敗皆同；經 `dispatchAiFallback`、`createAiCaller` 與工作流各名額之結果照樣帶出。沒有壓縮者不加此欄；`ok`、`errorType`、`stdout` 之判定不變。
     - `compacted: true` 只表示中途發生過壓縮，不代表答案一定不完整：答案可能在壓縮之前已寫完。長文審查一類之任務見到此欄，應重驗內容，或把任務拆小重派。
     - **沒有此欄不保證沒有壓縮**：預設輸出格式沒有事件流（本套件不為此自動加旗標）；另有以 `--session`、`--continue` 續接而伺服器回報超出脈絡、子代理（`task` 工具）之工作階段、使用者之 opencode 外掛關閉壓縮後續跑等情形，事件流沒有標示。
     - **使用端須做**：要此旗標者開 `detectTruncation`（內建 `ocgo:` 條目已開，`oc:` 條目未開）；其餘不需處理。
180. ③**DeepSeek V4.1 Flash 換版**：`oc:opencode/deepseek-v4.1-flash-free` 與 `ocgo:opencode-go/deepseek-v4.1-flash` 之上游已換為 DeepSeek V4.1 Flash 1214（型錄 `release_date` 2026-12-14），代碼不變；型錄之脈絡、輸出上限、檔位、單價與 Go 月額皆與換版前相同。兩條目只補註解，欄位不變；既有實測皆為換版前所得，未重測。**使用端不需處理**。
181. ④**文件補正：`budgetMs` 不宜等於 `minAttemptMs`**（〈Options for dispatchAiFallback〉與〈Timeout 總覽〉）：兩者相等時整輪至多開工一次，亦可能一次都不送出即回 `budget exhausted`。程式不變。**使用端須做**：兩者給同一個值者，把 `budgetMs` 調大到容得下預期之嘗試次數。
182. ⑤**測試**：新增 `test/unit-providersCruxAlphaFree.test.mjs`（第 178、180 條）、`test/unit-opencodeCompact.test.mjs`（第 179 條）、`test/unit-budgetEqualsMinAttempt.test.mjs`（第 181 條）；不呼叫任何 AI 服務。

**晚於 1.0.180（2027-01-01；opencode 之兩種失敗原因可辨識、相對路徑於呼叫當時定案、整機 CPU 與記憶體改用 `w-sysmonitor` 讀取。**含行為改變（Breaking changes）**：見第 183～186 條）**：
183. ①**opencode 之拒絕簽章跨多行者，結果亦為 `denied`**（帳本 R-OCDENY-3，回饋 #188）：被拒之 shell 指令含換行時，stderr 之 `permission requested: bash (…); auto-rejecting` 會拆成多行。**改前**：未開 `detectTruncation` 者逐行判讀認不出，結果為 `validation`（有 `validate` 時）或 `ok: true` 而 `stdout` 為空。**改後**：起首行符合而該行沒有結尾者，續讀其後各行至結尾，結果為 `denied`；`deniedRule` 內之換行以空格表示。併接上限為 2,000 行或 131,072 字元，逾限即放棄，由下一行重新判讀。開 `detectTruncation` 者由事件流判讀，結果不變。**使用端須做**：依 `errorType` 分流者，此情形改走 `denied` 之處置（換金鑰、重跑皆無用）。
184. ②**opencode 因提示詞逾模型脈絡而被伺服器拒收者，結果帶 `failureKind: 'context-too-long'`**（帳本 R-OCCONTEXT-1，回饋 #189）。**改前**：只有 `errorType: 'exec'`；`maxRetries` 大於 0 時照樣重跑；`dispatchAiFallback` 對同一條目逐把換金鑰。**改後**：`errorType` 仍為 `exec`，另帶 `failureKind` 與 `failureDetail`（伺服器之訊息）；轉接器不再重試（`stopOnLimit` 為 `false` 或自給 `--no-print-logs` 者除外，仍依 `maxRetries`）；遞補層**只跳過該條目**（同一條目不換金鑰，事件與 `tried` 皆為 `skip-group`）並續試後續條目，因各條目之脈絡上限不同。因此跳過之條目 id 列於失敗結果之 `contextTooLong`（工作流之 `callAi` 等同）；最後一筆失敗為此情形時，頂層 `error` 以 `CONTEXT_TOO_LONG: ` 開頭。`claude`、`api-anthropic` 之脈絡過長照舊立即結束整個呼叫。
     - 只看 opencode 之錯誤輸出（事件流之 `error` 事件、stderr 之 `Error:` 行、主要請求之 ERROR 日誌列），不看模型之回覆文字。認得之字樣為已回報之伺服器訊息與 opencode 1.19.6 自用之清單；伺服器只回籠統訊息者認不出，維持 `exec`。
     - 與另兩種情形不同：輸出被上限截斷為 `errorType: 'incomplete'`；任務中途壓縮過脈絡而續跑為 `compacted: true`（第 179 條）。
     - **使用端須做**：依 `tried` 之筆數或 `next-key` 事件統計金鑰失敗者，此情形不再逐把計入；全部條目皆因此失敗時，縮短提示詞或加入脈絡較大之條目，不需重試。
185. ③**相對路徑於呼叫當時即轉為絕對路徑**（帳本 R-LATEPATH-1）：`cwd`、`opencodeLog`、`spawnGate.ticketDir`，`createFileStore` 之 `file`、`createUsageCounter` 之 `dir`，`getQuotaCodex` 之 `codexHome`、`getQuotaAntigravity` 之 `cwd`。**改前**：在等待（守門、重試、前一條目、額度查詢）之後才解析，其間程式切換工作目錄（`process.chdir`）者，會在另一處執行 CLI、刪除另一處之 `refs/codex/*` 或覆寫另一處之同名檔。**改後**：以呼叫當時之工作目錄為準；`createAiCaller`、`dispatchAiWkf` 之建構設定與條目，以及 `createFileStore`、`createUsageCounter`，以建立當時為準；未給 `cwd` 者用呼叫當時之工作目錄。給絕對路徑，或不切換工作目錄者不變；回傳值與訊息內之路徑仍為所給之原字串，唯 `dispatchAntigravity` 由 `cwd` 推得之 `--add-dir` 改為絕對路徑。**使用端須做**：刻意先呼叫再切換工作目錄以改變落點者，改為直接給絕對路徑。
186. ④**CPU 與記憶體改用 `w-sysmonitor` 之 `createCpuSampler`、`getMemUsage` 讀取**（帳本 R-SPAWNGATE-10；新增依賴 `w-sysmonitor`）：守門之門檻、等待與訊息不變。**改變者**：
     - 內部模組 `src/cliSpawnGate.mjs` 不再匯出 `createCpuSampler`（主入口本即未匯出）。**使用端須做**：自該檔深層匯入者改用 `w-sysmonitor`；其 `windowMs`、`reuseMinGapMs`、`reuseMaxAgeMs` 只收 1 以上之整數，小數、0、負數用預設。
     - macOS 明給 `ramUsedMax` 者，已用比例改由 `vm_stat` 與 `sysctl` 計算（不含可回收快取），讀不到時退回 `os.freemem()`；預設仍不啟用此門檻。
     - 系統時鐘被調回過去時，下一次檢查重新取樣（約 1 秒），不再沿用舊值。
187. ⑤**測試**：新增 `test/unit-opencodeDenySpan.test.mjs`（第 183 條）、`test/unit-opencodeContext.test.mjs`（第 184 條）、`test/unit-latePath.test.mjs`、`test/unit-latePathFlow.test.mjs`、`test/unit-toAbsPath.test.mjs`（第 185 條）；`test/unit-cliSpawnGate.test.mjs`、`test/unit-ownOptSites.test.mjs` 改寫取樣器之案（第 186 條）；`test/unit-createFileStoreOwnKeys.test.mjs`、`test/unit-dispatchAiFallbackKinds.test.mjs`、`test/unit-dispatchAntigravity.test.mjs`、`test/unit-quotaReaderArgs.test.mjs` 各補一格既有行為之案；不呼叫任何 AI 服務。

**晚於 1.0.181（2027-01-02；以金鑰計費之 Claude 做到一半餘額用盡時換下一把金鑰、Go 用量端點之網址於送出前檢查、終端控制序列之去除範圍擴大。**含行為改變（Breaking changes）**：見第 188～192 條）**：
188. ①**`dispatchClaude` 帶金鑰而做到一半餘額用盡者，判為 `no-credit`**（帳本 R5.4；承第 49 條）。**改前**：只要交叉確認之極小請求（`max_tokens: 1`）成功就判 `env-error`，`dispatchAiFallback` 因此整組跳過、不試其餘金鑰。**改後**：本次執行之輸出已證明同一把金鑰計費過者——`--output-format json` 或 `stream-json` 之 `total_cost_usd` 大於 0，或 `stream-json` 已有模型之回應——不論交叉確認之結果皆為 `no-credit`，遞補層換下一把；交叉確認之結果照載於 `crossCheck`，`failureDetail` 註明先前已計費。沒有此證據者照舊。
     - **純文字輸出無從判斷，照舊**：內建 `claude-api:` 條目即是。**使用端須做**：要辨識此情形者，於條目之 `extraArgs` 加 `'--output-format', 'json'`，並由 `stdout` 之 JSON 取 `result`；依 `crossCheck.restKind === 'ok'` 推定 `env-error` 者，改看 `failureKind`。
189. ②**`opencodeGoUsage` 之 `baseURL` 於送出前檢查是否可解析**（帳本 R-SAFEOPT-1）：不可解析之網址（如主機含空白、埠超出範圍）、含空白或控制字元者，以及帶帳號密碼、查詢字串（`?`）或片段（`#`）者，以 `errorType: 'params'` 拒絕，不送出請求。**改前**：不可解析與帶帳號密碼者回 `network`，其餘照樣送出而查不到用量。**使用端須做**：`baseURL` 只給到路徑為止；依 `errorType === 'network'` 判斷網址寫錯者改看 `params`。
190. ③**opencode 之額度錯誤列與診斷尾段，去除全部終端控制序列**（帳本 R-VT-1；承第 154 條）：`level=ERROR` 之前或其間夾有標題、超連結、冒號參數之色碼（`ESC[38:2::…m`）、字元集切換（`ESC(B`）者，**改前**認不出額度用盡，也不提前結束子行程；**改後**與其他列相同（`errorType: 'quota'` 或限流）。失敗結果之 `error` 與 `errorDetail` 尾段內亦不再殘留這些控制碼。
191. ④**失敗結果之 `error` 文字確為單行**：尾段內之 U+2028、U+2029、單獨之 CR 與各種空白（U+00A0、全形空白、連續空白）一律折為一個半形空格。**改前**：只折 LF 與其前後之空白。`errorDetail` 之尾段不變。**使用端須做**：以整句比對 `error` 者，改看 `errorType`、`failureKind`。
192. ⑤**狀態檔為指向尚不存在之處之符號連結者，於該處建立**（`createFileStore`、`createUsageCounter`；帳本 R-STATEFILE-1）：**改前**該次寫檔失敗（不拋錯），改動只留在行程內。連結指向既有之檔，或不是連結者不變。
193. ⑥**測試與內部**：`test/unit-dispatchClaudeFailureKind.test.mjs`、`test/unit-failureKind.test.mjs`、`test/unit-dispatchAiFallbackKinds.test.mjs`（第 188 條）、`test/unit-opencodeGoUsage.test.mjs`（第 189 條）、`test/unit-opencodeLimit.test.mjs`、`test/unit-failureDiag.test.mjs`、`test/unit-stripVt.test.mjs`（第 190、191 條）、`test/unit-stateFileKinds.test.mjs`（第 192 條）各增案；內部另有三處自寫之判定改用 `wsemi` 與 `lodash-es` 之同功能函數，行為不變。不呼叫任何 AI 服務。

#### 各 CLI 之已驗證版本（本套件最後以真 CLI 實跑驗證者）:
| CLI | 已驗證版本 | 日期 | 驗證範圍（皆經本套件之派工函數，只送無意義測試字串） | 結論 |
| --- | --- | --- | --- | --- |
| Claude Code（`claude`） | 2.1.332 | 2026-11-30 | `claude:sonnet` 條目之旗標（`-p`、`--dangerously-skip-permissions`、`--model`、`--tools Read,Glob,Grep`、`--strict-mcp-config`、`--effort high`）加 `--output-format stream-json --verbose`：`system/init` 之 `apiKeySource` 為 `none`（訂閱）、`tools` 只有 Glob／Grep／Read、`result/success` 之 `is_error`、`api_error_status`、`stop_reason` 欄位照舊（另見新事件型別 `rate_limit_event`，本套件不解析、不影響）；純文字輸出回 `OK`；`getQuotaClaude` 讀得到視窗 | 不需更新 |
| Codex（`codex`） | codex-cli 0.171.0 | 2026-11-30 | `codex:gpt-6.1-terra` 條目（`exec --sandbox read-only --skip-git-repo-check -m … --config model_reasoning_effort="high"`）加 `--json`：事件型別 `thread.started`／`turn.started`／`item.started`／`item.completed`（`command_execution`、`agent_message`）／`turn.completed` 照舊，`commands[].output` 正確；既有三條 codex 條目之模型仍在型錄；新條目 `codex:gpt-6.2-sol`（型錄新增，第 104 條）以條目原樣與覆寫為 max 各回 OK、加 `--json` 之解析照舊（`gpt-6.2-astra` 不收）；`getQuotaCodex` 讀得到視窗 | 不需更新（目錄增 1 條） |
| OpenCode（`opencode`） | 1.19.6 | 2026-11-30 | 11 個免費模型各 1 次（匿名、唯讀鎖、預設補 `--print-logs --log-level ERROR`）；`detectTruncation` 之 `--format json` 事件流（`finish: 'stop'`）；唯讀鎖下 bash 之 `ask` 被自動拒絕仍回 `errorType: 'denied'`（stderr 簽章 `permission requested: … auto-rejecting` 照舊）；Go 路徑（da762c）：`ocgo:` 8 條與 Go free 4 個以已訂閱之金鑰經遞補層實跑（第 106 條；`detectTruncation` 事件流之 `finish: 'stop'`、寫檔金絲雀之 `denied`、用量端點與 `quotaGate` 之換把皆照舊；4 條付費條目因工作區之模型存取設定失敗，非 CLI 改變）。同版本於 2026-12-31 另以 `oc:opencode/crux-alpha-free` 實跑（第 178 條），並查證事件流之脈絡壓縮標示（第 179 條） | 不需更新（目錄增 4 條：Console 2、Go 2） |
| Antigravity（`agy`） | 1.5.20 | 2026-11-30 | `agy:gemini-4-hydrogen-high` 條目（`readOnly`、`skipPermissions: false`、`addDirs`）之 argv 與 stdin（`stream-json`）兩路徑回 `OK`；`readOnly` 下要求寫入工作區內之檔未落地（stdout 非空 `WRITE=FAILED`）；既有五條 agy 條目之模型仍在型錄；新條目 `agy:gemini-4-neon-high`、`agy:gemini-4-carbon-high`（型錄新增，第 104 條）各回 OK、`readOnly` 金絲雀未落地；`/usage` 群組改變見第 101 條 | 須更新（第 101 條，已改；目錄增 2 條） |

#### Options shared by all dispatch functions:
| key | type | default | description |
| --- | --- | --- | --- |
| `exe` | String | 各CLI名稱 | 執行檔名稱或絕對路徑；**未給（`undefined`、`null`）用各CLI名稱，給了而非非空字串（含`''`）以`params`拒絕、不起子進程**（不退回PATH上之預設執行檔，第79條）；給予名稱時由系統`PATH`解析；**`.cmd`／`.bat`只給檔名時依 cmd.exe 語意先搜子進程`cwd`再搜`PATH`**（wsemi ≥1.9.16），`cwd`為不可信之工作區時請給絕對路徑（或以`resolveProviders`之`exes`注入）；不存在之`.cmd`／`.bat`、npm shim 形狀之`.cmd`而其入口檔缺失者（wsemi ≥1.9.17）皆為`errorType: 'spawn'`且不重試 |
| `model` | String | `''` | 模型ID，未給（`undefined`／`null`／`''`）則不帶模型旗標，由CLI自行決定；**給了而非原始非空字串（數字、物件等）以`params`拒絕、不起子進程**（不改用CLI預設模型，第88條） |
| `extraArgs` | Array | `[]` | 額外命令列旗標字串陣列，接於固定旗標之後；**未給（`undefined`、`null`）為無，給了而非字串陣列（單一字串、數字、物件，或含非字串元素）以`params`拒絕、不起子進程**（不略過，第152條）；`dispatchClaude`另見其`readOnly`、`effort`之並用限制（`dispatchAntigravity`於stdin路徑下，不得含`--output-format`等與stdin傳法衝突之旗標，見其`promptVia`） |
| `timeoutMs` | Integer | `300000` | 逾時毫秒，逾時將強制關閉子進程及其子孫程序；須為**1至2147483647之整數**（計時器上限，可為數字字串），**超過上限、`Infinity`、小數、0、負數、`'0x10'`、包裝物件等一律視為未給而用預設，不夾至上限、不報錯**（判定同wsemi `execCli`；單一來源`castTimerMs.mjs`）；**全套件統一預設**(所有轉接器與各層一致，單一來源`dfTimeoutMs.mjs`)，由opt傳入即可覆寫 |
| `cwd` | String | `process.cwd()` | 子進程工作目錄；**未給（`undefined`、`null`）用`process.cwd()`，給了而非非空字串（含`''`）以`params`拒絕、不起子進程**（不退回`process.cwd()`而在別的目錄動手，第79條）。相對路徑於呼叫當時轉為絕對路徑，其後切換工作目錄不影響（第185條）。**`dispatchOpencode` 另會把其絕對路徑同步注入環境變數 `PWD`**（覆寫呼叫端 `env` 內之同名變數）：opencode 以**繼承之 `PWD`** 優先於子進程真實 cwd 決定 session 目錄（原始碼 `run.ts`：`process.env.PWD ?? process.cwd()`），而 Git Bash 與 Linux/macOS 的 shell 都會設 `PWD`；2026-09-23 實測未同步時 opencode 會在父程序目錄讀寫（讀相對路徑回 NOTFOUND 且 `ok: true`，允許寫檔時檔案落在父程序目錄）。claude／codex 同組探針遵循 cwd，不受影響 |
| `validate` | String\|Function | `undefined` | `stdout`驗證規則，可用`'nonempty'`、`'json'`、`'min:100'`，多規則以逗號串接，亦可給予`(stdout)=>Boolean`或回傳 Promise 之函數（以 resolve 值之真假判定；1.0.49 起，此前 Promise 恆視為通過）。驗證與子進程／HTTP **共用該次嘗試之`timeoutMs`**（等待上限為`timeoutMs`減去該次已耗時間；子進程耗時接近`timeoutMs`時驗證可用時間很少）；同步拋錯或 reject → `stderr`前綴`validate threw: <訊息>`，逾時 → `validate timed out: did not settle within <N>s`，皆為`OUTPUT_VALIDATION_FAILED`（`errorType: 'validation'`，不觸發冷卻、照常遞補），訊息截斷至 500 字元；逾時不會取消驗證函數本身之工作（無取消訊號），且逾時以事件迴圈可前進為前提（同步死迴圈或無止盡之微任務不在保證內）；結果之`durationMs`含驗證時間 |
| `maxRetries` | Integer | `0` | 失敗後最大重試次數（**0至4294967295之整數或其十進位數字字串**；`Infinity`、小數、負數、`'0x10'`、超過上限者視為未給＝0，不夾上限，判定同wsemi `iseint`之count，第82、138條），遇`ENOENT`、exit code 2或無法啟動子進程之同步錯誤（如命令列過長、權限不足、非有效執行檔、參數含空字元；wsemi ≥1.9.15）視為不可重試而立即中止。**`dispatchOpencode`另有不佔此次數之「暫時性錯誤重試」**：失敗訊息含`database is locked`（本機資料庫鎖競爭）、非逾時、失敗耗時＜15秒且尚未執行過工具（stdout無`tool_use`事件，重試會重跑整個提示詞）者，多重試**一次**（等2秒、再過守門），`attempts`照實累計；`maxRetries`為0時其他失敗仍只一次（見行為變更第65條） |
| `spawnGate` | Boolean\|Object | `undefined` | **僅CLI類四個轉接器**（`dispatchOpencode`／`dispatchClaude`／`dispatchCodex`／`dispatchAntigravity`）：spawn前之機器級守門。`false`關閉；未給＝預設（**只對`opencode`且`exe`為真的`opencode`時啟用**，其餘三家預設不限）；`true`＝預設且不受`exe`比對限制；物件逐鍵覆寫`maxCli`／`ramUsedMax`／`cpuMax`（`false`關閉該項）、`minGapMs`（放行最小間隔，opencode預設1500毫秒，`false`關閉）、`pollMs`、`gateWaitMaxMs`、`images`等。非預期之值改用預設而不報錯。完整說明見「CLI spawn 守門」。守門等待（含放行間隔）不計入該次`timeoutMs` |

其餘設定會原樣轉傳給`wsemi`之`execCli`（`stopRetryIf`、`beforeRetry` 除外：為本套件自用之重試接縫鍵，不轉傳，見行為變更第 111 條），例如`retryDelayMs`、`maxBuffer`、`onStdout`、`onStderr`、`env`（`env`以淺層副本轉傳；含拋錯之 getter 或為已撤銷之 Proxy 者回`errorType: 'params'`，1.0.49 起，此前 reject）。注意：`onStdout`／`onStderr`回調內拋出之錯誤**不會被攔截，將使行程崩潰**（wsemi 文件載明），回調為 async 者其 rejection 亦同，請於回調內自行處理；`validate`之自訂函數拋錯、reject 或逾時則視同驗證失敗（見上表`validate`列）。

#### Options only for dispatchOpencode:
| key | type | default | description |
| --- | --- | --- | --- |
| `key` | String | `''` | 該provider之API key，須與`provider`同時給予才會以`OPENCODE_AUTH_CONTENT`注入；未給（`undefined`、`null`、`''`）沿用登入狀態，**給了非字串之值＝`params`拒絕、不起子進程**（不靜默改沿用`auth.json`）。注入之金鑰（及`opt.env`自給或繼承之`OPENCODE_AUTH_CONTENT`所含之金鑰）於結果之`stdout`／`stderr`／`error`／`failureDetail`與`onStdout`／`onStderr`回調遮蔽為`***`，回調以列為單位（見行為變更紀錄第 93、95 條） |
| `provider` | String | `''` | `key`所屬provider名稱，須與`model`為同一組；未給（`undefined`、`null`、`''`）沿用登入狀態；**`key`有效而`provider`給了非字串之值（數字、布林、物件、陣列等）＝`params`拒絕、不起子進程**（不靜默不注入`key`而改沿用`auth.json`，第85條）；未給`key`者不判 |
| `useStoredAuth` | Boolean | `true` | 未注入金鑰時是否沿用本機`auth.json`之登入。`false`代表以空憑證（`OPENCODE_AUTH_CONTENT='{}'`）匿名存取，用於opencode免費模型，避免結果隨本機登入帳號而異（登入帳號之工作區未開該模型時會回`Model is disabled`）；已同時給`key`與`provider`時不作用；**給了而非布林（如`'false'`、`0`）＝`params`拒絕、不起子進程**（不視為`true`沿用登入，第85條） |
| `config` | Object\|String | `null` | opencode設定內容，將以`OPENCODE_CONFIG_CONTENT`注入，供補上第三方provider之定義；未給（`undefined`／`null`）與`''`沿用使用者既有設定，**給了而非字串亦非一般物件（數字、布林、陣列、`Map`、函數、包裝物件等）以`params`拒絕、不起子進程**（不悄悄沿用既有設定——其內可載model與provider之預設；第88條） |
| `agent` | String | `'build'` | opencode代理名稱 |
| `outputTokenMax` | Integer\|String | `128000` | **單次回應輸出上限（token，reasoning＋output 合計）**，注入子進程環境 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX`（2026-11-04 起，Gitea #78）。opencode 自身預設 `32000`，實際上限為此值與模型型錄 `limit.output` 之**較小者**。取值優先序：①`opt.outputTokenMax`（有效正整數，數字或數字字串）→ ②呼叫端環境（`opt.env` 或本行程 `process.env`）已設之有效值（原樣保留，不覆蓋）→ ③套件預設 `128000`。**`opt.outputTokenMax` 給了而無效（`0`、負數、小數、`'abc'`、`''`、`Infinity`、布林…）以 `params` 拒絕、不起子進程**（第 88 條；修前視為未給而悄悄改用預設或呼叫端環境）；未給（`undefined`／`null`）才走②③。環境內之無效值不報錯（CLI 本就會靜默忽略而回 `32000`，故以預設覆蓋）。給 `32000` 即回到 CLI 原預設。**代價**：①伺服器以「輸入＋`max_tokens` ≤ context」驗請求，上限每調高 N，可用輸入約少 N（context 1M 者可忽略；context 26 萬級者從 32000 調到 128000 約少 96K，目錄內此級且型錄輸出上限逾 32000 之條目故明給 `32000`，現為 `oc:opencode/nemotron-3.5-lightning-free`、`oc:opencode/flint-v1.1-free`、`oc:opencode/iceman-free`、`ocgo:opencode-go/iceman-contributor-free` 四條；原另有 `oc:opencode/flint-40b-free`，2026-12-10 下架，見第 123 條；`flint-v1.1-free` 為 2026-12-13 新增之另一個 id，見第 125 條）；②不延長 `timeoutMs`，長推理真的用到上限時耗時隨之增加（實測 3 萬字元提示詞＋`high`：glm 382 秒、deepseek 511 秒，預設 `timeoutMs` 300000 不夠）；③額度只計實際產出之 token。依據與診斷見「推理模型長提示詞回空字串／被截斷」 |
| `detectTruncation` | Boolean | `false` | 是否偵測輸出被上限截斷。`true` 時本轉接器自加 `--format json`、解析事件流後把 `stdout` 還原為預設格式的文字（未截斷時與預設路徑**逐位元相同**；`stderr` 不含 `> agent · model` 標頭與工具進度行，錯誤事件還原為 `Error: 訊息`），並在**最後一步**終止原因為 `length` 時回報失敗：`errorType: 'incomplete'`、`error` 以 `INCOMPLETE_RESPONSE` 開頭、結果另帶 `truncated: true`、`finishReason: 'length'`、`tokens`（`{ total, input, output, reasoning, cache }`），**不驗證、不重試**（確定性），`stdout` 保留已產出之部分文字（可交 `salvageTruncatedArray`）。未開（預設）時行為與修前逐位元相同。`extraArgs` 自帶 `--format json` 者視為要原始事件：`stdout` 不改寫，仍判截斷；自帶其他格式者無從偵測。開啟後亦判得出任務中途之脈絡壓縮（結果加 `compacted: true`，不影響成敗，見〈Result of dispatch functions〉）。內建 `ocgo:` 條目皆已開，`oc:` 條目未開（可於條目或 `patch` 自加） |
| `acceptTruncated` | Boolean | `false` | 僅 `detectTruncation: true` 時有作用：`true` 放行「終止原因 `length` 且有可見輸出」之結果（照常交 `validate`，結果標 `truncated: true`）；可見輸出為空者仍失敗。規則與 REST 轉接器相同（`checkTruncation.mjs`） |
| `opencodeLog` | String\|Boolean | 依平台推得 | 失敗（exec 或逾時）時擷取 opencode 日誌上游原因所讀的日誌檔（Gitea #110）。未給：`<XDG_DATA_HOME 或 ~/.local/share>/opencode/log/opencode.log`（`opt.env.XDG_DATA_HOME` 優先於 `process.env`，找不到 `opencode.log` 時退用同資料夾最新之 `*.log`）；字串：改讀該檔；`false`：不讀。只在失敗時讀一次（檔尾至多 2 MiB），取失敗時刻前後各 60 秒內 `providerID`／`modelID` 與 `model`（須為 `provider/model`）相符之 `level=ERROR` 行，結果附 `errorDetail.upstream` 並把簡短分類放進 `error` 文字（如 `Exit code 1 [overloaded]: …`）；找不到、不存在、不可讀皆略過、不拋錯。見行為變更紀錄第 69 條。**日誌列印到 stderr 時（`stopOnLimit` 預設 `true`）不讀日誌檔**，改取本次 stderr 之 ERROR 列（opencode 此時不寫入日誌檔），本選項不作用（第 74 條） |
| `continueLoopOnDeny` | Boolean | `false` | `ask` 權限被自動拒絕（`opencode run` 無介面模式未加 `--auto`）時 opencode **整個工作階段結束、離開碼仍為 0**；預設（不開）由本轉接器判讀並回 `ok: false`、`errorType: 'denied'`（`error` 以 `PERMISSION_DENIED:` 開頭，另帶 `failureDetail`、`deniedTool`〔事件流所見被拒之工具名〕、`deniedRule`〔stderr 簽章行之類別與樣式〕；判讀：事件流〔`detectTruncation`〕最後一步為 `tool-calls` 且有被拒之 `tool_use` 且該步內無可見文字〔被拒之同一步已交出答案者不判〕，或預設格式下 stderr 見 `permission requested: …; auto-rejecting`（指令含換行而拆成多行者亦可判讀，第183條）且 stdout 為空；規則明訂 `deny` 者、續跑之工作階段、離開碼非 0 者不改標；`dispatchAiFallback` 視為與金鑰無關而整組跳過、改派下一條目）。`true` 時把 `experimental.continue_loop_on_deny: true` 併入注入之 `config`（物件、JSON 字串皆可，保留其餘鍵；字串須為 JSON 物件否則 `params`；未給 `config` 則單獨注入），被拒只把錯誤交回模型、工作階段續跑（權限規則不變）。**唯讀條目（`edit: 'deny'`、`bash: 'ask'`）不要開**：被鎖擋下之回覆會變成「看似成功」而遞補鏈不換家；內建條目一律不帶（第81條） |
| `stopOnLimit` | Boolean | `true` | 主要請求遇**免費池用盡**（`Free usage limit reached`）、**免費層 429**（`Rate limit exceeded`）或**訂閱（`opencode-go`）到頂**（`OpenCode Go usage limit reached`）時樹狀終止子行程、數秒內回失敗（opencode 此時 `run` 不結束；Gitea #156、#158）。`true`：未給 `--print-logs` 類旗標者自動補 `--print-logs --log-level ERROR`（已給者不重複、不覆寫）並逐行監看 stderr，`agent` 非 `title`（`mode` 存在時須為 `primary`）之該類錯誤列〔免費池用盡與 429 為 `providerID=opencode`、訂閱到頂為 `providerID=opencode-go`〕即終止（429 只認 `-free` 模型），回 `errorType: 'quota'`＋`failureKind: 'no-credit'`（免費池用盡；訂閱到頂另帶 `limitScope: 'key'`、`limitWindow`、`limitResetsInMs`、`limitUntil`）或 `failureKind: 'rate-limit'`（429），該次不重試；`false`：不補旗標、不監看（同修前，以逾時回報）。見行為變更紀錄第 74、75 條 |

#### Options only for dispatchClaude:
| key | type | default | description |
| --- | --- | --- | --- |
| `key` | String | `''` | Anthropic Console之API金鑰（`sk-ant-…`）。**給予有效字串即以API金鑰計費**（與Claude訂閱額度分開計費）：只在**該次子進程**之環境設`ANTHROPIC_API_KEY`（不寫入`process.env`、不進命令列），並自該子進程環境移除會優先於它或與之衝突之憑證變數（`ANTHROPIC_AUTH_TOKEN`、`CLAUDE_CODE_USE_BEDROCK`／`VERTEX`／`FOUNDRY`／`MANTLE`／`ANTHROPIC_AWS`、`CLAUDE_CODE_OAUTH_TOKEN`、`ANTHROPIC_PROFILE`、`ANTHROPIC_FEDERATION_RULE_ID`；`opt.env`中同名者亦移除），**另移除繼承自`process.env`之父Claude Code session連結變數**（前綴`CLAUDE_CODE_`、`CLAUDE_AGENT_SDK_`與`CLAUDECODE`、`CLAUDE_PID`、`CLAUDE_EFFORT`、`CLAUDE_JOB_DIR`；保留`CLAUDE_CODE_GIT_BASH_PATH`；`opt.env`明確傳入者保留，見下方「在 Claude Code 工作階段內呼叫時」），結果之`stdout`／`stderr`／`error`與`onStdout`／`onStderr`回調收到之文字遮蔽該key（遮蔽字樣`***`；`stderr`／`error`／stderr 回調與失敗之`stdout`另遮蔽`sk-ant-`樣式與內建憑證樣式〔網址帳密、`password`／`token`鍵值對、`Bearer`〕；回調以列為單位收到文字，結尾無換行之一段於子進程結束後補送）；key 含 NUL 字元回`INVALID_KEY`。未給（`undefined`、`null`、`''`）＝沿用登入態，行為與無此參數時完全相同；**給了而無效（非字串：數字、物件、陣列、`String`包裝物件、已撤銷之`Proxy`等）＝`params`拒絕、不起子進程**（不靜默改走登入態或繼承之環境金鑰；1.0.105 起，見行為變更紀錄第77項）。經`dispatchAiFallback`時由條目之`keys`逐把注入（`claude-api:`條目）。詳見下方「Claude以API金鑰計費」 |
| `crossCheck`／`fetch`／`crossCheckBaseURL`／`crossCheckModel` | Boolean／Function／String／String | `true`／全域`fetch`／`https://api.anthropic.com`／`claude-haiku-5-5` | **「沒額度」交叉確認**（僅 API 金鑰在場時有意義：`key`有效，或不建議的`opt.env.ANTHROPIC_API_KEY`）：CLI 失敗且字樣判為沒額度（`failureKind: 'no-credit'`）時，以同一把金鑰對 REST 送極小請求（`max_tokens: 1`）確認——REST 亦沒額度才判`no-credit`；REST 成功判`env-error`（呼叫方式或環境錯誤，**不得當成沒額度**）；其餘結果判`other`；**本次執行之輸出已證明該金鑰計費過者（做到一半才用盡）不論 REST 結果皆判`no-credit`**（需`--output-format json`或`stream-json`，純文字輸出無從判斷；第 188 條）。`crossCheck: false`＝只憑 CLI 字樣（誤判風險自負；給了而非布林以 `params` 拒絕、不起子進程，第 88 條）；`fetch`可注入（測試不發真實請求；給了而非函數以 `params` 拒絕，不改走全域 `fetch`，第 88 條）。失敗結果另帶`failureKind`、`failureDetail`、`crossCheck`（`{ done, restKind, restStatus }`）；成功結果與訂閱路徑不帶。詳見下方「失敗細分類 `failureKind`」 |
| `skipPermissions` | Boolean | `true` | 是否帶`--dangerously-skip-permissions`旗標，`false`代表保留CLI權限閘門（見上方Security說明）；**未給（`undefined`、`null`）用`true`，給了而非布林（含`'false'`、`0`）以`params`拒絕、不起子進程**（不退回`true`關掉閘門，第79條）。`extraArgs` **勿帶 `--bare`**：bare 模式不讀 OAuth 登入會直接認證失敗，且官方預告 `--bare` 將成為 `-p` 之預設（屆時訂閱條目會一併失效，見 `dispatchClaude.mjs` 檔頭）；帶 `--restricted` 時本欄須為 `false`（restricted 拒絕 bypassPermissions，2026-09-23 實測同時帶即報錯） |
| `readOnly` | Boolean | `false` | **機械防寫**（第 150 條）：`true` 加 `--tools Read,Glob,Grep --strict-mcp-config`，模型只有讀檔三工具並排除所有 MCP 工具（無法寫檔或執行指令，亦失去 WebFetch、WebSearch），與 `skipPermissions` 正交；**未給（`undefined`、`null`）用 `false`（不帶旗標），給了而非布林以 `params` 拒絕、不起子進程**；`extraArgs` 含 `--tools`、`--allowedTools`（`--allowed-tools`）、`--mcp-config`、`--strict-mcp-config`、`--dangerously-skip-permissions`、`--allow-dangerously-skip-permissions` 之一時與 `true` 並用以 `params` 拒絕；內建 `claude:` 與 `claude-api:` 條目皆自帶 `true`（見「內建 CLI 條目之防寫機制對照」） |
| `effort` | String | `''` | 思考強度：`'low'`、`'medium'`、`'high'`、`'xhigh'`、`'max'`，對應 `--effort`；未給（`undefined`、`null`、`''`）不帶旗標、由 CLI 自行決定，**給了而不在其內以 `params` 拒絕、不起子進程**；`extraArgs` 含 `--effort` 者並用時以 `params` 拒絕（第 150 條） |

#### Options only for dispatchCodex:
| key | type | default | description |
| --- | --- | --- | --- |
| `sandbox` | String | `'workspace-write'` | 沙箱模式，可用`'read-only'`、`'workspace-write'`、`'danger-full-access'`。**未給（`undefined`、`null`）用預設；給了而非非空字串（含`''`、數字、物件、包裝物件）以`params`拒絕、不起子進程**（不退回`workspace-write`放寬沙箱；第79條） |
| `cleanCodexRefs` | Boolean | `true` | 派工結束後清除 Codex 於`cwd`所在 git repo **新留下**之`refs/codex/*`（Codex 之 turn-diff 檢查點 ref 曾使目標 repo 之 `git gc` 報 `bad object`）：派工前列出`refs/codex/`下既有 ref 為基準，結束後（成功或失敗）只刪基準中不存在、前綴恰為`refs/codex/`者，不碰其他 ref（含`refs/codex-x/`、`refs/heads/codex/`）與派工前即存在者；最佳努力（git 不存在、`cwd`非 repo、逾時皆略過，不影響結果）；有清除者結果另帶`codexRefsRemoved`（個數）；`false`不清；**未給（`undefined`、`null`）為開，給了而非布林以`params`拒絕**（破壞性開關不退回「開」）。（第80條） |

**Windows 診斷：Codex 回報所有命令 `blocked by policy`（Codex ≥0.149）**

Codex 0.149 起 Windows 預設走 elevated 沙箱（專用使用者 `CodexSandboxOffline`/`CodexSandboxOnline`＋WFP 網路過濾＋家目錄 read ACL），**需一次性管理員設定**；設定未完成時 execpolicy 會在 spawn 前拒絕**所有** shell 命令（含 `Get-Content`、`rg` 等唯讀命令），錯誤形如 `CreateProcess { message: "Rejected(\"... blocked by policy\")" }`——Codex 讀檔即是執行 shell，等同完全不能讀檔。

- **判別**：`~/.codex/.sandbox/setup_marker.json` 不存在、且 `~/.codex/.sandbox/sandbox.<日期>.log` 只有 `START` 沒有 `SUCCESS` ＝ 設定未完成。
- **正解**：以互動模式跑一次 `codex` 完成設定（會要求 UAC 提權），完成後 `setup_marker.json` 出現，`read-only`／`workspace-write` 皆可正常執行命令（2026-08-26 於 Codex 0.149.0＋Windows 11 26200 實測：設定完成前全擋、完成後五種設定全通）。2026-09-23 補：`windows.sandbox` 於 0.156.1 之官方 config reference 仍為 `unelevated | elevated`；新版 Windows sandbox 文件另載明 elevated 設定失敗時 Codex 會改用 unelevated（「Codex switched me to the unelevated sandbox」），「全擋」為 0.149 之觀察、未於未設定之機器以新版重測。
- **臨時繞道**：`extraArgs: ['--config', 'windows.sandbox="unelevated"']`——跳過管理員設定即可執行，但**隔離較弱**（無專用使用者與網路過濾）；本套件**刻意不**將此設為 Windows 預設，避免在已完成設定的機器上默默降級沙箱。
- **靜默失敗警語**：被擋時 Codex 常回「請貼上檔案內容」之合法字串，會通過 `validate: 'nonempty'` 被當成功。凡需 Codex 讀檔的任務，`validate`／工作流 `check` 應要求回覆**引用指定行原文**，不要只驗非空；派長任務前先以「讀一個檔並引用第 N 行」做最小探測。

#### Options only for dispatchAntigravity:
| key | type | default | description |
| --- | --- | --- | --- |
| `model` | String | `''` | 須為`agy models`**第一欄之slug**（如`gemini-4-neon-low`、`gemini-helium-high`、`gemini-4-hydrogen-high`〔Hydrogen之檔位為low／medium／high／xhigh〕），或其去掉檔位之基礎slug（如`gemini-4-neon`，可搭配`effort`；以`agy -p /effort --model <slug> --output-format json`驗證）；agy錯誤訊息列出的是顯示名稱而非slug，勿照抄。**未給（`undefined`／`null`／`''`）時由agy決定，agy 1.4.0實測預設為Gemini 4 Argon (Medium)（耗用Argon之7天額度，預設可能隨agy版本變動）**；**給了而非原始非空字串以`params`拒絕、不起子進程**（不改用agy預設模型，第88條）；內建providers條目皆明給 |
| `effort` | String | `''` | `'low'`、`'medium'`、`'high'`（以`agy -p /effort --model <slug> --output-format json`之available為準，不耗額度），需agy>=1.1.11；建議搭配不帶檔位之基礎slug（如`gemini-4-neon`），與帶檔位slug併用且檔位不一致時agy回conflicts錯誤；未給（`undefined`／`null`／`''`）不帶`--effort`，**給了而非原始非空字串以`params`拒絕、不起子進程**（不改用agy預設檔位，第88條） |
| `promptVia` | String | `'auto'` | 提示詞傳法（Gitea #94）。`'argv'`：走`--print`旗標（命令列），超過30000字元回`prompt too long`（params，不spawn），行為同舊版；`'stdin'`：走`--input-format stream-json`，自stdin送一行NDJSON，**不受命令列上限約束**（本機agy 1.5.2實測37504字元成交），輸出解析`result`事件——`stdout`仍為純回覆文字（`result.response`，`validate`對它判定）、原始NDJSON放結果之`raw`、**無`result`事件一律失敗**（agy對不認得之輸入事件離開碼為0）；`'auto'`：不超過30000字元走argv（與舊版相同）、超過走stdin。需agy>=1.1.15（stdin路徑spawn前先以`agy --version`探測並快取，舊版回params錯誤並指引`agy update`）；stdin路徑下`extraArgs`不得含`--output-format`、`--input-format`、`--print`／`-p`／`--prompt`、`-i`／`--prompt-interactive`（回params錯誤）。無效值回退`'auto'` |
| `skipPermissions` | Boolean | `true` | 是否帶`--dangerously-skip-permissions`旗標；未給（`undefined`、`null`）用`true`，給了而非布林以`params`拒絕、不起子進程（第79條）；**`false` 只擋工作區外之寫入，要真防寫請用下列 `readOnly`** |
| `readOnly` | Boolean | `false` | **真防寫**（排程第 445 項，第 90 條）：`true` 加 `--settings '{"permissions":{"deny":["write_file(*)","command(*)"]}}'`（本次工作階段限定、不存檔），工作區內之寫入（檔案工具與 shell 指令）皆被擋、讀取照常；被擋時 agy 回 `ok: true` 與說明文字（非空）；未給（`undefined`、`null`）用 `false`（不帶旗標，行為同修前），給了而非布林以 `params` 拒絕、不起子進程；`extraArgs` 自帶 `--settings` 時與 `true` 並用以 `params` 拒絕；內建 agy 條目皆自帶 `true`（見「內建 CLI 條目之防寫機制對照」） |
| `printTimeout` | String | 由`timeoutMs`推導 | agy自身等待上限（如`'10m'`、`'630s'`），預設`timeoutMs`加30秒，**恆大於`timeoutMs`令外層先逾時**（agy自身逾時是離開碼0之部分輸出、不是錯誤，見行為變更紀錄第32條），一般無須手動設 |
| `addDirs` | Array | 自動納入cwd | 加入workspace之目錄字串陣列，逐項展開為`--add-dir`。agy以自身scratch目錄為工作區而**不採子進程cwd**，故未給時自動納入有效cwd令檔案可視範圍與其他CLI一致；明示給陣列(含`[]`代表不揭露任何目錄)則完全尊重呼叫端（含有效字串者無效元素略過）；**給了而非陣列、不可讀、或元素全無效者以`params`拒絕、不起子進程**（不退回`[cwd]`放寬可視範圍，第79條） |
| `timeoutMs` | Integer | `300000` | 全套件統一預設 |

注意：agy預設（`promptVia: 'auto'`）不超過30000字元走`--print`旗標（命令列受Windows上限約束），超過改走stdin的`--input-format stream-json`（見上表`promptVia`與行為變更第68條）；明給`promptVia: 'argv'`者超過30000字元仍回傳錯誤結果物件（不reject）。把純文字塞stdin而不帶`--print`會進互動模式卡住——stdin路徑必須是stream-json，不是「把prompt寫進stdin」。

#### Choosing CLI or API (判準):
選 `kind` 的唯一判準是**這一步需不需要「工具」**：

| 這次呼叫要做的事 | 選用 | 理由 |
| --- | --- | --- |
| 讀本機檔案、grep、執行指令、抓網頁、寫檔 | **CLI類**：`opencode`／`claude`／`codex`／`antigravity` | CLI本身是agentic harness，自帶完整工具迴圈，呼叫端什麼都不必做 |
| 摘要、分析、改寫、翻譯、產出JSON（素材皆已在prompt內） | **API類**：`api-openai-compat`／`api-openai-responses`／`api-anthropic` | 免安裝免登入，且實測較快（Agnes：API 1~2.5s vs CLI 4~6s） |
| Claude、要工具、走**訂閱額度** | `claude`（不給`key`；內建`claude:`條目） | 沿用本機登入態 |
| Claude、要工具、走**Anthropic API金鑰計費** | `claude` + `key`（內建`claude-api:`條目） | 見下方「Claude以API金鑰計費」 |
| Claude、純文字、走**Anthropic API金鑰計費** | `api-anthropic`（內建`anthropic:`條目） | 直呼Messages API，不受Claude Code版本與憑證優先序影響 |

**API類不支援工具，且不會自建工具迴圈**——實測（2026-08-11）閘道端零內建工具：Zen與Agnes對 `tools:[{type:'web_search'}]` 皆回400並要求 `function.parameters`，即只接受「呼叫端自行定義且自行執行」的function工具。協定層雖支援function calling（Zen之 `nemotron-3-ultra-free` 與Agnes皆實測回 `finish_reason:'tool_calls'`），但工具的定義、執行、錯誤處理與安全邊界全須自行實作維護，等同重造CLI已提供的harness。故模型回 `tool_calls` 時本套件一律以 `TOOL_CALLS_UNSUPPORTED` 回報失敗，不假裝成功。

另注意 `tool_calls` 有**會話束縛**（`tool_call_id` 須於同一條messages串內回填），無法暫停後跨行程外傳給上層agent代跑；工作流各名額（如 `runFanout` 的agents）也只是同行程的async函數呼叫而非獨立agent，故「讓外殼agent提供工具給工作流內的模型使用」在本架構下不成立——**需要工具就選CLI類kind**。

**混用才是常態**：同一條 `dispatchAiFallback` 鏈可逐條目混搭kind，工作流各階段亦然——產生候選與整合收斂等純文字階段走API，需要翻閱專案檔案的階段換CLI。

**先選對端點型別，再選kind**：同一個閘道的不同模型可能走不同端點，打錯端點會得到 **HTTP 500 而非 404**，極易被誤判為「模型故障」而反覆重試。以 OpenCode Console（原 Zen）為例（[官方端點對照表](https://opencode.ai/v2/docs/console/models/)，路徑 2026-11-03 查證；基底 `https://opencode.ai/inference`，其後依協定分流）：

| 端點 | 對應kind（`baseURL`） | 該端點之模型（Console） |
| --- | --- | --- |
| `/inference/openai/v1/chat/completions` | `api-openai-compat`（`https://opencode.ai/inference/openai/v1`） | deepseek／glm／kimi／minimax／nemotron／mimo 等 |
| `/inference/openai/v1/responses` | `api-openai-responses`（同上） | GPT 系、Grok 系、Muse 系 |
| `/inference/systemone/v1/systemone` | `api-typesafe-systemone`（`https://opencode.ai/inference/systemone/v1`） | jev 系（TypeSafe System One 決策模型，須給 `questions`） |
| `/inference/anthropic/v1/messages` | Anthropic 官方端點用 `api-anthropic`；Console 之 `/messages` 是否相容尚未驗完（2026-11-03 假金鑰：`x-api-key` 與 `Bearer` 皆被辨識為憑證，成功路徑須付費模型，未實測），仍改用 `opencode` CLI kind | Claude 系、Qwen 系 |
| `/inference/google/v1beta/models/<id>:generateContent` | 本套件無（改用 `opencode` CLI kind） | Gemini 系 |

模型清單是唯一例外：`GET https://opencode.ai/inference/v1/models`（匿名亦可查；帶金鑰時清單依該金鑰之工作區與權限縮減，2026-11-03 本機一把金鑰僅見 9 個免費模型、另一把見 79 個）。官方 `harnesses` 頁載「付費與 Go 文字模型可經任一協定，非原生者由 Console 轉譯」，與 `api/inference` 頁「每個模型只屬於一種 API 家族」並存，付費模型跨協定是否可行**尚未實測**，本表仍以各模型之原生端點為準。

實測佐證：`muse-spark-1.2/1.3` 走 `/chat/completions` 連續 10 次 500，同金鑰同模型改打 `/responses` 立即 200；且 1.2 於 2026-08-21 曾以 `/chat/completions` 成功——**閘道會事後改路由，「以前能用」不構成「現在該能用」**。完整診斷流程見 [src/providers.mjs](https://github.com/yuda-lyu/w-dispatch-ai/blob/master/src/providers.mjs) 檔頭。

#### Options only for dispatchApiOpenaiCompat:
| key | type | default | description |
| --- | --- | --- | --- |
| `baseURL` | String | 必填 | API基底網址，將於尾端接上`/chat/completions` |
| `model` | String | 必填 | 模型ID（Console 之模型名不帶`opencode/`前綴） |
| `key` | String | `''` | API key，以`Bearer`置於`Authorization`標頭，省略（`undefined`、`null`、`''`）代表不帶認證；**給了非字串之值＝`params`拒絕、不送請求**（不靜默改送不帶認證之請求） |
| `system` | String | `''` | system提示詞，置於messages首位 |
| `body` | Object | `{}` | 額外請求本體（`temperature`、`max_tokens`、`response_format`等），同名鍵覆寫預設；給了而非一般物件（字串、數字、陣列等）以`params`拒絕、不送請求（第88條；四個REST轉接器同） |
| `headers` | Object | `{}` | 額外請求標頭，同名鍵（**不分大小寫**）覆寫預設而不重複送出。**預設帶 `Accept-Encoding: identity`**：伺服器若壓縮了回應卻漏標 `Content-Encoding`，Node 內建 fetch 不會解壓，本轉接器只拿到亂碼而回 `INVALID_RESPONSE`（三個 REST 轉接器同步）。重現條件：安裝方 2026-09-24 於 Zen 長回應（約 35 秒）實測，fetch 所見標頭為 0 個、本體 9,224 bytes 為 brotli，改帶 identity 則為 22,124 bytes 之 JSON；本機同日取樣 7 次未重現，推測漏標只在特定條件（長回應）出現。要改回允許壓縮可給 `{ 'Accept-Encoding': 'gzip, deflate, br' }` |
| `timeoutMs` | Integer | `300000` | 逾時毫秒，逾時中止請求（含回應串流讀取）；全套件統一預設 |
| `maxRetries` | Integer | `0` | 失敗重試次數；**4xx(429除外)為客戶端錯誤不重試**，截斷（見`acceptTruncated`）亦不重試（同一請求必然再截斷），429/5xx/網路錯誤/逾時線性退避重試 |
| `acceptTruncated` | Boolean | `false` | **截斷預設失敗**：`finish_reason`為`length`或`content_filter`時，於`validate`之前回`errorType: 'incomplete'`（結果帶`truncated: true`，遞補層整組跳過）。`true`才放行`length`之截斷：有`validate`交其裁決、無則直接接受，結果仍標`truncated: true`；`content_filter`與可見輸出為空者一律失敗（空輸出之訊息附`reasoning_tokens`，常見於推理耗盡`max_tokens`）。`dispatchApiOpenaiResponses`同規則（`status: 'incomplete'`即截斷；`failed`不屬截斷）。**1.0.37 起行為改變**（此前截斷內容會交給`validate`判斷）：**直接呼叫`dispatchAiFallback`或轉接器、且`validate`內含搶救策略者，須自行給`acceptTruncated: true`**（`dispatchAiFallback`會原樣轉傳給轉接器）；工作流層`callAi`之預設見`salvageTruncatedArray`列 |
| `retryDelayMs` | Integer | `5000` | 重試間隔，實際為`retryDelayMs`×次數且上限15000ms |

結果結構對齊execCli：`stdout`為回覆內容、`code`為HTTP狀態碼（網路錯誤/逾時為`null`）、逾時`error`以`TIMEOUT`開頭、驗證失敗為`OUTPUT_VALIDATION_FAILED`——故可直接作為`dispatchAiFallback`條目（`kind: 'api-openai-compat'`，`keys`多金鑰輪替同樣適用）與工作流provider。

另追加`usage`欄位：原始回應之token用量物件**原樣透傳**（其字串值與屬性名若含本次金鑰則先遮蔽為`***`，數值不變；無則`null`；驗證失敗等已耗token之失敗亦帶出），經`dispatchAiFallback`（最終結果與`tried`歷程各項）與工作流層（`callAi`結果之`usage`欄）一路流出。CLI類轉接器無可靠來源故**無此欄**——對外提供OpenAI相容API的呼叫端可據此把「真實用量（REST路徑）」與「只能估算（CLI路徑）」分開處理。

**`errorType`機器可讀錯誤類別**（全部轉接器與`dispatchAiFallback`／`callAi`之失敗結果皆帶，成功結果無此欄；`error`字串保留不動，兩者並存）：

| errorType | 意義 | 出現於 |
| --- | --- | --- |
| `params` | 參數/設定檢核失敗（進入執行前即被擋） | 全部 |
| `timeout` | 逾時（execCli強殺或API abort） | 全部 |
| `spawn` | 子進程未能啟動（execCli 結果之`code`為`null`且帶`pid`鍵而值為`undefined`，不論錯誤碼：執行檔不存在、不存在之`.cmd`／`.bat`（wsemi ≥1.9.16）、npm shim 形狀之`.cmd`而其入口檔缺失（wsemi ≥1.9.17）、非有效執行檔、權限不足、命令列過長、參數或環境變數含空字元、cwd 不存在等） | CLI類 |
| `validation` | stdout未過`validate` | 全部 |
| `exec` | CLI非零離開碼之一般執行失敗（未能再機械細分） | CLI類 |
| `quota` | 額度用盡：`opencode` 之免費池或訂閱到頂、訂閱登入之 `claude`（第 139 條）、ChatGPT 訂閱之 `codex`（第 142 條）；重置時刻可得時另帶`limitUntil`。遞補層對用量達門檻而略過之條目亦記此值 | `opencode`、`claude`、`codex`、fallback層 |
| `http` | HTTP非2xx（`code`為狀態碼） | api類 |
| `fetch` | 網路層錯誤（DNS／連線拒絕／TLS／無效網址等）；送出前之例外（如金鑰含換行致標頭非法）之訊息會遮蔽標頭值 | api類 |
| `tool-unsupported` | 模型回tool_calls而api類不支援工具 | api類 |
| `invalid-response` | 回應結構不合規（缺`choices[0].message.content`、缺`output`陣列，或 systemone 缺`answers`／缺所請求題目之答案）；HTTP 200 但**本體非 JSON**時`error`另為`INVALID_RESPONSE: body is not JSON (<位元組數>, first bytes <前16位元組hex>, content-encoding=…, content-type=…)`，壓縮或損壞之本體可一眼辨識；本體逾 10 MB 上限（不論 HTTP 狀態）時`error`為`INVALID_RESPONSE: response body exceeds the 10 MB limit`，內容不保留（第 153 條） | api類 |
| `incomplete` | 回應未完整：截斷（`finish_reason`為`length`／`content_filter`、Responses API 之`status: 'incomplete'`；結果帶`truncated: true`）或 Responses API 之其餘非完成狀態（如`failed`，`truncated: false`）。截斷判定只適用 REST 文字類；CLI 類拿不到終止訊號，截斷無從判別（已知限制） | api類 |
| `refusal` | 模型拒答（HTTP 200 而回應註明為拒答）；`error` 以 `REFUSED:` 開頭，`stdout` 為已輸出之部分文字；同一請求換金鑰仍會被拒，不重試，`dispatchAiFallback` 整組跳過 | `api-anthropic` |
| `denied` | opencode 之 `ask` 權限被自動拒絕而整個工作階段結束（離開碼 0；規則決定，同規則下模型再發同樣之呼叫必被拒；`error` 以 `PERMISSION_DENIED:` 開頭，見 `continueLoopOnDeny`；2026-11-22 起）；另含 **`doom_loop`**（opencode 見同一工具以相同輸入連續 3 次即詢問，非互動自動拒絕並以**離開碼 1**結束；stderr 有 `permission requested: doom_loop (<工具名>); auto-rejecting`、離開碼非 0、原本判為 `exec`（非逾時、非驗證失敗、非啟動失敗）且限額偵測未判中時判定，`deniedRule` 為 `doom_loop (<工具名>)`，`error` 寫明處置：`config.permission` 加 `doom_loop: 'allow'`，真迴圈以 `timeoutMs` 收住；`continueLoopOnDeny` 管不到它；其他類別於離開碼非 0 時仍為 `exec`；2026-12-15 起，未發布）；`dispatchAiFallback` 整組跳過 | opencode |
| `aborted` | `shouldStop`中止 | fallback層 |
| `budget` | 時間預算用盡 | fallback層 |

僅涵蓋**機械可判**者：除上表`quota`所列之情形外，CLI類之其餘失敗（額度上限／金鑰無效／服務端錯誤，各家字樣不同且隨版本漂移）一律歸`exec`，套件不維護簽章表（與否決金鑰停用清單同一理由）——需細分時以`coolDetect`式注入自判，或依`tried`內之`error`與`stderr`自行決策。**例外（2026-10-25 起）**：`api-anthropic`與`claude`帶 API 金鑰之失敗結果另帶`failureKind`細分類（沒額度／脈絡過長／限流／過載／金鑰無效／無權限／網路／呼叫方式或環境錯誤／其他；REST 依 HTTP 狀態碼與`error.type`，CLI 依官方 stream-json 結構化欄位與 Claude Code 字樣），遞補層據以處置，見「Claude以API金鑰計費」之「失敗細分類 `failureKind`」；`errorType`照舊不變。其他 kind 仍不維護簽章表。

#### Options only for dispatchApiAnthropic:
直呼 Anthropic Messages API（`POST <baseURL>/v1/messages`），僅供純文字生成；需要工具請用`claude`（給`key`）。請求形狀：標頭`x-api-key`（金鑰，**非**`Authorization: Bearer`）、`anthropic-version: 2023-06-01`、`Content-Type: application/json`、`Accept-Encoding: identity`；本體`{ model, max_tokens: 16000, messages: [{ role: 'user', content: prompt }], system?, output_config?: { effort } }`（**不送**`temperature`／`top_p`／`top_k`／`thinking`／`stream`／`tools`）。
| key | type | default | description |
| --- | --- | --- | --- |
| `model` | String | 必填 | 模型ID，如`claude-opus-5-6`、`claude-sonnet-5-6`、`claude-haiku-5-5`、`claude-fable-5-2`（完整ID，不加日期後綴） |
| `key` | String | `''` | API金鑰（`sk-ant-…`，`.env`慣用`ANTHROPIC_KEYS`），置於`x-api-key`標頭，省略（`undefined`、`null`、`''`）代表不帶（直連官方端點會401）；**給了非字串之值＝`params`拒絕、不送請求** |
| `baseURL` | String | `https://api.anthropic.com` | 基底網址（不含`/v1`，尾端`/v1`會被去除），將接上`/v1/messages`；未給（`undefined`、`null`）用官方端點，**給了而非非空字串（含`''`）以`params`拒絕、不送請求**（不退回官方端點使金鑰改送官方，第79條） |
| `system` | String | `''` | system提示詞，置於頂層`system`欄位 |
| `effort` | String | `''` | `low`／`medium`／`high`／`xhigh`／`max`，以`output_config.effort`送出；**給了而不在此五值內以`params`拒絕、不送請求**（第88條；修前視為未給）。未給（`undefined`／`null`／`''`）時API依模型預設（Opus 5.6、Sonnet 5.6與Haiku 5.5皆為`medium`），內建`anthropic:`條目明給`high` |
| `body` | Object | `{}` | 額外請求本體（`max_tokens`、`thinking`、`output_config`、`fallbacks`等），同名鍵覆寫預設。Opus 5.6／Sonnet 5.6／Haiku 5.5皆為自適應思考（省略`thinking`即開）：Opus 5.6與Sonnet 5.6之`thinking`只收省略或`{ type: 'adaptive' }`（`disabled`、`budget_tokens`為400，Sonnet 5.6之`between_tools`亦400；Opus 5.6另須組織允許30天資料保留，否則400）、三者皆不接受非預設之`temperature`／`top_p`／`top_k`。思考token計入`max_tokens`，長輸出請放寬。**給了而非一般物件（字串、數字、陣列等）以`params`拒絕、不送請求**（第88條；四個REST轉接器同） |
| `headers` | Object | `{}` | 額外請求標頭，同名鍵（**不分大小寫**）覆寫預設標頭而不重複送出；如`{ 'anthropic-beta': '…' }` |
| `fetch` | Function | 全域`fetch` | 注入`fetch`函數（簽章同全域`fetch(url, init)`），供測試不發真實請求；未給（`undefined`／`null`）用全域`fetch`，**給了而非函數以`params`拒絕、不送請求**（第88條；修前視為未給而發出真實請求；`dispatchClaude`之交叉確認用`fetch`同） |
| `timeoutMs`／`maxRetries`／`retryDelayMs`／`validate`／`acceptTruncated` | | | 同`dispatchApiOpenaiCompat`。4xx（429除外）、截斷、拒答、**沒額度（含月花費上限之 429）、脈絡過長**不重試；限流 429／5xx（含529）／網路錯誤／逾時依`maxRetries`線性退避重試 |

失敗結果另帶`failureKind`（`no-credit`／`context-too-long`／`rate-limit`／`overloaded`／`key-invalid`／`no-permission`／`network`／`other`）與`failureDetail`（API 錯誤訊息，已遮蔽金鑰），判準見下方「失敗細分類 `failureKind`」；`errorType`／`error`／`apiErrorType`照舊。

**`stop_reason`處置**：`end_turn`／`stop_sequence`／未知值＝正常結束；`max_tokens`＝截斷，預設失敗（`errorType: 'incomplete'`、`truncated: true`、不重試，思考耗盡而無可見輸出者即使`acceptTruncated`亦失敗）；`refusal`＝安全分類器拒答（HTTP 200），失敗（`errorType: 'refusal'`、`error: 'REFUSED: stop_reason=refusal (category=…)'`、部分文字在`stdout`、`stop_details`在`stderr`，不重試，遞補層**整組跳過**由下一條目接手）；`tool_use`＝`tool-unsupported`；`pause_turn`＝`incomplete`（非截斷）；`schema_enforcement_failed`＝`incomplete`（非截斷、不重試；結構化輸出或strict工具而模型未能產生合schema之內容，部分文字在`stdout`，不當成功）。回傳之`finishReason`為`stop_reason`小寫原值。
**HTTP錯誤**皆`errorType: 'http'`、`code`為狀態碼，另帶`apiErrorType`（取自錯誤本體`error.type`：`invalid_request_error`400／`authentication_error`401／`billing_error`402／`permission_error`403／`not_found_error`404／`request_too_large`413／`rate_limit_error`429／`api_error`500／`timeout_error`504／`overloaded_error`529）。

#### Claude以API金鑰計費（`ANTHROPIC_KEYS`；CLI與REST兩條路）:
使用者持有 Anthropic Console 之 API 額度時（與 Claude Pro／Max 訂閱額度**分開計費**），本套件有兩條路，金鑰來源相同——`.env` 的 **`ANTHROPIC_KEYS`**（逗號分隔多把）：

| | CLI（要工具） | REST（純文字） |
| --- | --- | --- |
| kind | `claude` + `key` | `api-anthropic` |
| 內建條目（`resolveProviders`） | `claude-api:opus-5.6`／`claude-api:sonnet-5.6`／`claude-api:haiku-5.5`／`claude-api:fable-5.2` | `anthropic:opus-5.6`／`anthropic:sonnet-5.6`／`anthropic:haiku-5.5`／`anthropic:fable-5.2` |
| 能力 | Claude Code 工具迴圈（唯讀白名單同`claude:`條目：`--tools Read,Glob,Grep --strict-mcp-config`） | 純文字、無寫檔能力 |
| 金鑰去向 | 該次子進程環境之`ANTHROPIC_API_KEY` | `x-api-key`標頭 |
| 與訂閱條目關係 | 與`claude:`同CLI、不同計費路徑，屬不同供應商 | — |

```alias
import wdi from 'w-dispatch-ai'

//.env:  ANTHROPIC_KEYS=sk-ant-api03-aaaa,sk-ant-api03-bbbb   ← 變數名固定為ANTHROPIC_KEYS
let env = wdi.readEnvFile('./.env') //不污染process.env
let { providers, skipped } = wdi.resolveProviders(wdi.providers, {
    env,
    pick: ['anthropic:haiku-5.5', 'claude-api:haiku-5.5'], //缺ANTHROPIC_KEYS時這幾條進skipped, 不throw
})
let r = await wdi.dispatchAiFallback('請只回覆兩個字：完成', { providers, cooldownMs: 600000 })
console.log(r.ok, r.stdout, r.providerId, r.keyIndex) //keyIndex為實際使用之金鑰索引, 金鑰本身不出現在回傳、tried與事件
```

**計費提醒——勿把 Console 金鑰設成全域 `ANTHROPIC_API_KEY`（亦勿用它當`.env`變數名）**：Claude Code 在`-p`模式「一律使用」環境中的`ANTHROPIC_API_KEY`，設成全域或載入`process.env`後，本機**全部** Claude Code（含`claude:`訂閱條目與你自己的工作階段）都會改走 API 計費。本套件內建條目因而只認`ANTHROPIC_KEYS`，金鑰只在該次呼叫由`dispatchClaude`注入子進程。內建單價（官方文件 pricing 頁，2026-12-22，每百萬 token 輸入／輸出）：Opus 5.6 $4／$20、Sonnet 5.6 $2／$10、Haiku 5.5 $0.10／$0.50（提示詞 ≤100K tokens；超過為 $0.50／$2.50）。Opus 5.6 以 API 金鑰計費時另須組織允許 30 天資料保留（見上方`body`欄）。內建`claude-api:`與`anthropic:`條目集中於`providers`清單末端，全取遞補時最後才耗用 API 額度（仍建議以`pick`自選，不要全取）。

**CLI 金鑰模式的憑證優先序（2026-10-24 查官方 authentication 文件）**：Claude Code 同時有多種憑證時依序擇一：①雲端供應商選擇器（`CLAUDE_CODE_USE_BEDROCK`／`VERTEX`／`FOUNDRY`／`MANTLE`／`ANTHROPIC_AWS`）②`ANTHROPIC_AUTH_TOKEN`③`ANTHROPIC_API_KEY`④`apiKeyHelper`⑤`CLAUDE_CODE_OAUTH_TOKEN`⑥Anthropic profile／federation⑦訂閱 OAuth（`/login`）。故給`key`時，子進程環境會移除①②（高於③者，殘留即蓋過 key）與⑤⑥（縱深防禦）。環境變數處理不到、仍可能蓋過 key 者：使用者`settings.json`之`env`區塊重設上列變數、已登入之 gateway 工作階段、`ANTHROPIC_BASE_URL`把請求導向他處（key 會被送往那個端點）；`apiKeyHelper`序位低於③，不會蓋過 key——所以**「確實走 API 金鑰」須以輸出驗證，不以設定推定**：

- **CLI**：`extraArgs` 加 `['--output-format', 'stream-json', '--verbose']`，取 stdout 中第一個`{"type":"system","subtype":"init",…}`事件之`apiKeySource`：值為`ANTHROPIC_API_KEY`＝走 API 金鑰；`none`＝以登入態／bearer／雲端供應商認證（**未走 API 金鑰**，須查是否有 gateway 登入、`settings.json` 的`env`或 managed settings）；`apiKeyHelper`／`/login managed key`＝他種金鑰。官方四值：`ANTHROPIC_API_KEY`｜`apiKeyHelper`｜`/login managed key`｜`none`。**`apiKeySource` 是「走 API 金鑰」的必要條件而非充分條件**：它只證明來源種類，不證明是「本次傳入的那把 key」或預期的 Console／端點（例如`settings.json`的`env`另設了`ANTHROPIC_API_KEY`、或`ANTHROPIC_BASE_URL`導向他處時，來源仍顯示`ANTHROPIC_API_KEY`），故另須由 Console 之用量／費用頁（對應該把 key 所屬組織與工作區）核對。
- **REST**：錯誤時`apiErrorType`與`code`如上；成功時`usage`為 API 回傳之 token 用量（只有 API 金鑰路徑有可靠用量），並可由 Console 用量確認。

**在 Claude Code 工作階段內呼叫時：繼承之父 session 連結變數（2026-10-25，Claude Code 2.1.302 實測）**：若呼叫端本身跑在 Claude Code 工作階段內（例如由 agent 派工），子進程會繼承父 session 注入之連結變數（`CLAUDECODE`、`CLAUDE_CODE_CHILD_SESSION`、`CLAUDE_CODE_ENTRYPOINT`、`CLAUDE_CODE_MESSAGING_SOCKET`、`CLAUDE_CODE_MESSAGING_TOKEN`、`CLAUDE_CODE_SESSION_ID`、`CLAUDE_AGENT_SDK_VERSION`、`CLAUDE_PID`、`CLAUDE_EFFORT` 等），子`claude`因而**沿用父 session 之登入而無視`ANTHROPIC_API_KEY`**——`apiKeySource`為`none`、實際走訂閱額度，即使 key 已正確注入。實測（主控）：全部繼承＋`ANTHROPIC_API_KEY`→`none`；移除繼承之`CLAUDE_CODE_*`、`CLAUDE_AGENT_SDK_VERSION`、`CLAUDE_PID`、`CLAUDE_EFFORT`後→`ANTHROPIC_API_KEY`（stderr 並出現 claude.ai connectors 因`ANTHROPIC_API_KEY`優先而停用之訊息）。官方 env-vars 文件只載明這些變數「由 Claude Code 設定」，未載明巢狀 session 如何沿用登入，**亦未逐一隔離是哪個變數所致**（可用實測腳本之`--bisect`找出），所以本套件以前綴規則整批處理：

- **給`key`時**，`dispatchClaude`自子進程環境移除**繼承自`process.env`**之：前綴`CLAUDE_CODE_`、`CLAUDE_AGENT_SDK_`，以及完整名稱`CLAUDECODE`、`CLAUDE_PID`、`CLAUDE_EFFORT`、`CLAUDE_JOB_DIR`（Windows 名稱不分大小寫）；只作用於該次子進程，不動`process.env`。
- **例外保留**：`CLAUDE_CODE_GIT_BASH_PATH`。依官方文件，`CLAUDE_CODE_*`絕大多數是行為偏好（`CLAUDE_CODE_TMPDIR`、`CLAUDE_CODE_SHELL`、`CLAUDE_CODE_USE_POWERSHELL_TOOL`、`CLAUDE_CODE_EFFORT_LEVEL`、`CLAUDE_CODE_SUBAGENT_MODEL`、`CLAUDE_CODE_PLUGIN_*`等），子進程缺它們只是回到預設；唯一「缺了即可能無法啟動」者是 Windows 上 Git Bash 不在`PATH`時用來找它之`CLAUDE_CODE_GIT_BASH_PATH`（此判斷依文件，未實測）。`CLAUDE_CONFIG_DIR`不在上述前綴內，原樣繼承。
- **呼叫端以`opt.env`明確傳入者保留**（同名以呼叫端值為準，值為`undefined`者維持移除）：要讓子進程保有某個使用者設定（如`CLAUDE_CODE_EFFORT_LEVEL`、`CLAUDE_CODE_USE_POWERSHELL_TOOL`），請由`opt.env`傳入。憑證類（`CLAUDE_CODE_USE_*`、`CLAUDE_CODE_OAUTH_TOKEN`等）不在此列，仍一律移除。
- **未給`key`時完全不處理**（繼承之連結變數照舊流入，行為與此前相同）。
- 這是令 key「有機會勝出」之必要修正而非證明；是否確實走 API 金鑰仍依上節以`apiKeySource==='ANTHROPIC_API_KEY'`（必要）加 Console 用量（充分）驗證。

**失敗細分類 `failureKind`（2026-10-25 起；REST `api-anthropic` 與 CLI `claude` 帶 API 金鑰之失敗結果帶此欄，`errorType`／`error`照舊並存；`opencode` 只於免費池用盡、免費層限流〔第74條〕與提示詞逾脈絡〔第184條〕時帶）**

為什麼要分：「沒額度」與「超過脈絡上限」在 Anthropic 都是 HTTP 400，只靠`errorType`（`http`／`exec`）分不出來，遞補層便一律「換下一把金鑰」——沒額度時把所有金鑰輪過一遍、被誤判成額度用盡；脈絡過長時換金鑰結果必然相同、純屬空耗。另有人曾因 CLI 回「Credit balance is too low」就判定「API 額度用盡」，實際上同一把金鑰經 REST 完全正常（見下方「勿用`--bare`與`env`傳金鑰」）。

| `failureKind` | 意義 | REST 判定（HTTP 狀態碼／`error.type`／訊息） | CLI 判定（stream-json 結構化欄位優先，其次失敗文字） |
| --- | --- | --- | --- |
| `no-credit` | 沒額度 | `402 billing_error`；`400`訊息含「credit balance is too low」；`400`自設花費上限（訊息開頭「You have reached your specified (workspace) API usage limits」）；`429`月花費上限（`error.details.error_code === 'enforced_spend_limit_reached'`，無`retry-after`） | `assistant.error === 'billing_error'`、`result.api_error_status`為 402、字樣「Credit balance is too low」；**須經 REST 交叉確認**（見下） |
| `context-too-long` | 脈絡過長 | `400`訊息含「prompt is too long: N tokens > M maximum」；`413 request_too_large`（請求本體過大） | 字樣「Prompt is too long」「Request too large」（`invalid_request`＋該字樣） |
| `rate-limit` | 限流 | `429 rate_limit_error`（扣除上列花費上限） | `assistant.error === 'rate_limit'`、`api_error_status`為 429、字樣「API Error: 429」「Server is temporarily limiting requests」 |
| `overloaded` | 過載 | `529 overloaded_error` | `assistant.error === 'overloaded'`、`api_error_status`為 529、字樣「Repeated 529 Overloaded errors」 |
| `key-invalid` | 金鑰無效 | `401 authentication_error` | `assistant.error === 'authentication_failed'`、`api_error_status`為 401、字樣「Invalid API key」 |
| `no-permission` | 金鑰無權限 | `403 permission_error` | `assistant.error`為`oauth_org_not_allowed`／`account_on_hold`、`api_error_status`為 403、字樣「API Error: 403」 |
| `network` | 網路（連不上、逾時） | `fetch`例外**且帶`cause.code`**（DNS／連線拒絕／重設／TLS／無效網址）、逾時（`TIMEOUT`）、`504 timeout_error`。`fetch`例外而標頭值非法（金鑰含換行，送出前拋出、無`cause.code`）＝`key-invalid`（屬金鑰層，須換把）；其餘無法判定之`fetch`例外＝`other`（維持既有處置，不憑空歸為網路） | 逾時（`TIMEOUT`）、字樣「Unable to connect to API」「Request timed out」 |
| `env-error` | 呼叫方式或環境錯誤 | （無，僅 CLI） | CLI 稱沒額度，但**同一把金鑰 REST 極小請求成功**，且本次執行之輸出沒有該金鑰計費過之證據（見下） |
| `other` | 其他 | 一般 400、404、500、截斷、拒答、驗證失敗、結構不合規、參數錯誤等 | 其餘（含未能辨識者；**維持既有處置**，不會誤判成上列任一類） |

另有`failureDetail`（API 錯誤訊息，或 CLI 命中之失敗文字／判定說明；已遮蔽金鑰；REST 之訊息截斷至 200 字元，CLI 之判定說明含命中文字約 400 字元內）。成功結果與訂閱路徑（`claude`未給金鑰）**不帶**這些欄位。REST 之 HTTP 失敗仍為`errorType: 'http'`、`error: 'HTTP 400'`、`apiErrorType`、`stderr`（原始本體）——`failureKind`是另加的欄位。

**判定依據與未實測者**（撰寫時不得發真實請求）：
- REST：HTTP 狀態碼與`error.type`取自官方 errors 頁；花費上限之訊息與`error_code`取自官方 rate-limits 頁（2026-10-25 查證）；脈絡過長取自官方 context-windows 頁（輸入本身超過視窗＝`400 invalid_request_error`「prompt is too long」）。**「Your credit balance is too low to access the Anthropic API」官方 errors 頁未逐字載明**（第三方回報為 400），本套件以訊息比對、**未以真實額度不足實測**。較舊模型「輸入＋`max_tokens`超過視窗」之驗證錯誤，官方未載明逐字訊息，歸`other`。
- CLI：官方 Agent SDK 文件（code.claude.com/docs/en/agent-sdk/typescript）載明`SDKAssistantMessage.error`之列舉值與`SDKResultMessage.api_error_status`（HTTP 狀態碼），僅出現在`--output-format stream-json`輸出；純文字輸出（內建`claude-api:`條目所用）只能比對字樣。字樣取自 Claude Code 2.1.302 之`claude.exe`內嵌字串（2026-10-25 以 grep 取得，**是程式內含之字串，不等於各情境之實際輸出**）：「Credit balance is too low」（★主控 2026-10-25 於 stream-json 之 assistant／result 實測）、「Prompt is too long」、「Invalid API key」、「Unable to connect to API」、「Request timed out」、「Repeated 529 Overloaded errors」、「Server is temporarily limiting requests (not your usage limit)」、「Request too large」，**除標★者外皆未逐一觸發實測**；字樣隨 Claude Code 版本漂移，命中不到者歸`other`（維持既有處置）。`execCli`失敗時`stdout`只留前 500 字元（stream-json 之 result 事件在尾端會被截掉），故`dispatchClaude`在金鑰在場時另以`onStdout`／`onStderr`記錄輸出尾段（64KB／16KB）供分類，不外送、不改變呼叫端回調所見。**純文字輸出之採信規則**（避免把「提到關鍵字的模型回答」誤當 API 錯誤）：只看**末行**，且須**以 Claude Code 之錯誤訊息開頭**（`Credit balance is too low`、`Prompt is too long`、`Request too large`、`Invalid API key`、`API Error`、`Unable to connect to API`、`Request timed out`、`Repeated 529`、`Server is temporarily limiting`、`Authentication error`、`OAuth token`、`Error: `）、單行 ≤1000 字元；stdout 無證據時才取`stderr`末三行；多次嘗試（`maxRetries`）累積之輸出只看最後一次（純文字取末行、stream-json 取最後一個`init`事件之後）；stream-json 之`assistant.error`／`result.api_error_status`為協定欄位，不受此限。開頭不在清單內者歸`other`（維持既有處置）。

**CLI「沒額度」須經 REST 交叉確認（`dispatchClaude`；預設開）**：CLI 的失敗分類為`no-credit`時，以**同一把金鑰**對 REST 送極小請求（`POST /v1/messages`、`max_tokens: 1`、模型預設`claude-haiku-5-5`、費用極小）：

| REST 交叉確認結果 | 最終`failureKind` | `crossCheck` |
| --- | --- | --- |
| 亦為沒額度（`no-credit`） | `no-credit`（已確認） | `{ done: true, restKind: 'no-credit', restStatus: 400 }` |
| 成功（HTTP 2xx） | **`env-error`**（呼叫方式或環境錯誤；**不得當成沒額度**） | `{ done: true, restKind: 'ok', restStatus: 200 }` |
| 其他（限流、金鑰無效、網路失敗、一般 400…） | `other`（無法確認，不判額度） | `{ done: true, restKind: …, restStatus: … }` |
| 關閉（`crossCheck: false`） | `no-credit`（只憑 CLI 字樣，誤判風險自負） | `{ done: false }` |

**做到一半才用盡者例外**：本次執行之輸出已證明同一把金鑰計費過時，上表第 2、3 列改為 `no-credit`（`crossCheck` 仍照載 REST 之結果，`failureDetail` 註明先前已計費），遞補層因此換下一把金鑰。證據為 `--output-format json` 或 `stream-json` 輸出之 `total_cost_usd` 大於 0，或 `stream-json` 已有模型之回應；`maxRetries` 之前次嘗試亦計入。理由：金鑰與呼叫方式皆已證實有效，而極小請求所需餘額遠小於任務，其成功不能證明餘額足夠。**純文字輸出（內建`claude-api:`條目所用）無從判斷，仍照上表**；要辨識此情形者，於條目之 `extraArgs` 加 `'--output-format', 'json'`（此時 `stdout` 為 JSON，回覆文字在其 `result` 欄）。

選項：`crossCheck`（預設`true`；只有明給`false`才關閉）、`fetch`（注入，測試不發真實請求，預設全域`fetch`）、`crossCheckBaseURL`（預設官方端點；CLI 經`ANTHROPIC_BASE_URL`導向他處者請同步給）、`crossCheckModel`（預設`claude-haiku-5-5`）。費用：一次 8 個輸入 token＋1 個輸出 token（Haiku 5.5 約 0.000001 美元量級）；耗時與 CLI 共用同一次嘗試之期限（只用`timeoutMs`扣除 CLI 已耗時後之剩餘時間，至多 30 秒，通常一秒內）並併入`durationMs`。範圍：僅「API 金鑰在場」（`opt.key`，或不建議的`opt.env.ANTHROPIC_API_KEY`）之失敗；訂閱路徑不經此處。

**遞補層（`dispatchAiFallback`，工作流層經`callAi`同樣適用）依`failureKind`的處置**——未給`coolDetect`者亦適用（內建）；其餘 kind 與沒有`failureKind`的結果維持上節「失敗分流規則」：

| `failureKind` | 處置 |
| --- | --- |
| `no-credit` | 該把金鑰記為沒額度→**換下一把**；本次呼叫內其餘「同為 Anthropic 官方端點」之條目（`claude-api:`與`anthropic:`共用同一組`ANTHROPIC_KEYS`與同一額度池）遇該把**直接略過**（事件`skip-key`、`tried[].outcome === 'skip-key'`，不送請求；最終結果以合成之失敗結果表示，只帶錯誤字樣、`errorType`、`failureKind`，並以`skippedFrom`標明證據來自哪個條目，不掛他家轉接器之`stdout`／`stderr`／`code`／`pid`）。**官方端點範圍**：`kind`為`api-anthropic`且未自訂`baseURL`（顯式給`https://api.anthropic.com`視同官方）、`headers`未覆寫認證標頭（`x-api-key`／`authorization`，覆寫時實際認證身分不是`keys[]`所示）；`kind`為`claude`且未自訂`crossCheckBaseURL`、條目`env`與`process.env`之`ANTHROPIC_BASE_URL`皆未導向官方以外（`settings.json`之`env`區塊另設者看不到，已知限制）；範圍外之條目不共享、也不被略過；**組內每一把皆沒額度**才標`quotaExhausted`（`group-exhausted`事件帶`quotaExhausted: true`；最終結果帶`quotaExhausted: [供應商 id…]`，最後一筆為此情形時`error`為`QUOTA_EXHAUSTED: provider "<id>" has no credit on all N key(s) (…)`）；部分沒額度（其餘為限流、金鑰無效等）不算額度用盡。`cooldownMs>0`時另把該把記入`store.keyCooling`（**只存金鑰指紋＝sha256 前 16 碼，不存金鑰本體**），之後的呼叫中該把降序至組內最後（只降序不移除，仍會被嘗試以偵測恢復），整組皆沒額度者並比照條目冷卻降至鏈尾；未啟用冷卻時不跨呼叫記憶 |
| `context-too-long` | **不換金鑰、不換同脈絡上限之條目，立即結束整個呼叫**並回明確錯誤（`error`為`CONTEXT_TOO_LONG: prompt is too long: 250000 tokens > 200000 maximum (not retried …)`，`failureKind`同名，事件`context-too-long`）；後續條目之脈絡上限未知，**是否改試更大脈絡之條目由呼叫端決定**（另以脈絡更大的`providers`再呼叫）。不寫游標、不記冷卻。**出自`opencode`條目者例外**：只跳過該條目、續試後續條目（第184條） |
| `rate-limit` | 既有規則：換下一把；`cooldownMs>0`時條目冷卻（內建觸發除 HTTP 429、`TIMEOUT`外，新增`failureKind === 'rate-limit'`，故 CLI 類限流不需`coolDetect`） |
| `overloaded` | 既有規則：換下一把，不冷卻（REST 已依`maxRetries`重試） |
| `key-invalid`／`no-permission` | 換下一把，**不冷卻**（不牽連他把與條目） |
| `network` | **不換金鑰**、整組跳過（REST／CLI 已依`maxRetries`在轉接器內重試）、不判額度；續試下一個條目 |
| `env-error` | **不換金鑰**、整組跳過、不判額度、該把金鑰**不**記為沒額度；最後一筆為此情形時`error`為`ENV_ERROR: CLI reported no credit … call method or environment error …` |
| `other` | 既有規則（含`refusal`整組跳過） |

`coolDetect`與內建觸發之優先序：內建（HTTP 429、`TIMEOUT`、`failureKind === 'rate-limit'`）先判，未命中才呼叫`coolDetect`；兩者為「或」（疊加）——`coolDetect`只能**增加**觸發、**不能否決**內建觸發；沒額度之金鑰冷卻與條目冷卻不經`coolDetect`。

冷卻中之金鑰這次成功即解除其金鑰冷卻（恢復即復位，同條目冷卻之「任一次成功立即解除」）。

**已知限制與範圍外觀察**（dispatch-run01 外審後記載）：
- CLI 的`maxRetries`重試由`execCli`在分類「之前」進行：決定性失敗（脈絡過長、沒額度）在`maxRetries>0`時仍會重送 CLI（預設 0，建議維持）；REST 轉接器已不重試這兩類。
- `claude`在額度不足時的離開碼**未實測**（假設非零）。若為 0，`execCli`回`ok: true`，本套件不會把它當失敗、也不分類（既有行為；待主控實測，見實測腳本`cli-envbare`步驟印出之`code`）。
- 「官方端點」範圍看不到`settings.json`之`env`區塊所設的`ANTHROPIC_BASE_URL`；CLI 經它改端點時，額度結論可能不等於官方端點（需要時以條目`env`／`crossCheckBaseURL`明示，使該條目退出共享範圍）。
- HTTP 200 且`stop_reason: 'model_context_window_exceeded'`（4.5 以後「輸入＋`max_tokens`超過視窗」之行為）仍被視為未知`stop_reason`而成功（既有契約）。
- 其他 REST kind（`api-openai-compat`、`api-openai-responses`、`api-typesafe-systemone`）與 CLI 類（`opencode`／`codex`／`antigravity`）遇脈絡過長、連線拒絕等仍逐把換金鑰，不在本輪範圍（規格要求不得改變其行為）；若要比照處理，需各協定另案。

**金鑰探測 `probeAnthropicKeys(keys, opt)`**：對每把金鑰送一個極小請求（`max_tokens: 1`，預設`claude-haiku-5-5`），回報每把「**此刻能否呼叫**」之分類與每分鐘限額標頭。**Anthropic 一般 API 金鑰沒有查詢餘額（剩餘額度）的端點**（Admin API 之用量與費用報告須 Admin 金鑰，屬組織層、不在本函數範圍），所以`ok`只代表「此刻這一次呼叫成功」，不代表額度充足；沒額度（餘額歸零或達花費上限）才會轉為`no-credit`。

```alias
import wdi from 'w-dispatch-ai'

let env = wdi.readEnvFile('./.env') //不污染process.env
let r = await wdi.probeAnthropicKeys(env.ANTHROPIC_KEYS) //可給陣列，或直接給ANTHROPIC_KEYS原始字串（逗號與分號皆分隔）
console.log(r.summary)
// => { total: 2, ok: 1, 'no-credit': 1 }
console.log(r.results[0])
// => { index: 0, length: 108, kind: 'ok', ok: true, status: 200, apiErrorType: '', detail: '',
//      limits: { requests: { limit: 1000, remaining: 999, reset: '2026-10-25T12:00:00Z' }, tokens: null,
//                inputTokens: { limit: 2000000, remaining: 1999000, reset: '…' }, outputTokens: { … } },
//      retryAfterSec: null, durationMs: 412 }
```

| `kind` | 意義 |
| --- | --- |
| `ok` | 此刻可呼叫（HTTP 2xx） |
| `no-credit` | 沒額度（餘額不足、花費上限） |
| `key-invalid` | 金鑰無效（401） |
| `no-permission` | 無權限（403） |
| `rate-limit` | 限流（429） |
| `overloaded` | 過載（529） |
| `network` | 連不上、逾時（含 504） |
| `other` | 其他（404 模型不存在或無權使用、非額度類 400、500…；以及非字串之無效元素，不送請求） |

選項：`fetch`（注入，測試不發真實請求）、`baseURL`、`model`（預設`claude-haiku-5-5`）、`timeoutMs`（預設 20000，每把）。每把一個請求、依序執行。`limits`取自`anthropic-ratelimit-{requests|tokens|input-tokens|output-tokens}-{limit|remaining|reset}`標頭（`limit`／`remaining`為數值、`reset`為 RFC 3339 字串，缺席之組為`null`；無任何標頭時整個`limits`為`null`），`retryAfterSec`取自`retry-after`。**不回傳也不記錄金鑰本體或其任何片段**（只有`index`與`length`；`detail`之錯誤訊息與`limits.*.reset`等來自伺服器之文字欄位先遮蔽金鑰並截斷）。`kind`值域如上表（探測之極小請求不會脈絡過長，413 等歸`other`）；`fetch`例外：帶`cause.code`＝`network`、標頭值非法＝`key-invalid`、無法判定＝`other`。本函數不會 reject（注入之`fetch`拋出讀取即拋錯之物件、回傳畸形回應物件，皆以該把`other`回報）。

**`ANTHROPIC_KEYS` 的分隔符**：只認**逗號**。使用者曾以**分號**分隔（`sk-ant-aaa;sk-ant-bbb`），整串被當成一把金鑰送出，結果是 401（金鑰無效）而非明顯的設定錯誤。處置（2026-10-25 起）：`resolveProviders`對名稱以`_KEYS`結尾之變數（`ANTHROPIC_KEYS`、`OPENCODE_KEYS`、`AGNES_KEYS`…，複數形＝清單）遇分號時**視同逗號拆開並回報 warning**（`warnings: [{ envVar, code: 'KEYS_SEMICOLON', message, ids }]`，同一變數只一則、`ids`為受影響之條目，**不含金鑰值**）。理由：已知內建供應商之金鑰字元皆為英數、底線與連字號，不含分號，含分號的值幾乎必然是分隔錯誤，自動拆開比整串送出更貼近意圖，又以 warning 避免靜默；單數形變數（如`FOO_KEY`）與條目自帶之`keys`不受影響（相容）；若某供應商之金鑰確實含分號，傳`resolveProviders(providers, { splitSemicolon: false })`關閉拆分（分號保留於金鑰內，仍發 warning）。`probeAnthropicKeys`給原始字串時同樣處理。

**勿用`--bare`與`env`傳金鑰（重現紀錄，2026-10-25，Claude Code 2.1.302，主控）**：在 Claude Code 工作階段內以`env: { ANTHROPIC_API_KEY }`＋`extraArgs`含`--bare`呼叫`claude-opus-5-5`，`stream-json`之 init 事件`apiKeySource`為`ANTHROPIC_API_KEY`，**但 assistant 與 result 皆為「Credit balance is too low」**（`is_error: true`、費用 0）；**同一把金鑰**改經`key`參數（不加`--bare`）則正常回覆並扣費，REST（`max_tokens` 64000）亦正常。先前有子代理據此誤判「API 額度用盡」。**成因未隔離**（`--bare`、`env`傳遞或繼承之父 session 變數何者所致不明），所以：①金鑰一律走`key`參數、**不加`--bare`**（`--bare`另會令訂閱登入失效，見`dispatchClaude`檔頭）；②CLI 稱沒額度時**不得**直接當成額度用盡——`dispatchClaude`會以 REST 交叉確認（上表），REST 成功即判`env-error`；③`apiKeySource`為`ANTHROPIC_API_KEY`只是必要條件（見上節）。`opt.env.ANTHROPIC_API_KEY`（不建議）的路徑也會做分類與交叉確認，`env-error`的`failureDetail`會點出這兩點。

**金鑰不外洩的範圍與已知限制**：key 只置於該次子進程環境（CLI）或`x-api-key`標頭（REST）；回傳物件（`stdout`／`stderr`／`error`）、`tried`、事件、`FETCH_ERROR`訊息、HTTP 錯誤本體、非 JSON 診斷之回應標頭值、呼叫端`validate`之例外訊息、啟動前 params 錯誤之外來例外訊息一律遮蔽 key 本身，並遮蔽`sk-ant-`樣式（殘段與他把金鑰）；成功之`stdout`為模型輸出，只遮蔽 key 本身（REST 為本次全部機密標頭值），不動合法出現的`sk-ant-…`範例字樣（REST 四家〔`api-anthropic`、`api-openai-compat`、`api-openai-responses`、`api-typesafe-systemone`〕一致；2026-11-25 起三家非 Anthropic 之 REST 成功路徑亦然，含`api-typesafe-systemone`之`answers`〔遞迴：字串值、屬性名〕；取自伺服器回應之`usage`〔遞迴〕、`finishReason`〔先遮原值再正規化〕、`modelResolved`另以診斷家族遮蔽）；CLI 之 key 範圍含`opt.key`、`opt.env.ANTHROPIC_API_KEY`與子進程自本行程環境繼承之`ANTHROPIC_API_KEY`（`opt.env`以`undefined`移除者不取；須達 6 字元）。**CLI 之`onStdout`／`onStderr`回調**（例如把串流寫入`stdout.log`）在 key 模式下收到的是已遮蔽文字（遮蔽字樣為`***`；經 wsemi 之串流遮罩器，與`maskDiagText`同一套規則）：**以列為單位**——收到換行才收到該列，結尾無換行之一段於子進程結束後補送（key 被切在兩塊或跨列之間皆整段遮到）；stdout 回調只遮蔽 key（與成功之`stdout`同規則，`password=…`、`sk-ant-…`範例字樣原樣保留），stderr 回調另遮蔽`sk-ant-`樣式與內建憑證樣式（網址帳密、`password`／`token`／`secret`／`authorization`／`api-key`鍵值對、`Bearer`；與`stderr`結果欄位同規則）。呼叫端行程若在子進程結束前被外力終止，最後未滿一列之文字不會落檔。**不在遮蔽範圍／已知限制**：`validate`函數收到的是未遮蔽之原始輸出（它需要原文判斷）；長度不足 6 字元之 key 不遮蔽；CLI 子進程（模型）自身若能讀取其環境（如以 Read 工具讀`/proc/self/environ`，Windows 無此檔）則可能在其輸出中帶出 key，輸出經上述遮蔽不會回到呼叫端，但 CLI 自己的 session 紀錄（`~/.claude/projects`）可能含該輸出——唯讀白名單（`--tools Read,Glob,Grep`）下風險限於讀檔類工具。另：key 含 NUL 字元時 CLI 回`INVALID_KEY`（`errorType: 'exec'`，遞補層換下一把）。

**計費來源的無聲切換（已知限制，部分收嚴）**：`dispatchAiFallback`／`resolveProviders` 之契約是「條目**未給**金鑰＝沿用登入態」，未給＝`keys`為`undefined`、`null`、`[]`（陣列內之`''`、`null`、`undefined`元素略過）或`resolveProviders`之`patch`把`keys`設空。內建`claude-api:`條目若被呼叫端以這種方式清空金鑰，會等同`claude:`訂閱條目（改耗訂閱額度）而非失敗；缺`ANTHROPIC_KEYS`時則由`resolveProviders`正確地 skipped。**給了而無效者不再靜默改走登入態**（1.0.105 起，行為變更紀錄第77項）：`keys`為非陣列之定義值、不可讀之陣列、或含「非空且非原始字串」之元素（數字、物件、`String`包裝物件、已撤銷之`Proxy`等）而濾後無有效字串者，該條目以`params`整組跳過、不起子進程、不送請求（含有效字串者，無效元素照舊略過）。`claude-api:`（CLI）與`anthropic:`（REST）共用同一組`ANTHROPIC_KEYS`與同一 Console 額度，遞補層之游標與冷卻按條目 id 各自獨立：一條遇 429 冷卻，不會自動冷卻其餘各條。

#### Options only for dispatchApiTypesafeSystemone:
[TypeSafe](https://typesafe.ai) 的 **jev** 是「System One」決策模型：**不產生文字**，而是對一段內容（state）回答你定義的型別化問題，每題回傳受限於你給的選項之答案與機率。官方只提供 API 與 Python／JavaScript SDK，**沒有 CLI**，故本套件只有 API 版（`kind: 'api-typesafe-systemone'`）。權威文件：[API reference](https://docs.typesafe.ai/api)。

| key | type | default | description |
| --- | --- | --- | --- |
| `questions` | Object | 必填 | 題目物件，鍵為自訂題目 id，值為下表三型之一；題型與欄位由伺服器驗證（不合規回 422） |
| `baseURL` | String | `'https://api.typesafe.ai/v1'` | 將於尾端接上`/systemone`；未給（`undefined`、`null`）用預設，**給了而非非空字串（含`''`）以`params`拒絕、不送請求**（第79條） |
| `model` | String | `'jev-latest'` | 另有`'jev-preview'`；回應之實際版本見結果之`modelResolved`（如`'jev-1.13.0'`）；未給（`undefined`／`null`／`''`）用預設，**給了而非原始非空字串以`params`拒絕、不送請求**（不悄悄改用官方預設，第88條） |
| `key` | String | `''` | API key（`.env` 慣用 `TYPESAFE_KEYS`），以`Bearer`置於`Authorization`標頭；省略（`undefined`、`null`、`''`）代表不帶認證，**給了非字串之值＝`params`拒絕、不送請求** |
| `body`／`headers` | Object | `{}` | 額外請求本體／標頭，同名鍵覆寫預設（標頭名不分大小寫；標頭預設同 `dispatchApiOpenaiCompat` 帶 `Accept-Encoding: identity`） |
| `timeoutMs`／`validate`／`maxRetries`／`retryDelayMs` | | | 同 `dispatchApiOpenaiCompat`（4xx 除 429 外不重試） |

| 題型 `type` | `criteria` | 答案欄位 |
| --- | --- | --- |
| `noul`（是非題） | 選填 `{ true, false }` 說明是與否的意思 | `noul`：答案為「是」的機率（0～1） |
| `choice`（單選題） | 必填 `{ 選項: 描述或 null }` | `choice`、`probabilities`、`confidence` |
| `score`（有序量表） | 必填 `[層級描述, ...]`（至少 2 級） | `score`（可落在兩級之間）、`legend`、`probabilities`、`confidence` |

```alias
let r = await wdi.dispatchApiTypesafeSystemone('房間浴室水龍頭一直滴水，吵到睡不著', {
    key: typesafeKeys[0],
    questions: {
        category: {
            type: 'choice',
            instructions: '這則客房訊息屬於哪一類?',
            criteria: {
                '設備故障報修': '客人回報房間硬體設備損壞、水電問題或故障',
                '索取備品': '客人需要毛巾、牙刷、礦泉水等客房備品',
                '退房詢問': '詢問退房時間、行李寄放或延退相關事宜',
                '其他複雜對話': '閒聊、餐廳推薦或特殊客訴',
            },
        },
        urgent: { type: 'noul', instructions: '客人是否表達急迫性?' },
    },
})
console.log(r.ok, r.answers.category.choice, r.answers.category.probabilities, r.answers.urgent.noul)
// => true 設備故障報修 { '設備故障報修': 1, '索取備品': 0, '退房詢問': 0, '其他複雜對話': 0 } 0.86   (2026-09-17 實測約 1 秒；noul 為機率，每次可能差 0.01)
```

- **prompt 即 state**：結構化內容請傳 `JSON.stringify(物件)`（實測與傳物件之答案一致），題目的 `instructions` 可用 `` `ticket.messages[0].text` `` 這類路徑指向其中欄位。
- **結果**：`stdout` 為 `answers` 的 JSON 字串（遞補層與工作流層的 `parse`／`check` 可直接用），另追加 `answers`（已解析物件）與 `modelResolved`；`usage` 為 `{ input_tokens, output_tokens }` 原樣透傳（字串值若含本次金鑰先遮蔽）；`answers` 之字串值與屬性名若含本次金鑰亦先遮蔽為 `***`（`stdout` 由遮蔽後之 `answers` 序列化）。請求的題目 id 在回應中缺任何一個即回 `invalid-response`。
- **錯誤（實測）**：壞金鑰 401、未知 model 400、題型不合規 422，皆為 `errorType: 'http'`，原始本體（含 `detail`）在 `stderr`。
- **預設 `providers` 收有 `typesafe:jev-latest`（`envVar: 'TYPESAFE_KEYS'`），請以 `pick` 單獨取出**，`questions` 放呼叫層即會透傳；它不可與文字生成條目一起遞補（答案形狀不同）。全取做文字遞補時，此條因沒有 `questions` 會以 `params` 錯誤 0 毫秒失敗（每把金鑰各一次）後換下一家，不影響其他家；它刻意不放在清單末端，免得前面全敗時最終錯誤變成「questions 必填」而掩蓋真正原因：

```alias
let { providers: jev } = wdi.resolveProviders(wdi.providers, { env, pick: ['typesafe:jev-latest'] })
let r = await wdi.dispatchAiFallback(state, { providers: jev, questions })
```

- **同一個 jev 有兩條路**：TypeSafe 官方端點（`typesafe:jev-latest`，用 `TYPESAFE_KEYS`）與 OpenCode Console（原 Zen）轉售（`zen:jev-1.13-free`，端點 `/inference/systemone/v1/systemone`——2026-11-03 查證之官方端點欄路徑，條目 `baseURL` 為 `https://opencode.ai/inference/systemone/v1`；用 `OPENCODE_KEYS`；不帶金鑰亦可）。兩者用同一個 kind，答案一致（2026-09-22 實測同題 `choice` 相同、`noul` 差 0.01），額度池與故障域各自獨立，可互為遞補。Console 對話型免費模型的 403 閘門**不套用**於 `/systemone`。

- **經工作流 `callAi` 呼叫時務必傳 `promptPrefix: ''`**：預設的防寫檔前綴會被當成 state 的一部分送去評估。

#### Options for dispatchAiFallback:
| key | type | default | description |
| --- | --- | --- | --- |
| `providers` | Array | 必填 | 供應商條目陣列，**順序即優先序**。條目除`id`、`keys`外即該次調用之opt，原樣透傳對應轉接器（`kind`、`model`、`exe`、`provider`、`config`、`sandbox`、`timeoutMs`等皆放條目內） |
| `providers[].id` | String | 條目索引 | 群組識別，游標以此為鍵、亦為日誌標籤；本套件不解讀其內容，命名規則見下方 |
| `providers[].keys` | Array | `[]` | 同一服務之多把API key，逐次注入輪替（`kind`為`opencode`時須同時給`provider`）；省略（`undefined`、`null`、`[]`，陣列內之`''`、`null`、`undefined`元素略過）代表沿用CLI登入狀態；**給了而無效（非陣列之定義值、不可讀之陣列、含非空且非原始字串之元素而濾後無有效字串）＝該條目`params`整組跳過、不起子進程、不送請求**（不靜默改走登入態；含有效字串者無效元素照舊略過）。條目層／共用層之單一`key`給了非字串之值（無`keys`時）同此 |
| `providers[].meta` | any | 無 | **保留鍵，保證永不轉傳**轉接器。條目其餘鍵一律原樣轉傳——呼叫端要在條目上掛自有資訊（分類、標籤、註記）一律放`meta`，與轉傳機制永久絕緣（頂層opt與工作流各層規格物件同此約定） |
| `budgetMs` | Integer | 不限 | 整輪遞補之時間上限，剩餘預算會壓進每次呼叫之`timeoutMs`（非同步之`validate`與該次嘗試共用此時限，故亦受預算約束；CLI類之`spawnGate`守門等待與Go用量查詢耗時**亦計入**此預算）。值為**執行期之剩餘時間**（2026-11-11 起，`castBudgetMs`）：有限數或數字字串有效，**≤0 為已無時間（不送出、回`budget exhausted`）**、小數向下取整，`+Infinity`／未給／非數值為不限。**重試受期限約束**（2026-11-11 起，解除修前「`maxRetries`>0 時整輪可超出」之已知限制）：期限以內部提示傳給所有轉接器，每次重試之逾時以剩餘預算封頂，「剩餘 − 退避 < `minAttemptMs`」即不再重試。被本預算封頂之逾時（整鏈已用盡且差額 ≥ `minAttemptMs`）記為 `budget-cut`、不記冷卻與組盡（見 Timeout 總覽「封頂逾時」）。**應明顯大於 `minAttemptMs`**：兩者相等時整輪至多開工一次，第一次是否開工取決於起算後時鐘是否已過 1 毫秒（已過者剩餘低於門檻，一次都不送出即回`budget exhausted`；以假執行檔重複 40 次，34 次有送出、6 次沒有），第一次失敗後剩餘必低於門檻，不再試其他金鑰與條目 |
| `minAttemptMs` | Integer | `20000` | 單次嘗試之最低剩餘預算，低於此值即停止並回報`budget exhausted`（恰等於者仍開工）；每次嘗試前皆判。與 `budgetMs` 給同一個值時之結果見上列 |
| `store` | Object | 行程內記憶體 | 狀態持久化`{get:()=>state, set:(state)=>{}}`，state含`cursors`（逐群組游標）與`cooling`（供應商冷卻紀錄`{ at, n, reason }`，僅啟用cooldownMs時使用；2026-11-11 前為時間戳數字，讀入視為 n 1；修前版本讀到新格式會刪除，共用同一份 store 者須同一次升版）、`failStreak`（持久連敗`{ k, at }`，僅啟用`coolAfterFails`時使用），以及僅在啟用冷卻且有金鑰沒額度時才出現的`keyCooling`（金鑰指紋→時間戳，指紋為sha256前16碼，不含金鑰本體）；假定單行程序列調用。跨行程持久化可直接用`createFileStore`；自行實作時**務必整包原封存還**，白名單式挑欄位會在套件擴充state時靜默丟棄新欄位。`get`／`set`須為**同步函數**：`get`拋錯、回傳 Promise 或回傳不可讀之物件時本次以全新狀態執行且**不回寫**（不覆寫既有之游標與冷卻；1.0.49 起，此前以全新狀態寫回），`get`回傳非物件（如尚未初始化之`null`）則照舊以全新狀態起始並寫回；`set`拋錯或回傳 Promise 皆靜默（其 rejection 被承接）。**state 之契約**：`get`回傳之 state 須為可寫之一般資料物件（`cursors`／`cooling`不得為凍結物件或帶拋錯之 getter），本層於整輪中持續讀寫同一物件並把它交給`set`——`set`不得凍結或改寫收到之 state（如 immer 式深凍結），需要不可變存放時請存其副本；違反者屬契約外，可能 reject。巢狀呼叫（`validate`內再呼叫本套件）共用同一檔案 store 時可能互相覆寫 |
| `cooldownMs` | Integer | `0`不啟用 | 供應商冷卻視窗：條目（限有明給id者）遭遇**限流(HTTP 429，僅api類可偵測；`api-anthropic`與`claude`帶key者另可依`failureKind === 'rate-limit'`)或逾時(TIMEOUT)**（另：無金鑰條目之轉接器回 `errorType: 'quota'` 且 `failureKind: 'no-credit'` 者以固定視窗之 `reason: 'quota'` 冷卻，見第 74 條；訂閱 `claude` 之額度用盡不帶 `failureKind`，不走此冷卻而走額度帳，見第 139 條）後，於視窗內之後續呼叫中被**移至鏈尾（只降序不移除）**——前面全敗時仍會被嘗試、任一次成功立即解除，故不存在把已恢復服務冰住的問題。多階段工作流可大幅省去逐階段重踩已失效供應商的成本（使用端實測107s→15s）。注意啟用時providers順序會被暫時重排，此即機制目的。**沒額度（`failureKind === 'no-credit'`）另有金鑰層級冷卻**：該把金鑰（以指紋記於`store.keyCooling`）於視窗內降序至組內最後，整組皆沒額度者條目降至鏈尾，見「Claude以API金鑰計費」。2026-11-11 起冷卻紀錄帶加長級數 n（見`cooldownGrowth`），視窗內之再觸發只更新時刻、`cooled`事件每次呼叫每條目至多一則並帶`n`、`reason`與布林`renewed`(寫入前已在有效視窗內＝視窗內之重申為true，新建或視窗外為false) |
| `cooldownGrowth` | Number | `1` | 冷卻加長倍率（≥1，數字或數字字串）：條目於冷卻視窗**外**再觸發時 n+1，有效視窗＝`min(cooldownMs × cooldownGrowth^(n−1), cooldownMaxMs)`；整組沒額度（`reason: 'quota'`）與鏈首被預算封頂（`reason: 'budget'`）恆為`cooldownMs`、不動 n；成交刪紀錄（n 歸零）。預設 1 即視窗恆為`cooldownMs`（同修前）。每小時一輪之呼叫端可設 4（配`cooldownMaxMs` 4 小時）：持續掛起之條目約每 5 輪才等一次（Gitea #130） |
| `cooldownMaxMs` | Integer | `86400000`（24小時） | 加長之上限（小於`cooldownMs`取`cooldownMs`）；久未觸發之紀錄於「有效視窗＋本值」後清除。給了而非正整數（數字或數字字串）或讀取拋錯即回 `errorType: 'params'`（`invalid opt.cooldownMaxMs: must be a positive integer`；不論`cooldownMs`有無給，不起任何條目、不讀寫`store`）；`coolEntry`／`coolingOf` 同值同步拋錯（見第 140 條） |
| `coolAfterFails` | Integer | `0`不計數 | 持久連敗門檻（僅`cooldownMs>0`時有效）：條目組盡（實際送出之嘗試數 > 0、型別不全為`params`、非整組沒額度、非已記入額度帳之訂閱額度用盡）即於 store 之`failStreak`累計（跨行程），達門檻以`reason: 'streak'`冷卻（`cooled`另帶`streak`、`errorType`、`keys`、`attempted`），觸發後不歸零、成交歸零；同一次呼叫已有內建觸發之`cooled`者不再另發 |
| `envDown` | Function | 無 | 環境歸因`async () => Boolean`（如本機斷網）：整鏈皆敗且有實際嘗試時於回傳前詢問一次（上限 5 秒，**不以剩餘預算封頂**——有`budgetMs`時整鏈結束剩餘預算常 ≈ 0，封頂則呼叫端之真實探測來不及回覆；拋錯、reject、逾時、非`true`皆視為否），為真則本次之 n 遞增、冷卻原因之改寫與連敗遞增不落定（以減去本次增量還原、冷卻時刻保留、已被他呼叫刪除之紀錄不復活），結果帶`envDown: true`（工作流`callAiWithFallback`之失敗回傳亦帶出，僅為`true`時有此鍵） |
| `coolDetect` | Function | 無 | 冷卻觸發之**注入判定**`(r)=>Boolean`，收完整失敗結果（含`stdout`、`stderr`、`code`、`error`、`failureKind`），回傳`true`即視同冷卻觸發（內建429／TIMEOUT／`failureKind`為`rate-limit`之觸發不受影響：**內建先判、未命中才呼叫`coolDetect`，兩者為「或」疊加，`coolDetect`只能增加觸發、不能否決內建觸發**）。CLI類限流字樣各家不同、隨版本漂移，且不一定在stderr（Claude Code之執行期失敗以result印在stdout，官方headless文件），**簽章表由觀察到字樣的呼叫端維護**，如`(r) => /FreeUsageLimitError/i.test(r.stderr \|\| '')`（注意：opencode 1.18.32 遇 Zen 免費層 429 時 `run` **不會結束**、stderr 只有 session 標頭，直到逾時才以 `TIMEOUT` 回報——內建 TIMEOUT 觸發已涵蓋；要讓字樣出現在 stderr 須於 `extraArgs` 加 `--print-logs --log-level ERROR`，2026-09-23 實測 DEBUG log 內為 `AI_APICallError: Rate limit exceeded`；不經本套件的原始 CLI 亦同）；漏判僅退回現狀（每階段重探一次）、誤判也只是降尾非移除，兩邊代價都有上限。僅`cooldownMs>0`時有效；回調須為**同步函數**，拋出例外或回傳 Promise（其 rejection 被承接）皆視同`false`；以字樣判定者宜先排除`r.errorType === 'validation'`（驗證失敗之`stderr`含驗證函數自身之訊息，可能誤中字樣） |
| `shouldStop` | Function | 無 | 中止判定`()=>Boolean`，於**每次嘗試之間**與CLI類**`spawnGate`守門等待中**檢查，`true`即停止遞補回報`ABORTED`——供成果已無人接收時（如server端客戶端斷線）止損，把「斷線後仍空耗整條鏈」縮成「至多再耗當前這一家」。**不中止進行中之嘗試**（不殺子進程/不斷開請求，見Known design notes）。經工作流層原樣轉傳：中止後每個後續呼叫進門即回`ABORTED`，整條工作流自然快速收束，無須逐層處理；回調須為**同步函數**（回傳值恰為`true`才中止），拋出例外或回傳 Promise（其 rejection 被承接）皆視同`false` |
| `spawnGate` | Boolean\|Object | `undefined` | CLI類條目spawn前之機器級守門（見「CLI spawn 守門」），放頂層為各條目之共用預設、條目自帶者**整個取代**（非逐鍵合併；條目給`false`即該條目不守門）。遞補層另把`shouldStop`與`budgetMs`傳給守門：等待中`shouldStop`為真即回`ABORTED`，有`budgetMs`時守門等待計入預算（不超過剩餘預算減`minAttemptMs`）。REST類條目不經此門 |
| `quotaGate` | Boolean\|Object | `undefined` | **用量門檻**，作用於兩類條目：①OpenCode Go條目（`provider: 'opencode-go'`且有金鑰，即`ocgo:`條目）之**用量冷卻**（見「OpenCode Go 用量冷卻」）：物件可給`rollingMax`／`weeklyMax`／`monthlyMax`（大於0、至100，預設各95，`false`關閉該視窗；端點明說該視窗被限者不受門檻影響，一律略過）、`cacheMs`（60000）、`timeoutMs`（5000）；②**訂閱類條目**（2026-11-07 起，Gitea #93；`claude`無金鑰者、`codex`、`antigravity`，見「訂閱類條目之用量門檻與額度帳」）：`claudeMax`／`codexMax`／`antigravityMax`（大於0、至100，預設各95，`false`關閉該家）、`windowMax`（物件，視窗標籤→門檻或`false`）、`cacheMs`（claude／codex，60000）、`timeoutMs`（claude／codex，15000）、`antigravityCacheMs`（300000）、`antigravityTimeoutMs`（60000）、`accountCheckMs`（有帳號識別之額度帳之重探間隔，1800000；Gitea #116）、`recheckEveryMs`（無帳號識別之長視窗額度帳之重探間隔，21600000；Gitea #116）、`readers`（`{ claude, codex, antigravity }`之`(opt)=>Promise`讀者函數，預設為三家既有讀者`getQuotaClaude`／`getQuotaCodex`／`getQuotaAntigravity`；測試或自訂來源注入）。頂層為共用設定、條目同名鍵優先；`false`關閉（兩類全關）；**預設開啟**，訂閱類預設只作用於`exe`為`claude`／`codex`／`agy`者，明給`true`或物件則不論`exe`。本層自用鍵，**不轉傳**轉接器 |
| `goKeyOrder` | String | `'monthlyReset'` | **OpenCode Go 多把金鑰之嘗試順序**（2026-12-07 起；見「OpenCode Go 用量冷卻」之〈多把金鑰之嘗試順序〉）：`'monthlyReset'`（預設）＝有 2 把以上金鑰之 `ocgo:` 條目於嘗試前並行查各把用量（與 `quotaGate` 共用快取）、依月視窗 `resetsAt` 由早到晚排序，缺值或查詢失敗者排後、並列保持給定順序，排序結果即嘗試順序（**不套用游標輪轉**）；`'given'`＝給定順序＋游標輪轉（修前行為）。其他值視為未給（條目層無效落到頂層，皆無效用預設）。條目同名鍵優先於頂層；單把金鑰、非 Go 條目、`quotaGate: false` 不排序、不多查。本層自用鍵，**不轉傳**轉接器；`createAiCaller` 原樣轉傳 |
| `quotaUntilOf` | Function | 無 | 訂閱類條目（`claude`無金鑰者、`codex`、`antigravity`）失敗後由**完整失敗結果**判定額度重置時刻之**同步**函數`(r)=>Date\|ISO字串\|毫秒數\|null`：有效且在未來即以`entry:<id>`寫入`store.quota`，該條目在重置前之後續呼叫（含下一個行程）直接略過；拋錯、回傳Promise、無效值皆視同`null`；優先於內建之Claude Code重置時刻判定（`claude`條目依序取官方額度字樣「`You've hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)`」或只有時刻之「`resets 7am (Asia/Taipei)`」、結果之`limitUntil`，見第 139 條；`codex`條目取結果之`limitUntil`，見第 142 條）；**`antigravity`之額度字樣本套件未內建**，須由觀察到字樣的呼叫端注入。僅對明給`id`之條目生效；本層自用鍵，**不轉傳**轉接器 |
| `meta` | any | 無 | 保留鍵，同`providers[].meta`，永不轉傳 |
| `onEvent` | Function | 無 | 事件回調`(ev)=>{}`，`ev.type`為`'try'`、`'ok'`、`'next-key'`、`'skip-group'`、`'budget-out'`、`'aborted'`、`'quota-skip'`(用量達門檻而略過某把金鑰（Go）或某訂閱類條目，未送請求；帶`windows`(`[{ name, percent, resetsAt, limited }]`)、`until`(被擋視窗`resetsAt`之最晚者或`null`)、`cached`、`error`與**`source`**：`'usage-api'`＝由用量查詢判定、`'ledger'`＝由額度帳（`store.quota`）命中而**未查詢**、`'limit-text'`＝訂閱類條目失敗後由結果文字解析出重置時刻並已入帳〔此事件於該次失敗之後發出、`windows`為空，該次嘗試之`tried`照舊〕)、`'quota-gate-error'`(用量查詢失敗而不擋，帶`errorType`與`code`，同一把金鑰或同一讀者家族於快取期間內只發一次)、`'key-order'`(2026-12-07：`goKeyOrder: 'monthlyReset'` 對有2把以上金鑰之Go條目實際排序時發出，帶`providerId`、`mode`〔`'monthlyReset'`〕與`order`〔`[{ keyIndex, resetsAt }]`，依嘗試順序，`resetsAt`為ISO字串或`null`〕；只帶金鑰索引與重置時刻，不帶金鑰與指紋，先於該條目之第一個`try`／`quota-skip`)、`'quota-ledger-void'`(Gitea #116：訂閱類條目之額度帳經帳號比對或定期重探而作廢，該次判定改走用量讀者；帶`key`〔被作廢之帳鍵〕、`reason`〔`'account-changed'`＝登入帳號與入帳時不同、`'recheck-below'`＝重探時用量已低於門檻〕、`until`、`source`、`accountFrom`／`accountTo`〔帳號識別雜湊前8碼或`null`，不含email〕，先於該次之`quota-skip`或`try`)、`'cooled'`(冷卻觸發，帶`error`與`cooldownMs`，僅啟用cooldownMs時出現；條目層另帶`n`、`reason`與布林`renewed`〔寫入前已在有效視窗內＝視窗內之重申為true；新建或視窗外之新觸發為false〕；沒額度之金鑰冷卻與整組沒額度之條目冷卻另帶`scope`(`'key'`或`'entry'`)與`failureKind`)、`'skip-key'`(本次呼叫內已知沒額度之金鑰被略過而未送請求，僅`api-anthropic`／`claude`官方端點條目，帶`failureKind`與`error`)、`'context-too-long'`(脈絡過長，整個呼叫隨即結束，帶`failureKind`與`error`；出自`opencode`條目者不發此事件，發`'skip-group'`並續試後續條目)、`'group-exhausted'`(一組試完仍無成交，每次呼叫每組恰一次，位於該組最後一個`next-key`／`skip-group`之後、下一組首個`try`之前；帶`keys`(有效金鑰數，`0`代表登入態之單一虛擬金鑰)、`attempted`(本組實際嘗試數，不含`skip-key`)、`by`(`'all-keys'`每把皆換鑰失敗，或`'skip-group'`以與金鑰無關之失敗收尾)、`errorTypes`(本組各次嘗試之`errorType`依序)與`error`(本組最後一次錯誤)；有`failureKind`時另帶`failureKinds`(本組各次紀錄之`failureKind`)，組內每一把皆沒額度時另帶`quotaExhausted: true`；成交、預算用盡、中止之組不發，亦不寫入`tried`)；失敗事件另帶`errorType`、`stdout`(被拒回覆)與`stderr`(錯誤輸出，皆已截斷)供診斷；回調拋出例外或回傳被 reject 之 Promise 皆不影響主流程（不等待其結果） |

頂層其餘設定（`timeoutMs`、`validate`、`maxRetries`等）為各attempt之共用預設，條目可覆寫；`maxRetries`建議維持預設`0`，韌性交給換家而非重試同一家。

**條目 `id` 之命名規則**（呼叫端負責設計，本套件只當作不透明字串使用）：

`id` 在套件內只有兩個用途——游標的物件鍵（`state.cursors[id]`）與日誌標籤（`providerId`、`keyId` = `` `${id}#${keyIndex}` ``）。不查表、不比對、無格式要求，故「什麼算同一個供應商」由呼叫端定義。

| 規則 | 說明 |
| --- | --- |
| **區分到「模型」而非只到「廠商」** | ❌ `id: 'claude'` — 日後無法同時掛 sonnet 與 opus，日誌也看不出用了哪個模型<br>✅ `id: 'claude:sonnet'`、`id: 'claude:opus'` |
| **同一模型經不同路徑時須帶路徑** | 同一個 Sonnet 可經 Claude Code 訂閱登入態、Claude Code 配 Anthropic API 金鑰計費、Anthropic REST 三條路，計費路徑與故障域各異（訂閱與 API 金鑰之額度池各自獨立；後兩者同用 Console 額度，但游標與冷卻各自獨立），屬三個供應商：<br>`'claude:sonnet'`、`'claude-api:sonnet-5.6'`、`'anthropic:sonnet-5.6'` |
| **務必給、務必唯一** | 未給時回退為**陣列索引字串**——索引是位置不是身分，日後於鏈中插入條目會令後續條目繼承他人的游標進度（輪替張冠李戴）。兩個條目同 `id` 則共用同一游標且日誌無法區分。 |

**同一組金鑰用於多個條目時**（例如某模型的 CLI 版與 REST 版共用同一批金鑰），各條目游標**獨立**：兩者各自從游標起點輪替，同一把金鑰可能被連續使用而另一把閒置。要共享輪替進度就給**相同** `id`（代價：日誌無法區分兩者）；要能區分就分開命名（代價：額度不均攤）。此取捨由呼叫端依實際需求決定。

**失敗分流規則**：
| 失敗 | 判定 | 處置 |
| --- | --- | --- |
| 逾時 | `error`以`TIMEOUT`開頭 | 整組跳過 |
| 子進程未能啟動 | `errorType === 'spawn'` | 整組跳過（執行檔不存在、npm shim 入口檔缺失、非有效執行檔、權限不足、命令列過長、參數含空字元、cwd 不存在等） |
| 執行檔不存在等（相容判準） | `error`含`ENOENT` | 整組跳過（亦涵蓋 REST 之`FETCH_ERROR: ENOENT`） |
| 參數或設定檢核失敗（含 kind 無效、REST 條目缺`baseURL`／`model`／`questions`、opencode 之`config`不可序列化） | `errorType === 'params'` | 整組跳過 |
| CLI 參數錯誤 | `code === 2` | 整組跳過 |
| 輸出未過驗證 | `error === 'OUTPUT_VALIDATION_FAILED'` | 整組跳過 |
| 截斷（REST 文字類） | `truncated === true` | 整組跳過（同模型同請求換金鑰必然再截斷；`status: 'failed'`不屬此列，照「其餘」換下一把） |
| 模型回工具呼叫而 api 類不支援 | `error`以`TOOL_CALLS_UNSUPPORTED`開頭 | 整組跳過 |
| HTTP 200 但本體非 JSON（api 類） | `error`以`INVALID_RESPONSE: body is not JSON`開頭 | 整組跳過（傳輸或閘道狀態；「JSON 缺欄位」不在此列，照「其餘」換下一把） |
| 網路（`failureKind === 'network'`，僅`api-anthropic`／`claude`帶key） | 連不上、逾時、504 | 整組跳過（已依`maxRetries`在轉接器內重試，不換金鑰、不判額度）；2026-10-25 前`api-anthropic`之連線失敗為逐把換金鑰 |
| 呼叫方式或環境錯誤（`failureKind === 'env-error'`，僅`claude`帶key） | CLI 稱沒額度但同金鑰 REST 成功，且輸出沒有該金鑰計費過之證據（有者為沒額度，換下一把；第188條） | 整組跳過（不換金鑰、不判額度），`error`為`ENV_ERROR: …` |
| 脈絡過長（`failureKind === 'context-too-long'`，僅`api-anthropic`／`claude`帶key） | 400「prompt is too long」、413、CLI「Prompt is too long」 | **立即結束整個呼叫**（不換金鑰、不試後續條目），`error`為`CONTEXT_TOO_LONG: …` |
| 脈絡過長（同上，出自`opencode`） | stderr 或事件流之錯誤為提示詞逾脈絡（第184條） | 整組跳過、續試後續條目；失敗結果帶`contextTooLong`（條目 id），最後一筆為此情形時`error`為`CONTEXT_TOO_LONG: …` |
| 沒額度（`failureKind === 'no-credit'`，僅`api-anthropic`／`claude`帶key） | 402、400 額度不足／花費上限、429 月花費上限；CLI 須經 REST 交叉確認 | 換組內下一把，且該把於本次呼叫內不再用於其他官方端點條目；全部金鑰皆沒額度才標`quotaExhausted` |
| 其餘（含額度上限、金鑰無效、服務回錯、REST 之`fetch`錯誤） | — | 換組內下一把 |

以上「僅`api-anthropic`／`claude`帶key」之列完整處置（含限流、過載、金鑰無效）見「Claude以API金鑰計費」之「遞補層依`failureKind`的處置」。

已知限制（1.0.48）：REST 之`fetch`錯誤中，屬條目層者（無效網址、連線拒絕、DNS、TLS、協定不支援）換金鑰亦必然再敗，現仍逐把換，且其中送出前之確定性錯誤與 TLS 驗證失敗於`maxRetries`>0 時仍會重試；只有「金鑰含非法標頭字元」屬金鑰層、須換把。改善方案（fetch 前以`new Request()`預檢：無效網址與 body 不可序列化回`params`，金鑰層之標頭錯誤回固定文字並換把）另議。

整組跳過的理由：同組各金鑰共用同一`exe`與`model`，這些失敗換金鑰必然再敗，逐把嘗試純屬空耗。其餘失敗一律換下一把、**不記憶不停用**——額度視窗形態多樣（5小時滾動、逐時、逐日），停用清單會把已恢復的金鑰閒置，而重探的代價僅一次快速失敗；跨次執行僅記憶游標（成功後推進，令額度在多把金鑰間均攤）。

**金鑰遞補之副作用（2026-12-09，使用端實測）**：條目帶多把金鑰時，換金鑰即以完整提示詞重新開始；**會寫檔或有其他副作用之任務**，前一把中途到頂時，後一把在已被改過之環境重跑，結果不可用；此類任務請只給一把金鑰，到頂即停由呼叫端處置（使用端實例：同一工作樹改碼之任務，第 1 把之 5 小時窗到頂後換第 2 把，於已被改過之工作樹另起新工作階段，產出不可用；使用端已改為可寫入之任務只帶一把金鑰）。（以 `--session` 換金鑰續接同一工作階段是否可行未實測；本輪只補文件，遞補行為不變）

#### Result of dispatch functions:
```alias
//成功
{
    ok: true,
    stdout: '完成\r\n',
    stderr: '\x1b[0m\r\n> build · muse-spark-1.3-contributor-free\r\n\x1b[0m\r\n',
    code: 0,
    error: '',
    durationMs: 11742, //該次嘗試之耗時(含validate之時間, 1.0.49起)
    pid: 9800,
    attempts: 1,
    finish: 'unknown', //終止原因簡值(stop／length／其他原值／unknown; CLI類僅dispatchOpencode開detectTruncation時取得, 其餘為unknown; REST類由finishReason換算); 見行為變更紀錄第69條
    outputChars: 3, //stdout字元數
}

//CLI執行失敗, 本套件各函數皆不reject
{
    ok: false,
    stdout: '',
    stderr: '\x1b[0m\r\n> build · muse-spark-1.3-contributor-free\r\n\x1b[0m\r\n\x1b[91m\x1b[1mError: \x1b[0mInvalid API key.\r\n',
    code: 1,
    error: 'Exit code 1: > build · muse-spark-1.3-contributor-free Error: Invalid API key.', //原始部分(Exit code N／TIMEOUT after Ns／Signal: X)後接stderr尾段(至多300字元, 已遮蔽金鑰權杖, 換行折為空白); stderr空時Exit code退用stdout尾段; 見第69條
    errorType: 'exec',
    errorDetail: { //僅非零離開／訊號結束／逾時帶; spawn、params、validation、incomplete、aborted不帶
        exitCode: 1, //數字或null
        stderrTail: '> build · muse-spark-1.3-contributor-free\nError: Invalid API key.', //遮蔽後最後至多300字元, 保留換行
        // stdoutTail: '…', //stdout非空時才有
        // upstream: 'AI_APICallError: Upstream request failed: [overloaded]', //僅dispatchOpencode: 日誌對時擷取到時才有, 此時error為`Exit code 1 [overloaded]: …`
    },
    durationMs: 3049,
    pid: 15208,
    attempts: 1,
}

//dispatchOpencode開detectTruncation且最後一步被輸出上限截斷(finish=length)時: 失敗, 不驗證不重試(未截斷者不加truncated／finishReason／tokens三欄)
{
    ok: false,
    stdout: '', //已產出之部分文字(推理耗盡時為空)
    stderr: '',
    code: 0,
    error: 'INCOMPLETE_RESPONSE: finish_reason=length; no visible output (reasoning may have used up the output token limit, reasoning_tokens=32000)',
    errorType: 'incomplete',
    truncated: true,
    finishReason: 'length',
    tokens: { total: 85251, input: 53251, output: 0, reasoning: 32000, cache: { write: 0, read: 0 } },
    durationMs: 365329,
    pid: 9800,
    attempts: 1,
}

//dispatchOpencode有事件流可讀(detectTruncation為true, 或extraArgs自給--format json)且opencode於任務中途自動壓縮過脈絡時, 成功與失敗結果皆另帶(其他欄位與成敗不受影響);
//沒有壓縮者不加此欄; 預設輸出格式沒有事件流, 壓縮過亦不加。經dispatchAiFallback、createAiCaller與工作流各名額之結果照樣帶出; 用法與限制見行為變更紀錄第179條
{
    compacted: true, //中途把前文壓成摘要後續跑: 結論可能只依摘要寫成, 應重驗內容或縮小任務重派; stdout會含摘要文字(如「## Objective…」)與opencode之續跑訊息
}

//CLI類之spawnGate守門實際等過(或等待逾時而放行)時, 成功與失敗結果皆另帶(未等待者不加此二欄; durationMs不含守門等待):
{
    gateWaitedMs: 10573, //守門等待毫秒(驗證重試時為各次合計)
    gateFailOpen: true,  //僅等待逾時(gateWaitMaxMs)而放行時才有
}

//參數檢核失敗, 未實際啟動子進程故無pid
{
    ok: false,
    stdout: '',
    stderr: '',
    code: null,
    error: 'prompt must be a non-empty string',
    durationMs: 0,
    attempts: 0,
}
```

#### Result of dispatchAiFallback:
於execCli既有欄位外追加：
```alias
{
    // ...ok, stdout, stderr, code, error, durationMs, attempts, pid...
    providerId: 'agnes:agnes-2.0-flash',  //實際使用之群組(即條目id)
    keyIndex: 1,                        //實際使用之金鑰索引, 無keys時為null
    kind: 'api-openai-compat',
    model: 'agnes-2.0-flash',
    tried: [                   //完整嘗試歷程, 成功時亦回傳; 失敗項另含stdout(被拒回覆)與stderr(錯誤輸出, 皆已截斷)供診斷; REST文字類各項另帶truncated與finishReason
        { providerId: 'agnes:agnes-2.0-flash', keyIndex: 0, keyId: 'agnes:agnes-2.0-flash#0', outcome: 'next-key', error: 'HTTP 401', durationMs: 105 },
        { providerId: 'agnes:agnes-2.0-flash', keyIndex: 1, keyId: 'agnes:agnes-2.0-flash#1', outcome: 'ok', durationMs: 1161 },
    ],
}

//api-anthropic與claude帶key之失敗另帶(2026-10-25起; 成功結果與其他kind無此欄; opencode只於免費池用盡、免費層限流與提示詞逾脈絡時帶):
{
    failureKind: 'no-credit',        //細分類, 一覽見「失敗細分類 failureKind」; 流出於結果與tried各項
    failureDetail: 'Your credit balance is too low …',
    quotaExhausted: ['anthropic:haiku-5.5'],  //組內每一把金鑰皆沒額度之供應商id(僅有時才有此鍵), 此時error為'QUOTA_EXHAUSTED: provider "…" has no credit on all N key(s) (…)'
    contextTooLong: ['oc:opencode/hy4-flash-free'],  //因提示詞逾脈絡而跳過之opencode條目id(僅失敗且有時才有此鍵)
    // 脈絡過長時error為'CONTEXT_TOO_LONG: …'(出自api-anthropic、claude者整個呼叫即結束; 出自opencode者為全部條目皆失敗); 呼叫方式或環境錯誤時為'ENV_ERROR: …'
    // tried[].outcome另有'skip-key'(本次呼叫內已知沒額度之金鑰, 未送請求)、'context-too-long'與'quota-skip'(用量達門檻或額度帳命中而略過, 見「OpenCode Go 用量冷卻」與「訂閱類條目之用量門檻與額度帳」; 該項errorType為'quota'、另帶source)
}
```

**全數失敗時，頂層`error`／`errorType`只反映「最後一次」嘗試**：多把金鑰或多家依序失敗時（例如第一把本體非 JSON、第二把以剩餘預算重打而逾時），只記最終錯誤會誤判歸因。記日誌或評比時請一併記下各次嘗試，例如`` r.tried.filter((t) => t.outcome !== 'ok').map((t) => `${t.keyId}:${t.errorType}`) ``。

#### 原始呼叫器 vs 工作流（選型）：`createAiCaller` / `dispatchAiWkf`
兩者都建立在 `dispatchAiFallback` 之上，**語意不同、刻意並存**，依「回覆誰來解析」選：

| 面向 | `createAiCaller`（原始呼叫器） | `dispatchAiWkf` 之 `callAi`／`callAiWithFallback`（工作流） |
| --- | --- | --- |
| 條目來源 | 內建目錄＋`extraProviders` → `resolveCatalogue` → 依 `pick` 順序之條目**陣列** | 呼叫端自備定義表（名稱 → 條目），以 `spec: { use, fallback }` 展開 |
| 回傳 | `dispatchAiFallback` **原始結果**（`stdout`／`tried`／`usage`／`providerId`／`keyIndex`／`durationMs`…），另掛 `providersSkipped`／`providersMissing` | 結構化 `{ ok, json, providerId, keyIndex, keyId, ms, tried, usage, finishReason, truncated, error, errorType… }`（opencode 中途壓縮過脈絡時另帶 `compacted: true`） |
| 回覆解析 | **無**（呼叫端自行解析，`validate` 逐次給） | `parse`＋`check` 接進 `validate`，預設 `extractJsonLoose` |
| prompt 前綴 | **無** | 預設掛 `NO_SIDE_EFFECT`（`promptPrefix: ''` 關閉） |
| 未知 id | **不拋**：建構期回報 `missing`／`hints`，`callAI` 在零供應商時回同形失敗並帶 `providersMissing`，由呼叫端以 ERROR 記 | `unknown provider name(s)` 直接失敗（`errorType: 'params'`） |
| 缺金鑰之條目 | 建構期列入 `skipped`（字樣 `id（ENVVAR 無金鑰）`）、結果帶 `providersSkipped`，暫時少一層備援 | 由呼叫端自備定義表，無此機制 |
| 用量 | `onUsage(providerId)` 於 `try` 事件（與 `createUsageCounter(...).onEvent` 同為「按實際嘗試入帳」；後者預設記到 `keyId`，給 `keyOf: (ev) => ev.providerId` 即與 `onUsage` 等價） | 無（由呼叫端掛 `createUsageCounter(...).onEvent`） |
| 狀態持久化 | `store` 透傳（建議 `createFileStore({ dir })`） | `store` 透傳 |

選型：**要自行解析回覆、要看原始 `tried`／`usage`、排程殼一行程一建構**用 `createAiCaller`；**JSON 任務、多名額工作流（Fanout／RolePipeline）**用 `dispatchAiWkf`。條目於 `createAiCaller` 建構時解析一次（排程為短生命行程）；`budgetMs` 為建構預算，`callAI` 另可收逐次 `budgetMs` 以剩餘時間收緊單次呼叫（**逐次預算以建構預算封頂**：本次預算＝`min(建構值, 逐次值)`，只能收緊、不得放寬；未給或非法視為未給）。

```alias
let caller = wdi.createAiCaller({
    envFile: './.env',                                   //或 env: wdi.readEnvFile('./.env')
    extraProviders: [{ id: 'my:model', kind: 'api-openai-compat', baseURL: 'https://example.com/v1', model: 'm1', envVar: 'MY_KEYS' }],
    pick: ['agnes:agnes-3.0-flash', 'my:model', 'claude:sonnet'],  //順序即遞補優先序
    exes: { claude: 'C:/Users/x/.local/bin/claude.exe' },
    providerTimeouts: { 'claude:sonnet': 360000 },
    timeoutMs: 300000,                                   //全域逾時, 寫進各條目（逐次 timeoutMs 只對沒有逾時的條目生效）
    budgetMs: 600000,
    store: wdi.createFileStore({ dir: './state' }),
    onEvent: wdi.createAiEventLogger({ log: console, tag: 'news：' }), //tag 原樣接在每行之前, 分隔符(此例「：」)由呼叫端自帶
})
if (caller.missing.length > 0) {
    console.log(caller.missing, caller.hints) //pick 打錯字: 不拋, 由呼叫端決定
}

//回覆不由呼叫器解析: validate 逐次給(此例回覆須為涵蓋 1~3 號之完整 JSON 陣列)
let r = await caller.callAI(prompt, {
    validate: wdi.makeArrayCoverageValidator({ indices: [1, 2, 3], contentFields: ['t'], maxLengths: { t: 600 } }),
    budgetMs: 120000, //逐次預算(如整輪剩餘時間): 取 min(建構 budgetMs 600000, 120000)＝120000; 給大於建構值者仍以 600000 為限
})
wdi.logAiOutcome({ result: r, log: console, tag: 'news：' })
let arr = r.ok ? wdi.parseJsonArray(r.stdout) : null
```

**零供應商**（`pick` 全為未知 id、全部缺金鑰或條目清單為空）時 `callAI` 不送任何請求，回與套件同形之失敗：`{ ok: false, stdout: '', stderr: '', code: null, durationMs: 0, attempts: 0, error: '無可用的 AI 供應商（…）', tried: [], providersSkipped, providersMissing }`。`error` 為 `無可用的 AI 供應商` 後接 `（<providersSkipped 各字串以「、」相接>）`（各形如 `id（ENVVAR 無金鑰）`），**無 `providersSkipped` 則無括號**；`pick` 查無者（`providersMissing`）**不進 `error`**，由 `providersMissing` 欄位與 `logAiOutcome` 之 ERROR 行表達。

**截斷**：預設（未給 `acceptTruncated`）REST 文字類截斷即判失敗換家（`errorType: 'incomplete'`）；`callAI(prompt, { acceptTruncated: true, validate })` 則把截斷內容交 `validate` 裁決，通過者結果標 `truncated: true`、`logAiOutcome` 加註「截斷內容放行」。`acceptTruncated` 只在給布林時透傳。截斷之兩種策略（換家重產 vs 搶救前段）由呼叫端選，見「嚴格解析與涵蓋率驗證」。

#### dispatchAiWkf (workflow factory):
注入一次provider定義表(名稱 → `dispatchAiFallback`條目)與共用預設，之後以名稱宣告工作流；名稱查無定義即回報錯誤(fail fast)。回覆經寬鬆JSON解析(`extractJsonLoose`)＋自訂`check`驗證，非法回覆視為該家失敗而自動遞補；`parse`、`check`與各工作流之`prompt`函式可為 async（1.0.49 起；`parse`／`check`與該次嘗試共用`timeoutMs`，`prompt`以該段`timeoutMs`與`budgetMs`取小為上限，拋錯、reject、逾時皆以失敗回報而不 reject；`check`須恰回`true`）；呼叫層`validate`（`callAi`之 opt、名額／階段之覆寫鍵、`defaults`）與工作流之`parse`＋`check`及條目`validate`取交集（皆過才算過）；自訂`parse`回`null`或`undefined`（含未回傳）為不過，其他值為解析結果；成果`json`為通過驗證時之解析結果（不重解析，`check`就地修改之物件會帶出）；預設於prompt前掛「禁止建檔」約束(`promptPrefix: ''`可關閉)；措辭豁免唯讀查閱——codex以shell讀檔，一律禁指令會令其無法讀取專案檔案且靜默回拒答(2026-08-13實測)。

```alias
let wkf = wdi.dispatchAiWkf({
    providers: {
        'agnes:agnes-3.0-flash': { kind: 'api-openai-compat', baseURL: 'https://apihub.agnes-ai.com/v1', model: 'agnes-3.0-flash', keys: [...] },
        'claude:sonnet': { kind: 'claude', model: 'sonnet' },
        'codex:gpt-5.6-luna': { kind: 'codex', model: 'gpt-5.6-luna' },
    },
    defaults: { timeoutMs: 300000 },
})

//單一名額: 主模型＋自帶遞補鏈
let r1 = await wkf.callAi('...prompt...', { spec: { use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] }, check: (j) => !!j.essence })

//Fanout: 並行多開執行 → 單點整合收斂(候選未達minCandidates時以首位候選為成果不硬整合)
//check為共用預設; 名額規格與integrate可各自帶check(候選與終稿判準常不同, 如終稿須含固定段落)
let r2 = await wkf.runFanout({ task, agents: [{ use: 'agnes:agnes-3.0-flash', fallback: ['claude:sonnet'] }, { use: 'claude:sonnet' }], integrate: { use: 'codex:gpt-5.6-luna' }, check })

//RolePipeline: 多角色串行鏈, 各階段可自帶AI/遞補/檢核, prompt收ctx={input,prev,results,index}
let r3 = await wkf.runRolePipeline({ input, stages: [{ id: 'draft', use: 'claude:sonnet', prompt: (ctx) => `...` }, { id: 'audit', use: 'codex:gpt-5.6-luna', prompt: (ctx) => `...${JSON.stringify(ctx.prev)}` }] })

//FanoutPipeline: Fanout成果接RolePipeline(品質天花板組合)
let r4 = await wkf.runFanoutPipeline({ task, agents, integrate, stages, check })
```

各工作流皆部分接受：個別名額/階段失敗不炸整輪，已完成成果完整回傳(`candidates`／`results`＋`failedStage`)，可只重跑失敗段。

#### Timeout 總覽（各層預設、行為與調整方式）:

**一句話**：全套件單一預設 **`300000`（5分鐘，單一來源 [src/dfTimeoutMs.mjs](https://github.com/yuda-lyu/w-dispatch-ai/blob/master/src/dfTimeoutMs.mjs)）**——不論直接呼叫轉接器、或經 `dispatchAiFallback`／工作流，「單次AI嘗試」的逾時都是它；工作流本身**沒有**獨立的總時限參數（總時長＝結構×單次，見下方公式）。

**階梯結構**（由細至粗，數值須嚴格遞增）：

```alias
timeoutMs（單次嘗試，統一預設300000）
  < budgetMs（單一名額之遞補鏈總預算，預設null不限）
    < 工作流總時長（無獨立參數，由結構推導）
（agy --print-timeout＝當次timeoutMs＋30s，不在階梯內：為外層強殺失效時之後備，恆大於timeoutMs令外層先逾時）
```

**各參數一覽**：

| 參數 | 作用範圍 | 預設 | 逾時後果／備註 |
| --- | --- | --- | --- |
| `timeoutMs` | **單次AI嘗試**，所有kind一致（直接呼叫與工作流內皆同一數字） | `300000` | CLI強殺子進程樹／API中止請求；`error`以`TIMEOUT`開頭 → fallback視為**與金鑰無關**，整組跳過（不逐把空耗）；非同步之`validate`（含工作流之`parse`／`check`）計入同一次嘗試（等待上限為剩餘時間，逾時歸`validation`） |
| `printTimeout` | 僅antigravity，agy自身等待上限 | 自動＝timeoutMs＋30s | 後備：令外層先逾時（該次嘗試以`TIMEOUT`失敗、整組跳過；有明給`id`且`cooldownMs`>0才記冷卻；整輪仍可能因`budgetMs`用盡而回`budget`）。agy自身逾時是**離開碼0交回部分輸出**（可能為空）而非錯誤，若令它先到時，慢回合會變成`ok: true`之截斷輸出；一般無須手動設 |
| `budgetMs` | `dispatchAiFallback`整輪遞補（＝工作流的一個名額／階段） | `null`不限 | 執行期之剩餘時間（`castBudgetMs`）：有限數或數字字串有效，**≤0 為已無時間（不送出）**、小數向下取整，`+Infinity`／未給／非數值為不限；有值時剩餘預算會壓進每次嘗試的timeoutMs，**`maxRetries` 之重試亦以剩餘預算封頂、「剩餘 − 退避 < `minAttemptMs`」即不再重試**（2026-11-11 起，整輪不再因重試超出）；用盡回`budget exhausted`；被其封頂之逾時（整鏈已用盡且差額 ≥ `minAttemptMs`）記為 `budget-cut`、**不記冷卻與組盡**（見下「封頂逾時」）；工作流之`prompt`函式（可為 async）之耗時亦自該階段／整合名額之budgetMs扣除（扣除後為 0 即不送出） |
| `minAttemptMs` | 搭配budgetMs的開工門檻 | `20000` | 剩餘預算低於此值即不再開工；**無budgetMs時不作用**；`budgetMs` 應明顯大於此值，兩者相等時至多開工一次、亦可能一次都不送出（見〈Options for dispatchAiFallback〉之 `budgetMs`） |
| `spawnGate.minGapMs` | **Spawn 守門之放行最小間隔**：距上一次放行不足即補足再放行（見下「放行最小間隔」） | `1500`（**只對opencode預設啟用**，其餘kind不錯開），`false`關閉 | 同`gateWaitMaxMs`之歸屬：**不計入該次嘗試之`timeoutMs`**、經`dispatchAiFallback`且有`budgetMs`時**計入`budgetMs`**（單次等待不超過「期限減`minAttemptMs`」，到點不再等而放行）；`shouldStop`於等待後生效 |
| `spawnGate.gateWaitMaxMs` | **Spawn 守門**：CLI類每次spawn前之機器級守門等待（見下「CLI spawn 守門」） | `600000`（10分鐘），**只對opencode預設啟用** | 等待**在spawn之前，不計入該次嘗試之`timeoutMs`**（逾時自spawn起算）；逾時**放行（fail-open）**不回error；經`dispatchAiFallback`且有`budgetMs`時**計入`budgetMs`**（等待不超過剩餘預算減`minAttemptMs`，放行後`timeoutMs`以剩餘預算封頂）；`spawnGate: false`關閉 |
| 工作流總時長 | `runFanout`／`runRolePipeline`／`runFanoutPipeline` | 無（刻意） | 由結構推導，要上限就設各名額的`budgetMs` |

**`timeoutMs` 之有效值（2026-11-13 起，行為變更紀錄第73條）**：須為 **1 至 2147483647 之整數**（計時器上限；可為十進位數字字串）才採用；超過上限、`Infinity`、小數、0、負數、`'0x10'`、包裝物件等一律視為未給而用預設 `300000`（各入口自己之預設另計，如 agy 版本探測上限 15000），**不夾至上限、不報錯**——判定與 wsemi 1.9.59 起 `execCli` 之 `timeoutMs` 相同，但無效時用本套件之預設而非 `execCli` 自有之 120000（兩層預設一致）。單一來源 [src/castTimerMs.mjs](https://github.com/yuda-lyu/w-dispatch-ai/blob/master/src/castTimerMs.mjs)，帳本 R-TIMEOUT-1 列全部站點。`printTimeout` 之推導（＝生效之 `timeoutMs` 加 30 秒）隨之，最大 `2147513s`。

**封頂逾時（`budget-cut`，2026-11-11 起；帳本 R-COOL-1）**：被 `budgetMs` 封頂而逾時的嘗試是「呼叫端的時間到了」，不是該條目的故障——只要①整鏈預算確已用盡（剩餘 < `minAttemptMs`）、②該次逾時由遞補層期限決定（非呼叫端自給之 `spawnGate.deadlineAt`——該值與遞補層期限取較早者，呼叫端之值嚴格早於遞補層期限所致者不算；同一嘗試內先前之重試沒有跑滿條目逾時）、③差額（條目逾時 − 實給逾時）≥ `minAttemptMs`，即記 `budget-cut`、回 `budget`，不寫冷卻、不發組盡、不計連敗；鏈首被封頂者例外以 `reason: 'budget'` 降序一個固定視窗（否則結構性小預算下遞補永遠輪不到）。差額 < `minAttemptMs`（如「預算＝各條目逾時之和」時末家只被毫秒級封頂）照條目自己之逾時處置。

**工作流總時長公式**（每次嘗試≤timeoutMs；K＝遞補鏈組數、M＝階段數）：

| 工作流 | 正常情況 | 最壞情況（多家連環卡死） |
| --- | --- | --- |
| `callAi`單一名額 | 首家耗時 | K×timeoutMs（逾時型失敗每組只燒一次即跳組；額度型失敗為秒級） |
| `runFanout` | 最慢名額＋整合名額（agents**並行**） | ≈2×K×timeoutMs |
| `runRolePipeline` | Σ各階段（**序列**） | ≈M×K×timeoutMs |
| `runFanoutPipeline` | 上兩者相加 | ≈(2+M)×K×timeoutMs |

量級感受：內建providers 41條全上陣時（含需設 `OPENCODE_GO_KEYS` 才會上陣之 4 條 Go 條目；未設者為 37 條），一個名額最壞41×300s＝205min（37 條時185min）；3階段RolePipeline最壞約10.3小時（37 條時約9.3小時；正常情況為秒級~分鐘級，最壞只在多家連環卡死時發生）。

**外部調整四層**（細者覆蓋粗者，全部免改套件程式）：
1. **全域**：`dispatchAiWkf({ defaults: { timeoutMs, budgetMs, minAttemptMs } })`
2. **單工作流**：`runFanout({ callOpt: { timeoutMs... } })`
3. **單階段／名額**：stage／agent 規格上直接給 `timeoutMs`／`budgetMs`
4. **單條目**：provider 條目給 `timeoutMs`（如已知會卡死之供應商給小蓋子，卡死成本從名額預算縮為該蓋子）

**三種常用設定**：

```alias
//1. 簡單任務(秒級~分鐘級): 什麼都不用設, 全走統一預設300000

//2. 要給工作流總上限: 設每名額budgetMs(序列工作流總上限≈Σ各階段budget; fanout≈名額+整合)
let wkf = wdi.dispatchAiWkf({ providers: table, defaults: {
    budgetMs: 900000,    //每名額至多15min → 3階段RolePipeline總上限≈45min
    minAttemptMs: 60000, //剩餘不足1min就不再開工
} })

//3. 複雜任務(單一AI工作約15min, fallback須能走到最末):
let wkf2 = wdi.dispatchAiWkf({ providers: table, defaults: {
    timeoutMs: 1200000,    //20min＝15min工作＋33%餘裕(太緊會殺掉合法執行)
    minAttemptMs: 1200000, //剩餘不足完整視窗即不開工——開了也不可能完成, 純浪費
    budgetMs: 4800000,     //鏈長K×timeoutMs(K=4→80min): 逾時每組只燒一次即跳組, 故保證走得到最末; 無外部時限可null
} })
```

#### CLI spawn 守門（`spawnGate`）與 OpenCode Go 用量冷卻（`quotaGate`）（2026-11-04 起，Gitea #67）:

**為什麼**：同一台機器上各專案、各行程、測試工具各自併發呼叫 CLI（如 `Promise.all` 同時跑多個概念，每個再同時起多份草稿），彼此互不知情，整點同時起跑只會疊加；2026-11-03 實測 4 核心機同時 6～10 個 `opencode.exe` 令整機 CPU 100%。只有在 **spawn 那一點**做機器級守門，才能同時約束多個專案、多個行程。

**預設值與理由（與 issue 原案不同：不是四家共用同一上限）**：

| kind | 預設 | 依據（本機 8 核心 Windows 11，2026-11-04 實測） |
| --- | --- | --- |
| `opencode` | **啟用**：只數 `opencode.exe`，`maxCli = max(1, 核心數−1)`、RAM 已用 >0.85 或 CPU >0.90 亦等（darwin 之 RAM 門檻預設關：該平台之算法未以實機核對） | `opencode.exe`（bun）單次短呼叫約 3 秒、期間占約 **1.1 核心**（`tasklist /V` CPU Time 差）——即 issue 所稱「opencode 本身占核」 |
| `claude`／`codex`／`antigravity` | **不限**（守門為 no-op：不查 `tasklist`、不取樣，零成本） | 現役 `claude.exe`（2 個）30 秒窗內為 0.0%／4.9% 單核、`codex.exe` 為 0.0%——「等候模型回應」時幾乎不占 CPU（CPU 花在其子行程如 node／git／測試，不在 `claude.exe` 本身）；若四家合計計數，主控同時派多個 `claude -p`（或使用者開著多個互動 `claude.exe`）就會讓新派工白等（8 核心機同時 7 個 `claude.exe` 即達 `cores−1`，最久等 10 分鐘）。真實 `claude -p`／`codex exec` 派工之 CPU 未測（會耗訂閱額度），`agy.exe` 本機無行程未測 |

要對 claude／codex／antigravity 也限者逐次明給，數該 CLI 之 image：`spawnGate: { maxCli: 4 }`（RAM／CPU 門檻同樣預設關，要用另給 `ramUsedMax`／`cpuMax`）。

**預設只守「真的該 CLI」**：未給 `spawnGate` 時，僅當 `exe`（去目錄與副檔名）等於該 kind 之 CLI 名（`opencode`／`claude`／`codex`／`agy`）才守門——守門數的是該 CLI 之 image，`exe` 指向假 CLI 或包裝腳本時，機器上有幾個 `opencode.exe` 與它無關。明給 `spawnGate: true` 或物件者不受此限。

**`spawnGate` 設定**（`false` 關閉；`true` 取預設；物件逐鍵覆寫，非預期之值**改用預設而不報錯**，`debug: true` 時另以 `log` 警告鍵名（同一鍵與原因每行程一次）；分類見 dspec〈輸入參數之檢測機制〉K3）：

| 鍵 | 預設 | 說明 |
| --- | --- | --- |
| `maxCli` | opencode：`max(1, 核心數−1)`；其餘 kind 無 | 機器上該 CLI 行程數 **≥ 此值即等**；正整數（數字字串收下並轉換），`false` 關閉此項 |
| `ramUsedMax`／`cpuMax` | opencode：`0.85`／`0.90`；其餘 kind 無 | 記憶體已用比例（`w-sysmonitor` 之 `getMemUsage`：Windows、Linux 為 `1 − os.freemem()/os.totalmem()`，macOS 不含可回收快取）**>** 門檻、或全部核心合計 CPU 使用率（`os.cpus()` 之 times 差；Windows 無 `loadavg`）**>** 門檻即等；`(0,1]` 之數字，`false` 關閉該項 |
| `images` | 該 kind 之 CLI image（Windows `opencode.exe`、其他 `opencode`；antigravity 為 `agy`） | 要數之 image 名稱陣列（字元限 `[A-Za-z0-9._-]`，不經 shell） |
| `minGapMs` | opencode：`1500`；其餘 kind 無（不錯開） | **放行最小間隔**（毫秒）：距「上一次放行」（本行程記憶體＋他行程預約票）不足即補足剩餘時距再放行，使併發啟動之實例不在同一瞬間搶本機資料庫（見下「放行最小間隔」）；正數毫秒（數字字串收下），`false` 關閉；明給此鍵者（含 claude／codex／antigravity）才會成為「只錯開」之守門，行程數／RAM／CPU 皆關而未明給此鍵者守門仍不運作 |
| `pollMs`／`gateWaitMaxMs` | `10000`／`600000` | 被擋後每隔 `pollMs` 再查；**累計等超過 `gateWaitMaxMs` 即放行並 warn（fail-open）** |
| `settleMs` | `3000` | 放行後多久內視為「子行程可能尚未出現在 `tasklist`」（見下「同一瞬間整批放行」） |
| `probeTimeoutMs`／`probeFailCooldownMs` | `8000`／`30000` | 單次計數／取樣之逾時；探針失敗後多久內不再呼叫（免對壞掉之 `tasklist` 每次卡住） |
| `ticketDir` | `os.tmpdir()/w-dispatch-ai-spawngate` | 跨行程預約票資料夾；`false` 關閉；相對路徑於呼叫當時轉為絕對路徑 |
| `onTrace`／`log` | 無 | 觀察回調（`start`／`recount`／`check`／`wait`／`gap-wait`／`pass`／`fail-open`／`aborted`／`probe-fail`／`probe-skip`，凍結事件、拋錯忽略）與日誌函數 `(level, msg)`；**不給 `log` 則無輸出**（函式庫不預設印 console） |
| `countCli`／`sampleCpu`／`sampleRam`／`sleep`／`now` | 預設實作 | 可注入（單元測試用，不碰真機） |

**fail-open（守門不可成為新的失敗來源）**：等待逾 `gateWaitMaxMs` → 放行；`countCli`／`sampleCpu`／`sampleRam` 拋錯、reject、逾時、回傳非法值 → 該項視為通過（記 `probe-fail` 事件）；守門本身之未預期例外 → 放行。**永不 reject。** 放行者結果帶 `gateFailOpen: true`。

**同一瞬間整批放行之處理**：行程數檢查是「看機器上已存在者」，併發呼叫同一瞬間通過檢查時其子行程尚未出現在 `tasklist`。處理：①**行程內序列化**（檢查＋登記為一個臨界區，FIFO），同行程之併發呼叫逐一通過；②放行即登記**預約**（時刻＋當時所見行程數），`settleMs` 內尚未出現者以「最舊預約當時之行程數＋預約數」估入，實際計數取兩者較大者（不重複計算已出現者；預約過期即剔除，不無限累加）；③取新 CPU 樣約耗 1 秒，其間他行程可能已放行並 spawn，故取了新樣者放行前**再查一次**行程數；④**跨行程**（整點多個專案同時起跑）：放行時寫一張空檔案**預約票**到 `os.tmpdir()/w-dispatch-ai-spawngate/`（檔名帶 pid、時刻、所見行程數），他行程之檢查併入 `settleMs` 內之他行程票；票只是提示、不是鎖、不存內容，檔案系統錯誤靜默忽略。實機（2 個行程同一瞬間各發 6 個 `opencode` 呼叫、`maxCli: 2`）：無票時全機峰值 3、有票時 2。**已知限制**：兩行程於同一毫秒內讀寫票仍可能各放行；預約為保守估計，放行後 `settleMs` 內若他個行程恰好結束，空出之名額至多晚 `settleMs` 才被取用；`execCli` 自理之非驗證失敗重試（`maxRetries>0` 且未給 `validate`）不重新守門（整輪只守一次，驗證不過而重試者每次重守）。需要嚴格上限者請由單一行程（單一呼叫端佇列）派工。

**放行最小間隔（`minGapMs`，2026-11-05 起，Gitea #85）**：行程數檢查只管「數量」不管「時距」——數量未達上限時，同行程之併發呼叫雖逐一通過臨界區，相鄰放行僅隔一次 `tasklist`（本機量測約 **70～100 ms**），其 `opencode` 子行程仍幾乎同時啟動；而每個 `opencode` 實例啟動時都讀寫同一份本機 sqlite 資料庫，啟動窗口約 1 秒（量測：啟動至資料庫就緒約 0.4 秒、建立 session 約在啟動後 0.8～1.1 秒），窗口內同瞬間多個實例偶發因資料庫鎖競爭而立即失敗（離開碼 1）。故守門在**互斥臨界區內、檢查之前**，若距上一次放行不足 `minGapMs` 即補足剩餘時距（只補不足的，不多等；並發呼叫 FIFO 依序錯開）。預設只對 `opencode` 生效（1500 毫秒），`claude`／`codex`／`antigravity` 預設不錯開，要錯開者明給 `spawnGate: { minGapMs: 800 }`；`minGapMs: false` 或 `spawnGate: false` 關閉。歸屬同守門等待：**不計入 `timeoutMs`**、**計入 `budgetMs`**（單次等待不超過「期限 − `minAttemptMs`」，到點不再等而放行，事件 `gap-wait` 之 `capped` 為 `true`）、等待後 `shouldStop` 為真即中止；「上一次放行」另含他行程之預約票（提示性質，同上已知限制；寫票條件由「限行程數」擴為「限行程數或錯開間隔」）。預設值 1500 為推論值：量測見行為變更第 65 條與帳本 R-SPAWNGATE-4。
**暫時性錯誤重試（`dispatchOpencode`，同日 Gitea #85）**：錯開管不到別的行程同時啟動，故 `runExecCli` 對 `opencode` 另多給一次同家重試——失敗（離開碼非 0）、非逾時、耗時 **<15 秒**、且 `stderr` 含 `database is locked`（不分大小寫；`--format json` 之 `error` 事件行亦算，stdout 純文字不算）者，等 2 秒、**再過守門**後單獨重跑一次；**獨立於 `maxRetries`、不佔其次數**，每次呼叫至多一次，`attempts` 照實累計；`shouldStop` 成立（回原失敗，非 `ABORTED`）或遞補層預算不足（剩餘 − 2 秒 < `minAttemptMs`）時不重試；仍失敗則原樣交遞補層（`errorType` 仍為 `exec`，結果形狀不變）。辨識字樣為內部常數、不開放配置；決定重試時經 `onTrace`（與 `execCli` 同一個回調）發出 `transient-retry` 事件 `{ n(已嘗試次數), ms(重試延遲), durationMs(該次失敗耗時) }`（凍結、不含輸出內文）；`claude`／`codex`／`antigravity` 不受影響。

**成本（本機 8 核心 Windows 11 實測）**：`tasklist /FO CSV /NH` 不加篩選約 **1000 ms**（p50 1012、max 1488；全行程列舉），加 `/FI "IMAGENAME eq <image>"` 約 **70～120 ms**，故每個 image 各以篩選查詢；1 秒 CPU 取樣固定約 1006 ms，故 CPU 取樣於上次取樣之 0.3～10 秒內以「自上次起之差」計（不再等 1 秒）、0.3 秒內重用上次值，**只有閒置超過 10 秒後之首次檢查付 1 秒**；RAM 與行程數已擋者不取 CPU 樣。連續 12 次通過守門（opencode 預設，含 RAM／行程數／CPU）：首次 1099 ms、其後中位 69 ms；閒置 5 秒後 74 ms、閒置 12 秒後 1079 ms；只查行程數平均 68 ms。即：opencode 單次呼叫（秒級～數百秒）之守門額外成本為「首次 ≈1.1 秒、之後 ≈0.07 秒」；claude／codex／antigravity 預設為 0。

**實機（本機，`ocgo:opencode-go/beam-free` 免費期模型〔該條已於 2026-12-02 自目錄移除；此為量測當時之條目〕、短提示詞，同一 node 行程同一瞬間 6 個呼叫）**：不守門時 `opencode.exe` 峰值 **6**、總計 8.9 秒；`spawnGate: { maxCli: 2, pollMs: 1000 }` 時峰值 **2**、總計約 23 秒（≈2.6 倍）、6/6 成功。

**逾時歸屬**：守門等待在 spawn 之前，**不計入該次嘗試之 `timeoutMs`**（逾時自 spawn 起算，結果之 `durationMs` 亦不含等待）；經 `dispatchAiFallback` 且有 `budgetMs` 時**計入 `budgetMs`**：遞補層把 `deadlineAt`（預算期限）與 `minAttemptMs` 傳給守門，等待不超過「期限 − `minAttemptMs`」（到點即 fail-open 放行；使用端自給之 `spawnGate.deadlineAt` 與預算期限兩者皆有時取較早者，2026-11-11 起，只給使用端之值而無 `budgetMs` 者照用使用端之值），放行後該次 `timeoutMs` 以剩餘預算封頂（守門未運作時 `timeoutMs` 原值不動）；`shouldStop` 於等待中亦生效（回 `ABORTED`、`errorType: 'aborted'`）。

**OpenCode Go 用量冷卻（`quotaGate`；`dispatchAiFallback`／`createAiCaller` 之選項，條目同名鍵優先）**：選到 `provider: 'opencode-go'` 之條目（`ocgo:`）某把金鑰前先查 `opencodeGoUsage`（**該金鑰所屬工作區**之三視窗用量，故逐把金鑰查）：任一視窗 `percent ≥ 門檻`（`rollingMax`／`weeklyMax`／`monthlyMax`，預設各 `95`，`false` 關閉該視窗）或端點明說該視窗被限（`status: 'rate-limited'`）→ **略過該把金鑰、不派**（事件 `quota-skip`、`tried[].outcome: 'quota-skip'`；視同該把「沒額度」，組內每把皆略過即 `quotaExhausted`、`cooldownMs>0` 時條目降至鏈尾，最終 `error` 為 `QUOTA_EXHAUSTED: … (QUOTA_COOLDOWN: …)`、`errorType: 'quota'`）。查詢結果以金鑰指紋為鍵**快取 60 秒**（`cacheMs`；並行之多個呼叫共用同一次查詢；失敗亦快取同長度，免對壞掉之端點每個呼叫都打），快取到期重查——用量降回門檻以下即恢復派工（滾動視窗會逐步下降，且使用者可能升級方案），故不盲信 `resetsAt` 而直接冷卻到該時刻；事件之 `until` 為被擋視窗 `resetsAt` 之最晚者，僅供顯示「預計何時全部解除」。端點與回應形狀載於官方 Go 頁〈Usage〉節（https://opencode.ai/docs/console/go/ ），但形狀曾變過，且撞限後之恢復時刻與端點自身之 429 未載，故**端點失敗（逾時、網路、401／403／429／其他非 2xx、非 JSON、形狀不符）、視窗缺漏、`percent` 缺漏或非數字、未知狀態字一律不擋（fail-open）**，失敗另發 `quota-gate-error` 事件（同一把金鑰快取期間內只發一次）。**預設開啟**：有設 `OPENCODE_GO_KEYS` 者每把金鑰每 60 秒至多多一次 `GET`（逾時 5 秒）；`quotaGate: false` 關閉。查詢耗時發生在預算計算之前，自然計入 `budgetMs`。這是「到頂前即停」：Go 額度到頂時 `opencode run` 不會自行結束，由 `dispatchOpencode` 讀到錯誤列後終止並回 `errorType: 'quota'`（`stopOnLimit`，預設開啟），但每個呼叫仍須等到該錯誤列出現，故於派工前先查用量。

**多把金鑰之嘗試順序（`goKeyOrder`，2026-12-07 起）**：有 2 把以上金鑰之 `ocgo:` 條目，預設（`'monthlyReset'`）先試**月額度重置較近**之金鑰——月額度愈早重置，這把金鑰剩餘額度愈快回復，優先用掉較划算。作法：嘗試該條目之金鑰前，對每把金鑰並行查 `opencodeGoUsage`（與上述 `quotaGate` 同一份快取，以金鑰指紋為鍵、`cacheMs` 內不重查），依 `usage.monthly.resetsAt` 由早到晚排序；缺 `resetsAt` 或查詢失敗者排在有值者之後，並列與全缺者保持給定順序（穩定排序）。排序結果即嘗試順序，**不套用游標輪轉**；達門檻或被限之金鑰仍由 `quotaGate` 略過、改試下一把。`goKeyOrder: 'given'` 維持給定順序＋游標輪轉。單把金鑰、非 Go 條目、`quotaGate: false` 不排序、不多查用量。排序時發 `key-order` 事件（只帶金鑰索引與 ISO 重置時刻，不帶金鑰）。預算不足一次最低嘗試（`minAttemptMs`）或已要求中止（`shouldStop`）時不排序、不查用量；有期限時排序查詢之等候以「剩餘預算扣 `minAttemptMs` 之盈餘」之半為上限，逾時之金鑰視同查不到重置時刻、排在後面。

**訂閱類條目之用量門檻與額度帳（同一個 `quotaGate` 鍵，2026-11-07 起，Gitea #93）**：

| 條目 | 讀者（唯讀、不耗額度） | 適用 | 取哪些視窗 |
| --- | --- | --- | --- |
| `claude`（無金鑰） | `getQuotaClaude`（OAuth usage API，讀本機登入態） | 無 `keys`／`key`／`env.ANTHROPIC_API_KEY`；條目 `env.CLAUDE_CONFIG_DIR` 另指設定目錄者，讀者改查該目錄 | 無 `scope` 之視窗一律計入；有 `scope`（如「7天(Fable)」）者**只在條目 `model` 含該 scope 時**計入——他模型之週限額到頂不擋本條目；窗口之 `usedPercent` 取端點之精確值（預檢門檻比較比修前略寬鬆，見第 126 條） |
| `codex` | `getQuotaCodex`（`codex app-server`） | 無 `keys`；條目 `env.CODEX_HOME` 與本行程不同者不適用（讀者查的是本行程環境所指之帳號） | 同 claude |
| `antigravity` | `getQuotaAntigravity`（`agy -p "/usage"`，較慢，快取與逾時另設） | 無 `keys` | 依 `model` 對到 `/usage` 之群組：`gemini-4-argon*`→「Gemini 4 Argon」（該群組不在 `/usage` 時改看「Gemini Models」；agy 1.5.20 已把 Argon 併入「Gemini Models」，見第 101 條）、`gemini-*`（含 Hydrogen、3.8 Flash、第 104 條之 Neon、Carbon 與第 136 條之 Helium）→「Gemini Models」、`claude-*`／`gpt-oss-*`→「Claude and GPT models」；**對不到取全部視窗** |

- **判定**（與 Go 共用 `quotaJudge.mjs`）：任一視窗 `usedPercent` 為有效數字且 ≥ 門檻（`claudeMax`／`codexMax`／`antigravityMax`，預設 95；`windowMax` 可逐視窗標籤覆蓋）即略過；`until` 取被擋視窗 `resetAt` 之最晚者。`usedPercent` 缺漏／非數字不擋；被擋但缺 `resetAt` 時仍略過、`until` 為 `null`、**不入帳**（回到逐次快取查詢）。
- **快取**：以**讀者家族**為鍵（claude／codex 60 秒；antigravity 300 秒，各群組共用同一次 `/usage` 查詢），同行程並行之多個呼叫共用進行中的查詢。
- **額度帳**：見行為變更第 67、70 條；`store.quota[<鍵>] = { until, at, source, windows?, account?, rechecked?, family? }`，鍵為 `claude`、`codex`、`antigravity:<群組|*>`（讀者家族）或 `entry:<條目id>`（CLI 文字命中，只知該條目被拒；索引式 id 不入帳）。不含金鑰、權杖、email 本文（`account` 僅為帳號識別之雜湊，不可還原為 email）。
- **帳號改變與定期重探（Gitea #116）**：帳命中後依節流判準到期才以讀者重探（有 `account` 者每 `accountCheckMs`〔預設 30 分鐘〕；無 `account` 之長視窗帳每 `recheckEveryMs`〔預設 6 小時〕；起算點 `rechecked`，持久化、跨行程），登入帳號與入帳時不同、或重探時用量已低於門檻即作廢該帳並發 `quota-ledger-void`；讀者失敗不作廢。換帳號後不想等，明示清帳：

  ```js
  import wdi from 'w-dispatch-ai'
  let store = wdi.createFileStore({ dir: './state' }) //須為 dispatchAiFallback 使用之同一個 store
  wdi.forgetQuota(store, 'claude') //回傳被清除之鍵，如 [ 'claude' ]
  ```
- **略過之處置**同 Go：合成失敗結果、不呼叫轉接器；但**不寫條目冷卻**（`cooldownMs`／`keyCooling`／`cooling` 之既有語意不變）。
- **fail-open**：讀者逾時、拋錯、reject、`ok: false`（未授權、未登入、API 金鑰模式等）、`windows` 缺漏或非陣列、不可讀之回應 → 不擋、照常派工，另發 `quota-gate-error`（同長度快取內一次）。

#### providers.mjs(內建供應商定義檔):
[src/providers.mjs](https://github.com/yuda-lyu/w-dispatch-ai/blob/master/src/providers.mjs) 收錄各供應商條目(CLI版與REST版)，金鑰以 `envVar` 間接引用(機密只放 `.env`)，經 `resolveProviders` 展開後即可直接使用或以 `pick` 自選。

**zen免費模型清單為「更新日快照」**：`zen:` 系起於 2026-08-21 經 `GET /zen/v1/models` 查得之免費模型(`*-free`)，其後依實測增刪（最近一次 2026-10-13）；因 2026-09-17 起之 Zen 免費層閘門擋下多數對話型免費模型之 REST 直呼，`zen:` 現僅收 REST 實測可通者（`zen:jev-1.13-free`；`zen:space-bunny-free` 因閘門例外收回，已於 2026-10-13 移除），其餘免費模型改收 `oc:` 版，增刪經過見 providers.mjs 檔頭之漂移紀錄。不做好用篩選——新模型會上線、舊模型可能下架或限流，**不保證清單即為當前最新可用狀態**；且各模型能力/速度/輸出習慣差異極大（各條目註解記錄已測特性，如批次涵蓋率、實測耗時），由呼叫端自行評估選用。暫時打不通的條目依本套件哲學保留不移除：恢復的偵測就是下次再打一次，`fallback`/`cooldownMs` 即為此而生。

```alias
import wdi from 'w-dispatch-ai'

//金鑰放.env(OPENCODE_KEYS/OPENCODE_GO_KEYS/AGNES_KEYS/TYPESAFE_KEYS/ANTHROPIC_KEYS, 逗號分隔多把), 以readEnvFile讀成物件——
//不用process.loadEnvFile: 那會把金鑰塞進process.env, 多專案並行時互相覆蓋
let env = wdi.readEnvFile('./.env')

//全取: envVar → keys, 缺環境變數之條目自動停用並列入skipped
let { providers, table, skipped } = wdi.resolveProviders(wdi.providers, { env })

//自選: pick順序即遞補優先序; providers餵dispatchAiFallback, table餵dispatchAiWkf
let picked = wdi.resolveProviders(wdi.providers, { env, pick: ['agnes:agnes-3.0-flash', 'claude:sonnet'] })
let r = await wdi.dispatchAiFallback(prompt, { providers: picked.providers, timeoutMs: 1200000 })
let wkf = wdi.dispatchAiWkf({ providers: picked.table, defaults: { timeoutMs: 1200000 } })

//後處理(選用): exes逐kind注入CLI執行檔絕對路徑(Windows排程session 0之PATH常缺npm全域目錄),
//patch逐id淺合併覆寫任意欄位; 兩者於函數內施作, providers與table同源產出必然一致
let p2 = wdi.resolveProviders(wdi.providers, {
    env,
    pick: ['claude:sonnet', 'codex:gpt-5.6-luna'],
    exes: { claude: 'C:/Users/x/.local/bin/claude.exe' },
    patch: { 'claude:sonnet': { timeoutMs: 360000 } },
})

//pick打錯字時missing附拼寫提示hints(最接近之可用id), 可直接組出可定位的錯誤訊息
let pm = wdi.resolveProviders(wdi.providers, { env, pick: ['agnes/agnes-3.0-flash'] })
if (pm.missing.length > 0) {
    throw new Error(`unknown provider id(s): ${pm.missing.map((id) => `${id} (did you mean ${pm.hints[id]}?)`).join(', ')}`)
}
```

**自帶條目（新模型上線快於套件發版時）**：`resolveProviders` 第一參數就是普通條目陣列，安裝端把自訂條目**合併進輸入**再傳入即可，同 id 時以自訂者覆蓋內建：

```alias
let extra = [{ id: 'zen:deepseek-v4.1-flash', model: 'deepseek-v4.1-flash', kind: 'api-openai-compat', envVar: 'OPENCODE_KEYS', baseURL: 'https://opencode.ai/inference/openai/v1', body: { max_tokens: 8192 } }] //付費模型; 免費對話模型之 REST 遭免費層閘門擋下（403／429），須收 oc: 版
let merged = [...wdi.providers.filter((p) => !extra.some((e) => e.id === p.id)), ...extra]
let resolved = wdi.resolveProviders(merged, { env, pick: [...] })
```

上列合併與逐條逾時取值，亦可一次交給 `resolveCatalogue({ extraProviders, providerTimeouts, timeoutMs, ... })`（見下方「目錄展開」），不必自行合併。

**內建條目之思考強度一律 high**（2026-09-30 起，單一來源為 providers.mjs 之 `EFFORT` 常數）：各家參數不同——claude 為條目欄位 `effort`（轉為 `--effort`），codex 為 `--config model_reasoning_effort`，opencode 為 `--variant`（僅有檔位之模型帶），REST 為 `body.reasoning_effort`（原僅 `zen:space-bunny-free`，該條已於 2026-10-13 移除，現無內建 REST 條目帶此欄），agy 以模型 slug 之檔位（`-high`）表示。未明給時各 CLI 回退自身預設（claude `-p` 實測為 medium，codex 沿用執行機之 `config.toml`），結果隨安裝機而異，故一律明給。以 `patch` 覆寫 `extraArgs` 時，codex 與帶 `--variant` 之 opencode 條目須自行一併帶上強度旗標，否則強度失效；各家之防寫皆為獨立欄位（claude 與 agy 為 `readOnly`，codex 為 `sandbox`，opencode 為 `config`），不受影響。claude 條目之強度亦為獨立欄位：要改強度給 `effort`，不得於 `extraArgs` 重帶 `--effort` 或防寫旗標（以 `params` 拒絕，第 151 條）。

**Anthropic API 金鑰條目（2026-10-24 起，`claude-api:` 與 `anthropic:` 兩系列）**：`envVar` 為 `ANTHROPIC_KEYS`（**不是** `ANTHROPIC_API_KEY`，理由與用法見「Claude以API金鑰計費」）；思考強度同樣 high——兩者皆為條目欄位 `effort: 'high'`（`claude-api:` 轉為 `--effort high`，`anthropic:` 轉為 `output_config.effort`；Opus 5.6、Sonnet 5.6 與 Haiku 5.5 之 API 預設皆為 medium，故必須明給）。

**推理模型請放寬 `body.max_tokens`**：推理模型的 `max_tokens` 含推理 token（2026-09-24 實測 `space-bunny-free` 列 10 個縣市一題即用 5222，其中推理 4849），照抄上例之 8192 容易截斷；截斷預設判失敗換家（`errorType: 'incomplete'`，見`acceptTruncated`），截斷頻繁等於白白換家；推理模型之自帶條目請依該模型之輸出上限放寬（如 32768；各家上限不同，先查其文件）。

**警語：動「輸入」、不要動「回傳」**——把條目 push 進回傳的 `providers` 陣列不會同步進 `table`，兩者當場分歧；合併輸入再呼叫則兩種輸出同源產出、必然一致。另同 id 重複條目屬設定錯誤（共用游標、日誌無法區分），合併時務必如上例先濾再接。

**免費條目漂移檢查：`filterOpencodeFree`**：opencode 之免費模型日日漂移（2026-10-29 即有三條已不被供應而目錄仍收，呼叫約 2 秒回 `UnknownError`），**下游組遞補鏈或評比名單前請對一次**：

```alias
let r = await wdi.filterOpencodeFree() //預設查內建目錄; 要最新事實加 { refresh: true }（opencode models 有本機快取）
if (!r.ok) {
    //opencode 不存在／查詢失敗／空輸出: 不可當成「全部下架」(此時 r.available 等皆為 null), 沿用原清單或回報
    console.log(r.errorType, r.error) //'notfound'｜'exit'｜'timeout'｜'empty'｜'query'｜'params'｜'other'（本函數內部未預期之錯誤, 訊息為固定詞彙）
}
else {
    console.log(r.removed.map((p) => p.id))  //不在 opencode models 之免費條目(疑似下架; 依 providers.mjs 檔頭先例另需「依條目呼叫約 2s 回 UnknownError」才判定下架)
    console.log(r.uncatalogued)              //清單有列之免費 id 而目錄未收者(如新上線之模型), 供提示新增
    let gone = new Set(r.removed.map((p) => p.id))
    let alive = wdi.providers.filter((p) => !gone.has(p.id)) //剔除疑似下架者後再 resolveProviders
}
```

「有列」不等於「能用」（清單與上游狀態不同步時，已下架之模型仍可能被列出，如 2026-10-30 之 `nemotron-3-ultra-free`），實際可用性仍以呼叫實測為準；「不在清單」則是下架之必要條件，可機械判定。`unchecked` 列出含 `free` 字樣但無從以 `opencode models` 判定者（`zen:` REST 條目、須注入 config 之第三方 provider 條目），不判下架。

**OpenCode Go（月費訂閱）：4 條 `ocgo:` 條目與用量查詢 `opencodeGoUsage`（2026-11-03 起，Gitea #65；2026-11-07 曾增 1 條限時免費條目，2026-11-10 因上游下架移除，見行為變更第 71 條；2026-11-30 曾新增 2 條限時免費條目〔第 106 條〕，2026-12-01 因上游下架移除，見行為變更第 109 條；原首條 `beam-free` 於 2026-12-02 因上游下架移除，見行為變更第 110 條；2026-12-13 新增限時免費條目 `subq-savant-1.4-free` 與 `muse-ember-1.1-free`，並依使用者裁定移除 4 條付費條目 `minimax-m3.1-flash`、`qwen3.8-flash`、`mimo-v2.6-flash`、`muse-spark-1.3-contributor`，見行為變更第 125 條；2026-12-14 新增免費條目 `beam-contributor`〔會以請求資料訓練，見下表隱私欄〕，見行為變更第 131 條；2026-12-17 因官方 Go 型錄已無而移除 `muse-ember-1.1-free`，見行為變更第 135 條；2026-12-24 同因移除 `subq-savant-1.4-free`，見行為變更第 157 條）**：Go 是 OpenCode Console 的月費訂閱（Go $10／Go Plus $40；Console Go 頁另列 Go Teams $20 每人，但其 Limits 表已無 Go Teams 欄）。**全部 Go 模型共用同一組 5 小時／週／月額度**（Console Go 頁 2026-12-09 原文「All Go models draw on the same limits」；FAQ：「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits. Each model's published limits assume using it exclusively.」），各模型所列之月額與每 5 小時估計請求數是「只用該模型時」之上限，不是各模型各自獨立之額度（例：Claude Haiku 5.5 為 Go $15、DeepSeek V4.1 Flash 1017 為 Go $100；2026-12-09 月額表 30 列見 `src/providers.mjs` 檔頭）；5 小時視窗＝月額 20%（2026-11-03 文件頁說法，使用端 2026-12-09 以 Claude Haiku 5.5 實測相符）、週＝50%（未再核）、月＝100%。**同一把工作區金鑰（`oc_sk_`）、兩個 provider id、兩個額度池**：`opencode/<id>` 走免費池或按量餘額（`oc:`、`zen:` 條目），`opencode-go/<id>` 走 Go 月費額度（`ocgo:` 條目）。Go 訂閱不改變 `opencode/*` 的免費上限；但**免費池用盡**（`Free usage limit reached… subscribe to OpenCode Go to keep going`，此時 `opencode run` 不結束、只到逾時）時，Go 路徑的模型仍可用——2026-11-03 實測，同一分鐘內匿名 `oc:opencode/beam-free` 卡在該字樣，`ocgo:opencode-go/beam-free` 6 秒成功（此二條已於 2026-12-02 因上游下架自目錄移除，見行為變更第 110 條；機制不變）。

```alias
//.env: OPENCODE_GO_KEYS=oc_sk_xxxx（只放「已訂閱 Go」之工作區金鑰，逗號分隔多把；不要與 OPENCODE_KEYS 混放，理由見下）
let env = wdi.readEnvFile('./.env')
let r = wdi.resolveProviders(wdi.providers, {
    env,
    pick: ['ocgo:opencode-go/deepseek-v4.1-flash', 'ocgo:opencode-go/glm-5.3-flash'],
})
//缺 OPENCODE_GO_KEYS 時 r.providers 為空、被 pick 的條目列入 r.skipped（不拋、不影響其餘條目）
let t = await wdi.dispatchAiFallback('請只回覆兩個字：完成', { providers: r.providers, timeoutMs: 120000 })

//用量（5 小時／週／月三視窗）：端點已載於官方 Go 頁〈Usage〉節（https://opencode.ai/docs/console/go/）；該節未載者（路徑別名、x-api-key 之 401、撞限後何時恢復）仍為 2026-11-03 起之實測，不是官方承諾
let u = await wdi.opencodeGoUsage({ key: env.OPENCODE_GO_KEYS.split(',')[0].trim() })
if (u.ok) {
    console.log(u.usage.rolling)  //{ status: 'ok', percent: 10, resetsAt: '2026-11-03T16:48:24.000Z' }  原值，不換算金額
    console.log(u.available)      //true＝三視窗皆 'ok'；有任一視窗被限或狀態未知皆為 false（判斷請用 available，不要用 !limited）
    console.log(u.limited, u.limitedWindows, u.unknownStatus, u.nextResetAt)
    //nextResetAt＝被限視窗「全部」解除之時刻（被限視窗 resetsAt 的最晚者；其中任一缺漏或無法解析則為 null）；沒被限為 null
}
else {
    console.log(u.errorType, u.code, u.noGoSubscription) //例: 'forbidden' 403 true＝金鑰有效但其工作區沒有 Go 訂閱；'auth' 401＝金鑰無效；'timeout'／'network'＝code 為 null
}
```

| 條目（`ocgo:opencode-go/…`） | 檔位 | Go 方案月額 | 隱私前提 | 本機實測（2026-11-03 opencode 1.19.5；2026-11-30 opencode 1.19.6 重驗，已訂閱且未到頂之金鑰；2026-12-14 新收 `beam-contributor`） |
| --- | --- | --- | --- | --- |
| `deepseek-v4.1-flash`（2026-12 起為 DeepSeek V4.1 Flash 1214，代碼不變） | high | $100（平日 UTC 01–04、06–10 計價 ×2） | 工作區 Regions 須選 Global | 11-30（換版前之 1017）：簡答 6.1 秒、推理 7.1 秒答對、read 12.2 秒正確、寫檔被擋（`denied`）；脈絡未測；換版後未重測 |
| `glm-5.3-flash` | high | $60 | — | 簡答 1 次成功（36.7 秒）；11-30 簡答 5.0 秒 |
| `iceman-contributor-free` | 無檔位 | 免費期（Unlimited） | **以請求資料訓練**；工作區須開「Allow paid endpoints that train on request data」 | 簡答、推理、read、寫檔被擋通過；脈絡實際輸入上限約 23 萬 token（約 18.9 萬可、23.6 萬被拒）；11-30 簡答 6.7 秒 |
| `beam-contributor` | high | 免費（Console Go 頁 Limits 表：Go、Go Plus 皆 ∞；限時） | **以請求資料訓練、保留 30 天、限地區**；工作區須開放此模型 | 12-14（key#1，dai1148c）：簡答 5.6 秒（重測 3.6、3.8 秒）、推理 3.7 秒答對、read 5.4 秒正確、寫檔金絲雀 6.6 秒未落地（`ok: false`、`errorType: 'denied'`）；脈絡：總 token 28.5 萬與 89.2 萬答對（26.2 秒）、約 100.3 萬被伺服器拒（`context_length_exceeded`：伺服器以「輸入＋輸出上限 ≤ 1,048,576」驗請求，條目原樣輸出上限 128000，可用輸入約 92 萬〔推論值〕；以 `patch` 把 `outputTokenMax` 調為 32000 後 100.9 萬 token 答對）；dai911b 於 12-13 兩把金鑰皆回 `Model access is disabled for beam-contributor in this workspace`，差異原因未查明 |

月額欄與 Console Go 頁 2026-12-09 之表逐條核對一致（`deepseek-v4.1-flash` 即該頁之「DeepSeek V4.1 Flash 1017」$100，2026-12-31 查公開 Go 型錄已改列「DeepSeek V4.1 Flash 1214」、月額仍為 $100、`glm-5.3-flash` $60，`iceman-contributor-free` 為 ∞；2026-12-14 新收之 `beam-contributor` 為 Free、Go 與 Go Plus 皆 ∞，不計入月額度；原列之 `minimax-m3.1-flash` $20、`qwen3.8-flash` $30、`mimo-v2.6-flash` $60、`muse-spark-1.3-contributor` $60 已於 2026-12-13 依使用者裁定移除，見行為變更第 125 條⑧；`muse-ember-1.1-free` 已於 2026-12-17 因官方 Go 型錄已無而移除，見行為變更第 135 條；`subq-savant-1.4-free` 已於 2026-12-24 同因移除，見行為變更第 157 條）；月額為「只用該模型時」之上限，全部 Go 模型共用同一組額度。

- **以 `deepseek-v4.1-flash` 為外審末位等派工時**：`resolveProviders(providers, { env, pick: ['ocgo:opencode-go/deepseek-v4.1-flash'] })`（`env` 以 `readEnvFile` 讀成物件、不寫進 `process.env`；`OPENCODE_GO_KEYS` 逗號分隔多把）→ `dispatchAiFallback`，遞補層之 `quotaGate`（預設開）先查每把之用量，到頂（任一視窗 ≥95% 或 `rate-limited`）者略過、改用下一把，全部到頂才回 `errorType: 'quota'`；派審查要寫報告檔者以 `patch` 覆寫 `config.permission`（換鑰之副作用見〈Options for dispatchAiFallback〉之「金鑰遞補之副作用」：會寫檔之任務只給一把金鑰）。大量或長任務避開平日 UTC 01–04、06–10 時（×2 計價，見第 107 條）。

- **為何另立 `OPENCODE_GO_KEYS`、不沿用 `OPENCODE_KEYS`**：Go 訂閱綁工作區。本機 `OPENCODE_KEYS` 內兩把，用量端點第 1 把 200（已訂閱）、第 2 把 403（`EntitlementError: OpenCode Go subscription required.`）；未訂閱的金鑰打 Go 模型（連免費期的 `beam-free` 也一樣；該條已於 2026-12-02 自目錄移除）要 77 秒才以 `An active OpenCode Go subscription is required to use Go models.` 失敗（1 次實測）——沿用會讓全取遞補對每把未訂閱的金鑰空耗約 77 秒。查某把金鑰是否已訂閱 Go：`opencodeGoUsage({ key })`（唯讀、不耗額度）。
- **隱私**：Go 繼承工作區 Settings › Privacy。預設擋「以請求資料訓練的付費端點」且地區限歐美：DeepSeek 須選 Global；Iceman Contributor 與 Beam Contributor 須開 train-on-data 開關（官方〈工作區設定〉：「Allow paid endpoints that train on request data」；未開時 `beam-contributor` 回 `Model access is disabled for beam-contributor in this workspace`，dai911b 於 2026-12-13 實測所見），否則回 `This Go model requires Global regions…`／`This Go model trains on request data…`（提出端自述，本機未重現）。官方〈Privacy〉對 `iceman-contributor-free` 載明會以請求資料訓練模型，對 `beam-contributor` 載明「Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.」（以請求資料訓練、保留 30 天；〈費用〉另列不可用之國家與地區；原文見 `providers.mjs` 各條目註解）；可送何種資料、是否使用這些條目，由使用端依自己的資料隱私要求決定，本套件不代為取捨。
- **沒有 REST 類 Go 條目**：Go 基底必帶穩定的 `x-opencode-session`（缺則 400 `MissingSessionID`），官方明示 Go 給 OpenCode 與同類 coding agent 用；一般 REST 呼叫是否被允許官方未載，故只收走官方 CLI 的條目。
- **遞補層預設於用量 ≥95% 時略過該把金鑰（`quotaGate`，2026-11-04 起，Gitea #67；取代原「遞補層不接用量」）**：`dispatchAiFallback` 於選到 `ocgo:` 條目之某把金鑰前先查 `opencodeGoUsage`，任一視窗 `percent ≥ 95` 即略過、不派（見下「OpenCode Go 用量冷卻」）。這是「到頂前即停」，不倚賴 Go 額度到頂時 `opencode run` 的行為——該行為於 2026-11-16 由使用端實測（週視窗到頂後 `run` 同樣不結束，`dispatchOpencode` 讀到錯誤列即終止並回 `errorType: 'quota'`＋`limitScope: 'key'`，見第 75 條；其他視窗到頂之字樣仍未見），用量查詢另有快取（`cacheMs`，預設 60 秒）且查詢失敗一律不擋，故呼叫端仍宜以 `timeoutMs` 封頂。`percent` 是各視窗的整數百分比，端點不給金額、不分模型，「某模型還剩幾次」須自行依官方各模型月額換算（額度為全部 Go 模型共用，各模型所列月額為只用該模型時之上限；混用多個模型時之折算本套件未實測）。
- 其餘 32 個 Go 模型（2026-12-17 型錄共 37 個、已收 5 個；對話類 26 個如 kimi、grok、gpt-6-luna、claude-haiku-5-5、gemini-4-argon、hy4、hy4-flash、step-5、qwen4-max、longcat-2.5，及付費款 `muse-ember-1.1`〔2026-12-17 起取代已移除之 `muse-ember-1.1-free`，依使用者 2026-12-13 裁定不收未選用之付費 Go 款〕，另決策類 3 個與嵌入類 3 個）未收：付費模型本機不得多次發付費請求實測、決策與嵌入類非文字生成；`beam-contributor` 為 2026-12-01 新出現（型錄單價 0、`go.monthly_usage` 為 null，與 `iceman-contributor-free` 同形，但 id 不帶 free、會訓練、限地區），2026-12-13 dai911b 當時因 `Model access is disabled` 列待測，2026-12-14 dai1148c 以已訂閱之金鑰實測通過而收錄（見上表與行為變更第 131 條）；其餘模型數之歷史（2026-12-14 型錄時為 31 個〔已收 6 個，其時 `muse-ember-1.1-free` 仍在型錄〕，2026-12-02 型錄時為 28 個，2026-12-01 型錄時為 27 個，2026-11-30 型錄時亦為 27 個，其中 kimi-k2.7-code、step-5-preview 已下架；2026-11-10 型錄時為 22 個，其中 glm-5.2、longcat-2.0、longcat-2.5-free 已下架）；各模型的月額表（2026-12-09 Console Go 頁 30 列，未實測，依官方表；相對 2026-11-07 舊表之漂移）與型錄漂移紀錄見 `src/providers.mjs` 檔頭【OpenCode Go】段；`claude-haiku-5-5` 之使用端實測（使用端實測、非本套件實測；未收為條目）：長脈絡之實作類任務（183 步中 181 步脈絡逾 100K token）一次約耗 $5.90，兩把金鑰之 5 小時窗各於約 $2.89、$3.01 到頂，即月額 $15 使一次實作即可耗盡 5 小時窗；2026-12-09 清單新見 `glm-5.4`（`hy4`、`hy4-flash` 早在 2026-12-02 之未收清單），本輪均不收（`hy4-flash` 待使用端實測後另議）；需要時以 `resolveCatalogue` 的 `extraProviders` 自帶條目，形狀比照上列（`kind: 'opencode'`、`provider: 'opencode-go'`、`model: 'opencode-go/<id>'`、`envVar: 'OPENCODE_GO_KEYS'`、`config: { permission: { edit: 'deny', bash: 'ask' } }`）。

**推理模型長提示詞回空字串／被截斷（opencode 單次輸出上限，2026-11-04 起，Gitea #78）**：

- **症狀**：Go（或免費池）推理模型配 `--variant high` 跑長提示詞（實測約 3 萬字元）時，結果 `ok: true`、離開碼 0、`stdout` 為空（或半截文字／半截 JSON）、`stderr` 只有 `> agent · model` 標頭、opencode 日誌無 ERROR；呼叫端只看到 `validate` 失敗或逾時，易誤歸為「模型能力」而降檔位或一再重試。
- **根因**：opencode CLI 端的單次輸出上限預設 32000 token（reasoning＋output 合計，`max_tokens ＝ min(型錄 limit.output, OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX 或 32000)`）；**不是閘道限制，也不是型錄 `limit.output`**。檔位越高、提示詞越長，reasoning 越容易把額度吃光、正文一個字都出不來。
- **診斷**（預設格式下回應為何結束不可見，只有 session 紀錄看得到）：`opencode session list --format json` 取 sessionID（依時間，含 title／directory），再 `opencode export <sessionID>` 看 assistant 訊息之 `finish` 與 `tokens`——`finish: "length"` 且 `reasoning ＋ output` 等於上限即中。或直接用 `detectTruncation: true`（`ocgo:` 條目已開），截斷會以 `errorType: 'incomplete'`、`tokens` 回報。
- **處置**：①本套件已預設把上限調為 128000（`outputTokenMax`，見 Options 表）；**脈絡 1M 級之條目（型錄脈絡 1,048,576 token）可用輸入約 92 萬 token**（伺服器以「輸入＋`max_tokens` ≤ 型錄脈絡」驗請求，預設 `max_tokens` 128000 占去其中一部分；推論值，實測見 `beam-contributor` 列），要送更長輸入者以 `patch` 調低 `outputTokenMax`；②要更大／更小以 `outputTokenMax` 或環境變數 `OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX` 設定（opt 優先於環境）；③`timeoutMs` 須給足（調高後長推理真的會跑完：3 萬字元＋high 實測 glm 382 秒、deepseek 511 秒）；④**不要**以加大 `timeoutMs` 解截斷（回應早已結束）、**不要**重試同一請求（確定性），遞補到下一個條目即可（`dispatchAiFallback` 對 `truncated` 結果預設如此）；⑤降檔位（`--variant low`）會犧牲思考強度，與「一律 high」原則衝突，僅在調高上限後實測仍不可用的模型才逐條考慮。
- **未查證**：其餘 `ocgo:` 模型（minimax／qwen／mimo／muse）於 128000 之接受度與耗時、`oc:` 免費池調高後之行為皆未實測；上列秒數與 token 量級只代表 2026-11-04 該合成提示詞。

**配套工具**（皆為選用，深層引入或由聚合物件取用）：

| 工具 | 用途 |
| --- | --- |
| `createFileStore({ dir })` | `dispatchAiFallback`之`store`的檔案持久化——排程任務每次執行都是新行程，記憶體游標/冷卻每次歸零；本實作採**排除式passthrough**（state原封存還，僅剔自用欄位`at`；另以`ownKeys`指定之自用欄位，寫入時以檔案內當下之值保留），日後套件擴充state欄位自動相容（殷鑑：白名單store曾把1.0.7新增的`cooling`靜默丟棄）；檔案暫時無法讀取時，更新先留在記憶體，可讀取後再寫入；注入之`stamp`須為同步函數，拋錯或回傳 Promise 時退用預設時間戳（不外拋） |
| `createUsageCounter({ dir })` | 逐日逐鍵用量計帳，`onEvent`直接掛進dispatch即於`try`事件記帳；**純觀測絕不據以節流**（額度視窗形態多樣，臆測門檻擋自己的呼叫等同拿猜測當事實）；排程環境務必注入`getDate`錨定時區；檔案暫時無法讀取時，更新先留在記憶體，可讀取後再寫入；注入之`getDate`／`keyOf`須為同步函數，拋錯或回傳 Promise 時退用預設（不外拋） |
| `budgetFor(chain)` | 遞補鏈走滿全鏈之時間預算（Σ各條目`timeoutMs`，未帶者以統一預設300000計；非同步驗證計入單次嘗試，不另加；條目之`maxRetries`不計入，見`budgetMs`列之已知限制）；與外部排程硬上限取小者交`budgetMs` |
| `salvageTruncatedArray(text)` | 截斷JSON陣列之前段搶救（救回的每個元素皆完整合法）；**不併入預設解析**——「判失敗換家重產」與「搶救前段部分接受」是同一問題的兩種合法策略，組成自訂`parse`注入即可。REST 文字類截斷預設失敗，但工作流`callAi`之`acceptTruncated`預設為「有自訂`parse`且非`rawText`」，故注入自訂`parse`即同意接受截斷內容、既有用法不必改；結果之`truncated: true`可辨識救回的是半批；**直接呼叫`dispatchAiFallback`或轉接器、把搶救寫在`validate`裡者，須自行給`acceptTruncated: true`**（1.0.37 起，否則截斷在`validate`之前即判失敗）。限制：只救頂層元素為物件之陣列，從第一個`[`起算（外包物件如`{"items":[…`會救回內層陣列、前言含`[`會失效） |
| `NO_SIDE_EFFECT` | 防副作用prompt前綴之單一來源（措辭含唯讀查閱豁免——codex以shell讀檔，一律禁指令等同禁讀檔）；工作流`callAi`預設自動掛上，直呼`dispatchAiFallback`者自行前綴 |

#### 目錄展開：`resolveCatalogue`（安裝方自帶條目、逾時三層取值、`env`／`envFile`、`pick`、`exes`）
`resolveProviders` 之前要做兩件事：**合併安裝方自帶條目**、**把逾時三層取值寫進 `patch`**。兩處（呼叫器、批次任務層）各寫一份必然漂移（殷鑑：逐條 timeout 只加在陣列版、工作流走 table 版全部落回預設），故收斂為 `resolveCatalogue`，陣列版與 table 版同源產出：

```alias
let { merged, env, resolved } = wdi.resolveCatalogue({
    envFile: './.env',                       //env 與 envFile 二擇一: env 為物件則用之, 否則讀 envFile(不污染 process.env), 皆無用 process.env(此時回傳之 env 為 null); envFile 給了而無效即 throw
    extraProviders: [                        //安裝方自帶條目: 新 id 追加於末端, 同 id 逐欄覆蓋(淺合併); 不改動輸入
        { id: 'my:model', kind: 'api-openai-compat', baseURL: 'https://example.com/v1', model: 'm1', envVar: 'MY_KEYS' },
        { id: 'claude:sonnet', effort: 'medium' },
    ],
    pick: ['agnes:agnes-3.0-flash', 'my:model', 'claude:sonnet'],
    exes: { claude: 'C:/Users/x/.local/bin/claude.exe' },
    providerTimeouts: { 'claude:sonnet': 360000 },  //逐條(最優先)
    timeoutMs: 300000,                              //全域(最後備援)
    patch: { 'agnes:agnes-3.0-flash': { timeoutMs: 60000 } },  //呼叫端 patch 優先於逾時三層之結果
})
console.log(resolved.providers.map((p) => p.id)) //餵 dispatchAiFallback
console.log(resolved.table)                      //餵 dispatchAiWkf
console.log(resolved.skipped, resolved.missing, resolved.hints, resolved.warnings)
```

- **逾時三層（細者覆蓋粗者）**：`providerTimeouts[id]` → 條目自帶 `timeoutMs`（含 `extraProviders` 覆蓋後者）→ 全域 `timeoutMs`；只收正整數（數字字串轉為數字使用），某層無效視為未給而落到下一層，三層皆無則不寫入（落回轉接器預設 300000）。`patch` 與逾時結果逐 id 淺合併、**呼叫端 `patch` 優先**。
- **`pick`**：順序即遞補優先序；查無之 id 列入 `resolved.missing` 並附 `resolved.hints`（最接近之可用 id，打錯字時直接定位），不拋錯。逾時三層亦只對 `pick` 內之 id 計算（省略或空陣列則對全目錄）。
- **`exes`**：逐 `kind` 注入 CLI 執行檔絕對路徑（Windows 排程於 session 0 執行時 PATH 常缺 npm 全域目錄，靠指令名會 `ENOENT`）；條目自帶 `exe` 者不覆寫；給了而非物件（字串、數字、陣列等）同步 throw（不略過，第86條）。`env` 同（給了而非物件即 throw，不改讀 `envFile`／`process.env`）。
- **`catalogue`**：未給（`undefined`／`null`）為內建目錄；給陣列則以之為底（空陣列即「只用 `extraProviders`」）；給了而非陣列同步 throw（`catalogue must be an array when given…`，不改用含付費條目之內建目錄，第 87 條）。
- **`patch`**：逐 id 淺合併覆寫欄位且優先於逾時三層；給了而非物件、或其內某 id 之值非一般物件（`undefined`／`null` 為未給該 id）同步 throw（第 87 條）。
- **錯誤**：`extraProviders` 給了但非陣列拋 `ai.extraProviders 須為陣列`；條目非物件或缺 `id`（非空字串）拋 `ai.extraProviders[i] 須為含 id 之條目物件`（只帶索引，不回顯值）。此二訊息之字面沿用自執行殼（執行殼）時代，使用端有測試以字樣比對，故移入時不改字。`mergeCatalogue(catalogue, extraProviders)`、`timeoutPatch(merged, opt)` 亦自 `src/resolveCatalogue.mjs` 具名匯出（深層引入）。

#### 把一次呼叫之結果寫進日誌：`logAiOutcome`／`createAiEventLogger`
「換了一家才成功」非記不可（成功結果只有最終那一家，前面敗了幾家、為何敗全在 `tried`）。`logAiOutcome({ result, log, tag })` 把 `dispatchAiFallback`／`createAiCaller.callAI` 之結果渲染成至多四行：

| 行 | 等級 | 條件 | 內容 |
| --- | --- | --- | --- |
| 使用 AI | INFO | `result.providerId` 有值（不看 `ok`；`dispatchAiFallback` 全數失敗之結果亦帶最後嘗試之 `providerId`，故失敗結果也會有此行，其後接遞補歷程） | `使用 AI <providerId>／key#<n>（<kind>／<model>，tokens P+C（含思考 R）；截斷內容放行（finish_reason=…））`（`key#` 僅有金鑰者；`tokens` 僅 REST 類有 `usage` 者，OpenAI 系與 Anthropic 系皆收；截斷加註僅 `truncated === true`） |
| AI 遞補歷程 | WARN | `tried` 內有非 `ok` 之嘗試 | `<providerId>／key#<n>（<outcome 人話>：<errorType>／<原因壓單行 80 字>，<耗時>s）`（耗時固定一位小數，`toFixed(1)`：1234 ms → `1.2s`），多筆以「、」相接；`next-key`→換金鑰、`skip-group`→整組跳過（`OUTCOME_TEXT`），其餘原樣；原因取 `reason`、無則 `error` |
| AI 供應商未納入 | WARN | `providersSkipped` 非空 | 缺金鑰而停用者 |
| providerPick 有無效 id | ERROR | `providersMissing` 非空 | `providerPick 有無效 id → …（請對照供應商目錄）` |

`createAiEventLogger({ log, tag })` 回 `(ev) => void`，可直接作 `onEvent`：`cooled` 事件時 WARN 一行（供應商冷卻：降至鏈尾；`scope: 'key'` 之金鑰冷卻：降至組內最後）。冷卻分鐘數為 `Math.round(cooldownMs / 60000)`（900000 → `15 分鐘內`、90000 → `2 分鐘內`）；`cooldownMs` 無效時寫「冷卻視窗內」。另（2026-11-07 起，Gitea #93）`quota-skip` 事件且 `source: 'ledger'`（訂閱類條目因額度帳記載「至某時刻額度用盡」而被略過）時 WARN 一行「額度帳：<id> 至 <until> 略過…」，**每行程每條目（同一重置時刻）只記一次**（模組層記錄，跨記錄器實例成立），免滿額期間每輪每席洗版；其餘 `quota-skip` 來源不記。另（Gitea #116）`quota-ledger-void` 事件（額度帳經帳號比對或定期重探而作廢）時 WARN 一行「額度帳：<id> 之帳因登入帳號改變（舊 → 新）而作廢，改查用量讀者」（帳號只有雜湊前 8 碼）或「…之帳經重探確認用量已低於門檻而作廢…」，每次作廢記一行；其餘事件不記。

**`tag`**：原樣接在每行訊息之前，**不加括號與空白，分隔符由呼叫端自帶**（`tag: '步驟6：'` → `步驟6：使用 AI …`、`步驟6：AI 遞補歷程 → …`）；非字串（含省略）視為 `''`。

```alias
wdi.logAiOutcome({ result: r, log: console, tag: 'news：' })    //tag 原樣接在每行之前(此例 `news：使用 AI …`), 分隔符由呼叫端自帶; tag 省略則無前綴
let onEvent = wdi.createAiEventLogger({ log: myLogger })       //掛進 createAiCaller({ onEvent }) 或 dispatchAiFallback 的 onEvent
```

- **記錄器**：`log` 須為物件（缺或非物件拋 `logAiOutcome 需要 log（記錄器）`／`createAiEventLogger 需要 log（記錄器）`）；接受 `log／logWarn／logError` 或 `info／warn／error` 兩種介面，逐等級擇一（INFO＝`log`／`info`，WARN＝`logWarn`／`warn`，ERROR＝`logError`／`error`），WARN／ERROR 無專屬方法時退用 INFO 之方法。**一律以成員呼叫之等價形式觸發**（效果同 `log.warn(msg)`：成員只取一次，再以 `Reflect.apply` 呼叫而 `this` 仍為 `log`），class-based logger 之 `this` 才不會失。
- **不外洩憑證**：日誌只含 id、錯誤字串與計數，不輸出 `stdout`（模型輸出）；`tried` 之錯誤字串已由轉接器就注入之金鑰遮蔽，本層再對**每一行**套 Anthropic 金鑰樣式（`sk-ant-…`）與 wsemi 內建憑證樣式（網址帳密、`password`／`token` 等鍵值對、`Bearer`）遮蔽（字樣 `***`）作底線防護（例如 `pick` 誤填了金鑰字串而落入 `providersMissing`）。記錄器自身拋錯或回傳 rejected Promise 一律吞掉，不影響已取得之 AI 結果。
- `result` 非物件則無事可記（不拋錯）。

#### 嚴格解析與涵蓋率驗證：`parseJsonArray`／`parseIndexList`／`makeArrayCoverageValidator`
與寬鬆版**刻意並存**：`extractJsonLoose`（工作流預設解析器）與 `salvageTruncatedArray`（截斷搶救）偏「盡量收」，批次任務層取最後一段合格 JSON、截斷放行時搶救前段（部分接受）；下列嚴格版偏「缺項即不完整」（逐則推送之實戰結論：寧可換家重產）。**截斷之兩種策略（換家重產 vs 搶救前段）由呼叫端選。**

| 函數 | 說明 |
| --- | --- |
| `parseJsonArray(stdout)` | `extractJsonLoose` 之陣列限定版：取**第一個**完整片段，結果不是陣列、或括號未閉合（截斷）即回 `null`，不搶救半成品 |
| `parseIndexList(text, { min = 1, max = Infinity, topN = Infinity })` | 取「數字個數最多的那一串」（逗號／頓號分隔，同長度取最先）為答案——模型偶把推理混進輸出（實測 `5,6,15,16,28 Wait, let me reconsider…`），提示詞含數量上限時模型複述該數字極易帶出獨立的數字；**單一個 `0` 約定為空集合** → `{ isZero: true, indices: [] }`；其餘依 `min`／`max` 過濾、`topN` 截取，回 `{ isZero, indices }` |
| `makeArrayCoverageValidator({ indices, indexField = 'index', contentFields, maxLengths, onReject })` | 回可直接作 `validate` 之 `(stdout) => Boolean`：非陣列或截斷 → 不合格；任一項任一受限欄位（`maxLengths`）超過上限 → **整體不合格（不剔除該項）**；`indices` 內每個編號須被**涵蓋**（同一編號可回多筆，且 `contentFields` 任一欄位非空才算有內容）；每次不合格以 `onReject(reason)` 回報原因（`非 JSON 陣列或輸出截斷`／`第 N 項之 f 為 L 字，超過上限 M`／`未涵蓋編號 …（缺項或內容為空）`）。`indices` 給了但非陣列拋 `TypeError`（訊息 `makeArrayCoverageValidator 之 indices 須為陣列`；不可靜默改空陣列，否則形同放行）；編號須為數字（字串數字不算涵蓋） |

```alias
let validate = wdi.makeArrayCoverageValidator({
    indices: [1, 2, 3],                  //提示詞給的編號
    contentFields: ['summary'],          //任一非空才算有內容
    maxLengths: { summary: 600 },        //如 Telegram 單則 4,096 字元硬限制(實戰超限 5 次; 某供應商長摘要為規格 2.6~4.4 倍)
    onReject: (reason) => console.log('reject:', reason),
})
let r = await caller.callAI(prompt, { validate })
let ans = wdi.parseIndexList('5,6,15,16,28 Wait, let me reconsider…', { max: 30, topN: 10 })
// => { isZero: false, indices: [ 5, 6, 15, 16, 28 ] }
```

#### 訂閱額度查詢(quota)：`getQuotaClaude`／`getQuotaCodex`／`getQuotaAntigravity`

查詢**本機各 CLI 當前登入帳號**之訂閱額度窗口（5 小時／7 天／模型別 7 天等），三家回傳統一結構。所在目錄 `src/quota/`，深層引入 `w-dispatch-ai/src/quota/getQuotaClaude.mjs` 或由聚合物件取用。

```alias
import wdi from 'w-dispatch-ai'

let r = await wdi.getQuotaClaude('me@example.com') //給email即「比對」本機登入帳號; 給''則不比對直接回報; 給了而非字串(如把設定物件放在第一個引數)回errorType 'params'
console.log(r.ok, r.matched, r.email, r.plan)
r.windows.forEach((w) => console.log(w.key, w.label, w.usedPercent, w.remainingPercent, w.resetAt, w.active, w.severity))
// session 5小時 3 97 2026-... false normal
// weekly_all 7天 13 87 2026-... false normal
// weekly_scoped 7天(Fable) 15 85 2026-... true normal   ← 帶模型別、實際會先觸頂的窗口

let c = await wdi.getQuotaCodex()        // source: 'codex-app-server'(主) 或 'chatgpt-wham-usage-api'(備援)
let a = await wdi.getQuotaAntigravity()  // source: 'agy-print-usage'; windows之scope為群組顯示名(2026-10-16 Pro方案: Gemini Models / Claude and GPT models / Gemini 4 Argon)
```

**email 的真實角色是「比對」不是「查詢」**：三家額度皆綁定本機該 CLI 當前登入之憑證，沒有任何一家提供「給 email 查任意帳號」的公開介面（那會是帳號列舉漏洞）。故 `email` 參數用來核對本機實際登入者——一機多帳號時（實測本機 claude／codex／agy 分屬不同 gmail）不核對就會把甲帳號的額度當成乙的。不符時 `ok:false`、`matched:false`、`errorType:'account'`，但額度資料**仍回傳**（已取得，丟棄只是浪費）。

**確認權杖屬於哪個帳號：`getQuotaClaude` 之 `opt.useProfile`**（預設 `false`；帳本 R-QUOTAOWNER-1）：Claude Code 之憑證檔（`.credentials.json`）與帳號檔（`.claude.json`）是兩個檔，換登入時可能只換到其一；結果之 `email` 預設取自帳號檔，此時即與權杖不屬同一帳號。給 `useProfile: true` 時完全不看帳號檔之 email，改以權杖問帳號端點：

```alias
let r = await wdi.getQuotaClaude('', { useProfile: true })
if (r.email !== '') {
    console.log(r.email) //這份權杖實際所屬之帳號(額度查詢失敗、r.ok為false時亦可能有值)
}
else {
    console.log(r.profileErrorType, r.profileError) //問不到之類別與原因, 不退回帳號檔之email
}
```

| 情形（`useProfile: true`） | `email` | `profileErrorType` | `ok`、`errorType` 與 `windows` |
| --- | --- | --- | --- |
| 問到 | 帳號端點所答者 | `''` | 照舊（只看額度查詢） |
| 問不到：被拒、受限、斷網、逾時、非 JSON 等 | `''` | `auth`／`forbidden`／`ratelimit`／`http`／`parse`／`timeout`／`network`／`toolarge` | 照舊 |
| 有回應但其中沒有 email | `''` | `parse` | 照舊 |
| 沒有權杖可問（不連網） | `''` | 同 `errorType`：`notfound` 或 `unsupported` | `ok: false` |
| 另給了 `email` 參數而問不到 | `''` | 同上列各情形 | `ok: false`、`matched: false`；額度查得到者 `errorType: 'account'`，`windows` 仍回傳 |
| 參數無效 | `''` | 不帶 `profileError`、`profileErrorType` 兩欄 | `ok: false`、`errorType: 'params'` |

兩個端點同時詢問，總耗時仍以一次 `timeoutMs` 為限；`profileFallback` 於此時不起作用。`plan`、`planTier` 不受此選項影響（憑證檔為先，缺漏時取帳號檔）。

**結果結構**：`{ ok, provider, email, matched, plan, planTier, source, windows[], credits, raw, error, errorType, durationMs }`；每個窗口 `{ key, label, windowSeconds, usedPercent, remainingPercent, resetAt(ISO), resetAfterSeconds, scope, active, severity }`。**`label` 是顯示名、`scope` 才是機器可讀之適用範圍**（排程第 1154 項；只補文件，回傳結構不變）：`label` 為人類可讀字串，由 `windowSeconds` 推導之基底（`5小時`、`7天`）加上適用範圍而成，有範圍者為 `基底(範圍)`（例 `7天(Fable)`、`5小時(Gemini Models)`），**已含範圍字樣**；無範圍者只有基底；窗口長度未知時退回範圍或桶名。`label` 只供顯示，**不要由它剖析括號來取範圍，也不當比對或歸類之鍵**；要比對、歸類或排序，用 `scope`（適用範圍原字串：Claude 為模型顯示名與介面名以 `/` 相接、全域窗口為空字串；Codex 為其限額之範圍名；agy 為群組顯示名）配 `windowSeconds` 與 `key`。`severity` 供應商有給即用，未給則由 `usedPercent` 推導（用罄 `exhausted`／其餘 `normal`／`usedPercent` 未知則空字串）；agy 之桶 `disabled: true` 為 `disabled`。**Claude 之窗口另帶 `lockedReason`**（字串；只有頂層舊欄位帶 `locked_reason` 且為字串才取，`limits[]` 端點無此欄、恆為空字串；Codex、agy 之窗口無此欄）。**Claude 之 `usedPercent` 取端點之精確值**（`limits[]` 之 `percent_precise`、頂層舊欄位之 `utilization_precise`，小數一位，例 73.4；`remainingPercent` 由其推得至小數 2 位，例 26.6）：端點之整數百分比為無條件進位（同一回應 `percent` 74 而 `percent_precise` 73.4），精確值非有限之 number（缺漏、字串、`NaN`、`Infinity`、`null`）時才退回整數欄位，此時 `usedPercent` 為進位值、可能高估至多 1 個百分點。**`usedPercent: 100` 或 `severity: 'exhausted'` 只是端點之用量讀數，不等於伺服器已拒絕請求**：確知額度用盡之訊號是推論回應之標頭 `anthropic-ratelimit-unified-status: rejected`（Claude Code 之 `stream-json` 輸出為 `rate_limit_event.rate_limit_info.status`），本函數只讀額度端點、讀不到該訊號（見第 126 條）。

**`key` 是各家原生識別、刻意不統一；跨家比較用 `windowSeconds` 配 `scope`**。統一的是信封（上列欄位）——三家原始欄位確實互異（Claude 給已用 % `utilization`（整數，無條件進位）與 `utilization_precise`（精確值，`limits[]` 則為 `percent`／`percent_precise`）＋ISO `resets_at`；Codex 給 `usedPercent`＋unix 秒 `resetsAt`＋`windowDurationMins`；agy 給**剩餘**比例 `remaining_fraction`＋ISO `reset_time`），全部正規化為 `usedPercent`／`resetAt`／`resetAfterSeconds`／`windowSeconds`。但 `key` 原樣透傳各家自己的窗口識別：

| 供應商 | `key` 值 | 來源 |
| --- | --- | --- |
| Claude | `session`／`weekly_all`／`weekly_scoped` | Anthropic `limits[].kind` 原值（回退舊欄位時為 `five_hour`／`seven_day_opus` 等欄位名） |
| Codex | `primary`／`secondary`；巢狀限額為 `code_review:primary`、`<limitId>:primary` | app-server `rateLimits.primary`／`.secondary` 物件名；巢狀者由套件組唯一鍵 |
| agy | `gemini-5h`／`gemini-weekly`／`3p-5h`／`3p-weekly`／`gemini-argon-wtu-weekly`…（群組與桶隨方案與型錄變動） | agy `buckets[].id` 原值（跨群組不保證唯一，以 `scope`＋`key` 辨識） |

保留原生值可回溯 `raw`，也不必為求一致把 agy 隨方案變動之各群組各桶（2026-10-16 實測 Pro 方案為 3 群組 5 桶）硬壓成固定個數。要「跨家找 5 小時窗口」請用 `windowSeconds === 18000`（7 天為 `604800`）配 `scope`，**不要比對 `key` 字串**。

**agy 之群組與窗口由 agy 依方案決定，不設定數**（2026-10-16 以 agy 1.4.0 實測）：每個有 `id` 之桶產出一個窗口（`key` 為桶 `id` 原值、`scope` 為群組顯示名）；群組可只有單一窗口，本函數**不補造**不存在之窗口；群組數、群組名、窗口種類改動時不需改碼。該日 Pro 方案為三個群組：`Gemini Models`（`gemini-weekly`／`gemini-5h`）、`Claude and GPT models`（`3p-weekly`／`3p-5h`）、`Gemini 4 Argon`（只有 7 天窗口 `gemini-argon-wtu-weekly`，額度與 Gemini 群組分開；Ultra 方案依官方描述計入 Gemini 群組，**未驗證**）。

| 要點 | 說明 |
| --- | --- |
| 不推斷模型與群組之對應 | `/usage` 不載明哪個模型屬哪個群組（群組 `description` 只列人類可讀之家族名，Argon 群組之 `description` 不列任何模型；`/quota` 是 `/usage` 之別名），故窗口一律回出、不過濾；呼叫端自行以 `scope`（群組**顯示名**，可能改名）選取所需群組 |
| 找不到 `scope`＝未知 | 找不到所需 `scope`（方案無此群組，或用罄後被移除——後者**未驗證**，且與前者輸出相同）須視為「未知」，**不是**「有額度」 |
| `description` | 群組與桶之 `description` 不進窗口信封，於 `raw.usage.command.data.groups[].description`／`.buckets[].description` 取得；桶之 `description` 隨用量狀態出現（未動用者無），是狀態散文，不可據以推導資料 |
| 格式漂移 | 回應無 `groups` 陣列、有群組卻無任何群組帶 `buckets` 陣列、或有桶卻一個窗口也讀不出（`groups`／`buckets`／`id` 改名）→ `ok: false`、`errorType: 'parse'`（`withCredits` 已查得之點數仍保留）；`groups: []` 或所有群組 `buckets` 皆空陣列＝agy 未回報任何限額（`ok: true`、`windows: []`；各 `scope` 皆缺席＝未知，不是「無限額」之保證）。**只有部分群組改名者不報錯**，表現為該 `scope` 缺席（無訊號，需自行比對 `raw.usage`） |
| `window` 字串 | 可解析為秒數者（`weekly`／`5h`／`7d`／`168h` 等）推得 `windowSeconds` 與標籤；無法解析者 `windowSeconds` 為 `null`、標籤退回桶 `name` |
| `severity` | 比例無法解讀者為空字串，但 `disabled: true` 之桶仍為 `disabled`（停用優先；`disabled` 之語意未驗證）；其餘依 `usedPercent` 推導（用罄 `exhausted`／其餘 `normal`） |
| 讀數特性 | 未動用窗口（剩餘 100%）之 `resetAt` 為「查詢時刻＋窗口」，隨查詢漂移，不是實際重置時刻；已動用窗口之 `resetAt` 固定；5 小時窗口為滾動，`usedPercent` 可隨時間下降；`usedPercent` 讀數閒置時會在兩個值之間跳動且非單調（2026-10-16 同帳號 50 秒內三次：Gemini 群組 7 天窗口 0.93→0.07→0.93、Argon 3.91→3.39→3.91，幅度可達約 0.5~0.9 個百分點）——勿精算單次耗用，亦勿以單調性做斷言 |
| `active` | agy 恆為 `false`；需要「群組內最先觸頂之窗口」時，取同一 `scope` 內 `remainingPercent` 最小者 |

**預檢食譜**（派工前先查額度，**不內建於套件**）：`/usage` 約 3~4 秒（單次短呼叫 8~20 秒的兩三成），且讀數有抖動、`scope` 缺席＝未知，故預檢不放進 `dispatchAiFallback`；由呼叫端於整輪開始前查一次（或以 TTL 快取），把「`scope` 存在且該窗口 `remainingPercent` 低於門檻」的 agy 條目自 `providers` 剔除，`scope` 缺席者保留條目。條目到 `scope` 之對應由呼叫端持有（本套件不推斷；`severity` 為 `disabled` 之窗口語意未驗證，須自行決定）：

```alias
let q = await wdi.getQuotaAntigravity()
let low = (scope) => q.ok && q.windows.some((w) => w.scope === scope && w.remainingPercent !== null && w.remainingPercent <= 3)
let providers = all.filter((p) => !(p.id === 'agy:gemini-4-hydrogen-high' && low('Gemini Models'))) //群組不在/usage時low為false(視為未知, 不濾除)
```

**errorType（quota 專用詞彙，與轉接器之 errorType 分開）**：`params`／`notfound`（憑證或執行檔不存在或無法執行、未登入）／`unsupported`（API key 或雲端模式無訂閱額度、agy 版本過舊）／`auth`（權杖被拒）／`forbidden`／`ratelimit`（查詢端點自身之 429，非訂閱額度用罄）／`http`／`parse`（回應無法解讀；agy 之 `/usage` 無 `groups` 陣列或有群組卻讀不出窗口亦歸此）／`timeout`／`network`／`toolarge`／`account`（帳號不符）／`exit`／`rpc`。

| 設計要點 | 說明 |
| --- | --- |
| **唯讀憑證，刻意不刷新權杖** | Anthropic 的 refresh token 每次使用即輪替並作廢前一枚；監控程式若自行刷新而不寫回，Claude Code 存檔的權杖立即失效、使用者被迫重登；寫回則與 Claude Code 競爭同一檔。故 401 時的正確指引是「執行一次 claude 讓它自行刷新」，**不需重新登入**（存檔的 refresh token 仍有效，本機實測期限約登入後 30 天，只是要由 Claude Code 去用它）——錯誤訊息已內建此指引 |
| **codex 主路徑走第一方協定** | `codex app-server --stdio` JSON-RPC（認證、刷新、多帳號全由 codex 自理，本套件不碰 token），失敗才退回 chatgpt.com 之內部端點（欄位可能變動，對映邏輯獨立於 `fromCodexUsageHttp` 以便離線 fixture 驗證） |
| **agy 版本閘門** | 1.1.11 之前 `-p "/usage"` 會被當一般 prompt 起一個 agent turn（耗額度、留對話），故先以 `agy --version` 把關，過舊回 `unsupported` 而不冒險執行；另有 num_turns>0 之事後防呆 |
| **機密不入 log** | HTTP 錯誤訊息中之權杖與帳號 ID 一律先遮蔽（`***`；1.0.113 以前為 `[REDACTED]`）再截短；回應本文有 1MB 上限防異常頁撐爆 |
| **可測性／可注入** | `opt.env`（隔離本機環境變數）、`opt.usageUrl`／`opt.profileUrl`（指向假伺服器或企業代理）、`opt.configDir`／`opt.codexHome`（僅 codex 備援路徑用，app-server 主路徑之子進程繼承本進程的 `CODEX_HOME`）／`opt.exe`；額度查詢之預設逾時為 20 秒（`dfQuotaTimeoutMs`，與 agent 推論之 300 秒分開），agy 因啟動較慢預設 60 秒 |
| **需 wsemi ≥ 1.8.85** | codex 主路徑依賴其 `execCliJsonRpc`（stdio JSON-RPC 會話管理） |

**內建CLI條目之防寫機制對照**（內建清單定位為唯讀調用，各家CLI條目皆自帶機械防寫；需要寫入能力時於條目或呼叫時覆寫該欄位即可。api類為純文字生成天然無寫檔能力，不在此列）：

| kind | 條目防寫欄位 | 機制 | 實測依據 |
| --- | --- | --- | --- |
| `opencode` | `config.permission: { edit: 'deny', bash: 'ask' }` | `edit` deny 涵蓋 write/edit/patch；`bash` 用 `ask` 而非 `deny`——`opencode run` 為非互動，`ask` 一律自動拒絕（stderr：`The user rejected permission`）。**不可改成 `bash: 'deny'`**：Zen 免費層閘門以「工具清單含不含 bash」判定是否為 opencode 本體，deny 會被判非 opencode 而回 403 FreeTierError；呼叫端也勿另傳 `--auto`（2026-09-23 實測：帶上即自動核准 bash，模型以 node 寫檔落地） | 2026-09-18 金絲雀實測（寫檔與 shell 建檔皆未落地）；2026-09-23 於 1.18.32 重驗仍自動拒絕 |
| `claude` | `readOnly: true` | 加 `--tools Read,Glob,Grep --strict-mcp-config`。**白名單**：只開放讀檔三工具，並排除所有 MCP 工具。原本的黑名單 `--disallowedTools Write,Edit,NotebookEdit,Bash` **已失效**：Windows 版 Claude Code 另有 `PowerShell` 工具不在黑名單內，模型改用它寫檔；工具清單另含 Workflow、Cron、SendMessage 等及 claude.ai 連接器之 MCP 寫入工具。只用 `--tools` 不夠，MCP 工具須再加 `--strict-mcp-config` 才會排除。代價是沒有 WebFetch／WebSearch，需要時於條目覆寫 `readOnly: false` 並自帶 `--tools`；覆寫條目之其他欄位（含 `extraArgs`）不使防寫消失（第 151 條）。**邊界**：此鎖只管模型可用之工具；資料夾未受信任時 `-p` 仍會執行該專案 `.claude/settings.json` 的 hooks 與 `env`（官方 permissions 文件列為「Used」），在不信任的目錄派工可於條目另加 `--setting-sources user`（2026-09-23 實測可與本鎖及 skip 並用） | 2026-09-23 金絲雀實測（Claude Code 2.1.280：黑名單下 opus-5.5 與 sonnet 皆經 PowerShell 寫檔落地；白名單下工具清單恰為 Glob/Grep/Read、寫檔未落地、讀檔正常） |
| `codex` | `sandbox: 'read-only'` | Codex沙箱唯讀模式 | 2026-08-26 於 Codex 0.149.0 實測可執行唯讀命令；前提是 Windows elevated 沙箱之一次性設定已完成，否則所有命令 `blocked by policy`（診斷見「Options only for dispatchCodex」） |
| `antigravity` | `readOnly: true`＋`skipPermissions: false` | `readOnly: true` 加 `--settings` 內聯 `permissions.deny: ["write_file(*)", "command(*)"]`（本次工作階段限定、不存檔；deny 優先於 ask／allow，任何模式皆擋，**才是真防寫**）；`skipPermissions: false` 保留 agy 權限閘門（不送`--dangerously-skip-permissions`），**只擋工作區外之寫入**（見下段） | 2026-11-24 agy 1.5.12 本機實測：`readOnly: true` 下要求寫入工作區內檔，Hydrogen、Argon、3.8 皆被擋未落地（讀取照常以 Hydrogen 實測）；2026-08-15 canary：`skipPermissions: false` 下寫入被擋且**不卡逾時**（6.4s正常返回）、唯讀工具照常（當時之路徑位置未記，見下段） |

注意agy被權限閘門擋下寫入時回`ok: true`且**stdout為空**（非報錯；agy 1.4.0起`stderr`帶`jetski: no output produced — …`說明，仍須以空輸出判別，說明字樣屬agy實作細節、本套件不依其分流）：工作流層無害（空回覆過不了validate而自動遞補），但直接呼叫`dispatchAntigravity`者須以「空輸出」判別被擋，不能只看`ok`。另提示詞層的`NO_SIDE_EFFECT`前綴是「請求」不是「強制」，機械防寫以上表欄位為準。**`readOnly: true` 之 deny 規則擋下時，agy 回 `ok: true` 且 stdout 為模型之說明文字（非空，內含 `Permission denied for write_file(…). Matches user-configured deny rule.`），不是空輸出**：「以空輸出判別被擋」只適用於 `skipPermissions: false` 之自動拒絕；以 `readOnly` 防寫者，是否被擋以檔案是否落地為準。

**agy「防寫」之邊界（2026-11-13 本機金絲雀，agy 1.5.7，`agy:gemini-4-hydrogen-high`、`agy:gemini-3.8-flash-high`、`agy:gemini-4-argon-high` 各 1 次對照，三者一致）**：`skipPermissions: false` 只擋**工作區外**之寫入（要求寫到工作區外之絕對路徑：`ok: true`、stdout 空、stderr 帶 `write_file` permission「auto-denied」、檔案未落地）；要求寫到**工作區內**（`addDirs: ['.']`＝子進程之 cwd）之檔則**放行而落地**。上表 2026-08-15 之舊金絲雀當時之路徑位置未記，無法判斷是 agy 行為改變或舊測試寫的是工作區外。此邊界之由來：官方〈Agent permissions〉頁載明 `write_file` 與工作區內 shell 指令之預設為「Ask（工作區內自動允許）」。

**真防寫：`readOnly: true`（2026-11-24，agy 1.5.12 本機實測，排程第 445 項）**：`dispatchAntigravity` 新增選項 `readOnly`（預設 `false`，行為同 1.0.110），為 `true` 時加 `--settings '{"permissions":{"deny":["write_file(*)","command(*)"]}}'`（本次工作階段限定、不存檔），**內建 agy 條目（1.0.112 時 5 個；第 104 條新增 Neon、Carbon 後 7 個）皆自帶 `readOnly: true`**。實測（`gemini-4-hydrogen-high` 為主；提示詞皆為固定之無害字句，工作區為本庫 `./tmp/` 夾具；agy 共 13 次呼叫，其中 1 次因 OAuth 刷新網路逾時失敗而無結果）：①無此旗標、`skipPermissions: false`：要求建 `out.txt` **落地**（1.5.12 重測，與 1.5.7 相同）；②帶 deny（`write_file`＋`command`）：被擋、讀取 `a.txt` 首行照常；③**只 deny `write_file`**：模型改用 shell 繞過而**落地**，故 `command(*)` 缺一不可；④經轉接器 `readOnly: true`：Hydrogen、Argon、3.8 要求寫入工作區內檔皆被擋未落地（Hydrogen 另測讀取照常）；⑤`readOnly: true` 併 `skipPermissions: true`：仍被擋（deny 規則不被 always-proceed 取代）；⑥以 OS 層唯讀工作區（ACL 拒絕寫入）亦擋得住（`write_file` 得 `Access is denied`、shell 亦被擋），但需呼叫端管理副本與權限（平台相依），轉接器不提供；⑦`--mode plan` 只於提示詞前加 `/plan` 指令（官方〈Choose an execution mode〉頁），不是防線（本次 1 次樣本被擋是因其要求 `command` 權限而被自動拒絕，非設計）；⑧`--settings` 內聯 `{"agentMode":""}`（default 模式）令 headless 之 `write_file` 被自動拒絕而未落地（1 次樣本，shell 繞過路徑未測），未採用。限制：被擋時回 `ok: true` 與說明文字；`extraArgs` 自帶 `--settings` 時與 `readOnly: true` 並用以 `params` 拒絕；舊版 agy 不認得 `--settings` 時由 agy 自身回旗標錯誤（失敗，不靜默放行）；兩條 deny 規則以外之寫入途徑（使用者自行設定之 MCP 工具、外掛 hook 等）不在此防護內；Claude 兩個 agy 條目（`agy:claude-sonnet-5-5-high`、`agy:claude-opus-5-5-high`）之旗標相同，本輪未實測（其額度群組用量近滿，規則由 agy 權限引擎執行、與模型無關）。**需要寫入者**：直接呼叫 `dispatchAntigravity` 時給 `readOnly: false`（及 `skipPermissions: true`）；內建條目以 `patch` 覆寫 `{ readOnly: false, skipPermissions: true }`。

#### Known design notes:
- `package.json`**刻意不設**`exports`欄位：wsemi與w-*系列皆為自有套件，呼叫端以按需深層引入(`w-dispatch-ai/src/xxx.mjs`)為既定路線；增設exports會封死此路徑，勿加。
- `dispatchAi(kind, prompt, opt)`會把整個`opt`原樣轉傳對應轉接器，該轉接器用不到的鍵（例如輪替條目物件內的`kind`）會被忽略，故「供應商條目物件直接當`opt`」是預期用法；`dispatchAiFallback`之providers條目沿用同一約定。
- `dispatchAiFallback`為單向單輪：全數群組試畢即回傳最後一筆失敗結果與`tried`歷程，不回頭重試已敗的組。跨次執行僅記憶游標，不設金鑰停用清單（理由見上方失敗分流說明）；需跨次跳過特定金鑰時，由呼叫端依`tried`／`onEvent`內之`error`與`stderr`自行決策。要以條目為單位判斷「本次呼叫整組試完仍無成交」者（如健康層據以降序），每收到一次`group-exhausted`事件計一次即可，勿以金鑰數與逐把`next-key`次數重建——事件不帶呼叫識別，並行呼叫跨越一次成交時（游標只在成交時推進，各呼叫起點不同）重建會多計或少計。
- `shouldStop`**只在嘗試邊界檢查，不中止進行中之嘗試**（不殺子進程、不斷開HTTP請求）：進行中嘗試之強制中止需侵入execCli層與各轉接器，屬已知設計取捨——最小版已把斷線後的損失從「整條鏈」縮成「至多再耗當前這一家」；如有實測場景證明不足再議完整版。
- CLI類限流簽章**不進套件**（`opencode`／`codex`／`antigravity`與未給金鑰的`claude`）：各家字樣（stdout或stderr）不同且隨CLI版本漂移，套件維護簽章表等同養一個自己驗證不了的分類器（與否決金鑰停用清單同一理由）。偵測經`coolDetect`依賴注入，由觀察到字樣的呼叫端維護。**例外（2026-10-25 dispatch-run01）**：`claude`帶 API 金鑰時，錯誤是 Anthropic 官方協定的一部分（`stream-json`有`assistant.error`列舉與`api_error_status`，字樣取自 Claude Code 內嵌字串），且誤判代價高（把所有金鑰輪過一遍、或誤判額度用盡），故套件維護**最小**分類（`failureKind`）：結構化欄位優先、字樣其次、命中不到歸`other`（維持既有處置）、「沒額度」須經 REST 交叉確認。這不改變「不維護停用清單」之原則——沒額度之金鑰冷卻只在`cooldownMs>0`時啟用、只降序不移除。訂閱之額度用盡（不是限流）另有內建判定：`claude`（第 139 條）與`codex`（第 142 條）回`errorType: 'quota'`，以各家官方之固定字樣或結構化欄位認定，命中不到者維持`exec`。
- agy之非成功結局多為離開碼0（2026-10-16 agy 1.4.0實測）：自身`--print-timeout`到時（stdout為部分輸出，可能為空；現預設推導令外層先逾時，故僅於呼叫端明給`printTimeout`≤`timeoutMs`時才自然發生；`extraArgs`重帶旗標之last-wins為推論未實跑）與權限閘門擋下（stdout空）皆`ok: true`，僅未知模型為離開碼1（`exec`）；故agy條目建議帶`validate: 'nonempty'`。**額度用盡時agy之輸出與離開碼未驗證**，本套件不內建簽章，由呼叫端自維護`coolDetect`（見上條）；未給`model`時agy預設為Gemini 4 Argon (Medium)。**stdin路徑**（`promptVia`為`'stdin'`或`'auto'`且超過30000字元）改以stream-json之`result`事件判成敗：agy對不認得之輸入事件離開碼為0、stdout只有`init`事件（2026-11-07 agy 1.5.2實測），故無`result`事件一律判失敗。stdin路徑下**權限閘門擋下**與**agy自身`--print-timeout`到時**之事件形狀**未實測**（推測為`result.response`為空或無`result`事件；前者本實作視為成功但`stdout`為空、後者判失敗），agy條目仍建議帶`validate: 'nonempty'`。**`readOnly: true` 擋下時**（deny 規則）agy 回說明文字（stdout 非空），`nonempty` 驗證攔不到，被擋與否以檔案是否落地為準（見「內建 CLI 條目之防寫機制對照」）。
- `dispatchOpencode`之`key`與`provider`須同時給予才會注入金鑰；只給其一（或範例中`.env`缺鍵導致`key`為`undefined`）時不會報錯，而是靜默沿用CLI既有登入狀態。
- 範例中之`process.loadEnvFile`需Node.js >= 20.12，僅範例使用，套件本身無此限制。
- `config`以`OPENCODE_CONFIG_CONTENT`注入後，與使用者既有`opencode.jsonc`為覆蓋或合併關係未經實測確認；建議`config`內含該次調用所需之完整provider定義，不依賴與既有設定檔之合併行為。

## 用法

下例以本機之示範端點展示金鑰遞補,不需CLI與外部服務;實際使用時`baseURL`、`model`、`keys`改為服務商之值,CLI類(`claude`等)另需安裝該CLI,並依其要求登入或給金鑰.

```alias
import http from 'http'
import wdi from 'w-dispatch-ai'

//示範用之本機OpenAI相容端點: 金鑰'sk-ok'回200, 其餘回401
let srv = http.createServer((req, res) => {
    let ok = req.headers.authorization === 'Bearer sk-ok'
    res.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(ok ? { choices: [{ message: { content: '完成' }, finish_reason: 'stop' }] } : { error: 'invalid key' }))
})
await new Promise((resolve) => srv.listen(8080, '127.0.0.1', resolve))

//第1把金鑰無效時自動換下一把; 本函數不會reject, 以ok與error判斷成敗
let r = await wdi.dispatchAiFallback('請只回覆兩個字：完成', {
    providers: [
        { id: 'local:demo', kind: 'api-openai-compat', baseURL: 'http://127.0.0.1:8080/v1', model: 'demo', keys: ['sk-bad', 'sk-ok'] },
    ],
})
console.log(r.ok, r.providerId, r.keyIndex, r.stdout)
// => true local:demo 1 完成
console.log(r.tried.map((x) => `${x.keyId}:${x.outcome}`).join(', '))
// => local:demo#0:next-key, local:demo#1:ok

srv.close()
```

### 遞補層規則之純函數(使用端自行選鑰、查用量時用,與遞補層同一份實作)

```alias
import wdi from 'w-dispatch-ai'

//多把Go金鑰之嘗試順序(同goKeyOrder 'monthlyReset'): 月額度重置較近者先; 查不到重置時刻者(null、缺漏、無法解析)排後, 並列維持給定順序
//輸入由各把金鑰之opencodeGoUsage結果組成: results.map((r) => ({ monthlyResetsAt: r.usage?.monthly?.resetsAt })) (查詢失敗者無usage, 排後)
console.log(wdi.orderGoKeys([{ monthlyResetsAt: '2027-01-03T00:00:00.000Z' }, { monthlyResetsAt: '2026-12-21T00:00:00.000Z' }, null]))
// => [ 1, 0, 2 ]

//agy之model對到/usage之群組候選(同quotaGate之視窗判定); 對不到回null(代表全部視窗皆適用)
console.log(wdi.agyGroupsOf('gemini-4-argon-high'), wdi.agyGroupsOf('claude-opus-5-5-high'), wdi.agyGroupsOf('x'))
// => [ 'Gemini 4 Argon', 'Gemini Models' ] [ 'Claude and GPT models' ] null

//*_KEYS變數值之拆法(同resolveProviders): 逗號分隔, 分號視同逗號(opt.splitSemicolon: false則保留)
console.log(wdi.splitKeys('sk-a; sk-b,,'))
// => { keys: [ 'sk-a', 'sk-b' ], hasSemicolon: true }
```

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-dispatch-ai/global.html).
