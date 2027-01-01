import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import stripVt from './stripVt.mjs'
import { parseJsonLine } from './parseJsonLines.mjs'
import { errorMessageOf } from './parseOpencodeEvents.mjs'
import { mainErrorText } from './opencodeLimit.mjs'


// opencodeContext.mjs — 判讀opencode是否因提示詞逾模型脈絡而被伺服器拒收(內部模組; 2027-01-01, 回饋 #189; 帳本R-OCCONTEXT-1)
//
// 【為何需要】提示詞逾模型之脈絡上限時, 伺服器拒收、opencode印出錯誤後以離開碼1結束; 結果原只有errorType 'exec', 與一般失敗無從分辨,
//   遞補層因而對同一條目逐把換金鑰, 而同一模型換金鑰必然再被拒。判中者由dispatchOpencode另標failureKind 'context-too-long'(errorType仍為'exec'),
//   遞補層只跳過該條目、續試後續條目(各條目之脈絡上限不同; 見dispatchAiFallback檔頭【failureKind處置】)。
//
// 【只看CLI之錯誤輸出, 不看模型之回覆文字】依序取第一個有內容之來源, 且只看該來源之「最後一則」錯誤(先前之錯誤可能已由壓縮脈絡後續跑而排除):
//   ①事件流(--format json)之type 'error'事件: error.name為ContextOverflowError(opencode自己之分類), 或其訊息命中下列字樣;
//     其後另有完成之步驟(step_finish)者, 代表工作階段已壓縮脈絡而續跑, 該則錯誤視為已排除(離開碼仍為1, 但失敗之處置維持一般失敗: 重跑可能成功);
//   ②stderr之`Error: <訊息>`行(預設輸出格式; 只看該一行, 其後各行可能是工具輸出);
//   ③stderr之ERROR日誌列中, 主要請求(非標題用之附帶請求、非子代理)之最後一列。
//   text、tool_use等其他事件與預設格式之stdout一律不看: 模型談到「context window」不構成失敗原因。
//
// 【字樣之來源】RE_CONTEXT分三段: ⓐ伺服器實際回過之訊息(使用端回報與providers.mjs之實測註解); ⓑopencode 1.19.6執行檔內自用之脈絡超限樣式表; ⓒopencode自身於壓縮後仍放不下時之訊息。
//   ⓑ刻意不採四款: `too many tokens`、`token limit exceeded`、`exceeds the limit of <數字>`、`400／413 (no body)`——前三款亦見於限流(每分鐘token數)與檔案大小之訊息, 末款無內容可判;
//   誤判為脈絡超限會使本應換下一把金鑰之限流失敗整組跳過, 故寧可漏判(漏判者維持'exec', 處置同修前)。
//   opencode樣式表之排除條件(限流、服務暫停)照採, 見RE_NOT_CONTEXT。
// 【已知限制】伺服器只回籠統訊息(如`Bad Request`)者無從判讀; 逾時(伺服器不拒收而懸置)者維持timeout。
// 【與另兩種情形之區別】輸出被上限截斷者為errorType 'incomplete'與truncated; 執行途中壓縮過脈絡而續跑者為compacted: true(見opencodeCompact.mjs), 該次若成功即不屬本類;
//   壓縮後仍被拒收而失敗者, compacted與failureKind 'context-too-long'並存。預設輸出格式沒有事件流, 分辨不出「拒收後壓縮而續跑完成」與「拒收即結束」, 前者亦判中。


//RE_CONTEXT, 脈絡超限之字樣(來源見檔頭【字樣之來源】)
let RE_CONTEXT = [

    //ⓐ伺服器實際回過之訊息
    /total tokens of multi-modal content and text exceed max message tokens/i,
    /exceeds the model'?s context window/i,
    /exceeds the model'?s maximum context length/i,

    //ⓑopencode 1.19.6之樣式表
    /prompt is too long/i,
    /request_too_large/i,
    /input is too long for requested model/i,
    /exceeds the context window/i,
    /exceeds (?:the )?maximum context length(?: of [\d,]+ tokens?|\s*\([\d,]+\))/i,
    /input token count.*exceeds the maximum/i,
    /tokens in request more than max tokens allowed/i,
    /maximum prompt length is \d+/i,
    /reduce the length of the messages/i,
    /maximum context length is \d+ tokens/i,
    /exceeds (?:the )?maximum allowed input length of [\d,]+ tokens?/i,
    /input \(\d+ tokens\) is longer than the model'?s context length \(\d+ tokens\)/i,
    /exceeds the available context size/i,
    /greater than the context length/i,
    /context window exceeds limit/i,
    /exceeded model token limit/i,
    /context[_ ]length[_ ]exceeded/i,
    /request entity too large/i,
    /request body too large/i,
    /multimodal data size is too large/i,
    /context length is only \d+ tokens/i,
    /input length.*exceeds.*context length/i,
    /prompt too long; exceeded (?:max )?context length/i,
    /too large for model with \d+ maximum context length/i,
    /prompt has [\d,]+ tokens?, but the configured context size is [\d,]+ tokens?/i,
    /model_context_window_exceeded/i,

    //ⓒopencode自身之訊息
    /input exceeds context window of this model/i,
    /context overflow: /i,
    /too large to compact - (?:exceeds model context limit|context exceeds model limit)/i,
]

