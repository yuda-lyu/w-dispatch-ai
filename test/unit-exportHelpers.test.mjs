import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import vm from 'vm'
import wi from '../src/WDispatchAi.mjs'
import * as gate from '../src/goQuotaGate.mjs'
import * as sub from '../src/subQuotaGate.mjs'
import splitKeysRaw from '../src/splitKeys.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


//主入口匯出之純函數(Gitea #320; 帳本R-EXPORT-1): 使用端自行選鑰、查用量時與遞補層同一份實作
//  以主入口取用(wi.*): 修前版無此匯出時各案以「非函數」失敗, 而非整檔載入失敗

let T_NEAR = '2026-12-21T00:00:00.000Z'
let T_MID = '2027-01-03T00:00:00.000Z'
let D = (s) => ({ monthlyResetsAt: s })
let msgOf = (fn) => {
    try {
        fn()
    }
    catch (err) {
        return err.message
    }
    return 'no throw'
}
//限時呼叫orderGoKeys: 超大length若被接受會走訪數十億次, 以vm之timeout中斷(try/catch攔不住該中斷)並回'loop'
let msgOfBounded = (v, ms) => {
    try {
        vm.runInNewContext('f(v)', { f: wi.orderGoKeys, v }, { timeout: ms })
    }
    catch (err) {
        return err.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ? 'loop' : err.message
    }
    return 'no throw'
}
let revoked = () => {
    let p = Proxy.revocable([], {})
    p.revoke()
    return p.proxy
}
let revokedObj = () => {
    let p = Proxy.revocable({}, {})
    p.revoke()
    return p.proxy
}


