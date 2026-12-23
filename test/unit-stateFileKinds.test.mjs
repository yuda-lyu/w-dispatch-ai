import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import assert from 'assert'
import nowDay2str from 'wsemi/src/nowDay2str.mjs'
import writeStateJson from '../src/wkf/writeStateJson.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'

netGuard()


// unit-stateFileKinds — 跨行程狀態檔之連結處置與日期鍵之判定(2026-12-23 da1472b; 帳本 sgud/rule/rulebook_da1472.md R-STATEFILE-1)
//   A 目標為符號連結者寫到其指向之檔; 不是連結者照原路徑寫、不解析。以替換fs之兩個方法模擬連結: 建立檔案符號連結須額外權限,
//     無權限之機器上 unit-sharedInternals 之真連結案會略過。
//   B getDate回傳非空字串或有限數值才作為日期鍵, 其餘改用本機今日。


let FD = path.resolve('./test/_tmp/stateFileKinds')


describe('unit-stateFileKinds', function() {

    before(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        fs.mkdirSync(FD, { recursive: true })
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
    })

    it('目標為符號連結 → 寫到其指向之檔, 連結之路徑不被取代; 不是連結 → 照原路徑寫且不解析', function() {
        let real = path.join(FD, 'real.json')
        let link = path.join(FD, 'link.json')
        let plain = path.join(FD, 'plain.json')
        fs.writeFileSync(real, '{}')
        fs.writeFileSync(plain, '{}')
        let { lstatSync, realpathSync } = fs
        let resolved = []
        let r = null
        try {
            fs.lstatSync = (p, ...a) => (p === link ? { isSymbolicLink: () => true } : lstatSync(p, ...a))
            fs.realpathSync = Object.assign((p, ...a) => {
                if (p === link || p === plain) {
                    resolved.push(path.basename(p))
                }
                return p === link ? real : realpathSync(p, ...a)
            }, { native: realpathSync.native })
            r = [Object.keys(writeStateJson(link, { a: 1 }))]
            let nLink = resolved.length
            r.push(Object.keys(writeStateJson(plain, { b: 2 })), nLink >= 1, resolved.slice(nLink))
        }
        finally {
            Object.assign(fs, { lstatSync, realpathSync })
        }
        assert.strict.deepEqual(r, [['success'], ['success'], true, []])
        assert.strict.deepEqual([JSON.parse(fs.readFileSync(real, 'utf8')), fs.existsSync(link), JSON.parse(fs.readFileSync(plain, 'utf8'))], [{ a: 1 }, false, { b: 2 }])
    })

    it('getDate回傳非空字串或有限數值 → 作為日期鍵; 空字串、NaN、Infinity、布林、物件、未回傳 → 改用本機今日', function() {
        let dayOf = (v) => createUsageCounter({ dir: FD, name: 'u.json', getDate: () => v }).today().today
        assert.strict.deepEqual(['2026-08-18', 'any', 20260818].map(dayOf), ['2026-08-18', 'any', 20260818])
        let bad = [['空字串', ''], ['NaN', NaN], ['Infinity', Infinity], ['布林', true], ['物件', {}], ['未回傳', undefined], ['null', null]]
        let d0 = nowDay2str()
        let r = bad.map(([name, v]) => [name, dayOf(v)])
        let d1 = nowDay2str() //跨午夜者兩日皆可
        assert.strict.deepEqual(r.map(([name, d]) => [name, d === d0 || d === d1]), bad.map(([name]) => [name, true]))
    })

})
