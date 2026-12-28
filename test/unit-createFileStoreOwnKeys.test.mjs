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
})
