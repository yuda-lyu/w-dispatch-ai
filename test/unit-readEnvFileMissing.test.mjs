import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import readEnvFile from '../src/readEnvFile.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-readEnvFileMissing.test.mjs — readEnvFile(file, opt)之opt.missing(排程第649項②, 2026-12-14)
//
// 規格: opt.missing為'empty'(預設, 檔案讀不到回空物件, 同舊行為)或'throw'(讀不到即throw固定訊息之Error);
//   設計理由見src/readEnvFile.mjs檔頭: ①預設不變(金鑰缺失交由resolveProviders之skipped回報);
//   ②'throw'供「金鑰檔必須在」之呼叫端, 令缺檔(路徑打錯、部署漏檔、無權限)當場現形, 不被吞成「全部條目缺金鑰而停用」;
//   ③missing為嚴格鍵(dspec K3例外, 安全相關): 給了而無效者拋錯、不當成未給; opt給了而非一般物件者拋錯; 先於任何I/O;
//   ④訊息為固定詞彙(找不到、無權限、是資料夾、其他), 不含路徑與系統例外原文(dspec V20); ⑤opt只讀自有屬性、每鍵一次(V4)。
// 產物落test/tmp/(同unit-readEnvFile慣例), 測試結束清除; 讀取失敗之「無權限」以替身模擬(Windows無法以檔案權限穩定重現)。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tmp', 'read-env-file-missing')
let NO_SUCH = path.join(FD, 'no-such.env')
let origRead = fs.readFileSync


//改fs.readFileSync為拋指定錯誤碼之替身(模擬無權限等), 回傳還原函數與呼叫計數
function stubRead(code, text) {
    let calls = 0
    fs.readFileSync = () => {
        calls++
        let e = new Error(`${code}: simulated, open 'C:\\secret-dir\\.env'`)
        e.code = code
        throw e
    }
    return {
        calls: () => calls,
        restore: () => {
            fs.readFileSync = origRead
        },
        text
    }
}


//取呼叫之結果或拋出之訊息
function run(fn) {
    try {
        return { out: fn() }
    }
    catch (err) {
        return { err: String(err && err.message) }
    }
}


