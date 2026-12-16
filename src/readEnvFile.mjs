import getOptReader from 'wsemi/src/getOptReader.mjs'
import fsReadText from 'wsemi/src/fsReadText.mjs'


// readEnvFile.mjs — 讀.env為金鑰來源物件(不污染process.env)
//
// 【為何需要】resolveProviders之opt.env本為「不用process.env」而設計——多專案並行時
//   污染全域環境變數會互相覆蓋金鑰——但「env物件從哪來」套件原無答案, README舊教法
//   process.loadEnvFile('./.env')反而把金鑰塞進process.env, 與該設計目的自相矛盾。
//   兩個消費端專案已各寫一份解析器且行為不一致(2026-08-18使用端調研), 收斂於此。
//
// 【為何預設讀不到回空物件而非拋錯】金鑰缺失由resolveProviders之skipped機制回報
//   (缺金鑰停用該條目、不中斷), 此處拋錯反而讓「部分供應商無金鑰」升級成整體啟動失敗;
//   故預設(opt.missing: 'empty')維持回空物件, 與既有行為相同。
//
// 【opt.missing: 'throw'(2026-12-14 排程第649項)】對「整個金鑰檔必須在」之呼叫端(如單機部署、CI之唯一金鑰來源),
//   檔案缺失(路徑打錯、部署漏檔、權限不足)回空物件會被其後之skipped機制吞成「全部條目缺金鑰而停用」, 與「金鑰檔本來就只放部分供應商」無從分辨,
//   使設定錯誤延到呼叫時才以「沒有可用供應商」之形式現身。'throw'令此類故障當場以固定訊息現形。
//   只管「讀不到」(不存在、無權限、是資料夾、其他讀取失敗): 檔案讀得到而內容為空、只有註解、無有效行者仍回空物件(那是內容問題, 不是讀取問題)。
//   missing為嚴格鍵(dspec〈輸入參數之檢測機制〉K3例外: 安全相關): 給了而非'empty'、'throw'者拋錯、不當成未給——此選項之目的即在使缺檔大聲,
//   拼錯(如'throws')而靜默退回'empty', 恰使呼叫端以為已設防、實際照舊吞掉缺檔; opt給了而非一般物件(如誤把'throw'當第二參數傳入)同拋。
//   拋出之訊息為固定詞彙(只分「找不到、無權限、是資料夾、其他」四類, 不含路徑與系統例外原文; dspec V20)。
//
// 【只解析KEY=value最簡格式】不引入dotenv: 金鑰為單行純文字, 僅剝除成對之首尾引號,
//   不做跳脫與多行處理——加解析規則只會製造與其他.env工具的行為差異。


//MISSING_REASON, 讀取失敗之原因詞彙(固定; 依fs錯誤碼分類, 不轉述系統例外原文與路徑)
let MISSING_REASON = {
    ENOENT: 'file not found',
    ENOTDIR: 'file not found',
    EACCES: 'permission denied',
    EPERM: 'permission denied',
    EISDIR: 'path is a directory',
}


/**
 * 讀取.env檔為鍵值物件(金鑰來源, 不寫入process.env)
 *
 * 特點：
 * 只解析`KEY=value`形式(KEY限英數底線)，忽略空行、註解與無效行；
 * value修剪空白並剝除成對之首尾引號(單雙引號皆可)；
 * 檔案不存在或不可讀預設回空物件不throw(金鑰缺失交由resolveProviders之skipped回報)；opt.missing給'throw'則改為throw(見檔頭設計理由)
 *
 * @param {String} file 輸入.env檔案路徑字串
 * @param {Object} [opt={}] 輸入選項物件，預設{}
 * @param {String} [opt.missing='empty'] 輸入檔案讀不到(不存在、無權限、是資料夾或其他讀取失敗，含file不是字串)時之處置字串，'empty'回空物件(預設，同舊行為)，'throw'throw固定訊息之Error；給了而非此二值者throw(嚴格鍵，不當成未給)；檔案讀得到而內容為空者兩者皆回空物件
 * @returns {Object} 回傳鍵值物件(變數名 → 字串值)，讀取失敗且missing為'empty'時回空物件
 * @example
 *
 * import readEnvFile from './src/readEnvFile.mjs'
 * import resolveProviders from './src/resolveProviders.mjs'
 * import providersAll from './src/providers.mjs'
 *
 * //金鑰放.env(變數值以逗號分隔多把), 讀成物件交resolveProviders, 不污染process.env
 * let env = readEnvFile('./.env')
 * let { providers, skipped } = resolveProviders(providersAll, { env, pick: ['agnes:agnes-3.0-flash'] })
 *
 * //金鑰檔必須在: 缺檔當場throw(訊息為固定詞彙, 不含路徑)
 * try {
 *     readEnvFile('./no-such.env', { missing: 'throw' })
 * }
 * catch (err) {
 *     console.log(err.message)
 * }
 * // => readEnvFile: env file is not readable: file not found
 *
 */
function readEnvFile(file, opt) {
    let rd = getOptReader('w-dispatch-ai readEnvFile', opt)
    let missing = rd.strictEnum('missing', 'empty', ['empty', 'throw'], '\'empty\' or \'throw\'') //嚴格鍵: 給了而無效即拋(訊息不含傳入之值); 先於讀檔(無效之opt不產生任何I/O)
    let out = {}

    //讀檔交wsemi fsReadText(2026-12-15 da1221 DA7): 失敗以{ error }回報而不拋錯(Error帶原錯誤碼code, 無效路徑為說明字串而無code); file須為非空字串且不含NUL, 其餘(數字fd、URL、Buffer、空字串)一律視為讀不到(舊fs.readFileSync會把數字當fd讀取)
    let rf = fsReadText(file)
    if (Object.hasOwn(rf, 'error')) {
        if (missing === 'throw') {
            let e = rf.error
            let code = e !== null && typeof e === 'object' ? e.code : ''
            let why = Object.hasOwn(MISSING_REASON, code) ? MISSING_REASON[code] : 'read failed'
            throw new Error(`readEnvFile: env file is not readable: ${why}`) //固定詞彙, 不轉述系統例外原文(含路徑)
        }
        return out //檔案不存在或不可讀, 回空由skipped機制回報
    }
    let text = rf.success
    for (let line of text.split(/\r?\n/)) {
        let m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/)
        if (!m) {
            continue
        }
        out[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, '$2')
    }
    return out
}


export default readEnvFile
