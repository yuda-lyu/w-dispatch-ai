import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import keys from 'lodash-es/keys.js'
import providers from '../src/providers.mjs'
import adapters from '../src/adapters.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


describe('providers', function() {

    cliGuard()

    it('預設匯出為非空條目陣列', function() {
        let r = [Array.isArray(providers), providers.length > 0]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('各條目皆有非空字串之id、model、kind', function() {
        let r = providers.map((p) => [typeof p.id === 'string' && p.id !== '', typeof p.model === 'string' && p.model !== '', typeof p.kind === 'string' && p.kind !== ''])
        let rr = providers.map(() => [true, true, true])
        assert.strict.deepEqual(r, rr)
    })

    it('各條目之kind皆為有效供應商種類', function() {
        let ks = keys(adapters)
        let r = providers.map((p) => [p.id, ks.includes(p.kind)])
        let rr = providers.map((p) => [p.id, true])
        assert.strict.deepEqual(r, rr)
    })

    it('id不重複且皆符合「路徑:模型」命名(含冒號)', function() {
        let ids = providers.map((p) => p.id)
        let r = [new Set(ids).size === ids.length, ids.every((id) => id.includes(':'))]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('api-openai-compat條目皆有baseURL', function() {
        let apis = providers.filter((p) => p.kind === 'api-openai-compat')
        let r = [apis.length > 0, apis.every((p) => typeof p.baseURL === 'string' && p.baseURL.startsWith('http'))]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('opencode條目皆有provider(金鑰注入所需之配對)', function() {
        let ocs = providers.filter((p) => p.kind === 'opencode')
        let r = [ocs.length > 0, ocs.every((p) => typeof p.provider === 'string' && p.provider !== '')]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('envVar命名皆為大寫底線格式, 訂閱登入態條目(claude/codex, 不含以Anthropic API金鑰計費之claude-api:條目)無envVar', function() {
        let withVar = providers.filter((p) => p.envVar !== undefined)
        let subs = providers.filter((p) => ['claude', 'codex'].includes(p.kind) && !p.id.startsWith('claude-api:'))
        let r = [
            withVar.every((p) => /^[A-Z][A-Z0-9_]*$/.test(p.envVar)),
            subs.every((p) => p.envVar === undefined),
        ]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('opencode條目不帶envVar者必設useStoredAuth:false(否則會沿用本機auth.json, 結果隨執行機器之登入帳號而異)', function() {
        //現行清單可能無此類條目(2026-09-18移除union-alpha後即無), 此時本檢核為空集合而自動通過, 規則仍對日後新增者生效
        let noKey = providers.filter((p) => p.kind === 'opencode' && p.envVar === undefined)
        let r = noKey.map((p) => [p.id, p.useStoredAuth])
        let rr = noKey.map((p) => [p.id, false])
        assert.strict.deepEqual(r, rr)
    })

    it('決策型條目(api-typesafe-systemone)不位於清單末端, 免得全取遞補全敗時以「questions必填」掩蓋真正錯誤', function() {
        let idx = providers.map((p, i) => p.kind === 'api-typesafe-systemone' ? i : -1).filter((i) => i >= 0)
        let r = [idx.length > 0, idx.every((i) => i < providers.length - 1)]
        let rr = [true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('Anthropic API金鑰條目: claude-api:(CLI, 要工具)與anthropic:(REST, 純文字)各opus-5.6/sonnet-5.6/haiku-5.5/fable-5.2, 全用完整模型ID、envVar為ANTHROPIC_KEYS(不得用ANTHROPIC_API_KEY)', function() {
        //規格: README「Claude以API金鑰計費」——.env變數名ANTHROPIC_KEYS; 不得以ANTHROPIC_API_KEY當envVar, 以免使用端誤載入process.env而令Claude Code全面改用API計費
        let models = { 'opus-5.6': 'claude-opus-5-6', 'sonnet-5.6': 'claude-sonnet-5-6', 'haiku-5.5': 'claude-haiku-5-5', 'fable-5.2': 'claude-fable-5-2' }
        let cli = providers.filter((p) => p.id.startsWith('claude-api:'))
        let rest = providers.filter((p) => p.id.startsWith('anthropic:'))
        let r = [
            cli.map((p) => [p.id, p.kind, p.model, p.envVar]),
            rest.map((p) => [p.id, p.kind, p.model, p.envVar]),
            providers.filter((p) => /ANTHROPIC/.test(p.envVar || '')).every((p) => p.envVar === 'ANTHROPIC_KEYS'),
            providers.some((p) => p.envVar === 'ANTHROPIC_API_KEY'),
        ]
        let rr = [
            Object.keys(models).map((k) => [`claude-api:${k}`, 'claude', models[k], 'ANTHROPIC_KEYS']),
            Object.keys(models).map((k) => [`anthropic:${k}`, 'api-anthropic', models[k], 'ANTHROPIC_KEYS']),
            true,
            false,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('Anthropic API金鑰條目為計費條目: 八條集中於清單末端(先claude-api:後anthropic:), 全取遞補時最後才耗用API額度, 不先於訂閱與免費條目', function() {
        let n = providers.length
        let tail = providers.slice(n - 8).map((p) => p.id)
        let r = [tail, providers.slice(0, n - 8).some((p) => p.envVar === 'ANTHROPIC_KEYS')]
        let rr = [
            ['claude-api:opus-5.6', 'claude-api:sonnet-5.6', 'claude-api:haiku-5.5', 'claude-api:fable-5.2', 'anthropic:opus-5.6', 'anthropic:sonnet-5.6', 'anthropic:haiku-5.5', 'anthropic:fable-5.2'],
            false,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('條目不自帶timeoutMs(由上層依任務型態統一給定)', function() {
        let r = providers.every((p) => p.timeoutMs === undefined)
        let rr = true
        assert.strict.deepEqual(r, rr)
    })

    it('CLI條目皆自帶機械防寫(內建清單定位為唯讀調用, 新增CLI條目時必附防寫欄位)', function() {
        //各kind之防寫機制不同(對照表見README); 曾因agy條目獨漏防寫,
        //照內建清單原樣使用時canary實測要求建檔會真的落地(2026-08-15使用端回報+本機復測)
        let hasLock = (p) => {
            if (p.kind === 'opencode') {
                //edit deny擋write/edit/patch; bash為ask而非deny——deny會把bash自工具清單移除, 觸發Zen免費層
                //「非opencode」閘門(2026-09-18實測403 FreeTierError); 非互動run下ask自動拒絕, 金絲雀實測未落地
                let perm = p.config && p.config.permission
                return !!perm && perm.edit === 'deny' && perm.bash === 'ask'
            }
            if (p.kind === 'claude') {
                //白名單: 僅開放讀檔三工具且排除MCP; 黑名單(--disallowedTools)於2026-09-23實測已被
                //Windows之PowerShell工具繞過而寫檔落地, 故不接受僅有黑名單之條目
                let a = Array.isArray(p.extraArgs) ? p.extraArgs : []
                let i = a.indexOf('--tools')
                let allow = i >= 0 ? String(a[i + 1] || '').split(',').map((s) => s.trim()).sort().join(',') : ''
                return allow === 'Glob,Grep,Read' && a.includes('--strict-mcp-config')
            }
            if (p.kind === 'codex') {
                return p.sandbox === 'read-only'
            }
            if (p.kind === 'antigravity') {
                return p.skipPermissions === false //保留agy權限閘門
            }
            return true //api類純文字生成天然無寫檔能力
        }
        let r = providers.map((p) => [p.id, hasLock(p)])
        let rr = providers.map((p) => [p.id, true])
        assert.strict.deepEqual(r, rr)
    })

    it('思考強度一律high: claude、codex、antigravity條目必明給; opencode之--variant與REST之reasoning_effort帶則須為high(無任何例外: 原唯一例外為型錄無high檔之ocgo:qwen3.8-flash取xhigh, 該條已於2026-12-13 dai1139c移除), REST不得關閉思考', function() {
        //未明給時claude回退-p預設(2026-09-30實測medium)、codex回退執行機之config.toml, 結果隨安裝機而異;
        //opencode之variant與REST之reasoning_effort僅部分模型有(見providers.mjs之EFFORT常數), 故只檢「帶則為high」
        let flagValues = (a, flag) => {
            let arr = Array.isArray(a) ? a : []
            let vs = []
            for (let i = 0; i < arr.length - 1; i++) {
                if (arr[i] === flag) {
                    vs.push(arr[i + 1])
                }
            }
            return vs
        }
        let isHigh = (p) => {
            if (p.kind === 'claude') {
                let vs = flagValues(p.extraArgs, '--effort')
                return vs.length === 1 && vs[0] === 'high'
            }
            if (p.kind === 'codex') {
                let vs = flagValues(p.extraArgs, '--config').filter((s) => /^model_reasoning_effort\s*=/.test(s))
                return vs.length === 1 && vs[0] === 'model_reasoning_effort="high"'
            }
            if (p.kind === 'antigravity') {
                return /-high$/.test(p.model) || p.effort === 'high' //檔位以slug或effort表示
            }
            if (p.kind === 'opencode') {
                //2026-12-13 dai1139c: 原唯一例外(2026-11-03 da65, Gitea #65: Go型錄之qwen3.8-flash檔位僅low/medium/xhigh、無high, 取xhigh)隨該條移除而取消;
                //現全部opencode條目之--variant皆須為high(不得再放寬為「任何xhigh」; 日後若再有無high檔之模型, 須逐條列例外並待使用者裁示)
                return flagValues(p.extraArgs, '--variant').every((v) => v === 'high')
            }
            if (p.kind === 'api-anthropic') {
                //Messages API之effort以output_config.effort表示(未給時Opus 5.6/Sonnet 5.6/Haiku 5.5之API預設皆為medium), 條目必明給high; 不得以thinking關閉
                let th = p.body && p.body.thinking
                return p.effort === 'high' && !(th && th.type === 'disabled')
            }
            let body = p.body || {}
            let thinkingOff = !!body.chat_template_kwargs && body.chat_template_kwargs.enable_thinking === false
            return (body.reasoning_effort === undefined || body.reasoning_effort === 'high') && !thinkingOff
        }
        let r = providers.map((p) => [p.id, isHigh(p)])
        let rr = providers.map((p) => [p.id, true])
        assert.strict.deepEqual(r, rr)
    })

})
