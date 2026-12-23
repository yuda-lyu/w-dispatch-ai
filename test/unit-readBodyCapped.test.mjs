import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import http from 'http'
import dispatchAi from '../src/dispatchAi.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { probeAnthropicKey } from '../src/probeAnthropicKeys.mjs'
import readBodyCapped, { MAX_REST_BODY_BYTES, BODY_TOO_LARGE } from '../src/readBodyCapped.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-readBodyCapped.test.mjs — 讀取HTTP回應本體之上限(共用函數)與其於四個REST轉接器、金鑰探測、遞補層之接線(2026-12-24)
//
// 規格來源: 帳本R-BODYCAP-1(sgud/rule/rulebook_response.md):
//   B1 readBodyCapped邊讀邊量: 恰為上限者收下, 逾限即取消串流並捨棄內容; content-length已逾限者不開始讀; 無串流介面者讀完再量; 讀取失敗照原樣拋出;
//   B2 REST之上限固定10 MB; 逾限回errorType 'invalid-response'、固定訊息、code為HTTP狀態碼、內容不留於結果, 並中止連線; 恰為上限者照常成功;
//   B3 金鑰探測逾限時不判為可用(HTTP 2xx回'other'), 非2xx照狀態碼分類;
//   B4 遞補層: HTTP 2xx而逾限與金鑰無關, 整組跳過; 非2xx者照舊換下一把金鑰.
// 伺服器為本行程內之127.0.0.1(listen 0), 不連任何供應商端點。


let KEY1 = 'sk-body-cap-test-0001'
let KEY2 = 'sk-body-cap-test-0002'
let KINDS = ['api-anthropic', 'api-openai-compat', 'api-openai-responses', 'api-typesafe-systemone']

//GOOD, 各kind之有效成功回應
let GOOD = {
    'api-anthropic': { type: 'message', role: 'assistant', content: [{ type: 'text', text: 'OK' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } },
    'api-openai-compat': { choices: [{ message: { role: 'assistant', content: 'OK' }, finish_reason: 'stop' }] },
    'api-openai-responses': { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'OK' }] }] },
    'api-typesafe-systemone': { model: 'm', answers: { q: { type: 'noul', noul: 0.5 } } },
}


