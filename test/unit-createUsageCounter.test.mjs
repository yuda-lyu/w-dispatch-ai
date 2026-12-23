import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'

netGuard()


//產物落test/tmp/(同fakeCliForTest慣例), 測試結束清除
let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tmp', 'usage-counter')


describe('createUsageCounter', function() {

    before(function() {
        fs.mkdirSync(FD, { recursive: true })
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch (e) {}
    })

    it('file與dir皆缺時throw(組裝期設定錯誤fail fast)', function() {
        assert.throws(() => createUsageCounter(), { message: 'createUsageCounter: file or dir is required' })
    })

    it('onEvent只於try事件記帳, 依keyOf(預設keyId)分鍵累加', function() {
        let usage = createUsageCounter({ dir: FD, name: 'u1.json', getDate: () => '2026-08-18' })
        usage.onEvent({ type: 'try', providerId: 'agnes:agnes-2.5-flash', keyIndex: 0, keyId: 'agnes:agnes-2.5-flash#0' })
        usage.onEvent({ type: 'try', providerId: 'agnes:agnes-2.5-flash', keyIndex: 0, keyId: 'agnes:agnes-2.5-flash#0' })
        usage.onEvent({ type: 'try', providerId: 'claude:sonnet', keyIndex: null, keyId: 'claude:sonnet' })
        usage.onEvent({ type: 'ok', providerId: 'claude:sonnet', keyIndex: null, keyId: 'claude:sonnet' }) //非try不記
        usage.onEvent({ type: 'next-key', providerId: 'x', keyId: 'x#0' }) //非try不記
        let r = usage.today()
        let rr = { today: '2026-08-18', byKey: { 'agnes:agnes-2.5-flash#0': 2, 'claude:sonnet': 1 }, total: 3 }
        assert.strict.deepEqual(r, rr)
    })

    it('keyOf可改計帳粒度(記到條目), bump可手動累加', function() {
        let usage = createUsageCounter({ dir: FD, name: 'u2.json', getDate: () => '2026-08-18', keyOf: (ev) => ev.providerId })
        usage.onEvent({ type: 'try', providerId: 'agnes:agnes-2.5-flash', keyId: 'agnes:agnes-2.5-flash#0' })
        usage.onEvent({ type: 'try', providerId: 'agnes:agnes-2.5-flash', keyId: 'agnes:agnes-2.5-flash#1' }) //不同金鑰同條目
        usage.bump('manual-key', 5)
        let r = usage.today()
        let rr = { today: '2026-08-18', byKey: { 'agnes:agnes-2.5-flash': 2, 'manual-key': 5 }, total: 7 }
        assert.strict.deepEqual(r, rr)
    })

    it('逐日分桶且只保留最近keepDays天', function() {
        let day = '2026-08-01'
        let usage = createUsageCounter({ dir: FD, name: 'u3.json', getDate: () => day, keepDays: 2 })
        usage.bump('k')
        day = '2026-08-02'
        usage.bump('k')
        day = '2026-08-03'
        usage.bump('k')
        let onDisk = JSON.parse(fs.readFileSync(usage.file, 'utf8'))
        let r = [Object.keys(onDisk).sort(), usage.today()]
        let rr = [['2026-08-02', '2026-08-03'], { today: '2026-08-03', byKey: { k: 1 }, total: 1 }] //08-01已被修剪
        assert.strict.deepEqual(r, rr)
    })

    //---------- keepDays(2026-12-22 rd1458): 它決定刪除哪些舊日, 給了而無效即拒(dspec〈輸入參數之檢測機制〉§11之K3例外) ----------

    let KEEP_MSG = 'invalid opt.keepDays: must be an integer between 1 and 4294967295'

    //寫入count天(2026-08-01起逐日一筆), 回傳檔內日鍵數
    let daysKept = (name, keepDaysOpt, count = 20) => {
        let day = '2026-08-01'
        let usage = createUsageCounter({ ...keepDaysOpt, dir: FD, name, getDate: () => day })
        for (let i = 1; i <= count; i++) {
            day = `2026-08-${String(i).padStart(2, '0')}`
            usage.bump('k')
        }
        return Object.keys(JSON.parse(fs.readFileSync(usage.file, 'utf8'))).length
    }

    it('keepDays未給、undefined、null為14天; 合法整數與其十進位數字字串採用轉換值(1、2、\' 3 \'、4294967295)', function() {
        let r = [
            daysKept('k-absent.json', {}),
            daysKept('k-undef.json', { keepDays: undefined }),
            daysKept('k-null.json', { keepDays: null }),
            daysKept('k-1.json', { keepDays: 1 }),
            daysKept('k-2.json', { keepDays: 2 }),
            daysKept('k-s3.json', { keepDays: ' 3 ' }),
            daysKept('k-max.json', { keepDays: 4294967295 }),
        ]
        assert.strict.deepEqual(r, [14, 14, 14, 1, 2, 3, 20])
    })

    //無效值逐列一案(任務書第二節之表逐列: 0、負數、小數、NaN、Infinity、'0x1'、''、'abc'、布林、物件、陣列、超過上限)
    // eslint-disable-next-line no-new-wrappers
    let bads = [0, -0, -1, 1.5, '1.5', NaN, Infinity, -Infinity, '0x1', '', ' ', 'abc', '90d', true, false, {}, { n: 7 }, [], [7], 4294967296, '4294967296', 1e10, new Number(7), 7n, Symbol('s'), () => 7]
    for (let [i, keepDays] of bads.entries()) {
        let label = typeof keepDays === 'string' ? JSON.stringify(keepDays) : String(typeof keepDays === 'object' ? JSON.stringify(keepDays) : keepDays)
        it(`keepDays給了而無效(#${i} ${typeof keepDays} ${label}): 建立時即拋固定訊息(不帶傳入之值), 既有用量檔逐位不動、不新增任何檔`, function() {
            let file = path.join(FD, `keep-guard-${i}.json`)
            let seed = JSON.stringify(Object.fromEntries(Array.from({ length: 30 }, (_, d) => [`2026-07-${String(d + 1).padStart(2, '0')}`, { k: 1 }])))
            fs.writeFileSync(file, seed)
            let before = fs.readdirSync(FD).sort()
            assert.throws(() => createUsageCounter({ file, keepDays }), { message: KEEP_MSG })
            assert.strict.deepEqual([fs.readFileSync(file, 'utf8') === seed, fs.readdirSync(FD).sort()], [true, before])
        })
    }

    it('keepDays讀取拋錯(存取器、Proxy之getOwnPropertyDescriptor陷阱)同訊息拋錯, 不轉述例外文字', function() {
        let accessor = {
            dir: FD,
            name: 'k-acc.json',
            get keepDays() {
                throw new Error('sk-secret')
            },
        }
        let proxy = new Proxy({ dir: FD, name: 'k-proxy.json', keepDays: 3 }, {
            getOwnPropertyDescriptor: (t, k) => {
                if (k === 'keepDays') {
                    throw new Error('sk-secret')
                }
                return Reflect.getOwnPropertyDescriptor(t, k)
            },
        })
        assert.throws(() => createUsageCounter(accessor), { message: KEEP_MSG })
        assert.throws(() => createUsageCounter(proxy), { message: KEEP_MSG })
    })

    it('keepDays之存取器只呼叫一次(與入口之快照共用同一次讀取)', function() {
        let n = 0
        let opt = {
            dir: FD,
            name: 'k-once.json',
            get keepDays() {
                n++
                return 2
            },
        }
        createUsageCounter(opt)
        assert.strict.deepEqual(n, 1)
    })

    it('keepDays無效而file、dir皆缺: 先報file or dir is required(訊息次序同修前); 他鍵不可讀照舊以createUsageCounter前綴回報', function() {
        assert.throws(() => createUsageCounter({ keepDays: 'x' }), { message: 'createUsageCounter: file or dir is required' })
        let opt = {
            dir: FD,
            keepDays: 'x',
            get keyOf() {
                throw new Error('boom')
            },
        }
        assert.throws(() => createUsageCounter(opt), { message: 'createUsageCounter: invalid opt.keyOf: must be readable' })
    })

    it('跨計數器實例讀同一檔(模擬下一次行程)', function() {
        let usage1 = createUsageCounter({ dir: FD, name: 'u4.json', getDate: () => '2026-08-18' })
        usage1.bump('k1')
        let usage2 = createUsageCounter({ dir: FD, name: 'u4.json', getDate: () => '2026-08-18' })
        usage2.bump('k1')
        let r = usage2.today()
        let rr = { today: '2026-08-18', byKey: { k1: 2 }, total: 2 }
        assert.strict.deepEqual(r, rr)
    })

})
