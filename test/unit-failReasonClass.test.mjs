import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import execCli from 'wsemi/src/execCli.mjs'
import getErrorType, { isSpawnFail } from '../src/getErrorType.mjs'
import { failReasonOf, isTimeoutFail } from '../src/failReason.mjs'
import { baseErrorOf } from '../src/failureDiag.mjs'
import runExecCli, { isTransientFailure } from '../src/runExecCli.mjs'
import { isTimeoutLike } from '../src/attemptDeadline.mjs'
import { classifyCliFailure } from '../src/failureKind.mjs'
import { isKeyIndependentFail } from '../src/dispatchAiFallback.mjs'
import { isTimeoutExec } from '../src/quota/getQuotaAntigravity.mjs'
import createFakeCli, { createUnstartableExe } from './tools/fakeCliForTest.mjs'
import { pathWithoutRealCli } from './tools/hostileValuesForTest.mjs'
import { withPolluted, restorePolluted } from './tools/pollutedProtoForTest.mjs'

netGuard()


// unit-failReasonClass.test.mjs — CLI類結果之逾時、啟動失敗等分類改依failReason(結構化欄位), 不再比對error文字(da1221第2項; 帳本R-FAILREASON-1)
//
// 背景: wsemi 1.9.114起execCli失敗結果帶failReason(詞彙: 'error'|'params'|'timeout'|'stuck'|'exit'|'signal'|'validate'|'truncated')與errorCode;
//   本套件原以error文字(`TIMEOUT`開頭、含`ENOENT`、`/timeout/i`)分類, error文字被改寫或恰含字樣而實際非該類者會被誤判。
// 規格句(每案註解標明):
//   F1 execCli真實失敗結果(離開碼非零、逾時、未能啟動、驗證失敗)各帶對應之failReason, 且getErrorType等判定與既有errorType值一致(既有對外之errorType值與判準不變)。
//   F2 帶自有failReason者: 'timeout'／'stuck'為逾時、'error'為spawn、'validate'為validation、其餘(exit、signal、truncated、啟動前之params)為exec; error文字恰含TIMEOUT／ENOENT字樣而實際非該類者不因文字改判(較準), 反之failReason為逾時而error文字不含字樣者判為逾時。
//   F3 無failReason者(api類、合成結果)照舊依error文字(TIMEOUT開頭、FETCH_ERROR: ENOENT等), 不變。
//   F4 failReason只讀自有屬性: 繼承鍵(原型鏈、Object.prototype被污染)不採用, 讀取拋錯(getter、已撤銷之Proxy)視為無。
//   F5 同一判準套到各站點: getErrorType、isTransientFailure(runExecCli)、isTimeoutLike(attemptDeadline)、classifyCliFailure(failureKind)、isKeyIndependentFail(dispatchAiFallback)、isTimeoutExec(getQuotaAntigravity)。
//   F6 原始碼掃描: 文字比對站點只剩「無failReason之後備」(各檔數釘住; 新增或消失皆失敗)。
//
// 「改後較準」之證明: 本檔內含舊判準之復刻(legacyErrorType, 即da1221前之getErrorType), 差異列(legacy不等於新)逐列斷言兩者確實不同且新者為正確類別。
// 安全: 不呼叫外部AI服務、不連網——CLI一律假執行檔, PATH換為移除真CLI者, netGuard拒絕外連。


let HERE = path.dirname(fileURLToPath(import.meta.url))

//da1221前之getErrorType復刻(以error文字判定; 差異列之對照基準, 證明舊判準確實誤判)
let legacyErrorType = (r) => {
    let error = get(r, 'error', '')
    if (!isestr(error)) {
        return 'exec'
    }
    error = baseErrorOf(error)
    if (error.indexOf('TIMEOUT') === 0) {
        return 'timeout'
    }
    if (isSpawnFail(r)) {
        return 'spawn'
    }
    if (error.includes('ENOENT') || error.includes('ENAMETOOLONG')) {
        return 'spawn'
    }
    if (error === 'OUTPUT_VALIDATION_FAILED') {
        return 'validation'
    }
    return 'exec'
}

//execCli失敗結果之合成列: 欄位同execCli(ok、code、pid自有鍵、error、failReason), 供差異列使用
let mk = (o) => ({ ok: false, stdout: '', stderr: '', ...o })

