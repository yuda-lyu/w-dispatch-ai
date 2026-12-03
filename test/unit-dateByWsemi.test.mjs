import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import assert from 'assert'
import claudeLimitUntilOf from '../src/claudeLimitUntil.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// 規格來源: 第846項(日期處理改用wsemi; 帳本R-DATE-1)。
//   S1 createUsageCounter未給getDate(或getDate不可用)時之日期鍵 = 主機本機時區之今日, 格式'YYYY-MM-DD'(createUsageCounter之JSDoc「預設隨系統時區」「()=>'YYYY-MM-DD'」; wsemi nowDay2str)
//   S2 claudeLimitUntilOf: 不存在之日期回null(claudeLimitUntil.mjs檔頭「不猜」; 日曆判定用wsemi isday), 年份超出0000～9999回null(wsemi日期函數之範圍)
//   S3 claudeLimitUntilOf之結果只依訊息內之IANA時區, 與主機時區無關
// 多時區以子行程env.TZ指定, 並斷言getTimezoneOffset()與整日跳過之特徵確已生效(不用shell之TZ=前綴)。


let FD_TEST = path.dirname(fileURLToPath(import.meta.url))
let RUNNER = path.join(FD_TEST, 'tools', 'dateTzRunnerForTest.mjs')
let FD = path.join(FD_TEST, '_tmp', 'date-by-wsemi')


let utc = (y, mo, d, h = 0, mi = 0) => {
    let t = new Date(0)
    t.setUTCFullYear(y, mo - 1, d) //不經Date.UTC(其將年份0~99對映為19xx)
    t.setUTCHours(h, mi, 0, 0)
    return t.getTime()
}


function runInZone(tz, jobs) {
    let r = spawnSync(process.execPath, [RUNNER, JSON.stringify({ jobs })], { env: { ...process.env, TZ: tz }, encoding: 'utf8', windowsHide: true, timeout: 60000 })
    assert.strict.deepEqual([r.status, r.stderr], [0, ''], tz)
    return JSON.parse(r.stdout)
}


