import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import os from 'os'
import { stripVTControlCharacters } from 'node:util'
import stripVt, { stripVtLine } from '../src/stripVt.mjs'
import extractJsonLoose from '../src/wkf/extractJsonLoose.mjs'
import { parseDenyLine } from '../src/opencodeDeny.mjs'
import parseOpencodeEvents from '../src/parseOpencodeEvents.mjs'
import filterOpencodeFree, { parseModelIds } from '../src/filterOpencodeFree.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-stripVt.test.mjs — 去除終端控制序列之共用函數與其使用處
//
// 規格來源: 帳本R-VT-1(sgud/rule/rulebook_response.md):
//   V1 去除以ESC起頭之控制序列(色碼、清行、游標移動、顯隱游標、已終止之標題等), 其餘文字逐字不變;
//   V2 字串內之單一字元起始符U+009B與其後之文字保留;
//   V3 已知限制: 內建函數不認得者留在原處、未終止之標題序列去到其後第一個BEL或ST、ESC緊接「[1,2]」失去陣列起首;
//   V5 結果與「以U+009B切段、逐段套內建函數」逐字相同, 而耗時與長度成正比(未終止之標題序列再多亦同);
//   V4 取JSON、簽章行、錯誤訊息前綴、模型清單四處皆經此函數: 控制碼(非色碼)不使其判讀失敗(額度錯誤列與診斷尾段之案見unit-opencodeLimit、unit-failureDiag);
//   V6 stripVtLine(單行診斷文字): 先去「ESC[參數 中介字元 終止字元」之序列(含內建函數不認得者)再套stripVt; ESC緊接「[1,2]」者失去其前段, 故取JSON用stripVt.


let ESC = '\u001b'
let BEL = '\u0007'
let ST = `${ESC}\\`
let C1 = '\u009b'

//CTRL, 改前「只去色碼」留下之控制序列(皆為有終止者)
let CTRL = {
    '清行': `${ESC}[2K`,
    '清螢幕': `${ESC}[2J`,
    '游標定位': `${ESC}[1;2H`,
    '游標上移': `${ESC}[1A`,
    '隱藏游標': `${ESC}[?25l`,
    '顯示游標': `${ESC}[?25h`,
    '字元集': `${ESC}(B`,
    '標題(BEL)': `${ESC}]0;title${BEL}`,
    '標題(ST)': `${ESC}]0;title${ST}`,
}


