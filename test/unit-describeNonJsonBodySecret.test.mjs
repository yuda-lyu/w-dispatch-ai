import assert from 'assert'
import http from 'http'
import describeNonJsonBody, { BODY_NOT_JSON } from '../src/describeNonJsonBody.mjs'
import * as redactNs from '../src/redactText.mjs' //命名空間匯入: 修前版無此具名匯出時為案內TypeError(紅), 不是整檔載入失敗
import dispatchApiAnthropic from '../src/dispatchApiAnthropic.mjs'
import dispatchApiOpenaiCompat from '../src/dispatchApiOpenaiCompat.mjs'
import dispatchApiOpenaiResponses from '../src/dispatchApiOpenaiResponses.mjs'
import dispatchApiTypesafeSystemone from '../src/dispatchApiTypesafeSystemone.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-describeNonJsonBodySecret.test.mjs — 「HTTP 200但本體非JSON」之診斷訊息: 本體前綴與本次請求所用之機密值重疊時不附hex(排程第649項①)
//
// 規格(排程第649項①, 2026-12-14): 四個REST轉接器之該診斷附本體前16位元組hex; hex是同一內容之另一種編碼, 文字遮罩認不出;
//   伺服器若在本體回顯本次請求所用之金鑰(含前後空白、`Bearer `前綴、大小寫不同之形), 其hex會把金鑰前綴原樣外顯。
//   故前綴含任一機密值(變體)時不附hex、改附固定說明(含原因); 判定與遮罩同源(redactText之機密值變體, 不另寫一份; 帳本D1)。
// 全部打本機假伺服器(迴環位址), 不發出任何外部請求。


let KEY = 'sk-test-NONJSONKEY-123456'
let OMIT = 'first bytes omitted: body prefix overlaps a credential used for this request'
let HDR = new Headers({ 'content-type': 'text/html' })
let enc = (s) => new TextEncoder().encode(s)
let hexOf = (s) => Buffer.from(s, 'utf8').subarray(0, 16).toString('hex')


//前綴含機密值之各種形態(2026-12-14規格列舉: 前後空白、`Bearer `前綴、大小寫)
let OVERLAP_BODIES = [
    ['本體以金鑰起頭', `${KEY} was rejected by upstream`],
    ['前置空白後接金鑰', `   ${KEY} was rejected`],
    ['前置換行與空白後接金鑰', `\r\n  ${KEY}\r\n`],
    ['Bearer前綴(本體回顯去前綴之金鑰)', `Bearer ${KEY} invalid`],
    ['小寫之金鑰', `${KEY.toLowerCase()} was rejected`],
    ['大寫之金鑰', `${KEY.toUpperCase()} was rejected`],
    ['bearer全小寫前綴', `bearer ${KEY.toLowerCase()}`],
    ['金鑰起於第16個字元內而延伸至其後(前綴只含金鑰之前段)', `<pre>token=${KEY}</pre>`],
]


