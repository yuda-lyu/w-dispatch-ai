import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
import snapOwn, * as ownObjNs from '../src/ownObj.mjs'
import { snapChain, mergeOwn, omitOwn, ownGet, ownRead } from '../src/ownObj.mjs'
import resolveProviders from '../src/resolveProviders.mjs'
import fetchQuotaJson from '../src/quota/fetchQuotaJson.mjs'
import runExecCli from '../src/runExecCli.mjs'
import { T_CHILD } from './tools/loadMarginForTest.mjs'

netGuard()


// unit-ownObj.test.mjs — src/ownObj.mjs 六個函數之直接單元測試(排程第1158、1159項; 帳本R-OWNOPT-1)
//
// 對應規格(ownObj.mjs 檔頭〈六個函數〉):
//   O1 snapOwn: 自有可列舉字串鍵之快照, 無原型, 每鍵只讀一次, 值原樣(含undefined); null、undefined、原始值回空快照
//   O2 mergeOwn: 由左而右合併自有可列舉字串鍵, 無原型; 值為undefined者視為未給、不蓋掉前者; 非物件之來源略過
//   O3 omitOwn: 自有可列舉字串鍵剔除指定鍵, 無原型; 不複製繼承之可列舉鍵(lodash omit會複製)
//   O4 ownGet: 單鍵自有讀取, undefined、null視為未給回dflt; 存取器以v為this呼叫一次
//   O5 ownRead: 單鍵自有讀取、原值交回(null原樣); 無此自有屬性回dflt
//   O6 snapChain: 沿原型鏈至Object.prototype之前之可列舉鍵快照, 同名以最近者為準, 每鍵一次, 存取器之this為v
//   O9 (2026-12-16 da1221b) snapChain走訪上限(1000個物件, 逾者拋錯); runExecCli遇原型陷阱異常之Proxy回params而非懸置或reject
//   O8 (2026-12-15 da1221第6項) ownGet、ownRead不取不可列舉之自有鍵, 與snapOwn等其餘函數一致(修前會讀到; 與Node之spawn之env只傳可列舉鍵亦不一致)
//   O7 匯出面(2026-12-15 da1221第1項): 原execCliOpt與EXEC_CLI_READ_KEYS(為wsemi 1.9.113以前之execCli會沿原型鏈逐鍵讀取而設)已刪除; 匯出僅此六個函數(加預設匯出snapOwn),
//      src內無對該二名之引用(交wsemi execCli之設定物件一律以mergeOwn組成)
// 全部以「繼承之可列舉鍵」(Object.create之自訂原型、同步暫時加在Object.prototype上之可列舉鍵)為敵意輸入; 另一般測試用之污染工具(pollutedProtoForTest)之污染鍵不可列舉,
// 故for-in類之回歸(改以for...in遍歷)需此檔之可列舉案才抓得到。


//同步執行fn並於finally還原Object.prototype之可列舉鍵(整段同步、不讓出事件迴圈, 故同一mocha worker內其他測試看不到)
function withEnumerablePollution(props, fn) {
    for (let k of Object.keys(props)) {
        assert.ok(!Object.hasOwn(Object.prototype, k), `Object.prototype already has ${k}`)
    }
    for (let [k, v] of Object.entries(props)) {
        // eslint-disable-next-line no-extend-native
        Object.defineProperty(Object.prototype, k, { value: v, configurable: true, writable: true, enumerable: true })
    }
    try {
        return fn()
    }
    finally {
        for (let k of Object.keys(props)) {
            delete Object.prototype[k]
        }
        for (let k of Object.keys(props)) {
            assert.ok(!Object.hasOwn(Object.prototype, k), `Object.prototype still has ${k}`)
        }
    }
}

let isNullProto = (o) => Object.getPrototypeOf(o) === null


