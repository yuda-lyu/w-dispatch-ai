import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

netGuard()


// unit-castCountOr.test.mjs — src內次數類與正整數判定站點之盤點(2026-11-22 排程第446項; 2026-12-22 rd1458改; 帳本R-COUNT-1、G17)
//
// 規格: 帳本G17與dspec〈輸入參數之檢測機制〉§11、K3(非預期之值視為未給用預設)、K4(檢測之值即使用之值)——次數類參數以wsemi iseint之use:'count'判定
// (0～4294967295之整數，數字或可無損轉數字之十進位字串)，其餘(Infinity、'0x10'、小數、負數、超過上限、包裝物件、布林、null、未給)視為未給用預設，不夾上限、不報錯。
// 不得再以ispint／isp0int／isint通過後cint(Infinity變1.79e308而近乎無限重試、'0x10'變16、超過上限者原樣通過)。
// 2026-12-22起讀設定鍵一律wsemi getOptReader之rd.int(本檔盤點); 不是設定鍵之純量用castIntOr(判定件之案見unit-castIntOr)。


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


//codeOf, 去註解後之原始碼(整行註解與行尾註解; 字串內之//極少, 本盤點只比對識別字)
function codeOf(f) {
    return fs.readFileSync(f, 'utf8').split(/\r?\n/).map((ln) => ln.replace(/\/\/.*$/, ''))
}


//relOf, 相對src之路徑(以/分隔)
let relOf = (f) => path.relative(SRC, f).replace(/\\/g, '/')


//countSites, 各檔之某樣式出現次數(0次者不列); skip為不計入之檔名
function countSites(re, skip = []) {
    let counts = {}
    for (let f of listSrc()) {
        let n = (codeOf(f).join('\n').match(re) || []).length
        if (n > 0 && !skip.includes(relOf(f))) {
            counts[relOf(f)] = n
        }
    }
    return counts
}


