import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import readOwnOpt, { quietReader } from '../src/readOwnOpt.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import runFanout from '../src/wkf/runFanout.mjs'
import splitKeys from '../src/splitKeys.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-readOwnOptDebug.test.mjs — readOwnOpt: opt.debug為true時, 一般鍵「給了而無效」提示一則(排程第989項, 2026-12-14)
//
// 規格(dspec〈輸入參數之檢測機制〉K3、V20、K9): 一般鍵給了而無效(格式不符或讀取拋錯)視為未給(取預設、不拒絕);
//   opt.debug恰為true時提示一則(固定詞彙: 鍵名與所需格式, 不含傳入之值; 每個鍵每個行程至多一則); 未給(undefined、null)不提示;
//   嚴格鍵之拒絕訊息不變; 出口用既有診斷出口(wsemi getOptReader之rd.warn: opt.funLog(msg, { fn, reason, key })或console.warn)。
// 本檔直接呼叫readOwnOpt並以funLog收集; 另以splitKeys(純函數)驗接線。每案前重設wsemi之去重表(getOptReader.resetWarned)。


let TAG = 'unit readOwnOpt'
let SECRET = 'SECRET-VALUE-XYZ-987654321'


//七個一般鍵之表: [鍵, 所需格式描述(JSDoc同詞彙), 無效之樣本(含傳入之值之特徵串), 有效之樣本]
let GENERAL = [
    ['timeoutMs', 'an integer between 1 and 2147483647 (milliseconds)', SECRET, 5000],
    ['userAgent', 'a non-empty string', 987654321, 'ua/1.0'],
    ['originator', 'a non-empty string', { secret: SECRET }, 'orig'],
    ['providerTimeouts', 'an object of id to timeout milliseconds', SECRET, { a: 1000 }],
    ['splitSemicolon', 'a boolean', SECRET, true],
    ['stamp', 'a function', SECRET, () => 1],
    ['onReject', 'a function', SECRET, () => 1],
]
let KEYS = GENERAL.map((g) => g[0])


//一般鍵須同時列於keys與general(同實際入口之呼叫形: readOwnOpt只讀keys所列之鍵, general標示其為一般鍵); funLog直接掛在opt上(不展開, 以免觸發getter)
function collect(opt, keys = KEYS, tag = TAG) {
    let logs = []
    opt.funLog = (msg, info) => logs.push([msg, info])
    let r = readOwnOpt(tag, opt, keys, keys)
    return { r, logs }
}


