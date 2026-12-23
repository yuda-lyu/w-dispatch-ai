import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { baseErrorOf } from '../src/failureDiag.mjs'
import createFakeCli, { createUnstartableExe } from './tools/fakeCliForTest.mjs'
import fakeServerForApiTest from './tools/fakeServerForApiTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


//getInjectedKey, 由假CLI之側通道報告(fake.lastReport(), 須於下一次呼叫前取)解出本次注入之金鑰;
//2026-11-24 tdai4b: 結果之stdout已遮蔽注入之金鑰(帳本R-REDACT-3), 不再從stdout回聲取
let getInjectedKey = (o) => {
    let auth = o.env.OPENCODE_AUTH_CONTENT
    if (auth === '') {
        return ''
    }
    let j = JSON.parse(auth)
    return Object.values(j)[0].key
}


describe('dispatchAiFallback', function() {

    cliGuard()

    let fake = null
    let svr = null

    before(async function() {
        fake = createFakeCli('fake-fallback')
        svr = await fakeServerForApiTest() //組邊界事件之情境需REST假伺服器(401/截斷/延遲401)
    })

    after(async function() {
        if (fake) {
            fake.clean()
        }
        if (svr) {
            await svr.close()
        }
    })

    it('prompt非有效字串時回傳錯誤結果物件且tried為空', async function() {
        let t = await dispatchAiFallback('', { providers: [{ kind: 'claude' }] })
        let r = [t.ok, t.error, t.tried]
        let rr = [false, 'prompt must be a non-empty string', []]
        assert.strict.deepEqual(r, rr)
    })

    it('providers非有效陣列時回傳錯誤結果物件', async function() {
        let r = []
        for (let providers of [null, undefined, [], {}, 'abc', [null, 'x', 123]]) {
            let t = await dispatchAiFallback('abc', { providers })
            r.push([t.ok, t.error])
        }
        let rr = [
            [false, 'providers must be a non-empty array'],
            [false, 'providers must be a non-empty array'],
            [false, 'providers must be a non-empty array'],
            [false, 'providers must be a non-empty array'],
            [false, 'providers must be a non-empty array'],
            [false, 'providers must be a non-empty array'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('某把金鑰失敗自動換組內下一把並成功', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-rotate',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-bad-aaa', 'sk-good-bbb'],
                    extraArgs: ['--fake-fail-key=sk-bad'],
                },
            ],
        })
        let r = [
            t.ok,
            t.providerId,
            t.keyIndex,
            getInjectedKey(fake.lastReport()),
            t.tried.map((x) => [x.keyId, x.outcome]),
        ]
        let rr = [
            true,
            'g-rotate',
            1,
            'sk-good-bbb',
            [['g-rotate#0', 'next-key'], ['g-rotate#1', 'ok']],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('成功亦推進游標, 多把金鑰跨次呼叫輪替均攤', async function() {
        let providers = [{
            id: 'g-cursor',
            kind: 'opencode',
            exe: fake.exe,
            provider: 'opencode',
            keys: ['sk-k0', 'sk-k1', 'sk-k2'],
        }]
        let r = []
        for (let i = 0; i < 4; i++) {
            await dispatchAiFallback('abc', { providers })
            r.push(getInjectedKey(fake.lastReport()))
        }
        let rr = ['sk-k0', 'sk-k1', 'sk-k2', 'sk-k0']
        assert.strict.deepEqual(r, rr)
    })

    it('store注入時游標經store持久化, 各群組游標互不干擾', async function() {
        let stored = { cursors: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            },
        }
        let providers = [{
            id: 'g-store-a',
            kind: 'opencode',
            exe: fake.exe,
            provider: 'opencode',
            keys: ['sk-a0', 'sk-a1'],
        }]
        await dispatchAiFallback('abc', { providers, store })
        let k1 = getInjectedKey(fake.lastReport())
        await dispatchAiFallback('abc', { providers, store })
        let k2 = getInjectedKey(fake.lastReport())
        let r = [
            k1,
            k2,
            stored.cursors['g-store-a'],
            stored.cursors['g-store-b'],
        ]
        let rr = ['sk-a0', 'sk-a1', 0, undefined]
        assert.strict.deepEqual(r, rr)
    })

    it('整組金鑰用盡時遞補下一組', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-dead',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-bad-1', 'sk-bad-2'],
                    extraArgs: ['--fake-fail-key=sk-bad'],
                },
                { id: 'g-alive', kind: 'claude', exe: fake.exe },
            ],
        })
        let o = JSON.parse(t.stdout)
        let r = [
            t.ok,
            t.providerId,
            t.keyIndex,
            o.args[0], //claude轉接器之固定首旗標
            t.tried.map((x) => [x.providerId, x.outcome]),
        ]
        let rr = [
            true,
            'g-alive',
            null,
            '-p',
            [['g-dead', 'next-key'], ['g-dead', 'next-key'], ['g-alive', 'ok']],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('逾時為與金鑰無關之失敗, 一把即整組跳過不逐把空耗', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-hang',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-h0', 'sk-h1', 'sk-h2'],
                    extraArgs: ['--fake-sleep=10000'],
                    timeoutMs: 1000,
                },
                { id: 'g-next', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [
            t.ok,
            t.providerId,
            t.tried.length, //hang組僅1筆而非3筆
            t.tried[0].outcome,
            t.tried[0].error.indexOf('TIMEOUT') === 0,
        ]
        let rr = [true, 'g-next', 2, 'skip-group', true]
        assert.strict.deepEqual(r, rr)
    })

    it('參數錯誤(code=2)整組跳過', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-arg',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-x0', 'sk-x1'],
                    extraArgs: ['--fake-exit=2'],
                },
                { id: 'g-ok', kind: 'codex', exe: fake.exe },
            ],
        })
        let r = [t.ok, t.providerId, t.tried.map((x) => x.outcome)]
        let rr = [true, 'g-ok', ['skip-group', 'ok']]
        assert.strict.deepEqual(r, rr)
    })

    it('輸出未過驗證整組跳過, 條目validate覆寫共用預設', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-badout',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-v0', 'sk-v1'],
                    validate: 'min:100000',
                },
                { id: 'g-anyout', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [
            t.ok,
            t.providerId,
            t.tried.map((x) => [x.outcome, x.error || null]),
        ]
        let rr = [
            true,
            'g-anyout',
            [['skip-group', 'OUTPUT_VALIDATION_FAILED'], ['ok', null]],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('執行檔不存在(ENOENT)整組跳過', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'g-noexe', kind: 'claude', exe: 'no-such-cli-for-test', keys: ['sk-n0', 'sk-n1'] },
                { id: 'g-hasexe', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [t.ok, t.providerId, t.tried.map((x) => x.outcome)]
        let rr = [true, 'g-hasexe', ['skip-group', 'ok']]
        assert.strict.deepEqual(r, rr)
    })

    it('kind無效之條目整組跳過, 不中斷後續遞補', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'g-unknown', kind: 'gemini' },
                { id: 'g-known', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [
            t.ok,
            t.providerId,
            t.tried[0].outcome,
            t.tried[0].error.indexOf('unknown ai kind') === 0,
        ]
        let rr = [true, 'g-known', 'skip-group', true]
        assert.strict.deepEqual(r, rr)
    })

    it('全數供應商失敗時回傳最後一筆失敗結果與完整歷程', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'g-f1', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] },
                { id: 'g-f2', kind: 'codex', exe: fake.exe, extraArgs: ['--fake-exit=1'] },
            ],
        })
        let r = [
            t.ok,
            t.code,
            baseErrorOf(t.error), //da110: error帶stderr／stdout尾段(`Exit code N: <尾段>`), 原始部分不變
            t.providerId,
            t.tried.map((x) => [x.providerId, x.outcome]),
        ]
        let rr = [
            false,
            1,
            'Exit code 1',
            'g-f2',
            [['g-f1', 'next-key'], ['g-f2', 'next-key']],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('預算不足一次最低嘗試時停止並回報budget exhausted', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [{ id: 'g-nobudget', kind: 'claude', exe: fake.exe }],
            budgetMs: 50,
            minAttemptMs: 100,
        })
        let r = [t.ok, t.error, t.tried.map((x) => x.outcome)]
        let rr = [false, 'budget exhausted', ['budget-out']]
        assert.strict.deepEqual(r, rr)
    })

    it('剩餘預算會壓進attempt之timeoutMs', async function() {
        let t = await dispatchAiFallback('abc', {
            providers: [{
                id: 'g-clamp',
                kind: 'claude',
                exe: fake.exe,
                extraArgs: ['--fake-sleep=10000'], //timeoutMs未給, 預設120000, 應被預算4000封頂
            }],
            budgetMs: 4000,
            minAttemptMs: 100,
        })
        //被預算封頂之逾時記為budget-cut、最終回budget(2026-11-11 da402 DA-1, 帳本R-COOL-1; 修前為skip-group、最終error為TIMEOUT); 逾時字樣與耗時留在tried
        let r = [
            t.ok,
            t.errorType,
            t.tried[0].outcome,
            t.tried[0].error.indexOf('TIMEOUT') === 0,
            t.tried[0].durationMs < 9000, //遠小於fake-sleep之10000, 證明timeout被封頂
        ]
        let rr = [false, 'budget', 'budget-cut', true, true]
        assert.strict.deepEqual(r, rr)
    })

    it('cooldownMs啟用時, 逾時觸發冷卻且次輪該條目降至鏈尾(只降序不移除)', async function() {
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let pHang = { id: 'cd-hang', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-sleep=9000'], timeoutMs: 500 }
        let pOk = { id: 'cd-ok', kind: 'claude', exe: fake.exe }
        //第1輪: hang在鏈首 → 逾時跳組並觸發冷卻 → ok遞補
        let r1 = await dispatchAiFallback('abc', { providers: [pHang, pOk], store, cooldownMs: 300000 })
        //第2輪: hang冷卻中 → 降至鏈尾, ok先上且成功, hang完全未被嘗試
        let r2 = await dispatchAiFallback('abc', { providers: [pHang, pOk], store, cooldownMs: 300000 })
        let r = [
            r1.providerId,
            r1.tried.map((x) => x.providerId),
            stored.cooling['cd-hang'].reason, //紀錄為{ at, n, reason }(2026-11-11 da402 DA-4)
            r2.providerId,
            r2.tried.map((x) => x.providerId), //只有cd-ok, 未浪費一次逾時
        ]
        let rr = ['cd-ok', ['cd-hang', 'cd-ok'], 'timeout', 'cd-ok', ['cd-ok']]
        assert.strict.deepEqual(r, rr)
    })

    it('冷卻中的條目於前面全敗時仍會被嘗試, 且成功即解除冷卻', async function() {
        let stored = { cursors: {}, cooling: { 'cd2-a': Date.now() } } //預置: a冷卻中
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let r1 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'cd2-a', kind: 'claude', exe: fake.exe }, //冷卻中 → 降至鏈尾
                { id: 'cd2-b', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] }, //鏈首但必敗
            ],
            store,
            cooldownMs: 300000,
        })
        let r = [
            r1.ok,
            r1.providerId, //b先上失敗 → 降序後的a仍被嘗試且成功
            r1.tried.map((x) => x.providerId),
            stored.cooling['cd2-a'], //成功即解除
        ]
        let rr = [true, 'cd2-a', ['cd2-b', 'cd2-a'], undefined]
        assert.strict.deepEqual(r, rr)
    })

    it('冷卻過期後恢復原順序並清除過期紀錄', async function() {
        let stored = { cursors: {}, cooling: { 'cd3-a': Date.now() - 1000 } } //1秒前觸發
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let r1 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'cd3-a', kind: 'claude', exe: fake.exe },
                { id: 'cd3-b', kind: 'claude', exe: fake.exe },
            ],
            store,
            cooldownMs: 500, //視窗0.5秒, 已過期
        })
        let r = [r1.providerId, stored.cooling['cd3-a']]
        let rr = ['cd3-a', undefined] //恢復鏈首, 過期紀錄被清除
        assert.strict.deepEqual(r, rr)
    })

    it('cooldownMs未啟用(預設)時不重排也不寫入cooling', async function() {
        let stored = { cursors: {}, cooling: { 'cd4-a': Date.now() } }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let r1 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'cd4-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-sleep=9000'], timeoutMs: 500 },
                { id: 'cd4-b', kind: 'claude', exe: fake.exe },
            ],
            store,
        })
        let r = [
            r1.tried.map((x) => x.providerId), //cooling有預置紀錄仍不重排(未啟用)
            typeof stored.cooling['cd4-a'] === 'number' && stored.cooling['cd4-b'] === undefined, //逾時亦不新增紀錄
        ]
        let rr = [['cd4-a', 'cd4-b'], true]
        assert.strict.deepEqual(r, rr)
    })

    it('失敗事件與tried帶被拒回覆(stdout)與錯誤輸出(stderr)供診斷', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [
                //驗證失敗(skip-group): 被拒的回覆內容應可於事件與tried取得
                { id: 'g-diag-v', kind: 'claude', exe: fake.exe, validate: 'min:100000' },
                //exit 1(next-key): stderr之錯誤訊息應可於事件與tried取得
                { id: 'g-diag-e', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1', '--fake-stderr=Invalid API key.'] },
                { id: 'g-diag-ok', kind: 'claude', exe: fake.exe },
            ],
            onEvent: (ev) => evs.push(ev),
        })
        let evV = evs.find((x) => x.type === 'skip-group')
        let evE = evs.find((x) => x.type === 'next-key')
        let r = [
            t.ok,
            evV.stdout.includes('"stdin"'), //被拒回覆即假CLI之echo JSON
            t.tried[0].stdout.includes('"stdin"'),
            evE.stderr,
            t.tried[1].stderr,
        ]
        let rr = [true, true, true, 'Invalid API key.', 'Invalid API key.']
        assert.strict.deepEqual(r, rr)
    })

    it('onEvent依序回報事件, 回調拋出例外不影響主流程', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [{
                id: 'g-ev',
                kind: 'opencode',
                exe: fake.exe,
                provider: 'opencode',
                keys: ['sk-bad-e0', 'sk-good-e1'],
                extraArgs: ['--fake-fail-key=sk-bad'],
            }],
            onEvent: (ev) => {
                evs.push([ev.type, ev.providerId, ev.keyIndex])
                throw new Error('callback error should not break the loop')
            },
        })
        let r = [t.ok, evs]
        let rr = [
            true,
            [
                ['try', 'g-ev', 0],
                ['next-key', 'g-ev', 0],
                ['try', 'g-ev', 1],
                ['ok', 'g-ev', 1],
            ],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('條目即opt, config與provider等鍵原樣透傳對應轉接器', async function() {
        let config = { provider: { 'agnes-ai': { npm: '@ai-sdk/openai-compatible' } } }
        let t = await dispatchAiFallback('abc', {
            providers: [{
                id: 'g-agnes',
                kind: 'opencode',
                exe: fake.exe,
                model: 'agnes-ai/agnes-2.0-flash',
                provider: 'agnes-ai',
                keys: ['sk-agnes-0'],
                config,
            }],
        })
        let o = fake.lastReport() //結果之stdout已遮蔽注入之金鑰, 讀側通道報告
        let r = [
            t.ok,
            JSON.parse(o.env.OPENCODE_CONFIG_CONTENT),
            JSON.parse(o.env.OPENCODE_AUTH_CONTENT),
            o.args.includes('agnes-ai/agnes-2.0-flash'),
        ]
        let rr = [
            true,
            config,
            { 'agnes-ai': { type: 'api', key: 'sk-agnes-0' } },
            true,
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('四層情境: 組內輪替與跨組遞補複合', async function() {
        //第1組兩把全敗(額度型) → 第2組第1把敗換第2把成功
        let t = await dispatchAiFallback('abc', {
            providers: [
                {
                    id: 'g-ds',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'opencode',
                    keys: ['sk-dsbad-0', 'sk-dsbad-1'],
                    extraArgs: ['--fake-fail-key=sk-dsbad'],
                },
                {
                    id: 'g-ag',
                    kind: 'opencode',
                    exe: fake.exe,
                    provider: 'agnes-ai',
                    keys: ['sk-agbad-0', 'sk-aggood-1'],
                    extraArgs: ['--fake-fail-key=sk-agbad'],
                },
                { id: 'g-cl', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [
            t.ok,
            t.providerId,
            t.keyIndex,
            getInjectedKey(fake.lastReport()),
            t.tried.map((x) => [x.keyId, x.outcome]),
        ]
        let rr = [
            true,
            'g-ag',
            1,
            'sk-aggood-1',
            [
                ['g-ds#0', 'next-key'],
                ['g-ds#1', 'next-key'],
                ['g-ag#0', 'next-key'],
                ['g-ag#1', 'ok'],
            ],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('shouldStop於嘗試邊界檢查, true即停止遞補回報ABORTED', async function() {
        //首次嘗試邊界放行(n=0), 第二次嘗試邊界(st-a已敗轉st-b前)即中止——
        //「斷線後仍空耗整條鏈」縮成「至多再耗當前這一家」
        let n = 0
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'st-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] },
                { id: 'st-b', kind: 'claude', exe: fake.exe },
            ],
            shouldStop: () => n++ >= 1,
        })
        let r = [t.ok, t.error, t.tried.map((x) => [x.providerId, x.outcome])]
        let rr = [false, 'ABORTED', [['st-a', 'next-key'], ['st-b', 'aborted']]]
        assert.strict.deepEqual(r, rr)
    })

    it('shouldStop一開始即true時完全不嘗試; 回調拋出例外視同false不中止', async function() {
        let t1 = await dispatchAiFallback('abc', {
            providers: [{ id: 'st2-a', kind: 'claude', exe: fake.exe }],
            shouldStop: () => true,
        })
        let t2 = await dispatchAiFallback('abc', {
            providers: [{ id: 'st2-a', kind: 'claude', exe: fake.exe }],
            shouldStop: () => {
                throw new Error('callback error should not break the loop')
            },
        })
        let r = [[t1.ok, t1.error, t1.tried.map((x) => x.outcome)], [t2.ok, t2.error]]
        let rr = [[false, 'ABORTED', ['aborted']], [true, '']]
        assert.strict.deepEqual(r, rr)
    })

    it('coolDetect注入CLI限流簽章判定, 命中即觸發冷卻次輪降尾', async function() {
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        //CLI限流埋在stderr(如Zen之FreeUsageLimitError), 內建429/TIMEOUT觸發不到,
        //簽章由呼叫端以coolDetect注入判定
        let pLimited = { id: 'cdx-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1', '--fake-stderr=FreeUsageLimitError: quota exceeded'] }
        let pOk = { id: 'cdx-b', kind: 'claude', exe: fake.exe }
        let coolDetect = (r) => /FreeUsageLimitError/i.test(r.stderr || '')
        let r1 = await dispatchAiFallback('abc', { providers: [pLimited, pOk], store, cooldownMs: 300000, coolDetect })
        let r2 = await dispatchAiFallback('abc', { providers: [pLimited, pOk], store, cooldownMs: 300000, coolDetect })
        let r = [
            r1.providerId,
            stored.cooling['cdx-a'].reason, //紀錄為{ at, n, reason }, coolDetect之觸發reason為detect(2026-11-11 da402 DA-4)
            r2.providerId,
            r2.tried.map((x) => x.providerId), //次輪cdx-a降尾, 完全未被嘗試
        ]
        let rr = ['cdx-b', 'detect', 'cdx-b', ['cdx-b']]
        assert.strict.deepEqual(r, rr)
    })

    it('coolDetect拋出例外視同false不觸發冷卻; meta為保留鍵不影響呼叫行為', async function() {
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let t1 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'cde-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] },
                { id: 'cde-b', kind: 'claude', exe: fake.exe },
            ],
            store,
            cooldownMs: 300000,
            coolDetect: () => {
                throw new Error('callback error should not break the loop')
            },
        })
        //條目與opt掛meta(保留鍵)不轉傳: 假CLI收到之args與stdin與未掛時完全一致
        let t2 = await dispatchAiFallback('abc', {
            providers: [{ id: 'mt-a', kind: 'claude', exe: fake.exe, model: 'sonnet', meta: { tag: 'draft' } }],
            meta: { batch: 1 },
        })
        let o = JSON.parse(t2.stdout)
        let r = [t1.ok, stored.cooling['cde-a'], t2.ok, o.args, o.stdin]
        let rr = [true, undefined, true, ['-p', '--dangerously-skip-permissions', '--model', 'sonnet'], 'abc']
        assert.strict.deepEqual(r, rr)
    })

    it('cooled事件於冷卻觸發時發出, tried與失敗事件帶機器可讀errorType', async function() {
        let evs = []
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'ev-hang', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-sleep=9000'], timeoutMs: 500 }, //逾時 → 冷卻觸發
                { id: 'ev-ok', kind: 'claude', exe: fake.exe },
            ],
            store,
            cooldownMs: 300000,
            onEvent: (ev) => evs.push(ev),
        })
        let evCooled = evs.find((x) => x.type === 'cooled')
        let evSkip = evs.find((x) => x.type === 'skip-group')
        let r = [
            t.ok,
            evCooled.providerId,
            evCooled.cooldownMs,
            evCooled.error.indexOf('TIMEOUT') === 0,
            evSkip.errorType, //失敗事件帶機器可讀分類
            t.tried[0].errorType, //tried歷程各項一併帶上
        ]
        let rr = [true, 'ev-hang', 300000, true, 'timeout', 'timeout']
        assert.strict.deepEqual(r, rr)
    })

    it('最終失敗結果帶errorType: 一般執行失敗exec, 中止aborted, 預算用盡budget', async function() {
        let t1 = await dispatchAiFallback('abc', {
            providers: [{ id: 'et-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] }],
        })
        let t2 = await dispatchAiFallback('abc', {
            providers: [{ id: 'et-b', kind: 'claude', exe: fake.exe }],
            shouldStop: () => true,
        })
        let t3 = await dispatchAiFallback('abc', {
            providers: [{ id: 'et-c', kind: 'claude', exe: fake.exe }],
            budgetMs: 60000,
            minAttemptMs: 600000,
        })
        let r = [[t1.ok, t1.errorType], [t2.ok, t2.errorType], [t3.ok, t3.errorType]]
        let rr = [[false, 'exec'], [false, 'aborted'], [false, 'budget']]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 組內每把皆換鑰失敗, 於最後一個next-key之後恰發一次(by為all-keys), tried不增項', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-all', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-a', 'sk-bad-b'] }],
            onEvent: (ev) => evs.push(ev),
        })
        let ge = evs.filter((x) => x.type === 'group-exhausted')
        let r = [
            t.ok,
            evs.map((x) => [x.type, x.keyId]),
            ge.map((x) => [x.providerId, x.keyIndex, x.keyId, x.keys, x.attempted, x.by, x.errorTypes]),
            ge[0].error !== '' && ge[0].error === t.tried[1].error, //本組最後一次嘗試之錯誤
            t.tried.map((x) => x.outcome), //組邊界只發事件, 不寫入逐次嘗試歷程
        ]
        let rr = [
            false,
            [['try', 'ge-all#0'], ['next-key', 'ge-all#0'], ['try', 'ge-all#1'], ['next-key', 'ge-all#1'], ['group-exhausted', 'ge-all']],
            [['ge-all', null, 'ge-all', 2, 2, 'all-keys', ['http', 'http']]],
            true,
            ['next-key', 'next-key'],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 換鑰後遇與金鑰無關之失敗(截斷)整組跳過, by為skip-group', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-skip2', kind: 'api-openai-compat', baseURL: svr.url, model: 'trunc-text', keys: ['sk-bad-1', 'sk-good-2'] }],
            onEvent: (ev) => evs.push(ev),
        })
        let ge = evs.filter((x) => x.type === 'group-exhausted')
        let r = [
            t.ok,
            evs.map((x) => [x.type, x.keyId]),
            ge.map((x) => [x.keys, x.attempted, x.by, x.errorTypes]),
        ]
        let rr = [
            false,
            [['try', 'ge-skip2#0'], ['next-key', 'ge-skip2#0'], ['try', 'ge-skip2#1'], ['skip-group', 'ge-skip2#1'], ['group-exhausted', 'ge-skip2']],
            [[2, 2, 'skip-group', ['http', 'incomplete']]],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 首把即整組跳過時attempted為1, keys為濾除無效值後之有效金鑰數', async function() {
        let evs = []
        await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-skip1', kind: 'api-openai-compat', baseURL: svr.url, model: 'trunc-text', keys: ['sk-good-1', '', null, 'sk-good-2'] }],
            onEvent: (ev) => evs.push(ev),
        })
        let ge = evs.filter((x) => x.type === 'group-exhausted')
        let r = [
            evs.map((x) => [x.type, x.keyId]),
            ge.map((x) => [x.keys, x.attempted, x.by, x.errorTypes]),
        ]
        let rr = [
            [['try', 'ge-skip1#0'], ['skip-group', 'ge-skip1#0'], ['group-exhausted', 'ge-skip1']],
            [[2, 1, 'skip-group', ['incomplete']]],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 組內有任一把成交則不發(含換鑰後成交)', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-ok', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-1', 'sk-good-2'] }],
            onEvent: (ev) => evs.push([ev.type, ev.keyId]),
        })
        let r = [t.ok, evs]
        let rr = [true, [['try', 'ge-ok#0'], ['next-key', 'ge-ok#0'], ['try', 'ge-ok#1'], ['ok', 'ge-ok#1']]]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 組內預算用盡或中止(未試完)者不發, 之前已試完之組照發', async function() {
        //預算用盡: 第1把延遲2500ms後401, 輪到第2把時剩餘預算不足minAttemptMs → budget-out, 本組未試完(第1把嘗試前之處理可用 5000 − 3000 = 2000ms)
        let evs1 = []
        let t1 = await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-bud', kind: 'api-openai-compat', baseURL: svr.url, model: 'slow-401-2500', keys: ['sk-x-1', 'sk-x-2'] }],
            budgetMs: 5000,
            minAttemptMs: 3000,
            onEvent: (ev) => evs1.push([ev.type, ev.keyId]),
        })
        //中止: 輪到第2把時shouldStop轉true → aborted, 本組未試完
        let n2 = 0
        let evs2 = []
        let t2 = await dispatchAiFallback('abc', {
            providers: [{ id: 'ge-abt', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-1', 'sk-bad-2'] }],
            shouldStop: () => n2++ >= 1,
            onEvent: (ev) => evs2.push([ev.type, ev.keyId]),
        })
        //跨組: 第1組已試完(照發), 第2組首把之前中止(不發)
        let n3 = 0
        let evs3 = []
        let t3 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'ge-abt-a', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-1'] },
                { id: 'ge-abt-b', kind: 'claude', exe: fake.exe },
            ],
            shouldStop: () => n3++ >= 1,
            onEvent: (ev) => evs3.push([ev.type, ev.keyId]),
        })
        //跨組(預算): 第1組已試完(照發), 第2組首把之前剩餘預算不足 → budget-out(不發); 第1組嘗試前之處理可用 5000 − 3000 = 2000ms
        let evs4 = []
        let t4 = await dispatchAiFallback('abc', {
            providers: [
                { id: 'ge-bud-a', kind: 'api-openai-compat', baseURL: svr.url, model: 'slow-401-2500', keys: ['sk-q-1'] },
                { id: 'ge-bud-b', kind: 'claude', exe: fake.exe },
            ],
            budgetMs: 5000,
            minAttemptMs: 3000,
            onEvent: (ev) => evs4.push([ev.type, ev.keyId]),
        })
        let r = [[t1.errorType, evs1], [t2.errorType, evs2], [t3.errorType, evs3], [t4.errorType, evs4]]
        let rr = [
            ['budget', [['try', 'ge-bud#0'], ['next-key', 'ge-bud#0'], ['budget-out', 'ge-bud#1']]],
            ['aborted', [['try', 'ge-abt#0'], ['next-key', 'ge-abt#0'], ['aborted', 'ge-abt']]],
            ['aborted', [['try', 'ge-abt-a#0'], ['next-key', 'ge-abt-a#0'], ['group-exhausted', 'ge-abt-a'], ['aborted', 'ge-abt-b']]],
            ['budget', [['try', 'ge-bud-a#0'], ['next-key', 'ge-bud-a#0'], ['group-exhausted', 'ge-bud-a'], ['budget-out', 'ge-bud-b']]],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 無keys或單把金鑰之條目失敗亦恰發一次(keys為0或1, attempted為1), 回調拋出例外不影響遞補', async function() {
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'ge-nokey-a', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-exit=1'] }, //換鑰型失敗(exec)
                { id: 'ge-nokey-b', kind: 'claude', exe: fake.exe, validate: 'min:100000' }, //與金鑰無關之失敗(validation)
                { id: 'ge-onekey', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-1'] }, //單把金鑰換鑰型失敗(http)
                { id: 'ge-badkind', kind: 'no-such-kind', keys: ['k-1', 'k-2'] }, //kind無效, 首把即整組跳過(params)
                { id: 'ge-nokey-ok', kind: 'claude', exe: fake.exe },
            ],
            onEvent: (ev) => {
                evs.push(ev)
                throw new Error('callback error should not break the loop')
            },
        })
        let ge = evs.filter((x) => x.type === 'group-exhausted')
        let r = [
            t.ok,
            t.providerId,
            ge.map((x) => [x.providerId, x.keyIndex, x.keyId, x.keys, x.attempted, x.by, x.errorTypes]),
        ]
        let rr = [
            true,
            'ge-nokey-ok',
            [
                ['ge-nokey-a', null, 'ge-nokey-a', 0, 1, 'all-keys', ['exec']],
                ['ge-nokey-b', null, 'ge-nokey-b', 0, 1, 'skip-group', ['validation']],
                ['ge-onekey', null, 'ge-onekey', 1, 1, 'all-keys', ['http']],
                ['ge-badkind', null, 'ge-badkind', 2, 1, 'skip-group', ['params']],
            ],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 多組鏈中每個試完之組各發一次, 皆位於下一組首個try之前(與cooled並存時殿後)', async function() {
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let evs = []
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'ge-m1', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad-1', 'sk-bad-2'] },
                { id: 'ge-m2', kind: 'claude', exe: fake.exe, extraArgs: ['--fake-sleep=9000'], timeoutMs: 500 }, //逾時 → cooled與skip-group
                { id: 'ge-m3', kind: 'claude', exe: fake.exe },
            ],
            store,
            cooldownMs: 300000,
            onEvent: (ev) => evs.push([ev.type, ev.keyId]),
        })
        let r = [t.ok, t.providerId, evs]
        let rr = [
            true,
            'ge-m3',
            [
                ['try', 'ge-m1#0'], ['next-key', 'ge-m1#0'], ['try', 'ge-m1#1'], ['next-key', 'ge-m1#1'], ['group-exhausted', 'ge-m1'],
                ['try', 'ge-m2'], ['cooled', 'ge-m2'], ['skip-group', 'ge-m2'], ['group-exhausted', 'ge-m2'],
                ['try', 'ge-m3'], ['ok', 'ge-m3'],
            ],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('group-exhausted: 並行呼叫共用onEvent與store且跨越一次成交時, 事件數恰等於試完之呼叫數', async function() {
        //以金鑰數與逐把失敗次數重建「整組全敗」時, 並行跨越成交會多計或少計(游標只在成交時推進, 各呼叫起點不同);
        //本事件由各呼叫自身之組迴圈發出, 不受並行交錯影響(對應安裝方報告之多計/少計情境)
        let stored = { cursors: {}, cooling: {} }
        let store = {
            get: () => stored,
            set: (s) => {
                stored = s
            }
        }
        let count = (evs) => evs.filter((x) => x === 'group-exhausted').length
        //情境一(多計): X與Y同時自游標0起跑, X首把立即成交(游標推進至1), Y兩把皆於成交之後401; 其後Z自新游標1起跑兩把皆敗
        let base1 = { id: 'ge-par1', kind: 'api-openai-compat', baseURL: svr.url }
        let evs1 = []
        let on1 = (ev) => evs1.push(ev.type)
        let [tx, ty] = await Promise.all([
            dispatchAiFallback('abc', { providers: [{ ...base1, model: 'echo', keys: ['sk-x-0', 'sk-x-1'] }], store, onEvent: on1 }),
            dispatchAiFallback('abc', { providers: [{ ...base1, model: 'slow-401', keys: ['sk-y-0', 'sk-y-1'] }], store, onEvent: on1 }),
        ])
        let tz = await dispatchAiFallback('abc', { providers: [{ ...base1, model: 'slow-401', keys: ['sk-z-0', 'sk-z-1'] }], store, onEvent: on1 })
        //情境二(少計): W首把立即401(成交之前), V首把成交, W次把延遲300ms後401(成交之後)
        let base2 = { id: 'ge-par2', kind: 'api-openai-compat', baseURL: svr.url }
        let evs2 = []
        let on2 = (ev) => evs2.push(ev.type)
        let [tw, tv] = await Promise.all([
            dispatchAiFallback('abc', { providers: [{ ...base2, model: 'slow-401', keys: ['sk-bad-w-0', 'sk-w-1'] }], store, onEvent: on2 }),
            dispatchAiFallback('abc', { providers: [{ ...base2, model: 'echo', keys: ['sk-v-0', 'sk-v-1'] }], store, onEvent: on2 }),
        ])
        let r = [
            [tx.ok, ty.ok, tz.ok],
            ty.tried.map((x) => x.keyId),
            tz.tried.map((x) => x.keyId),
            count(evs1),
            [tw.ok, tv.ok],
            tw.tried.map((x) => x.keyId),
            count(evs2),
        ]
        let rr = [
            [true, false, false],
            ['ge-par1#0', 'ge-par1#1'],
            ['ge-par1#1', 'ge-par1#0'],
            2, //Y與Z各一
            [false, true],
            ['ge-par2#0', 'ge-par2#1'],
            1, //W一
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('子進程未能啟動(存在但無法執行之執行檔、參數含空字元、命令列過長、入口缺失之npm shim[Windows])整組跳過, 不逐把空耗', async function() {
        //規格: README遞補分流表「子進程未能啟動」整組跳過(帳本R-SPAWN-2); npm shim入口缺失於wsemi>=1.9.17歸spawn(帳本R-USERFN-3), 1.9.16下為exec而逐把換金鑰
        let bad = createUnstartableExe('bad-fallback')
        try {
            let r = []
            let variants = [
                ['unstartable-exe', { exe: bad.exe }],
                ['nul-in-arg', { exe: fake.exe, extraArgs: ['--x=a\u0000b'] }],
                ['cmdline-too-long', { exe: fake.exe, extraArgs: ['x'.repeat(40000)] }],
            ]
            if (process.platform !== 'win32') {
                variants.pop() //命令列長度上限(ENAMETOOLONG)為Windows特有
            }
            if (bad.shimNoEntryExe !== '') {
                variants.push(['shim-no-entry', { exe: bad.shimNoEntryExe, maxRetries: 2, retryDelayMs: 1 }]) //npm shim解析為Windows特有
            }
            for (let [label, o] of variants) {
                let ge = []
                let t = await dispatchAiFallback('abc', {
                    providers: [
                        { id: `g-nostart-${label}`, kind: 'opencode', provider: 'opencode', keys: ['sk-s0', 'sk-s1', 'sk-s2'], ...o },
                        { id: 'g-start-ok', kind: 'claude', exe: fake.exe },
                    ],
                    onEvent: (ev) => {
                        if (ev.type === 'group-exhausted') {
                            ge.push([ev.by, ev.attempted, ev.errorTypes])
                        }
                    },
                })
                r.push([label, t.ok, t.providerId, t.tried.map((x) => [x.outcome, x.errorType || null]), ge])
            }
            let rr = variants.map(([label]) => [label, true, 'g-start-ok', [['skip-group', 'spawn'], ['ok', null]], [['skip-group', 1, ['spawn']]]])
            assert.strict.deepEqual(r, rr)
        }
        finally {
            bad.clean()
        }
    })

    it('參數或設定檢核失敗(errorType params, 如REST條目缺baseURL或model)整組跳過, 不逐把空耗', async function() {
        //規格: README遞補分流表「參數或設定檢核失敗」整組跳過(帳本R-SPAWN-2)
        let r = []
        for (let [label, o] of [['no-baseURL', { model: 'echo' }], ['no-model', { baseURL: svr.url }]]) {
            let t = await dispatchAiFallback('abc', {
                providers: [
                    { id: `g-params-${label}`, kind: 'api-openai-compat', keys: ['sk-p0', 'sk-p1', 'sk-p2'], ...o },
                    { id: 'g-params-next', kind: 'claude', exe: fake.exe },
                ],
            })
            r.push([label, t.ok, t.providerId, t.tried.map((x) => [x.outcome, x.errorType || null])])
        }
        let rr = [
            ['no-baseURL', true, 'g-params-next', [['skip-group', 'params'], ['ok', null]]],
            ['no-model', true, 'g-params-next', [['skip-group', 'params'], ['ok', null]]],
        ]
        assert.strict.deepEqual(r, rr)
    })

    it('金鑰相依之連線前失敗(errorType fetch, 如金鑰含換行致標頭非法)仍換組內下一把, 且錯誤訊息不夾帶金鑰', async function() {
        //規格: README遞補分流表「其餘換下一把」(金鑰層失敗)與行為變更紀錄1.0.48(送出前錯誤遮蔽標頭值; 帳本R-SPAWN-2、R-REDACT-1)
        let t = await dispatchAiFallback('abc', {
            providers: [{ id: 'g-fetch-key', kind: 'api-openai-compat', baseURL: svr.url, model: 'echo', keys: ['sk-bad\nX', 'sk-good'] }],
        })
        let r = [t.ok, t.keyIndex, t.tried.map((x) => [x.outcome, x.errorType || null]), t.tried[0].error.includes('sk-bad'), t.tried[0].error.includes('***')]
        let rr = [true, 1, [['next-key', 'fetch'], ['ok', null]], false, true]
        assert.strict.deepEqual(r, rr)
    })

    it('子進程未能啟動時dispatchAiFallback不reject, 單組失敗之最終結果帶errorType spawn', async function() {
        //規格: README「All functions never reject」與errorType表之spawn列(帳本R-SPAWN-1、R-SPAWN-2)
        let bad = createUnstartableExe('bad-fallback-final')
        try {
            let t = await dispatchAiFallback('abc', {
                providers: [{ id: 'g-only-nostart', kind: 'claude', exe: bad.exe }],
            })
            let r = [t.ok, t.errorType, t.code, t.tried.map((x) => x.outcome)]
            let rr = [false, 'spawn', null, ['skip-group']]
            assert.strict.deepEqual(r, rr)
        }
        finally {
            bad.clean()
        }
    })

    it('opencode條目之config不可序列化時整組跳過(params), 不reject', async function() {
        //規格: README遞補分流表「參數或設定檢核失敗」(含opencode之config不可序列化; 帳本R-NOREJECT-1、R-SPAWN-2)
        let t = await dispatchAiFallback('abc', {
            providers: [
                { id: 'g-badcfg', kind: 'opencode', exe: fake.exe, provider: 'opencode', keys: ['sk-c0', 'sk-c1'], config: { x: 10n } },
                { id: 'g-cfg-next', kind: 'claude', exe: fake.exe },
            ],
        })
        let r = [t.ok, t.providerId, t.tried.map((x) => [x.outcome, x.errorType || null])]
        let rr = [true, 'g-cfg-next', [['skip-group', 'params'], ['ok', null]]]
        assert.strict.deepEqual(r, rr)
    })

})
