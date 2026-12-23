import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import str2sha from 'wsemi/src/str2sha.mjs'
import shaTag from '../src/shaTag.mjs'
import { keyFingerprint } from '../src/dispatchAiFallback.mjs'
import { fingerprint } from '../src/goQuotaGate.mjs'
import { resolveSubQuotaGate, accountIdOf } from '../src/subQuotaGate.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-shaTag.test.mjs — 識別指紋之雜湊改交wsemi str2sha(2026-12-15 da1221 DA6; 帳本R-WSEMIREUSE-1)
//
// 對應規格句(本輪任務第4項): createHash().digest('hex').slice(0, N)改str2sha; 「空字串不同, 先確認各站輸入皆非空」。
//   H1 shaTag(str, n, len)與node:crypto之同演算法雜湊前len碼逐位相同(含中文、emoji、NUL、長字串)。
//   H2 孤立代理碼元(畸形UTF-16)時str2sha回''而node:crypto以U+FFFD取代: shaTag須與node:crypto相同(否則多把畸形金鑰得同一個''指紋而互相混淆)。
//   H3 空字串: shaTag回''(str2sha之契約); 輸入可為空之站(cliSpawnGate之images為空時key為'')不得改用shaTag, 仍用createHash(其sha1('')為非空)。
//   H4 四個改用之站點(金鑰指紋兩處、帳號識別、目錄標記)之輸出與舊createHash寫法逐位相同; 全部src除cliSpawnGate外不再用createHash。
// 對拍之舊寫法即各站修前之原式(crypto.createHash(alg).update(輸入).digest('hex').slice(0, N))。


let sha = (alg, s, len) => crypto.createHash(alg).update(s).digest('hex').slice(0, len)

//語料: 一般、中文、emoji(合法代理對)、NUL、空白、分隔字元、長字串、金鑰形狀
let GOOD = ['a', 'sk-abc123', '中文鍵', '😀', 'a\u0000b', ' ', 'A|B', 'x'.repeat(5000), `sk-ant-api03-${'z'.repeat(80)}`, 'E\u0301', '\u00c9', 'D:\\cfg A\\.claude', 'abc\r\n']

//畸形UTF-16(孤立代理碼元): 高位單獨、低位單獨、夾在字中、高位在末、低位在先
let BAD = ['\ud800', 'x\udc00y', 'ab\ud83d', '\udc00\ud800', `key-${'\ud800'}-tail`]