describe('readEnvFile: opt.missing', function() {

    before(function() {
        fs.mkdirSync(FD, { recursive: true })
    })

    afterEach(function() {
        fs.readFileSync = origRead
    })

    after(function() {
        fs.readFileSync = origRead
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch (e) {}
    })

    it('預設(不給opt、給{}、missing為undefined／null／\'empty\'): 檔案不存在回空物件不throw(同舊行為)', function() {
        let r = [undefined, null, {}, { missing: undefined }, { missing: null }, { missing: 'empty' }].map((o) => run(() => readEnvFile(NO_SUCH, o)))
        assert.strict.deepEqual(r, [1, 2, 3, 4, 5, 6].map(() => ({ out: {} })))
    })

    it('missing:\'throw\': 檔案不存在即throw固定訊息(不含路徑); 是資料夾、非字串路徑、其他讀取失敗各有固定詞彙', function() {
        let r = [
            run(() => readEnvFile(NO_SUCH, { missing: 'throw' })),
            run(() => readEnvFile(FD, { missing: 'throw' })),
            run(() => readEnvFile(123, { missing: 'throw' })),
            run(() => readEnvFile(undefined, { missing: 'throw' })),
        ]
        let rr = [
            { err: 'readEnvFile: env file is not readable: file not found' },
            { err: 'readEnvFile: env file is not readable: path is a directory' },
            { err: 'readEnvFile: env file is not readable: read failed' },
            { err: 'readEnvFile: env file is not readable: read failed' },
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('無權限(EACCES、EPERM)與其他讀取失敗(EMFILE): \'throw\'依錯誤碼歸類、訊息不含替身例外原文與路徑; 預設仍回空物件', function() {
        let r = []
        for (let code of ['EACCES', 'EPERM', 'EMFILE']) {
            let s = stubRead(code)
            r.push([code, run(() => readEnvFile(NO_SUCH, { missing: 'throw' })), run(() => readEnvFile(NO_SUCH)), s.calls()])
            s.restore()
        }
        let rr = [
            ['EACCES', { err: 'readEnvFile: env file is not readable: permission denied' }, { out: {} }, 2],
            ['EPERM', { err: 'readEnvFile: env file is not readable: permission denied' }, { out: {} }, 2],
            ['EMFILE', { err: 'readEnvFile: env file is not readable: read failed' }, { out: {} }, 2],
        ]
        assert.strict.deepEqual(r, rr)
        for (let x of r) {
            assert.ok(!JSON.stringify(x).includes('secret-dir') && !JSON.stringify(x).includes('simulated'), '訊息不得含替身例外之原文或路徑')
        }
    })

    it('錯誤碼恰為Object.prototype上之名稱(constructor、toString、hasOwnProperty、valueOf)時歸為「read failed」, 訊息不含函數原文(原因表只認自有鍵)', function() {
        for (let code of ['constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
            let s = stubRead(code)
            let r = run(() => readEnvFile(NO_SUCH, { missing: 'throw' }))
            s.restore()
            assert.strict.deepEqual(r, { err: 'readEnvFile: env file is not readable: read failed' }, code)
        }
    })

    it('讀得到之檔: 內容為空、只有註解或無有效行時\'throw\'亦回空物件(那是內容, 不是讀取問題); 有效行照常解析', function() {
        let e = path.join(FD, 'empty.env')
        let c = path.join(FD, 'comments.env')
        let a = path.join(FD, 'a.env')
        fs.writeFileSync(e, '', 'utf8')
        fs.writeFileSync(c, '# only comment\r\n\r\nnot valid\r\n', 'utf8')
        fs.writeFileSync(a, 'AGNES_KEYS=sk-a,sk-b\nQ="sk-q"\n', 'utf8')
        let r = [e, c, a].map((f) => run(() => readEnvFile(f, { missing: 'throw' })))
        assert.strict.deepEqual(r, [{ out: {} }, { out: {} }, { out: { AGNES_KEYS: 'sk-a,sk-b', Q: 'sk-q' } }])
    })

    it('missing給了而無效即throw(嚴格鍵, 不當成未給), 訊息不含傳入之值, 且先於任何讀檔(readFileSync 0次)', function() {
        let s = stubRead('ENOENT')
        let r = []
        for (let v of ['throws', 'THROW', 'Empty', '', 1, 0, true, false, {}, [], () => 'throw', 'SECRET-VALUE-XYZ']) {
            r.push(run(() => readEnvFile(NO_SUCH, { missing: v })))
        }
        let calls = s.calls()
        s.restore()
        let msg = 'invalid opt.missing: must be \'empty\' or \'throw\''
        assert.strict.deepEqual(r, r.map(() => ({ err: msg })))
        assert.strict.deepEqual(calls, 0)
    })

    it('opt給了而非一般物件(字串、數字、布林、陣列、函數、Map、類別實例、Object.create之物件)即throw固定訊息, 不讀檔', function() {
        class Opt {
            constructor() {
                this.missing = 'throw'
            }
        }
        let s = stubRead('ENOENT')
        let r = []
        for (let o of ['throw', 'empty', 1, true, ['throw'], () => 1, new Map([['missing', 'throw']]), new Opt(), Object.create({ missing: 'throw' })]) {
            r.push(run(() => readEnvFile(NO_SUCH, o)))
        }
        let calls = s.calls()
        s.restore()
        assert.strict.deepEqual(r, r.map(() => ({ err: 'invalid opt: must be a readable object' })))
        assert.strict.deepEqual(calls, 0)
    })

    it('opt只讀自有屬性: Object.prototype被污染missing時不影響(未給仍為預設); 無原型物件與getter(只被呼叫一次)可用', function() {
        let had = Object.hasOwn(Object.prototype, 'missing')
        let old = Object.getOwnPropertyDescriptor(Object.prototype, 'missing')
        let r1 = null
        try {
            //本案之目的即暫時污染Object.prototype(模擬原型污染), finally還原並於案尾回驗
            // eslint-disable-next-line no-extend-native
            Object.defineProperty(Object.prototype, 'missing', { value: 'throw', configurable: true, writable: true, enumerable: false })
            r1 = run(() => readEnvFile(NO_SUCH, {}))
        }
        finally {
            if (had) {
                // eslint-disable-next-line no-extend-native
                Object.defineProperty(Object.prototype, 'missing', old)
            }
            else {
                delete Object.prototype.missing
            }
        }
        let np = Object.create(null)
        np.missing = 'throw'
        let reads = 0
        let g = {}
        Object.defineProperty(g, 'missing', {
            enumerable: true,
            get: () => {
                reads++
                return 'throw'
            },
        })
        let r = [r1, run(() => readEnvFile(NO_SUCH, np)), run(() => readEnvFile(NO_SUCH, g)), reads]
        assert.strict.deepEqual(r, [{ out: {} }, { err: 'readEnvFile: env file is not readable: file not found' }, { err: 'readEnvFile: env file is not readable: file not found' }, 1])
        assert.ok(!Object.hasOwn(Object.prototype, 'missing'), 'Object.prototype須已還原')
    })

})
