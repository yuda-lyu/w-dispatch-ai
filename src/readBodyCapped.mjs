import get from 'lodash-es/get.js'
import isstr from 'wsemi/src/isstr.mjs'
import isfun from 'wsemi/src/isfun.mjs'


// readBodyCapped.mjs — 讀取HTTP回應本體並設位元組上限(內部模組; 額度查詢fetchQuotaJson、四個REST轉接器與probeAnthropicKeys共用之單一來源; 帳本R-BODYCAP-1)
//
// 【為何需要】回應本體由對端決定: 異常之閘道或導向頁可回極大或不終止之本體, 不設上限即一路累積於記憶體。
//   邊讀邊量, 超過上限即取消串流, 不先讀完再量; 有content-length且已超過者不開始讀。
// 【上限】REST與金鑰探測固定MAX_REST_BODY_BYTES(與命令列輸出之上限同: wsemi execCli之maxBuffer預設), 不設選項; 額度查詢自有較小之預設(fetchQuotaJson之maxBodyBytes)。
// 【呼叫端須自行中止連線】本函數只取消讀取; 逾限後由呼叫端對其AbortController呼叫abort。


//MAX_REST_BODY_BYTES, REST轉接器與金鑰探測之回應本體上限位元組(10 MB)
let MAX_REST_BODY_BYTES = 10 * 1024 * 1024

//BODY_TOO_LARGE, REST回應本體逾限之錯誤訊息(固定文字, 不帶輸入內容; dispatchAiFallback據此判定)
let BODY_TOO_LARGE = 'INVALID_RESPONSE: response body exceeds the 10 MB limit'


/**
 * 解析content-length標頭值(2026-12-15 da1221 第5項)
 *
 * 只收純十進位數字字串(去前後空白後), 其餘一律視為「未給」(回null), 由其後之串流上限把關:
 * 修前以Number()轉換, 對'abc'得NaN而悄悄略過預檢(意圖不明), 對'1e9'、'Infinity'、'0x10'、'-5'、'1.5'等非標準寫法則依JS數值語法解讀,
 * 與HTTP規格之1*DIGIT不一致(合法之content-length只有十進位非負整數)。多值('5, 5')亦非單一十進位數字, 視為未給。
 *
 * @param {*} v 輸入標頭值(Headers.get之回傳: 字串或null)
 * @returns {Number|null} 回傳非負整數(可為超過安全整數之近似值, 供與上限比大小), 無效或未給為null
 */
function parseContentLength(v) {
    if (!isstr(v)) {
        return null
    }
    let s = v.trim()
    if (!/^[0-9]+$/.test(s)) {
        return null
    }
    return Number(s)
}


/**
 * 讀取回應本體, 超過上限即中止
 *
 * 讀取失敗(連線中斷、逾時中止等)照原樣拋出，由呼叫端之try接
 *
 * @param {Object} r 輸入fetch之Response(或具同名方法之替身)
 * @param {Number} maxBytes 輸入上限位元組正整數
 * @returns {Promise} 回傳Promise，resolve回傳物件，內含ok(未逾限為true)、raw(原始位元組之Buffer，逾限時為空)、bytes(已讀位元組；依content-length預檢而逾限者為該標頭值)
 * @example
 *
 * import readBodyCapped from './src/readBodyCapped.mjs'
 *
 * let a = await readBodyCapped(new Response('abc'), 10)
 * console.log(a.ok, a.raw.toString('utf8'), a.bytes)
 * // => true 'abc' 3
 *
 * let b = await readBodyCapped(new Response('abc'), 2)
 * console.log(b.ok, b.raw.length)
 * // => false 0
 *
 */
async function readBodyCapped(r, maxBytes) {
    let over = (bytes) => ({ ok: false, raw: Buffer.alloc(0), bytes })

    //content-length, 先擋明顯超限者, 不必開始讀; 無效或未給者(null)不預檢, 仍走下方之串流上限
    let cl = isfun(get(r, 'headers.get', null)) ? parseContentLength(r.headers.get('content-length')) : null
    if (cl !== null && cl > maxBytes) {
        return over(cl)
    }

    //無串流介面時(無本體之回應、注入之替身)退回整份讀取, 讀完再量
    let body = get(r, 'body', null)
    if (!body || !isfun(body.getReader)) {
        let raw = isfun(get(r, 'arrayBuffer', null)) ? Buffer.from(await r.arrayBuffer()) : Buffer.from(await r.text())
        return raw.length > maxBytes ? over(raw.length) : { ok: true, raw, bytes: raw.length }
    }

    //串流讀取, 邊讀邊量, 超限即取消
    let reader = body.getReader()
    let chunks = []
    let total = 0
    while (true) {
        let { done, value } = await reader.read()
        if (done) {
            break
        }
        total += value.byteLength
        if (total > maxBytes) {
            try {
                await reader.cancel()
            }
            catch {}
            return over(total)
        }
        chunks.push(Buffer.from(value))
    }
    return { ok: true, raw: Buffer.concat(chunks), bytes: total }
}


export default readBodyCapped
export { MAX_REST_BODY_BYTES, BODY_TOO_LARGE }