describe('主入口匯出之純函數(Gitea #320)', function() {

    cliGuard()

    it('主入口之orderGoKeys、agyGroupsOf、splitKeys即遞補層所用之同一函數', function() {
        assert.strict.deepEqual([typeof wi.orderGoKeys, typeof wi.agyGroupsOf, typeof wi.splitKeys], ['function', 'function', 'function'])
        assert.strict.deepEqual([wi.orderGoKeys === gate.orderGoKeys, wi.agyGroupsOf === sub.agyGroupsOf, wi.splitKeys === splitKeysRaw], [true, true, true])
    })

    describe('orderGoKeys', function() {

        it('decisions非陣列(含類陣列物件、包裝物件、Set、函數)同步拋固定訊息, 不帶輸入值', function() {
            let bad = [undefined, null, 0, 'SECRET-abc', {}, { length: 2, 0: D(T_NEAR), 1: null }, Object('ab'), new Set([1]), () => [], true]
            assert.strict.deepEqual(bad.map((v) => msgOf(() => wi.orderGoKeys(v))), bad.map(() => 'invalid decisions: must be an array'))
        })

        it('陣列不可讀(已撤銷之Proxy、length讀取拋錯、length非0～2^32-1之整數)同步拋固定訊息; 上限2^32-1本身不拒絕', function() {
            let lenThrows = new Proxy([D(T_NEAR)], {
                get: (t, k) => {
                    if (k === 'length') {
                        throw new Error('boom')
                    }
                    return t[k]
                }
            })
            let lenAs = (v) => new Proxy([D(T_NEAR)], { get: (t, k) => (k === 'length' ? v : t[k]) })
            let r = [revoked(), lenThrows, lenAs(-1), lenAs(1.5), lenAs('2'), lenAs(NaN), lenAs(2 ** 32)].map((v) => msgOfBounded(v, 500))
            assert.strict.deepEqual(r, Array(7).fill('invalid decisions: must be a readable array'))
            assert.strict.equal(msgOfBounded(lenAs(2 ** 32 - 1), 100), 'loop') //合法長度: 進入走訪(限時中斷), 非以不可讀拒絕
        })

        it('空位(稀疏陣列)視同查不到重置時刻: 輸出仍為0至n-1之完整排列(無空位)', function() {
            let ds = [, D(T_MID), , D(T_NEAR)] // eslint-disable-line no-sparse-arrays
            let o = wi.orderGoKeys(ds)
            assert.strict.deepEqual([o, Object.keys(o).length], [[3, 1, 0, 2], 4])
        })

        it('元素讀取拋錯(拋錯之getter、已撤銷之Proxy、索引本身讀取拋錯)與非物件之元素皆視同查不到, 排在有值者之後並維持給定順序', function() {
            let getterThrows = {
                get monthlyResetsAt() {
                    throw new Error('boom')
                }
            }
            let ds = [getterThrows, D(T_MID), revokedObj(), 7, 'x', D(T_NEAR)]
            Object.defineProperty(ds, 6, {
                get: () => {
                    throw new Error('boom')
                },
                enumerable: true
            }) //索引本身讀取拋錯
            assert.strict.deepEqual(wi.orderGoKeys(ds), [5, 1, 0, 2, 3, 4, 6])
        })

        it('length、每個索引與每個元素之monthlyResetsAt皆只讀一次; 不改輸入', function() {
            let reads = []
            let readKey = 0
            let base = [D(T_MID), {
                get monthlyResetsAt() {
                    readKey++
                    return T_NEAR
                }
            }, null]
            let p = new Proxy(base, {
                get: (t, k) => {
                    reads.push(k)
                    return t[k]
                }
            })
            let snap = JSON.stringify(base)
            readKey = 0 //上一列之快照亦讀getter一次, 歸零後只計orderGoKeys之讀取
            assert.strict.deepEqual(wi.orderGoKeys(p), [1, 0, 2])
            let k1 = readKey
            //檢查之length即走訪所用之length: 只讀一次(dspec V11); 其後依序讀各索引各一次
            assert.strict.deepEqual([reads, k1, JSON.stringify(base)], [['length', '0', '1', '2'], 1, snap])
        })

    })

    describe('agyGroupsOf', function() {

        it('對照表: argon兩候選、其餘gemini為Gemini Models、claude與gpt-oss為Claude and GPT models、對不到為null', function() {
            let r = ['gemini-4-argon-high', 'Gemini-4-Argon', 'gemini-4-hydrogen-high', 'gemini-3.8-flash-high', 'claude-opus-5-5-high', 'gpt-oss-120b-medium', 'gpt-6.2-sol', ''].map((m) => wi.agyGroupsOf(m))
            assert.strict.deepEqual(r, [['Gemini 4 Argon', 'Gemini Models'], ['Gemini 4 Argon', 'Gemini Models'], ['Gemini Models'], ['Gemini Models'], ['Claude and GPT models'], ['Claude and GPT models'], null, null])
        })

        it('不拋錯: 非字串(含包裝物件、已撤銷之Proxy、Symbol)皆回null', function() {
            let bad = [undefined, null, 0, true, {}, [], ['gemini-x'], Object('gemini-4-argon-high'), revokedObj(), Symbol('gemini-x')]
            assert.strict.deepEqual(bad.map((v) => wi.agyGroupsOf(v)), bad.map(() => null))
        })

        it('每次回傳新陣列: 改動回傳值不影響其後之呼叫', function() {
            let a = wi.agyGroupsOf('gemini-4-argon-high')
            a.push('x')
            a[0] = 'y'
            let b = wi.agyGroupsOf('gemini-4-hydrogen-high')
            b.length = 0
            assert.strict.deepEqual([wi.agyGroupsOf('gemini-4-argon-high'), wi.agyGroupsOf('gemini-4-hydrogen-high')], [['Gemini 4 Argon', 'Gemini Models'], ['Gemini Models']])
        })

    })

    describe('splitKeys之opt(dspec K3、V4)', function() {

        let S = 'sk-a;sk-b'

        it('opt.splitSemicolon只有false保留分號; true、未給與非布林值(含字串false、包裝物件)皆拆開', function() {
            let keep = wi.splitKeys(S, { splitSemicolon: false }).keys
            let others = [{ splitSemicolon: true }, {}, undefined, null, { splitSemicolon: 0 }, { splitSemicolon: 'false' }, { splitSemicolon: Object(false) }, { splitSemicolon: null }].map((o) => wi.splitKeys(S, o).keys)
            assert.strict.deepEqual([keep, others], [['sk-a;sk-b'], Array(8).fill(['sk-a', 'sk-b'])])
        })

        it('opt非一般物件(類別實例、原型鏈上之鍵、陣列、函數、已撤銷之Proxy)視為未給: 拆開, 不拋錯; 一般物件亦只讀自有屬性', function() {
            class C {
                constructor() {
                    this.splitSemicolon = false
                }
            }
            let fn = () => 0
            fn.splitSemicolon = false
            let arr = []
            arr.splitSemicolon = false
            let r = [new C(), Object.create({ splitSemicolon: false }), arr, fn, revokedObj()].map((o) => wi.splitKeys(S, o).keys)
            assert.strict.deepEqual(r, Array(5).fill(['sk-a', 'sk-b']))
            let inherited = null
            Object.defineProperty(Object.prototype, 'splitSemicolon', { value: false, configurable: true, writable: true }) // eslint-disable-line no-extend-native
            try {
                inherited = [wi.splitKeys(S, {}).keys, wi.splitKeys(S).keys]
            }
            finally {
                delete Object.prototype.splitSemicolon
            }
            assert.strict.deepEqual(inherited, Array(2).fill(['sk-a', 'sk-b']))
        })

        it('splitSemicolon之讀取拋錯視為未給(拆開, 不拋錯); 該鍵只讀一次', function() {
            let n = 0
            let thrower = {
                get splitSemicolon() {
                    throw new Error('boom')
                }
            }
            let counter = {
                get splitSemicolon() {
                    n++
                    return false
                }
            }
            assert.strict.deepEqual([wi.splitKeys(S, thrower).keys, wi.splitKeys(S, counter).keys, n], [['sk-a', 'sk-b'], ['sk-a;sk-b'], 1])
        })

        it('value非字串(含包裝物件)回空陣列, 不拋錯', function() {
            assert.strict.deepEqual([wi.splitKeys(Object('a,b')).keys, wi.splitKeys(revokedObj()).keys, wi.splitKeys(Symbol('a')).keys], [[], [], []])
        })

    })

})
