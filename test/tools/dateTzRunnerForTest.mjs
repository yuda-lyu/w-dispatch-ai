//unit-dateByWsemi之子行程: 主機時區由父行程以env.TZ指定; 以固定之「現在」替換全域Date後執行被測函數, 結果以一行JSON輸出
//用法: node test/tools/dateTzRunnerForTest.mjs <JSON規格>; 規格為{ jobs: [{ kind, nowMs, ... }] }
//  kind 'usage'        : createUsageCounter未給getDate(預設日期), bump一次後回{ today, fileKeys }
//  kind 'usageBadDate' : 同上但注入之getDate回傳不可用之值(退用預設日期)
//  (usage／usageBadDate給nowMs2者: 同一計數器於時鐘改為nowMs2後再bump一次)
//  kind 'limit'        : claudeLimitUntilOf(text, nowMs)
import fs from 'fs'


let RealDate = Date
let fixedMs = 0
globalThis.Date = class FakeDate extends RealDate {
    constructor(...args) {
        if (args.length === 0) {
            super(fixedMs)
        }
        else {
            super(...args)
        }
    }

    static now() {
        return fixedMs
    }
}


let { default: createUsageCounter } = await import('../../src/wkf/createUsageCounter.mjs')
let { default: claudeLimitUntilOf } = await import('../../src/claudeLimitUntil.mjs')


let spec = JSON.parse(process.argv[2])
let out = spec.jobs.map((job) => {
    fixedMs = job.nowMs
    let offset = new RealDate(job.nowMs).getTimezoneOffset()
    if (job.kind === 'limit') {
        return { offset, value: claudeLimitUntilOf(job.text, job.nowMs) }
    }
    let opt = { file: job.file }
    if (job.kind === 'usageBadDate') {
        opt.getDate = () => ({})
    }
    let usage = createUsageCounter(opt)
    usage.bump('k')
    if (job.nowMs2 !== undefined) {
        fixedMs = job.nowMs2
        usage.bump('k')
    }
    let today = usage.today()
    return { offset, value: { today, fileKeys: Object.keys(JSON.parse(fs.readFileSync(job.file, 'utf8'))) } }
})
//skipDay: 本機2011-12-30是否被整日跳過(Pacific/Apia為31, 其餘為30), 供父行程驗證時區確已生效
process.stdout.write(JSON.stringify({ skipDay: new RealDate(2011, 11, 30, 12).getDate(), jobs: out }))