describe('readOwnOpt: opt.debug之一般鍵無效提示', function() {
    cliGuard() //接線案匯入dispatchAiFallback與runFanout, 匯入圖到達依名稱起CLI之模組(帳本R-TESTGUARD-1)

    let origWarn = console.warn

    beforeEach(function() {
        getOptReader.resetWarned()
    })

    afterEach(function() {
        console.warn = origWarn
        getOptReader.resetWarned()
    })

    it('debug為true: 七個一般鍵各給了無效值即各提示一則, 訊息含鍵名與所需格式、不含傳入之值; funLog收到{ fn, reason: invalid, key }', function() {
        let r = []
        for (let [k, , bad] of GENERAL) {
            getOptReader.resetWarned()
            let { logs } = collect({ debug: true, [k]: bad })
            r.push([k, logs.length, logs.length === 1 ? logs[0][0] : null, logs.length === 1 ? logs[0][1] : null])
        }
        let rr = GENERAL.map(([k, desc]) => [k, 1, `[${TAG}] invalid opt.${k}: must be ${desc}, ignored`, { fn: TAG, reason: 'invalid', key: k }])
        assert.strict.deepEqual(r, rr)
        for (let x of r) {
            let s = JSON.stringify(x)
            assert.ok(!s.includes(SECRET) && !s.includes('987654321'), `提示不得含傳入之值(${x[0]})`)
        }
    })

    it('debug為true: 各鍵之有效值、未給(省略、undefined、null)皆不提示', function() {
        let valid = Object.fromEntries(GENERAL.map(([k, , , good]) => [k, good]))
        let a = collect({ debug: true, ...valid }).logs.length
        let b = collect({ debug: true }).logs.length
        let c = collect({ debug: true, ...Object.fromEntries(KEYS.map((k) => [k, undefined])) }).logs.length
        let d = collect({ debug: true, ...Object.fromEntries(KEYS.map((k) => [k, null])) }).logs.length
        assert.strict.deepEqual([a, b, c, d], [0, 0, 0, 0])
    })

    it('timeoutMs之界線: 0、負數、小數、超過2147483647、NaN、空字串皆為無效而提示; 1、2147483647、數字字串之可用形不提示(與castTimerMs同一判定)', function() {
        let bad = [0, -1, 1.5, 2147483648, NaN, '', 'abc', true, [], {}]
        let good = [1, 2147483647, 30000]
        let rb = bad.map((v) => {
            getOptReader.resetWarned()
            return collect({ debug: true, timeoutMs: v }).logs.length
        })
        let rg = good.map((v) => {
            getOptReader.resetWarned()
            return collect({ debug: true, timeoutMs: v }).logs.length
        })
        assert.strict.deepEqual([rb, rg], [bad.map(() => 1), good.map(() => 0)])
    })

    it('debug非true(未給、false、\'true\'、1、null)時不提示, 即使給了無效值', function() {
        let r = []
        for (let d of [undefined, false, 'true', 1, null, {}]) {
            let opt = { timeoutMs: SECRET, stamp: SECRET }
            if (d !== undefined) {
                opt.debug = d
            }
            r.push(collect(opt).logs.length)
        }
        assert.strict.deepEqual(r, [0, 0, 0, 0, 0, 0])
    })

    it('每個鍵每個行程至多一則(同tag): 重複呼叫與同一次內多讀不重複; 不同鍵各一則; 不同tag各自計; 重設去重表後可再提示', function() {
        let a = collect({ debug: true, timeoutMs: SECRET }).logs.length
        let b = collect({ debug: true, timeoutMs: SECRET }).logs.length //同tag同鍵第二次
        let c = collect({ debug: true, timeoutMs: SECRET, stamp: SECRET }).logs.map((x) => x[1].key) //timeoutMs已提示過, 只剩stamp
        let d = collect({ debug: true, timeoutMs: SECRET }, KEYS, 'unit readOwnOpt other').logs.length //不同tag
        getOptReader.resetWarned()
        let e = collect({ debug: true, timeoutMs: SECRET }).logs.length
        assert.strict.deepEqual([a, b, c, d, e], [1, 0, ['stamp'], 1, 1])
    })

    it('給了而讀取拋錯(getter拋含值之例外)之一般鍵: 視為未給、提示一則、不含例外文字; 其餘鍵與快照不受影響', function() {
        let opt = { debug: true, userAgent: 'ua/1.0' }
        Object.defineProperty(opt, 'timeoutMs', {
            enumerable: true,
            get: () => {
                throw new Error(`getter leaked ${SECRET}`)
            },
        })
        let { r, logs } = collect(opt)
        assert.strict.deepEqual([r.err, r.o.userAgent, 'timeoutMs' in r.o, logs.length, logs[0] && logs[0][1].key], ['', 'ua/1.0', false, 1, 'timeoutMs'])
        assert.ok(!JSON.stringify(logs).includes(SECRET) && !JSON.stringify(logs).includes('leaked'), '提示不得含例外文字')
    })

    it('不改變回傳: 無效之一般鍵值仍原樣留在快照(由呼叫端取預設), err為空字串, 與debug關閉時逐值相同', function() {
        let on = collect({ debug: true, timeoutMs: 'abc', stamp: 5 }).r
        getOptReader.resetWarned()
        let off = collect({ timeoutMs: 'abc', stamp: 5 }).r
        assert.strict.deepEqual([{ ...on.o }, on.err, on.bad], [{ ...off.o }, off.err, off.bad])
        assert.strict.deepEqual([on.o.timeoutMs, on.o.stamp, Object.getPrototypeOf(on.o)], ['abc', 5, null])
    })

    it('嚴格鍵之拒絕訊息不變: 嚴格鍵讀取拋錯、opt非一般物件之訊息與debug無關, 且不因debug多提示', function() {
        let opt = { debug: true }
        Object.defineProperty(opt, 'exe', {
            enumerable: true,
            get: () => {
                throw new Error(`strict leaked ${SECRET}`)
            },
        })
        let logs = []
        opt.funLog = (m, i) => logs.push([m, i])
        let a = readOwnOpt(TAG, opt, ['exe'], KEYS)
        let b = readOwnOpt(TAG, 'abc', ['exe'], KEYS)
        let c = readOwnOpt(TAG, [], ['exe'], KEYS)
        let rr = [a.err, a.bad, b.err, b.bad, c.err, c.bad]
        assert.strict.deepEqual(rr, [
            'invalid opt.exe: must be readable',
            'unreadable',
            'invalid opt: must be a readable object',
            'invalid',
            'invalid opt: must be a readable object',
            'invalid',
        ])
        assert.ok(!JSON.stringify(rr).includes(SECRET), '拒絕訊息不得含值')
        assert.strict.deepEqual(logs, [])
    })

    it('keys與general之差異(JSDoc〈只列keys者為嚴格鍵、不走debug提示〉): 同一鍵給了無效值, 列於general者提示一則、只列於keys者不提示且不拒絕; 讀取拋錯時前者視為未給、後者回錯誤; 只列於general而不在keys者, 非all模式不讀取、all模式下為opt之自有鍵則照一般鍵讀取(da1221第8項①)', function() {
        let bad = SECRET //timeoutMs之無效樣本(同GENERAL表第一列)
        let run = (keys, general, options) => {
            getOptReader.resetWarned()
            let logs = []
            let opt = { debug: true, timeoutMs: bad, funLog: (m, i) => logs.push([m, i]) }
            let r = readOwnOpt(TAG, opt, keys, general, options)
            return { r, n: logs.length, hasKey: Object.hasOwn(r.o, 'timeoutMs') }
        }
        let a = run(['timeoutMs'], ['timeoutMs']) //一般鍵: 提示一則, 值原樣留在快照
        let b = run(['timeoutMs'], []) //只列於keys: 嚴格鍵, 不提示、不拒絕(值層由下游判)
        let c = run([], ['timeoutMs']) //只列於general: 非all模式不讀取
        let d = run([], ['timeoutMs'], { all: true }) //all模式: 自有鍵照一般鍵讀取並提示
        let e = run([], [], { all: true }) //all模式且未列於general: 嚴格鍵, 讀得到、不提示
        assert.strict.deepEqual([a.n, a.hasKey, a.r.err], [1, true, ''])
        assert.strict.deepEqual([b.n, b.hasKey, b.r.err], [0, true, ''])
        assert.strict.deepEqual([c.n, c.hasKey, c.r.err], [0, false, ''])
        assert.strict.deepEqual([d.n, d.hasKey, d.r.err], [1, true, ''])
        assert.strict.deepEqual([e.n, e.hasKey, e.r.err], [0, true, ''])

        //讀取拋錯: 一般鍵視為未給(err空字串、鍵不在快照), 只列於keys者回錯誤
        let thrower = () => {
            let opt = { debug: true, funLog: () => {} } //funLog收走提示, 不污染測試輸出
            Object.defineProperty(opt, 'timeoutMs', {
                enumerable: true,
                get: () => {
                    throw new Error(`leak ${SECRET}`)
                },
            })
            return opt
        }
        getOptReader.resetWarned()
        let g = readOwnOpt(TAG, thrower(), ['timeoutMs'], ['timeoutMs'])
        let s = readOwnOpt(TAG, thrower(), ['timeoutMs'], [])
        assert.strict.deepEqual([g.err, g.bad, Object.hasOwn(g.o, 'timeoutMs')], ['', '', false])
        assert.strict.deepEqual([s.err, s.bad, Object.hasOwn(s.o, 'timeoutMs')], ['invalid opt.timeoutMs: must be readable', 'unreadable', false])
        assert.ok(!JSON.stringify([g, s]).includes(SECRET), '訊息不得含例外文字')
    })

    it('出口: 未給funLog時走console.warn(一則); 給了funLog時不走console.warn', function() {
        let warns = []
        console.warn = (...a) => warns.push(a.join(' '))
        readOwnOpt(TAG, { debug: true, timeoutMs: SECRET }, KEYS, KEYS)
        getOptReader.resetWarned()
        collect({ debug: true, timeoutMs: SECRET })
        assert.strict.deepEqual(warns, [`[${TAG}] invalid opt.timeoutMs: must be ${GENERAL[0][1]}, ignored`])
    })

    //2026-12-22 rd1458: 次數、毫秒類鍵改以wsemi rd.int讀取, 不得因此新增提示(帳本R-COUNT-1; 本套件之除錯提示只由GENERAL_FORMATS決定)
    it('quietReader: 值無效且快照含debug: true與funLog時不提示, 回預設; 有效字串回number', function() {
        let logs = []
        let warns = []
        console.warn = (...a) => warns.push(a.join(' '))
        let rd = quietReader({ debug: true, funLog: (m) => logs.push(m), maxRetries: 'x', retryDelayMs: -1, fastMs: ' 7 ' })
        let got = [rd.int('maxRetries', 0, { use: 'count', min: 0 }), rd.int('retryDelayMs', 9, { min: 1 }), rd.int('fastMs', 1, { min: 1 })]
        assert.strict.deepEqual([got, logs, warns], [[0, 9, 7], [], []])
    })

    //規格句(readOwnOpt之JSDoc): 回傳o(無原型物件)、err、bad與不可列舉之src(本次所用之讀取器); opt未給、lenient視為未給、讀取拋錯各情形皆同形
    it('回傳形狀: undefined、null、lenient之原始值與陣列得空快照; 嚴格鍵讀取拋錯得空快照與固定訊息; 各情形皆帶不可列舉之src讀取器', function() {
        let shape = (r) => [Object.keys(r), Object.getPrototypeOf(r.o), Object.keys(r.o), r.err, r.bad, typeof r.src?.int, typeof r.src?.strictInt]
        let ok = [['o', 'err', 'bad'], null, [], '', '', 'function', 'function']
        let empties = [
            readOwnOpt(TAG, undefined, []), readOwnOpt(TAG, null, []),
            readOwnOpt(TAG, 'x', [], [], { lenient: true }), readOwnOpt(TAG, [1], [], [], { lenient: true }),
        ]
        assert.strict.deepEqual(empties.map(shape), [ok, ok, ok, ok])
        let thrower = {}
        Object.defineProperty(thrower, 'k', {
            enumerable: true,
            get: () => {
                throw new Error(`leak ${SECRET}`)
            },
        })
        let bad = readOwnOpt(TAG, thrower, ['k'])
        assert.strict.deepEqual(shape(bad), [['o', 'err', 'bad'], null, [], 'invalid opt.k: must be readable', 'unreadable', 'function', 'function'])
    })

    it('接線: 入口dispatchAiFallback之minAttemptMs、cooldownMs、coolAfterFails與runFanout之minCandidates給了無效值且debug為true時不提示(整數類鍵維持不提示)', async function() {
        let logs = []
        let warns = []
        console.warn = (...a) => warns.push(a.join(' '))
        let funLog = (m) => logs.push(m)
        //不起任何實呼: 遞補層之條目kind無效(以params失敗), 工作流之名額規格非物件
        let r = await dispatchAiFallback('x', { providers: [{ id: 'none:x', kind: 'nope' }], minAttemptMs: 'x', cooldownMs: 'x', coolAfterFails: 'x', debug: true, funLog })
        let w = await runFanout({ task: 'x', agents: [null], providers: [], minCandidates: 'x', debug: true, funLog })
        assert.strict.deepEqual([r.ok, w.ok, logs, warns], [false, false, [], []])
    })

    it('接線: 入口splitKeys(只經readOwnOpt之一般鍵splitSemicolon)給了無效值且debug為true時提示一則(鍵名與格式、不含值); 有效值或debug關閉不提示; 切分結果不變', function() {
        let logs = []
        let funLog = (m, i) => logs.push([m, i])
        let a = splitKeys('a;b', { splitSemicolon: SECRET, debug: true, funLog }).keys
        let n1 = logs.length
        getOptReader.resetWarned()
        let b = splitKeys('a;b', { splitSemicolon: false, debug: true, funLog }).keys
        let c = splitKeys('a;b', { splitSemicolon: SECRET, funLog }).keys
        assert.strict.deepEqual([a, b, c, n1, logs.length], [['a', 'b'], ['a;b'], ['a', 'b'], 1, 1])
        assert.strict.deepEqual(logs[0][1], { fn: 'splitKeys', reason: 'invalid', key: 'splitSemicolon' })
        assert.ok(/^\[splitKeys\] invalid opt\.splitSemicolon: must be a boolean, ignored$/.test(logs[0][0]), '訊息為固定詞彙')
        assert.ok(!JSON.stringify(logs).includes(SECRET), '提示不得含傳入之值')
    })

})
