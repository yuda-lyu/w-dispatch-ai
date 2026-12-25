// holdFileForTest.mjs — 以不共用方式開著一個檔之子行程(unit-stateFileUnreadable用; 只於Windows有效)
//
// 用法: node holdFileForTest.mjs <檔案路徑>
//   開檔後於stdout印'held'; 持有期間他行程讀取該檔得EBUSY。stdin關閉即放開並結束(父行程異常結束時亦同, 不留孤兒行程)。
//   UV_FS_O_EXLOCK(0x10000000)為libuv之不共用開檔旗標, 其他平台無此功能。

import fs from 'fs'


let fd = fs.openSync(process.argv[2], fs.constants.O_RDONLY | 0x10000000)
process.stdin.on('end', () => {
    fs.closeSync(fd)
})
process.stdin.resume()
process.stdout.write('held\n')