describe('ownObj: 內部交接選項物件之快照、合併與單鍵讀取', function() {

    describe('snapOwn(O1)', function() {

        it('無原型; 自有可列舉字串鍵之值原樣(含undefined、null、0、空字串、false)', function() {
            let s = snapOwn({ a: 1, b: undefined, c: null, d: 0, e: '', f: false })
            assert.ok(isNullProto(s), 'snapOwn之結果須無原型')
            assert.strict.deepEqual(Object.keys(s), ['a', 'b', 'c', 'd', 'e', 'f'])
            assert.strict.equal(s.a, 1)
            assert.strict.equal(s.b, undefined)
            assert.strict.equal(s.c, null)
            assert.strict.equal(s.d, 0)
            assert.strict.equal(s.e, '')
            assert.strict.equal(s.f, false)
            assert.ok(Object.hasOwn(s, 'b'), '值為undefined之自有鍵須保留(資料對映不改其語意)')
        })

        it('Object.create之自訂原型與可列舉之Object.prototype鍵不取; 前提: 自有鍵取', function() {
            let src = Object.create({ inherited: 1 })
            src.own = 2
            let s = snapOwn(src)
            assert.strict.deepEqual(Object.keys(s), ['own'])
            assert.strict.equal(s.inherited, undefined)
            let t = withEnumerablePollution({ __ownObjProbe1: 'X' }, () => {
                assert.ok(Object.keys(Object.create(null)).length === 0 && ({}).__ownObjProbe1 === 'X', '前提: 一般物件可讀到可列舉之污染鍵')
                let found = false
                for (let k in {}) {
                    if (k === '__ownObjProbe1') {
                        found = true
                    }
                }
                assert.ok(found, '前提: for...in會走到可列舉之污染鍵(此案之鑑別力)')
                return snapOwn({ own: 3 })
            })
            assert.strict.deepEqual(Object.keys(t), ['own'])
            assert.strict.equal(t.__ownObjProbe1, undefined, '可列舉之Object.prototype污染鍵不得進入快照')
        })

        it('不可列舉鍵與Symbol鍵不取; 存取器每鍵只讀一次', function() {
            let sym = Symbol('s')
            let n = 0
            let src = { a: 1 }
            Object.defineProperty(src, 'hidden', { value: 9, enumerable: false })
            src[sym] = 5
            Object.defineProperty(src, 'g', {
                enumerable: true,
                get() {
                    n++
                    return 'G'
                },
            })
            let s = snapOwn(src)
            assert.strict.deepEqual(Object.keys(s).sort(), ['a', 'g'])
            assert.strict.equal(s.hidden, undefined)
            assert.strict.equal(s[sym], undefined)
            assert.strict.equal(n, 1, '存取器須只被呼叫一次')
            assert.strict.equal(s.g, 'G')
            assert.strict.equal(n, 1, '讀快照不再觸發存取器')
        })

        it('null、undefined、原始值回空快照; 類別實例只取自有鍵', function() {
            for (let v of [null, undefined, 0, 'str', true]) {
                let s = snapOwn(v)
                assert.ok(isNullProto(s) && Object.keys(s).length === 0, `非物件須回空快照(${typeof v})`)
            }
            class K {
                constructor() {
                    this.own = 1
                }

                get viaProto() {
                    return 2
                }
            }
            let s = snapOwn(new K())
            assert.strict.deepEqual(Object.keys(s), ['own'])
            assert.strict.equal(s.viaProto, undefined)
        })
    })

    describe('mergeOwn(O2)', function() {

        it('由左而右; undefined不蓋前者, null與其他值照常覆寫; 無原型', function() {
            let m = mergeOwn({ a: 1, b: 2, c: 3, d: 4 }, { a: undefined, b: null, c: 0 }, { d: undefined, e: 5 })
            assert.ok(isNullProto(m))
            assert.strict.deepEqual({ ...m }, { a: 1, b: null, c: 0, d: 4, e: 5 })
        })

        it('防寫鎖之鍵(readOnly、sandbox、config)給null視為未給、不蓋前者; 前者沒有該鍵者照null; 明給其他值照常覆寫; 其他鍵之null照舊覆寫', function() {
            let config = { permission: { edit: 'deny' } }
            let a = { readOnly: true, sandbox: 'read-only', config, model: 'm' }
            let nul = { readOnly: null, sandbox: null, config: null, model: null }
            let off = { readOnly: false, sandbox: 'workspace-write', config: '' }
            assert.strict.deepEqual(
                [{ ...mergeOwn(a, nul) }, { ...mergeOwn(nul) }, { ...mergeOwn(a, off) }, { ...mergeOwn(nul, a) }, { ...mergeOwn(off, nul) }],
                [{ ...a, model: null }, nul, { ...off, model: 'm' }, a, { ...off, model: null }],
            )
        })

        it('只未給時才不出現: 兩邊皆undefined之鍵不產生該鍵(「給了undefined」＝未給)', function() {
            let m = mergeOwn({ a: undefined }, { a: undefined, b: undefined })
            assert.strict.deepEqual(Object.keys(m), [])
        })

        it('非物件來源(null、undefined、原始值)略過', function() {
            let m = mergeOwn(null, undefined, 'abc', 7, { a: 1 }, false)
            assert.strict.deepEqual({ ...m }, { a: 1 })
        })

        it('繼承之可列舉鍵不複製(Object.create之原型、可列舉之Object.prototype鍵); 存取器每鍵只讀一次', function() {
            let src = Object.create({ inherited: 1 })
            src.own = 2
            let n = 0
            Object.defineProperty(src, 'g', {
                enumerable: true,
                get() {
                    n++
                    return 'G'
                },
            })
            let m = mergeOwn({ base: 0 }, src)
            assert.strict.deepEqual(Object.keys(m).sort(), ['base', 'g', 'own'])
            assert.strict.equal(m.inherited, undefined)
            assert.strict.equal(n, 1)
            let m2 = withEnumerablePollution({ __ownObjProbe2: 'X' }, () => mergeOwn({ a: 1 }, { b: 2 }))
            assert.strict.deepEqual(Object.keys(m2).sort(), ['a', 'b'])
            assert.strict.equal(m2.__ownObjProbe2, undefined)
        })
    })

    describe('omitOwn(O3)', function() {

        it('剔除指定鍵、其餘自有鍵原樣(含undefined); 無原型; 未列之鍵不動', function() {
            let o = omitOwn({ a: 1, b: undefined, c: 3 }, ['a', 'nokey'])
            assert.ok(isNullProto(o))
            assert.strict.deepEqual(Object.keys(o), ['b', 'c'])
            assert.ok(Object.hasOwn(o, 'b'))
        })

        it('繼承之可列舉鍵不複製(對照lodash omit會複製); null、原始值回空', function() {
            let src = Object.create({ inherited: 1, drop: 2 })
            src.own = 3
            let o = omitOwn(src, ['drop'])
            assert.strict.deepEqual(Object.keys(o), ['own'])
            assert.strict.equal(o.inherited, undefined)
            let o2 = withEnumerablePollution({ __ownObjProbe3: 'X' }, () => omitOwn({ a: 1 }, []))
            assert.strict.deepEqual(Object.keys(o2), ['a'])
            for (let v of [null, undefined, 5, 'x']) {
                assert.strict.deepEqual(Object.keys(omitOwn(v, ['a'])), [])
            }
        })

        it('存取器每鍵只讀一次; 被剔除之存取器不讀', function() {
            let n = 0
            let m = 0
            let src = {}
            Object.defineProperty(src, 'keep', {
                enumerable: true,
                get() {
                    n++
                    return 1
                },
            })
            Object.defineProperty(src, 'drop', {
                enumerable: true,
                get() {
                    m++
                    return 2
                },
            })
            let o = omitOwn(src, ['drop'])
            assert.strict.equal(o.keep, 1)
            assert.strict.equal(n, 1)
            assert.strict.equal(m, 0, '被剔除之鍵不應被讀取')
        })
    })

    describe('ownGet、ownRead(O4、O5)', function() {

        it('ownGet: 自有鍵之值(0、空字串、false照常交回); undefined、null、無此鍵回dflt; 預設dflt為null', function() {
            assert.strict.equal(ownGet({ a: 0 }, 'a', 'D'), 0)
            assert.strict.equal(ownGet({ a: '' }, 'a', 'D'), '')
            assert.strict.equal(ownGet({ a: false }, 'a', 'D'), false)
            assert.strict.equal(ownGet({ a: undefined }, 'a', 'D'), 'D')
            assert.strict.equal(ownGet({ a: null }, 'a', 'D'), 'D')
            assert.strict.equal(ownGet({}, 'a', 'D'), 'D')
            assert.strict.equal(ownGet({}, 'a'), null)
        })

        it('ownGet: 繼承之鍵不讀(Object.create之原型、可列舉與不可列舉之Object.prototype鍵); 非物件回dflt', function() {
            assert.strict.equal(ownGet(Object.create({ a: 1 }), 'a', 'D'), 'D')
            assert.strict.equal(withEnumerablePollution({ __ownObjProbe4: 'X' }, () => ownGet({}, '__ownObjProbe4', 'D')), 'D')
            assert.strict.equal(ownGet({}, 'toString', 'D'), 'D')
            assert.strict.equal(ownGet({}, 'constructor', 'D'), 'D')
            for (let v of [null, undefined, 3, 'abc', true]) {
                assert.strict.equal(ownGet(v, 'length', 'D'), 'D')
            }
        })

        it('ownGet、ownRead: 存取器以v為this呼叫一次; 拋錯照拋', function() {
            let thisSeen = []
            let src = {
                get g() {
                    thisSeen.push(this)
                    return 'G'
                }
            }
            assert.strict.equal(ownGet(src, 'g', 'D'), 'G')
            assert.strict.equal(ownRead(src, 'g', 'D'), 'G')
            assert.strict.equal(thisSeen.length, 2)
            assert.ok(thisSeen.every((x) => x === src), '存取器之this須為v')
            let bad = {
                get x() {
                    throw new Error('boom')
                }
            }
            assert.throws(() => ownGet(bad, 'x', 'D'), /boom/)
            assert.throws(() => ownRead(bad, 'x', 'D'), /boom/)
        })

        it('ownRead: 原值交回(null、undefined、0原樣); 只有無此自有屬性才回dflt; 繼承之鍵不讀; 非物件回dflt', function() {
            assert.strict.equal(ownRead({ a: null }, 'a', 'D'), null)
            assert.strict.equal(ownRead({ a: undefined }, 'a', 'D'), undefined)
            assert.strict.equal(ownRead({ a: 0 }, 'a', 'D'), 0)
            assert.strict.equal(ownRead({}, 'a', 'D'), 'D')
            assert.strict.equal(ownRead({}, 'a'), undefined)
            assert.strict.equal(ownRead(Object.create({ a: 1 }), 'a', 'D'), 'D')
            assert.strict.equal(withEnumerablePollution({ __ownObjProbe5: 'X' }, () => ownRead({}, '__ownObjProbe5', 'D')), 'D')
            assert.strict.equal(ownRead({}, 'toString', 'D'), 'D')
            for (let v of [null, undefined, 3, 'abc']) {
                assert.strict.equal(ownRead(v, 'length', 'D'), 'D')
            }
        })
    })

    describe('不可列舉之自有鍵視為未給(O8, 2026-12-15 da1221第6項)', function() {

        //規格(ownObj.mjs檔頭〈不處理〉): Symbol鍵與不可列舉鍵不取, 六個函數一致; 修前ownGet(getOwnPropertyDescriptor)、ownRead(hasOwnProperty)會讀到不可列舉之自有鍵,
        //與snapOwn、mergeOwn、omitOwn(只取可列舉鍵)、readOwnOpt不一致; 另Node之spawn之env亦只傳可列舉鍵(Node v24.22.1實測: 不可列舉之env鍵子行程看不到),
        //站點若讀到不可列舉之env鍵, 其「讀到」之值與子行程「實際得到」之值即不同。(同版實測Headers初始化會收不可列舉鍵, 故fetch標頭之案不以fetch之行為為據, 只驗本函數之判定)

        //hide, 建立只含不可列舉自有鍵之物件
        let hide = (props) => {
            let o = {}
            for (let [k, d] of Object.entries(props)) {
                Object.defineProperty(o, k, { configurable: true, enumerable: false, ...d })
            }
            return o
        }

        it('不可列舉之自有資料屬性: ownGet、ownRead皆回dflt(含值為null、undefined者, ownRead不原樣交回); 同一鍵為可列舉者照取', function() {
            let o = hide({ a: { value: 'A' }, n: { value: null }, u: { value: undefined } })
            assert.strict.deepEqual([ownGet(o, 'a', 'D'), ownGet(o, 'n', 'D'), ownGet(o, 'u', 'D')], ['D', 'D', 'D'])
            assert.strict.deepEqual([ownRead(o, 'a', 'D'), ownRead(o, 'n', 'D'), ownRead(o, 'u', 'D')], ['D', 'D', 'D'])
            let v = {}
            Object.defineProperty(v, 'a', { value: 'A', enumerable: true })
            Object.defineProperty(v, 'n', { value: null, enumerable: true })
            assert.strict.deepEqual([ownGet(v, 'a', 'D'), ownRead(v, 'a', 'D'), ownRead(v, 'n', 'D')], ['A', 'A', null])
        })

        it('不可列舉之自有存取器: getter一次都不呼叫(不執行不取用之鍵之程式碼); 可列舉者呼叫一次', function() {
            let n = 0
            let o = hide({
                g: {
                    get() {
                        n++; return 'G'
                    }
                }
            })
            assert.strict.deepEqual([ownGet(o, 'g', 'D'), ownRead(o, 'g', 'D'), n], ['D', 'D', 0])
            let v = {}
            Object.defineProperty(v, 'g', {
                get() {
                    n++; return 'G'
                },
                enumerable: true
            })
            assert.strict.deepEqual([ownGet(v, 'g', 'D'), ownRead(v, 'g', 'D'), n], ['G', 'G', 2])
        })

        it('與snapOwn一致: 各種屬性形狀下, ownGet與ownRead取得與否＝該鍵是否在snapOwn之結果內(前提: 表內取得與不取得之形狀皆有)', function() {
            let shapes = {
                '可列舉資料': (o) => Object.defineProperty(o, 'k', { value: 'V', enumerable: true }),
                '不可列舉資料': (o) => Object.defineProperty(o, 'k', { value: 'V', enumerable: false }),
                '可列舉getter': (o) => Object.defineProperty(o, 'k', { get: () => 'V', enumerable: true }),
                '不可列舉getter': (o) => Object.defineProperty(o, 'k', { get: () => 'V', enumerable: false }),
                '唯讀可列舉': (o) => Object.defineProperty(o, 'k', { value: 'V', writable: false, enumerable: true }),
                '不可設定不可列舉': (o) => Object.defineProperty(o, 'k', { value: 'V', configurable: false, enumerable: false }),
                '繼承之可列舉': (o) => Object.setPrototypeOf(o, { k: 'V' }),
            }
            let present = []
            let absent = []
            for (let [name, mk] of Object.entries(shapes)) {
                let o = {}
                mk(o)
                let inSnap = Object.hasOwn(snapOwn(o), 'k')
                let want = inSnap ? 'V' : 'D'
                assert.strict.deepEqual([name, ownGet(o, 'k', 'D')], [name, want])
                assert.strict.deepEqual([name, ownRead(o, 'k', 'D')], [name, want])
                ;(inSnap ? present : absent).push(name)
            }
            assert.ok(present.length >= 3 && absent.length >= 3, `前提: 取得與不取得之形狀須皆有(取得${present.length}、不取得${absent.length})`)
        })

        it('內建之不可列舉自有屬性不取(陣列length、函式name、Error之message); 可列舉者(陣列索引、Error掛上之code)照取', function() {
            assert.strict.deepEqual([ownRead([1, 2], 'length', 'D'), ownRead([5], '0', 'D')], ['D', 5])
            assert.strict.deepEqual([ownGet([1, 2], 'length', 'D'), ownGet([5], '0', 'D')], ['D', 5])
            assert.strict.deepEqual([ownGet(function f() {}, 'name', 'D'), ownRead(function f() {}, 'name', 'D')], ['D', 'D'])
            let e = Object.assign(new Error('m'), { code: 'E1' })
            assert.strict.deepEqual([ownGet(e, 'message', 'D'), ownRead(e, 'message', 'D'), ownGet(e, 'code', 'D'), ownRead(e, 'code', 'D')], ['D', 'D', 'E1', 'E1'])
        })

        it('ownRead: 取值與ownGet同為描述子之value(單一次讀取)——只觸發getOwnPropertyDescriptor一次、不觸發get陷阱; get陷阱回別值或拋錯者不影響(修前判可列舉與取值各讀一次, 兩次可不一致)', function() {
            //規格(ownObj.mjs ownRead之JSDoc; 2026-12-16 da1221b): 同一次描述子之enumerable與value為準, 檢查之值即交回之值
            let mk = (onGet) => {
                let n = { gopd: 0, get: 0 }
                let p = new Proxy({ a: 'desc' }, {
                    getOwnPropertyDescriptor(t, k) {
                        n.gopd++
                        return Reflect.getOwnPropertyDescriptor(t, k)
                    },
                    get(t, k, rc) {
                        n.get++
                        return onGet === null ? Reflect.get(t, k, rc) : onGet()
                    },
                })
                return { p, n }
            }
            let diff = mk(() => 'trap')
            assert.strict.deepEqual([ownRead(diff.p, 'a', 'D'), diff.n.gopd, diff.n.get], ['desc', 1, 0])
            let diffG = mk(() => 'trap')
            assert.strict.deepEqual([ownGet(diffG.p, 'a', 'D'), diffG.n.gopd, diffG.n.get], ['desc', 1, 0])
            let boom = mk(() => {
                throw new Error('get-trap boom')
            })
            assert.strict.deepEqual([ownRead(boom.p, 'a', 'D'), boom.n.gopd, boom.n.get], ['desc', 1, 0])
        })

        it('ownRead: 無getter之存取器(只有setter)原值交回undefined(非dflt); 存取器以v(Proxy)為this呼叫getter一次; null值原樣交回', function() {
            let setOnly = {}
            // eslint-disable-next-line accessor-pairs -- 受測輸入即為無getter之存取器
            Object.defineProperty(setOnly, 'a', { set() {}, enumerable: true })
            assert.strict.equal(ownRead(setOnly, 'a', 'D'), undefined)
            let seen = []
            let target = {}
            Object.defineProperty(target, 'g', {
                get() {
                    seen.push(this)
                    return 'G'
                },
                enumerable: true,
            })
            let p = new Proxy(target, {})
            assert.strict.deepEqual([ownRead(p, 'g', 'D'), seen.length, seen[0] === p], ['G', 1, true])
            let nul = new Proxy({ n: null }, { get: () => 'trap' })
            assert.strict.equal(ownRead(nul, 'n', 'D'), null)
        })

        it('Proxy: 以getOwnPropertyDescriptor陷阱回報之enumerable為準, 每次單鍵讀取只觸發該陷阱一次', function() {
            let mk = (enumerable) => {
                let n = { gopd: 0 }
                let p = new Proxy({ a: 1 }, {
                    getOwnPropertyDescriptor(t, k) {
                        n.gopd++
                        let d = Reflect.getOwnPropertyDescriptor(t, k)
                        return d === undefined ? d : { ...d, enumerable }
                    },
                })
                return { p, n }
            }
            let hid = mk(false)
            assert.strict.deepEqual([ownGet(hid.p, 'a', 'D'), hid.n.gopd], ['D', 1])
            let hid2 = mk(false)
            assert.strict.deepEqual([ownRead(hid2.p, 'a', 'D'), hid2.n.gopd], ['D', 1])
            let vis = mk(true)
            assert.strict.deepEqual([ownGet(vis.p, 'a', 'D'), vis.n.gopd], [1, 1])
            let vis2 = mk(true)
            assert.strict.deepEqual([ownRead(vis2.p, 'a', 'D'), vis2.n.gopd], [1, 1])
        })

        it('站點(resolveProviders之env變數): env以不可列舉鍵給之金鑰變數視為未設(缺環境變數而停用條目), 與Node之spawn不傳不可列舉之env鍵一致; 可列舉者照展開', function() {
            let defs = [{ id: 'api:m1', kind: 'api-openai-compat', baseURL: 'https://x/v1', model: 'm1', envVar: 'T_K1' }]
            let hiddenEnv = hide({ T_K1: { value: 'sk-a, sk-b' } })
            let r1 = resolveProviders(defs, { env: hiddenEnv })
            assert.strict.deepEqual([r1.providers.length, r1.skipped], [0, [{ id: 'api:m1', envVar: 'T_K1' }]])
            let r2 = resolveProviders(defs, { env: { T_K1: 'sk-a, sk-b' } })
            assert.strict.deepEqual(r2.providers.map((p) => p.keys), [['sk-a', 'sk-b']])
        })

        it('站點(fetchQuotaJson之Content-Type): 不可列舉之Content-Type標頭視為未給, 物件body仍補預設application/json(可列舉者照用呼叫端之值)', async function() {
            let seen = []
            let saved = globalThis.fetch
            globalThis.fetch = async (url, init) => {
                seen.push(new Headers(init.headers).get('content-type'))
                return new Response('{}', { status: 200 })
            }
            try {
                let headers = { Authorization: 'Bearer x' }
                Object.defineProperty(headers, 'Content-Type', { value: 'text/plain', enumerable: false })
                await fetchQuotaJson('http://quota.invalid/usage', { method: 'POST', headers, body: { a: 1 } })
                await fetchQuotaJson('http://quota.invalid/usage', { method: 'POST', headers: { 'Authorization': 'Bearer x', 'Content-Type': 'text/plain' }, body: { a: 1 } })
            }
            finally {
                globalThis.fetch = saved
            }
            assert.strict.deepEqual(seen, ['application/json', 'text/plain'])
        })

    })

    describe('snapChain(O6)', function() {

        it('沿原型鏈展平、同名以最近者為準; 無原型; 值原樣', function() {
            let p2 = { a: 'p2', b: 'p2', c: 'p2' }
            let p1 = Object.create(p2)
            p1.b = 'p1'
            p1.d = undefined
            let src = Object.create(p1)
            src.a = 'own'
            let s = snapChain(src)
            assert.ok(isNullProto(s))
            assert.strict.deepEqual({ ...s }, { a: 'own', b: 'p1', d: undefined, c: 'p2' })
            assert.ok(Object.hasOwn(s, 'd'))
        })

        it('Object.prototype、Function.prototype、Array.prototype之鍵不取(含可列舉之污染鍵); 非物件回空', function() {
            let s = withEnumerablePollution({ __ownObjProbe6: 'X' }, () => snapChain(Object.assign(Object.create({ inh: 1 }), { own: 2 })))
            assert.strict.deepEqual(Object.keys(s).sort(), ['inh', 'own'])
            assert.strict.equal(s.__ownObjProbe6, undefined)
            for (let v of [null, undefined, 3, 'abc', true]) {
                assert.strict.deepEqual(Object.keys(snapChain(v)), [])
            }
            let f = snapChain(Object.assign(() => 1, { own: 1 }))
            assert.strict.deepEqual(Object.keys(f), ['own'])
        })

        it('存取器每鍵只讀一次、this為v(原型上之存取器亦然)', function() {
            let seen = []
            let proto = {}
            Object.defineProperty(proto, 'pg', {
                enumerable: true,
                get() {
                    seen.push(this)
                    return 'PG'
                },
            })
            let src = Object.create(proto)
            Object.defineProperty(src, 'og', {
                enumerable: true,
                get() {
                    seen.push(this)
                    return 'OG'
                },
            })
            let s = snapChain(src)
            assert.strict.equal(s.pg, 'PG')
            assert.strict.equal(s.og, 'OG')
            assert.strict.equal(seen.length, 2)
            assert.ok(seen.every((x) => x === src), '存取器之this須為v')
        })
    })

    describe('snapChain之走訪上限與runExecCli之敵意opt(O9; 2026-12-16 da1221b)', function() {

        //規格(ownObj.mjs snapChain之JSDoc): 原型鏈之走訪上限1000個物件(同wsemi chkReadable之PROTO_MAX), 逾者(含Proxy之getPrototypeOf陷阱回循環或每次回新物件)拋錯, 不無限走訪
        let chainOf = (depth) => {
            let o = Object.create(null) //最內層
            o.leaf = 'L'
            for (let i = 0; i < depth; i++) {
                o = Object.create(o)
            }
            return o
        }

        it('深度上限1000個物件: 999層(連最內層共1000個)照取; 1000層(1001個)拋固定訊息', function() {
            assert.strict.deepEqual({ ...snapChain(chainOf(999)) }, { leaf: 'L' })
            assert.throws(() => snapChain(chainOf(1000)), /^Error: prototype chain is too deep or cyclic$/)
        })

        //以子行程跑: 修正前為同步無窮迴圈, mocha之逾時攔不住, 由spawnSync之timeout終止子行程而轉紅
        let probe = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tools', 'probeSnapChainForTest.mjs')
        let run = (shape, target) => {
            let r = spawnSync(process.execPath, [probe, shape, target], { encoding: 'utf8', timeout: T_CHILD, windowsHide: true })
            assert.strict.deepEqual([r.signal, r.status], [null, 0], `探針未正常結束(${shape}/${target}): signal=${r.signal} status=${r.status} stderr=${String(r.stderr).slice(0, 300)}`)
            return JSON.parse(r.stdout)
        }

        for (let shape of ['self', 'pair', 'fresh']) {
            it(`${shape}形狀之Proxy原型鏈: snapChain於上限後拋錯、runExecCli回params固定訊息(不懸置、不起子行程)`, function() {
                this.timeout(T_CHILD * 3)
                assert.strict.deepEqual(run(shape, 'snapChain'), { threw: true, message: 'prototype chain is too deep or cyclic' })
                assert.strict.deepEqual(run(shape, 'runExecCli'), { ok: false, errorType: 'params', error: 'opt is not readable: a property is unreadable' })
            })
        }

        it('runExecCli: opt未給(null)照常執行; 陣列、字串、數值、布林 → 回params且不起子行程(原型鏈展平只作用於物件; da1221c變異補案)', async function() {
            //規格(readOwnOpt全鍵模式: undefined、null為未給, 非一般物件即回錯誤): 取原型之分支不得把非物件展平成可收之快照
            let ok = await runExecCli(process.execPath, ['-e', 'process.stdout.write("ran")'], null)
            assert.strict.deepEqual([ok.ok, ok.stdout], [true, 'ran'])
            for (let opt of [[], ['a'], 'abc', 5, true]) {
                let r = await runExecCli('no-such-exe-da1221c', [], opt)
                assert.strict.deepEqual([opt, r.ok, r.errorType, r.error], [opt, false, 'params', 'invalid opt: must be a readable object'])
            }
        })

        it('runExecCli: opt為已撤銷之Proxy、getPrototypeOf陷阱拋錯之Proxy → 回params固定訊息而非reject(修前取原型之位置在try外)', async function() {
            let revoked = Proxy.revocable({}, {})
            revoked.revoke()
            let thrower = new Proxy({}, {
                getPrototypeOf() {
                    throw new Error('LEAK-trap')
                },
            })
            for (let opt of [revoked.proxy, thrower]) {
                let r = await runExecCli('no-such-exe-da1221b', [], opt)
                assert.strict.deepEqual([r.ok, r.errorType, r.error], [false, 'params', 'opt is not readable: a property is unreadable'])
            }
        })
    })

    describe('匯出面(O7; da1221第1項: execCliOpt與EXEC_CLI_READ_KEYS退場)', function() {

        it('匯出名單恰為default與六個函數; 不再匯出execCliOpt、EXEC_CLI_READ_KEYS', function() {
            assert.strict.deepEqual(Object.keys(ownObjNs).sort(), ['default', 'mergeOwn', 'omitOwn', 'ownGet', 'ownRead', 'snapChain', 'snapOwn'])
            assert.ok(!('execCliOpt' in ownObjNs), 'execCliOpt須已刪除')
            assert.ok(!('EXEC_CLI_READ_KEYS' in ownObjNs), 'EXEC_CLI_READ_KEYS須已刪除')
        })

        it('src內(含子夾)無對execCliOpt、EXEC_CLI_READ_KEYS之程式引用(註解之歷史敘述除外); 掃描範圍非空', function() {
            let root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
            let files = []
            let walk = (d) => {
                for (let e of fs.readdirSync(d, { withFileTypes: true })) {
                    let fp = path.join(d, e.name)
                    if (e.isDirectory()) {
                        walk(fp)
                    }
                    else if (e.name.endsWith('.mjs')) {
                        files.push(fp)
                    }
                }
            }
            walk(root)
            assert.ok(files.length >= 50, `掃描範圍壞了(只掃到${files.length}檔)`)
            let hits = []
            for (let fp of files) {
                for (let [i, ln] of fs.readFileSync(fp, 'utf8').split(/\r?\n/).entries()) {
                    let code = ln.replace(/\/\/.*$/, '') //去行尾註解(本套件註解風格); 行內之字串字面值不含此二名
                    if (/\bexecCliOpt\b|\bEXEC_CLI_READ_KEYS\b/.test(code)) {
                        hits.push(`${path.relative(root, fp)}:${i + 1}`)
                    }
                }
            }
            assert.strict.deepEqual(hits, [], `仍有引用: ${hits.join(', ')}`)
        })
    })
})
