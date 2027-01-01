import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { execFile, execFileSync } from 'child_process'
import createFakeCli from './fakeCliForTest.mjs'


// latePathWorldForTest.mjs — unit-latePath.test.mjs、unit-latePathFlow.test.mjs共用: 建甲、乙兩夾(同名項目、內容不同)與假CLI, 起子行程(latePathProbeForTest.mjs)跑指定之情境
//
// 切換工作目錄影響整個行程, 故情境全部於子行程內做, 測試行程不切換。


let FD_TOOLS = path.dirname(fileURLToPath(import.meta.url))
let PROBE = path.join(FD_TOOLS, 'latePathProbeForTest.mjs')

let ENTRY_FAIL = `
process.stdin.on('data', () => {})
process.stdin.on('end', () => {
    process.stderr.write('Error: boom\\n')
    process.exitCode = 1
})
`

let ENTRY_AGY = `
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
let args = process.argv.slice(2)
if (args.includes('--version')) {
    process.stdout.write('99.0.0\\n')
}
else {
    process.stdin.resume()
    fs.writeFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'last-report.json'), JSON.stringify({ args, cwd: process.cwd() }), 'utf8')
    process.stdout.write('done\\n')
}
`

let git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true }).trim()

let newRepo = (d) => {
    fs.mkdirSync(d, { recursive: true })
    git(d, 'init', '-q')
    git(d, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'x')
    git(d, 'update-ref', 'refs/codex/x', 'HEAD')
}

//logText, 對時擷取用之opencode日誌一列(時刻為現在, 模型相符)
let logText = (text) => `timestamp=${new Date().toISOString()} level=ERROR run=a1 message="stream error" providerID=opencode-go modelID=m agent=build error.error="${text}"\n`


/**
 * 列出指定repo之refs/codex/*
 *
 * @param {String} cwd 輸入repo資料夾字串
 * @returns {Array} 回傳ref名稱字串陣列
 */
let refsOf = (cwd) => git(cwd, 'for-each-ref', '--format=%(refname)', 'refs/codex/').split('\n').filter(Boolean)


/**
 * 建立甲、乙兩夾之測試環境
 *
 * @param {String} name 輸入名稱字串，各測試檔須給予不同名稱
 * @returns {Object} 回傳物件，內含A、B(兩夾之絕對路徑)、setup()(建立兩夾)、run(parts)(parts每批情境名陣列各起一個子行程同時跑，回傳Promise，resolve為{ 情境名: 結果 })、clean()(清除)
 */
function createLatePathWorld(name) {
    let fd = path.resolve(FD_TOOLS, '..', '_tmp', name)
    let A = path.join(fd, 'A')
    let B = path.join(fd, 'B')
    let fakes = []
    return {
        A,
        B,
        setup: () => {
            fs.rmSync(fd, { recursive: true, force: true })
            for (let [d, tag] of [[A, 'A'], [B, 'B']]) {
                for (let k of ['w', 'ch']) {
                    fs.mkdirSync(path.join(d, k), { recursive: true })
                }
                newRepo(path.join(d, 'repo'))
                newRepo(path.join(d, 'repo2'))
                fs.writeFileSync(path.join(d, 'oc.log'), logText(`FROM-${tag}`), 'utf8')
                fs.writeFileSync(path.join(d, 'state.json'), JSON.stringify({ from: tag, keep: tag }), 'utf8')
                fs.writeFileSync(path.join(d, 'usage.json'), JSON.stringify({ '2027-01-01': { k: tag === 'A' ? 1 : 100 } }), 'utf8')
            }
            fs.writeFileSync(path.join(A, 'ch', 'auth.json'), JSON.stringify({ OPENAI_API_KEY: 'sk-fake' }), 'utf8') //甲夾為API金鑰模式(errorType 'unsupported'), 乙夾無此檔('notfound')
        },
        run: async (parts) => {
            let env = { ...process.env, GIT_CEILING_DIRECTORIES: fd } //被測物誤在非repo之處執行git時, 不往上找到本套件自己之repo(會刪其refs/codex/*)
            let rs = await Promise.all(parts.map((names, i) => {
                let echo = createFakeCli(`fake-${name}-echo${i}`)
                let fail = createFakeCli(`fake-${name}-fail${i}`, ENTRY_FAIL)
                let agy = createFakeCli(`fake-${name}-agy${i}`, ENTRY_AGY)
                fakes.push(echo, fail, agy)
                return new Promise((resolve, reject) => {
                    execFile(process.execPath, [PROBE, A, B, echo.exe, fail.exe, agy.exe, names.join(',')], { cwd: A, env, windowsHide: true, encoding: 'utf8', timeout: 100000 }, (err, stdout, stderr) => (err ? reject(new Error(`probe failed: ${stderr}`)) : resolve(JSON.parse(stdout))))
                })
            }))
            return Object.assign({}, ...rs)
        },
        clean: () => {
            fakes.forEach((f) => f.clean())
            fs.rmSync(fd, { recursive: true, force: true })
            try {
                fs.rmdirSync(path.dirname(fd))
            }
            catch {}
        },
    }
}


export default createLatePathWorld
export { refsOf }