//RE_NOT_CONTEXT, 命中者一律不判(同opencode樣式表之排除條件: 限流與服務暫停之訊息可含上列字樣)
let RE_NOT_CONTEXT = [
    /^(?:throttling error|service unavailable):/i,
    /rate limit/i,
    /too many requests/i,
]

//CONTEXT_ERROR_NAME, opencode對脈絡超限之錯誤類別名(事件流之error.name)
let CONTEXT_ERROR_NAME = 'ContextOverflowError'

//TEXT_MAX, 比對之訊息長度上限(字元): 原因在訊息前段, 其後常為回應本體之轉述
let TEXT_MAX = 8000

//LINE_MAX, 單行上限(字元): 錯誤事件可帶伺服器回應本體, 逾此者整行捨棄不判(判定不隨區塊切法而異)
let LINE_MAX = 1024 * 1024


/**
 * 判斷一則錯誤訊息是否為提示詞逾模型脈絡而被拒收
 *
 * @param {String} text 輸入錯誤訊息字串
 * @returns {Boolean} 回傳是否為脈絡超限布林值，非字串回false
 * @example
 *
 * import { isContextText } from './src/opencodeContext.mjs'
 *
 * console.log(isContextText('The input (1065827 tokens) exceeds the model\'s context window of 1048570 tokens'))
 * // => true
 *
 * console.log(isContextText('Rate limit exceeded: too many tokens per minute'))
 * // => false
 *
 */
function isContextText(text) {
    if (!isestr(text)) {
        return false
    }
    let s = text.slice(0, TEXT_MAX).trim()
    return !RE_NOT_CONTEXT.some((re) => re.test(s)) && RE_CONTEXT.some((re) => re.test(s))
}


//以下兩個read函數: 判讀一行, 回傳新的「最後一則錯誤」{ text, isContext }; 該行與錯誤無關者回原值last(尚無者為null)

//RESOLVED, 已排除之錯誤(其後工作階段續跑)
let RESOLVED = { text: '', isContext: false }


//readEventLine, 事件流之一行: 錯誤事件為新的一則; 完成之步驟使先前之錯誤成為已排除
let readEventLine = (line, last) => {
    if (!line.includes('"error"') && (last === null || !line.includes('"step_finish"'))) {
        return last //先以字串篩過才解析(事件流多數行與錯誤無關)
    }
    let ev = parseJsonLine(line)
    let type = get(ev, 'type', '')
    if (type === 'step_finish' && last !== null) {
        return RESOLVED
    }
    if (type !== 'error') {
        return last
    }
    let text = errorMessageOf(get(ev, 'error', null))
    return { text, isContext: get(ev, 'error.name', '') === CONTEXT_ERROR_NAME || isContextText(text) }
}


//readStderrLine, stderr之一行: 為`Error: <訊息>`者為新的一則
let readStderrLine = (line, last) => {
    if (!line.includes('Error:')) {
        return last
    }
    let s = stripVt(line).trim()
    if (!s.startsWith('Error:')) {
        return last
    }
    let text = s.slice(6).trim()
    return { text, isContext: isContextText(text) }
}


//createLastLine, 逐區塊餵入、逐行判讀而得最後一則錯誤; 取值時並判尚未換行之末行(不改變狀態, 可重複取)
let createLastLine = (read) => {
    let buf = ''
    let dropping = false //目前這一行已逾LINE_MAX: 捨棄至換行
    let last = null
    return {
        push: (str) => {
            let rows = `${buf}${str}`.split('\n')
            buf = rows.pop()
            for (let row of rows) {
                if (!dropping && row.length <= LINE_MAX) {
                    last = read(row, last)
                }
                dropping = false
            }
            if (buf.length > LINE_MAX) {
                buf = ''
                dropping = true
            }
        },
        reset: () => {
            buf = ''
            dropping = false
            last = null
        },
        get: () => (dropping ? last : read(buf, last)),
    }
}


/**
 * 建立脈絡超限監看器：逐區塊餵入事件流(pushEvents)與stderr(pushStderr)，取結果時(hit)依檔頭所列來源判定；reset於每次嘗試開始時呼叫
 *
 * @returns {Object} 回傳物件，內含pushEvents(str)、pushStderr(str)、reset()、hit(logLines)(輸入本次嘗試之ERROR日誌列陣列，回傳脈絡超限之錯誤訊息字串，非脈絡超限為null)
 * @example
 *
 * import { createContextWatch } from './src/opencodeContext.mjs'
 *
 * let w = createContextWatch()
 * w.pushStderr('Error: maximum context length is 40000 tokens\n')
 * console.log(w.hit([]))
 * // => 'maximum context length is 40000 tokens'
 *
 */
function createContextWatch() {
    let events = createLastLine(readEventLine)
    let stderr = createLastLine(readStderrLine)
    return {
        pushEvents: (str) => events.push(str),
        pushStderr: (str) => stderr.push(str),
        reset: () => {
            events.reset()
            stderr.reset()
        },
        hit: (logLines) => {
            let e = events.get() ?? stderr.get()
            if (e === null) {
                let text = mainErrorText(logLines)
                e = { text, isContext: isContextText(text) }
            }
            return e.isContext ? e.text : null
        },
    }
}


export { isContextText, createContextWatch }