describe('日期處理改用wsemi(第846項)', function() {

    before(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        fs.mkdirSync(FD, { recursive: true })
    })

    after(function() {
        fs.rmSync(FD, { recursive: true, force: true })
        try {
            fs.rmdirSync(path.dirname(FD))
        }
        catch (e) {}
    })

    //各列: [主機時區, 現在(UTC), 該刻之getTimezoneOffset, 本機今日]
    let ZONE_CASES = [
        //跨年(12月31日23:30Z)
        ['UTC', utc(2026, 12, 31, 23, 30), 0, '2026-12-31'],
        ['Asia/Taipei', utc(2026, 12, 31, 23, 30), -480, '2027-01-01'],
        ['Pacific/Kiritimati', utc(2026, 12, 31, 23, 30), -840, '2027-01-01'],
        ['Pacific/Pago_Pago', utc(2026, 12, 31, 23, 30), 660, '2026-12-31'],
        //閏日(2028-02-28T16:00Z於台北為2月29日0時)
        ['UTC', utc(2028, 2, 28, 16, 0), 0, '2028-02-28'],
        ['Asia/Taipei', utc(2028, 2, 28, 16, 0), -480, '2028-02-29'],
        //跨月(非閏年)
        ['America/New_York', utc(2027, 3, 1, 3, 0), 300, '2027-02-28'],
        ['Asia/Taipei', utc(2027, 3, 1, 3, 0), -480, '2027-03-01'],
        //整日跳過(Pacific/Apia之2011-12-30)
        ['Pacific/Apia', utc(2011, 12, 30, 10, 0), -840, '2011-12-31'],
        //年份未滿四位(改前之自寫字串為'99-01-02', 不合'YYYY-MM-DD')
        ['UTC', utc(99, 1, 2, 12, 0), 0, '0099-01-02'],
    ]

    it('S1: createUsageCounter未給getDate時, 日期鍵為主機本機時區之今日(多時區、跨年、閏日、跨月、整日跳過、年份未滿四位)', function() {
        let got = []
        let want = []
        ZONE_CASES.forEach(([tz, nowMs, offset, day], i) => {
            let r = runInZone(tz, [{ kind: 'usage', nowMs, file: path.join(FD, `u${i}.json`) }])
            got.push([tz, r.jobs[0].offset, r.jobs[0].value])
            want.push([tz, offset, { today: { today: day, byKey: { k: 1 }, total: 1 }, fileKeys: [day] }])
        })
        assert.strict.deepEqual(got, want)
    })

    it('S1: 注入之getDate回傳不可用之值時退用同一預設日期(本機今日, YYYY-MM-DD)', function() {
        let jobs = [
            { kind: 'usageBadDate', nowMs: utc(2026, 12, 31, 23, 30), file: path.join(FD, 'b0.json') },
            { kind: 'usageBadDate', nowMs: utc(99, 1, 2, 12, 0), file: path.join(FD, 'b1.json') },
        ]
        let r = runInZone('Asia/Taipei', jobs)
        let got = r.jobs.map((x) => [x.value.today.today, x.value.fileKeys])
        assert.strict.deepEqual(got[0], ['2027-01-01', ['2027-01-01']])
        //年份99之台北偏移為地方平時(+8:06), 仍為1月2日
        assert.strict.deepEqual(got[1], ['0099-01-02', ['0099-01-02']])
    })

    it('S1: 預設日期逐次取當下(同一計數器跨本機午夜即分兩日記帳, 不沿用建立時之日期)', function() {
        let jobs = [
            { kind: 'usage', nowMs: utc(2026, 12, 31, 15, 59), nowMs2: utc(2026, 12, 31, 16, 0), file: path.join(FD, 'c0.json') },
            { kind: 'usageBadDate', nowMs: utc(2027, 2, 28, 15, 59), nowMs2: utc(2027, 2, 28, 16, 0), file: path.join(FD, 'c1.json') },
        ]
        let r = runInZone('Asia/Taipei', jobs)
        assert.strict.deepEqual(r.jobs.map((x) => x.value), [
            { today: { today: '2027-01-01', byKey: { k: 1 }, total: 1 }, fileKeys: ['2026-12-31', '2027-01-01'] },
            { today: { today: '2027-03-01', byKey: { k: 1 }, total: 1 }, fileKeys: ['2027-02-28', '2027-03-01'] },
        ])
    })

    it('S2: 不存在之日期回null; 閏年之2月29日有效(含400之倍數), 平年與100之倍數無效', function() {
        let text = (md) => `hit your weekly limit · resets ${md}, 5pm (UTC)`
        let got = [
            claudeLimitUntilOf(text('Feb 29'), utc(2028, 2, 25)),
            claudeLimitUntilOf(text('Feb 29'), utc(2027, 2, 25)),
            claudeLimitUntilOf(text('Feb 29'), utc(2100, 2, 25)),
            claudeLimitUntilOf(text('Feb 29'), utc(2400, 2, 25)),
            claudeLimitUntilOf(text('Apr 31'), utc(2027, 4, 28)),
            claudeLimitUntilOf(text('Jan 0'), utc(2027, 1, 1)),
            claudeLimitUntilOf(text('Jan 32'), utc(2027, 1, 28)),
            claudeLimitUntilOf(text('Jun 99'), utc(2027, 6, 28)),
            claudeLimitUntilOf(text('Apr 30'), utc(2027, 4, 28)),
        ]
        let want = [
            '2028-02-29T17:00:00.000Z',
            null,
            null,
            '2400-02-29T17:00:00.000Z',
            null,
            null,
            null,
            null,
            '2027-04-30T17:00:00.000Z',
        ]
        assert.strict.deepEqual(got, want)
    })

    it('S2: 跨月與跨年之時區換算(台北3月1日、1月1日之凌晨在UTC為前一月／前一年)', function() {
        let got = [
            claudeLimitUntilOf('hit your weekly limit · resets Mar 1, 3am (Asia/Taipei)', utc(2027, 2, 27)),
            claudeLimitUntilOf('hit your weekly limit · resets Mar 1, 3am (Asia/Taipei)', utc(2028, 2, 27)),
            claudeLimitUntilOf('hit your weekly limit · resets Jan 1, 3am (Asia/Taipei)', utc(2026, 12, 30)),
        ]
        assert.strict.deepEqual(got, ['2027-02-28T19:00:00.000Z', '2028-02-29T19:00:00.000Z', '2026-12-31T19:00:00.000Z'])
    })

    it('S2: 年份界線——三位數年份與9999年內照常; 所指日期落在10000年回null(改前回擴展年份字串)', function() {
        let got = [
            claudeLimitUntilOf('hit your weekly limit · resets Jun 2, 5pm (UTC)', utc(500, 6, 1)),
            claudeLimitUntilOf('hit your weekly limit · resets Dec 31, 3am (Asia/Taipei)', utc(9999, 12, 30)),
            claudeLimitUntilOf('hit your weekly limit · resets Jan 2, 3am (Asia/Taipei)', utc(9999, 12, 31, 4)),
        ]
        assert.strict.deepEqual(got, ['0500-06-02T17:00:00.000Z', '9999-12-30T19:00:00.000Z', null])
    })

    it('S3: claudeLimitUntilOf之結果與主機時區無關(含主機於該日整日跳過之Pacific/Apia)', function() {
        let jobs = [
            { kind: 'limit', nowMs: utc(2026, 11, 6, 4), text: 'You\'ve hit your weekly limit · resets Nov 9, 5pm (Asia/Taipei)' },
            { kind: 'limit', nowMs: utc(2011, 12, 29), text: 'hit your weekly limit · resets Dec 30, 5pm (Asia/Taipei)' },
            { kind: 'limit', nowMs: utc(2011, 12, 29), text: 'hit your weekly limit · resets Dec 30, 5pm (Pacific/Apia)' },
            { kind: 'limit', nowMs: utc(2027, 3, 10), text: 'hit your weekly limit · resets Mar 14, 2:30am (America/New_York)' },
            { kind: 'limit', nowMs: utc(2028, 2, 25), text: 'hit your weekly limit · resets Feb 29, 5pm (UTC)' },
        ]
        let want = [
            '2026-11-09T09:00:00.000Z',
            '2011-12-30T09:00:00.000Z',
            null, //該牆上時間於Pacific/Apia不存在
            null, //夏令間隙
            '2028-02-29T17:00:00.000Z',
        ]
        let zones = ['UTC', 'Asia/Taipei', 'America/New_York', 'Pacific/Apia']
        let got = zones.map((tz) => {
            let r = runInZone(tz, jobs)
            return [tz, r.skipDay, r.jobs.map((x) => x.value)]
        })
        assert.strict.deepEqual(got, zones.map((tz) => [tz, tz === 'Pacific/Apia' ? 31 : 30, want]))
    })

})
