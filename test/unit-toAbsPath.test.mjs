import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import path from 'path'
import toAbsPath, { cwdNow } from '../src/toAbsPath.mjs'
import fixPaths, { fixGatePath } from '../src/fixPaths.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-toAbsPath.test.mjs — 相對路徑轉絕對路徑之轉換函數(帳本R-LATEPATH-1; dspec〈輸入參數之檢測機制〉V25); 各入口之接線見unit-latePath.test.mjs、unit-latePathFlow.test.mjs
//
// 規格來源: 主控派工單——先檢測再轉, 空字串、非字串原樣, 不因轉換而變成有效; 給絕對路徑者不變。


//A, 作為基準之絕對路徑(只作字串運算, 不建立)
let A = path.resolve('base-of-test')


describe('相對路徑轉絕對路徑(R-LATEPATH-1)', function() {

    cliGuard()

    it('Windows: 完整路徑(磁碟、UNC、\\\\?\\)原樣; 相對、只給根、只給磁碟代號者定案, ..依字面消去', function() {
        let f = (v) => toAbsPath(v, 'C:\\base\\x', path.win32)
        assert.deepEqual(['C:/a/../b', 'C:\\a', '\\\\srv\\share', '//srv/share', '\\\\?\\C:\\a'].map(f), ['C:/a/../b', 'C:\\a', '\\\\srv\\share', '//srv/share', '\\\\?\\C:\\a'])
        assert.deepEqual(['a', './a/', '..\\a', '\\a', 'C:a', ' '].map(f), ['C:\\base\\x\\a', 'C:\\base\\x\\a', 'C:\\base\\a', 'C:\\a', 'C:\\base\\x\\a', 'C:\\base\\x\\ '])
    })

    it('其他平台: 完整路徑原樣; 相對者接於工作目錄之後而不消去..(留給系統依連結解析); 工作目錄為根者不重複分隔', function() {
        let f = (v) => toAbsPath(v, '/base/x', path.posix)
        assert.deepEqual(['/a/../b', 'a', './a', '../a', 'a/../b/'].map(f), ['/a/../b', '/base/x/a', '/base/x/./a', '/base/x/../a', '/base/x/a/../b/'])
        assert.equal(toAbsPath('a', '/', path.posix), '/a')
    })

    it('L4 空字串、非字串、基準無效者原樣交回, 不拋錯', function() {
        let o = {}
        assert.deepEqual(['', null, undefined, 5].map((v) => toAbsPath(v)), ['', null, undefined, 5])
        assert.ok(toAbsPath(o) === o)
        assert.deepEqual([toAbsPath('a', null), toAbsPath('a', '')], ['a', 'a'])
        assert.deepEqual([toAbsPath('a'), cwdNow()], [path.resolve('a'), process.cwd()])
    })

    it('cwdNow: 取不到工作目錄(已被刪除)時回null而不拋錯; 此時相對路徑原樣交回', function() {
        let real = process.cwd
        process.cwd = () => {
            throw new Error('ENOENT: uv_cwd')
        }
        let got = null
        try {
            got = [cwdNow(), toAbsPath('a')]
        }
        finally {
            process.cwd = real
        }
        assert.deepEqual(got, [null, 'a'])
    })

    it('fixPaths: 只轉cwd、opencodeLog、spawnGate.ticketDir; 其餘鍵與無效值原樣; 不改傳入物件', function() {
        let sg = { ticketDir: 't', maxCli: 3 }
        let o = { cwd: 'w', opencodeLog: 'l', spawnGate: sg, exe: 'x', addDirs: ['d'], extraArgs: ['./e'] }
        let r = fixPaths(o, A)
        assert.deepEqual([r.cwd, r.opencodeLog, r.spawnGate.ticketDir, r.spawnGate.maxCli, r.exe, r.addDirs, r.extraArgs], [path.join(A, 'w'), path.join(A, 'l'), path.join(A, 't'), 3, 'x', ['d'], ['./e']])
        assert.deepEqual([o.cwd, sg.ticketDir], ['w', 't'])
        let bad = fixPaths({ cwd: '', opencodeLog: false, spawnGate: false }, A)
        assert.deepEqual([bad.cwd, bad.opencodeLog, bad.spawnGate], ['', false, false])
        assert.deepEqual([Object.keys(fixPaths({}, A)), Object.getPrototypeOf(fixPaths({}, A))], [[], null])
    })

    it('fixGatePath: ticketDir為絕對路徑、false、未給、不可讀者交回同一物件; 相對者其餘鍵仍於讀取當下取自原物件(動態之deadlineAt)', function() {
        let bad = {
            get ticketDir() {
                throw new Error('x')
            },
        }
        let same = [{ ticketDir: path.join(A, 't') }, { ticketDir: false }, {}, false, null, bad]
        assert.ok(same.every((v) => fixGatePath(v, A) === v))
        let at = 1
        let sg = {
            ticketDir: 't',
            get deadlineAt() {
                return at
            },
        }
        let g = fixGatePath(sg, A)
        let a = g.deadlineAt
        at = 2
        assert.deepEqual([a, g.deadlineAt, Object.keys(g), g.ticketDir], [1, 2, ['ticketDir', 'deadlineAt'], path.join(A, 't')])
    })

})
