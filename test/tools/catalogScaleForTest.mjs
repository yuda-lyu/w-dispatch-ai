// catalogScaleForTest.mjs — 由內建目錄推得條數與README「量級感受」句(2026-12-10 dai1063; 帳本 sgud/rule/rulebook_opencodefree.md R-OCFREE-2)
//
// 用途: 各測試檔原各自硬寫「內建providers N條」, 每逢上游下架或新增即須逐檔改數字(2026-12-02 dai807、2026-12-10 dai1063皆然)。
//   附帶之條數斷言改經本檔取得——
//   ①countsOf(providers): 由目錄推得之條數(total、需OPENCODE_GO_KEYS者go、未設該變數時上陣者noGo、oc:opencode/*條數ocFree);
//   ②scaleSentenceOf(counts): README「量級感受」句之應有文字(條數與最壞時間皆由條數推得: 每條300s、3階段), 供文件守門比對;
//   ③readmeTotalsOf(readme): 自README「量級感受」句讀回其所載之條數, 供「目錄條數＝文件所載」之斷言(不與目錄自比而成恆真式)。
// 各輪之專屬守門(如unit-providersFlintFreeRemoved)另以該輪規格之字面(39 → 38)斷言, 不經本檔。
import fs from 'fs'
import { fileURLToPath } from 'url'

let countsOf = (providers) => {
    let total = providers.length
    let go = providers.filter((p) => p.envVar === 'OPENCODE_GO_KEYS').length
    let ocFree = providers.filter((p) => String(p.id).startsWith('oc:opencode/')).length
    return { total, go, noGo: total - go, ocFree }
}

let hours = (n) => (n * 300 * 3 / 3600).toFixed(1) //每條最壞300s、3階段; toFixed(1)於恰為.x5時取較大者(9.75 → 9.8、7.75 → 7.8)

let scaleSentenceOf = ({ total, go, noGo }) => {
    return `量級感受：內建providers ${total}條全上陣時（含需設 \`OPENCODE_GO_KEYS\` 才會上陣之 ${go} 條 Go 條目；未設者為 ${noGo} 條），一個名額最壞${total}×300s＝${total * 5}min（${noGo} 條時${noGo * 5}min）；3階段RolePipeline最壞約${hours(total)}小時（${noGo} 條時約${hours(noGo)}小時`
}

let readmeTotalsOf = (readme) => {
    let m = /量級感受：內建providers (\d+)條全上陣時（含需設 `OPENCODE_GO_KEYS` 才會上陣之 (\d+) 條 Go 條目；未設者為 (\d+) 條）/.exec(readme)
    if (!m) throw new Error('README之「量級感受」句找不到(格式改變? 請同步本檔之正規式)')
    return { total: Number(m[1]), go: Number(m[2]), noGo: Number(m[3]) }
}

//讀本套件根之README.md後同readmeTotalsOf(供未自讀README之測試檔)
let readmeTotals = () => readmeTotalsOf(fs.readFileSync(fileURLToPath(new URL('../../README.md', import.meta.url)), 'utf8'))

export { countsOf, scaleSentenceOf, readmeTotalsOf, readmeTotals }
