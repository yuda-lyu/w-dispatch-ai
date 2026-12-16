import assert from 'assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath, pathToFileURL } from 'url'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import readEnvFile from '../src/readEnvFile.mjs'
import { listCodexRefs, removeNewCodexRefs } from '../src/cleanCodexRefs.mjs'
import createFakeCli from './tools/fakeCliForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-wsemiReuseDa.test.mjs — 改用wsemi既有函數之三站: 暫存檔名(genTmpFilePath)、.env讀檔(fsReadText)、git子行程(execCli)(2026-12-15 da1221 DA1、DA7、DA4; 帳本R-WSEMIREUSE-1)
//
//   T1 agy額度查詢之--log-file暫存檔: 落os.tmpdir()、檔名為w-dispatch-ai-agy-<本行程pid>.<8碼英數>.log(genTmpFilePath形狀)、每次不同、查詢結束即刪; src內不再手寫亂數檔名(crypto.randomBytes)
//   T2 readEnvFile改fsReadText: 讀取失敗之錯誤碼對照不變(見unit-readEnvFile*、本檔S類); file須為非空字串, 其餘(數字fd、URL、Buffer)視為讀不到(舊fs.readFileSync會把數字當fd、接受URL與Buffer)
//   T3 cleanCodexRefs之git子行程改execCli: GIT_DIR／GIT_WORK_TREE／GIT_INDEX_FILE自子行程環境移除、參數與stdin照舊送達、失敗(非零離開)回ok false
// 產物落test/_tmp/(各測試自建專用夾、測完即刪)。


let HERE = path.dirname(fileURLToPath(import.meta.url))
let FD = path.join(HERE, '_tmp', 'wsemiReuseDa')

//假agy: 把收到之--log-file路徑記到AGY_PATH_FILE, 寫入含applyAuthResult之log(如真agy), --version回1.1.27, -p /usage回空群組
let AGY = `
import fs from 'fs'
let args = process.argv.slice(2)
let say = (o) => process.stdout.write(JSON.stringify(o) + '\\n')
if (args.includes('--version')) {
    process.stdout.write('1.1.27\\n')
    process.exit(0)
}
let iLog = args.indexOf('--log-file')
if (iLog >= 0) {
    fs.appendFileSync(process.env.AGY_PATH_FILE, args[iLog + 1] + '\\n', 'utf8')
    fs.writeFileSync(args[iLog + 1], '[info] applyAuthResult: email=a@example.com, authMethod=consumer\\n', 'utf8')
}
say({ status: 'SUCCESS', num_turns: 0, usage: {}, command: { name: 'usage', data: { description: 'd', groups: [] } } })
process.exit(0)
`

//假git: 依參數回應, 並把收到之環境與stdin記到GIT_DUMP_FILE(JSON行)
let GIT = `
import fs from 'fs'
let args = process.argv.slice(2)
let names = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'git_dir', 'Git_Work_Tree']
let env = {}
for (let n of names) {
    env[n] = Object.hasOwn(process.env, n) ? process.env[n] : null
}
let finish = (input) => {
    fs.appendFileSync(process.env.GIT_DUMP_FILE, JSON.stringify({ args, env, input }) + '\\n', 'utf8')
    if (args[0] === 'for-each-ref') {
        process.stdout.write('refs/codex/a\\nrefs/codex/b\\n')
    }
    process.exit(args[0] === 'update-ref' && process.env.GIT_FAIL_BATCH === '1' && args[1] === '--stdin' ? 1 : 0)
}
if (args[0] === 'update-ref' && args[1] === '--stdin') {
    let chunks = []
    process.stdin.on('data', (c) => chunks.push(c))
    process.stdin.on('end', () => finish(Buffer.concat(chunks).toString('utf8')))
}
else {
    finish(null)
}
`


