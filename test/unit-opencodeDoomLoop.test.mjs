import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { createDenyWatch, parseDenyLine, DOOM_LOOP } from '../src/opencodeDeny.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-opencodeDoomLoop.test.mjs — opencode doom_loop(同一工具以相同輸入連續3次)被自動拒絕而以離開碼非0結束 → errorType 'denied'(da1221第3項; 帳本R-OCDENY-2)
//
// 規格來源: 使用端回報與主控查證——opencode見同一工具以相同輸入連續3次即詢問doom_loop, 非互動時自動拒絕並以離開碼1結束, stderr含`permission requested: doom_loop (<工具名>); auto-rejecting`;
//   修前僅「成功」與「僅驗證失敗」之結果判denied, 此情形回errorType 'exec', 使用者看不出成因; continueLoopOnDeny管不到它。
// 規格句(每案註解標明):
//   D1 離開碼非0且stderr有doom_loop簽章行 → ok:false、errorType 'denied'、error以PERMISSION_DENIED:開頭並寫明成因(doom_loop)與處置(config.permission.doom_loop為allow; 以timeoutMs收住真迴圈)、
//      deniedRule 'doom_loop (<工具名>)'、failureDetail為簽章行、errorDetail.exitCode為離開碼、attempts 1; opt.continueLoopOnDeny為true時結果相同(管不到)。
//   D2 不要求stdout為空(離開碼非0已表示工作階段被拋錯中止); 事件流(detectTruncation)與預設格式皆同; doom_loop簽章行前已有他類別簽章行者仍判doom_loop; 簽章行無結尾換行亦判得到。
//   D3 不誤判(離開碼非0): 其他類別之簽章行(external_directory、bash)、無簽章行之一般失敗、已判明之原因(免費池用盡之限流列)、逾時 → 維持exec／原分類; doom_loop簽章行配離開碼0之成功結果亦改標denied(文字為doom_loop專用)。
//   D4 遞補層: errorType denied整組跳過、改派下一條目; 條目不因此被冷卻(cooldownMs啟用時state無該條目之冷卻紀錄、次輪仍排在鏈首)。
//   D5 簽章監看器: doom()記第一個doom_loop簽章行(其前有他類別簽章行時hit()仍為第一個簽章行); reset清空; 跨區塊與無結尾換行之殘留行亦判; 他類別不入doom。
// 全部走假CLI(不呼叫真opencode); 假CLI依--scn=<名>輸出, 不連網。


let ENTRY = `
let args = process.argv.slice(2)
let arg = (p) => {
    let a = args.find((x) => x.startsWith(p))
    return a ? a.slice(p.length) : ''
}
let scn = arg('--scn=')
let iFmt = args.indexOf('--format')
let json = iFmt >= 0 && args[iFmt + 1] === 'json'
let printLogs = args.includes('--print-logs')
let ev = (type, extra) => JSON.stringify({ type, timestamp: 1, sessionID: 'ses_x', ...extra })
let stepStart = () => ev('step_start', { part: { type: 'step-start' } })
let stepFinish = (reason) => ev('step_finish', { part: { type: 'step-finish', reason, tokens: { total: 1, input: 1, output: 0, reasoning: 0 } } })
let text = (t) => ev('text', { part: { type: 'text', text: t, time: { start: 1, end: 2 } } })
let DOOM = 'permission requested: doom_loop (bash); auto-rejecting'
let OTHER = 'permission requested: external_directory (C:/outside/*); auto-rejecting'
let BASH = 'permission requested: bash (rm -rf x); auto-rejecting'
let line = (o) => 'timestamp=' + new Date().toISOString() + ' level=ERROR run=abc123 message="stream error" providerID=' + o.p + ' modelID=' + o.m + ' session.id=ses_fake small=' + o.small + ' agent=' + o.agent + ' mode=primary error.error="' + o.e + '"\\n'
let out = []
let err = []
let code = 0
let wait = 0
let tailNoNl = false
process.stdin.on('data', () => {})
process.stdin.on('end', () => {
    if (scn === 'doom') {
        err.push(DOOM, 'Error: The user rejected permission to use this specific tool call.')
        code = 1
    }
    else if (scn === 'doom-text') {
        out.push('partial text')
        err.push(DOOM)
        code = 1
    }
    else if (scn === 'doom-json') {
        out.push(stepStart(), text('looping'), stepFinish('tool-calls'))
        err.push(DOOM)
        code = 1
    }
    else if (scn === 'doom-late') {
        err.push(OTHER, 'noise line', DOOM, 'Error: boom')
        code = 1
    }
    else if (scn === 'doom-nonl') {
        err.push(DOOM)
        tailNoNl = true
        code = 1
    }
    else if (scn === 'doom-exit0') {
        err.push(DOOM)
    }
    else if (scn === 'ext-exit0') {
        err.push(OTHER)
    }
    else if (scn === 'other-exit1') {
        err.push(OTHER, 'Error: boom')
        code = 1
    }
    else if (scn === 'bash-exit1') {
        err.push(BASH, 'Error: boom')
        code = 1
    }
    else if (scn === 'plain-exit1') {
        err.push('Error: boom')
        code = 1
    }
    else if (scn === 'doom-rate') {
        if (printLogs) {
            err.push(line({ p: 'opencode', m: 'beam-free', small: 'false', agent: 'build', e: 'AI_APICallError: Rate limit exceeded. Please try again later.' }).trimEnd())
        }
        err.push(DOOM)
        code = 1
    }
    else if (scn === 'doom-sleep') {
        err.push(DOOM)
        wait = 30000
    }
    else {
        out.push(json ? text('ok-text') : 'ok-text')
        if (json) {
            out.push(stepFinish('stop'))
        }
    }
    if (out.length > 0) {
        process.stdout.write(out.join('\\n') + '\\n')
    }
    if (err.length > 0) {
        process.stderr.write(err.join('\\n') + (tailNoNl ? '' : '\\n'))
    }
    if (wait > 0) {
        setTimeout(() => process.exit(code), wait)
    }
    else {
        process.exit(code)
    }
})
`


