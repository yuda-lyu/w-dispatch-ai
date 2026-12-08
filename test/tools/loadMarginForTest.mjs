// loadMarginForTest.mjs — 「時限本身不是受測物」之測試所用的時限裕度與輔助(單一來源)
//
// 【為何】本套件以真子行程(假CLI)與本機假服務驗證行為; 整機CPU 98～99%時假CLI子行程之啟動可超過1.5秒
//   (2026-12-08全庫連動實例: 4案以 timeout／budget 假紅, 低負載重跑全綠), 凡時限偏短而預期「非逾時」之案皆有此病。
//
// 【規則】被測之逾時判定不放寬; 只把「應逾時者」與「不應逾時者」之時間差拉開到負載下仍可分辨:
//   ①預期不逾時: T_NO_TIMEOUT(僅防懸置, 正常路徑不會等到它, 不增加執行時間);
//   ②某個逾時為預期結果、而逾時之前須先完成真子行程之工作(啟動、讀stdin、寫出、結束): 該時限取 T_CHILD;
//     逾時之前只需完成本機HTTP往返(同行程假服務)者取 T_HTTP。
//
// 【依據】本機(8核)以2～4份測試並行加4條短命子行程迴圈(CPU平均88～99%)量得 node 子行程耗時 p99 至多406ms、最大979ms;
//   現場失敗時子行程超過1500ms。T_CHILD為現場超限值之6倍以上、有界負載最大值之10倍以上; T_HTTP為原1000ms級時限之5倍。


//T_NO_TIMEOUT, 預期不逾時之呼叫所用(僅防懸置)
let T_NO_TIMEOUT = 60000

//T_CHILD, 逾時前須先完成真子行程工作者所用
let T_CHILD = 10000

//T_HTTP, 逾時前只需完成本機HTTP往返者所用
let T_HTTP = 5000


/**
 * 依回傳形態清單執行呼叫: kind非'timeout'者依序執行, 'timeout'者(各自要等滿時限)並行執行以免時間累加; 結果依原清單次序回傳
 *
 * @param {Array} forms 輸入userFnForms之形態清單
 * @param {Function} fn 輸入async (form) => 結果
 * @returns {Promise} 回傳Promise，resolve回傳與forms同序之結果陣列；任一呼叫reject則reject(先等全部落定)
 */
async function mapForms(forms, fn) {
    let out = new Array(forms.length)
    for (let [i, f] of forms.entries()) {
        if (f.kind !== 'timeout') {
            out[i] = await fn(f)
        }
    }
    let slow = forms.map((f, i) => [f, i]).filter(([f]) => f.kind === 'timeout')
    let settled = await Promise.allSettled(slow.map(([f]) => fn(f)))
    for (let [k, s] of settled.entries()) {
        if (s.status === 'rejected') {
            throw s.reason
        }
        out[slow[k][1]] = s.value
    }
    return out
}


/**
 * 把轉接器／遞補層之結果濃縮成一行(分類、耗時、stderr前段、遞補歷程), 供斷言訊息判因
 *
 * @param {String} label 輸入案內標籤字串
 * @param {Object} t 輸入結果物件
 * @returns {String} 回傳一行字串
 */
function brief(label, t) {
    let cut = (s) => String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').slice(0, 160)
    let one = (x) => `${x.providerId || ''}:${x.outcome || ''}/${x.errorType || ''} ${x.durationMs ?? x.ms ?? '?'}ms ${cut(x.stderr || x.error)}`
    let tried = Array.isArray(t && t.tried) ? ` tried=[${t.tried.map(one).join(' | ')}]` : ''
    return `${label}: ok=${t && t.ok} errorType=${t && t.errorType} ms=${t && (t.durationMs ?? t.ms)} err=${cut(t && t.error)} stderr=${cut(t && t.stderr)}${tried}`
}


export { T_NO_TIMEOUT, T_CHILD, T_HTTP, mapForms, brief }