describe('describeNonJsonBody: 前綴與機密值重疊者不附hex', function() {

    it('前提(鑑別力): 修前形(不給機密值)對這些本體附hex, 且hex確實含金鑰之位元組(測試資料不是巧合無重疊)', function() {
        let r = []
        for (let [, body] of OVERLAP_BODIES) {
            let s = describeNonJsonBody(enc(body), HDR)
            r.push([s.includes(hexOf(body)), s.includes(OMIT)])
        }
        assert.strict.deepEqual(r, OVERLAP_BODIES.map(() => [true, false]))
    })

    it('前綴含機密值(各變體)時不附hex、改附固定說明; 位元組數、content-encoding、content-type與BODY_NOT_JSON前綴不變', function() {
        let r = []
        for (let [, body] of OVERLAP_BODIES) {
            let u8 = enc(body)
            let s = describeNonJsonBody(u8, HDR, [KEY])
            r.push([s.startsWith(BODY_NOT_JSON), s.includes(OMIT), s.includes(hexOf(body)), s.includes(`${u8.length} bytes`), s.endsWith('content-encoding=none, content-type=text/html)')])
        }
        assert.strict.deepEqual(r, OVERLAP_BODIES.map(() => [true, true, false, true, true]))
    })

    it('機密值之形態: 登錄值本身帶前後空白或Bearer前綴(如Authorization標頭值)時, 本體回顯其本體亦判重疊', function() {
        let body = `${KEY} rejected`
        let r = []
        for (let secret of [`  ${KEY}  `, `Bearer ${KEY}`, `bearer ${KEY}`, ` Bearer ${KEY} `]) {
            let s = describeNonJsonBody(enc(body), HDR, [secret])
            r.push([s.includes(OMIT), s.includes(hexOf(body))])
        }
        assert.strict.deepEqual(r, [[true, false], [true, false], [true, false], [true, false]])
    })

    it('JSON跳脫形: 含引號、反斜線之金鑰於本體以跳脫形回顯時亦判重疊', function() {
        let key = 'sk-te"st\\KEY-9999999'
        let esc = JSON.stringify(key).slice(1, -1)
        let body = `{"echo":"${esc}"}`
        let s = describeNonJsonBody(enc(body), HDR, [key])
        assert.strict.deepEqual([s.includes(OMIT), s.includes(hexOf(body))], [true, false])
    })

    it('不重疊者原樣附hex(格式不變): 無機密值、機密值不在前綴、機密值起於前綴之外、機密值不足6字元', function() {
        let html = '<html>gateway error</html>'
        let after = `${'x'.repeat(16)}${KEY}` //金鑰起於第17個字元(前綴16個字元之外)
        let r = []
        r.push(describeNonJsonBody(enc(html), HDR))
        r.push(describeNonJsonBody(enc(html), HDR, [KEY]))
        r.push(describeNonJsonBody(enc(after), HDR, [KEY]))
        r.push(describeNonJsonBody(enc(`short ${html}`), HDR, ['short']))
        let rr = [
            `${BODY_NOT_JSON} (26 bytes, first bytes ${hexOf(html)}..., content-encoding=none, content-type=text/html)`,
            `${BODY_NOT_JSON} (26 bytes, first bytes ${hexOf(html)}..., content-encoding=none, content-type=text/html)`,
            `${BODY_NOT_JSON} (${after.length} bytes, first bytes ${hexOf(after)}..., content-encoding=none, content-type=text/html)`,
            `${BODY_NOT_JSON} (${6 + html.length} bytes, first bytes ${hexOf(`short ${html}`)}..., content-encoding=none, content-type=text/html)`,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('界線: 金鑰起於第16個字元(索引15)者判重疊、起於索引16者不判; 本體為壓縮位元組(非UTF-8)與空本體不拋錯', function() {
        let at15 = `${'y'.repeat(15)}${KEY}`
        let at16 = `${'y'.repeat(16)}${KEY}`
        let gz = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe, 0x80, 0x81, 0xc3, 0x28, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06])
        let r = [
            describeNonJsonBody(enc(at15), HDR, [KEY]).includes(OMIT),
            describeNonJsonBody(enc(at16), HDR, [KEY]).includes(OMIT),
            describeNonJsonBody(gz, HDR, [KEY]).includes(`first bytes ${Buffer.from(gz).subarray(0, 16).toString('hex')}...`),
            describeNonJsonBody(new Uint8Array(0), HDR, [KEY]).includes('first bytes (none)'),
        ]
        assert.strict.deepEqual(r, [true, false, true, true])
    })

    it('解碼視窗: 機密值含控制字元時其JSON跳脫形每字元6位元組(\\u0001), 起於前綴內而延伸甚長之跳脫形仍判重疊(視窗須涵蓋6倍機密值長度)', function() {
        let N = 40
        let sec = Array.from({ length: N }, (_, i) => String.fromCharCode(1 + (i % 7))).join('') //\u0001～\u0007, 跳脫形皆為6個字元
        let esc = JSON.stringify(sec).slice(1, -1)
        let body = `${'a'.repeat(15)}${esc} tail` //跳脫形起於索引15(前綴內)
        let s = describeNonJsonBody(enc(body), HDR, [sec])
        let r = [
            esc.length === 6 * N,
            15 + esc.length > 16 + 4 * N + 16, //前提(鑑別力): 所需解碼長度(15 + 6N)超過4倍視窗, 取4倍者會漏判而外顯hex
            s.includes(OMIT),
            s.includes(hexOf(body)),
        ]
        assert.strict.deepEqual(r, [true, true, true, false])
    })

    it('secrets非陣列或含非字串者視為無機密值(不拋錯、格式不變)', function() {
        let body = `${KEY} x`
        let base = describeNonJsonBody(enc(body), HDR)
        let r = [undefined, null, KEY, { 0: KEY }, [null, 123, {}, undefined]].map((s) => describeNonJsonBody(enc(body), HDR, s) === base)
        assert.strict.deepEqual(r, [true, true, true, true, true])
    })

})


describe('prefixOverlapsSecret(redactText): 前n個字元與機密值變體重疊之判定', function() {

    it('起點落在前n字元內即重疊(可延伸至n之後); 起點在n之後不重疊; 前綴整段為機密值之一段(≥6字元)亦重疊', function() {
        let f = redactNs.prefixOverlapsSecret
        let r = [
            f(`Bearer ${KEY} rest`, 16, [KEY]),
            f(`${'a'.repeat(16)}${KEY}`, 16, [KEY]),
            f(KEY.slice(3, 20), 16, [KEY]), //本體為金鑰之中段
            f('<html>ok</html>', 15, [KEY]),
            f(`${KEY}`, 0, [KEY]), //n為0: 無前綴
        ]
        assert.strict.deepEqual(r, [true, false, true, false, false])
    })

    it('前綴整段為機密值之一段時須達6字元才判重疊(與遮罩同源之下限; 5字元不判、6字元判)', function() {
        let f = redactNs.prefixOverlapsSecret
        assert.strict.deepEqual([f(KEY.slice(3, 8), 5, [KEY]), f(KEY.slice(3, 9), 6, [KEY])], [false, true])
    })

    it('機密值長度恰6字元即處理(下限為「不足6字元者略過」): 6字元判重疊、5字元不判', function() {
        let f = redactNs.prefixOverlapsSecret
        assert.strict.deepEqual([f('abcdef tail', 11, ['abcdef']), f('abcde tail', 10, ['abcde'])], [true, false])
    })

    it('JSON跳脫形之起點: 跳脫形起於索引n-1(前綴最後一個字元)判重疊、起於n不判(跳脫形首字元為反斜線, 不可被截掉)', function() {
        let f = redactNs.prefixOverlapsSecret
        let key = '"sk-test-QUOTEKEY'
        let esc = JSON.stringify(key).slice(1, -1)
        assert.strict.deepEqual([esc.startsWith('\\"'), f(`${'a'.repeat(15)}${esc} tail`, 16, [key]), f(`${'a'.repeat(16)}${esc} tail`, 16, [key])], [true, true, false])
    })

    it('JSON跳脫形之尾端: 前綴整段為跳脫形之結尾段(含被跳脫之引號)時判重疊(跳脫形之最後一個字元不可被截掉)', function() {
        let f = redactNs.prefixOverlapsSecret
        let key = 'sk-test-QUOTEKEY"'
        let tail = JSON.stringify(key).slice(1, -1).slice(-10) //QUOTEKEY\"
        assert.strict.deepEqual([tail.endsWith('\\"'), key.toLowerCase().includes(tail.toLowerCase()), f(tail, tail.length, [key])], [true, false, true])
    })

    it('登錄值帶Bearer前綴、本體只回顯去前綴之金鑰: 起點恰在前n字元內判重疊, 在n之後不判(去Bearer前綴之變體)', function() {
        let f = redactNs.prefixOverlapsSecret
        let bearer = `Bearer ${KEY}`
        assert.strict.deepEqual([f(`xx ${KEY}`, 4, [bearer]), f(`xx ${KEY}`, 3, [bearer])], [true, false])
    })

    it('登錄值帶前後空白與Bearer前綴(整個Authorization標頭值)、本體回顯去空白之「Bearer 金鑰」整段(起點0)時判重疊(去空白之變體)', function() {
        let f = redactNs.prefixOverlapsSecret
        let hdr = ` Bearer ${KEY} `
        assert.strict.deepEqual([f(`Bearer ${KEY} tail`, 3, [hdr]), f(`Zearer ${KEY} tail`, 3, [hdr])], [true, false])
    })

})


//假伺服器: 一律HTTP 200、text/html、本體為目前設定之字串(不是JSON)
function createBodyServer() {
    let state = { body: '', hits: 0 }
    let server = http.createServer((req, res) => {
        req.resume()
        req.on('end', () => {
            state.hits++
            res.writeHead(200, { 'content-type': 'text/html' })
            res.end(state.body)
        })
    })
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            resolve({
                state,
                url: `http://127.0.0.1:${server.address().port}`,
                close: () => new Promise((resolve) => server.close(resolve)),
            })
        })
    })
}