describe('opencode doom_loop被自動拒絕而以離開碼非0結束(da1221第3項; 帳本R-OCDENY-2)', function() {

    cliGuard()

    this.timeout(60000)

    let fake = null
    before(function() {
        fake = createFakeCli('fake-oc-doom', ENTRY)
    })
    after(function() {
        if (fake) {
            fake.clean()
        }
    })

    let call = (scn, opt = {}) => dispatchOpencode('abc', { exe: fake.exe, model: 'opencode/beam-free', extraArgs: [`--scn=${scn}`], opencodeLog: false, ...opt })

    describe('D1 離開碼非0且stderr有doom_loop簽章行 → denied', function() {

        it('回ok:false、errorType denied、error以PERMISSION_DENIED:開頭並寫明成因與處置、deniedRule、failureDetail、errorDetail.exitCode、attempts 1(修前errorType為exec)', async function() {
            let r = await call('doom')
            assert.strict.deepEqual(
                [r.ok, r.errorType, r.code, r.attempts, r.deniedRule, r.deniedTool, r.failureDetail, r.errorDetail.exitCode],
                [false, 'denied', 1, 1, 'doom_loop (bash)', '', 'permission requested: doom_loop (bash); auto-rejecting', 1],
            )
            assert.ok(r.error.startsWith('PERMISSION_DENIED:'), `error為${r.error}`)
            for (let s of ['doom_loop', 'config.permission.doom_loop', '"allow"', 'opt.timeoutMs', 'exit code 1']) {
                assert.ok(r.error.includes(s), `error須含${s}: ${r.error}`)
            }
            assert.ok(!r.error.includes('Set opt.continueLoopOnDeny'), 'doom_loop之處置不是continueLoopOnDeny(管不到)')
            assert.ok(!('finish' in r) && !('outputChars' in r), '不帶成功專屬欄位')
        })

        it('opt.continueLoopOnDeny為true時結果相同(該旗標管不到doom_loop)', async function() {
            let a = await call('doom')
            let b = await call('doom', { continueLoopOnDeny: true })
            assert.strict.deepEqual([b.ok, b.errorType, b.deniedRule, b.error], [a.ok, a.errorType, a.deniedRule, a.error])
        })
    })

    describe('D2 判定之輸入形狀', function() {

        it('stdout非空(預設格式)仍判denied; stdout保留', async function() {
            let r = await call('doom-text')
            assert.strict.deepEqual([r.ok, r.errorType, r.deniedRule, r.stdout.trim()], [false, 'denied', 'doom_loop (bash)', 'partial text'])
        })

        it('事件流(detectTruncation, --format json)亦判denied', async function() {
            let r = await call('doom-json', { detectTruncation: true })
            assert.strict.deepEqual([r.ok, r.errorType, r.deniedRule], [false, 'denied', 'doom_loop (bash)'])
        })

        it('doom_loop簽章行之前已有他類別簽章行者: 仍判doom_loop(deniedRule為doom_loop, 非external_directory)', async function() {
            let r = await call('doom-late')
            assert.strict.deepEqual([r.ok, r.errorType, r.deniedRule], [false, 'denied', 'doom_loop (bash)'])
        })

        it('簽章行為stderr之最後一行且無結尾換行: 仍判得到(殘留行)', async function() {
            let r = await call('doom-nonl')
            assert.strict.deepEqual([r.ok, r.errorType, r.deniedRule], [false, 'denied', 'doom_loop (bash)'])
        })
    })

    describe('D3 不誤判與特例', function() {

        it('離開碼非0而僅有其他類別簽章行(external_directory、bash)或無簽章行 → 維持exec(結論: 其他類別之被拒不是離開碼非0之成因, 見opencodeDeny.mjs檔頭)', async function() {
            let a = await call('other-exit1')
            let b = await call('bash-exit1')
            let c = await call('plain-exit1')
            assert.strict.deepEqual([a, b, c].map((r) => [r.ok, r.errorType, r.code]), [[false, 'exec', 1], [false, 'exec', 1], [false, 'exec', 1]])
            assert.ok([a, b, c].every((r) => r.deniedRule === undefined), '不帶deniedRule')
        })

        it('已判明之原因優先: 同時有主要請求之限流列(Rate limit exceeded)與doom_loop簽章行 → 維持exec並帶failureKind rate-limit, 不改標denied', async function() {
            let r = await call('doom-rate')
            assert.strict.deepEqual([r.ok, r.errorType, r.failureKind, r.deniedRule], [false, 'exec', 'rate-limit', undefined])
        })

        it('逾時(簽章行後不結束而被逾時終止) → 維持timeout', async function() {
            let r = await call('doom-sleep', { timeoutMs: 1500 })
            assert.strict.deepEqual([r.ok, r.errorType, r.deniedRule], [false, 'timeout', undefined])
        })

        it('doom_loop簽章行配離開碼0且stdout為空(既有被拒結束之路徑) → denied, 文字為doom_loop專用(不建議continueLoopOnDeny); 對照: 他類別簽章行配離開碼0 → denied且為一般文字', async function() {
            let d = await call('doom-exit0')
            let e = await call('ext-exit0')
            assert.strict.deepEqual([d.ok, d.errorType, d.deniedRule, e.ok, e.errorType, e.deniedRule], [false, 'denied', 'doom_loop (bash)', false, 'denied', 'external_directory (C:/outside/*)'])
            assert.ok(d.error.includes('config.permission.doom_loop') && d.error.includes('exit code 0') && !d.error.includes('Set opt.continueLoopOnDeny'), `doom_loop之error: ${d.error}`)
            assert.ok(e.error.includes('Set opt.continueLoopOnDeny') && !e.error.includes('config.permission.doom_loop'), `一般被拒之error: ${e.error}`)
        })

        it('正常結束不受影響', async function() {
            let r = await call('plain')
            assert.strict.deepEqual([r.ok, r.errorType], [true, undefined])
        })
    })

    describe('D4 遞補層(dispatchAiFallback)', function() {

        it('errorType denied(doom_loop)與金鑰無關: 整組跳過(skip-group)、改派下一條目; 不因此冷卻該條目(次輪仍排在鏈首)', async function() {
            let stored = { cursors: {}, cooling: {} }
            let store = {
                get: () => stored,
                set: (s) => {
                    stored = s
                },
            }
            let providers = [
                { id: 'oc:doom', kind: 'opencode', exe: fake.exe, extraArgs: ['--scn=doom'], keys: ['k1', 'k2'], provider: 'p', opencodeLog: false },
                { id: 'oc:plain', kind: 'opencode', exe: fake.exe, extraArgs: ['--scn=plain'], opencodeLog: false },
            ]
            let evs = []
            let r1 = await dispatchAiFallback('abc', { providers, store, cooldownMs: 300000, onEvent: (ev) => evs.push(ev) })
            assert.strict.deepEqual(
                [r1.ok, r1.providerId, r1.tried.map((t) => [t.providerId, t.outcome, t.errorType])],
                [true, 'oc:plain', [['oc:doom', 'skip-group', 'denied'], ['oc:plain', 'ok', undefined]]],
            )
            assert.strict.deepEqual(evs.filter((e) => e.type === 'cooled').map((e) => e.providerId), [], '被拒不冷卻條目')
            assert.strict.equal(stored.cooling['oc:doom'], undefined)
            let r2 = await dispatchAiFallback('abc', { providers, store, cooldownMs: 300000 })
            assert.strict.deepEqual(r2.tried.map((t) => t.providerId), ['oc:doom', 'oc:plain'], '次輪doom條目仍在鏈首(被拒為提示詞／規則之結果, 非條目故障)')
        })

        it('整鏈皆doom_loop時最終失敗結果帶errorType denied與處置文字', async function() {
            let r = await dispatchAiFallback('abc', {
                providers: [{ id: 'oc:doom2', kind: 'opencode', exe: fake.exe, extraArgs: ['--scn=doom'], opencodeLog: false }],
            })
            assert.strict.deepEqual([r.ok, r.errorType], [false, 'denied'])
            assert.ok(String(r.error).includes('config.permission.doom_loop'), `error: ${r.error}`)
        })
    })

    describe('D5 createDenyWatch之doom()', function() {

        it('doom()記第一個doom_loop簽章行; hit()仍為第一個簽章行(其前有他類別時兩者不同); 他類別不入doom', function() {
            let w = createDenyWatch()
            w.push('permission requested: external_directory (C:/x/*); auto-rejecting\n')
            assert.strict.deepEqual([w.hit(), w.doom()], [{ category: 'external_directory', pattern: 'C:/x/*' }, null])
            w.push('noise\npermission requested: doom_loop (write); auto-rejecting\npermission requested: doom_loop (bash); auto-rejecting\n')
            assert.strict.deepEqual([w.hit().category, w.doom()], ['external_directory', { category: DOOM_LOOP, pattern: 'write' }])
        })

        it('跨區塊之行與無結尾換行之殘留行亦判; reset清空', function() {
            let w = createDenyWatch()
            w.push('permission requested: doom_')
            w.push('loop (bash); auto-rej')
            assert.strict.equal(w.doom(), null, '尚未成行(殘留行不是簽章行)')
            w.push('ecting')
            assert.strict.deepEqual(w.doom(), { category: 'doom_loop', pattern: 'bash' }, '殘留行於doom()時判')
            assert.strict.deepEqual(w.hit(), { category: 'doom_loop', pattern: 'bash' })
            w.reset()
            assert.strict.deepEqual([w.hit(), w.doom()], [null, null])
            w.push('permission requested: doom_loop (bash); auto-rejecting\r\n')
            assert.strict.deepEqual(w.doom(), { category: 'doom_loop', pattern: 'bash' }, 'CRLF')
        })

        it('hit()單獨呼叫時亦判無結尾換行之殘留行(mutcheck補案: 刪除hit內之殘留行判讀之變異存活); 非字串之區塊不判讀(以toString回簽章行之物件、數字、undefined皆忽略)', function() {
            let w = createDenyWatch()
            w.push('permission requested: external_directory (C:/x/*); auto-rejecting')
            assert.strict.deepEqual(w.hit(), { category: 'external_directory', pattern: 'C:/x/*' }, '殘留行於hit()時判')
            let v = createDenyWatch()
            let sneaky = { toString: () => 'permission requested: doom_loop (bash); auto-rejecting\n' }
            v.push(sneaky)
            v.push(123)
            v.push(undefined)
            v.push(null)
            assert.strict.deepEqual([v.hit(), v.doom()], [null, null], '非字串之區塊(即使toString回簽章行)不得被當成stderr文字')
        })

        it('parseDenyLine對doom_loop行之判讀與一般類別同格式; 類別相近者(doom_loops、xdoom_loop)非doom_loop', function() {
            assert.strict.deepEqual(parseDenyLine('permission requested: doom_loop (bash); auto-rejecting'), { category: 'doom_loop', pattern: 'bash' })
            let near = createDenyWatch()
            near.push('permission requested: doom_loops (bash); auto-rejecting\npermission requested: xdoom_loop (bash); auto-rejecting\n')
            assert.strict.equal(near.doom(), null)
            assert.strict.equal(near.hit().category, 'doom_loops')
        })
    })
})
