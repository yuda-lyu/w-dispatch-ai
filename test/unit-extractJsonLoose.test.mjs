import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import extractJsonLoose from '../src/wkf/extractJsonLoose.mjs'

netGuard()


//規格來源(「F」各案): 帳本R-LOOSEJSON-1(sgud/rule/rulebook_response.md)——
//  F1 字串值(與鍵)內之code fence標記原樣保留, 不論整段解析或自圍欄內取段;
//  F2 字串外之標記不列入片段: 一段JSON被切成數個圍欄者可取得; 只略過「```」與緊接之json, 其他語言名留下即不合法而回null;
//  F3 字串內外自第一個開括號起判斷: 其前之說明文字含未配對之引號不影響;
//  F4 截斷於含標記之字串內仍回null;
//  F5 「~~~」圍欄由括號配對取得, 值內者亦保留;
//  F6 隨機之值、說明文字與切段: 結果恆等於原值。


//FENCE, code fence標記
let FENCE = '```'


//mulberry32, 固定種子之亂數源(F6; 每次執行之輸入相同)
function mulberry32(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}


describe('extractJsonLoose', function() {

    it('整段即為合法JSON時直接解析', function() {
        let r = [
            extractJsonLoose('{"a":1}'),
            extractJsonLoose('[1,2,3]'),
            extractJsonLoose('  {"a":{"b":[1]}}  '),
        ]
        let rr = [{ a: 1 }, [1, 2, 3], { a: { b: [1] } }]
        assert.strict.deepEqual(r, rr)
    })

    it('去除code fence與前後說明文字後抽取第一個完整物件', function() {
        let r = [
            extractJsonLoose('說明文字\n```json\n{"a":1}\n```\n後記'),
            extractJsonLoose('```\n{"a":1}\n```'),
            extractJsonLoose('前綴 {"a":1} 後綴 {"b":2}'),
        ]
        let rr = [{ a: 1 }, { a: 1 }, { a: 1 }]
        assert.strict.deepEqual(r, rr)
    })

    it('去除ANSI色碼', function() {
        let esc = String.fromCharCode(27)
        let r = extractJsonLoose(`${esc}[0m{"a":1}${esc}[91m`)
        let rr = { a: 1 }
        assert.strict.deepEqual(r, rr)
    })

    it('字串值內之括號與跳脫不干擾配對', function() {
        let r = extractJsonLoose('{"a":"x{y}[z]","b":"q\\"w"}')
        let rr = { a: 'x{y}[z]', b: 'q"w' }
        assert.strict.deepEqual(r, rr)
    })

    it('截斷(括號未閉合)回傳null', function() {
        let r = [
            extractJsonLoose('{"a":1'),
            extractJsonLoose('[1,2'),
            extractJsonLoose('{"a":"未閉合字串'),
        ]
        let rr = [null, null, null]
        assert.strict.deepEqual(r, rr)
    })

    it('非物件與陣列之JSON回傳null', function() {
        let r = [
            extractJsonLoose('"hello"'),
            extractJsonLoose('123'),
            extractJsonLoose('true'),
            extractJsonLoose('null'),
        ]
        let rr = [null, null, null, null]
        assert.strict.deepEqual(r, rr)
    })

    it('無JSON內容回傳null', function() {
        let r = [
            extractJsonLoose('純文字回覆'),
            extractJsonLoose(''),
            extractJsonLoose(null),
            extractJsonLoose(undefined),
        ]
        let rr = [null, null, null, null]
        assert.strict.deepEqual(r, rr)
    })

    it('第一個片段非法時回傳null(不繼續嘗試後續片段)', function() {
        let r = extractJsonLoose('{"a":1,} {"b":2}')
        let rr = null
        assert.strict.deepEqual(r, rr)
    })

    it('F1 字串值內之code fence標記原樣保留: 整段即為JSON者與包在圍欄內者皆等於原值', function() {
        let vs = [
            { a: '用 ```js 包起' },
            { a: '```json\n{"x":[1]}\n```' }, //值本身即一段圍欄
            { a: '他說"```"與\\```', b: 1 }, //標記前後有跳脫之引號與反斜線
            ['```', '````', '```json', '```json5'],
            { '```json': { '```': '```' } }, //鍵
        ]
        let r = vs.map((v) => {
            let s = JSON.stringify(v)
            return [
                extractJsonLoose(s),
                extractJsonLoose(`${FENCE}json\n${s}\n${FENCE}`),
                extractJsonLoose(`說明文字\n${FENCE}\n${s}\n${FENCE}\n後記 ${FENCE}`),
            ]
        })
        let rr = vs.map((v) => [v, v, v])
        assert.strict.deepEqual(r, rr)
    })

    it('F2 字串外之code fence標記略過: 一段JSON被切成兩個圍欄時照樣取得, 值內者同時保留', function() {
        let r = [
            extractJsonLoose('```json\n[{"a":1},\n```\n\n```json\n{"b":2}]\n```'),
            extractJsonLoose('```\n{"a":[1,\n```\n```\n2],"b":"```js"}\n```'),
            extractJsonLoose('{"a":```json"x"```,"b":``````2}'), //緊鄰而無換行; 相連之兩個標記
        ]
        let rr = [[{ a: 1 }, { b: 2 }], { a: [1, 2], b: '```js' }, { a: 'x', b: 2 }]
        assert.strict.deepEqual(r, rr)
    })

    it('F2 只略過標記與緊接之json: 夾在片段內之其他語言名、說明文字或多出之反引號使片段不合法, 回傳null', function() {
        let r = [
            extractJsonLoose('[1,\n```\n```js\n2]'),
            extractJsonLoose('[1,\n```\n接續\n```json\n2]'),
            extractJsonLoose('[1,\n````\n2]'),
        ]
        let rr = [null, null, null]
        assert.strict.deepEqual(r, rr)
    })

    it('F3 開括號前之說明文字含未配對之引號: 不影響字串內外之判斷', function() {
        let r = [
            extractJsonLoose('他說"好:\n```json\n{"a":"```js","b":[1,\n```\n```json\n2]}\n```'),
            extractJsonLoose('5" 螢幕 {"a":"```"}'),
        ]
        let rr = [{ a: '```js', b: [1, 2] }, { a: '```' }]
        assert.strict.deepEqual(r, rr)
    })

    it('F4 截斷於含標記之字串內、或字串閉合後: 回傳null', function() {
        let r = [
            extractJsonLoose('```json\n{"a":"用 ```js 包'),
            extractJsonLoose('```json\n{"a":"未閉合\n```'),
            extractJsonLoose('```json\n[{"a":"```"},\n```'),
        ]
        let rr = [null, null, null]
        assert.strict.deepEqual(r, rr)
    })

    it('F5 「~~~」圍欄: 由括號配對取得, 值內者原樣保留', function() {
        let r = [
            extractJsonLoose('~~~json\n{"a":1}\n~~~'),
            extractJsonLoose('說明文字\n~~~\n[{"a":"~~~js"}]\n~~~\n後記'),
        ]
        let rr = [{ a: 1 }, [{ a: '~~~js' }]]
        assert.strict.deepEqual(r, rr)
    })

    it('F6 隨機之值配隨機說明文字、於字串外任意處插入標記: 結果恆等於原值(固定種子, 2000組; 含標記之值與有插入者皆須佔相當筆數)', function() {
        let rnd = mulberry32(20261224)
        let pick = (a) => a[Math.floor(rnd() * a.length)]
        let pieces = ['a', '中文', '"', '\\', '{', '}', '[', ']', ',', ':', '\n', '`', '~~~', FENCE, `${FENCE}json`, `${FENCE}js\nf("x")\n${FENCE}`]
        let genStr = () => Array.from({ length: Math.floor(rnd() * 4) }, () => pick(pieces)).join('')
        let genRoot = () => Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => pick([() => genStr(), () => Math.floor(rnd() * 100), () => ({ [genStr()]: genStr(), n: [genStr(), null, true] })])())
        let stat = { fenceInValue: 0, inserted: 0 }
        let bad = []
        for (let k = 0; k < 2000; k++) {
            let v = pick([(x) => x, (x) => ({ items: x })])(genRoot())
            //以pretty列印者每一換行皆在字串外(字串內之換行為跳脫碼), 故於換行處插入標記
            let s = JSON.stringify(v, null, 2)
            if (s.includes(FENCE)) stat.fenceInValue += 1
            let lines = s.split('\n')
            for (let i = 1; i < lines.length; i++) {
                if (rnd() < 0.2) {
                    lines[i] = `${pick([FENCE, `${FENCE}json`, `${FENCE}\n${FENCE}json`])}\n${lines[i]}`
                    stat.inserted += 1
                }
            }
            let t = `${pick(['', `${FENCE}json\n`, `他說"好\n${FENCE}\n`, '說明文字 '])}${lines.join('\n')}${pick(['', `\n${FENCE}`, `\n${FENCE}\n後記 {"b":2}`])}`
            let j = extractJsonLoose(t)
            try {
                assert.strict.deepEqual(j, v)
            }
            catch {
                bad.push(t)
            }
        }
        assert.strict.deepEqual([bad.slice(0, 3), stat.fenceInValue > 500, stat.inserted > 500], [[], true, true])
    })

})