describe('四個REST轉接器: HTTP 200非JSON之診斷訊息不外顯含機密值前綴之hex', function() {

    let srv = null

    before(async function() {
        srv = await createBodyServer()
    })

    after(async function() {
        if (srv) {
            await srv.close()
        }
    })

    let Q = { urgent: { type: 'noul', instructions: '是否急迫?' } }
    let ADAPTERS = [
        ['dispatchApiAnthropic', () => dispatchApiAnthropic('abc', { baseURL: srv.url, key: KEY, model: 'm1', maxRetries: 0 })],
        ['dispatchApiOpenaiCompat', () => dispatchApiOpenaiCompat('abc', { baseURL: srv.url, key: KEY, model: 'm1', maxRetries: 0 })],
        ['dispatchApiOpenaiResponses', () => dispatchApiOpenaiResponses('abc', { baseURL: srv.url, key: KEY, model: 'm1', maxRetries: 0 })],
        ['dispatchApiTypesafeSystemone', () => dispatchApiTypesafeSystemone('abc', { baseURL: srv.url, key: KEY, questions: Q, maxRetries: 0 })],
    ]

    it('前提: 假伺服器回非JSON、四家皆以invalid-response回報且error以BODY_NOT_JSON開頭(不帶機密值時附hex)', async function() {
        srv.state.body = '<html>bad gateway</html>'
        let r = []
        for (let [name, run] of ADAPTERS) {
            let t = await run()
            r.push([name, t.ok, t.errorType, t.error.startsWith(BODY_NOT_JSON), t.error.includes(hexOf(srv.state.body)), t.error.includes('omitted')])
        }
        assert.strict.deepEqual(r, ADAPTERS.map(([name]) => [name, false, 'invalid-response', true, true, false]))
    })

    for (let [label, body] of OVERLAP_BODIES) {
        it(`本體前綴含金鑰(${label}): 四家之error不含hex、含固定說明、整個結果不含金鑰全文與其前綴之hex`, async function() {
            srv.state.body = body
            let hex = hexOf(body)
            let r = []
            for (let [name, run] of ADAPTERS) {
                let t = await run()
                let all = JSON.stringify(t)
                r.push([name, t.errorType, t.error.startsWith(BODY_NOT_JSON), t.error.includes('omitted: body prefix overlaps a credential'), t.error.includes(hex), all.includes(hex), all.includes(KEY)])
            }
            assert.strict.deepEqual(r, ADAPTERS.map(([name]) => [name, 'invalid-response', true, true, false, false, false]))
        })
    }

    it('本體不含金鑰時四家照舊附hex(對照: 判定不是一律省略)', async function() {
        srv.state.body = `<html>${'z'.repeat(40)}</html>`
        let hex = hexOf(srv.state.body)
        let r = []
        for (let [name, run] of ADAPTERS) {
            let t = await run()
            r.push([name, t.error.includes(`first bytes ${hex}...`), t.error.includes('omitted')])
        }
        assert.strict.deepEqual(r, ADAPTERS.map(([name]) => [name, true, false]))
    })

})
