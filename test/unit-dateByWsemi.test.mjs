import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import assert from 'assert'
import claudeLimitUntilOf from '../src/claudeLimitUntil.mjs'
import netGuard from './tools/netGuardForTest.mjs'

netGuard()


// 規格來源: 第846項(日期處理改用wsemi; 帳本R-DATE-1)、第866項(牆上時間換算改wsemi time2msTZ)。
//   S1 createUsageCounter未給getDate(或getDate不可用)時之日期鍵 = 主機本機時區之今日, 格式'YYYY-MM-DD'(createUsageCounter之JSDoc「預設隨系統時區」「()=>'YYYY-MM-DD'」; wsemi nowDay2str)
//   S2 claudeLimitUntilOf: 不存在之日期回null(claudeLimitUntil.mjs檔頭「不猜」), 年份超出0000～9999回null(wsemi日期函數之範圍)
//   S3 claudeLimitUntilOf之結果只依訊息內之IANA時區, 與主機時區無關
//   S4 夏令空窗回null, 夏令重疊依撥慢後之UTC偏移取其一: 負取較早、零或正取較晚(claudeLimitUntil.mjs檔頭【時間推算】)
//   S5 西元1～100年之「現在」照常換算(改前因Date.UTC將0～99年對映為19xx而回null); 「現在」之年份小於1者回null(檔頭【時間推算】)
//   S6 年份未載之粗算以「牆上時間當UTC」比較「現在減50小時」(檔頭【時間推算】、STALE_MS註解), 與時區偏移無關; 所載時刻早於現在回null、等於現在照回; 前一年之時刻尚未到者照回
//   S7 1970年以前之歷史轉換(改前改後不同, 改後合檔頭【時間推算】): 單次由正偏移撥慢為負偏移之重疊取較早; 不足1分鐘之空窗回null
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

    //S4之案: [訊息所載, 現在(UTC), 期望]; 期望值依各時區之轉換規則手算
    let DST_CASES = [
        //America/New_York: 撥快2027-03-14 2am→3am(空窗); 撥慢2027-11-07 2am→1am(撥慢後-05:00, 取較早)
        ['Mar 14, 2:30am (America/New_York)', utc(2027, 3, 10), null],
        ['Nov 7, 1:30am (America/New_York)', utc(2027, 11, 4), '2027-11-07T05:30:00.000Z'],
        //America/Havana: 撥慢2027-11-07 1am→0am(撥慢後-05:00, 取較早)
        ['Nov 7, 12:30am (America/Havana)', utc(2027, 11, 4), '2027-11-07T04:30:00.000Z'],
        //America/Santiago: 撥慢2027-04-03 24:00→23:00(撥慢後-04:00, 取較早)
        ['Apr 3, 11:30pm (America/Santiago)', utc(2027, 4, 1), '2027-04-04T02:30:00.000Z'],
        //Atlantic/Azores: 撥快2027-03-28 0am→1am(空窗); 撥慢2027-10-31 1am→0am(+00:00→-01:00, 撥慢後為負, 取較早)
        ['Mar 28, 12:30am (Atlantic/Azores)', utc(2027, 3, 25), null],
        ['Oct 31, 12:30am (Atlantic/Azores)', utc(2027, 10, 28), '2027-10-31T00:30:00.000Z'],
        //Europe/London、Europe/Dublin: 撥慢2027-10-31後為+00:00(取較晚)
        ['Oct 31, 1:30am (Europe/London)', utc(2027, 10, 28), '2027-10-31T01:30:00.000Z'],
        ['Oct 31, 1:30am (Europe/Dublin)', utc(2027, 10, 28), '2027-10-31T01:30:00.000Z'],
        //Australia/Sydney: 撥慢2027-04-04後為+10:00(取較晚)
        ['Apr 4, 2:30am (Australia/Sydney)', utc(2027, 4, 1), '2027-04-03T16:30:00.000Z'],
        //Australia/Lord_Howe(夏令只差30分): 撥慢後+10:30(取較晚); 撥快2027-10-03 2:00→2:30
        ['Apr 4, 1:45am (Australia/Lord_Howe)', utc(2027, 4, 1), '2027-04-03T15:15:00.000Z'],
        ['Oct 3, 2:15am (Australia/Lord_Howe)', utc(2027, 10, 1), null],
        ['Oct 3, 2:30am (Australia/Lord_Howe)', utc(2027, 10, 1), '2027-10-02T15:30:00.000Z'],
        //Pacific/Chatham: 撥慢2027-04-04後為+12:45(取較晚)
        ['Apr 4, 3am (Pacific/Chatham)', utc(2027, 4, 1), '2027-04-03T14:15:00.000Z'],
    ]

    //S5之案
    let EARLY_CASES = [
        ['Jun 2, 5pm (UTC)', utc(50, 6, 1), '0050-06-02T17:00:00.000Z'],
        ['Jun 2, 5pm (America/New_York)', utc(50, 6, 1), '0050-06-02T21:56:02.000Z'], //地方平時-04:56:02
        ['Jun 2, 5pm (Asia/Taipei)', utc(99, 6, 1), '0099-06-02T08:54:00.000Z'], //地方平時+08:06
        ['Jan 2, 5pm (UTC)', utc(1, 1, 1), '0001-01-02T17:00:00.000Z'],
        ['Jun 2, 5pm (UTC)', utc(100, 6, 1), '0100-06-02T17:00:00.000Z'], //前一年99曾被對映為1999
        ['Jun 2, 5pm (UTC)', utc(101, 6, 1), '0101-06-02T17:00:00.000Z'],
        ['Jan 2, 5pm (UTC)', utc(0, 1, 1), null], //現在之年份0
        ['Jun 2, 5pm (UTC)', utc(-1, 6, 1), null],
        ['Dec 31, 5pm (UTC)', utc(1, 1, 1), null], //前一年(0000年)之12月31日剛過去: 過時, 不推到次年
        ['Dec 31, 5pm (UTC)', utc(0, 1, 1), null], //現在之年份0: 前一年不可表示
        //1970年以前之現在(毫秒為負): 無效時區、不存在之日期、夏令空窗仍回null
        ['Jun 2, 5pm (Not/AZone)', utc(50, 6, 1), null],
        ['Jun 31, 5pm (UTC)', utc(50, 6, 1), null],
        ['Apr 27, 2:30am (America/New_York)', utc(1969, 4, 25), null], //1969-04-27 2am→3am
    ]

    let limitText = (s) => `hit your weekly limit · resets ${s}`
    let runCases = (cases) => cases.map(([s, nowMs]) => [s, claudeLimitUntilOf(limitText(s), nowMs)])
    let wantCases = (cases) => cases.map(([s, , want]) => [s, want])

    it('S3: claudeLimitUntilOf之結果與主機時區無關(含主機於該日整日跳過之Pacific/Apia、夏令重疊與空窗、年份未滿四位)', function() {
        let cases = [
            ['Nov 9, 5pm (Asia/Taipei)', utc(2026, 11, 6, 4), '2026-11-09T09:00:00.000Z'],
            ['Dec 30, 5pm (Asia/Taipei)', utc(2011, 12, 29), '2011-12-30T09:00:00.000Z'],
            ['Dec 30, 5pm (Pacific/Apia)', utc(2011, 12, 29), null], //該牆上時間於Pacific/Apia不存在
            ['Feb 29, 5pm (UTC)', utc(2028, 2, 25), '2028-02-29T17:00:00.000Z'],
            ...DST_CASES,
            ...EARLY_CASES,
        ]
        //首案之後另加一案取6月之主機偏移, 用以確認TZ已生效
        let jobs = [
            { kind: 'limit', nowMs: utc(2027, 6, 1), text: '' },
            ...cases.map(([s, nowMs]) => ({ kind: 'limit', nowMs, text: limitText(s) })),
        ]
        //[主機時區, 2027-06-01之getTimezoneOffset, 2011-12-30之本機日]
        let hosts = [
            ['UTC', 0, 30],
            ['Asia/Taipei', -480, 30],
            ['America/New_York', 240, 30],
            ['Europe/London', -60, 30],
            ['Australia/Lord_Howe', -630, 30],
            ['Pacific/Apia', -780, 31],
        ]
        let got = hosts.map(([tz]) => {
            let r = runInZone(tz, jobs)
            return [tz, r.jobs[0].offset, r.skipDay, r.jobs.slice(1).map((x, i) => [cases[i][0], x.value])]
        })
        assert.strict.deepEqual(got, hosts.map(([tz, offset, skipDay]) => [tz, offset, skipDay, wantCases(cases)]))
    })

    it('S4: 夏令空窗回null; 重疊時撥慢後偏移為負之時區取較早、零或正者取較晚(含30分夏令、跨零偏移、午夜轉換)', function() {
        assert.strict.deepEqual(runCases(DST_CASES), wantCases(DST_CASES))
    })

    it('S5: 西元1～100年之現在照常換算(含含秒之地方平時); 現在之年份小於1回null', function() {
        assert.strict.deepEqual(runCases(EARLY_CASES), wantCases(EARLY_CASES))
    })

    it('S6: 年份未載之粗算以牆上時間當UTC與「現在減50小時」比較, 偏移-11與+14之時區同一界線', function() {
        let edge = utc(2026, 11, 9, 17) + 50 * 3600000 //所載牆上時間當UTC + 50小時
        let nextCapped = new Date(edge + 1 + 8 * 86400000).toISOString() //過界1毫秒: 取次年, 再截斷於現在加8天
        let got = ['Pacific/Pago_Pago', 'Pacific/Kiritimati'].map((z) => [
            claudeLimitUntilOf(limitText(`Nov 9, 5pm (${z})`), edge),
            claudeLimitUntilOf(limitText(`Nov 9, 5pm (${z})`), edge + 1),
        ])
        assert.strict.deepEqual(got, [[null, nextCapped], [null, nextCapped]])
        //1月1日讀到「Dec 31」: 取前一年而為剛過去之過時文字, 回null(不推到本年年底)
        assert.strict.deepEqual(claudeLimitUntilOf(limitText('Dec 31, 5pm (UTC)'), utc(2027, 1, 1)), null)
        //同為前一年之日期, 所在時區尚未到者照回(2027-01-01T02:00Z時洛杉磯仍在2026-12-31)
        assert.strict.deepEqual(claudeLimitUntilOf(limitText('Dec 31, 11pm (America/Los_Angeles)'), utc(2027, 1, 1, 2)), '2027-01-01T07:00:00.000Z')
        //所載時刻等於現在照回, 早於現在1毫秒即回null
        assert.strict.deepEqual(
            [utc(2026, 11, 9, 17), utc(2026, 11, 9, 17) + 1].map((now) => claudeLimitUntilOf(limitText('Nov 9, 5pm (UTC)'), now)),
            ['2026-11-09T17:00:00.000Z', null])
    })

    it('S7: 歷史轉換——單次由正偏移撥慢為負偏移之重疊取較早; 不足1分鐘之空窗回null(改前取較晚、回不存在之時刻)', function() {
        let got = [
            //Pacific/Kwajalein: 1969-09-30T13:00Z由+11:00撥慢為-12:00, 撥慢後偏移為負
            claudeLimitUntilOf(limitText('Sep 30, 1pm (Pacific/Kwajalein)'), utc(1969, 9, 28)),
            //Pacific/Tongatapu: 1945-09-09 23:59:59跳至09-10 00:00:48(地方平時改制), 00:00:00不存在
            claudeLimitUntilOf(limitText('Sep 10, 12am (Pacific/Tongatapu)'), utc(1945, 9, 8)),
        ]
        assert.strict.deepEqual(got, ['1969-09-30T02:00:00.000Z', null])
    })

})
