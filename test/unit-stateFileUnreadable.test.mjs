import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import createFileStore from '../src/wkf/createFileStore.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import fakeServerForDeadlineTest from './tools/fakeServerForDeadlineTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-stateFileUnreadable.test.mjs — 狀態檔暫時讀不到或寫不進去時, 不得當成沒有資料而覆寫(帳本 sgud/rule/rulebook_da1472.md R-STATEREAD-1)
//
// 規格:
//   R 讀取結果分三類: 不存在(ENOENT、ENOTDIR)與內容毀損(非JSON、非物件)為空, 下一次寫入照舊取代; 其餘讀取失敗為讀不到, 同步短暫重試(等待合計不超過約100毫秒)後仍讀不到者不得當成空。
//   U createUsageCounter: 讀不到或寫入失敗時, 增量留在待併紀錄(同一檔之各計數器共用), 之後bump或today讀得到時併入再寫; 檔案原有內容不減、恢復後數字正確、不重複計;
//     today含尚未寫入者; keepDays之裁剪只於bump寫入時作用(刪去最舊之日), today寫回時不刪去任何日期; 日期與計帳鍵只以自有屬性讀寫, 不寫到Object.prototype。
//   S createFileStore: 讀不到時保留記憶體內容且不更新簽章; 首次即讀不到者之後set前先再讀, 以檔案內容為底併上本行程改過者; 仍讀不到則不寫檔; 寫入失敗不更新簽章;
//     get恆回同一物件(未曾get即以不可擴充之物件set者, 為其淺層複本)。
//   N 正常情形之寫入次數與內容不變; get、set、onEvent、bump、today皆不拋錯。
// 失敗以替換fs之方法模擬(只對本案之狀態檔生效, 其他路徑照常; 每案斷言確有命中); 重試之等待以替換Atomics.wait略過並記錄毫秒數。真實占用另以子行程不共用開檔驗(Windows)。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'state-unreadable')
let HOLDER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tools', 'holdFileForTest.mjs')


//CODES, 讀取失敗之種類(''為沒有錯誤碼之錯誤)
let CODES = ['EBUSY', 'EPERM', 'EACCES', 'UNKNOWN', '']
let errOf = (code) => Object.assign(new Error('mock failure'), code === '' ? {} : { code, syscall: 'mock' })


//TIMINGS, 失敗之時點: 名稱 → (第幾次讀取)=>是否失敗; 每次作業最多讀4次(首讀加3次重試)
let TIMINGS = [
    ['第1次', (i) => i === 1],
    ...Array.from({ length: 11 }, (_, k) => [`第${k + 2}次`, (i) => i === k + 2]),
    ['最初連續4次(首次作業讀不到)', (i) => i <= 4],
    ['第2次起連續4次', (i) => i >= 2 && i <= 5],
    ['最初連續9次(跨多次作業)', (i) => i <= 9],
    ['連續5至12次', (i) => i >= 5 && i <= 12],
    ['永遠', () => true],
]


//restore, 目前生效之替身之還原函數; 每案結束一律還原
let restore = null


//inject, 對狀態檔fp替換fs之讀取、取狀態、改名(原子寫入之就位); faults各鍵為(第幾次)=>錯誤或null。
//  回傳n(read、stat、rename為各作業之嘗試次數, wrote為改名成功即寫成之次數)、hits(替身所致之失敗次數)、waits(同步等待之毫秒)、org(原函數)、off(還原)
//  改名因本機他行程短暫占用而失敗(非替身所致)時, 寫檔會等待後重試: 嘗試次數隨之增加, 故斷言寫幾次用wrote, 斷言完全沒有嘗試寫檔才用rename;
//  緊接該次失敗之等待照實等待(略過則各次重試於瞬間用盡而寫檔失敗), 不記入waits
let inject = (fp, faults = {}) => {
    assert.equal(restore, null, '前一個替身尚未還原')
    let org = { readFileSync: fs.readFileSync, statSync: fs.statSync, renameSync: fs.renameSync }
    let orgWait = Atomics.wait
    let n = { read: 0, stat: 0, rename: 0, wrote: 0 }
    let hits = { read: 0, stat: 0, rename: 0 }
    let waits = []
    let busy = false //前一次對狀態檔之作業是否為真實占用所致之改名失敗
    let wrap = (name, kind, argIndex) => {
        fs[name] = (...a) => {
            if (typeof a[argIndex] !== 'string' || path.resolve(a[argIndex]) !== fp) {
                return org[name].apply(fs, a)
            }
            busy = false
            n[kind]++
            let e = faults[kind] ? faults[kind](n[kind]) : null
            if (e) {
                hits[kind]++
                throw e
            }
            busy = kind === 'rename'
            let r = org[name].apply(fs, a) //拋錯者busy留為true
            if (kind === 'rename') {
                n.wrote++
                busy = false
            }
            return r
        }
    }
    wrap('readFileSync', 'read', 0)
    wrap('statSync', 'stat', 0)
    wrap('renameSync', 'rename', 1)
    Atomics.wait = (ta, i, v, ms) => {
        if (busy) {
            busy = false
            return orgWait.call(Atomics, ta, i, v, ms)
        }
        waits.push(ms)
        return 'timed-out'
    }
    restore = () => {
        Object.assign(fs, org)
        Atomics.wait = orgWait
        restore = null
    }
    return { n, hits, waits, org, off: () => restore() }
}

let always = (code) => () => errOf(code)


//各案各用一個新檔名(行程內共用狀態以路徑為鍵)
let seq = 0
let newFile = () => {
    seq++
    return path.join(FD, `s${seq}.json`)
}
let disk = (fp) => JSON.parse(fs.readFileSync(fp, 'utf8'))
let noAt = (o) => {
    let { at, ...rest } = o
    return rest
}


