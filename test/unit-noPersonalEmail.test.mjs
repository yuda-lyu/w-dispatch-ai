import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { findPersonalEmailLines, scanPersonalEmails } from './tools/personalEmailScanForTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-noPersonalEmail.test.mjs — 公開庫與發布包不含個人 email(帳本R-PRIVMAIL-1; 第863項)
//
// 規格(主控裁示第863項): 本套件倉庫公開, JSDoc 範例不以個人帳號 email 作引數, 改用示意值(如 user@example.com), docs/ 同步重產;
//   SECURITY.md 之聯絡方式為刻意保留。
//   E1 掃描器抓得到各種寫法, 且不把保留網域之示意值算入;
//   E2 全庫(SECURITY.md 以外)沒有「@ 加常見郵件網域」之字串(失敗時只列 檔:行);
//   E3 唯一允許之站點為 SECURITY.md, 恰 1 處(兼作掃描器對真實檔案之已知正例);
//   E4 三個 getQuota* 之 JSDoc 範例以示意值呼叫;
//   E5 暫存資料夾(根 tmp、test/_tmp、test/tmp)不掃描: 不入版控、不發布; test/tmp 為假CLI之落點, 平行測試中隨時被刪, 走訪到即 ENOENT。
// 重跑: npx mocha --no-parallel test/unit-noPersonalEmail.test.mjs


let ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

let QUOTA_FNS = ['getQuotaClaude', 'getQuotaCodex', 'getQuotaAntigravity']

//夾具之 email 以相接組出, 使本檔不含會被自己掃到之字串
let mk = (local, domain) => local + '@' + domain


describe('公開庫與發布包不含個人 email', function() {

    it('E1 掃描器自測: 各常見網域與寫法抓得到; 示意值與相似字串不算', function() {
        let positives = [
            mk('someone', 'gmail.com'),
            mk('Some.One+tag', 'GMail.COM'),
            ` *     let r = await getQuotaClaude('${mk('someone2', 'gmail.com')}')`,
            `${mk('a_b', 'hotmail.co.uk')}.`,
            mk('abc', 'yahoo.com.tw'),
            mk('abc', 'msa.hinet.net'),
            mk('12345', 'qq.com'),
            mk('abc', 'outlook.com'),
            '<a href="mailto:someone&#64;' + 'gmail.com">',
            'someone&#x40;' + 'gmail.com',
            'someone&commat;' + 'gmail.com',
            'to=someone%40' + 'gmail.com&x=1',
        ]
        let negatives = [
            'user@example.com',
            'me@example.org',
            'a@b.com',
            mk('x', 'gmail.company'),
            mk('x', 'gmail.com.example'),
            mk('x', 'notgmail.com'),
            'wsemi@1.9.97',
            'git@github.com:owner/repo.git',
        ]
        assert.deepStrictEqual(positives.map((s) => findPersonalEmailLines(s).length), positives.map(() => 1))
        assert.deepStrictEqual(negatives.map((s) => findPersonalEmailLines(s).length), negatives.map(() => 0))
        assert.deepStrictEqual(findPersonalEmailLines(`a\r\n${mk('someone', 'gmail.com')}\r\nb\r\n${mk('x', 'qq.com')}`), [2, 4])
    })

    it('E2 全庫(SECURITY.md以外)沒有個人 email; 掃描範圍含src、test、docs、dist、sgud與README', function() {
        let { files, hits } = scanPersonalEmails(ROOT)
        //範圍被縮空時空結果不算數
        let covered = ['src/', 'test/', 'docs/', 'dist/', 'sgud/'].filter((p) => files.some((f) => f.startsWith(p)))
        assert.deepStrictEqual(covered, ['src/', 'test/', 'docs/', 'dist/', 'sgud/'])
        assert.ok(files.includes('README.md') && files.length > 300, `掃描檔數異常: ${files.length}`)
        assert.deepStrictEqual(hits.filter((h) => !h.startsWith('SECURITY.md:')), [])
    })

    it('E3 唯一允許之站點為SECURITY.md之聯絡方式, 恰1處', function() {
        let { hits } = scanPersonalEmails(ROOT)
        assert.strictEqual(hits.filter((h) => h.startsWith('SECURITY.md:')).length, 1)
    })

    it('E4 三個getQuota*之JSDoc範例以示意值user@example.com呼叫', function() {
        let got = QUOTA_FNS.map((fn) => {
            let src = fs.readFileSync(path.join(ROOT, 'src', 'quota', `${fn}.mjs`), 'utf8')
            return [fn, src.includes(`await ${fn}('user@example.com')`)]
        })
        assert.deepStrictEqual(got, QUOTA_FNS.map((fn) => [fn, true]))
    })

    it('E5 暫存資料夾(根tmp、test/_tmp、test/tmp)不掃描', function() {
        let fd = path.join(ROOT, 'test', '_tmp', 'noPersonalEmail-e5')
        try {
            for (let rel of ['src/a.mjs', 'test/b.test.mjs', 'tmp/c.txt', 'test/_tmp/d.txt', 'test/tmp/fake-cli/e.txt']) {
                fs.mkdirSync(path.dirname(path.join(fd, rel)), { recursive: true })
                fs.writeFileSync(path.join(fd, rel), 'x')
            }
            assert.deepStrictEqual(scanPersonalEmails(fd).files.sort(), ['src/a.mjs', 'test/b.test.mjs'])
        }
        finally {
            fs.rmSync(fd, { recursive: true, force: true })
        }
    })

})
