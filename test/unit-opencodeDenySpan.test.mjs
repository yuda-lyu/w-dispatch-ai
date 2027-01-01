import netGuard from './tools/netGuardForTest.mjs'
import assert from 'assert/strict'
import dispatchOpencode from '../src/dispatchOpencode.mjs'
import dispatchAiFallback from '../src/dispatchAiFallback.mjs'
import { parseDenyLine, createDenyWatch, SPAN_LINES_MAX, SPAN_CHARS_MAX } from '../src/opencodeDeny.mjs'
import createPlayCli from './tools/fakePlayCliForTest.mjs'
import cliGuard from './tools/cliGuardForTest.mjs'

netGuard()


// unit-opencodeDenySpan.test.mjs — opencode被拒簽章跨多行之判讀(回饋 #188; 帳本R-OCDENY-3)
//
// 規格來源: 使用端回報#188——opencode把被拒之樣式原樣印出, shell指令含換行者簽章之起首與結尾落在不同行, 逐行判讀認不出而回validation。
//   P1 起首行符合而該行沒有結尾者, 續併其後各行至結尾出現; 樣式以換行連接(CRLF之\r去除)。
//   P2 判讀與區塊切法無關(切在任一位元組, 含多位元組字元中間)。
//   P3 併接中出現另一則完整簽章或另一個起首者, 不漏掉其後之正常簽章。
//   P4 行數與總字元數設上限, 逾限放棄併接並由下一行重新判讀。
//   P5 與單行判讀同樣嚴格: 起首與結尾之字樣皆須出現才判; 未見結尾而行程結束者不判; 有事件流者只信事件流。


let HEAD = 'permission requested: bash ('
let TAIL = '); auto-rejecting'
let EXTERNAL = 'permission requested: external_directory (C:/outside/*); auto-rejecting'
let EXTERNAL_HIT = { category: 'external_directory', pattern: 'C:/outside/*' }

//cmdOf, n行之shell指令, 各行相異並含中文與括號
let cmdOf = (n) => Array.from({ length: n }, (v, i) => `echo "第${i + 1}行" (a${i + 1}) && node s${i + 1}.mjs`).join('\n')

//hitOf, 以所給各段餵入新監看器後取第一個簽章
let hitOf = (...parts) => {
    let w = createDenyWatch()
    for (let s of parts) {
        w.push(s)
    }
    return w.hit()
}

//decodeParts, 把位元組以指定切點切開, 逐段以同一串流解碼器轉字串(同execCli對子行程輸出之解碼)
let decodeParts = (buf, cuts) => {
    let td = new TextDecoder()
    let r = []
    let from = 0
    for (let to of [...cuts, buf.length]) {
        r.push(td.decode(buf.subarray(from, to), { stream: true }))
        from = to
    }
    return r
}


