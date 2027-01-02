import netGuard from './tools/netGuardForTest.mjs'
import fs from 'fs'
import path from 'path'
import assert from 'assert'
import nowDay2str from 'wsemi/src/nowDay2str.mjs'
import writeStateJson from '../src/wkf/writeStateJson.mjs'
import createUsageCounter from '../src/wkf/createUsageCounter.mjs'

netGuard()


// unit-stateFileKinds — 跨行程狀態檔之連結處置與日期鍵之判定(2026-12-23 da1472b; 帳本 sgud/rule/rulebook_da1472.md R-STATEFILE-1)
//   A 目標為符號連結者寫到其指向之檔, 指向尚不存在者於該處建立; 連結循環者回error; 不是連結者照原路徑寫、不解析。以替換fs之方法模擬連結:
//     建立檔案符號連結須額外權限, 無權限之機器上 unit-sharedInternals 之真連結案會略過。
//   B getDate回傳非空字串或有限數值才作為日期鍵, 其餘改用本機今日。


let FD = path.resolve('./test/_tmp/stateFileKinds')


//asLinks, 於fn執行期間使links(連結路徑→所指路徑)各鍵看似符號連結: lstatSync回連結種類, realpathSync逐層解析而所指不存在者拋ENOENT(循環者拋ELOOP), readlinkSync回所指;
//  其他路徑照常。回傳fn之結果; resolved收錄被解析之檔名
let asLinks = (links, fn, resolved = []) => {
    let { lstatSync, realpathSync, readlinkSync } = fs
    let errOf = (code) => Object.assign(new Error(`${code}: mock`), { code })
    let real = (p, ...a) => {
        let q = p
        for (let i = 0; q in links; i++) {
            if (i > 5) {
                throw errOf('ELOOP')
            }
            q = links[q]
        }
        resolved.push(path.basename(p))
        return realpathSync(q, ...a)
    }
    try {
        fs.lstatSync = (p, ...a) => {
            if (!(p in links)) {
                return lstatSync(p, ...a)
            }
            let st = lstatSync(FD, ...a) //借一個實體之狀態物件, 只改種類
            return Object.assign(Object.create(st), { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false })
        }
        fs.realpathSync = Object.assign(real, { native: real })
        fs.readlinkSync = (p, ...a) => (p in links ? links[p] : readlinkSync(p, ...a))
        return fn()
    }
    finally {
        Object.assign(fs, { lstatSync, realpathSync, readlinkSync })
    }
}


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
        let resolved = []
        let r = asLinks({ [link]: real }, () => {
            let rr = [Object.keys(writeStateJson(link, { a: 1 }))]
            let nLink = resolved.length
            rr.push(Object.keys(writeStateJson(plain, { b: 2 })), nLink >= 1, resolved.slice(nLink).includes('plain.json'))
            return rr
        }, resolved)
        assert.strict.deepEqual(r, [['success'], ['success'], true, false])
        assert.strict.deepEqual([JSON.parse(fs.readFileSync(real, 'utf8')), fs.existsSync(link), JSON.parse(fs.readFileSync(plain, 'utf8'))], [{ a: 1 }, false, { b: 2 }])
    })

    it('連結指向尚不存在者 → 於該處建立(所在資料夾不存在時一併建立), 連結之路徑不被取代; 已存在後再寫亦同', function() {
        let link = path.join(FD, 'dangling.json')
        let to = path.join(FD, 'later', 'target.json')
        let r = [1, 2].map((a) => asLinks({ [link]: to }, () => [Object.keys(writeStateJson(link, { a })), JSON.parse(fs.readFileSync(to, 'utf8'))]))
        assert.strict.deepEqual(r, [[['success'], { a: 1 }], [['success'], { a: 2 }]])
        assert.strict.deepEqual([fs.existsSync(link), fs.readdirSync(path.dirname(to))], [false, ['target.json']]) //無殘留暫存檔
    })

    it('連結互相指向, 或指向資料夾 → 回error, 不寫檔、不拋錯', function() {
        let p1 = path.join(FD, 'loop1.json')
        let p2 = path.join(FD, 'loop2.json')
        let toDir = path.join(FD, 'todir.json')
        let dir = path.join(FD, 'adir')
        fs.mkdirSync(dir)
        let before = fs.readdirSync(FD).sort()
        let r = asLinks({ [p1]: p2, [p2]: p1, [toDir]: dir }, () => [p1, toDir].map((p) => Object.keys(writeStateJson(p, { a: 1 }))))
        assert.strict.deepEqual(r, [['error'], ['error']])
        assert.strict.deepEqual([fs.readdirSync(FD).sort(), fs.readdirSync(dir)], [before, []])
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
