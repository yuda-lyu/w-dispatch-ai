import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import { parseJsonLine } from './parseJsonLines.mjs'


// opencodeCompact.mjs — 判讀opencode是否於任務中途把前文壓縮成摘要(內部模組; 2026-12-31; 帳本R-OCCOMPACT-1)
//
// 【為何需要】工作階段之用量逼近模型脈絡上限時, opencode自動把前文交模型寫成摘要, 再以摘要續跑, 離開碼與結果皆與未壓縮者相同;
//   審查一類之任務其後只看得到摘要, 結論可能不完整, 而呼叫端無從得知。
//
// 【標示(opencode 1.19.6; 以本機假OpenAI相容服務與真實服務實測)】壓縮後續跑時, opencode自行加入一則請模型繼續之訊息,
//   `--format json`事件流印為一筆text事件, 其part.synthetic為true且part.metadata.compaction_continue為true。只認此二欄, 不比對文字:
//   摘要之標題(如「## Objective」)模型亦可能自行寫出; 工具輸出所含之同樣字樣位於字串值內, 不構成此結構。
//   用量逾上限而壓縮、伺服器回報超出脈絡而壓縮, 兩者皆有此標示。事件流不另印壓縮專屬之事件; `opencode export`之訊息另有mode 'compaction'與summary true, 但須多起一個行程, 不採用。
//
// 【已知限制: 下列情形已壓縮而無此標示】
//   ①續接既有工作階段(呼叫端以extraArgs給--session、--continue)且伺服器回報超出脈絡者: opencode改為重送原提示詞, 不加入上述訊息(讀原始碼所得, 未實測);
//   ②子代理(task工具)之工作階段: 其事件不印於事件流;
//   ③使用者安裝之opencode外掛關閉壓縮後續跑者;
//   ④預設輸出格式: 沒有事件流可讀。


//標示之欄位名(先以字串篩過才解析, 事件流之各行多與壓縮無關)
let KEY_CONTINUE = 'compaction_continue'


//單行上限(字元): 標示所在之行約1000字元以內; 尚未換行之殘留只留尾端此長度, 不隨超長之工具輸出累積
let LINE_MAX = 65536


/**
 * 判斷事件流之單一行是否為「脈絡已壓縮、請模型繼續」之標示
 *
 * @param {String} line 輸入`opencode run --format json`之stdout單一行字串
 * @returns {Boolean} 回傳是否為該標示布林值，非字串或非JSON亦回false
 * @example
 *
 * import { isCompactLine } from './src/opencodeCompact.mjs'
 *
 * console.log(isCompactLine('{"type":"text","part":{"type":"text","synthetic":true,"metadata":{"compaction_continue":true},"text":"Continue"}}'))
 * // => true
 *
 * console.log(isCompactLine('{"type":"text","part":{"type":"text","text":"## Objective"}}'))
 * // => false
 *
 */
function isCompactLine(line) {
    if (!isestr(line) || !line.includes(KEY_CONTINUE)) {
        return false
    }
    let ev = parseJsonLine(line)
    return get(ev, 'type', '') === 'text' && get(ev, 'part.synthetic', null) === true && get(ev, ['part', 'metadata', KEY_CONTINUE], null) === true
}


/**
 * 建立事件流之壓縮標示監看器：逐區塊餵入(push)，跨區塊之行於收到換行時才判；取結果時(hit)並判殘留之末行；reset於每次嘗試開始時呼叫
 *
 * @returns {Object} 回傳物件，內含push(str)、reset()、hit()(回傳本次嘗試是否見到標示布林值)
 */
function createCompactWatch() {
    let buf = ''
    let found = false
    return {
        push: (str) => {
            if (found || !isestr(str)) {
                return
            }
            let rows = `${buf}${str}`.split('\n')
            buf = rows.pop().slice(-LINE_MAX)
            found = rows.some(isCompactLine)
        },
        reset: () => {
            buf = ''
            found = false
        },
        hit: () => found || isCompactLine(buf),
    }
}


export { isCompactLine, createCompactWatch }
