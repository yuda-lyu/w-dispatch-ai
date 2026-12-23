import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import castTimerMs from '../src/castTimerMs.mjs'
import readTimerMs from '../src/readTimerMs.mjs'
import { resolveQuotaGate } from '../src/goQuotaGate.mjs'
import { resolveSubQuotaGate } from '../src/subQuotaGate.mjs'
import { CASES, DF } from './tools/timeoutCasesForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-castTimerMs.test.mjs — castTimerMs(timeoutMs之單一判定件)與src內timeoutMs判定站點之盤點(2026-11-13 da-hy, 排程第438項; 帳本R-TIMEOUT-1、G17)
//
// 規格: 帳本G17與dspec〈輸入參數之檢測機制〉§11第19～21項——opt之毫秒數以ise*判定「可計算」: 有效整數且介於1～2147483647(wsemi iseint之use:'timer'、min:1,
// 與wsemi 1.9.59起execCli之timeoutMs判定相同), 非預期(含Infinity、小數、超過上限、'0x10'、包裝物件)視為未給、改用預設, 不夾上限、不報錯。
// 本套件各入口(轉接器、遞補層、工作流、額度查詢、REST)之timeoutMs一律經本件判定, 不得再以ispint通過後cint(Infinity變1.79e308、'0x10'變16、超過上限者原樣轉交)。


let SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')


//listSrc, src下全部.mjs檔(含子目錄)
function listSrc(dir = SRC) {
    let out = []
    for (let f of fs.readdirSync(dir, { withFileTypes: true })) {
        let p = path.join(dir, f.name)
        if (f.isDirectory()) {
            out.push(...listSrc(p))
        }
        else if (f.name.endsWith('.mjs')) {
            out.push(p)
        }
    }
    return out
}


describe('castTimerMs', function() {
    cliGuard()

    it('輸入表: 有效(1～2147483647之整數或其十進位數字字串)回該數值, 其餘回預設; 預設可為任意值(含null)', function() {
        let r = CASES.map((c) => [c.label, castTimerMs(c.v, DF)])
        let rr = CASES.map((c) => [c.label, c.want === null ? DF : c.want])
        assert.strict.deepEqual(r, rr)
        assert.strict.deepEqual([castTimerMs(Infinity, null), castTimerMs(3000000000, 'dflt'), castTimerMs(5000, null)], [null, 'dflt', 5000])
    })

    it('有效輸入回傳number(數字字串轉為數字, 含空白與科學記號之整數值); 無效輸入回呼叫端給之預設(型別不限)', function() {
        let r = [castTimerMs('5000', 1), castTimerMs(' 12 ', 1), castTimerMs('1e3', 1), castTimerMs('5.0', 1), castTimerMs('+7', 1)].map((x) => [typeof x, x])
        assert.strict.deepEqual(r, [['number', 5000], ['number', 12], ['number', 1000], ['number', 5], ['number', 7]])
    })

    it('不夾上限: 超過2147483647者回預設, 不回2147483647; 恰2147483647採用; 取值即拋錯之物件不throw而回預設', function() {
        let bad = {
            valueOf() {
                throw new Error('x')
            },
            toString() {
                throw new Error('x')
            },
        }
        assert.strict.deepEqual([castTimerMs(2147483647, DF), castTimerMs(2147483648, DF), castTimerMs(Number.MAX_SAFE_INTEGER, DF)], [2147483647, DF, DF])
        assert.strict.doesNotThrow(() => castTimerMs(bad, DF))
        assert.strict.deepEqual(castTimerMs(bad, DF), DF)
    })

})