//F2 判定表: label、結果、新判準之errorType、legacy是否不同(true者legacy之結果列於legacy欄)
let CLASS_ROWS = [
    //差異列(舊判準誤判, 新判準較準)
    { label: 'exit且error文字以TIMEOUT開頭(如重整函數改寫)', r: mk({ failReason: 'exit', code: 1, pid: 9, error: 'TIMEOUT-handler crashed' }), want: 'exec', legacy: 'timeout' },
    { label: 'exit且error文字含ENOENT(非啟動失敗)', r: mk({ failReason: 'exit', code: 7, pid: 9, error: 'ENOENT while reading config' }), want: 'exec', legacy: 'spawn' },
    { label: 'exit且error文字含ENAMETOOLONG(非啟動失敗)', r: mk({ failReason: 'exit', code: 7, pid: 9, error: 'ENAMETOOLONG in child' }), want: 'exec', legacy: 'spawn' },
    { label: 'timeout而error文字不以TIMEOUT開頭', r: mk({ failReason: 'timeout', code: null, pid: 9, error: 'Exceeded wall-clock limit' }), want: 'timeout', legacy: 'exec' },
    { label: 'stuck(樹殺後仍未結束)而error文字不以TIMEOUT開頭', r: mk({ failReason: 'stuck', code: null, pid: 9, error: 'unkillable' }), want: 'timeout', legacy: 'exec' },
    { label: 'validate而error文字被改寫(非恰為OUTPUT_VALIDATION_FAILED)', r: mk({ failReason: 'validate', code: 0, pid: 9, error: 'rewritten by reshaper' }), want: 'validation', legacy: 'exec' },
    { label: 'error(啟動失敗)而無pid鍵且文字不含ENOENT', r: mk({ failReason: 'error', code: null, error: 'opaque failure' }), want: 'spawn', legacy: 'exec' },

    //一致列(新舊相同, 確保既有errorType值與判準不變)
    { label: 'exit(原生Exit code)', r: mk({ failReason: 'exit', code: 3, pid: 9, error: 'Exit code 3' }), want: 'exec', legacy: 'exec' },
    { label: 'signal(原生Signal)', r: mk({ failReason: 'signal', code: null, pid: 9, error: 'Signal: SIGTERM' }), want: 'exec', legacy: 'exec' },
    { label: 'timeout(原生TIMEOUT)', r: mk({ failReason: 'timeout', code: null, pid: 9, error: 'TIMEOUT after 5s' }), want: 'timeout', legacy: 'timeout' },
    { label: 'stuck(原生TIMEOUT加子進程未能結束)', r: mk({ failReason: 'stuck', code: null, pid: 9, error: 'TIMEOUT after 5s(子進程未能結束)' }), want: 'timeout', legacy: 'timeout' },
    { label: 'error啟動失敗(帶pid鍵而值為undefined, errorCode EPERM)', r: mk({ failReason: 'error', errorCode: 'EPERM', code: null, pid: undefined, error: 'EPERM: spawn EPERM' }), want: 'spawn', legacy: 'spawn' },
    { label: 'params於spawn時被node擋下(帶pid鍵而值為undefined, 如參數含空字元)仍為spawn', r: mk({ failReason: 'params', code: null, pid: undefined, error: 'ERR_INVALID_ARG_VALUE: x' }), want: 'spawn', legacy: 'spawn' },
    { label: 'params於啟動前(無pid鍵)為exec', r: mk({ failReason: 'params', code: null, error: 'invalid command: must be a non-empty string' }), want: 'exec', legacy: 'exec' },
    { label: 'validate(原生OUTPUT_VALIDATION_FAILED)', r: mk({ failReason: 'validate', code: 0, pid: 9, error: 'OUTPUT_VALIDATION_FAILED' }), want: 'validation', legacy: 'validation' },
    { label: 'truncated(OUTPUT_TRUNCATED)', r: mk({ failReason: 'truncated', code: 0, pid: 9, error: 'OUTPUT_TRUNCATED' }), want: 'exec', legacy: 'exec' },

    //F3 無failReason(api類、合成結果): 照舊依error文字
    { label: 'api類: error以TIMEOUT開頭', r: mk({ error: 'TIMEOUT after 10s' }), want: 'timeout', legacy: 'timeout' },
    { label: 'api類: FETCH_ERROR含ENOENT(無pid鍵)', r: mk({ code: null, error: 'FETCH_ERROR: ENOENT' }), want: 'spawn', legacy: 'spawn' },
    { label: 'api類: OUTPUT_VALIDATION_FAILED', r: mk({ error: 'OUTPUT_VALIDATION_FAILED' }), want: 'validation', legacy: 'validation' },
    { label: 'api類: HTTP錯誤', r: mk({ code: 500, error: 'HTTP 500' }), want: 'exec', legacy: 'exec' },
    { label: '合成: 帶pid鍵而值為undefined、無failReason(舊形狀)仍為spawn', r: mk({ code: null, pid: undefined, error: 'UNKNOWN: spawn UNKNOWN' }), want: 'spawn', legacy: 'spawn' },
]


