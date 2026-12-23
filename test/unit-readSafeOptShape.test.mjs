import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import { readStrOpt, readBoolOpt, readDirsOpt, readNameOpt, readEnumOpt, readTokenMaxOpt, readFunOpt } from '../src/readSafeOpt.mjs'
import { readKeys } from '../src/readKeyOpt.mjs'

netGuard()


// unit-readSafeOptShape.test.mjs — readSafeOpt.mjs之純量與目錄讀取器: 逐欄比對整個回傳物件(2026-12-23 da1472c; 帳本R-SAFEOPT-1)
//
// 規格(readSafeOpt.mjs檔頭與各函數JSDoc):
//   P1 未給(undefined、null; 名稱型與列舉型另含'')回{ value: null, err: '' }; 有效值原樣回傳(輸出上限型轉為數值)且err為空字串。
//   P2 給了而無效回{ value: null, err }, err恰為`invalid opt.<鍵>: must be <種類>`, 不含值; 讀取即拋錯之鍵亦同。
//   P3 目錄型: 有效字串留下、無效元素略過; 全無有效者、非陣列、超過10000個、不可讀者回{ dirs: null, err }, 訊息只含參數名、個數與固定詞彙。
//   P4 金鑰陣列型(readKeyOpt.mjs之readKeys): 同P3, 無效時keys為空陣列(帳本R-KEYOPT-1).
// 為何另立本檔: 既有案經各轉接器驗, 只看errorType與訊息片段; 回傳形狀之單欄缺漏(少err、value由null變undefined)在轉接器端分不出來。


let revoked = () => {
    let r = Proxy.revocable({}, {})
    r.revoke()
    return r.proxy
}


describe('unit-readSafeOptShape', function() {

    let f = () => 'f'
    let ok = (value) => ({ value, err: '' })
    let bad = (name, want) => ({ value: null, err: `invalid opt.${name}: must be ${want}` })

    it('P1 未給回value null與空err; 有效值原樣(輸出上限型轉數值), 整個回傳物件逐欄相同', function() {
        let r = [
            [undefined, null, 'x', ' '].map((v) => readStrOpt(v, 'cwd')),
            [undefined, null, true, false].map((v) => readBoolOpt(v, 'skipPermissions')),
            [undefined, null, '', 'opus'].map((v) => readNameOpt(v, 'model')),
            [undefined, null, '', 'low', 'max'].map((v) => readEnumOpt(v, 'effort', ['low', 'max'])),
            [undefined, null, 1, 2, '3'].map((v) => readTokenMaxOpt(v, 'outputTokenMax')),
            [undefined, null, f].map((v) => readFunOpt(v, 'fetch')),
        ]
        assert.strict.deepEqual(r, [
            [ok(null), ok(null), ok('x'), ok(' ')],
            [ok(null), ok(null), ok(true), ok(false)],
            [ok(null), ok(null), ok(null), ok('opus')],
            [ok(null), ok(null), ok(null), ok('low'), ok('max')],
            [ok(null), ok(null), ok(1), ok(2), ok(3)],
            [ok(null), ok(null), ok(f)],
        ])
    })

    it('P2 給了而無效回value null與固定訊息(逐字; 不含值)', function() {
        let r = [
            ['', 5, {}, revoked()].map((v) => readStrOpt(v, 'cwd')),
            ['true', 1, revoked()].map((v) => readBoolOpt(v, 'skipPermissions')),
            [5, [], revoked()].map((v) => readNameOpt(v, 'model')),
            ['mid', 5, revoked()].map((v) => readEnumOpt(v, 'effort', ['low', 'max'])),
            ['', 0, -1, 1.5, 'x', revoked()].map((v) => readTokenMaxOpt(v, 'outputTokenMax')),
            ['f', {}, revoked()].map((v) => readFunOpt(v, 'fetch')),
        ]
        let rep = (n, x) => Array.from({ length: n }, () => x)
        assert.strict.deepEqual(r, [
            rep(4, bad('cwd', 'a non-empty string')),
            rep(3, bad('skipPermissions', 'a boolean')),
            rep(3, bad('model', 'a non-empty string')),
            rep(3, bad('effort', 'one of \'low\', \'max\'')),
            rep(6, bad('outputTokenMax', 'a positive integer')),
            rep(3, bad('fetch', 'a function')),
        ])
    })

    it('P3 目錄型: 有效者留下而無效者略過, 恰10000個收下; 全無有效、非陣列、逾上限、不可讀各回固定訊息', function() {
        let note = '; an invalid addDirs is rejected instead of silently falling back to the default'
        let long = Array.from({ length: 10000 }, () => 'd')
        let boom = Object.defineProperty(['x'], 0, {
            get: () => {
                throw new Error('sk-secret')
            },
        })
        let r = [undefined, null, [], ['a', 'b'], ['a', 1, '', null], ['', null, undefined], long].map((v) => readDirsOpt(v, 'addDirs'))
        assert.strict.deepEqual(r, [
            { dirs: null, err: '' },
            { dirs: null, err: '' },
            { dirs: [], err: '' },
            { dirs: ['a', 'b'], err: '' },
            { dirs: ['a'], err: '' },
            { dirs: [], err: '' }, //空字串與未給之元素不計為無效
            { dirs: long, err: '' },
        ])
        let e = [[1], [1, {}, ''], 'x', [...long, 'd'], boom].map((v) => readDirsOpt(v, 'addDirs'))
        assert.strict.deepEqual(e, [
            { dirs: null, err: `addDirs has no valid directory: 1 element(s) are not non-empty strings${note}` },
            { dirs: null, err: `addDirs has no valid directory: 2 element(s) are not non-empty strings${note}` },
            { dirs: null, err: `addDirs must be an array of non-empty strings when given (got string)${note}` },
            { dirs: null, err: `addDirs has too many elements (more than 10000)${note}` },
            { dirs: null, err: 'addDirs is not readable: a property is unreadable' }, //不轉述元素拋出之文字
        ])
    })

    it('P4 金鑰陣列型(readKeys): 有效者留下而無效者略過, 恰10000個收下; 全無有效、逾上限、不可讀各回空陣列與固定訊息', function() {
        let note = '; an invalid keys is rejected instead of silently falling back to the default authentication'
        let long = Array.from({ length: 10000 }, () => 'k')
        let boom = Object.defineProperty(['x'], 0, {
            get: () => {
                throw new Error('sk-secret')
            },
        })
        let r = [[], ['a', 'b'], ['a', 1, '', null], ['', null, undefined], long].map((v) => readKeys(v))
        assert.strict.deepEqual(r, [
            { keys: [], err: '' },
            { keys: ['a', 'b'], err: '' },
            { keys: ['a'], err: '' },
            { keys: [], err: '' },
            { keys: long, err: '' },
        ])
        let e = [[1], [1, {}, ''], [...long, 'k'], boom].map((v) => readKeys(v))
        assert.strict.deepEqual(e, [
            { keys: [], err: `keys has no valid key: 1 element(s) are not non-empty strings${note}` },
            { keys: [], err: `keys has no valid key: 2 element(s) are not non-empty strings${note}` },
            { keys: [], err: `keys has too many elements (more than 10000)${note}` },
            { keys: [], err: 'keys is not readable: a property is unreadable' },
        ])
        assert.strict.deepEqual(readKeys([1], 'entry.keys').err.startsWith('entry.keys has no valid key: 1 '), true)
    })
})