describe('src內次數類判定站點之盤點(R-COUNT-1)', function() {

    //舊判定(數學定義之整數, 通過後cint)不得存在於src: 次數類一律rd.int／castIntOr或就地iseint(count／index／timestamp)
    it('src內無ispint(／isp0int(／isint(／cint( 之呼叫(舊判定: Infinity變1.79e308、\'0x10\'變16、超過上限者原樣通過)', function() {
        let hits = []
        for (let f of listSrc()) {
            codeOf(f).forEach((ln, i) => {
                if (/\b(ispint|isp0int|isint|cint)\(/.test(ln) && !/import /.test(ln)) {
                    hits.push(`${relOf(f)}:${i + 1}`)
                }
            })
        }
        assert.strict.deepEqual(hits, [])
    })

    it('src內無import ispint／isp0int／isint／cint(wsemi之數學定義判斷與cint不得再作為次數類之判定)', function() {
        let hits = []
        for (let f of listSrc()) {
            codeOf(f).forEach((ln, i) => {
                if (/import\s+(ispint|isp0int|isint|cint)\s+from/.test(ln)) {
                    hits.push(`${relOf(f)}:${i + 1}`)
                }
            })
        }
        assert.strict.deepEqual(hits, [])
    })

    //使用者2026-12-22: rd.int能做到之事不再以自寫函數重複——舊自寫判定件不得復活
    it('舊自寫判定件castPintOr／castCountOr已移除(檔案與呼叫皆無)', function() {
        let files = listSrc().map(relOf).filter((f) => /cast(Pint|Count)Or\.mjs$/.test(f))
        assert.strict.deepEqual(files, [])
        assert.strict.deepEqual(countSites(/cast(Pint|Count)Or\(/g), {})
    })

    //rd.int站點全集: 盤點時之基準, 新增或移除站點須先檢查再於帳本R-COUNT-1登記並改此表
    it('rd.int站點全集: 各檔站點數與帳本R-COUNT-1之盤點表一致(新增站點須先檢查再登記)', function() {
        let want = {
            'attemptDeadline.mjs': 2, //minAttemptMs、entryTimeoutMs
            'cooling.mjs': 4, //cooldownMs、cooldownMaxMs(coolCfgOf)、coolEntry與coolingOf之cooldownMs
            'createAiCaller.mjs': 1, //建構budgetMs
            'dispatchAiFallback.mjs': 3, //minAttemptMs、cooldownMs、coolAfterFails
            'dispatchApiAnthropic.mjs': 2, //maxRetries、retryDelayMs
            'dispatchApiOpenaiCompat.mjs': 2,
            'dispatchApiOpenaiResponses.mjs': 2,
            'dispatchApiTypesafeSystemone.mjs': 2,
            'goQuotaGate.mjs': 1, //timeoutMs(TIMER_RULE; 帳本R-TIMEOUT-1)
            'quota/fetchQuotaJson.mjs': 1, //maxBodyBytes
            'runExecCli.mjs': 3, //transientRetry之fastMs、maxRetries、retryDelayMs
            'subQuotaGate.mjs': 2, //timeoutMs、antigravityTimeoutMs(TIMER_RULE; 帳本R-TIMEOUT-1)
            'wkf/parseIndexList.mjs': 3, //min、max、topN
            'wkf/runFanout.mjs': 1, //minCandidates
        }
        assert.strict.deepEqual(countSites(/\.int\('/g, ['readOwnOpt.mjs']), want)
    })

    //決定刪除時機之整數鍵, 給了而無效即拒(dspec〈輸入參數之檢測機制〉§11)
    it('rd.strictInt站點全集: createUsageCounter之keepDays(決定刪除哪些舊日)與cooling之cooldownMaxMs(決定冷卻紀錄之清除時機)', function() {
        assert.strict.deepEqual(countSites(/\.strictInt\('/g), { 'cooling.mjs': 1, 'wkf/createUsageCounter.mjs': 1 })
    })

    it('castIntOr站點全集(不是設定鍵之純量): 各檔站點數與帳本R-COUNT-1之盤點表一致', function() {
        let want = {
            'gateHints.mjs': 2, //兩來源之minAttemptMs
            'outputTokenMax.mjs': 1, //輸出token上限
            'wkf/createUsageCounter.mjs': 1, //bump之n
            'wkf/makeArrayCoverageValidator.mjs': 1, //maxLengths之各欄上限
        }
        assert.strict.deepEqual(countSites(/castIntOr\(/g, ['castIntOr.mjs']), want)
    })

    //maxRetries之讀取: 凡讀取opt.maxRetries之值者一律rd.int(…, { use: 'count', min: 0 }), 不得另有判定
    it('maxRetries之讀取站點固定為rd.int(\'maxRetries\', 0, { use: \'count\', min: 0 })(REST四家與runExecCli; CLI四家經runExecCli)', function() {
        let reads = []
        for (let f of listSrc()) {
            codeOf(f).forEach((ln) => {
                if (/(\.int\(|get\([^)]*)'maxRetries'/.test(ln)) {
                    reads.push([relOf(f), ln.trim()])
                }
            })
        }
        let one = 'let maxRetries = rd.int(\'maxRetries\', 0, { use: \'count\', min: 0 })'
        let want = [
            ['dispatchApiAnthropic.mjs', one],
            ['dispatchApiOpenaiCompat.mjs', one],
            ['dispatchApiOpenaiResponses.mjs', one],
            ['dispatchApiTypesafeSystemone.mjs', one],
            ['runExecCli.mjs', one],
        ]
        assert.strict.deepEqual(reads, want)
    })

    //runExecCli轉交execCli之maxRetries為採用值(K4): base.maxRetries
    it('runExecCli以採用值(而非呼叫端原值)轉交execCli之maxRetries(K4: 檢測之值即使用之值)', function() {
        let code = codeOf(path.join(SRC, 'runExecCli.mjs')).join('\n')
        assert.strict.deepEqual(/base\.maxRetries\s*=\s*maxRetries\b/.test(code), true)
    })

    //游標與時間戳: 以就地iseint(index／timestamp)判定並用轉換值
    it('遞補層之游標與金鑰冷卻時間戳為就地iseint(index／timestamp)判定', function() {
        let code = codeOf(path.join(SRC, 'dispatchAiFallback.mjs')).join('\n')
        assert.strict.deepEqual([
            /iseint\(c, \{ use: 'index' \}\)/.test(code),
            /iseint\(ts, \{ use: 'timestamp', min: 1 \}\)/.test(code),
            /castTimerMs\(r\.appliedTimeoutMs, null\)/.test(code),
        ], [true, true, true])
    })

})
