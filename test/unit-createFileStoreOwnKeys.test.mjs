import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import createFileStore from '../src/wkf/createFileStore.mjs'

netGuard()


// unit-createFileStoreOwnKeys.test.mjs — createFileStore之opt.ownKeys: get時剔除、set時補回(帳本 sgud/rule/rulebook_da1472.md R-STATEREAD-1 第8點)
//
// 規格:
//   K1 set寫檔時, ownKeys內at以外之各鍵以「寫入當下檔案內之值」補回; 檔案沒有者不新增
//   K2 傳入之狀態自帶同名鍵者, 以檔案內之值為準(檔案沒有該鍵者不寫入)
//   K3 at恆為本次寫入之時間戳, 不補回舊值
//   K4 寫入當下檔案讀不到者不寫檔, 改動留在記憶體, 之後可讀時補寫(同既有之讀取失敗處置); set不拋錯
//   K5 get所回之物件不含ownKeys之鍵
//   K6 ownKeys只有at(預設)者, set不多讀檔
//   K7 同一行程對同一檔案建立多個store而ownKeys不同者, 以各store之聯集為準: 不論建立次序與讀取先後, 任一store之get皆不含、set後檔案內仍在
//   K8 共用物件已有內容之後才建立而使聯集變大者: 該欄位即不在get所回之物件, 下次讀寫先重讀檔案一次; 其間未落檔之改動保留, 檔案讀不到者不寫檔; 聯集未變大者不重讀


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'store-ownkeys')

let seq = 0
let newFile = (o) => {
    seq++
    let fp = path.join(FD, `s${seq}.json`)
    if (o !== undefined) {
        fs.writeFileSync(fp, typeof o === 'string' ? o : JSON.stringify(o))
    }
    return fp
}
let disk = (fp) => JSON.parse(fs.readFileSync(fp, 'utf8'))
let stamp = () => 'T1'

//restore, 目前生效之替身之還原函數
let restore = null

//hookRead, 替換fs.readFileSync: 對狀態檔fp計次, fail()為真者拋EBUSY(等待以替換Atomics.wait略過)
let hookRead = (fp, fail = () => false) => {
    let org = fs.readFileSync
    let orgWait = Atomics.wait
    let n = { read: 0 }
    fs.readFileSync = (...a) => {
        if (typeof a[0] === 'string' && path.resolve(a[0]) === fp) {
            n.read++
            if (fail()) {
                throw Object.assign(new Error('mock failure'), { code: 'EBUSY' })
            }
        }
        return org.apply(fs, a)
    }
    Atomics.wait = () => 'timed-out'
    restore = () => {
        fs.readFileSync = org
        Atomics.wait = orgWait
        restore = null
    }
    return n
}