//createServer, 路徑首段為<kind>, 次段為模式, 三段為HTTP狀態碼:
//  endless  不帶content-length而持續送出, 至對端斷線或達上限之四倍為止
//  declared 帶逾限1位元組之content-length而只送數個位元組, 其後停住
//  exact    有效回應後補空白至恰為上限; plus1 同上而多1位元組(皆不帶content-length)
//  small    有效回應
async function createServer() {
    let log = [] //{ mode, key, sent, closedEarly }
    let sockets = new Set()
    let server = http.createServer((req, res) => {
        let [, kind, mode, status] = req.url.split('/')
        let rec = { mode, key: String(req.headers['x-api-key'] || req.headers.authorization || '').replace(/^Bearer /, ''), sent: 0, closedEarly: false }
        log.push(rec)
        res.on('error', () => {})
        res.on('close', () => {
            rec.closedEarly = !res.writableFinished
        })
        req.resume()
        req.on('end', () => {
            let head = { 'Content-Type': 'application/json' }
            let good = Buffer.from(JSON.stringify(GOOD[kind]))
            if (mode === 'declared') {
                res.writeHead(Number(status), { ...head, 'Content-Length': MAX_REST_BODY_BYTES + 1 })
                res.write('{"a"')
                return
            }
            res.writeHead(Number(status), head)
            if (mode === 'small') {
                res.end(good)
                return
            }
            let total = { exact: MAX_REST_BODY_BYTES, plus1: MAX_REST_BODY_BYTES + 1, endless: MAX_REST_BODY_BYTES * 4 }[mode]
            let next = () => {
                while (rec.sent < total) {
                    let n = Math.min(65536, total - rec.sent)
                    let b = Buffer.alloc(n, 32)
                    if (rec.sent === 0) {
                        good.copy(b)
                    }
                    rec.sent += n
                    if (res.destroyed) {
                        return
                    }
                    if (!res.write(b)) {
                        res.once('drain', next)
                        return
                    }
                }
                res.end()
            }
            next()
        })
    })
    server.on('connection', (s) => {
        sockets.add(s)
        s.on('close', () => sockets.delete(s))
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    return {
        url: (kind, mode, status = 200) => `http://127.0.0.1:${server.address().port}/${kind}/${mode}/${status}`,
        log,
        close: () => new Promise((resolve) => {
            for (let s of sockets) {
                s.destroy()
            }
            server.close(resolve)
        }),
    }
}

//waitFor, 等條件成立(上限10秒)
async function waitFor(f) {
    let t = Date.now()
    while (!f() && Date.now() - t < 10000) {
        await new Promise((resolve) => setTimeout(resolve, 10))
    }
    return f()
}


describe('readBodyCapped: 讀取回應本體並設上限(帳本R-BODYCAP-1)', function() {

    cliGuard()

    //mkStream, 逐塊供應之串流, 記錄拉取次數與有無被取消
    let mkStream = (chunks, stat) => new ReadableStream({
        pull(ctrl) {
            if (stat.pulls >= chunks.length) {
                ctrl.close()
                return
            }
            ctrl.enqueue(chunks[stat.pulls++])
        },
        cancel() {
            stat.canceled = true
        },
    }, { highWaterMark: 0 })

    it('B1 上限固定10 MB, 逾限訊息為固定文字', function() {
        assert.deepEqual([MAX_REST_BODY_BYTES, BODY_TOO_LARGE], [10485760, 'INVALID_RESPONSE: response body exceeds the 10 MB limit'])
    })

    it('B1 串流: 恰為上限者完整收下(依位元組而非字元量); 逾限於超過之當塊即取消、其後不再拉取, 內容捨棄', async function() {
        let b = (s) => new Uint8Array(Buffer.from(s))
        let s1 = { pulls: 0, canceled: false }
        let r1 = await readBodyCapped(new Response(mkStream([b('甲'), b('ab')], s1)), 5)
        assert.deepEqual([r1.ok, r1.raw.toString('utf8'), r1.bytes, s1.canceled], [true, '甲ab', 5, false])
        let s2 = { pulls: 0, canceled: false }
        let r2 = await readBodyCapped(new Response(mkStream([b('甲'), b('abc'), b('x'), b('y')], s2)), 5)
        assert.deepEqual([r2.ok, r2.raw.length, r2.bytes, s2], [false, 0, 6, { pulls: 2, canceled: true }])
    })

    it('B1 content-length: 已逾限者不開始讀; 恰為上限、無效或偏小者仍以實際讀到者為準', async function() {
        let b = new Uint8Array(4)
        let run = async (cl) => {
            let stat = { pulls: 0, canceled: false }
            let r = await readBodyCapped(new Response(mkStream([b, b], stat), { headers: { 'content-length': cl } }), 5)
            return [r.ok, r.bytes, stat.pulls]
        }
        assert.deepEqual([await run('6'), await run('5'), await run('1'), await run('abc'), await run('1e9')], [[false, 6, 0], [false, 8, 2], [false, 8, 2], [false, 8, 2], [false, 8, 2]])
    })

    it('B1 無串流介面之替身: 以arrayBuffer或text整份讀取後再量; 無本體者為空', async function() {
        let ab = { arrayBuffer: async () => new Uint8Array([97, 98, 99]).buffer }
        let tx = { text: async () => '甲a' }
        let r = [await readBodyCapped(ab, 3), await readBodyCapped(ab, 2), await readBodyCapped(tx, 4), await readBodyCapped(tx, 3), await readBodyCapped(new Response(null), 3)]
        assert.deepEqual(r.map((x) => [x.ok, x.raw.toString('utf8'), x.bytes]), [[true, 'abc', 3], [false, '', 3], [true, '甲a', 4], [false, '', 4], [true, '', 0]])
    })

    it('B1 讀取中途失敗照原樣拋出', async function() {
        let err = new Error('stream broken')
        let bad = new ReadableStream({
            pull(ctrl) {
                ctrl.error(err)
            },
        })
        await assert.rejects(readBodyCapped(new Response(bad), 10), (e) => e === err)
    })

})


describe('REST轉接器、金鑰探測與遞補層: 回應本體逾上限(帳本R-BODYCAP-1)', function() {

    cliGuard()

    let svr = null

    before(async function() {
        svr = await createServer()
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
    })

    beforeEach(function() {
        svr.log.length = 0
    })

    let optOf = (kind, mode, status) => ({
        baseURL: svr.url(kind, mode, status),
        key: KEY1,
        model: 'm',
        timeoutMs: 60000,
        ...(kind === 'api-typesafe-systemone' ? { questions: { q: { type: 'noul', instructions: 'x' } } } : {}),
    })

    for (let kind of KINDS) {

        it(`B2 ${kind}: 持續送出之本體於逾10 MB時停止並中止連線, 回invalid-response與固定訊息, 內容不留於結果`, async function() {
            let r = await dispatchAi(kind, 'abc', optOf(kind, 'endless', 200))
            assert.deepEqual([r.ok, r.errorType, r.error, r.code, r.attempts, r.stdout || '', r.stderr || ''], [false, 'invalid-response', BODY_TOO_LARGE, 200, 1, '', ''])
            assert.equal(await waitFor(() => svr.log[0].closedEarly), true)
            assert.equal(svr.log[0].sent < MAX_REST_BODY_BYTES * 4, true) //對端未能送完
        })

        it(`B2 ${kind}: content-length已逾上限者不等其本體(對端停住亦立即回報), 不落為逾時`, async function() {
            let r = await dispatchAi(kind, 'abc', optOf(kind, 'declared', 200))
            assert.deepEqual([r.ok, r.errorType, r.error, r.code], [false, 'invalid-response', BODY_TOO_LARGE, 200])
            assert.equal(await waitFor(() => svr.log[0].closedEarly), true)
        })

        it(`B2 ${kind}: 恰為上限者照常成功, 多1位元組即失敗; 一般回應不變`, async function() {
            let r = []
            for (let mode of ['small', 'exact', 'plus1']) {
                let t = await dispatchAi(kind, 'abc', optOf(kind, mode, 200))
                r.push([mode, t.ok, t.ok ? t.stdout : t.error])
            }
            let want = kind === 'api-typesafe-systemone' ? JSON.stringify(GOOD[kind].answers) : 'OK'
            assert.deepEqual(r, [['small', true, want], ['exact', true, want], ['plus1', false, BODY_TOO_LARGE]])
        })

        it(`B2 ${kind}: HTTP非2xx而本體逾上限者亦回invalid-response, code保留狀態碼`, async function() {
            let r = await dispatchAi(kind, 'abc', optOf(kind, 'endless', 401))
            assert.deepEqual([r.ok, r.errorType, r.error, r.code], [false, 'invalid-response', BODY_TOO_LARGE, 401])
        })

        it(`B4 ${kind}經遞補層: HTTP 200而逾上限時同組其餘金鑰不再試; HTTP 401而逾上限時照舊換下一把`, async function() {
            let run = async (status) => {
                svr.log.length = 0
                let { key, ...rest } = optOf(kind, 'declared', status)
                let r = await dispatchAiFallback('abc', { providers: [{ id: `${kind}:x`, kind, keys: [KEY1, KEY2], ...rest }] })
                return [r.ok, r.errorType, r.error, svr.log.map((x) => x.key)]
            }
            assert.deepEqual(await run(200), [false, 'invalid-response', BODY_TOO_LARGE, [KEY1]])
            assert.deepEqual((await run(401))[3].sort(), [KEY1, KEY2])
        })

    }

    it('B2 api-anthropic之failureKind: 2xx為other, 非2xx依狀態碼(401為key-invalid、429為rate-limit)', async function() {
        let r = []
        for (let status of [200, 401, 429]) {
            r.push((await dispatchAi('api-anthropic', 'abc', optOf('api-anthropic', 'declared', status))).failureKind)
        }
        assert.deepEqual(r, ['other', 'key-invalid', 'rate-limit'])
    })

    it('B3 金鑰探測: 2xx而逾上限不判為可用(kind other), 非2xx照狀態碼分類; 連線中止; 一般回應照舊為ok', async function() {
        let r = []
        for (let [mode, status] of [['endless', 200], ['declared', 200], ['declared', 401], ['declared', 429], ['small', 200]]) {
            let t = await probeAnthropicKey(KEY1, { baseURL: svr.url('api-anthropic', mode, status), timeoutMs: 60000 })
            r.push([t.ok, t.kind, t.status, t.detail])
        }
        assert.deepEqual(r, [
            [false, 'other', 200, BODY_TOO_LARGE],
            [false, 'other', 200, BODY_TOO_LARGE],
            [false, 'key-invalid', 401, BODY_TOO_LARGE],
            [false, 'rate-limit', 429, BODY_TOO_LARGE],
            [true, 'ok', 200, ''],
        ])
        assert.equal(await waitFor(() => svr.log.slice(0, 4).every((x) => x.closedEarly)), true)
        assert.equal(svr.log[0].sent < MAX_REST_BODY_BYTES * 4, true)
    })

    it('B2 本體停在上限內而遲不結束者照舊以逾時回報(timeoutMs涵蓋讀本體)', async function() {
        let hold = http.createServer((req, res) => {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.write('{"a"')
        })
        await new Promise((resolve) => hold.listen(0, '127.0.0.1', resolve))
        try {
            for (let kind of KINDS) {
                let r = await dispatchAi(kind, 'abc', { ...optOf(kind, 'small', 200), baseURL: `http://127.0.0.1:${hold.address().port}`, timeoutMs: 500 })
                assert.deepEqual([kind, r.ok, r.errorType], [kind, false, 'timeout'])
            }
        }
        finally {
            hold.closeAllConnections()
            await new Promise((resolve) => hold.close(resolve))
        }
    })

})
