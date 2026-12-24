import netGuard from './tools/netGuardForTest.mjs'
import path from 'path'
import { fileURLToPath } from 'url'
import assert from 'assert'
import getQuotaClaude from '../src/quota/getQuotaClaude.mjs'
import getQuotaCodex from '../src/quota/getQuotaCodex.mjs'
import getQuotaAntigravity from '../src/quota/getQuotaAntigravity.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-quotaParamsShape.test.mjs — 三家額度讀者因設定無效而拒收時, 回傳仍為完整之統一結構(2026-12-23 da1472; 帳本R-TARGETOPT-1)
//
// 規格(各讀者JSDoc之@returns): 「不會reject, 一律以結果物件之ok與error欄位回報成敗」, 結果物件之欄位於拒收時亦齊:
//   provider為該家名稱、source為來源介面(codex尚未決定走哪條, 為'params')、指定之帳號未比對到即matched為false、durationMs為實際耗時。
// 時鐘以遞增之Date.now替身, 令耗時必大於0而可斷言。不連網、不起子行程(拒收先於查詢)。


let FD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tmp', 'quota-params-shape') //不建立: 拒收先於讀檔


//以每次加7毫秒之時鐘執行
let ticking = async (fun) => {
    let org = Date.now
    let t = org()
    Date.now = () => (t += 7)
    try {
        return await fun()
    }
    finally {
        Date.now = org
    }
}


describe('unit-quotaParamsShape', function() {
    cliGuard()

    let rows = [
        ['claude', getQuotaClaude, 'anthropic-oauth-usage-api', { homeDir: FD, configDir: FD, env: {} }, {
            homeDir: 'must be a non-empty string',
            configDir: 'must be a non-empty string',
            usageUrl: 'must be a non-empty string',
            profileUrl: 'must be a non-empty string',
            profileFallback: 'must be a boolean',
            useProfile: 'must be a boolean',
        }],
        ['codex', getQuotaCodex, 'params', { homeDir: FD, codexHome: FD, env: {} }, {
            exe: 'must be a non-empty string',
            homeDir: 'must be a non-empty string',
            codexHome: 'must be a non-empty string',
            usageUrl: 'must be a non-empty string',
            useAppServer: 'must be a boolean',
            fallbackHttp: 'must be a boolean',
        }],
        ['antigravity', getQuotaAntigravity, 'agy-print-usage', {}, {
            exe: 'must be a non-empty string',
        }],
    ]
    for (let [provider, fn, source, base, keys] of rows) {
        let shape = (o) => ({ ok: false, provider, email: '', matched: null, plan: '', planTier: '', source, windows: [], credits: null, raw: null, errorType: 'params', ...o })

        it(`${provider}: email給了而非字串 → 欄位齊全, 不比對(matched為null), 耗時大於0`, async function() {
            let { durationMs, ...r } = await ticking(() => fn({ homeDir: FD }, base))
            assert.strict.deepEqual(r, shape({ error: 'invalid email: must be a string' }))
            assert.strict.equal(durationMs > 0, true)
        })

        it(`${provider}: 各鍵給了而無效(123) → 欄位齊全, 指定之帳號視為不符(matched為false), 耗時大於0`, async function() {
            let got = []
            let want = []
            for (let [k, must] of Object.entries(keys)) {
                let { durationMs, ...r } = await ticking(() => fn('who@example.com', { ...base, [k]: 123 }))
                got.push([r, durationMs > 0])
                want.push([shape({ matched: false, error: `invalid opt.${k}: ${must}` }), true])
            }
            assert.strict.deepEqual(got, want)
        })
    }
})