describe('createFileStore之ownKeys: set時補回檔案內之值', function() {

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

    it('K1、K3、K5 自訂鍵之值於set後仍在檔案, 其值可為物件或null; get不含之; at為新值', function() {
        let fp = newFile({ cursors: { a: 1 }, owner: { name: 'x', list: [1, 2] }, note: null, at: 'T0' })
        let store = createFileStore({ file: fp, ownKeys: ['at', 'owner', 'note'], stamp })
        let st = store.get()
        assert.deepEqual(Object.keys(st), ['cursors'])
        st.cursors.a = 2
        store.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 2 }, owner: { name: 'x', list: [1, 2] }, note: null, at: 'T1' })
        store.set(st)
        assert.deepEqual([disk(fp).owner, disk(fp).note, store.get()], [{ name: 'x', list: [1, 2] }, null, { cursors: { a: 2 } }])
    })

    it('K1 檔案沒有之自訂鍵、檔案不存在、內容毀損者皆不新增', function() {
        for (let init of [{ cursors: {} }, undefined, '{ not json', '[1]']) {
            let fp = newFile(init)
            let store = createFileStore({ file: fp, ownKeys: ['at', 'owner'], stamp })
            store.get()
            store.set({ cursors: { a: 1 } })
            assert.deepEqual(disk(fp), { cursors: { a: 1 }, at: 'T1' })
        }
    })

    it('K1 未曾get即set者亦補回', function() {
        let fp = newFile({ cursors: { old: 1 }, owner: 'x' })
        createFileStore({ file: fp, ownKeys: ['at', 'owner'], stamp }).set({ cursors: { a: 1 } })
        assert.deepEqual(disk(fp), { cursors: { a: 1 }, owner: 'x', at: 'T1' })
    })

    it('K1 取寫入當下之值: get之後由他處改寫或刪去該鍵者, 以改寫後者為準', function() {
        let fp = newFile({ cursors: {}, owner: 'x', note: 'n' })
        let store = createFileStore({ file: fp, ownKeys: ['at', 'owner', 'note'], stamp })
        let st = store.get()
        fs.writeFileSync(fp, JSON.stringify({ cursors: {}, owner: 'y' }))
        st.cursors.a = 1
        store.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 1 }, owner: 'y', at: 'T1' })
    })

    it('K2 傳入之狀態自帶同名鍵: 以檔案內之值為準, 檔案沒有者不寫入', function() {
        let fp = newFile({ cursors: {}, owner: 'x', at: 'T0' })
        let store = createFileStore({ file: fp, ownKeys: ['at', 'owner', 'note'], stamp })
        store.set({ ...store.get(), owner: 'mine', note: 'mine', at: 'mine' })
        assert.deepEqual([disk(fp), store.get()], [{ cursors: {}, owner: 'x', at: 'T1' }, { cursors: {} }])
    })

    it('K3 ownKeys不含at者, 檔案內之at仍為本次之時間戳', function() {
        let fp = newFile({ cursors: {}, owner: 'x', at: 'T0' })
        let store = createFileStore({ file: fp, ownKeys: ['owner'], stamp })
        store.set(store.get())
        assert.deepEqual(disk(fp), { cursors: {}, owner: 'x', at: 'T1' })
    })

    it('K1 鍵名為__proto__者亦以自有鍵補回, 不改變原型', function() {
        let fp = newFile('{"cursors":{},"__proto__":{"p":1}}')
        let store = createFileStore({ file: fp, ownKeys: ['at', '__proto__'], stamp })
        let st = store.get()
        store.set(st)
        assert.equal(fs.readFileSync(fp, 'utf8').replace(/\s/g, ''), '{"cursors":{},"__proto__":{"p":1},"at":"T1"}')
        assert.deepEqual([Object.getPrototypeOf(st) === Object.prototype, {}.p], [true, undefined])
    })

    it('K4 寫入當下讀不到: 不寫檔、不拋錯, 改動留在記憶體; 可讀後之set一併寫入且自訂鍵仍在', function() {
        let init = { cursors: { a: 1 }, owner: 'x', at: 'T0' }
        let fp = newFile(init)
        let store = createFileStore({ file: fp, ownKeys: ['at', 'owner'], stamp })
        let st = store.get()
        let busy = true
        let n = hookRead(fp, () => busy)
        st.cursors.a = 2
        store.set(st)
        assert.ok(n.read >= 1)
        busy = false
        assert.deepEqual([disk(fp), store.get()], [init, { cursors: { a: 2 } }])
        st.cursors.b = 3
        store.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 2, b: 3 }, owner: 'x', at: 'T1' })
    })

    it('K4 未曾get即set而當下讀不到: 其後檔案未被改動者, 以傳入者為全部內容寫出; 已被改動者, 併入檔案之新內容', function() {
        let run = (change) => {
            let fp = newFile({ cursors: { a: 1 }, owner: 'x', at: 'T0' })
            let store = createFileStore({ file: fp, ownKeys: ['at', 'owner'], stamp })
            let busy = true
            hookRead(fp, () => busy)
            store.set({ cursors: { b: 2 } })
            busy = false
            if (change) {
                fs.writeFileSync(fp, JSON.stringify({ cursors: { a: 1, other: 9999 }, owner: 'y' })) //長度須與原內容不同: 檔案版本以修改時間與大小辨識, 同一時間刻度內之同長度改寫分不出來
            }
            store.set({ cursors: { b: 2 } })
            restore()
            return disk(fp)
        }
        assert.deepEqual([run(false), run(true)], [
            { cursors: { b: 2 }, owner: 'x', at: 'T1' },
            { cursors: { a: 1, other: 9999, b: 2 }, owner: 'y', at: 'T1' },
        ])
    })

    it('K4 讀不到期間檔案被他處改寫: 可讀後以檔案內容為底併上本行程改過者, 自訂鍵取檔案之新值', function() {
        let fp = newFile({ cursors: { a: 1 }, owner: 'x' })
        let store = createFileStore({ file: fp, ownKeys: ['at', 'owner'], stamp })
        let st = store.get()
        let busy = true
        hookRead(fp, () => busy)
        st.cursors.a = 2
        store.set(st)
        fs.writeFileSync(fp, JSON.stringify({ cursors: { a: 1, other: 9 }, owner: 'changed' }))
        busy = false
        store.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 2, other: 9 }, owner: 'changed', at: 'T1' })
    })

    it('K6 預設之ownKeys: set不讀檔; 給了自訂鍵者每次set讀一次', function() {
        let count = (opt) => {
            let fp = newFile({ cursors: {} })
            let store = createFileStore({ file: fp, stamp, ...opt })
            let st = store.get()
            let n = hookRead(fp)
            store.set(st)
            store.set(st)
            restore()
            return n.read
        }
        assert.deepEqual([count({}), count({ ownKeys: ['at'] }), count({ ownKeys: ['at', 'owner'] })], [0, 0, 2])
    })

    for (let created of [['wide', 'narrow'], ['narrow', 'wide']]) {
        for (let read of [['wide', 'narrow'], ['narrow', 'wide']]) {
            it(`K7 兩個store之ownKeys不同: 建立次序${created.join('、')}, 讀取先後${read.join('、')}`, function() {
                let fp = newFile({ cursors: { a: 1 }, owner: 'x', at: 'T0' })
                let ss = {}
                for (let k of created) {
                    ss[k] = createFileStore({ file: fp, stamp, ...(k === 'wide' ? { ownKeys: ['at', 'owner'] } : {}) })
                }
                for (let k of read) {
                    assert.deepEqual(ss[k].get(), { cursors: { a: 1 } })
                }
                assert.ok(ss.wide.get() === ss.narrow.get())
                ss.narrow.get().cursors.b = 2
                ss.narrow.set(ss.narrow.get())
                assert.deepEqual(disk(fp), { cursors: { a: 1, b: 2 }, owner: 'x', at: 'T1' })
                ss.wide.set(ss.wide.get())
                assert.deepEqual(disk(fp), { cursors: { a: 1, b: 2 }, owner: 'x', at: 'T1' })
            })
        }
    }

    it('K7 兩個store各列不同之欄位: 兩者之欄位於任一store寫入後皆在', function() {
        let fp = newFile({ cursors: {}, owner: 'x', note: 'n' })
        let s1 = createFileStore({ file: fp, stamp, ownKeys: ['owner'] })
        let s2 = createFileStore({ file: fp, stamp, ownKeys: ['note'] })
        s1.set({ cursors: { a: 1 } })
        assert.deepEqual([disk(fp), s1.get()], [{ cursors: { a: 1 }, owner: 'x', note: 'n', at: 'T1' }, { cursors: { a: 1 } }])
        s2.set({ cursors: { a: 2 } })
        assert.deepEqual([disk(fp), s2.get()], [{ cursors: { a: 2 }, owner: 'x', note: 'n', at: 'T1' }, { cursors: { a: 2 } }])
    })

    it('K8 讀取之後才建立另一store: 原持有之物件即不含新列之欄位, 下次讀取重讀一次, 未落檔之改動保留', function() {
        let fp = newFile({ cursors: { a: 1 }, owner: { p: 1 } })
        let s1 = createFileStore({ file: fp, stamp })
        let st = s1.get()
        assert.deepEqual(st, { cursors: { a: 1 }, owner: { p: 1 } })
        st.cursors.b = 2
        st.owner.p = 2
        let s2 = createFileStore({ file: fp, stamp, ownKeys: ['at', 'owner'] })
        assert.deepEqual(st, { cursors: { a: 1, b: 2 } })
        let n = hookRead(fp)
        assert.ok(s2.get() === st)
        assert.deepEqual([st, n.read], [{ cursors: { a: 1, b: 2 } }, 1])
        s1.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 1, b: 2 }, owner: { p: 1 }, at: 'T1' })
    })

    it('K8 建立另一store之後未讀取即寫入: 併入檔案當下之內容; 檔案讀不到者不寫檔', function() {
        let init = { cursors: { a: 1 }, owner: 'x' }
        let fp = newFile(init)
        let s1 = createFileStore({ file: fp, stamp })
        let st = s1.get()
        st.cursors.b = 2
        createFileStore({ file: fp, stamp, ownKeys: ['at', 'owner'] })
        let busy = true
        hookRead(fp, () => busy)
        s1.set(st)
        busy = false
        assert.deepEqual([disk(fp), st], [init, { cursors: { a: 1, b: 2 } }])
        fs.writeFileSync(fp, JSON.stringify({ cursors: { a: 1, other: 9 }, owner: 'y' }))
        s1.set(st)
        assert.deepEqual(disk(fp), { cursors: { a: 1, b: 2, other: 9 }, owner: 'y', at: 'T1' })
    })

    it('K8 聯集未變大者不重讀, 就地之改動照舊保留在共用物件', function() {
        let fp = newFile({ cursors: { a: 1 }, owner: 'x' })
        let st = createFileStore({ file: fp, stamp, ownKeys: ['at', 'owner'] }).get()
        let n = hookRead(fp)
        for (let ownKeys of [['at', 'owner'], ['owner'], undefined]) {
            assert.ok(createFileStore({ file: fp, stamp, ownKeys }).get() === st)
        }
        assert.equal(n.read, 0)
    })
})
