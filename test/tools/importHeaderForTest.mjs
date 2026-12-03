// importHeaderForTest.mjs — 取一支ESM原始碼開頭之「匯入區」: 自檔首起連續之import敘述(含跨行)、註解、空行與netGuard()呼叫,
//   遇第一行其他敘述即止。只認匯入區, 使字串樣板內(如假CLI原始碼)之import不被當成本檔之匯入。


/**
 * 取匯入區
 *
 * @param {String} src 輸入原始碼
 * @returns {Object} 回傳物件，內含lines(匯入區內之非註解、非空行字串陣列)與lastImport(最後一個import敘述結束行之索引，無則-1)
 */
export default function importHeader(src) {
    let all = String(src).split(/\r?\n/)
    let lines = []
    let lastImport = -1
    let inBlock = false
    let inImport = false
    let ends = (t) => /from\s*['"][^'"]*['"]/.test(t) || /^import\s*['"]/.test(t)
    for (let i = 0; i < all.length; i++) {
        let t = all[i].trim()
        if (inBlock) {
            inBlock = !t.includes('*/')
            continue
        }
        if (inImport) {
            lines.push(all[i])
            if (ends(t)) {
                inImport = false
                lastImport = i
            }
            continue
        }
        if (t === '' || t.startsWith('//')) {
            continue
        }
        if (t.startsWith('/*')) {
            inBlock = !t.includes('*/')
            continue
        }
        if (/^import[\s{*'"]/.test(all[i]) || all[i] === 'import') {
            lines.push(all[i])
            if (ends(t)) {
                lastImport = i
            }
            else {
                inImport = true
            }
            continue
        }
        if (/^netGuard\(/.test(all[i])) {
            lines.push(all[i])
            continue
        }
        break
    }
    return { lines, lastImport }
}
