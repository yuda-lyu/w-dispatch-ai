import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import dispatchClaude from '../src/dispatchClaude.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import providers from '../src/providers.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import resolveCatalogue from '../src/resolveCatalogue.mjs'
import { READ_ONLY_CONFLICT_FLAGS } from '../src/claudeArgs.mjs'
import { checkSafeOpts } from '../src/readSafeOpt.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-dispatchClaudeReadOnly.test.mjs — dispatchClaude之readOnly(機械防寫)與effort(思考強度), 及內建claude／claude-api條目改用此二欄位(2026-12-24)
//
// 規格來源: 帳本R-CLAUDE-LOCK-1(sgud/rule/rulebook_claudelock.md):
//   L1 readOnly:true加`--tools Read,Glob,Grep --strict-mcp-config`, 與skipPermissions正交; 未給或false時引數與改前逐位相同;
//   L2 effort為low、medium、high、xhigh、max之一, 對應`--effort`; 未給(undefined、null、'')不帶旗標;
//   L3 兩者給了而無效: params、attempts 0、不起子行程, 訊息為固定文字;
//   L4 extraArgs含衝突旗標(不分單雙橫線與`=值`)與readOnly:true或effort並用: params、不起子行程, 訊息不回顯輸入; 不衝突之旗標照舊轉傳;
//   L5 內建八條改用欄位後, 實際組出之引數與改前逐位相同; 呼叫層共用之extraArgs不流入;
//   L6 覆寫(patch、extraProviders之同id覆寫)之其他欄位、readOnly給null皆不使鎖消失; 只有明給readOnly:false才解除;
//   L7 遞補層以同源判定先擋, 不發try事件.
// 一律以假執行檔(把引數印回)驗, 不起真的claude。


//LOCK／EFFORT, 期望之旗標(逐位)
let LOCK = ['--tools', 'Read,Glob,Grep', '--strict-mcp-config']
let EFFORT = ['--effort', 'high']
let SKIP = '--dangerously-skip-permissions'

//八條內建條目與其型號
let ENTRIES = {
    'claude:sonnet': 'sonnet',
    'claude:opus-5.6': 'claude-opus-5-6',
    'claude:haiku-5.5': 'claude-haiku-5-5',
    'claude:fable-5.2': 'claude-fable-5-2',
    'claude-api:opus-5.6': 'claude-opus-5-6',
    'claude-api:sonnet-5.6': 'claude-sonnet-5-6',
    'claude-api:haiku-5.5': 'claude-haiku-5-5',
    'claude-api:fable-5.2': 'claude-fable-5-2',
}
let IDS = Object.keys(ENTRIES)
let KEY = 'sk-ant-api03-READONLY-TEST-0000'
let env = { ANTHROPIC_KEYS: KEY }


