// personalEmailScanForTest.mjs — 以「@ 加常見郵件網域」之樣式掃描文字與資料夾中之個人 email(帳本R-PRIVMAIL-1)。
//
// 本套件為公開庫且 src/、docs/、dist/、sgud/、test/ 隨 npm 包發布, 範例與文件一律用保留網域之示意值(例如 user@example.com)。
// 回報只給「相對路徑:行號」, 不給命中之字串, 使測試紀錄本身不抄錄 email。
//
// 判定範圍與盲點: ①只認下列常見郵件網域, 自有網域之信箱不在判定內; ②先解開 HTML 數值/具名實體與 URL 之 %40 再比對;
//   ③拆成兩段字串相接(例如 'a' + '@' + 'gmail.com')不算, 本檔與其測試即以此寫法組出夾具。

import fs from 'fs'
import path from 'path'


//固定網域
let FIXED = [
    'gmail\\.com', 'googlemail\\.com', 'msn\\.com', 'ymail\\.com', 'icloud\\.com', 'me\\.com', 'mac\\.com', 'aol\\.com',
    'proton\\.me', 'protonmail\\.com', 'pm\\.me', 'qq\\.com', 'foxmail\\.com', '163\\.com', '126\\.com', '139\\.com', '189\\.cn',
    'sina\\.com', 'sina\\.cn', 'sohu\\.com', 'yeah\\.net', 'aliyun\\.com', '(?:msa\\.|ms\\d+\\.)?hinet\\.net', 'seed\\.net\\.tw',
    'pchome\\.com\\.tw', 'kimo\\.com', 'zoho\\.com', 'mail\\.com', 'mail\\.ru', 'naver\\.com', 'daum\\.net',
]

//帶國別後綴之網域(yahoo.com.tw、hotmail.co.uk 等)
let FAMILY = '(?:yahoo|hotmail|outlook|live|gmx|yandex)(?:\\.[A-Za-z]{2,3}){1,2}'

let RE = new RegExp(`[A-Za-z0-9._%+-]+@(?:${FIXED.join('|')}|${FAMILY})(?![A-Za-z0-9-]|\\.[A-Za-z0-9])`, 'i')


//decode, 解開常見之 @ 編碼寫法(HTML 實體、URL 編碼)
let decode = (s) => s
    .replace(/&#(\d{1,7});/g, (m, d) => (Number(d) <= 0x10ffff ? String.fromCodePoint(Number(d)) : m))
    .replace(/&#x([0-9a-f]{1,6});/gi, (m, h) => (parseInt(h, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(h, 16)) : m))
    .replace(/&commat;/g, '@')
    .replace(/%40/g, '@')


/** 回傳文字中含個人 email 之行號(1 起算) */
export let findPersonalEmailLines = (text) => {
    let lines = []
    String(text).split('\n').forEach((line, i) => {
        if (RE.test(decode(line))) {
            lines.push(i + 1)
        }
    })
    return lines
}


//不掃描之資料夾(相對根之 posix 路徑): 相依、版控內部、暫存與本機工具設定, 皆不隨包發布也不入版控
let SKIP_DIRS = new Set(['node_modules', '.git', 'tmp', 'testPending', 'test/_tmp', 'test/tmp', '.agents', '.opencode', '.claude']) //test/tmp: 假CLI落點, 平行測試中隨時被刪(走訪到即ENOENT)

//不掃描之根目錄檔: 本機機密與指引檔(.gitignore 所列, 不入版控、不發布)
let SKIP_ROOT_FILES = /^(\.env(\..*)?|CLAUDE.*\.md|AGENTS.*\.md)$/


/**
 * 遞迴掃描資料夾
 * @param {String} root 根資料夾
 * @returns {Object} { files: 已掃描檔之相對路徑陣列, hits: '相對路徑:行號'陣列 }
 */
export let scanPersonalEmails = (root) => {
    let files = []
    let hits = []
    let walk = (rel) => {
        for (let e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
            let sub = rel ? `${rel}/${e.name}` : e.name
            if (e.isDirectory()) {
                if (!SKIP_DIRS.has(sub)) {
                    walk(sub)
                }
                continue
            }
            if (!e.isFile() || (!rel && SKIP_ROOT_FILES.test(e.name))) {
                continue
            }
            files.push(sub)
            for (let n of findPersonalEmailLines(fs.readFileSync(path.join(root, sub), 'utf8'))) {
                hits.push(`${sub}:${n}`)
            }
        }
    }
    walk('')
    return { files, hits }
}