describe('unit-stateFileUnreadable', function() {

    cliGuard()

    before(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        fs.mkdirSync(FD, { recursive: true })
    })

    afterEach(function() {
        if (restore !== null) {
            restore()
        }
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD)) //test/_tmp已空才移除
        }
        catch {}
    })


    describe('R 讀取結果之分類與重試', function() {

        it('R1 不存在、內容毀損、非物件: 只讀1次、不等待, 視為空, 下一次寫入照舊取代', function() {
            for (let text of [null, '{ not json', '', '[1,2]', '"x"', 'null', '5']) {
                for (let site of ['usage', 'store']) {
                    let fp = newFile()
                    if (text !== null) {
                        fs.writeFileSync(fp, text)
                    }
                    let m = inject(fp)
                    let got = null
                    if (site === 'usage') {
                        let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
                        got = u.today().byKey
                        assert.deepEqual([m.n.read, m.waits], [1, []], `${site} ${text}`)
                        u.bump('a')
                    }
                    else {
                        let s = createFileStore({ file: fp })
                        got = s.get()
                        assert.deepEqual([m.n.read, m.waits], [1, []], `${site} ${text}`)
                        got = { ...got }
                        s.set({ cursors: { a: 1 } })
                    }
                    m.off()
                    assert.deepEqual([got, noAt(disk(fp))], [{}, site === 'usage' ? { '2026-12-03': { a: 1 } } : { cursors: { a: 1 } }], `${site} ${text}`)
                }
            }
        })

        it('R2 上層路徑是檔案(ENOTDIR): 視為沒有資料, 不重試', function() {
            for (let make of [(fp) => createUsageCounter({ file: fp }).today().byKey, (fp) => createFileStore({ file: fp }).get()]) {
                let fp = newFile()
                let m = inject(fp, { read: always('ENOTDIR'), stat: always('ENOTDIR') })
                assert.deepEqual([make(fp), m.hits.read, m.waits], [{}, 1, []])
                m.off()
            }
        })

        it('R3 讀不到: 每次作業最多讀4次, 等待合計不超過100毫秒; 途中讀得到即不再等; 資料夾(EISDIR)亦為讀不到', function() {
            for (let code of [...CODES, 'EISDIR', 'EMFILE']) {
                let fp = newFile()
                fs.writeFileSync(fp, '{"2026-12-03":{"a":5}}')
                let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
                let m = inject(fp, { read: always(code) })
                assert.deepEqual(u.today().total, 0)
                let sum = m.waits.reduce((a, b) => a + b, 0)
                assert.deepEqual([m.n.read, m.waits.length, sum > 0 && sum <= 100, m.waits.every((ms) => ms > 0)], [4, 3, true, true], code)
                m.off()
                m = inject(fp, { read: (i) => (i <= 2 ? errOf(code) : null) })
                assert.deepEqual([u.today().total, m.n.read, m.waits.length], [5, 3, 2], code)
                m.off()
            }
        })

        it('R4 執行環境不能同步等待: 不重試、不拋錯, 視為讀不到', function() {
            let fp = newFile()
            fs.writeFileSync(fp, '{"2026-12-03":{"a":5}}')
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let m = inject(fp, { read: always('EBUSY') })
            Atomics.wait = () => {
                throw new TypeError('Atomics.wait cannot be called in this context')
            }
            u.bump('a')
            assert.deepEqual([m.n.read, u.today().total], [1, 1])
            m.off()
            u.bump('a')
            assert.deepEqual(disk(fp), { '2026-12-03': { a: 7 } })
        })

    })


    describe('U createUsageCounter', function() {

        let SEED = { '2026-12-01': { a: 5 }, '2026-12-02': { a: 1, b: 2 }, '2026-12-03': { b: 7 } }
        let SEED_TEXT = JSON.stringify(SEED, null, 2)

        for (let [label, hit] of TIMINGS) {
            it(`U1 讀取失敗於${label}: 檔案原有內容不減, 恢復後數字正確、不重複計(五種錯誤各一輪)`, function() {
                for (let code of CODES) {
                    let fp = newFile()
                    fs.writeFileSync(fp, SEED_TEXT)
                    let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
                    let m = inject(fp, { read: (i) => (hit(i) ? errOf(code) : null) })
                    let want = { b: 7 } //今日應有之數(oracle自行累加)
                    let ops = [
                        ['a', 1, () => u.bump('a')],
                        ['b', 3, () => u.bump('b', 3)],
                        ['c', 1, () => u.onEvent({ type: 'try', keyId: 'c' })],
                        ['a', 2, () => u.bump('a', 2)],
                    ]
                    for (let [k, n, act] of ops) {
                        act()
                        want[k] = (want[k] || 0) + n
                        let t = u.today().byKey //讀得到者含檔案與待併, 讀不到者只含待併; 皆不多於應有之數
                        assert.equal(Object.keys(t).every((x) => t[x] <= want[x]), true, `${code} today多計`)
                    }
                    m.off()

                    //替身移除、尚未再寫入: 前兩日逐字不變, 今日原有之b不減
                    let d = disk(fp)
                    assert.deepEqual([d['2026-12-01'], d['2026-12-02'], d['2026-12-03'].b >= 7], [SEED['2026-12-01'], SEED['2026-12-02'], true], code)

                    //恢復: today已含全部, 再寫一筆後檔案恰為應有之數
                    assert.deepEqual(u.today(), { today: '2026-12-03', byKey: want, total: want.a + want.b + want.c }, code)
                    u.bump('d')
                    assert.deepEqual(disk(fp), { ...SEED, '2026-12-03': { ...want, d: 1 } }, code)
                }
            })
        }

        it('U2 一直讀不到: 檔案逐位元不變、不嘗試寫檔; today回尚未寫入者; 恢復後today即寫回, 只寫1次', function() {
            let fp = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let m = inject(fp, { read: always('EBUSY') })
            u.bump('a')
            u.bump('a', 4)
            u.bump('b')
            assert.deepEqual([u.today(), m.n.rename], [{ today: '2026-12-03', byKey: { a: 5, b: 1 }, total: 6 }, 0])
            m.off()
            assert.equal(fs.readFileSync(fp, 'utf8'), SEED_TEXT)
            m = inject(fp)
            let t = [u.today(), u.today()]
            assert.deepEqual([t, m.n.wrote], [Array(2).fill({ today: '2026-12-03', byKey: { b: 8, a: 5 }, total: 13 }), 1])
            m.off()
            assert.deepEqual(disk(fp), { ...SEED, '2026-12-03': { b: 8, a: 5 } })
        })

        it('U3 寫入失敗: 檔案不變, 增量保留; today含之; 之後寫成時補上且不重複', function() {
            let fp = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let m = inject(fp, { rename: always('EPERM') })
            u.bump('a')
            u.bump('a')
            assert.deepEqual([u.today().byKey, m.hits.rename > 0], [{ b: 7, a: 2 }, true])
            m.off()
            assert.equal(fs.readFileSync(fp, 'utf8'), SEED_TEXT)
            u.bump('a')
            u.bump('a')
            assert.deepEqual(disk(fp), { ...SEED, '2026-12-03': { b: 7, a: 4 } })
        })

        it('U4 同一檔之多個計數器共用待併紀錄(相對與絕對路徑亦同), 只併入一次; 不同檔互不影響', function() {
            let fp = newFile()
            let other = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            let day = { getDate: () => '2026-12-03' }
            let u1 = createUsageCounter({ file: fp, ...day })
            let u2 = createUsageCounter({ file: path.relative(process.cwd(), fp), ...day })
            let u3 = createUsageCounter({ file: other, ...day })
            let m = inject(fp, { read: always('EPERM') })
            u1.bump('a')
            u2.bump('a', 2)
            u3.bump('z')
            assert.deepEqual([u1.today().byKey, u2.today().byKey, disk(other)], [{ a: 3 }, { a: 3 }, { '2026-12-03': { z: 1 } }])
            m.off()
            u2.bump('b')
            u1.bump('b')
            assert.deepEqual([disk(fp), disk(other)], [{ ...SEED, '2026-12-03': { b: 9, a: 3 } }, { '2026-12-03': { z: 1 } }])
        })

        it('U5 待併期間跨日: 各日之增量記入各自之日; keepDays之裁剪只在寫入時作用', function() {
            let fp = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            let day = '2026-12-03'
            let u = createUsageCounter({ file: fp, getDate: () => day, keepDays: 3 })
            let m = inject(fp, { read: always('EACCES') })
            u.bump('a')
            day = '2026-12-04'
            u.bump('a', 2)
            assert.deepEqual(u.today(), { today: '2026-12-04', byKey: { a: 2 }, total: 2 })
            m.off()
            assert.equal(fs.readFileSync(fp, 'utf8'), SEED_TEXT) //未寫入即未裁剪
            u.bump('a')
            assert.deepEqual(disk(fp), { '2026-12-02': SEED['2026-12-02'], '2026-12-03': { b: 7, a: 1 }, '2026-12-04': { a: 3 } })
        })

        it('U6 讀不到期間檔案被他行程改寫: 恢復後以檔案當時之內容為底併入', function() {
            let fp = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let m = inject(fp, { read: always('EBUSY') })
            u.bump('b')
            m.off()
            fs.writeFileSync(fp, JSON.stringify({ ...SEED, '2026-12-03': { b: 20, w: 1 } }))
            u.bump('b')
            assert.deepEqual(disk(fp), { ...SEED, '2026-12-03': { b: 22, w: 1 } })
        })

        it('U7 查詢者之keepDays小於記帳者(未給而為14): 讀取或寫入失敗後, 查詢者之today補寫未寫入之增量而不刪去任何日期; 其後記帳者照自己之keepDays裁剪', function() {
            for (let kind of ['read', 'rename']) {
                let fp = newFile()
                let seed = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`2026-11-${String(i + 1).padStart(2, '0')}`, { a: i + 1 }]))
                fs.writeFileSync(fp, JSON.stringify(seed))
                let getDate = () => '2026-12-01'
                let writer = createUsageCounter({ file: fp, keepDays: 30, getDate })
                let viewer = createUsageCounter({ file: fp, getDate })
                let m = inject(fp, { [kind]: always('EPERM') })
                writer.bump('b', 3)
                assert.equal(m.hits[kind] > 0, true)
                m.off()
                assert.deepEqual(disk(fp), seed, kind)
                assert.deepEqual(viewer.today(), { today: '2026-12-01', byKey: { b: 3 }, total: 3 }, kind)
                assert.deepEqual(disk(fp), { ...seed, '2026-12-01': { b: 3 } }, kind) //31日皆在, 且已寫回
                writer.bump('b')
                let { '2026-11-01': oldest, ...rest } = seed
                assert.deepEqual([oldest, disk(fp)], [{ a: 1 }, { ...rest, '2026-12-01': { b: 4 } }], kind)
            }
        })

        it('U8 待併增量之日期早於檔案既有者(日期往回): 裁去者為最舊之日, 不是最後併入之日或檔案內較新之日', function() {
            for (let [inFile, back, left] of [
                [['2026-12-02', '2026-12-03', '2026-12-04'], '2026-11-30', ['2026-12-02', '2026-12-03', '2026-12-04']],
                [['2026-11-29', '2026-12-03', '2026-12-04'], '2026-12-01', ['2026-12-01', '2026-12-03', '2026-12-04']],
            ]) {
                let fp = newFile()
                fs.writeFileSync(fp, JSON.stringify(Object.fromEntries(inFile.map((d) => [d, { a: 1 }]))))
                let day = back
                let u = createUsageCounter({ file: fp, getDate: () => day, keepDays: 3 })
                let m = inject(fp, { read: always('EBUSY') })
                u.bump('a')
                m.off()
                day = '2026-12-04'
                u.bump('a')
                assert.deepEqual(disk(fp), Object.fromEntries(left.map((d) => [d, { a: d === day ? 2 : 1 }])), back)
            }
        })

        it('U9 日期或計帳鍵與原型成員同名(__proto__、constructor等): 照一般鍵計數並寫入檔案, 不寫到Object.prototype, 原型上之值不當成既有之數', function() {
            let ownOf = () => Object.getOwnPropertyNames(Object.prototype).sort()
            let names = ownOf()
            try {
                for (let day of ['__proto__', 'constructor', 'toString', '2026-12-03']) {
                    for (let key of ['__proto__', 'constructor', 'zzkey']) {
                        let label = `${day} ${key}`
                        let fp = newFile()
                        let u = createUsageCounter({ file: fp, getDate: () => day })
                        let t = u.today()
                        assert.deepEqual([t.byKey === Object.prototype, Object.entries(t.byKey), t.total], [false, [], 0], label)
                        u.bump(key, 2)
                        u.onEvent({ type: 'try', keyId: key })
                        assert.deepEqual(ownOf(), names, label)
                        t = u.today()
                        assert.deepEqual([Object.entries(t.byKey), t.total], [[[key, 3]], 3], label)
                        assert.equal(fs.readFileSync(fp, 'utf8'), `{\n  "${day}": {\n    "${key}": 3\n  }\n}`, label)
                    }
                }

                //原型被加上同名之日期與鍵: 不列入計數
                // eslint-disable-next-line no-extend-native -- 刻意污染原型以驗防護, finally內還原
                Object.defineProperty(Object.prototype, 'zzday', { value: { a: 9 }, writable: true, configurable: true })
                // eslint-disable-next-line no-extend-native -- 刻意污染原型以驗防護, finally內還原
                Object.defineProperty(Object.prototype, 'zzkey', { value: 5, writable: true, configurable: true })
                let u = createUsageCounter({ file: newFile(), getDate: () => 'zzday' })
                let r = [u.today().total]
                u.bump('a')
                u.bump('zzkey')
                r.push(u.today())
                assert.deepEqual(r, [0, { today: 'zzday', byKey: { a: 1, zzkey: 1 }, total: 2 }])
                assert.deepEqual(Object.prototype.zzday, { a: 9 })
            }
            finally {
                for (let k of ownOf()) {
                    if (!names.includes(k)) {
                        delete Object.prototype[k]
                    }
                }
            }
        })

    })


    describe('S createFileStore', function() {

        let rec = (n) => ({ at: 1000 + n, n, reason: 'timeout' })
        let SEED = { cursors: { g: 2 }, cooling: { x: rec(1), w: rec(2) }, quota: { claude: { until: '2026-12-31T00:00:00.000Z' } }, zz: { future: [1] }, at: 'T0' }
        let SEED_TEXT = JSON.stringify(SEED, null, 2)
        let seed = () => {
            let fp = newFile()
            fs.writeFileSync(fp, SEED_TEXT)
            return fp
        }

        //useAs, 同dispatchAiFallback之用法: 取得後補齊缺少之成員, 其後就地修改, 再以同一物件set
        let useAs = (s) => {
            let st = s.get()
            st.cursors = st.cursors || {}
            st.cooling = st.cooling || {}
            return st
        }

        //byOther, 他行程讀出檔案、改動後寫回(不經替身)
        let byOther = (fp, m, change) => {
            let d = JSON.parse(m.org.readFileSync(fp, 'utf8'))
            change(d)
            fs.writeFileSync(fp, JSON.stringify(d))
        }

        for (let [label, hit] of TIMINGS) {
            it(`S1 讀取失敗於${label}: 檔案原有內容與他行程所加者皆不減, 恢復後含本行程全部改動, get恆回同一物件(五種錯誤各一輪)`, function() {
                for (let code of CODES) {
                    let fp = seed()
                    let s = createFileStore({ file: fp, stamp: () => 'T1' })
                    let m = inject(fp, { read: (i) => (hit(i) ? errOf(code) : null) })
                    let objs = new Set()
                    let cooling = { ...SEED.cooling }
                    for (let i = 1; i <= 4; i++) {
                        let st = useAs(s)
                        objs.add(st)
                        st.cooling[`p${i}`] = rec(10 + i)
                        cooling[`p${i}`] = rec(10 + i)
                        s.set(st)
                        byOther(fp, m, (d) => { //每輪之間由他行程增加一個條目, 使下一輪之get須重讀
                            d.cooling[`o${i}`] = rec(20 + i)
                        })
                        cooling[`o${i}`] = rec(20 + i)
                    }
                    m.off()
                    let left = noAt(disk(fp))
                    assert.deepEqual([left.cursors, left.quota, left.zz, left.cooling.x, left.cooling.w], [SEED.cursors, SEED.quota, SEED.zz, rec(1), rec(2)], code)
                    objs.add(useAs(s))
                    s.set(s.get())
                    let want = { ...noAt(SEED), cooling }
                    assert.deepEqual([noAt(disk(fp)), s.get(), objs.size], [want, want, 1], code)
                }
            })
        }

        it('S2 首次即讀不到: get回空物件; 其後set仍讀不到者不寫檔(逐位元不變), 改動留在記憶體; 讀得到時以檔案為底併入, 持有巢狀物件者亦看到檔案之條目', function() {
            let fp = seed()
            let s = createFileStore({ file: fp, stamp: () => 'T1' })
            let m = inject(fp, { read: always('EBUSY') })
            let st = s.get()
            assert.deepEqual(st, {})
            useAs(s)
            let cooling = st.cooling
            cooling.y = rec(9)
            st.cursors.g = 5
            s.set(st)
            assert.deepEqual([m.n.rename, s.get() === st, st], [0, true, { cursors: { g: 5 }, cooling: { y: rec(9) } }])
            m.off()
            assert.equal(fs.readFileSync(fp, 'utf8'), SEED_TEXT)
            s.set(st)
            let want = { ...noAt(SEED), cursors: { g: 5 }, cooling: { ...SEED.cooling, y: rec(9) } }
            assert.deepEqual([disk(fp), s.get() === st, st, st.cooling === cooling], [{ ...want, at: 'T1' }, true, want, true])
        })

        it('S3 首次即讀不到, 恢復後先get再set: get即含檔案內容與本行程未落檔之改動', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let m = inject(fp, { read: always('EPERM') })
            let st = useAs(s)
            st.cooling.y = rec(9)
            s.set(st)
            m.off()
            let want = { ...noAt(SEED), cooling: { ...SEED.cooling, y: rec(9) } }
            assert.deepEqual([s.get() === st, st], [true, want])
            s.set(st)
            assert.deepEqual(noAt(disk(fp)), want)
        })

        it('S4 非首次讀不到: 回原有內容而不清空, 不更新簽章(恢復後之get讀得他行程之改動); 期間set不蓋掉他行程之改動', function() {
            for (let op of ['get', 'set']) {
                let fp = seed()
                let s = createFileStore({ file: fp })
                let st = s.get()
                let m = inject(fp, { read: always('EACCES') })
                byOther(fp, m, (d) => {
                    d.cooling.o = rec(20)
                    delete d.cooling.w
                })
                let text = m.org.readFileSync(fp, 'utf8')
                assert.deepEqual([s.get() === st, st], [true, noAt(SEED)])
                if (op === 'set') {
                    st.cooling.y = rec(9)
                    s.set(st)
                }
                m.off()
                assert.equal(fs.readFileSync(fp, 'utf8'), text)
                if (op === 'set') {
                    s.set(st)
                }
                let want = { ...noAt(SEED), cooling: { x: rec(1), o: rec(20), ...(op === 'set' ? { y: rec(9) } : {}) } }
                assert.deepEqual([s.get() === st, st, noAt(disk(fp))], [true, want, want], op)
            }
        })

        it('S5 本行程已刪之條目不因重讀而復活; 頂層鍵之增刪改(含非物件值)亦照本行程', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let st = s.get()
            let m = inject(fp, { read: always('EBUSY') })
            byOther(fp, m, (d) => {
                d.cooling.o = rec(20)
                d.num = 1
                d.list = [1]
            })
            s.get()
            delete st.cooling.x
            delete st.quota
            st.num = 7
            st.flag = true
            s.set(st)
            m.off()
            s.set(st)
            let want = { cursors: { g: 2 }, cooling: { w: rec(2), o: rec(20) }, zz: { future: [1] }, num: 7, list: [1], flag: true }
            assert.deepEqual([st, noAt(disk(fp))], [want, want])
        })

        it('S6 同一條目兩方皆有: 整筆取本行程者, 不混合兩方之欄位', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let m = inject(fp, { read: always('EBUSY') })
            let st = useAs(s)
            st.cooling.x = { at: 9999 }
            s.set(st)
            m.off()
            s.set(st)
            assert.deepEqual(disk(fp).cooling, { x: { at: 9999 }, w: rec(2) })
        })

        it('S7 寫入失敗: 檔案不變、get回本行程之內容而不退回檔案舊內容(先get、未曾get、檔案不存在三種); 其間他行程改寫者於下一次一併保留', function() {
            for (let kind of ['先get', '未曾get', '檔案不存在']) {
                let fp = kind === '檔案不存在' ? newFile() : seed()
                let s = createFileStore({ file: fp })
                let base = kind === '先get' ? s.get() : { cursors: {}, cooling: {} }
                base.cooling.y = rec(9)
                let m = inject(fp, { rename: always('EPERM') })
                s.set(base)
                assert.equal(m.hits.rename > 0, true)
                let before = kind === '檔案不存在' ? null : SEED_TEXT
                assert.equal(fs.existsSync(fp) ? m.org.readFileSync(fp, 'utf8') : null, before, kind)
                let st = s.get()
                assert.deepEqual([st.cooling.y, Object.keys(st.cooling)], [rec(9), kind === '先get' ? ['x', 'w', 'y'] : ['y']], kind)
                fs.writeFileSync(fp, JSON.stringify({ cursors: { h: 3 }, cooling: { ...(before === null ? {} : SEED.cooling), o: rec(20) } }))
                s.get()
                s.set(st)
                m.off()
                s.set(st)
                assert.deepEqual([disk(fp).cooling.y, disk(fp).cooling.o, disk(fp).cursors.h], [rec(9), rec(20), 3], kind)
            }
        })

        it('S8 寫入失敗而檔案未被他行程改動: 下一次set照本行程之內容整份寫出(未曾get者亦同, 不混入檔案舊內容)', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let m = inject(fp, { rename: always('EBUSY') })
            s.set({ cursors: { only: 1 } })
            m.off()
            s.set(s.get())
            assert.deepEqual(noAt(disk(fp)), { cursors: { only: 1 } })
        })

        it('S9 取不到檔案狀態(statSync失敗): 不當成檔案不存在; 讀得到內容即採用, 讀不到則保留記憶體內容, 恢復後照常', function() {
            for (let code of CODES) {
                let fp = seed()
                let s = createFileStore({ file: fp })
                let st = s.get()
                let m = inject(fp, { stat: always(code), read: always(code) })
                assert.deepEqual([s.get() === st, st], [true, noAt(SEED)], code)
                m.off()
                m = inject(fp, { stat: always(code) })
                byOther(fp, m, (d) => {
                    d.cooling.o = rec(20)
                })
                assert.deepEqual([s.get() === st, Object.keys(st.cooling)], [true, ['x', 'w', 'o']], code)
                m.off()
                st.cooling.y = rec(9)
                s.set(st)
                assert.deepEqual(Object.keys(disk(fp).cooling), ['x', 'w', 'o', 'y'], code)
            }

            //檔案原不存在, 其後由他行程建立而當下取不到狀態: 不因「同為取不到」而略過重讀
            let fp = newFile()
            let s = createFileStore({ file: fp })
            s.get()
            fs.writeFileSync(fp, SEED_TEXT)
            let m = inject(fp, { stat: always('EPERM') })
            assert.deepEqual(s.get(), noAt(SEED))
            m.off()
        })

        it('S10 巢狀物件為不可擴充(凍結、密封、禁止擴充)者亦併得進去, 不拋錯', function() {
            for (let lock of ['freeze', 'seal', 'preventExtensions']) {
                let fp = seed()
                let s = createFileStore({ file: fp })
                let m = inject(fp, { read: always('EBUSY') })
                s.get()
                s.set({ cooling: Object[lock]({ y: rec(9) }) })
                m.off()
                s.set({ cursors: Object[lock]({ h: 1 }) })
                assert.deepEqual(noAt(disk(fp)), { ...noAt(SEED), cursors: { g: 2, h: 1 }, cooling: { ...SEED.cooling, y: rec(9) } }, lock)
            }
        })

        it('S11 條目id為__proto__、constructor者照一般鍵併入, 不改動原型', function() {
            let fp = newFile()
            fs.writeFileSync(fp, '{"cooling":{"__proto__":{"n":1},"constructor":{"n":2}}}')
            let s = createFileStore({ file: fp })
            let m = inject(fp, { read: always('EBUSY') })
            let st = useAs(s)
            st.cooling.y = rec(9)
            s.set(st)
            m.off()
            s.set(st)
            let c = disk(fp).cooling
            assert.deepEqual([Object.keys(c).sort(), Object.getPrototypeOf(st.cooling) === Object.prototype], [['__proto__', 'constructor', 'y'], true])

            //他行程刪去者照刪, 不以原型上之同名成員取代; 本行程新增而值為空物件者照留
            m = inject(fp, { read: always('EBUSY') })
            fs.writeFileSync(fp, '{"cooling":{"y":{"n":3}}}')
            assert.equal(s.get(), st)
            m.off()
            s.get()
            assert.deepEqual(Object.keys(st.cooling), ['y'])
            m = inject(fp, { read: always('EBUSY') })
            fs.writeFileSync(fp, '{"cooling":{"y":{"n":44}}}')
            s.get()
            Object.defineProperty(st.cooling, '__proto__', { value: {}, enumerable: true, configurable: true, writable: true })
            s.set(st)
            m.off()
            s.set(st)
            assert.deepEqual([Object.keys(disk(fp).cooling).sort(), Object.keys(st.cooling).sort()], [['__proto__', 'y'], ['__proto__', 'y']])
        })

        it('S12 經dispatchAiFallback(每次作業依序為get、多次set): 首次get讀不到而其後讀得到, 既有之冷卻、游標、連敗紀錄皆保留並加上本次之冷卻', async function() {
            let srv = await fakeServerForDeadlineTest()
            try {
                let now = Date.now()
                let fp = newFile()
                let old = { cursors: { g: 1 }, cooling: { w: { at: now - 60000, n: 2, reason: 'timeout' } }, failStreak: { v: { k: 3, at: now } } }
                fs.writeFileSync(fp, JSON.stringify(old))
                let rest = (id, model) => ({ id, kind: 'api-openai-compat', baseURL: srv.url, model, keys: [`sk-${id}`] })
                let m = inject(fp, { read: (i) => (i <= 4 ? errOf('EBUSY') : null) })
                let r = await dispatchAiFallback('abc', { cooldownMs: 900000, store: createFileStore({ file: fp }), providers: [rest('z', '429:su-z'), rest('x', 'ok:su-x')] })
                let hits = m.hits.read
                m.off()
                let d = disk(fp)
                assert.deepEqual([r.ok, hits, d.cursors.g, d.cooling.w, d.cooling.z.reason, d.failStreak], [true, 4, 1, old.cooling.w, 'rate-limit', old.failStreak])
            }
            finally {
                await srv.close()
            }
        })

        it('S13 讀不到期間他行程改寫或刪去者, 本行程未動過即照檔案現況; 整個頂層鍵被刪去時只留本行程新增之條目', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let st = s.get()
            let m = inject(fp, { read: always('EBUSY') })
            byOther(fp, m, (d) => {
                d.cooling.x = rec(30)
                d.cursors.g = 8
                d.zz = 'new'
                delete d.quota
            })
            s.get()
            st.cooling.y = rec(9)
            st.quota.codex = { until: 'U' }
            s.set(st)
            m.off()
            s.set(st)
            let want = { cursors: { g: 8 }, cooling: { x: rec(30), w: rec(2), y: rec(9) }, quota: { codex: { until: 'U' } }, zz: 'new' }
            assert.deepEqual([st, noAt(disk(fp))], [want, want])
        })

        it('S14 他行程改寫後本行程寫入失敗: 不把該次改寫當成已知, 下一次set一併保留', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let st = s.get()
            let m = inject(fp, { rename: always('EPERM') })
            byOther(fp, m, (d) => {
                d.cooling.o = rec(20)
            })
            st.cooling.y = rec(9)
            s.set(st)
            assert.equal(m.hits.rename > 0, true)
            m.off()
            s.set(st)
            assert.deepEqual(disk(fp).cooling, { ...SEED.cooling, o: rec(20), y: rec(9) })
        })

        it('S15 恢復並寫成後即回到一般行為: 其後各作業之讀寫次數、檔案內容與回傳, 與從未讀不到者相同', function() {
            let run = (faulty) => {
                let fp = seed()
                let s = createFileStore({ file: fp, stamp: () => 'T1' })
                let st = s.get()
                if (faulty) {
                    let m = inject(fp, { read: always('EBUSY') })
                    fs.utimesSync(fp, 1000, 1000) //使簽章不同而須重讀
                    s.get()
                    m.off()
                }
                st.cooling.y = rec(9)
                s.set(st)
                let m = inject(fp)
                let r = [fs.readFileSync(fp, 'utf8')]
                let other = (id) => byOther(fp, m, (d) => {
                    d.cooling[id] = rec(20)
                })
                let edit = () => {
                    st.cooling.z = rec(8)
                }
                for (let act of [() => s.set(st), () => other('o1'), () => s.set(st), () => other('o2'), edit, () => s.get(), () => s.set(st)]) {
                    let [r0, w0] = [m.n.read, m.n.wrote]
                    act()
                    r.push([m.n.read - r0, m.n.wrote - w0, m.org.readFileSync(fp, 'utf8'), JSON.stringify(st)])
                }
                m.off()
                return r
            }
            assert.deepEqual(run(true), run(false))
        })

        it('S16 恢復後get讀得到而尚未寫成, 他行程又改檔: 其後之get與set仍保留兩方之改動(首次即讀不到、非首次各一)', function() {
            for (let first of [true, false]) {
                let fp = seed()
                let s = createFileStore({ file: fp })
                if (!first) {
                    s.get()
                }
                let m = inject(fp, { read: always('EBUSY') })
                byOther(fp, m, (d) => {
                    d.cooling.o1 = rec(20)
                })
                let st = s.get()
                st.cooling = st.cooling || {}
                st.cooling.y = rec(9)
                s.set(st)
                m.off()
                let want = { ...noAt(SEED), cooling: { ...SEED.cooling, o1: rec(20), y: rec(9) } }
                assert.deepEqual([s.get() === st, st], [true, want], `首次${first}`)
                byOther(fp, m, (d) => {
                    d.cooling.o2 = rec(21)
                    delete d.cooling.w
                })
                want = { ...want, cooling: { x: rec(1), o1: rec(20), o2: rec(21), y: rec(9) } }
                assert.deepEqual([s.get() === st, st], [true, want], `首次${first}`)
                s.set(st)
                assert.deepEqual(noAt(disk(fp)), want, `首次${first}`)
            }
        })

        it('S17 寫入失敗前、失敗後、恢復並寫成後, get皆為同一物件(先get、未曾get各一)', function() {
            for (let kind of ['先get', '未曾get']) {
                let fp = seed()
                let s = createFileStore({ file: fp })
                let st = kind === '先get' ? s.get() : { cursors: {}, cooling: {} }
                st.cooling.y = rec(9)
                let m = inject(fp, { rename: always('EPERM') })
                s.set(st)
                let r = [m.hits.rename > 0, s.get() === st]
                m.off()
                r.push(s.get() === st)
                s.set(s.get())
                r.push(s.get() === st)
                assert.deepEqual([r, disk(fp).cooling.y], [[true, true, true, true], rec(9)], kind)
            }
        })

        it('S18 未曾失敗時, 就地修改而未set者不保留: 他行程改檔後, get為檔案之內容', function() {
            let fp = seed()
            let s = createFileStore({ file: fp })
            let st = s.get()
            let m = inject(fp)
            st.cooling.y = rec(9)
            delete st.cooling.x
            st.num = 7
            byOther(fp, m, (d) => {
                d.cooling.o = rec(20)
            })
            m.off()
            let want = { ...noAt(SEED), cooling: { ...SEED.cooling, o: rec(20) } }
            assert.deepEqual([s.get() === st, st], [true, want])
        })

        it('S19 未曾get即以不可擴充之物件(凍結、密封、禁止擴充; 帶自用欄位at與否)set: 其後之set與get不拋錯, 內容照常併入與寫出, 傳入物件之頂層鍵不變', function() {
            for (let lock of ['freeze', 'seal', 'preventExtensions']) {
                for (let own of [{}, { at: 'X' }]) { //at為本層自用欄位, 須剔除; 不帶者沒有可剔除之欄位, 須到併入檔案內容或就地修改時才驗得出
                    for (let fail of [true, false]) {
                        for (let next of ['set', 'get']) {
                            let label = `${lock} 帶at${Object.hasOwn(own, 'at')} 寫入失敗${fail} ${next}`
                            let fp = seed()
                            let s = createFileStore({ file: fp })
                            let st = Object[lock]({ cursors: { a: 1 }, ...own })
                            let m = inject(fp, fail ? { rename: always('EPERM') } : {})
                            s.set(st)
                            assert.equal(m.hits.rename > 0, fail, label)
                            m.off()
                            if (!fail) {
                                assert.deepEqual(noAt(disk(fp)), { cursors: { a: 1 } }, label)
                            }
                            byOther(fp, m, (d) => {
                                d.cooling = { ...d.cooling, o: rec(20) }
                            })
                            if (next === 'set') {
                                s.set(st)
                            }
                            let cur = s.get()
                            let want = fail
                                ? { ...noAt(SEED), cursors: { g: 2, a: 1 }, cooling: { ...SEED.cooling, o: rec(20) } }
                                : { cursors: { a: 1 }, ...(next === 'set' ? {} : { cooling: { o: rec(20) } }) } //未曾失敗時set不先讀檔: 照本行程之內容整份寫出
                            assert.deepEqual(cur, want, label)
                            cur.num = 7 //就地修改後再set, 同一般用法
                            s.set(cur)
                            assert.deepEqual([noAt(disk(fp)), s.get() === cur, Object.keys(st)], [{ ...want, num: 7 }, true, ['cursors', ...Object.keys(own)]], label)
                        }
                    }
                }
            }
        })

    })


    describe('M 讀取、取狀態、寫入隨機失敗(固定種子)', function() {

        //mulberry32, 固定種子之亂數
        let rng = (a) => () => {
            a = (a + 0x6D2B79F5) | 0
            let t = Math.imul(a ^ (a >>> 15), 1 | a)
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }

        //flaky, 依亂數成段失敗(連續1至12次)之替身設定
        let flaky = (rnd) => {
            let mk = () => {
                let left = 0
                return () => {
                    if (left > 0) {
                        left--
                        return errOf(CODES[Math.floor(rnd() * CODES.length)])
                    }
                    if (rnd() < 0.25) {
                        left = Math.floor(rnd() * 12)
                        return errOf('EBUSY')
                    }
                    return null
                }
            }
            return { read: mk(), stat: mk(), rename: mk() }
        }

        it('M1 計數: 60組各40次作業(2個計數器交錯、跨3日、夾雜他行程之寫入), 恢復後與獨立累加者相同', function() {
            let nHit = 0
            for (let k = 1; k <= 60; k++) {
                let rnd = rng(k)
                let fp = newFile()
                let want = { '2026-12-01': { a: 5 } }
                fs.writeFileSync(fp, JSON.stringify(want))
                let day = '2026-12-01'
                let us = [0, 1].map(() => createUsageCounter({ file: fp, getDate: () => day }))
                let m = inject(fp, flaky(rnd))
                let add = (o, d, key, n) => {
                    o[d] = o[d] || {}
                    o[d][key] = (o[d][key] || 0) + n
                }
                for (let i = 0; i < 40; i++) {
                    let key = 'abc'[Math.floor(rnd() * 3)]
                    let n = 1 + Math.floor(rnd() * 5)
                    if (i === 15 || i === 30) {
                        day = i === 15 ? '2026-12-02' : '2026-12-03'
                    }
                    if (rnd() < 0.2) { //他行程於兩次作業之間加計
                        let d = JSON.parse(m.org.readFileSync(fp, 'utf8'))
                        add(d, day, 'o', n)
                        add(want, day, 'o', n)
                        fs.writeFileSync(fp, JSON.stringify(d))
                    }
                    else if (rnd() < 0.2) {
                        us[i % 2].today()
                    }
                    else {
                        us[i % 2].bump(key, n)
                        add(want, day, key, n)
                    }
                }
                nHit += m.hits.read + m.hits.rename
                m.off()
                us[0].bump('end')
                add(want, day, 'end', 1)
                assert.deepEqual(disk(fp), want, `種子${k}`)
            }
            assert.equal(nHit > 1000, true) //確有大量失敗
        })

        it('M2 狀態: 60組各30輪「get→改動→set」(夾雜刪除與他行程之寫入), 恢復後為全部增刪之結果', function() {
            let nHit = 0
            for (let k = 1; k <= 60; k++) {
                let rnd = rng(1000 + k)
                let fp = newFile()
                let want = { cursors: { g: 0 }, cooling: { s0: 0, s1: 1 } }
                fs.writeFileSync(fp, JSON.stringify(want))
                let s = createFileStore({ file: fp })
                let m = inject(fp, flaky(rnd))
                let own = []
                for (let i = 1; i <= 30; i++) {
                    if (rnd() < 0.3) { //他行程於兩輪之間增加條目
                        let d = JSON.parse(m.org.readFileSync(fp, 'utf8'))
                        d.cooling[`o${i}`] = i
                        want.cooling[`o${i}`] = i
                        fs.writeFileSync(fp, JSON.stringify(d))
                    }
                    let st = s.get()
                    st.cursors = st.cursors || {}
                    st.cooling = st.cooling || {}
                    if (own.length > 0 && rnd() < 0.3) { //刪去本行程先前所加者
                        let id = own.shift()
                        delete st.cooling[id]
                        delete want.cooling[id]
                    }
                    else {
                        st.cooling[`p${i}`] = i
                        want.cooling[`p${i}`] = i
                        own.push(`p${i}`)
                    }
                    st.cursors.g = i
                    want.cursors.g = i
                    s.set(st)
                }
                nHit += m.hits.read + m.hits.rename + m.hits.stat
                m.off()
                s.set(s.get())
                assert.deepEqual(noAt(disk(fp)), want, `種子${k}`)
            }
            assert.equal(nHit > 500, true)
        })

    })


    describe('N 正常情形', function() {

        it('N1 寫入次數與內容: bump與set各寫1次, today與get不寫; get於檔案未變動時不重讀; 內容格式不變', function() {
            let fp = newFile()
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let m = inject(fp)
            let r = []
            for (let act of [() => u.bump('a'), () => u.today(), () => u.bump('b', 0), () => u.onEvent({ type: 'ok', keyId: 'a' }), () => u.onEvent({ type: 'try', keyId: 'a' })]) {
                let n0 = m.n.wrote
                act()
                r.push(m.n.wrote - n0)
            }
            m.off()
            assert.deepEqual([r, m.waits, fs.readFileSync(fp, 'utf8')], [[1, 0, 1, 0, 1], [], '{\n  "2026-12-03": {\n    "a": 2,\n    "b": 0\n  }\n}'])

            let fp2 = newFile()
            let s = createFileStore({ file: fp2, stamp: () => 'T' })
            m = inject(fp2)
            r = []
            for (let act of [() => s.get(), () => s.set({ cursors: { a: 1 } }), () => s.get(), () => s.get(), () => s.set({ cooling: {} })]) {
                let [r0, w0] = [m.n.read, m.n.wrote]
                act()
                r.push([m.n.read - r0, m.n.wrote - w0])
            }
            m.off()
            assert.deepEqual([r, m.waits, fs.readFileSync(fp2, 'utf8')], [[[1, 0], [0, 1], [0, 0], [0, 0], [0, 1]], [], '{\n  "cursors": {\n    "a": 1\n  },\n  "cooling": {},\n  "at": "T"\n}'])
        })

    })


    describe('L 真實占用(他行程以不共用方式開檔; Windows)', function() {

        //hold, 起子行程占住檔案, resolve放開函數(等子行程結束)
        let hold = (fp) => new Promise((resolve, reject) => {
            let p = spawn(process.execPath, [HOLDER, fp], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
            let pmExit = new Promise((resolve) => p.on('exit', resolve))
            p.on('error', reject)
            pmExit.then((code) => reject(new Error(`holder exited early: ${code}`)))
            p.stdout.once('data', () => resolve(() => {
                p.stdin.end()
                return pmExit
            }))
        })

        let codeOf = (fp) => {
            try {
                fs.readFileSync(fp)
                return ''
            }
            catch (err) {
                return err.code
            }
        }

        beforeEach(function() {
            if (process.platform !== 'win32') {
                this.skip() //不共用開檔為Windows之功能; 其他平台之開檔不互斥, 占用不致讀取失敗
            }
        })

        it('L1 計數: 占用期間檔案不變且today含本次, 放開後併入', async function() {
            let fp = newFile()
            let text = '{"2026-12-02":{"a":5},"2026-12-03":{"b":7}}'
            fs.writeFileSync(fp, text)
            let u = createUsageCounter({ file: fp, getDate: () => '2026-12-03' })
            let release = await hold(fp)
            let during = null
            try {
                during = codeOf(fp)
                u.bump('a')
                u.bump('b', 2)
                during = [during, u.today().byKey]
            }
            finally {
                await release()
            }
            assert.deepEqual([during, fs.readFileSync(fp, 'utf8')], [['EBUSY', { a: 1, b: 2 }], text])
            u.bump('a')
            assert.deepEqual(disk(fp), { '2026-12-02': { a: 5 }, '2026-12-03': { b: 9, a: 2 } })
        })

        it('L2 狀態: 首次即被占用, 占用期間檔案不變, 放開後以檔案為底併入', async function() {
            let fp = newFile()
            let text = '{"cursors":{"g":2},"cooling":{"x":{"at":1,"n":3}}}'
            fs.writeFileSync(fp, text)
            let s = createFileStore({ file: fp })
            let release = await hold(fp)
            let during = null
            try {
                during = codeOf(fp)
                let st = s.get()
                during = [during, { ...st }]
                Object.assign(st, { cursors: {}, cooling: { y: { at: 2, n: 1 } } })
                s.set(st)
            }
            finally {
                await release()
            }
            assert.deepEqual([during, fs.readFileSync(fp, 'utf8')], [['EBUSY', {}], text])
            s.set(s.get())
            assert.deepEqual(noAt(disk(fp)), { cursors: { g: 2 }, cooling: { y: { at: 2, n: 1 }, x: { at: 1, n: 3 } } })
        })

    })

})