describe('dispatchClaude: readOnly與effort(帳本R-CLAUDE-LOCK-1)', function() {

    cliGuard()

    let fake = null
    let fpReport = ''

    before(function() {
        fake = createFakeCli(`fake-claude-readonly-${process.pid}`)
        fpReport = path.join(fake.fd, 'last-report.json')
    })

    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    beforeEach(function() {
        fs.rmSync(fpReport, { force: true })
    })

    //spawned, 自上次清除後假執行檔有無被起過
    let spawned = () => fs.existsSync(fpReport)

    //argsOf, 派工一次並取子行程實際收到之引數
    let argsOf = async (opt) => {
        fs.rmSync(fpReport, { force: true })
        let t = await dispatchClaude('abc', { exe: fake.exe, timeoutMs: 60000, ...opt })
        assert.equal(t.ok, true, t.error)
        return fake.lastReport().args
    }

    //rejectOf, 派工一次並取[是否成功, 錯誤類別, 嘗試次數, 有無起子行程, 訊息]
    let rejectOf = async (opt) => {
        fs.rmSync(fpReport, { force: true })
        let t = await dispatchClaude('abc', { exe: fake.exe, timeoutMs: 60000, ...opt })
        return [t.ok, t.errorType, t.attempts, spawned(), t.error]
    }

    //viaFallback, 經遞補層派一個條目, 回傳結果、try事件數與子行程實收之引數(未起者為null)
    let viaFallback = async (entry, opt = {}) => {
        fs.rmSync(fpReport, { force: true })
        let tries = 0
        let r = await dispatchAiFallback('abc', {
            timeoutMs: 60000,
            ...opt,
            providers: [entry],
            onEvent: (ev) => {
                tries += ev.type === 'try' ? 1 : 0
            },
        })
        return { r, tries, args: fake.lastReport()?.args ?? null }
    }

    it('L1 readOnly:true加--tools Read,Glob,Grep與--strict-mcp-config(在--model之後、extraArgs之前), 與skipPermissions正交', async function() {
        let r = [
            await argsOf({ readOnly: true }),
            await argsOf({ readOnly: true, skipPermissions: false }),
            await argsOf({ readOnly: true, model: 'sonnet', extraArgs: ['--output-format', 'json'] }),
        ]
        assert.deepEqual(r, [
            ['-p', SKIP, ...LOCK],
            ['-p', ...LOCK],
            ['-p', SKIP, '--model', 'sonnet', ...LOCK, '--output-format', 'json'],
        ])
    })

    it('L1 未給(undefined、null)與false時不帶防寫旗標, 引數與改前逐位相同', async function() {
        let r = []
        for (let v of [undefined, null, false]) {
            r.push(await argsOf({ readOnly: v, model: 'sonnet', extraArgs: ['--verbose'] }))
        }
        r.push(await argsOf({ model: 'sonnet', extraArgs: ['--verbose'] }))
        let base = ['-p', SKIP, '--model', 'sonnet', '--verbose']
        assert.deepEqual(r, [base, base, base, base])
    })

    it('L2 effort五個可選值各對應--effort <值>(在防寫旗標之後); 未給(undefined、null、空字串)不帶旗標', async function() {
        let r = []
        for (let v of ['low', 'medium', 'high', 'xhigh', 'max', undefined, null, '']) {
            r.push(await argsOf({ effort: v }))
        }
        assert.deepEqual(r, [
            ...['low', 'medium', 'high', 'xhigh', 'max'].map((v) => ['-p', SKIP, '--effort', v]),
            ...[0, 1, 2].map(() => ['-p', SKIP]),
        ])
        assert.deepEqual(await argsOf({ readOnly: true, effort: 'max', model: 'm' }), ['-p', SKIP, '--model', 'm', ...LOCK, '--effort', 'max'])
    })

    it('L3 readOnly給了而非布林: params、attempts 0、不起子行程, 固定訊息(不退回false而放寬)', async function() {
        let r = []
        for (let v of ['true', 'false', 0, 1, '', {}, [], Object(true), () => true]) {
            r.push(await rejectOf({ readOnly: v }))
        }
        assert.deepEqual(r, r.map(() => [false, 'params', 0, false, 'invalid opt.readOnly: must be a boolean']))
        assert.equal(r.length, 9)
    })

    it('L3 effort給了而不在可選值內(含大小寫不同、數字、物件、原型鏈上之名稱): params、attempts 0、不起子行程, 固定訊息', async function() {
        let r = []
        for (let v of ['ultra', 'HIGH', ' high', 5, {}, ['high'], true, 'constructor']) {
            r.push(await rejectOf({ effort: v }))
        }
        let msg = 'invalid opt.effort: must be one of \'low\', \'medium\', \'high\', \'xhigh\', \'max\''
        assert.deepEqual(r, r.map(() => [false, 'params', 0, false, msg]))
        assert.equal(r.length, 8)
    })

    it('L4 readOnly:true時extraArgs含任一衝突旗標(雙橫線、單橫線、=值)即拒絕、不起子行程, 訊息固定且不回顯輸入', async function() {
        assert.deepEqual(READ_ONLY_CONFLICT_FLAGS, ['tools', 'allowedTools', 'allowed-tools', 'mcp-config', 'strict-mcp-config', 'dangerously-skip-permissions', 'allow-dangerously-skip-permissions'])
        let msg = 'extraArgs contains a flag that conflicts with readOnly (one of --tools, --allowedTools, --allowed-tools, --mcp-config, --strict-mcp-config, --dangerously-skip-permissions, --allow-dangerously-skip-permissions); remove it, or set readOnly to false and pass your own restrictions'
        let r = []
        for (let k of READ_ONLY_CONFLICT_FLAGS) {
            for (let ex of [[`--${k}`, 'zz-secret'], [`--${k}=zz-secret`], [`-${k}`], ['--verbose', `--${k}`]]) {
                r.push(await rejectOf({ readOnly: true, extraArgs: ex }))
            }
        }
        assert.deepEqual(r, r.map(() => [false, 'params', 0, false, msg]))
        assert.equal(r.length, 28)
    })

    it('L4 readOnly未開時, 上列旗標照舊原樣轉傳(呼叫端自帶限制之既有寫法不受影響)', async function() {
        for (let v of [undefined, false]) {
            assert.deepEqual(
                await argsOf({ readOnly: v, extraArgs: ['--tools', 'Read', '--strict-mcp-config', '--allowedTools=Read'] }),
                ['-p', SKIP, '--tools', 'Read', '--strict-mcp-config', '--allowedTools=Read'],
            )
        }
    })

    it('L4 不衝突之旗標與近似名稱不誤拒: --disallowedTools、--setting-sources、--permission-mode、--output-format、旗標之值與含空白之文字', async function() {
        let ex = ['--disallowedTools', 'Glob', '--setting-sources', 'user', '--permission-mode', 'plan', '--output-format', 'json', '--append-system-prompt', 'tools', '--append-system-prompt', '--tools are limited', '--tools-x']
        assert.deepEqual(await argsOf({ readOnly: true, effort: 'low', extraArgs: ex }), ['-p', SKIP, ...LOCK, '--effort', 'low', ...ex])
    })

    it('L4 effort與extraArgs之--effort並用即拒絕(雙橫線、單橫線、=值)、不起子行程; effort未給或空字串時extraArgs之--effort照舊轉傳', async function() {
        let r = []
        for (let ex of [['--effort', 'max'], ['--effort=max'], ['-effort', 'max']]) {
            r.push(await rejectOf({ effort: 'high', extraArgs: ex }))
        }
        let msg = 'extraArgs contains --effort, which conflicts with the effort option; use only one of them'
        assert.deepEqual(r, [0, 1, 2].map(() => [false, 'params', 0, false, msg]))
        for (let v of [undefined, null, '']) {
            assert.deepEqual(await argsOf({ effort: v, readOnly: true, extraArgs: ['--effort', 'max'] }), ['-p', SKIP, ...LOCK, '--effort', 'max'])
        }
    })

    it('L5 內建八條: 欄位為readOnly:true、effort:high、extraArgs空陣列; 經遞補層實際組出之引數與改前逐位相同', async function() {
        let list = resolveProviders(providers, { env, exes: { claude: fake.exe }, pick: IDS }).providers
        assert.deepEqual(list.map((p) => [p.id, p.kind, p.model, p.readOnly, p.effort, p.extraArgs]), IDS.map((id) => [id, 'claude', ENTRIES[id], true, 'high', []]))
        assert.deepEqual(providers.filter((p) => p.kind === 'claude').map((p) => p.id), IDS)
        let r = []
        for (let p of list) {
            let { r: t, args } = await viaFallback(p)
            r.push([p.id, t.ok, args])
        }
        assert.deepEqual(r, IDS.map((id) => [id, true, ['-p', SKIP, '--model', ENTRIES[id], ...LOCK, ...EFFORT]]))
    })

    it('L5 呼叫層共用之extraArgs不流入內建條目(改前即因條目自帶extraArgs而不流入), 含--effort者亦不致衝突', async function() {
        let list = resolveProviders(providers, { env, exes: { claude: fake.exe }, pick: ['claude:sonnet', 'claude-api:haiku-5.5'] }).providers
        for (let p of list) {
            let { r, args } = await viaFallback(p, { extraArgs: ['--verbose', '--effort', 'max'] })
            assert.deepEqual([r.ok, args], [true, ['-p', SKIP, '--model', ENTRIES[p.id], ...LOCK, ...EFFORT]])
        }
    })

    it('L5 呼叫層共用之readOnly、effort: 對未自帶之claude條目生效; 內建條目自帶兩欄而不受影響(共用readOnly:false亦不解除)', async function() {
        let bare = await viaFallback({ id: 'claude:x', kind: 'claude', exe: fake.exe, model: 'm' }, { readOnly: true, effort: 'low' })
        assert.deepEqual(bare.args, ['-p', SKIP, '--model', 'm', ...LOCK, '--effort', 'low'])
        let p = resolveProviders(providers, { env, exes: { claude: fake.exe }, pick: ['claude:sonnet'] }).providers[0]
        let own = await viaFallback(p, { readOnly: false, effort: 'low' })
        assert.deepEqual(own.args, ['-p', SKIP, '--model', 'sonnet', ...LOCK, ...EFFORT])
    })

    it('L6 patch之其他覆寫不使鎖消失: timeoutMs、skipPermissions、extraArgs(整組覆寫、空陣列、null)、readOnly給null或undefined、effort覆寫(resolveProviders與resolveCatalogue)', async function() {
        let id = 'claude:opus-5.6'
        let m = ['--model', ENTRIES[id]]
        let cases = [
            [{ timeoutMs: 50000 }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT]],
            [{ skipPermissions: false }, ['-p', ...m, ...LOCK, ...EFFORT]],
            [{ extraArgs: ['--output-format', 'json'] }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT, '--output-format', 'json']],
            [{ extraArgs: [] }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT]],
            [{ extraArgs: null }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT]],
            [{ readOnly: null }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT]],
            [{ readOnly: undefined }, ['-p', SKIP, ...m, ...LOCK, ...EFFORT]],
            [{ effort: 'max' }, ['-p', SKIP, ...m, ...LOCK, '--effort', 'max']],
        ]
        for (let [over, want] of cases) {
            let patch = { [id]: { ...over, exe: fake.exe } }
            for (let p of [
                resolveProviders(providers, { env, pick: [id], patch }).providers[0],
                resolveCatalogue({ env, pick: [id], patch }).resolved.providers[0],
                resolveCatalogue({ env, pick: [id], extraProviders: [{ id, ...patch[id] }] }).resolved.providers[0],
            ]) {
                let { r, args } = await viaFallback(p)
                assert.deepEqual([Object.keys(over), r.ok, args], [Object.keys(over), true, want])
            }
        }
    })

    it('L6 只有明給readOnly:false才解除防寫, 強度仍在; 其後可自帶限制旗標', async function() {
        let id = 'claude:sonnet'
        let r = []
        for (let over of [{ readOnly: false }, { readOnly: false, extraArgs: ['--tools', 'Read,WebFetch'] }]) {
            let p = resolveProviders(providers, { env, pick: [id], patch: { [id]: { ...over, exe: fake.exe } } }).providers[0]
            r.push((await viaFallback(p)).args)
        }
        assert.deepEqual(r, [
            ['-p', SKIP, '--model', 'sonnet', ...EFFORT],
            ['-p', SKIP, '--model', 'sonnet', ...EFFORT, '--tools', 'Read,WebFetch'],
        ])
    })

    it('L6 各家內建條目之防寫欄位(readOnly、sandbox、config)以patch或同id覆寫給null時皆保留原值; 明給其他值才解除', function() {
        let kinds = { claude: ['readOnly', false], antigravity: ['readOnly', false], codex: ['sandbox', 'workspace-write'], opencode: ['config', ''] }
        for (let [kind, [key, off]] of Object.entries(kinds)) {
            let list = providers.filter((p) => p.kind === kind && p[key] !== undefined && p.envVar === undefined)
            assert.equal(list.length > 0, true, kind)
            for (let p of list) {
                let got = [null, off].flatMap((v) => [
                    resolveProviders([p], { env, patch: { [p.id]: { [key]: v } } }).providers[0][key],
                    resolveCatalogue({ env, catalogue: [p], extraProviders: [{ id: p.id, [key]: v }] }).resolved.providers[0][key],
                ])
                assert.deepEqual([p.id, ...got], [p.id, p[key], p[key], off, off])
            }
        }
    })

    it('L6 遞補層: 共用設定給readOnly:true而自訂條目寫null時仍防寫; 條目明給false才不防寫', async function() {
        let r = []
        for (let v of [null, undefined, false]) {
            let { args } = await viaFallback({ id: 'claude:x', kind: 'claude', exe: fake.exe, readOnly: v }, { readOnly: true })
            r.push(args)
        }
        assert.deepEqual(r, [['-p', SKIP, ...LOCK], ['-p', SKIP, ...LOCK], ['-p', SKIP]])
    })

    it('L6 antigravity條目共用同一鎖鍵: patch給readOnly:null時亦保留true', function() {
        let id = 'agy:gemini-4-hydrogen-high'
        let r = [null, false].map((v) => resolveProviders(providers, { env, pick: [id], patch: { [id]: { readOnly: v } } }).providers[0].readOnly)
        assert.deepEqual(r, [true, false])
    })

    it('L7 checkSafeOpts(claude): readOnly、effort無效與兩種衝突皆回訊息(與轉接器逐字相同); 有效與未給回空字串; 他kind不判衝突', async function() {
        let bad = [
            { readOnly: 'x' },
            { effort: 'ultra' },
            { readOnly: true, extraArgs: ['--tools', 'Bash'] },
            { effort: 'high', extraArgs: ['--effort=low'] },
        ]
        for (let o of bad) {
            let msg = checkSafeOpts('claude', o)
            assert.deepEqual([msg !== '', (await rejectOf(o))[4]], [true, msg])
        }
        let ok = [{}, { readOnly: true }, { readOnly: false, extraArgs: ['--tools', 'Bash'] }, { readOnly: null, effort: null }, { effort: '', extraArgs: ['--effort', 'low'] }, { readOnly: true, effort: 'max', extraArgs: ['--verbose'] }]
        assert.deepEqual(ok.map((o) => checkSafeOpts('claude', o)), ok.map(() => ''))
        assert.equal(checkSafeOpts('codex', { readOnly: true, extraArgs: ['--tools', 'x'] }), '')
    })

    it('L7 遞補層: 條目之readOnly或effort無效、extraArgs衝突時以params失敗, 不發try事件、不起子行程; 對照之有效條目照發', async function() {
        let base = { id: 'claude:x', kind: 'claude', exe: fake.exe, model: 'm' }
        let r = []
        for (let o of [{ readOnly: 'yes' }, { effort: 'ultra' }, { readOnly: true, extraArgs: ['--mcp-config', 'a.json'] }, { effort: 'low', extraArgs: ['--effort', 'max'] }, { readOnly: true, effort: 'low' }]) {
            let t = await viaFallback({ ...base, ...o })
            r.push([t.r.ok, t.r.tried.map((x) => x.errorType ?? ''), t.tries, t.args !== null])
        }
        assert.deepEqual(r, [
            [false, ['params'], 0, false],
            [false, ['params'], 0, false],
            [false, ['params'], 0, false],
            [false, ['params'], 0, false],
            [true, [''], 1, true],
        ])
    })

    it('L1 readOnly與effort列入自用設定鍵(不隨其餘鍵轉傳execCli; execCli對未知鍵不報錯而無從由行為觀察, 故以原始碼判)', function() {
        let s = fs.readFileSync(new URL('../src/dispatchClaude.mjs', import.meta.url), 'utf8')
        let m = /let OWN_KEYS = \[([^\]]*)\]/.exec(s)
        let keys = m[1].split(',').map((x) => x.trim().replace(/'/g, ''))
        assert.deepEqual(['readOnly', 'effort', 'extraArgs'].filter((k) => !keys.includes(k)), [])
    })

})
