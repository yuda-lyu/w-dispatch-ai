import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import wdi from '../src/WDispatchAi.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-readmeLists.test.mjs — README所列之清單與程式逐項相同(帳本 sgud/rule/rulebook_export.md R-DOCLIST-1)
//
// 規格:
//   L1 README與原始碼註解內每一處逐項列出種類者(README為dispatchAi之說明、KINDS之說明、範例輸出, 共3處), 其值與順序同wdi.KINDS
//   L2 README之errorType表、getErrorType.mjs檔頭之【errorType一覽】、分派層原始碼所給之值, 三者逐項相同且不重複
//   L3 opencodeGoUsage之JSDoc對端點出處之敘述同README(端點載於官方Go頁)
//   L4 README之敘述句不寫內建條目之筆數(型錄增減後即過時); 只有〈Timeout 總覽〉之量級說明例外(其值由catalogScaleForTest核對); 〈行為變更紀錄〉為當時之事實, 不計
//   鑑別力: 比對工具對「少一項」「多一項」「重複一項」之夾具皆須回報該項


let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')


//diffOf, 兩份清單之差異(多、少、重複), 相同為空陣列
let diffOf = (got, want) => [
    ...want.filter((v) => !got.includes(v)).map((v) => `缺${v}`),
    ...got.filter((v) => !want.includes(v)).map((v) => `多${v}`),
    ...got.filter((v, i) => got.indexOf(v) !== i).map((v) => `重複${v}`),
]


//kindListsOf, 文字內逐項列出種類之各列: 一列內以單引號括住之值含過半種類者即視為清單, 回傳各列之值
let kindListsOf = (text) => text.split(/\r?\n/)
    .map((l) => [...l.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]))
    .filter((vs) => wdi.KINDS.filter((k) => vs.includes(k)).length > wdi.KINDS.length / 2)


//takeWhile, 自首項起連續符合者
let takeWhile = (arr, fun) => {
    let n = arr.findIndex((v) => !fun(v))
    return n < 0 ? arr : arr.slice(0, n)
}


//errorTypesOfReadme, README之errorType表第一欄
let errorTypesOfReadme = (readme) => {
    let lines = readme.split(/\r?\n/)
    let i = lines.findIndex((l) => /^\| errorType \|/.test(l))
    return takeWhile(i < 0 ? [] : lines.slice(i + 2), (l) => l.startsWith('|')).map((l) => l.split('|')[1].trim().replace(/^`|`$/g, ''))
}


//errorTypesOfHeader, getErrorType.mjs檔頭【errorType一覽】各列之首
let errorTypesOfHeader = (code) => {
    let lines = code.split(/\r?\n/)
    let i = lines.findIndex((l) => l.startsWith('// 【errorType一覽'))
    return takeWhile(i < 0 ? [] : lines.slice(i + 1), (l) => l.startsWith('//'))
        .map((l) => /^\/\/ {3}'([a-z-]+)' /.exec(l))
        .filter((m) => m !== null)
        .map((m) => m[1])
}


//NOT_DISPATCH, 不屬分派結果errorType之檔: 用量查詢、額度讀者、額度門檻、免費模型篩選各有自己之詞彙(其值不出現於分派結果之errorType)
let NOT_DISPATCH = ['quota/', 'opencodeGoUsage.mjs', 'filterOpencodeFree.mjs', 'goQuotaGate.mjs', 'subQuotaGate.mjs']

//errorTypesOfCode, 一份原始碼內給定errorType之字面值(去除註解列): errorType鍵或變數之值、getErrorResult之末引數、getErrorType.mjs之return所給之值(函數引數內之屬性名不計)
let errorTypesOfCode = (file, code) => {
    let out = []
    for (let line of code.split(/\r?\n/)) {
        if (/^\s*(\/\/|\/\*|\*)/.test(line)) {
            continue
        }
        for (let m of line.matchAll(/\berrorType\s*(?::|=(?!=))([^,}]*)/g)) {
            out.push(...[...m[1].matchAll(/'([a-z-]+)'/g)].map((x) => x[1]))
        }
        for (let m of line.matchAll(/\bgetErrorResult\(.*,\s*'([a-z-]+)'\s*[,)]/g)) {
            out.push(m[1])
        }
        if (file === 'getErrorType.mjs') {
            out.push(...[...line.matchAll(/^\s*return\b.*$/g)].flatMap((m) => [...m[0].matchAll(/(?:\breturn|[?:])\s*'([a-z-]+)'/g)].map((x) => x[1])))
        }
    }
    return out
}

