import isarr from 'wsemi/src/isarr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isstr from 'wsemi/src/isstr.mjs'


/**
 * 將各段命令列參數展平為字串陣列，並濾除非字串
 *
 * 各轉接器之參數為「固定旗標」加「可選旗標」加「額外旗標」之組合，
 * 其中可選旗標於未給值時須整段消失(例如未給model就不可出現懸空的`--model`)，
 * 故呼叫端須以「整段陣列給或不給」表達，本函數僅負責展平與濾除，不判斷旗標配對；
 * 過濾之必要在於Nodejs之spawn要求各參數必為字串，混入undefined或數字會直接拋出TypeError，
 * 破壞本套件「不reject、僅以結果物件回報」之約定
 *
 * 陣列內之空字串原樣保留：旗標之值可為空字串且有意義(例如claude之`--tools ''`為停用全部工具)，
 * 略過則該旗標失去其值，會把後一個旗標當成值；單獨給之空字串(非陣列)代表該段不給，略過
 *
 * @param {...(String|Array)} args 輸入參數字串或參數字串陣列，可給多個
 * @returns {Array} 回傳展平後之參數字串陣列
 * @example
 *
 * import getCliArgs from './src/getCliArgs.mjs'
 *
 * console.log(getCliArgs('-p', ['--model', 'sonnet']))
 * // => ['-p', '--model', 'sonnet']
 *
 * console.log(getCliArgs('-p', null, 123, '', ['--tools', '', '--verbose']))
 * // => ['-p', '--tools', '', '--verbose']
 *
 */
function getCliArgs(...args) {

    let r = []

    for (let arg of args) {

        //陣列則逐項展開, 僅展一層; 空字串為有效之參數值, 保留
        if (isarr(arg)) {
            for (let v of arg) {
                if (isstr(v)) {
                    r.push(v)
                }
            }
            continue
        }

        //非陣列即視為單一參數
        if (isestr(arg)) {
            r.push(arg)
        }

    }

    return r
}


export default getCliArgs
