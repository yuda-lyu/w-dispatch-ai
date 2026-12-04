import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import toQuotaWindow from '../src/quota/toQuotaWindow.mjs'
import toQuotaLabel from '../src/quota/toQuotaLabel.mjs'
import fromCodexUsageHttp from '../src/quota/fromCodexUsageHttp.mjs'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import fakeServerForQuotaTest from './tools/fakeServerForQuotaTest.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// unit-quotaTimeBounds.test.mjs — 配額換算對供應商之極端值不擲錯(2026-12-04排程第896項H5; 帳本rulebook_quotatime.md R-QUOTATIME-1)
//
// spec:
//   H1 toQuotaWindow之數值欄位(windowSeconds、usedPercent、resetAt之unix秒、resetAfterSeconds)只採有效數字(wsemi isenum: 有限之十進位數字或其字串), 其餘視為未提供;
//   H2 時刻超出ECMAScript Date可表示範圍(±8.64e15毫秒)者視為未提供(resetAt為''、resetAfterSeconds改由resetAt推算或null), 不拋RangeError;
//   H3 toQuotaLabel對非有效正數回''(不得出現'1.797…e+308秒'之類標籤);
//   H4 合法輸入之輸出與修前相同;
//   H5 getQuotaClaude不reject: 憑證檔之expiresAt為數字字串時照樣組提示(視為毫秒), 超出範圍者省略該提示。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'da896-h5')


describe('配額時間換算之上界與有效數字(排程第896項H5)', function() {

    it('H2 resetAt為1e400／1e13(數字與數字字串)不拋錯, resetAt與resetAfterSeconds視為未提供', function() {
        for (let v of [Number('1e400'), Infinity, 1e13, '1e13', '1e400', Number.MAX_VALUE]) {
            let w = toQuotaWindow({ resetAt: v }) //修前: RangeError
            assert.strictEqual(w.resetAt, '', String(v))
            assert.strictEqual(w.resetAfterSeconds, null, String(v))
        }
    })

    it('H2 resetAfterSeconds為1e13／1e300不拋錯; 另有合法resetAt時改由resetAt推算', function() {
        for (let v of [1e13, '1e13', 1e300]) {
            let w = toQuotaWindow({ resetAfterSeconds: v }) //修前: RangeError
            assert.strictEqual(w.resetAfterSeconds, null, String(v))
            assert.strictEqual(w.resetAt, '', String(v))
        }
        let at = Math.floor(Date.now() / 1000) + 3600
        let w2 = toQuotaWindow({ resetAt: at, resetAfterSeconds: 1e13 })
        assert.strictEqual(w2.resetAt, new Date(at * 1000).toISOString())
        assert.ok(w2.resetAfterSeconds >= 3590 && w2.resetAfterSeconds <= 3600, String(w2.resetAfterSeconds))
    })

    it('H1 非有限十進位之數字(Infinity、1e400、\'0x10\'、\'1e-400\')於各數值欄位皆視為未提供', function() {
        for (let v of [Infinity, '1e400', '0x10', '1e-400', 'Infinity']) {
            let w = toQuotaWindow({ windowSeconds: v, usedPercent: v })
            assert.strictEqual(w.windowSeconds, null, String(v))
            assert.strictEqual(w.label, '', String(v))
            assert.strictEqual(w.usedPercent, null, String(v))
            assert.strictEqual(w.remainingPercent, null, String(v))
        }
        assert.strictEqual(toQuotaWindow({ resetAt: '0x10' }).resetAt, '') //修前: 1970-01-01T00:00:16.000Z
    })

    it('H3 toQuotaLabel對非有效正數回空字串', function() {
        for (let v of [Infinity, '1e400', '0x10', -5, 0, null, undefined, NaN, '']) {
            assert.strictEqual(toQuotaLabel(v), '', String(v))
        }
        assert.strictEqual(toQuotaLabel('18000'), '5小時')
        assert.strictEqual(toQuotaLabel(' 900 '), '15分鐘')
    })

    it('H4 合法輸入之輸出不變(秒數、數字字串、ISO字串、倒數反推、夾值)', function() {
        let a = toQuotaWindow({ key: 'k', windowSeconds: '18000', usedPercent: '120', resetAt: 1767000000 })
        assert.strictEqual(a.windowSeconds, 18000)
        assert.strictEqual(a.usedPercent, 100)
        assert.strictEqual(a.remainingPercent, 0)
        assert.strictEqual(a.resetAt, '2025-12-29T09:20:00.000Z')
        assert.strictEqual(toQuotaWindow({ resetAt: '1767000000' }).resetAt, '2025-12-29T09:20:00.000Z')
        assert.strictEqual(toQuotaWindow({ resetAt: '2026-01-02T03:04:05Z' }).resetAt, '2026-01-02T03:04:05.000Z')
        let b = toQuotaWindow({ resetAfterSeconds: 100.4 })
        assert.strictEqual(b.resetAfterSeconds, 100)
        assert.ok(Math.abs(Date.parse(b.resetAt) - Date.now() - 100000) < 5000, b.resetAt)
        assert.strictEqual(toQuotaWindow({ resetAfterSeconds: -5 }).resetAfterSeconds, 0)
        assert.strictEqual(toQuotaWindow({ usedPercent: 12.5 }).remainingPercent, 87.5)
    })

    it('H1 Codex HTTP回應之limit_window_seconds為非有限數時視為未提供(不產生超長標籤)', function() {
        let m = fromCodexUsageHttp({ rate_limit: { primary_window: { used_percent: 10, limit_window_seconds: Infinity } } })
        assert.strictEqual(m.windows[0].windowSeconds, null)
        assert.ok(!m.windows[0].label.includes('e+308'), m.windows[0].label)
        let h = fromCodexUsageHttp({ rate_limit: { primary_window: { used_percent: 10, limit_window_seconds: '0x10' } } })
        assert.deepStrictEqual([h.windows[0].windowSeconds, h.windows[0].label], [null, ''])
    })

})