describe('去除終端控制序列(帳本R-VT-1)', function() {

    cliGuard()

    it('V1 色碼與各控制序列皆去除, 其餘文字逐字保留', function() {
        let r = Object.values(CTRL).map((s) => stripVt(`a${s}b${ESC}[31mc${ESC}[0m`))
        assert.deepEqual(r, r.map(() => 'abc'))
        assert.equal(stripVt(`${ESC}[1;38;5;208m甲${ESC}[0m\r\n\t乙`), '甲\r\n\t乙')
    })

    it('V1 不含控制序列之一般文字與JSON逐字不變(含方括號、反斜線、跳脫碼、換行、表情符號)', function() {
        let list = [
            '{"a":[1,2,{"b":"x[0m]y"}],"c":"line1\\nline2","d":"\\u001b[31m"}',
            '[1, 2, 3]',
            '一般文字 [註1] (B ]0;title \\ 100% 😀\r\n\t結尾',
            JSON.stringify({ s: 'a\u007f\u0080\u00a0b', n: -0.5e-7, z: null }),
            '',
        ]
        assert.deepEqual(list.map((s) => stripVt(s)), list)
    })

    it('V1 非字串以String轉, undefined與null為空字串', function() {
        assert.deepEqual([stripVt(undefined), stripVt(null), stripVt(5), stripVt(false)], ['', '', '5', 'false'])
    })

    it('V2 U+009B與其後之文字保留(內建函數直接套於全文時會刪去其後之英數字); 同一段內之ESC序列照去', function() {
        let s = `{"t":"${C1}2026 年"}`
        assert.equal(stripVt(s), s)
        assert.deepEqual(extractJsonLoose(s), { t: `${C1}2026 年` })
        assert.equal(stripVt(`${ESC}[2K${C1}31mA${ESC}[0m${C1}`), `${C1}31mA${C1}`)
    })

    it('V3 已知限制(釘住現況, 供內建函數改變時察覺): 不認得之序列留在原處; 未終止之標題序列去到其後第一個BEL或ST; ESC緊接「[1,2]」失去陣列起首', function() {
        let kept = [`${ESC}[!p`, `${ESC}[ q`, `${ESC}[X`, `${ESC}[d`, `${ESC}[@`]
        assert.deepEqual(kept.map((s) => stripVt(`${s}x`)), kept.map((s) => `${s}x`))
        assert.equal(stripVt(`${ESC}]0;title {"a":1} 其後${BEL}尾`), '尾')
        assert.equal(stripVt(`${ESC}]0;title {"a":1} 其後${ST}尾`), '尾')
        assert.equal(stripVt(`${ESC}[1,2]`), ',2]')
    })

    it('V5 隨機組合之控制字元: 結果與以U+009B切段後逐段套內建函數逐字相同', function() {
        let parts = [ESC, ESC, `${ESC}]`, `${ESC}[`, BEL, ST, '\u009c', C1, ']', '[', '\\', '0', '31', ';', '?', 'm', 'x', '{"a":1}', '\n', '文']
        let seed = 20261224
        let rnd = (n) => {
            seed = (seed * 1103515245 + 12345) % 2147483648
            return Math.floor(seed / 65536) % n
        }
        for (let i = 0; i < 20000; i++) {
            let s = Array.from({ length: 1 + rnd(14) }, () => parts[rnd(parts.length)]).join('')
            assert.equal(stripVt(s), s.split(C1).map((t) => stripVTControlCharacters(t)).join(C1), JSON.stringify(s))
        }
    })

    it('V5 大量未終止之標題序列: 2 MB 亦於測試時限內完成(逐一掃到結尾者需數分鐘), JSON照樣取得', function() {
        let s = `${ESC}]0;x`.repeat(400000)
        assert.deepEqual(extractJsonLoose(`${s}{"a":1}`), { a: 1 })
    })

    it('V6 stripVtLine: 各控制序列與內建函數不認得之ESC[序列皆去除, 其餘文字逐字保留; 非字串處理同stripVt', function() {
        let all = [...Object.values(CTRL), `${ESC}[31m`, `${ESC}[38:2::255:0:0m`, `${ESC}]8;;https://x.example/${BEL}`, `${ESC}[!p`, `${ESC}[ q`, `${ESC}[X`, `${ESC}[1;2@`]
        assert.deepEqual(all.map((s) => stripVtLine(`${s}a${s}b 甲 [1,2]${s}`)), all.map(() => 'ab 甲 [1,2]'))
        assert.deepEqual([stripVtLine(undefined), stripVtLine(null), stripVtLine(5), stripVtLine(`${C1}2026 年`), stripVtLine('a\tb  c')], ['', '', '5', `${C1}2026 年`, 'a\tb  c'])
    })

    it('V4 extractJsonLoose: 物件或陣列之前後夾任一控制序列時照樣取得(改前控制碼內之「[」被當成陣列起首而取不到)', function() {
        for (let [name, s] of Object.entries(CTRL)) {
            assert.deepEqual([name, extractJsonLoose(`${s}說明：${s}{"a":[1,2]}${s}完`)], [name, { a: [1, 2] }])
            assert.deepEqual([name, extractJsonLoose(`${s}[1,2]${s}`)], [name, [1, 2]])
        }
        assert.deepEqual([undefined, null, '', 0, 'x'].map((v) => extractJsonLoose(v)), [null, null, null, null, null])
    })

    it('V4 opencodeDeny.parseDenyLine: 簽章行內夾任一控制序列時照樣判出', function() {
        for (let [name, s] of Object.entries(CTRL)) {
            let line = `${s}! permission ${s}requested: bash (node -e "1"); ${s}auto-rejecting${s}`
            assert.deepEqual([name, parseDenyLine(line)], [name, { category: 'bash', pattern: 'node -e "1"' }])
        }
    })

    it('V4 parseOpencodeEvents: 錯誤訊息行首夾任一控制序列時, 前綴「Error: 」照去、訊息不留控制碼', function() {
        for (let [name, s] of Object.entries(CTRL)) {
            let ev = { type: 'error', error: { name: 'UnknownError', data: { message: `${s}Error: Model is disabled${s}` } } }
            let r = parseOpencodeEvents(JSON.stringify(ev))
            assert.deepEqual([name, r.stderr], [name, `Error: Model is disabled${os.EOL}`])
        }
    })

    it('V4 filterOpencodeFree之模型清單: 行首夾任一控制序列之模型照樣列出', function() {
        for (let [name, s] of Object.entries(CTRL)) {
            assert.deepEqual([name, parseModelIds(`${s}opencode/a-free\r\n${ESC}[32mopencode/b-free${ESC}[0m${s}\n`)], [name, ['opencode/a-free', 'opencode/b-free']])
        }
    })

    it('V4 filterOpencodeFree之查詢失敗訊息: stderr之控制序列去除', async function() {
        let r = await filterOpencodeFree([], { query: async () => ({ ok: false, error: 'Exit code 1', stderr: `${ESC}[2K${ESC}[31mboom${ESC}[0m` }) })
        assert.deepEqual([r.ok, r.errorType, r.error], [false, 'exit', 'Exit code 1 | boom'])
    })

})