describe('src內timeoutMs判定站點之盤點(R-TIMEOUT-1)', function() {
    cliGuard()

    //COMPARE_ONLY, 具名之例外(檔→鍵): 其值只供比較、不交給計時器, 故以正整數判定而不設計時器上限
    //  attemptDeadline.mjs之entryTimeoutMs: 遞補層告知之「條目自己之逾時」, 只與本次套用之逾時比大小以判是否由期限封頂(meta之bound、fullBefore)
    let COMPARE_ONLY = [['attemptDeadline.mjs', 'entryTimeoutMs']]

    //以正整數判定timeoutMs者(castIntOr(…timeoutMs…)、未帶計時規則之rd.int('timeoutMs'…))不得存在: 不設計時器上限。
    //帶TIMER_RULE之rd.int(readTimerMs、兩個額度閘)與castTimerMs同一判定, 許可(2026-12-23 da1472)
    it('src內無以正整數判定timeoutMs之站點(castIntOr(…timeoutMs…)、未帶TIMER_RULE之.int(\'…imeoutMs\'…): 不排除超過計時器上限者)', function() {
        let hits = []
        let excepted = []
        for (let f of listSrc()) {
            let lines = fs.readFileSync(f, 'utf8').split(/\r?\n/)
            lines.forEach((ln, i) => {
                let code = ln.replace(/\/\/.*$/, '') //略過註解
                let ints = code.match(/\.int\('\w*imeoutMs'[^)]*\)/g) || []
                let bads = ints.filter((s) => !s.endsWith(', TIMER_RULE)'))
                let ex = COMPARE_ONLY.filter(([ff, k]) => ff === path.relative(SRC, f) && bads.length === 1 && bads[0].startsWith(`.int('${k}'`))
                excepted.push(...ex)
                if (/castIntOr\([^)]*timeoutMs/.test(code) || (bads.length > 0 && ex.length === 0)) {
                    hits.push(`${path.relative(SRC, f)}:${i + 1}`)
                }
            })
        }
        assert.strict.deepEqual([hits, excepted], [[], COMPARE_ONLY]) //例外恰各用到一次(站點消失或改寫即須更新清單)
    })

    //站點全集(以 castTimerMs( 呼叫計): 盤點時之基準, 新增或移除站點須先檢查再於帳本R-TIMEOUT-1登記並改此表
    //無行為測試之站點(工作流三站之validate等待、checkTruncation、filterOpencodeFree、opencodeGoUsage、getQuotaClaude／Codex): 以「該行之完整運算式」固定,
    //只比站點數會被「保留一個無關之castTimerMs呼叫、實際改回正整數判定(rd.int／castIntOr)」繞過(外審#10)
    it('無行為測試之8個站點: timeoutMs之讀取運算式逐行固定為castTimerMs(值, 預設)或readTimerMs(物件, 鍵, 預設)(改回舊判定即紅)', function() {
        let want = [
            ['checkTruncation.mjs', 'castTimerMs(timeoutMs, dfTimeoutMs)'],
            ['filterOpencodeFree.mjs', 'let timeoutMs = readTimerMs(opt, \'timeoutMs\', DEFAULT_TIMEOUT_MS)'],
            ['opencodeGoUsage.mjs', 'let timeoutMs = readTimerMs(opt, \'timeoutMs\', DEFAULT_TIMEOUT_MS)'],
            ['quota/getQuotaClaude.mjs', 'let timeoutMs = readTimerMs(opt, \'timeoutMs\', dfQuotaTimeoutMs)'],
            ['quota/getQuotaCodex.mjs', 'let timeoutMs = readTimerMs(opt, \'timeoutMs\', dfQuotaTimeoutMs)'],
            ['wkf/callAiWithFallback.mjs', 'readTimerMs(opt, \'timeoutMs\', dfTimeoutMs)'],
            ['wkf/runFanout.mjs', 'let intTo = readTimerMs(intOpt, \'timeoutMs\', dfTimeoutMs)'],
            ['wkf/runRolePipeline.mjs', 'let stageTo = readTimerMs(stageOpt, \'timeoutMs\', dfTimeoutMs)'],
        ]
        let r = want.map(([f, expr]) => [f, fs.readFileSync(path.join(SRC, f), 'utf8').split(/\r?\n/).some((ln) => ln.replace(/\/\/.*$/, '').includes(expr))])
        assert.strict.deepEqual(r, want.map(([f]) => [f, true]))
    })

    //countOf, 各檔某函數之呼叫數(略過註解與定義檔)
    let countOf = (name) => {
        let counts = {}
        for (let f of listSrc()) {
            let code = fs.readFileSync(f, 'utf8').split(/\r?\n/).map((ln) => ln.replace(/\/\/.*$|^ \*.*$/, '')).join('\n')
            let n = code.split(`${name}(`).length - 1
            if (n > 0 && !f.endsWith(`${name}.mjs`)) {
                counts[path.relative(SRC, f).replace(/\\/g, '/')] = n
            }
        }
        return counts
    }

    it('castTimerMs站點全集(值不在設定物件之鍵上者): 各檔站點數與帳本R-TIMEOUT-1之盤點表一致(新增站點須先檢查再登記)', function() {
        assert.strict.deepEqual(countOf('castTimerMs'), {
            'budgetFor.mjs': 1, //條目自帶之值
            'checkTruncation.mjs': 1, //具名參數
            'dispatchAiFallback.mjs': 1, //appliedTimeoutMs(轉接器內部結果值, 2026-11-22 排程第446項由ispint＋cint改)
            'readOwnOpt.mjs': 1, //opt.debug之一般鍵提示(排程第989項): 只以castTimerMs判「給了之timeoutMs是否有效」, 不取值; 判定與各入口下游取值同一來源
            'resolveCatalogue.mjs': 2, //providerTimeouts之值、條目自帶之值
        })
    })

    it('readTimerMs站點全集(設定物件之鍵): 各檔站點數與帳本R-TIMEOUT-1之盤點表一致', function() {
        assert.strict.deepEqual(countOf('readTimerMs'), {
            'checkAgyStdinSupport.mjs': 1,
            'createAiCaller.mjs': 1,
            'dispatchAiFallback.mjs': 2, //entryTimeout: 條目層與共用層逐層判定(各1)
            'dispatchAntigravity.mjs': 1,
            'dispatchApiAnthropic.mjs': 1,
            'dispatchApiOpenaiCompat.mjs': 1,
            'dispatchApiOpenaiResponses.mjs': 1,
            'dispatchApiTypesafeSystemone.mjs': 1,
            'dispatchClaude.mjs': 1,
            'dispatchCodex.mjs': 1,
            'dispatchOpencode.mjs': 1,
            'filterOpencodeFree.mjs': 1,
            'opencodeGoUsage.mjs': 1,
            'probeAnthropicKeys.mjs': 1,
            'quota/fetchQuotaJson.mjs': 1,
            'quota/getQuotaAntigravity.mjs': 1,
            'quota/getQuotaClaude.mjs': 1,
            'quota/getQuotaCodex.mjs': 1,
            'resolveCatalogue.mjs': 1, //opt.timeoutMs
            'runExecCli.mjs': 2, //timeoutMs與transientRetry.delayMs(交wsemi delay之計時器)
            'wkf/callAiWithFallback.mjs': 1,
            'wkf/runFanout.mjs': 1,
            'wkf/runRolePipeline.mjs': 1,
        })
    })

    it('readTimerMs與castTimerMs同一判定(輸入表逐列相同); 只讀自有鍵, 未給回預設', function() {
        let r = CASES.map((c) => [c.label, readTimerMs({ timeoutMs: c.v }, 'timeoutMs', DF)])
        assert.strict.deepEqual(r, CASES.map((c) => [c.label, castTimerMs(c.v, DF)]))
        assert.strict.deepEqual([readTimerMs({}, 'timeoutMs', null), readTimerMs(Object.create({ timeoutMs: 5 }), 'timeoutMs', 9), readTimerMs({ delayMs: 7 }, 'delayMs', 9)], [null, 9, 7])
    })

    //兩個額度閘以自己帶名稱之讀取器讀(rd.int＋TIMER_RULE), 不在上列兩表
    it('額度閘之讀者逾時: 同一判定(輸入表逐列相同); opt.debug為true時無效者提示完整路徑', function() {
        let sub = (k, v, kind) => resolveSubQuotaGate({ [k]: v }, { kind, env: {}, model: 'gemini-x' }, null, 'x', false).timeoutMs
        let dfGo = resolveQuotaGate({}).timeoutMs
        let dfSub = sub('none', 1, 'claude')
        let dfAgy = sub('none', 1, 'antigravity')
        let r = CASES.map((c) => [c.label, resolveQuotaGate({ timeoutMs: c.v }).timeoutMs, sub('timeoutMs', c.v, 'claude'), sub('antigravityTimeoutMs', c.v, 'antigravity')])
        assert.strict.deepEqual(r, CASES.map((c) => [c.label, castTimerMs(c.v, dfGo), castTimerMs(c.v, dfSub), castTimerMs(c.v, dfAgy)]))
        getOptReader.resetWarned()
        let logs = []
        resolveQuotaGate({ timeoutMs: 1.5, debug: true, funLog: (m) => logs.push(m) })
        assert.strict.deepEqual(logs.length, 1)
        assert.ok(logs[0].startsWith('[w-dispatch-ai] invalid opt.quotaGate.timeoutMs: '), logs[0])
        //訂閱類同: quotaGate與其windowMax各為一個設定物件, 各以自己之debug開啟提示
        logs.length = 0
        getOptReader.resetWarned()
        let on = { debug: true, funLog: (m) => logs.push(m.slice(0, m.indexOf(': '))) }
        resolveSubQuotaGate({ ...on, timeoutMs: 1.5, windowMax: { ...on, 'w1': 'x' } }, { kind: 'claude', env: {} }, null, 'x', false)
        assert.strict.deepEqual(['[w-dispatch-ai] invalid opt.quotaGate.timeoutMs', '[w-dispatch-ai] invalid opt.quotaGate.windowMax.w1'].map((m) => logs.includes(m)), [true, true], JSON.stringify(logs))
    })

})