describe('改用wsemi既有函數之三站(暫存檔名、.env讀檔、git子行程)', function() {

    cliGuard()

    this.timeout(120000)

    before(function() {
        fs.mkdirSync(FD, { recursive: true })
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch (e) {}
    })

    describe('T1 agy額度查詢之暫存log檔名(genTmpFilePath)', function() {

        let fake = null
        let rec = path.join(FD, 'agy-paths.txt')
        let savedRec = undefined

        before(function() {
            fake = createFakeCli('fake-agy-tmpname', AGY)
            savedRec = process.env.AGY_PATH_FILE
            process.env.AGY_PATH_FILE = rec
        })

        after(function() {
            fake.clean()
            if (savedRec === undefined) {
                delete process.env.AGY_PATH_FILE
            }
            else {
                process.env.AGY_PATH_FILE = savedRec
            }
        })

        it('T1 兩次查詢之--log-file: 落os.tmpdir()、檔名符合w-dispatch-ai-agy-<pid>.<8碼英數>.log、兩次不同、查詢結束即刪(email自該log取得)', async function() {
            let r1 = await getQuotaAntigravity('', { exe: fake.exe, timeoutMs: 20000 })
            let r2 = await getQuotaAntigravity('', { exe: fake.exe, timeoutMs: 20000 })
            let ps = fs.readFileSync(rec, 'utf8').split(/\r?\n/).filter(Boolean)
            assert.strict.deepEqual([r1.email, r2.email, ps.length], ['a@example.com', 'a@example.com', 2])
            let re = new RegExp(`^w-dispatch-ai-agy-${process.pid}\\.[A-Za-z0-9]{8}\\.log$`)
            assert.ok(ps.every((p) => path.resolve(path.dirname(p)).toLowerCase() === path.resolve(os.tmpdir()).toLowerCase()), 'log須落在os.tmpdir()')
            assert.ok(ps.every((p) => re.test(path.basename(p))), `檔名形狀不符: ${ps.map((p) => path.basename(p)).join(', ')}`)
            assert.ok(ps[0] !== ps[1], '兩次查詢之檔名須不同')
            assert.ok(ps.every((p) => !fs.existsSync(p)), '查詢結束須刪除暫存log')
        })

        it('T1 盤點: src內不再手寫亂數暫存檔名(crypto.randomBytes、os.tmpdir()併pid組名); os.tmpdir()僅cliSpawnGate之票夾與getQuotaAntigravity之cwd預設', function() {
            let root = path.resolve(HERE, '..', 'src')
            let files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.mjs')).map((f) => path.join(root, f))
            assert.ok(files.length >= 50, `掃描檔數須合理(實際${files.length})`)
            let strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).map((ln) => ln.replace(/\/\/.*$/, '')).join('\n')
            let rb = []
            let tmp = {}
            for (let f of files) {
                let t = strip(fs.readFileSync(f, 'utf8'))
                let rel = path.relative(root, f).replace(/\\/g, '/')
                if (/randomBytes/.test(t)) {
                    rb.push(rel)
                }
                let n = (t.match(/tmpdir\(\)/g) || []).length
                if (n > 0) {
                    tmp[rel] = n
                }
            }
            assert.strict.deepEqual([rb, tmp], [[], { 'cliSpawnGate.mjs': 1, 'quota/getQuotaAntigravity.mjs': 1 }])
        })

    })

    describe('T2 readEnvFile改fsReadText', function() {

        it('T2 file須為非空字串: 數字(fd)、URL、Buffer、空字串、含NUL皆視為讀不到(預設回空物件; missing:throw為read failed, 不讀fd)', function() {
            let f = path.join(FD, 'ok.env')
            fs.writeFileSync(f, 'AGNES_KEYS=sk-a\n', 'utf8')
            let fd = fs.openSync(f, 'r')
            try {
                let inputs = [fd, pathToFileURL(f), Buffer.from(f), '', `${f}\u0000x`, null, undefined]
                let r = inputs.map((x) => readEnvFile(x))
                assert.strict.deepEqual(r, inputs.map(() => ({})))
                let t = inputs.map((x) => {
                    try {
                        readEnvFile(x, { missing: 'throw' })
                        return 'no throw'
                    }
                    catch (e) {
                        return e.message
                    }
                })
                assert.strict.deepEqual(t, inputs.map(() => 'readEnvFile: env file is not readable: read failed'))
            }
            finally {
                fs.closeSync(fd)
            }
            assert.strict.deepEqual(readEnvFile(f), { AGNES_KEYS: 'sk-a' }) //字串路徑照常
        })

        it('T2 錯誤碼對照不變(實檔): 不存在→file not found, 資料夾→path is a directory; 讀得到之空檔與只有註解者throw模式亦回空物件', function() {
            let e = path.join(FD, 'empty.env')
            fs.writeFileSync(e, '', 'utf8')
            let msg = (file) => {
                try {
                    readEnvFile(file, { missing: 'throw' })
                    return 'no throw'
                }
                catch (err) {
                    return err.message
                }
            }
            assert.strict.deepEqual([msg(path.join(FD, 'no-such.env')), msg(FD), readEnvFile(e, { missing: 'throw' })], [
                'readEnvFile: env file is not readable: file not found',
                'readEnvFile: env file is not readable: path is a directory',
                {},
            ])
        })

    })

    describe('T3 cleanCodexRefs之git子行程改execCli(假git置於PATH最前)', function() {

        let fake = null
        let dump = path.join(FD, 'git-dump.jsonl')
        let saved = {}

        let setEnv = (k, v) => {
            if (!(k in saved)) {
                saved[k] = process.env[k]
            }
            if (v === undefined) {
                delete process.env[k]
            }
            else {
                process.env[k] = v
            }
        }
        let readDump = () => fs.existsSync(dump) ? fs.readFileSync(dump, 'utf8').split(/\r?\n/).filter(Boolean).map((x) => JSON.parse(x)) : []

        before(function() {
            fake = createFakeCli('git', GIT)
            let pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'
            setEnv(pathKey, `${fake.fd}${path.delimiter}${process.env[pathKey] || ''}`)
            setEnv('GIT_DUMP_FILE', dump)
        })

        beforeEach(function() {
            fs.rmSync(dump, { force: true })
            setEnv('GIT_FAIL_BATCH', undefined)
            setEnv('GIT_DIR', path.join(FD, 'no-such-git-dir'))
            setEnv('GIT_WORK_TREE', path.join(FD, 'no-such-worktree'))
            setEnv('GIT_INDEX_FILE', path.join(FD, 'no-such-index'))
            if (process.platform !== 'win32') {
                setEnv('git_dir', path.join(FD, 'no-such-lower')) //POSIX環境變數分大小寫: 小寫變體亦移除(同修前之toUpperCase比對)
            }
        })

        after(function() {
            for (let [k, v] of Object.entries(saved)) {
                if (v === undefined) {
                    delete process.env[k]
                }
                else {
                    process.env[k] = v
                }
            }
            fake.clean()
        })

        it('T3 列舉: 參數照送、GIT_DIR／GIT_WORK_TREE／GIT_INDEX_FILE(含POSIX小寫變體)自子行程環境移除、stdout解析為ref集合', async function() {
            let l = await listCodexRefs(FD)
            let d = readDump()
            assert.strict.deepEqual([l.ok, [...l.refs].sort(), d.length], [true, ['refs/codex/a', 'refs/codex/b'], 1])
            assert.strict.deepEqual(d[0].args, ['for-each-ref', '--format=%(refname)', 'refs/codex/'])
            assert.strict.deepEqual(d[0].env, { GIT_DIR: null, GIT_WORK_TREE: null, GIT_INDEX_FILE: null, git_dir: null, Git_Work_Tree: null })
        })

        it('T3 刪除: update-ref --stdin之stdin逐行delete送達(結尾換行); 批次成功即不逐一刪; 環境變數同樣移除', async function() {
            let r = await removeNewCodexRefs(FD, new Set(['refs/codex/b']))
            let d = readDump()
            assert.strict.deepEqual(r, { removed: 1 })
            assert.strict.deepEqual(d.map((x) => x.args.slice(0, 2)), [['for-each-ref', '--format=%(refname)'], ['update-ref', '--stdin']])
            assert.strict.deepEqual(d[1].input, 'delete refs/codex/a\n')
            assert.ok(d.every((x) => x.env.GIT_DIR === null && x.env.GIT_WORK_TREE === null && x.env.GIT_INDEX_FILE === null), '各次呼叫皆須移除GIT_*環境變數')
        })

        it('T3 批次交易離開碼1(失敗)時退回逐一update-ref -d: 失敗以ok false回報, 不拋錯', async function() {
            setEnv('GIT_FAIL_BATCH', '1')
            let r = await removeNewCodexRefs(FD, new Set())
            let d = readDump()
            assert.strict.deepEqual(r, { removed: 2 })
            assert.strict.deepEqual(d.map((x) => x.args.join(' ')), ['for-each-ref --format=%(refname) refs/codex/', 'update-ref --stdin', 'update-ref -d refs/codex/a', 'update-ref -d refs/codex/b'])
        })

    })

    describe('T4 cleanCodexRefs交給execCli之選項(子行程探針: execCli記錄替身)', function() {

        let o = null

        before(function() {
            let probe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tools', 'probeCleanCodexRefsForTest.mjs')
            let r = spawnSync(process.execPath, [probe], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
            assert.strict.equal(r.status, 0, `探針子行程離開碼${r.status}: ${r.stderr}`)
            o = JSON.parse(r.stdout.trim().split('\n').pop())
        })

        //修前(execFile)之對應: 列舉5秒、刪除15秒、maxBuffer 16M字元(超過即失敗)、環境移除GIT_*; 本組釘住改execCli後之同值
        let LIST = ['git', ['for-each-ref', '--format=%(refname)', 'refs/codex/'], 5000]
        let M16 = 16 * 1024 * 1024

        it('T4 列舉: git、參數、逾時5000、maxBuffer 16M字元、failOnTruncated(輸出被截斷視為失敗, 不把截斷之清單當全部)、不送stdin', function() {
            let c = o.list.calls
            assert.strict.deepEqual(c.length, 1)
            assert.strict.deepEqual([c[0].exe, c[0].args, c[0].timeoutMs, c[0].maxBuffer, c[0].failOnTruncated, c[0].input], [...LIST, M16, true, null])
            assert.strict.deepEqual(o.list.result, { ok: true, refs: ['refs/codex/a', 'refs/codex/b'] })
        })

        it('T4 刪除(批次): update-ref --stdin之逾時15000、maxBuffer、failOnTruncated、stdin逐行delete(結尾換行); 批次成功即不逐一', function() {
            let c = o.removeBatch.calls
            assert.strict.deepEqual(c.map((x) => [x.exe, x.args.slice(0, 2), x.timeoutMs]), [['git', ['for-each-ref', '--format=%(refname)'], 5000], ['git', ['update-ref', '--stdin'], 15000]])
            assert.strict.deepEqual([c[1].maxBuffer, c[1].failOnTruncated, c[1].input], [M16, true, 'delete refs/codex/a\n'])
            assert.strict.deepEqual(o.removeBatch.result, { removed: 1 })
        })

        it('T4 刪除(逐一): 批次失敗後每個update-ref -d之逾時15000、maxBuffer、failOnTruncated、不送stdin', function() {
            let c = o.removeEach.calls
            assert.strict.deepEqual(c.map((x) => x.args.join(' ')), ['for-each-ref --format=%(refname) refs/codex/', 'update-ref --stdin', 'update-ref -d refs/codex/a', 'update-ref -d refs/codex/b'])
            assert.strict.deepEqual(c.map((x) => x.timeoutMs), [5000, 15000, 15000, 15000])
            assert.strict.deepEqual(c.map((x) => [x.maxBuffer, x.failOnTruncated]), [[M16, true], [M16, true], [M16, true], [M16, true]])
            assert.strict.deepEqual(c.map((x) => x.input), [null, 'delete refs/codex/a\ndelete refs/codex/b\n', null, null])
            assert.strict.deepEqual(o.removeEach.result, { removed: 2 })
        })

        it('T4 execCli回ok為false(逾時、截斷、啟動失敗)者, 列舉視為失敗(ok false、refs空), 不採用失敗結果之stdout', function() {
            assert.strict.deepEqual(o.listFail.result, { ok: false, refs: [] })
        })

        it('T4 execCli本身拋錯(防禦之退路, mutcheck補案): 列舉回ok false、刪除回removed 0, 皆不拋錯(清理不得使派工失敗)', function() {
            assert.strict.deepEqual(o.throws.result, { list: { ok: false, refs: [] }, remove: { removed: 0 } })
            assert.strict.deepEqual(o.throws.calls.map((x) => x.args[0]), ['for-each-ref', 'for-each-ref'], '前提: 兩次呼叫皆走到execCli(替身)而拋錯')
        })

    })

})