describe('getQuotaClaude之auth提示不因expiresAt之形狀而reject(排程第896項H5)', function() {

    let svr = null
    let base = null

    before(async function() {
        fs.rmSync(FD, { recursive: true, force: true })
        svr = await fakeServerForQuotaTest()
        base = { env: {}, usageUrl: svr.usageUrlClaude, profileUrl: svr.profileUrlClaude, timeoutMs: 5000 }
    })

    after(async function() {
        await svr.close()
        fs.rmSync(FD, { recursive: true, force: true })
    })

    let mk = (name, expiresAt) => {
        let fd = path.join(FD, name)
        fs.mkdirSync(fd, { recursive: true })
        fs.writeFileSync(path.join(fd, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'tok-401', expiresAt } }), 'utf8')
        return fd
    }

    it('H5 expiresAt為數字字串: resolve且提示帶該時刻(毫秒)', async function() {
        let r = await getQuotaClaude('', { ...base, configDir: mk('str', '1767000000000') }) //修前: reject(RangeError)
        assert.strictEqual(r.ok, false)
        assert.strictEqual(r.errorType, 'auth')
        assert.ok(r.error.includes('(local recorded expiry: 2025-12-29T09:20:00.000Z)'), r.error)
    })

    it('H5 expiresAt超出範圍或非有效數字: resolve且省略到期提示', async function() {
        let i = 0
        for (let v of [1e16, '1e400', 'tomorrow', true]) {
            let r = await getQuotaClaude('', { ...base, configDir: mk(`bad${i++}`, v) }) //修前: 1e16使reject
            assert.strictEqual(r.errorType, 'auth', String(v))
            assert.ok(!r.error.includes('local recorded expiry'), r.error)
        }
    })

})
