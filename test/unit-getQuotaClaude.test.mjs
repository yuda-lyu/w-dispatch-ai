import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import fakeServerForQuotaTest from './tools/fakeServerForQuotaTest.mjs'

netGuard()


//產物落test/tmp/(同fakeCliForTest慣例), 測試結束清除
let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'tmp', 'quota-claude')


//建立一組假Claude設定目錄(憑證檔+帳號檔), 回傳目錄路徑
let mkConfigDir = (name, cred, conf) => {
    let fd = path.join(FD, name)
    fs.mkdirSync(fd, { recursive: true })
    if (cred !== null) {
        fs.writeFileSync(path.join(fd, '.credentials.json'), JSON.stringify(cred), 'utf8')
    }
    if (conf !== null) {
        fs.writeFileSync(path.join(fd, '.claude.json'), JSON.stringify(conf), 'utf8')
    }
    return fd
}


describe('getQuotaClaude', function() {

    let svr = null
    let base = null

    before(async function() {
        svr = await fakeServerForQuotaTest()
        fs.mkdirSync(FD, { recursive: true })
        //env注入空物件: 隔離本機之CLAUDE_CONFIG_DIR/CLAUDE_CODE_OAUTH_TOKEN/ANTHROPIC_API_KEY
        base = { env: {}, usageUrl: svr.usageUrlClaude, profileUrl: svr.profileUrlClaude, timeoutMs: 5000 }
    })

    after(async function() {
        if (svr) {
            await svr.close()
        }
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch (e) {}
    })

    it('成功: 優先取limits[](含模型別週限額), plan/planTier取自憑證檔, email取自帳號檔', async function() {
        let configDir = mkConfigDir('ok',
            { claudeAiOauth: { accessToken: 'tok-ok', subscriptionType: 'max', rateLimitTier: 'default_claude_max_20x', expiresAt: 4102444800000 } },
            { oauthAccount: { emailAddress: 'claude-user@example.com' } },
        )
        let r = await getQuotaClaude('', { ...base, configDir })
        let rr = [
            r.ok, r.matched, r.provider, r.email, r.plan, r.planTier, r.source,
            r.windows.map((w) => `${w.key}|${w.label}|${w.usedPercent}|${w.active}|${w.severity}`),
            r.raw.configDir === configDir,
            r.credits.spendCurrency,
        ]
        assert.strict.deepEqual(rr, [
            true, null, 'claude', 'claude-user@example.com', 'max', 'default_claude_max_20x', 'anthropic-oauth-usage-api',
            ['session|5小時|3|false|normal', 'weekly_all|7天|13|false|normal', 'weekly_scoped|7天(Fable)|15|true|normal'],
            true,
            'USD',
        ])
    })

    it('帳號比對: 相符ok為true; 不符ok為false且matched為false但額度仍回傳', async function() {
        let configDir = mkConfigDir('match',
            { claudeAiOauth: { accessToken: 'tok-ok' } },
            { oauthAccount: { emailAddress: 'Claude-User@Example.com' } },
        )
        let r1 = await getQuotaClaude('claude-user@example.com', { ...base, configDir })
        let r2 = await getQuotaClaude('other@example.com', { ...base, configDir })
        let rr = [[r1.ok, r1.matched], [r2.ok, r2.matched, r2.errorType, r2.windows.length]]
        assert.strict.deepEqual(rr, [[true, true], [false, false, 'account', 3]])
    })

    it('無limits[]時回退頂層舊欄位(含模型別), 標籤由秒數推導', async function() {
        let configDir = mkConfigDir('legacy', { claudeAiOauth: { accessToken: 'tok-legacy' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        let rr = r.windows.map((w) => `${w.key}|${w.label}|${w.usedPercent}|${w.scope}`)
        assert.strict.deepEqual(rr, ['five_hour|5小時|42|', 'seven_day|7天|7|', 'seven_day_sonnet|7天(Sonnet)|1|Sonnet'])
    })

    it('憑證不存在→notfound(訊息含檔案路徑與指引); 非訂閱模式環境變數→unsupported', async function() {
        let configDir = mkConfigDir('nocred', null, null)
        let r1 = await getQuotaClaude('', { ...base, configDir })
        let r2 = await getQuotaClaude('', { ...base, configDir, env: { ANTHROPIC_API_KEY: 'sk-ant-xxx' } })
        let rr = [
            [r1.ok, r1.errorType, r1.error.includes('.credentials.json'), r1.error.includes('claude auth login')],
            [r2.ok, r2.errorType, r2.error.includes('ANTHROPIC_API_KEY')],
        ]
        assert.strict.deepEqual(rr, [[false, 'notfound', true, true], [false, 'unsupported', true]])
    })

    it('權杖被拒(401)→auth, 訊息附本機到期時刻與「執行一次claude自行刷新、不需重新登入」指引', async function() {
        let configDir = mkConfigDir('expired', { claudeAiOauth: { accessToken: 'tok-401', expiresAt: 946684800000 } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        //錯誤訊息不得外洩權杖明文(redact於fetchQuotaJson層施作)
        let rr = [r.ok, r.errorType, /local recorded expiry: 2000-01-01/.test(r.error), /re-login is not needed/.test(r.error), /tok-401/.test(r.error)]
        assert.strict.deepEqual(rr, [false, 'auth', true, true, false])
    })

    it('環境變數CLAUDE_CODE_OAUTH_TOKEN不作為權杖來源(setup-token缺user:profile scope, 2026-09-05實測403): 有憑證檔即用憑證檔; 無憑證檔時notfound並說明該變數被忽略之原因', async function() {
        let configDir = mkConfigDir('envtok', { claudeAiOauth: { accessToken: 'tok-ok', subscriptionType: 'max' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let configDir2 = mkConfigDir('envtok-nocred', null, null)
        //環境變數給一枚會被端點拒絕的權杖, 若被誤用為來源便會401而非ok
        let r1 = await getQuotaClaude('', { ...base, configDir, env: { CLAUDE_CODE_OAUTH_TOKEN: 'tok-401' } })
        let r2 = await getQuotaClaude('', { ...base, configDir: configDir2, env: { CLAUDE_CODE_OAUTH_TOKEN: 'tok-ok' } })
        let r3 = await getQuotaClaude('', { ...base, configDir: configDir2 })
        let rr = [
            [r1.ok, r1.email, r1.plan],
            [r2.ok, r2.errorType, /CLAUDE_CODE_OAUTH_TOKEN is set but is ignored/.test(r2.error), /user:profile/.test(r2.error)],
            [r3.ok, r3.errorType, /CLAUDE_CODE_OAUTH_TOKEN/.test(r3.error)],
        ]
        assert.strict.deepEqual(rr, [[true, 'a@b.c', 'max'], [false, 'notfound', true, true], [false, 'notfound', false]])
    })

    it('帳號檔無email時改打profile端點取得(profileFallback), 關閉則email為空', async function() {
        let configDir = mkConfigDir('noemail', { claudeAiOauth: { accessToken: 'tok-ok' } }, {})
        let r1 = await getQuotaClaude('', { ...base, configDir })
        let r2 = await getQuotaClaude('', { ...base, configDir, profileFallback: false })
        let rr = [[r1.ok, r1.email], [r2.ok, r2.email]]
        assert.strict.deepEqual(rr, [[true, 'profile-user@example.com'], [true, '']])
    })

    it('403之oauth_not_allowed_for_organization附組織限制說明', async function() {
        let configDir = mkConfigDir('org', { claudeAiOauth: { accessToken: 'tok-403-org' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        let rr = [r.ok, r.errorType, /organization disallows OAuth usage queries/.test(r.error)]
        assert.strict.deepEqual(rr, [false, 'forbidden', true])
    })


    //── 精確百分比(排程第1144項(a); 帳本R-QUOTAPREC-1): limits[].percent與頂層utilization為「無條件進位」之整數(實測percent 74對percent_precise 73.4),
    //   usedPercent改取percent_precise／utilization_precise(僅限有限之number, 其餘退回整數欄位); 頂層窗口另帶severity與lockedReason, limits[]窗口之lockedReason恆為空字串 ──
    let runFx = async (name) => {
        let configDir = mkConfigDir(`fx-${name.replace(/[^a-z0-9]/gi, '_')}`, { claudeAiOauth: { accessToken: `tok-fx:${name}` } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        return getQuotaClaude('', { ...base, configDir })
    }
    //sum, 每窗一列: key|usedPercent|remainingPercent|severity|lockedReason型別與值(以型別區分''與undefined)
    let sum = (r) => r.windows.map((w) => `${w.key}|${w.usedPercent}|${w.remainingPercent}|${w.severity}|${typeof w.lockedReason}:${w.lockedReason}`)

    it('精確百分比(limits[]): percent_precise為有限數值即取之(percent為無條件進位之整數), remainingPercent由精確值推得', async function() {
        let r = await runFx('lim-both')
        //percent 74(進位)對percent_precise 73.4: 取73.4; 剩餘100−73.4＝26.6
        assert.strict.deepEqual([r.ok, sum(r)], [true, ['weekly_all|73.4|26.6|normal|string:']])
    })

    it('精確百分比(limits[]): 精確值缺漏、為字串、為NaN字串、為null、為Infinity(JSON之1e999)時退回整數欄位; 精確值為0取0(不退回整數); 只有精確值亦可用', async function() {
        let names = ['lim-int', 'lim-str', 'lim-nanstr', 'lim-null', 'lim-inf', 'lim-onlyprecise', 'lim-zero']
        let got = {}
        for (let n of names) {
            let r = await runFx(n)
            got[n] = [r.ok, r.windows.map((w) => w.usedPercent)]
        }
        assert.strict.deepEqual(got, {
            'lim-int': [true, [74]],
            'lim-str': [true, [74]], //'73.4'為字串, 不採
            'lim-nanstr': [true, [74]],
            'lim-null': [true, [74]],
            'lim-inf': [true, [74]], //Infinity非有限, 不採
            'lim-onlyprecise': [true, [73.4]],
            'lim-zero': [true, [0]], //0為有效精確值, 不得因falsy退回整數1
        })
    })

    it('精確百分比(limits[]): 同一回應內各項各自取捨; limits[]之lockedReason恆為空字串(端點無此欄, 項目即使帶locked_reason亦不讀)', async function() {
        let r1 = await runFx('lim-mixed')
        let r2 = await runFx('lim-locked')
        assert.strict.deepEqual([sum(r1), sum(r2)], [
            [
                'session|7.2|92.8|normal|string:',
                'weekly_all|74|26|normal|string:',
                'weekly_scoped|16|84|normal|string:', //percent_precise為'x'字串, 退回整數16
            ],
            ['weekly_all|73.4|26.6|normal|string:'],
        ])
    })

    it('精確百分比(頂層舊欄位): utilization_precise為有限數值即取之, 並帶severity(有給即用)與lockedReason(locked_reason為字串才取)', async function() {
        let r = await runFx('top-both')
        assert.strict.deepEqual([r.ok, sum(r)], [true, [
            'five_hour|7.2|92.8|normal|string:',
            'seven_day|73.4|26.6|warning|string:weekly_cap', //severity取自該欄(未給時才由usedPercent推導), lockedReason取自locked_reason
            'seven_day_sonnet|1.1|98.9|normal|string:',
        ]])
    })

    it('精確百分比(頂層舊欄位): 精確值缺漏、為字串、為NaN字串、為null、為Infinity時退回utilization; 精確值為0取0; 只有精確值亦可用', async function() {
        let names = ['top-int', 'top-str', 'top-nanstr', 'top-null', 'top-inf', 'top-onlyprecise', 'top-zero']
        let got = {}
        for (let n of names) {
            let r = await runFx(n)
            got[n] = [r.ok, r.windows.map((w) => `${w.key}|${w.usedPercent}`)]
        }
        assert.strict.deepEqual(got, {
            'top-int': [true, ['seven_day|74']],
            'top-str': [true, ['seven_day|74']],
            'top-nanstr': [true, ['seven_day|74']],
            'top-null': [true, ['seven_day|74']],
            'top-inf': [true, ['seven_day|74']],
            'top-onlyprecise': [true, ['seven_day|73.4']],
            'top-zero': [true, ['seven_day|0']],
        })
    })

    it('頂層舊欄位之lockedReason: locked_reason非字串(數字、null、物件)或空字串或未給取空字串, 字串才取', async function() {
        let r = await runFx('top-locked-types')
        assert.strict.deepEqual(r.windows.map((w) => `${w.key}|${typeof w.lockedReason}:${w.lockedReason}`), [
            'five_hour|string:', //123
            'seven_day|string:', //null
            'seven_day_opus|string:', //{}
            'seven_day_sonnet|string:', //''
            'seven_day_cowork|string:cap',
            'seven_day_oauth_apps|string:', //未給
        ])
    })

    it('頂層舊欄位之severity: 有給之字串即用, 非字串或未給由usedPercent推導; 精確值99.6(進位為100)不再被推導為exhausted(百分比到100不等於伺服器已拒絕)', async function() {
        let r = await runFx('top-severity')
        assert.strict.deepEqual(sum(r), [
            'five_hour|99.6|0.4|normal|string:', //未給severity: 99.6<100故normal(修前取整數100而推導為exhausted)
            'seven_day|100|0|critical|string:', //有給即用, 不因usedPercent為100而改寫
            'seven_day_opus|3.5|96.5|normal|string:', //severity為數字5(非字串): 由usedPercent推導
        ])
    })

    it('精確百分比不改變既有fixture之行為: 僅有整數欄位之回應(實測前之形狀)usedPercent仍為整數, 窗口另帶lockedReason(空字串)', async function() {
        let configDir = mkConfigDir('fx-legacy', { claudeAiOauth: { accessToken: 'tok-legacy' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        assert.strict.deepEqual(r.windows.map((w) => `${w.key}|${w.usedPercent}|${typeof w.lockedReason}:${w.lockedReason}`), ['five_hour|42|string:', 'seven_day|7|string:', 'seven_day_sonnet|1|string:'])
    })


    //── mutcheck補案(2026-12-13 dai1139c): 本輪改寫fromLimitItem／fromTopField時被觸及之各欄傳遞與缺漏預設。這些行為修前即存在(修前亦綠), 補案釘住「傳遞」而非新行為;
    //   既有案只斷言key、label、usedPercent、active、severity(severity之fixture值恰等於推導值), 未斷言resetAt、scope、windowSeconds, 亦無「欄位缺漏」之案 ──
    //fields, 每窗一列: key|windowSeconds|resetAt|scope|active|severity
    let fields = (r) => r.windows.map((w) => `${w.key}|${w.windowSeconds}|${w.resetAt}|${w.scope}|${w.active}|${w.severity}`)

    it('窗口欄位逐一傳遞(limits[]): key取kind、windowSeconds由group推得、resetAt轉ISO字串、scope取模型別、active取is_active(各窗口之值相異)', async function() {
        let configDir = mkConfigDir('fields-lim', { claudeAiOauth: { accessToken: 'tok-ok' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        assert.strict.deepEqual(fields(r), [
            'session|18000|2099-01-01T05:00:00.000Z||false|normal',
            'weekly_all|604800|2099-01-03T00:00:00.000Z||false|normal',
            'weekly_scoped|604800|2099-01-03T00:00:00.000Z|Fable|true|normal',
        ])
    })

    it('窗口欄位逐一傳遞(頂層舊欄位): key取欄位名、windowSeconds與scope取自對照表、resetAt轉ISO字串(各窗口之值相異)', async function() {
        let configDir = mkConfigDir('fields-top', { claudeAiOauth: { accessToken: 'tok-legacy' } }, { oauthAccount: { emailAddress: 'a@b.c' } })
        let r = await getQuotaClaude('', { ...base, configDir })
        assert.strict.deepEqual(fields(r), [
            'five_hour|18000|2099-01-01T05:00:00.000Z||false|normal',
            'seven_day|604800|2099-01-03T00:00:00.000Z||false|normal',
            'seven_day_sonnet|604800|2099-01-03T00:00:00.000Z|Sonnet|false|normal',
        ])
    })

    it('limits[]之severity有給之字串即用, 不由usedPercent推導: percent 50(推導為normal)而severity為warning時取warning', async function() {
        let r = await runFx('lim-severity')
        assert.strict.deepEqual(fields(r), ['weekly_all|604800|2099-01-03T00:00:00.000Z||false|warning'])
    })

    it('缺漏欄位之預設: limits[]項目只有percent時key、resetAt、scope為空字串, windowSeconds為null, active為false, severity由usedPercent推導; 頂層舊欄位只有utilization時resetAt與scope為空字串', async function() {
        let r1 = await runFx('lim-bare')
        let r2 = await runFx('top-bare')
        assert.strict.deepEqual([fields(r1), fields(r2)], [
            ['|null|||false|normal'],
            ['seven_day|604800|||false|normal'],
        ])
    })

})
