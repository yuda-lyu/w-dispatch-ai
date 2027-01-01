import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import createFakeCli from './fakeCliForTest.mjs'


// fakePlayCliForTest.mjs — 測試用假CLI: 依腳本檔逐段寫出stdout、stderr後以指定離開碼結束
//
// 用於輸出內容為測試主體之情形(簽章跨多行、錯誤訊息之字樣與先後): 內容由測試給定, 不必逐情境寫進假CLI。
// 腳本檔為JSON陣列, 每項{ steps, code, waitMs }為一次呼叫所放之內容(逾陣列長度者用最後一項): steps之每項為['out'|'err', base64], 逐項寫出並等waitMs(令各段分開到達; 判讀不依賴此間隔), 以base64承載使切點可落在任一位元組。
// 每次被呼叫於同名.count檔加一字元(calls()取次數; 不記任何參數與環境); 給了later者第2次起改放later(供「前次嘗試不影響下一次」之案)。


//假CLI本體: 腳本檔路徑取自`--play=<路徑>`
let ENTRY = `
import fs from 'fs'
let a = process.argv.slice(2).find((x) => x.startsWith('--play='))
let fp = a.slice('--play='.length)
fs.appendFileSync(fp + '.count', '.')
let runs = JSON.parse(fs.readFileSync(fp, 'utf8'))
let { steps, code, waitMs } = runs[Math.min(fs.statSync(fp + '.count').size, runs.length) - 1]
let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let write = (s, b) => new Promise((resolve) => s.write(b, resolve))
process.stdin.on('data', () => {})
process.stdin.on('end', async () => {
    for (let [name, b64] of steps) {
        await write(name === 'out' ? process.stdout : process.stderr, Buffer.from(b64, 'base64'))
        if (waitMs > 0) {
            await wait(waitMs)
        }
    }
    process.exitCode = code
})
`


/**
 * 建立依腳本輸出之假CLI
 *
 * @param {String} name 輸入名稱字串，各測試檔須給予不同名稱
 * @returns {Object} 回傳物件，內含exe(執行檔路徑)、clean(清除函數)、play(steps, opt)(寫腳本檔，回傳{ args(供extraArgs), calls()(被呼叫次數) }；steps每項為['out'|'err', 字串或Buffer]，opt.code為離開碼預設0，opt.waitMs為各段間隔毫秒預設0，opt.later為第2次呼叫起改放之steps預設null)
 */
function createPlayCli(name) {
    let fake = createFakeCli(name, ENTRY)
    let dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '_tmp', name)
    fs.rmSync(dir, { recursive: true, force: true }) //先清: 前次執行被強制終止者會留下.count檔, 不清則次數虛增
    fs.mkdirSync(dir, { recursive: true })
    let n = 0
    return {
        exe: fake.exe,
        play: (steps, { code = 0, waitMs = 0, later = null } = {}) => {
            n++
            let fp = path.join(dir, `play${n}.json`)
            let runs = [steps, later].filter((v) => v !== null).map((v) => ({ steps: v.map(([s, x]) => [s, Buffer.from(x).toString('base64')]), code, waitMs }))
            fs.writeFileSync(fp, JSON.stringify(runs), 'utf8')
            return {
                args: [`--play=${fp}`],
                calls: () => (fs.existsSync(`${fp}.count`) ? fs.readFileSync(`${fp}.count`, 'utf8').length : 0),
            }
        },
        clean: () => {
            fake.clean()
            fs.rmSync(dir, { recursive: true, force: true })
            try {
                fs.rmdirSync(path.dirname(dir))
            }
            catch {}
        },
    }
}


export default createPlayCli
