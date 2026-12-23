# 規則帳本:dispatchClaude 之機械防寫與思考強度(R-CLAUDE-LOCK-1)

本檔自 2026-12-24 起單列;索引見 `sgud/rule/rulebook.md`.agy 之同名選項 `readOnly` 見 `rulebook_agyreadonly.md` R-AGY-5.

## R-CLAUDE-LOCK-1 防寫與強度是獨立欄位,不放在 `extraArgs`

1. **規則**:
   - `opt.readOnly`(預設 `false`):`true` 加 `--tools Read,Glob,Grep --strict-mcp-config`,與 `skipPermissions` 正交;未給或 `false` 時引數與加入本選項前相同(中間層不因安全性改預設).
   - `opt.effort`(預設不帶旗標):`low`、`medium`、`high`、`xhigh`、`max`,對應 `--effort`;允許集合與 `dispatchApiAnthropic` 共用 `ANTHROPIC_EFFORTS`.
   - 兩者給了而無效:以 `params` 回報、`attempts` 0、不起子行程(R-SAFEOPT-1).
   - 引數之順序:`-p`、`--dangerously-skip-permissions`、`--model`、防寫旗標、`--effort`、`extraArgs`.
2. **與 `extraArgs` 之衝突**:`readOnly: true` 而 `extraArgs` 含衝突清單之任一旗標,或給了 `effort` 而 `extraArgs` 含 `--effort`,以 `params` 拒絕(不分單雙橫線與 `=值`;大小寫須相符).訊息為固定文字,不回顯輸入.不依賴 CLI 對重複旗標之處置(未實測).
3. **衝突清單**(單一來源 `src/claudeArgs.mjs` 之 `READ_ONLY_CONFLICT_FLAGS`;判準:改變可用工具集合、MCP 來源,或略過權限檢查者):`tools`、`allowedTools`、`allowed-tools`、`mcp-config`、`strict-mcp-config`、`dangerously-skip-permissions`、`allow-dangerously-skip-permissions`.
   **刻意不列**(不改變工具白名單,可與本鎖並用):`--disallowedTools`、`--permission-mode`、`--permission-prompts`、`--restricted`、`--setting-sources`、`--settings`、`--add-dir`、`--output-format`.其中 `--permission-mode bypassPermissions` 與 `skipPermissions: true` 等效(略過權限詢問),不擋:白名單仍只有讀檔三工具,不因此能寫檔.
4. **內建條目**:`claude:` 四條與 `claude-api:` 四條皆為 `readOnly: true`、`effort: 'high'`、`extraArgs: []`.實際組出之引數與改為欄位前逐位相同.`extraArgs: []` 不可省:條目沒有這一鍵時,呼叫層共用之 `extraArgs` 會流入內建條目.
5. **合併不使鎖消失**:選項物件之合併一律經 `src/ownObj.mjs` 之 `mergeOwn`,載有防寫設定之鍵(`LOCK_KEYS`:claude 與 agy 之 `readOnly`、codex 之 `sandbox`、opencode 之 `config`)之 `null` 同 `undefined`,保留前者之值;要解除須明給值(`readOnly: false`、`sandbox: 'workspace-write'`、`config: ''`).適用於 `patch`、`extraProviders` 之同 id 覆寫、遞補層之共用設定與條目、工作流各層.新增一家 CLI 而其防寫欄位為新鍵名者,須加入 `LOCK_KEYS`.
6. **同源判定**:轉接器與遞補層之 `checkSafeOpts('claude', …)` 皆用 `checkClaudeArgs`;遞補層於發 `try` 事件之前即判.
7. **站點全集與盤點指令**:
   - `Grep "checkClaudeArgs\(" src`(排除 `claudeArgs.mjs`)→ 2 站(`dispatchClaude`、`readSafeOpt.checkSafeOpts`).
   - `Grep "LOCK_KEYS" src` → 判定只在 `ownObj.mjs`(其餘為註解);`Grep "mergeOwn\(" src` 為合併之各站.新增「覆寫疊上條目」之處須同用,不以展開語法合併.
   - `Grep "findFlagArg\(" src`(排除 `findFlagArg.mjs`)→ 4 站(`claudeArgs` 2、`dispatchAntigravity` 2).找旗標名一律用此函數,不另寫正則.
   - `Grep "^\s+readOnly: true" src/providers.mjs` → 14 筆(agy 6、claude 4、claude-api 4).
8. **判準**:已套＝上列皆合.未套＝任一 `kind: 'claude'` 內建條目缺 `readOnly: true` 或 `effort`、把防寫或強度旗標放回 `extraArgs`、無效值退回預設、以展開語法或 `Object.assign` 合併選項物件(`null` 會蓋掉防寫).刻意不套＝直接呼叫 `dispatchClaude` 之預設不開防寫.
9. **對應測試**:`test/unit-dispatchClaudeReadOnly.test.mjs`(假執行檔印回引數:旗標與順序、無效值、衝突清單各寫法、近似旗標不誤拒、內建八條引數、各種覆寫、四家內建條目之防寫欄位給 `null`、遞補層);`test/unit-ownObj.test.mjs`(`LOCK_KEYS` 三鍵);`test/unit-providers.test.mjs`(全部條目之防寫與強度);`test/unit-providersClaude56.test.mjs`(還原為舊寫法後雜湊與改名前相同).
10. **已知限制**:
    - 此鎖只管模型可用之工具;資料夾未受信任時,`-p` 仍會執行該專案 `.claude/settings.json` 之 hooks 與 `env`(可另於 `extraArgs` 加 `--setting-sources user`).
    - 衝突清單只認旗標名;CLI 日後新增之放寬工具範圍旗標須補入清單.
