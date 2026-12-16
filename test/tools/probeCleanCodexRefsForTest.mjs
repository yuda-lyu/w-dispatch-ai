import { register } from 'node:module'


// probeCleanCodexRefsForTest.mjs — 子行程探針: 在「wsemi execCli被換成記錄替身」之下呼叫listCodexRefs、removeNewCodexRefs,
// 記錄各次交給execCli之exe、args、timeoutMs、maxBuffer、failOnTruncated與stdin(2026-12-15 da1221 DA4)
//
// 與probeTimeoutSitesForTest.mjs同法: 以module.register掛resolve hook後才動態import src; 替身不spawn任何子進程, 不連網。
// 結果以單行JSON印到stdout: { 情境名: { result, calls } }, 由單元測試(unit-wsemiReuseDa之T4)解析斷言; 本檔不斷言。


register('./recordExecCliHooksForTest.mjs', import.meta.url)

let { listCodexRefs, removeNewCodexRefs } = await import('../../src/cleanCodexRefs.mjs')
let state = globalThis.__recordExecCli


//run, 逐情境執行: reply(exe, args, opt)決定替身對每次呼叫之回覆(undefined代表走替身預設)
async function run(reply, fn) {
    state.calls.length = 0
    state.reply = reply
    let result = await fn()
    state.reply = undefined
    return { result, calls: state.calls.map((x) => ({ ...x })) }
}

let out = {}

//列舉: 回兩個ref
out.list = await run(
    () => ({ ok: true, stdout: 'refs/codex/a\nrefs/codex/b\n' }),
    async () => {
        let l = await listCodexRefs(process.cwd())
        return { ok: l.ok, refs: [...l.refs].sort() }
    }
)

//刪除: 基準只含b; 批次交易成功
out.removeBatch = await run(
    (exe, args) => (args[0] === 'for-each-ref' ? { ok: true, stdout: 'refs/codex/a\nrefs/codex/b\n' } : { ok: true, stdout: '' }),
    async () => removeNewCodexRefs(process.cwd(), new Set(['refs/codex/b']))
)

//刪除: 批次交易失敗, 退回逐一
out.removeEach = await run(
    (exe, args) => {
        if (args[0] === 'for-each-ref') {
            return { ok: true, stdout: 'refs/codex/a\nrefs/codex/b\n' }
        }
        if (args[1] === '--stdin') {
            return { ok: false, stdout: '' }
        }
        return { ok: true, stdout: '' }
    },
    async () => removeNewCodexRefs(process.cwd(), new Set())
)

//替身回ok為false(模擬逾時、輸出截斷等失敗): 列舉回ok為false、不誤把空集合當基準
out.listFail = await run(
    () => ({ ok: false, stdout: 'refs/codex/partial\n' }),
    async () => {
        let l = await listCodexRefs(process.cwd())
        return { ok: l.ok, refs: [...l.refs] }
    }
)

//替身拋錯(wsemi execCli本不throw, 此為防禦之退路; mutcheck補案): 列舉回ok為false、刪除回removed 0, 皆不拋錯
out.throws = await run(
    () => {
        throw new Error('boom')
    },
    async () => {
        let l = await listCodexRefs(process.cwd())
        let r = await removeNewCodexRefs(process.cwd(), new Set())
        return { list: { ok: l.ok, refs: [...l.refs] }, remove: r }
    }
)

console.log(JSON.stringify(out))