describe('opencode被拒簽章跨多行(回饋 #188)', function() {

    cliGuard()

    this.timeout(60000)

    describe('createDenyWatch', function() {

        it('P1 指令含1、3、20行: 皆判為被拒, 樣式為完整指令', function() {
            for (let n of [1, 3, 20]) {
                let hit = hitOf(`! ${HEAD}${cmdOf(n)}${TAIL}\n`)
                assert.deepEqual(hit, { category: 'bash', pattern: cmdOf(n) }, `${n}行`)
            }
        })

        it('P1 CRLF輸出: 樣式之換行一律為\\n', function() {
            let hit = hitOf(`before\r\n${HEAD}${cmdOf(3).replaceAll('\n', '\r\n')}${TAIL}\r\nafter\r\n`)
            assert.deepEqual(hit, { category: 'bash', pattern: cmdOf(3) })
        })

        it('P1 行首與結尾夾有終端控制碼、結尾獨立一行、指令內含空行: 照判', function() {
            assert.deepEqual(hitOf(`\x1b[93m\x1b[1m!\x1b[0m ${HEAD}node a.mjs\n\n\x1b[2Knode b.mjs\n\x1b[0m) ; auto-rejecting\n`), { category: 'bash', pattern: 'node a.mjs\n\nnode b.mjs' })
        })

        it('P1 單行簽章之樣式含\\r或U+2028(終端不換行而.不收之字元): 照判', function() {
            assert.deepEqual(parseDenyLine(`${HEAD}a\rb${TAIL}`), { category: 'bash', pattern: 'a\rb' })
            assert.deepEqual(parseDenyLine(`${HEAD}a\u2028b${TAIL}`), { category: 'bash', pattern: 'a\u2028b' })
        })

        it('P2 切在任一位元組(含中文字元中間)與逐位元組到達: 結果皆同', function() {
            let want = { category: 'bash', pattern: cmdOf(3) }
            for (let eol of ['\n', '\r\n']) {
                let buf = Buffer.from(`x${eol}${HEAD}${cmdOf(3).replaceAll('\n', eol)}${TAIL}${eol}`)
                for (let i = 1; i < buf.length; i++) {
                    assert.deepEqual(hitOf(...decodeParts(buf, [i])), want, `切點${i}`)
                }
                assert.deepEqual(hitOf(...decodeParts(buf, Array.from({ length: buf.length - 1 }, (v, i) => i + 1))), want)
            }
        })

        it('P2 結尾行尚未換行即取結果: 照判; 取結果不影響其後之判讀', function() {
            assert.deepEqual(hitOf(EXTERNAL), EXTERNAL_HIT)
            assert.deepEqual(hitOf(`${HEAD}a\nb${TAIL}`), { category: 'bash', pattern: 'a\nb' })
            let w = createDenyWatch()
            w.push(`${HEAD}a\nb`)
            assert.equal(w.hit(), null)
            assert.equal(w.hit(), null)
            w.push(`c${TAIL}\n`)
            assert.deepEqual(w.hit(), { category: 'bash', pattern: 'a\nbc' })
        })

        it('P3 併接途中出現另一則完整簽章: 採用該則, 不把它併進前一則之樣式', function() {
            assert.deepEqual(hitOf(`${HEAD}a\nb\n${EXTERNAL}\nc${TAIL}\n`), EXTERNAL_HIT)
        })

        it('P3 併接途中出現另一個起首: 改由該行起併接', function() {
            assert.deepEqual(hitOf(`${HEAD}cut\npermission requested: webfetch (https://a\nb${TAIL}\n`), { category: 'webfetch', pattern: 'https://a\nb' })
        })

        it('P3 跨多行之簽章之後仍認得doom_loop(兩者分別記錄)', function() {
            let w = createDenyWatch()
            w.push(`${HEAD}a\nb${TAIL}\npermission requested: doom_loop (bash); auto-rejecting\n`)
            assert.deepEqual([w.hit(), w.doom()], [{ category: 'bash', pattern: 'a\nb' }, { category: 'doom_loop', pattern: 'bash' }])
        })

        it('P4 上限值: 2000行、131072字元(帳本R-OCDENY-3)', function() {
            assert.deepEqual([SPAN_LINES_MAX, SPAN_CHARS_MAX], [2000, 131072])
        })

        it('P4 起首行長度: 恰4000字元者照判, 多1字元即不當成起首', function() {
            let of = (n) => `${HEAD.padEnd(n, 'x')}\nb${TAIL}\n`
            assert.deepEqual([hitOf(of(4000))?.pattern, hitOf(of(4001))], [`${'x'.repeat(4000 - HEAD.length)}\nb`, null])
        })

        it('P4 行數上限: 恰為上限者照判; 逾限者放棄, 其後之正常簽章照判', function() {
            let ofLines = (n) => Array.from({ length: n }, (v, i) => `c${i}`).join('\n')
            assert.deepEqual(hitOf(`${HEAD}${ofLines(SPAN_LINES_MAX)}${TAIL}\n`), { category: 'bash', pattern: ofLines(SPAN_LINES_MAX) })
            assert.equal(hitOf(`${HEAD}${ofLines(SPAN_LINES_MAX + 1)}${TAIL}\n`), null)
            assert.deepEqual(hitOf(`${HEAD}${ofLines(SPAN_LINES_MAX + 1)}\n${EXTERNAL}\n`), EXTERNAL_HIT)
        })

        it('P4 總字元數上限: 恰為上限者照判; 逾限者放棄, 其後之正常簽章照判(整段一次到達、逐行到達皆同)', function() {
            let ofChars = (n) => `${HEAD}a\n${'x'.repeat(n - HEAD.length - 1 - TAIL.length)}${TAIL}`
            assert.equal(hitOf(`${ofChars(SPAN_CHARS_MAX)}\n`)?.category, 'bash')
            assert.equal(hitOf(`${ofChars(SPAN_CHARS_MAX + 1)}\n`), null)
            let rows = Array.from({ length: 100 }, () => 'y'.repeat(3000))
            let whole = `${HEAD}a\n${rows.join('\n')}\n${EXTERNAL}\n`
            assert.deepEqual(hitOf(whole), EXTERNAL_HIT)
            assert.deepEqual(hitOf(...whole.split(/(?<=\n)/)), EXTERNAL_HIT)
        })

        it('P4 併接中之一行持續不換行: 逾上限即放棄, 換行後之正常簽章照判', function() {
            let w = createDenyWatch()
            w.push(`${HEAD}a\n`)
            for (let i = 0; i < 50; i++) {
                w.push('z'.repeat(4096))
            }
            w.push(`${TAIL}\n${EXTERNAL}\n`)
            assert.deepEqual(w.hit(), EXTERNAL_HIT)
        })

        it('P4 未在併接中而持續不換行之長行: 只留尾端4000字元判讀(同修前)', function() {
            assert.deepEqual([hitOf(`${'x'.repeat(5000)}${EXTERNAL}`), hitOf(`${EXTERNAL}${'x'.repeat(5000)}`)], [EXTERNAL_HIT, null])
        })

        it('P4 併接中而未逾上限之長行(超過單行上限4000字元): 樣式完整', function() {
            let long = 'w'.repeat(9000)
            assert.deepEqual(hitOf(`${HEAD}a\n${long.slice(0, 5000)}`, `${long.slice(5000)}${TAIL}\n`), { category: 'bash', pattern: `a\n${long}` })
        })

        it('P5 未見結尾即結束、只有結尾、起首不完整、結尾字樣不完整: 皆不判', function() {
            assert.equal(hitOf(`${HEAD}a\nb\nc\n`), null)
            assert.equal(hitOf(`a\nb${TAIL}\n`), null)
            assert.equal(hitOf(`permission requested (a\nb${TAIL}\n`), null)
            assert.equal(hitOf(`${HEAD}a\nb); auto-reject\n`), null)
            assert.equal(hitOf(`${HEAD}a\nb auto-rejecting\n`), null)
        })

        it('P5 新一次嘗試(reset)後, 前次未完之併接不影響本次', function() {
            let w = createDenyWatch()
            w.push(`${HEAD}a\nb`)
            w.reset()
            w.push(`c${TAIL}\n`)
            assert.equal(w.hit(), null)
        })

    })

    describe('dispatchOpencode與遞補層', function() {

        let fake = null
        before(function() {
            fake = createPlayCli('fake-oc-denyspan')
        })
        after(function() {
            if (fake) {
                fake.clean()
            }
        })

        let call = (p, opt = {}) => dispatchOpencode('abc', { exe: fake.exe, extraArgs: p.args, opencodeLog: false, spawnGate: false, ...opt })
        let sum = (r) => [r.ok, r.errorType, r.deniedRule]

        it('P1 預設輸出格式: 指令含1、3、20行者皆回denied(修前3行以上為validation); deniedRule折為單行', async function() {
            for (let n of [1, 3, 20]) {
                let r = await call(fake.play([['err', `! ${HEAD}${cmdOf(n)}${TAIL}\n`]]), { validate: 'nonempty' })
                assert.deepEqual(sum(r), [false, 'denied', `bash (${cmdOf(n).replaceAll('\n', ' ')})`], `${n}行`)
            }
        })

        it('P2 分段到達且切在中文字元中間、CRLF: 回denied', async function() {
            let buf = Buffer.from(`${HEAD}echo 中文\r\nnode b.mjs${TAIL}\r\n`)
            let i = buf.indexOf(Buffer.from('文')) + 1
            let r = await call(fake.play([['err', buf.subarray(0, i)], ['err', buf.subarray(i, i + 6)], ['err', buf.subarray(i + 6)]], { waitMs: 60 }))
            assert.deepEqual(sum(r), [false, 'denied', 'bash (echo 中文 node b.mjs)'])
        })

        it('P5 簽章未結束即行程離開: 維持validation; stdout非空者(可能續跑)不判', async function() {
            let cut = await call(fake.play([['err', `${HEAD}a\nb\n`]]), { validate: 'nonempty' })
            let text = await call(fake.play([['err', `${HEAD}a\nb${TAIL}\n`], ['out', 'done\n']]))
            assert.deepEqual([sum(cut), sum(text)], [[false, 'validation', undefined], [true, undefined, undefined]])
        })

        it('P5 開detectTruncation者以事件流為準: 被拒而結束者回denied與工具名, 續跑至stop者成功, 皆不受stderr之跨行簽章影響', async function() {
            let ev = (type, part) => `${JSON.stringify({ type, sessionID: 's', part })}\n`
            let rejected = ev('tool_use', { type: 'tool', tool: 'bash', state: { status: 'error', error: 'The user rejected permission to use this specific tool call.', input: {} } })
            let sig = ['err', `${HEAD}a\nb${TAIL}\n`]
            let ended = await call(fake.play([sig, ['out', `${ev('step_start', {})}${rejected}${ev('step_finish', { reason: 'tool-calls' })}`]]), { detectTruncation: true })
            let went = await call(fake.play([sig, ['out', `${ev('step_start', {})}${rejected}${ev('step_finish', { reason: 'tool-calls' })}${ev('text', { type: 'text', text: 'went on', time: { start: 1, end: 2 } })}${ev('step_finish', { reason: 'stop' })}`]]), { detectTruncation: true })
            assert.deepEqual([ended.ok, ended.errorType, ended.deniedTool, ended.deniedRule], [false, 'denied', 'bash', ''])
            assert.deepEqual([went.ok, went.stdout.trim(), went.finish], [true, 'went on', 'stop'])
        })

        it('deniedRule: 跨多行之長指令截至4000字元; 單行者原樣', async function() {
            let long = Array.from({ length: 300 }, (v, i) => `echo line-${i}-abcdefgh`).join('\n')
            let a = await call(fake.play([['err', `${HEAD}${long}${TAIL}\n`]]))
            let b = await call(fake.play([['err', `${HEAD}a  b${TAIL}\n`]]))
            assert.deepEqual([a.errorType, a.deniedRule.length, a.deniedRule.endsWith('…)'), a.failureDetail.length], ['denied', 'bash ('.length + 4000 + 1, true, 200])
            assert.equal(b.deniedRule, 'bash (a  b)')
        })

        it('deniedRule、failureDetail: 跨多行之指令含本次注入之金鑰者遮蔽', async function() {
            let own = 'plainvalue0123456789'
            let r = await call(fake.play([['err', `${HEAD}a ${own}\nb${TAIL}\n`]]), { key: own, provider: 'p' })
            assert.deepEqual([r.errorType, r.deniedRule, r.failureDetail.includes(own)], ['denied', 'bash (a *** b)', false])
        })

        it('遞補層: 跨多行者同單行, 不換金鑰, 改試下一條目', async function() {
            let p = fake.play([['err', `${HEAD}a\nb${TAIL}\n`]])
            let ok = fake.play([['out', 'fine\n']])
            let r = await dispatchAiFallback('abc', {
                spawnGate: false,
                validate: 'nonempty',
                opencodeLog: false,
                providers: [
                    { id: 'oc:a', kind: 'opencode', exe: fake.exe, extraArgs: p.args, keys: ['k1', 'k2'], provider: 'p' },
                    { id: 'oc:b', kind: 'opencode', exe: fake.exe, extraArgs: ok.args },
                ],
            })
            assert.deepEqual([r.ok, r.providerId, r.tried.map((t) => [t.providerId, t.outcome, t.errorType]), p.calls()], [true, 'oc:b', [['oc:a', 'skip-group', 'denied'], ['oc:b', 'ok', undefined]], 1])
        })

    })

})
