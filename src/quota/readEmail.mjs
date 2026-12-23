import isstr from 'wsemi/src/isstr.mjs'


// readEmail.mjs — 判定額度讀者之第一引數email(getQuotaClaude、getQuotaCodex、getQuotaAntigravity共用; 帳本R-TARGETOPT-1)
//
// email決定「查到之帳號是否為指定者」。給了而非字串即拒, 不視為「不比對」: 最常見之成因是把設定物件誤放在第一引數,
//   此時真正之設定(家目錄、執行檔、端點)全數未生效, 靜默放行即改查本機預設帳號。


/**
 * 判定email引數
 *
 * @param {*} email 輸入email引數值
 * @returns {Object} 回傳物件，內含email(原始字串；未給〔undefined、null〕與空字串為''，代表不比對)、err(給了而非字串時之固定訊息；否則空字串，訊息不含值本身)
 */
function readEmail(email) {
    if (email === undefined || email === null) {
        return { email: '', err: '' }
    }
    if (!isstr(email)) {
        return { email: '', err: 'invalid email: must be a string' }
    }
    return { email, err: '' }
}


export default readEmail
