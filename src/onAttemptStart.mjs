import isfun from 'wsemi/src/isfun.mjs'
import { ownRead } from './ownObj.mjs'


// onAttemptStart.mjs — 每次嘗試開始時重設累積值之接線(內部模組; 四家CLI轉接器共用; 2026-12-23 da1472; 帳本R-CLI-RETRYTAIL-1)
//
// 轉接器自行累積子行程輸出(尾段、事件流全文、被拒監看), 供判讀errorType、limitUntil、failureDetail; 重試時前一次嘗試之字樣若留著,
// 最後一次失敗會被判成前一次之原因(例: 第一次額度用盡、第二次離開碼1, 結果誤標quota)。
// 以execCli之觀察事件attempt為準而不用spawn: 同步起不來之嘗試(權限不足、資源用盡)沒有spawn事件, 前次之累積會留到結果。


/**
 * 包裝設定物件之onTrace，於每次嘗試開始時呼叫重設函數，其餘事件與回傳值照轉原回調
 *
 * @param {Object} optCli 輸入將交execCli之設定物件，就地改寫其onTrace
 * @param {Function} reset 輸入重設函數
 * @returns {Undefined} 無回傳
 * @example
 *
 * import onAttemptStart from './src/onAttemptStart.mjs'
 *
 * let acc = 'previous attempt'
 * let optCli = { onTrace: (ev) => console.log(ev.type, JSON.stringify(acc)) }
 * onAttemptStart(optCli, () => {
 *     acc = ''
 * })
 * optCli.onTrace({ type: 'retry' })
 * // => retry "previous attempt"
 * optCli.onTrace({ type: 'attempt' })
 * // => attempt ""
 *
 */
function onAttemptStart(optCli, reset) {
    let userTrace = ownRead(optCli, 'onTrace')
    optCli.onTrace = (ev) => {
        if (ownRead(ev, 'type') === 'attempt') {
            reset()
        }
        if (isfun(userTrace)) {
            return userTrace(ev) //呼叫端回調之回傳值與拋錯交execCli處理(同未介入時)
        }
    }
}


export default onAttemptStart