describe('shaTag: 識別指紋之雜湊(改交wsemi str2sha)', function() {

    cliGuard()

    it('H1 與node:crypto同演算法之前len碼逐位相同(sha256取8、16碼; sha1取10碼; 整串)', function() {
        let bad = []
        for (let s of GOOD) {
            let got = [shaTag(s, 256, 16), shaTag(s, 256, 8), shaTag(s, 1, 10), shaTag(s, 256, 64)]
            let exp = [sha('sha256', s, 16), sha('sha256', s, 8), sha('sha1', s, 10), sha('sha256', s, 64)]
            if (JSON.stringify(got) !== JSON.stringify(exp)) {
                bad.push(s.slice(0, 20))
            }
        }
        assert.ok(bad.length === 0, `與node:crypto不同之輸入: ${bad.length}個`)
        assert.strict.deepEqual(GOOD.length, 13) //語料個數(新增語料時同步更新, 防語料被誤刪而對拍變空)
    })

    it('H2 孤立代理碼元: 前提(wsemi str2sha回空字串)成立, 而shaTag仍與node:crypto(以U+FFFD取代)逐位相同', function() {
        let premise = BAD.map((s) => str2sha(s, 256))
        assert.ok(premise.every((x) => x === ''), '前提: wsemi str2sha對孤立代理碼元回空字串(若已改, 檢視shaTag之toWellFormed是否仍需要)')
        let got = BAD.map((s) => shaTag(s, 256, 16))
        let exp = BAD.map((s) => sha('sha256', s, 16))
        assert.strict.deepEqual(got, exp)
        assert.ok(got.every((x) => /^[0-9a-f]{16}$/.test(x)), '指紋須為16碼十六進位, 不得為空字串')
        assert.ok(new Set(got).size >= 3, '不同之畸形值須得不同指紋(不得全部混為空字串)')
    })

    it('H3 空字串: shaTag回空字串(呼叫端須保證非空); node:crypto之空字串雜湊為非空, 故輸入可為空之站不得改用shaTag', function() {
        assert.strict.deepEqual([shaTag('', 256, 16), shaTag('', 1, 10)], ['', ''])
        assert.strict.deepEqual([sha('sha1', '', 10), sha('sha256', '', 16)], ['da39a3ee5e', 'e3b0c44298fc1c14'])
    })

    it('非字串輸入拋TypeError(同createHash之update; 呼叫處以try包住者不參與金鑰層級處置)', function() {
        for (let v of [undefined, null, 5, {}, Buffer.from('x'), ['a'], Symbol('s')]) {
            assert.throws(() => shaTag(v, 256, 16), TypeError, String(typeof v))
        }
    })

    it('H4 站點: keyFingerprint(dispatchAiFallback)、fingerprint(goQuotaGate)為sha256前16碼, 與舊式逐位相同(含畸形UTF-16金鑰)', function() {
        let all = [...GOOD, ...BAD]
        assert.strict.deepEqual(all.map((k) => keyFingerprint(k)), all.map((k) => sha('sha256', k, 16)))
        assert.strict.deepEqual(all.map((k) => fingerprint(k)), all.map((k) => sha('sha256', k, 16)))

        //fingerprint對非字串先String(): 數字金鑰之指紋同舊式
        assert.strict.deepEqual([fingerprint(123456), fingerprint(true)], [sha('sha256', '123456', 16), sha('sha256', 'true', 16)])
    })

    it('H4 站點: accountIdOf(帳號識別)為trim、轉小寫後sha256前16碼(含畸形UTF-16)；空白或非字串取不到回null', function() {
        let mails = [' Foo@Bar.com ', 'USER@EXAMPLE.COM', '中文@信箱.tw', `u${'\ud800'}@x.com`]
        let got = mails.map((m) => accountIdOf({ email: m }))
        let exp = mails.map((m) => sha('sha256', m.trim().toLowerCase(), 16))
        assert.strict.deepEqual(got, exp)
        assert.strict.deepEqual([accountIdOf({ email: '   ' }), accountIdOf({ email: '' }), accountIdOf({}), accountIdOf(null), accountIdOf({ email: 5 })], [null, null, null, null, null])
    })

    it('H4 站點: resolveSubQuotaGate之CLAUDE_CONFIG_DIR標記為sha256前8碼(含畸形UTF-16路徑); 不給或空字串不帶標記', function() {
        let dirs = ['D:\\cfgA', 'D:\\cfg B\\中文', `D:\\x${'\ud800'}y`, '/home/u/.claude-2']
        let r = (env) => resolveSubQuotaGate(undefined, { kind: 'claude', env }, 0, 'e', true)
        let got = dirs.map((d) => r({ CLAUDE_CONFIG_DIR: d }).cacheKey)
        let exp = dirs.map((d) => `sub:claude@${sha('sha256', d, 8)}`)
        assert.strict.deepEqual(got, exp)
        assert.strict.deepEqual([r({}).cacheKey, r({ CLAUDE_CONFIG_DIR: '' }).cacheKey], ['sub:claude', 'sub:claude'])
    })

    it('H4 盤點: src內createHash僅cliSpawnGate一處(其images為空時key為空字串, 見H3); node:crypto之匯入亦僅該檔', function() {
        let root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
        let files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.mjs')).map((f) => path.join(root, f))
        assert.ok(files.length >= 50, `掃描檔數須合理(實際${files.length})`)
        let strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/).map((ln) => ln.replace(/\/\/.*$/, '')).join('\n')
        let hits = {}
        for (let f of files) {
            let t = strip(fs.readFileSync(f, 'utf8'))
            let n = (t.match(/createHash\(/g) || []).length
            let imp = /from\s+['"](node:)?crypto['"]/.test(t)
            if (n > 0 || imp) {
                hits[path.relative(root, f).replace(/\\/g, '/')] = [n, imp]
            }
        }
        assert.strict.deepEqual(hits, { 'cliSpawnGate.mjs': [1, true] })
    })

})