//entryCountsOf, README敘述句內「內建…N條」「其餘N條」之字樣(〈行為變更紀錄〉與「第N條」不計)
let entryCountsOf = (readme) => {
    let s = readme.replace(/^#### 行為變更紀錄[\s\S]*?(?=^#### )/m, '')
    return [...s.matchAll(/(?:內建|其餘)[^。；|\n]{0,40}?(?<!第 ?)(?<![0-9一二三四五六七八九十])(?:[0-9]+|[一二三四五六七八九十]+) ?條(?![件目])/g)].map((m) => m[0])
}

let walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
let srcFiles = () => walk(path.join(ROOT, 'src'))
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => path.relative(path.join(ROOT, 'src'), f).replace(/\\/g, '/'))


describe('README所列之清單與程式相同', function() {

    cliGuard()

    let readme = read('README.md')
    let header = errorTypesOfHeader(read('src/getErrorType.mjs'))

    it('L1 種類: README之3處與wdi.KINDS逐項同序', function() {
        assert.deepEqual(kindListsOf(readme), [wdi.KINDS, wdi.KINDS, wdi.KINDS])
    })

    it('L1 種類: 原始碼內逐項列出者(dispatchAi、adapters之JSDoc)與wdi.KINDS逐項同序', function() {
        let commentsOf = (code) => code.split(/\r?\n/).filter((l) => /^\s*(\/\/|\*)/.test(l)).join('\n') //程式內之子集(如需要金鑰之種類)不是清單
        let got = srcFiles().flatMap((f) => kindListsOf(commentsOf(read(`src/${f}`))).map((vs) => [f, vs]))
        assert.deepEqual(got, [['adapters.mjs', wdi.KINDS], ['dispatchAi.mjs', wdi.KINDS]])
    })

    it('L2 errorType: README表、檔頭一覽、原始碼所給之值三者相同', function() {
        let files = srcFiles().filter((f) => !NOT_DISPATCH.some((x) => f.startsWith(x)))
        let used = [...new Set(files.flatMap((f) => errorTypesOfCode(f, read(`src/${f}`))))]
        assert.ok(files.length >= 40 && used.length >= 10, `掃描範圍不足: ${files.length}檔、${used.length}值`)
        assert.deepEqual([diffOf(errorTypesOfReadme(readme), header), diffOf(used, header), diffOf(header, used)], [[], [], []])
    })

    it('L2 排除之檔皆存在(改名或移除即須重新檢視)', function() {
        let files = srcFiles()
        assert.deepEqual(NOT_DISPATCH.filter((x) => !files.some((f) => f.startsWith(x))), [])
    })

    it('L3 opencodeGoUsage之JSDoc載明端點出處為官方文件, 不寫「非官方文件所載」', function() {
        let segs = [...read('src/WDispatchAi.mjs').matchAll(/opencodeGoUsage\((以[^)]*)\)/g)].map((m) => m[1])
        assert.equal(segs.length, 1, '主入口JSDoc須恰有一段opencodeGoUsage之說明')
        assert.deepEqual([/非官方文件所載/.test(segs[0]), /端點載於官方/.test(segs[0])], [false, true], segs[0])
        assert.ok(!/非官方文件所載/.test(read('src/opencodeGoUsage.mjs')))
    })

    it('L4 敘述句內之內建條目筆數只有量級說明一處', function() {
        assert.deepEqual(entryCountsOf(readme).map((s) => s.replace(/[0-9]+/, 'N')), ['內建providers N條'])
    })

    describe('比對工具之鑑別力', function() {

        it('敘述句內之筆數認得數字與國字兩種寫法, 不計條號、條件與行為變更紀錄', function() {
            let s = '內建 `ocgo:` 條目（10 條）皆已開。\n內建`a:`與`b:`六條集中於末。\n其餘五條不帶。\n內建條目不帶（第81條；第 87 條），內建三條件。\n#### 行為變更紀錄:\n內建 9 條。\n#### 次節\n內建 8 條。\n'
            assert.deepEqual(entryCountsOf(s), ['內建 `ocgo:` 條目（10 條', '內建`a:`與`b:`六條', '其餘五條', '內建 8 條'])
        })

        it('KINDS任一處少任一項、順序不同者皆不相等', function() {
            let row = `| \`KINDS\` | array, \`[${wdi.KINDS.map((k) => `'${k}'`).join(', ')}]\` |`
            let ex = `    // => KINDS: [ ${wdi.KINDS.map((k) => `'${k}'`).join(', ')} ]`
            assert.deepEqual(kindListsOf(`${row}\n${ex}\n`), [wdi.KINDS, wdi.KINDS])
            for (let k of wdi.KINDS) {
                for (let line of [row, ex]) {
                    assert.deepEqual(kindListsOf(line.replace(`'${k}'`, '')), [wdi.KINDS.filter((x) => x !== k)])
                }
            }
        })

        it('errorType表少一列、多一列、重複一列皆回報該值; 表不存在者全部回報', function() {
            let table = (vs) => ['前文', '', '| errorType | 意義 | 出現於 |', '| --- | --- | --- |', ...vs.map((v) => `| \`${v}\` | 說明 | 全部 |`), '', '| `other` | 後表 |'].join('\n')
            assert.deepEqual(diffOf(errorTypesOfReadme(table(header)), header), [])
            for (let v of header) {
                assert.deepEqual(diffOf(errorTypesOfReadme(table(header.filter((x) => x !== v))), header), [`缺${v}`])
                assert.deepEqual(diffOf(errorTypesOfReadme(table([...header, v])), header), [`重複${v}`])
            }
            assert.deepEqual(diffOf(errorTypesOfReadme(table([...header, 'extra'])), header), ['多extra'])
            assert.equal(diffOf(errorTypesOfReadme('沒有表'), header).length, header.length)
        })

        it('原始碼掃描認得各種給值寫法, 不計註解與比較式', function() {
            let cases = [
                ['a.mjs', `    return { ok: false, errorType: 'aa' }`, ['aa']],
                ['a.mjs', `    errorType = 'bb'`, ['bb']],
                ['a.mjs', `    x = { errorType: r.ok ? 'cc' : get(r, 'errorType', 'exec'), y: 'no' }`, ['cc']],
                ['a.mjs', `    return getErrorResult('some, text', 'dd')`, ['dd']],
                ['a.mjs', `    if (r.errorType === 'ee') {`, []],
                ['a.mjs', `    // errorType: 'ff'`, []],
                ['a.mjs', ` * errorType: 'ff'`, []],
                ['getErrorType.mjs', `        return 'gg'`, ['gg']],
                ['getErrorType.mjs', `    return x ? 'hh' : 'ii'`, ['hh', 'ii']],
                ['getErrorType.mjs', `    return has.call(r, 'pid') && r.pid === undefined`, []],
                ['a.mjs', `        return 'gg'`, []],
            ]
            assert.deepEqual(cases.map(([f, code]) => errorTypesOfCode(f, code)), cases.map(([, , want]) => want))
        })

        it('檔頭一覽只取一覽段內之列', function() {
            assert.deepEqual(errorTypesOfHeader(`//   'no'  x\n// 【errorType一覽】\n//   'aa'  x\n//        'mid'\n//   'b-b' y\n\n\n//   'after' z\n`), ['aa', 'b-b'])
        })
    })
})