describe('CLI類分類改依failReason(da1221第2項; 帳本R-FAILREASON-1)', function() {

    this.timeout(60000)

    let fake = null
    let bad = null
    let savedPath = null

    before(function() {
        savedPath = process.env.PATH === undefined ? null : process.env.PATH
        process.env.PATH = pathWithoutRealCli()
        fake = createFakeCli('fake-failreason-class')
        bad = createUnstartableExe('fake-failreason-bad')
    })

    after(function() {
        restorePolluted()
        if (savedPath !== null) {
            process.env.PATH = savedPath
        }
        if (fake) {
            fake.clean()
        }
        if (bad) {
            bad.clean()
        }
    })

    afterEach(function() {
        restorePolluted()
    })

    describe('F1 execCli真實失敗結果帶failReason, 判定與既有errorType值一致', function() {

        it('離開碼非零: failReason為exit, errorType為exec, 非逾時', async function() {
            let r = await execCli(fake.exe, ['--fake-exit=3'], { timeoutMs: 20000 })
            assert.strict.equal(r.ok, false)
            assert.strict.equal(failReasonOf(r), 'exit')
            assert.strict.equal(getErrorType(r), 'exec')
            assert.strict.equal(isTimeoutFail(r), false)
            assert.strict.equal(isTimeoutLike(r), false)
        })

        it('逾時: failReason為timeout或stuck, errorType為timeout, 判為逾時類', async function() {
            let r = await execCli(fake.exe, ['--fake-sleep=20000'], { timeoutMs: 1200 })
            assert.strict.equal(r.ok, false)
            assert.ok(['timeout', 'stuck'].includes(failReasonOf(r)), `failReason為${failReasonOf(r)}`)
            assert.strict.equal(getErrorType(r), 'timeout')
            assert.strict.equal(isTimeoutFail(r), true)
            assert.strict.equal(isTimeoutLike(r), true)
            assert.strict.equal(isKeyIndependentFail(r), true)
            assert.strict.equal(isTransientFailure({ ...r, stderr: 'database is locked', durationMs: 900 }), false, '逾時不算暫時性失敗')
            assert.strict.equal(classifyCliFailure({ ...r, errorType: 'timeout' }).source, 'timeout')
            assert.strict.equal(isTimeoutExec(r), true)
        })

        it('未能啟動: failReason為error, errorType為spawn(errorCode隨平台, 不斷言其值)', async function() {
            let r = await execCli(bad.exe, ['x'], { timeoutMs: 20000 })
            assert.strict.equal(r.ok, false)
            assert.strict.equal(failReasonOf(r), 'error')
            assert.strict.equal(getErrorType(r), 'spawn')
            assert.strict.equal(isKeyIndependentFail({ ...r, errorType: 'spawn' }), true)
        })

        it('輸出未過驗證: failReason為validate, errorType為validation', async function() {
            let r = await execCli(fake.exe, ['hello'], { timeoutMs: 20000, validate: () => false })
            assert.strict.equal(r.ok, false)
            assert.strict.equal(failReasonOf(r), 'validate')
            assert.strict.equal(getErrorType(r), 'validation')
        })

        it('經runExecCli(轉接器共用入口)後結果仍帶failReason且errorType不變(離開碼非零、逾時)', async function() {
            let base = { spawnGateKind: 'opencode', spawnGate: false }
            let re = await runExecCli(fake.exe, ['--fake-exit=3'], { ...base, timeoutMs: 20000 })
            assert.strict.equal(re.ok, false)
            assert.strict.equal(failReasonOf(re), 'exit', 'runExecCli須保留failReason(下游分類之依據)')
            assert.strict.equal(re.errorType, 'exec')
            let rt = await runExecCli(fake.exe, ['--fake-sleep=20000'], { ...base, timeoutMs: 1200 })
            assert.strict.equal(rt.ok, false)
            assert.ok(['timeout', 'stuck'].includes(failReasonOf(rt)), `failReason為${failReasonOf(rt)}`)
            assert.strict.equal(rt.errorType, 'timeout')
        })
    })

    describe('F2、F3 getErrorType: failReason優先, 無者照舊依error文字', function() {

        for (let row of CLASS_ROWS) {
            it(`${row.label} → ${row.want}${row.legacy !== row.want ? `(舊判準誤為${row.legacy})` : ''}`, function() {
                assert.strict.equal(getErrorType(row.r), row.want)
                assert.strict.equal(legacyErrorType(row.r), row.legacy, '舊判準復刻須與列之legacy一致(對照基準本身可靠)')
            })
        }

        it('鑑別力前提: 差異列至少6列, 涵蓋舊判準誤判為timeout、誤判為spawn、漏判timeout、漏判validation、漏判spawn', function() {
            let diff = CLASS_ROWS.filter((x) => x.legacy !== x.want)
            assert.ok(diff.length >= 6, `差異列只有${diff.length}列`)
            let pairs = new Set(diff.map((x) => `${x.legacy}→${x.want}`))
            for (let p of ['timeout→exec', 'spawn→exec', 'exec→timeout', 'exec→validation', 'exec→spawn']) {
                assert.ok(pairs.has(p), `缺差異類型${p}`)
            }
        })
    })

    describe('F4 failReason只讀自有屬性', function() {

        it('繼承之failReason不採用: 原型鏈上為exit而自有error以TIMEOUT開頭者, 依文字為timeout(無自有failReason之後備)', function() {
            let r = Object.assign(Object.create({ failReason: 'exit' }), { ok: false, error: 'TIMEOUT after 5s' })
            assert.strict.equal(failReasonOf(r), null)
            assert.strict.equal(getErrorType(r), 'timeout')
            assert.strict.equal(isTimeoutFail(r), true)
        })

        it('Object.prototype被污染failReason時不影響(污染為timeout而自有結果為離開碼非零、污染為exit而自有結果為逾時文字)', async function() {
            let exitLike = mk({ code: 1, pid: 9, error: 'Exit code 1' })
            let timeoutLike = mk({ code: null, error: 'TIMEOUT after 5s' })
            let got = await withPolluted({ failReason: 'timeout' }, () => [failReasonOf(exitLike), getErrorType(exitLike), isTimeoutFail(exitLike), isTimeoutLike(exitLike)])
            assert.strict.deepEqual(got, [null, 'exec', false, false])
            got = await withPolluted({ failReason: 'exit' }, () => [failReasonOf(timeoutLike), getErrorType(timeoutLike), isTimeoutFail(timeoutLike), isTimeoutLike(timeoutLike)])
            assert.strict.deepEqual(got, [null, 'timeout', true, true])
        })

        it('failReason為空字串或非字串視為無(照舊依文字)', function() {
            for (let v of ['', 0, null, undefined, {}, ['timeout'], true]) {
                let r = mk({ failReason: v, error: 'TIMEOUT after 5s' })
                assert.strict.equal(failReasonOf(r), null)
                assert.strict.equal(getErrorType(r), 'timeout')
            }
        })

        it('讀取failReason拋錯(getter、已撤銷之Proxy)視為無, 不拋錯', function() {
            let g = mk({ error: 'TIMEOUT after 5s' })
            Object.defineProperty(g, 'failReason', {
                enumerable: true,
                get() {
                    throw new Error('hostile')
                }
            })
            assert.strict.equal(failReasonOf(g), null)
            assert.strict.equal(getErrorType(g), 'timeout')
            let { proxy, revoke } = Proxy.revocable({}, {})
            revoke()
            assert.ok(failReasonOf(proxy) === null, '已撤銷之Proxy須視為無')
            assert.ok(isTimeoutFail(proxy) === false, '已撤銷之Proxy須判為非逾時')
        })

        it('非物件輸入: failReasonOf為null、isTimeoutFail為false', function() {
            for (let v of [null, undefined, 0, 'TIMEOUT after 5s', true]) {
                assert.strict.equal(failReasonOf(v), null)
                assert.strict.equal(isTimeoutFail(v), false)
            }
        })
    })

    describe('F5 同一判準套到各站點(差異列: 文字與結構不一致時以結構為準; 無failReason者照舊)', function() {

        let textTimeoutNotTimeout = mk({ failReason: 'exit', code: 1, pid: 9, error: 'TIMEOUT-handler crashed', errorType: 'exec', stderr: 'Error: Unexpected error database is locked', stdout: 'Credit balance is too low', durationMs: 900 })
        let structTimeoutNoText = mk({ failReason: 'timeout', code: null, pid: 9, error: 'Exceeded wall-clock limit', errorType: 'timeout', stderr: 'Error: Unexpected error database is locked', stdout: '', durationMs: 900 })
        let textEnoentNotSpawn = mk({ failReason: 'exit', code: 7, pid: 9, error: 'ENOENT while reading config', errorType: 'exec' })
        let spawnNoErrorType = mk({ failReason: 'error', code: null, pid: undefined, error: 'ENOENT: spawn x ENOENT' })

        it('isTransientFailure(runExecCli): 文字以TIMEOUT開頭而實為離開碼非零者可判暫時性; failReason為timeout者不判', function() {
            assert.strict.equal(isTransientFailure(textTimeoutNotTimeout), true, '舊判準誤為逾時而不重試')
            assert.strict.equal(isTransientFailure(structTimeoutNoText), false, '舊判準誤為非逾時而重試')
        })

        it('isTransientFailure: 無failReason者照舊(TIMEOUT開頭不算)', function() {
            let r = mk({ code: 1, error: 'TIMEOUT after 300s', stderr: 'database is locked', durationMs: 900 })
            assert.strict.equal(isTransientFailure(r), false)
            assert.strict.equal(isTransientFailure({ ...r, error: 'Exit code 1' }), true)
        })

        it('isTimeoutLike(attemptDeadline): 依failReason; 驗證等待逾時(validate timed out)之後備不變', function() {
            assert.strict.equal(isTimeoutLike(textTimeoutNotTimeout), false)
            assert.strict.equal(isTimeoutLike(structTimeoutNoText), true)
            assert.strict.equal(isTimeoutLike(mk({ error: 'TIMEOUT after 5s' })), true, '無failReason: 照舊')
            assert.strict.equal(isTimeoutLike(mk({ failReason: 'validate', code: 0, pid: 9, error: 'OUTPUT_VALIDATION_FAILED', stderr: 'validate timed out after 5s' })), true)
            assert.strict.equal(isTimeoutLike(mk({ failReason: 'validate', code: 0, pid: 9, error: 'OUTPUT_VALIDATION_FAILED', stderr: 'bad' })), false)
            assert.strict.equal(isTimeoutLike({ ok: true, error: 'TIMEOUT after 5s' }), false, '成功結果不算')
        })

        it('classifyCliFailure(failureKind): 文字以TIMEOUT開頭而實為離開碼非零者續走額度字樣判定; failReason為timeout者歸網路類', function() {
            let a = classifyCliFailure(textTimeoutNotTimeout)
            assert.strict.deepEqual([a.kind, a.source], ['no-credit', 'text'])
            let b = classifyCliFailure({ ...structTimeoutNoText, errorType: '' })
            assert.strict.deepEqual([b.kind, b.source], ['network', 'timeout'])
            let c = classifyCliFailure(mk({ error: 'TIMEOUT after 5s' }))
            assert.strict.deepEqual([c.kind, c.source], ['network', 'timeout'], '無failReason: 照舊')
        })

        it('isKeyIndependentFail(dispatchAiFallback): 逾時依failReason; error文字含ENOENT而實為離開碼非零者不整組跳過; 啟動失敗(failReason為error)與api類ENOENT照舊整組跳過', function() {
            assert.strict.equal(isKeyIndependentFail(textTimeoutNotTimeout), false, '文字以TIMEOUT開頭但非逾時: 逐把換金鑰')
            assert.strict.equal(isKeyIndependentFail(structTimeoutNoText), true, 'failReason為timeout: 整組跳過')
            assert.strict.equal(isKeyIndependentFail(textEnoentNotSpawn), false, '文字含ENOENT但非啟動失敗: 逐把換金鑰')
            assert.strict.equal(isKeyIndependentFail(spawnNoErrorType), true, 'failReason為error且文字含ENOENT(無errorType): 整組跳過')
            assert.strict.equal(isKeyIndependentFail(mk({ code: null, error: 'FETCH_ERROR: ENOENT' })), true, 'api類(無failReason): 照舊')
            assert.strict.equal(isKeyIndependentFail(mk({ error: 'TIMEOUT after 5s' })), true, 'api類逾時: 照舊')
            assert.strict.equal(isKeyIndependentFail(mk({ failReason: 'exit', code: 1, pid: 9, error: 'Exit code 1: ENOENT in tail', errorType: 'exec' })), false, '尾段含ENOENT: 仍逐把換(既有)')
        })

        it('isTimeoutExec(getQuotaAntigravity): 依failReason; 無failReason者後備為error含timeout字樣(不分大小寫)', function() {
            assert.strict.equal(isTimeoutExec(mk({ failReason: 'exit', code: 1, pid: 9, error: 'agy timeout while syncing' })), false, '文字含timeout而實為離開碼非零')
            assert.strict.equal(isTimeoutExec(mk({ failReason: 'timeout', code: null, pid: 9, error: 'Exceeded' })), true)
            assert.strict.equal(isTimeoutExec(mk({ failReason: 'stuck', code: null, pid: 9, error: 'x' })), true)
            assert.strict.equal(isTimeoutExec(mk({ error: 'Request Timeout' })), true, '無failReason: 後備')
            assert.strict.equal(isTimeoutExec(mk({ error: 'Exit code 1' })), false)
            assert.strict.equal(isTimeoutExec(mk({})), false)
        })
    })

    describe('F6 原始碼掃描: 文字比對站點只剩無failReason之後備(各檔數釘住)', function() {

        //掃描器: 去區塊註解與行尾註解後, 逐行(/\r?\n/)以正規式計數; 盲點自測見下
        let strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).map((ln) => ln.replace(/(^|\s)\/\/.*$/, '$1')).join('\n')
        let PATTERNS = {
            timeoutIndexOf: /indexOf\(\s*['"]TIMEOUT['"]\s*\)/g,
            enoentIncludes: /includes\(\s*['"]ENOENT['"]\s*\)/g,
            timeoutRegex: /\/timeout\/i/g,
        }
        let scan = (text) => {
            let s = strip(text)
            let out = {}
            for (let [k, re] of Object.entries(PATTERNS)) {
                out[k] = (s.match(re) || []).length
            }
            return out
        }

        it('掃描器自測: 抓得到各寫法、不計註解(含CRLF夾具)', function() {
            let fx = [
                `if (e.indexOf('TIMEOUT') === 0) {}`,
                `if (e.indexOf( "TIMEOUT" ) === 0) {}`,
                `if (e.includes('ENOENT')) {}`,
                `if (/timeout/i.test(e)) {}`,
                `// e.indexOf('TIMEOUT') 行首註解`,
                `let a = 1 // e.includes('ENOENT') 行尾註解`,
                `/* e.indexOf('TIMEOUT') \n 區塊註解 /timeout/i */`,
            ].join('\r\n')
            assert.strict.deepEqual(scan(fx), { timeoutIndexOf: 2, enoentIncludes: 1, timeoutRegex: 1 })
        })

        it('src(含子夾)之文字比對站點: 僅無failReason之後備(failReason.mjs 1、getErrorType.mjs 1+1、dispatchAiFallback.mjs ENOENT 1、getQuotaAntigravity.mjs /timeout/i 1); 掃描範圍非空', function() {
            let root = path.join(HERE, '..', 'src')
            let files = []
            let walk = (d) => {
                for (let e of fs.readdirSync(d, { withFileTypes: true })) {
                    let fp = path.join(d, e.name)
                    if (e.isDirectory()) {
                        walk(fp)
                    }
                    else if (e.name.endsWith('.mjs')) {
                        files.push(fp)
                    }
                }
            }
            walk(root)
            assert.ok(files.length >= 50, `掃描範圍壞了(只掃到${files.length}檔)`)
            let got = {}
            for (let fp of files) {
                let c = scan(fs.readFileSync(fp, 'utf8'))
                for (let [k, n] of Object.entries(c)) {
                    if (n > 0) {
                        got[`${path.relative(root, fp).split(path.sep).join('/')}|${k}`] = n
                    }
                }
            }
            assert.strict.deepEqual(got, {
                'failReason.mjs|timeoutIndexOf': 1,
                'getErrorType.mjs|timeoutIndexOf': 1,
                'getErrorType.mjs|enoentIncludes': 1,
                'dispatchAiFallback.mjs|enoentIncludes': 1,
                'quota/getQuotaAntigravity.mjs|timeoutRegex': 1,
            })
        })
    })
})
