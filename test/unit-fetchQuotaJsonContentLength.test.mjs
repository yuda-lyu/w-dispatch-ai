import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fetchQuotaJson from '../src/quota/fetchQuotaJson.mjs'

netGuard()


// unit-fetchQuotaJsonContentLength.test.mjs — fetchQuotaJson之content-length預檢明確判定(2026-12-15 da1221 第5項)
//
// 規格: 回應本文大小以maxBodyBytes為上限; content-length為十進位非負整數且超過上限者先擋(不讀本文);
// content-length無效或未給者視為「未給」(不預檢、不以其值判大小), 仍由串流上限逐塊把關。
// 修前以Number(header)轉換: 'abc'得NaN而悄悄略過預檢(意圖不明); '1e9'、'Infinity'、'0x10000'、'1.5e3'等依JS數值語法被當成有效長度而誤擋小本文。
// 本檔以全域fetch之替身(Response＋可計拉取次數之串流, 不連網)餵各種標頭值, 觀察結果與「串流被拉取之次數」(預檢擋下者為0)。


let MAX = 1024
let URL = 'http://quota.invalid/usage'
let SMALL = '{"a":1}'
//恰MAX位元組之合法JSON(8字元之外框＋1016個x)
let EXACT = `{"d":"${'x'.repeat(MAX - 8)}"}`


//mkResp, 產生帶指定content-length之Response; chunks為各塊字串, stat.pulls記串流被拉取之次數(highWaterMark 0: 只在讀取時才拉)
function mkResp(cl, chunks, stat) {
    let i = 0
    let stream = new ReadableStream({
        pull(ctrl) {
            if (i >= chunks.length) {
                ctrl.close()
                return
            }
            stat.pulls++
            ctrl.enqueue(new TextEncoder().encode(chunks[i++]))
        },
    }, { highWaterMark: 0 })
    let headers = {}
    if (cl !== undefined) {
        headers['content-length'] = cl
    }
    return new Response(stream, { status: 200, headers })
}

//run, 以替身取代全域fetch呼叫fetchQuotaJson, 回傳摘要[ok, errorType, error, pulls]
async function run(cl, chunks) {
    let stat = { pulls: 0 }
    let saved = globalThis.fetch
    globalThis.fetch = async () => mkResp(cl, chunks, stat)
    try {
        let r = await fetchQuotaJson(URL, { maxBodyBytes: MAX })
        return { ok: r.ok, errorType: r.errorType, error: r.error, data: r.data, pulls: stat.pulls }
    }
    finally {
        globalThis.fetch = saved
    }
}


describe('fetchQuotaJson之content-length預檢(明確判定)', function() {

    it('前提: 替身確實把標頭值原樣帶到Response(含非數字寫法), 且串流只在讀取時拉取', function() {
        let stat = { pulls: 0 }
        let vals = ['abc', '1e9', 'Infinity', '0x10000', '5, 5']
        let got = vals.map((v) => mkResp(v, [SMALL], stat).headers.get('content-length'))
        assert.strict.deepEqual(got, vals)
        assert.strict.equal(stat.pulls, 0)
    })

    it('十進位長度且超過上限: 預檢即擋(toolarge, bytes為標頭值), 串流一次都不拉(含30位數之大數)', async function() {
        let r1 = await run(String(MAX + 1), [SMALL])
        let r2 = await run('2000', [SMALL])
        let r3 = await run('1' + '0'.repeat(29), [SMALL])
        assert.strict.deepEqual([r1.ok, r1.errorType, r1.error, r1.pulls], [false, 'toolarge', `response body too large: ${MAX + 1} bytes over limit ${MAX}`, 0])
        assert.strict.deepEqual([r2.ok, r2.errorType, r2.pulls], [false, 'toolarge', 0])
        assert.strict.deepEqual([r3.ok, r3.errorType, r3.pulls], [false, 'toolarge', 0])
    })

    it('十進位長度恰等於上限: 不擋(界線); 本文恰MAX位元組亦成功', async function() {
        let r = await run(String(MAX), [EXACT])
        assert.strict.deepEqual([r.ok, r.errorType, r.data.d.length], [true, '', MAX - 8])
        assert.strict.equal(Buffer.byteLength(EXACT), MAX) //前提: 夾具本文恰為上限
    })

    it('標頭未給、空字串、0: 不預檢, 小本文成功', async function() {
        let rs = []
        for (let cl of [undefined, '', '0']) {
            let r = await run(cl, [SMALL])
            rs.push([r.ok, r.errorType, r.data.a])
        }
        assert.strict.deepEqual(rs, [[true, '', 1], [true, '', 1], [true, '', 1]])
    })

    it('標頭為非十進位數字之寫法(abc、12abc、-5、1.5、+5、5, 5、0x10、1e9、Infinity、0x10000、1.5e3): 視為未給, 不以其值判大小, 小本文成功(修前1e9、Infinity、0x10000、1.5e3被誤擋為toolarge)', async function() {
        let bad = ['abc', '12abc', '-5', '1.5', '+5', '5, 5', '0x10', '1e9', 'Infinity', '0x10000', '1.5e3']
        let rs = []
        for (let cl of bad) {
            let r = await run(cl, [SMALL])
            rs.push([cl, r.ok, r.errorType])
        }
        assert.strict.deepEqual(rs, bad.map((cl) => [cl, true, '']))
    })

    it('標頭無效時串流上限仍把關: 本文逐塊累計超過上限即toolarge(bytes為超限當下之累計), 並取消串流不讀完', async function() {
        let bad = ['abc', 'Infinity', '1.5e3', '5, 5']
        let rs = []
        for (let cl of bad) {
            let r = await run(cl, ['a'.repeat(600), 'b'.repeat(600), 'c'.repeat(600)])
            rs.push([cl, r.ok, r.errorType, r.error, r.pulls])
        }
        //第2塊後累計1200>1024即取消, 第3塊不拉
        assert.strict.deepEqual(rs, bad.map((cl) => [cl, false, 'toolarge', `response body too large: 1200 bytes over limit ${MAX}`, 2]))
    })

    it('標頭為有效之十進位但低報(說謊): 以串流實際量到之位元組為準, 仍toolarge', async function() {
        let r = await run('10', ['a'.repeat(600), 'b'.repeat(600)])
        assert.strict.deepEqual([r.ok, r.errorType, r.error, r.pulls], [false, 'toolarge', `response body too large: 1200 bytes over limit ${MAX}`, 2])
    })

})
