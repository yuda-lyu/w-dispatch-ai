import assert from 'assert'


// pollutedProtoForTest.mjs — 測試用: 暫時於Object.prototype加上同名鍵(模擬原型污染), 結束後還原並回驗
//
// 污染之鍵一律不可列舉(不影響for-in與展開), 值為呼叫端給定之「若被讀到會改變行為」之物(函數、物件、字串)。
// 用法: await withPolluted({ validate: () => false }, () => 被測呼叫())
// 還原於finally(同步或非同步之被測呼叫拋錯亦還原), 另提供restorePolluted供mocha之after補一道(測試中途逾時時之保險)


let active = new Set() //目前由本工具加上而尚未還原之鍵


/**
 * 還原本工具加上之全部污染鍵並回驗(Object.prototype不再有任何自有之該鍵)
 *
 * @returns {Array} 回傳本次還原之鍵名陣列
 */
function restorePolluted() {
    let names = [...active]
    for (let k of names) {
        delete Object.prototype[k]
    }
    active.clear()
    for (let k of names) {
        assert.strict.equal(Object.hasOwn(Object.prototype, k), false, `Object.prototype still has ${k}`)
    }
    return names
}


/**
 * 於fn執行期間在Object.prototype加上不可列舉之同名鍵，結束後還原並回驗
 *
 * @param {Object} props 輸入鍵值物件，鍵為污染之鍵名、值為其值(須先確認Object.prototype本來沒有該鍵，否則throw)
 * @param {Function} fn 輸入被測呼叫(可為async)
 * @returns {*} 回傳fn之回傳值(await之後)
 */
async function withPolluted(props, fn) {
    let names = Object.keys(props)
    for (let k of names) {
        assert.strict.equal(Object.hasOwn(Object.prototype, k), false, `Object.prototype already has ${k}`)
    }
    for (let [k, v] of Object.entries(props)) {
        //本工具之目的即暫時污染Object.prototype(模擬原型污染), 結束後還原並回驗
        // eslint-disable-next-line no-extend-native
        Object.defineProperty(Object.prototype, k, { value: v, configurable: true, writable: true, enumerable: false })
        active.add(k)
    }
    try {
        return await fn()
    }
    finally {
        for (let k of names) {
            delete Object.prototype[k]
            active.delete(k)
        }
        for (let k of names) {
            assert.strict.equal(Object.hasOwn(Object.prototype, k), false, `Object.prototype still has ${k}`)
        }
    }
}


export { withPolluted, restorePolluted }
