import assert from 'assert'
import snapOwn, { snapChain, mergeOwn, omitOwn, ownGet, ownRead, execCliOpt, EXEC_CLI_READ_KEYS } from '../src/ownObj.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-ownObj.test.mjs — src/ownObj.mjs 七個函數與常數之直接單元測試(排程第1158、1159項; 帳本R-OWNOPT-1)
//
// 對應規格(ownObj.mjs 檔頭〈七個函數與常數〉):
//   O1 snapOwn: 自有可列舉字串鍵之快照, 無原型, 每鍵只讀一次, 值原樣(含undefined); null、undefined、原始值回空快照
//   O2 mergeOwn: 由左而右合併自有可列舉字串鍵, 無原型; 值為undefined者視為未給、不蓋掉前者; 非物件之來源略過
//   O3 omitOwn: 自有可列舉字串鍵剔除指定鍵, 無原型; 不複製繼承之可列舉鍵(lodash omit會複製)
//   O4 ownGet: 單鍵自有讀取, undefined、null視為未給回dflt; 存取器以v為this呼叫一次
//   O5 ownRead: 單鍵自有讀取、原值交回(null原樣); 無此自有屬性回dflt
//   O6 snapChain: 沿原型鏈至Object.prototype之前之可列舉鍵快照, 同名以最近者為準, 每鍵一次, 存取器之this為v
//   O7 execCliOpt: 同mergeOwn, 並把EXEC_CLI_READ_KEYS中未給者宣告為自有null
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

    describe('execCliOpt(O7)', function() {

        it('無原型; 同mergeOwn之合併(undefined不蓋); EXEC_CLI_READ_KEYS中未給者為自有null、給了者原樣', function() {
            let o = execCliOpt({ timeoutMs: 1000, env: { A: '1' }, cwd: undefined }, { input: 'in', validate: undefined })
            assert.ok(isNullProto(o))
            assert.strict.equal(o.timeoutMs, 1000)
            assert.strict.deepEqual({ ...o.env }, { A: '1' })
            assert.strict.equal(o.input, 'in')
            for (let k of EXEC_CLI_READ_KEYS) {
                assert.ok(Object.hasOwn(o, k), `${k}須為自有鍵`)
                if (!['env', 'input'].includes(k)) {
                    assert.strict.equal(o[k], null, `${k}未給須為null`)
                }
            }
            assert.ok(!Object.hasOwn(o, 'maxRetries'), '清單外之鍵不宣告')
        })

        it('清單為wsemi execCli逐鍵讀取之11鍵(增減須同步unit-ownOptPollution之盤點案)', function() {
            assert.strict.deepEqual([...EXEC_CLI_READ_KEYS].sort(), ['beforeRetry', 'cwd', 'env', 'exitGraceMs', 'input', 'maxBuffer', 'onStderr', 'onStdout', 'onTrace', 'stopRetryIf', 'validate'])
        })
    })
})
