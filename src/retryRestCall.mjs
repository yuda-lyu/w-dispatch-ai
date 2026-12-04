import pmRetry from 'wsemi/src/pmRetry.mjs'
import { retryFits, capByHints, createCutTracker } from './attemptDeadline.mjs'


// retryRestCall.mjs — REST轉接器四家(api-openai-compat、api-openai-responses、api-anthropic、api-typesafe-systemone)共用之重試(內部模組; 2026-12-04排程第896項C1)
//
// 【為何獨立成檔】四家之重試規則相同(次數、間隔、期限約束、封頂標記), 只差「哪些失敗不可重試」; 規則寫一處, 各家只給判定函數。
//   迴圈本體交wsemi pmRetry(至多maxRetries＋1次; callOnce之拒絕不重試、照原樣拋出; resolve之失敗結果由shouldRetry決定)。
// 【規則】①第1次之逾時即timeoutMs(遞補層已封頂), 其後以期限封頂(capByHints); ②間隔min(retryDelayMs × 已嘗試次數, 15000)(同execCli);
//   ③有期限(hints)時「剩餘 − 退避 < minAttemptMs」即不再重試; ④每次嘗試之結果交createCutTracker記封頂標記, 失敗之最終結果經mark補cutByDeadline。


//重試間隔上限(同execCli)
let MAX_RETRY_DELAY_MS = 15000


/**
 * 以REST轉接器之重試規則呼叫(成功或不可重試即回該次結果, 帶attempts)
 *
 * @param {Function} callAt 輸入(timeoutMs)=>Promise<結果物件>之單次呼叫函數，結果物件須有ok
 * @param {Object} opt 輸入設定物件
 * @param {Number} opt.maxRetries 輸入最多重試次數(非負整數；已由呼叫端判定)
 * @param {Number} opt.retryDelayMs 輸入重試間隔基準毫秒(正整數)
 * @param {Number} opt.timeoutMs 輸入單次逾時毫秒
 * @param {Object|null} opt.hints 輸入遞補層之期限提示(readAttemptHints之回傳)，無為null
 * @param {Function} opt.isFinal 輸入(失敗結果)=>Boolean，true代表不可重試
 * @returns {Promise} 回傳Promise，resolve回傳最後一次之結果物件(寫入attempts；失敗者另經封頂標記)，callAt拒絕時原樣reject
 * @example
 *
 * import retryRestCall from './src/retryRestCall.mjs'
 *
 * let n = 0
 * let r = await retryRestCall(async () => ({ ok: ++n >= 2 }), { maxRetries: 3, retryDelayMs: 1, timeoutMs: 1000, hints: null, isFinal: () => false })
 * console.log(r)
 * // => { ok: true, attempts: 2 }
 *
 */
async function retryRestCall(callAt, opt) {
    let { maxRetries, retryDelayMs, timeoutMs, hints, isFinal } = opt
    let cut = createCutTracker(hints)
    let delayOfN = (n) => Math.min(retryDelayMs * n, MAX_RETRY_DELAY_MS)
    let attempts = 0
    let r = await pmRetry(async (n) => {
        attempts = n
        let tmo = n > 1 ? capByHints(timeoutMs, hints) : timeoutMs
        let x = await callAt(tmo)
        cut.note(tmo, x)
        return x
    }, {
        maxAttempts: maxRetries + 1,
        delayMs: delayOfN,
        shouldRetry: (o, n) => o.status === 'fulfilled' && !o.value.ok && !isFinal(o.value) && retryFits(hints, delayOfN(n)),
    })
    r.attempts = attempts
    return r.ok ? r : cut.mark(r)
}


export default retryRestCall
