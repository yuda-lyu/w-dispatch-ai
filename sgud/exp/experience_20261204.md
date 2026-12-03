# 累積經驗(2026-12-04 自 experience.md 抽出)

2026-11-24 tdai4、tdai4b 兩節,自 `experience.md` 逐字搬移(節號與標題不變).

## 2026-11-24 tdai4:全庫遮罩改用 wsemi 共用遮罩、字樣 `***`(排程第 625 項,第 486 項之使用端;帳本 `rulebook_redact.md` R-REDACT-1～2)

- **`maskDiagText` 不能直接當「全文遮罩」用**:對超過 20000 字元者只輸出前 20000 字元並接 `…(len=原長)`.成功之 `stdout` 是模型輸出(可達數萬字元),且下游 `strTruncate` 以遮蔽後長度標註原始總長,故非串流入口須用 `genDiagStreamMasker` 整段 `push` 一次再 `flush`(每列之結果等於 `maskDiagText(該列)`,輸出全文).長度案要把機密值放在 15990／16000／19990／20000／20005 等分段邊界附近測(`unit-redactText` S4、S5),變異「改用 `maskDiagText`」才轉紅(R09).
- **區間合併取代與「先精確後樣式依序取代」不同**:wsemi 於原文上求全部規則之命中區間、相交者合併一次取代.`echo-<金鑰>-tail` 在診斷家族由 `echo-[REDACTED]-tail` 變為 `echo-***`(`-tail` 屬 `sk-ant-` 樣式字元集而併入);精確家族不套樣式,仍是 `echo-***-tail`.改期望時不是放寬——斷言仍是「金鑰任何片段不在輸出」,多遮是 wsemi 設計.
- **兩個家族不是同一個設定**:`credPatterns: false` 只遮已登錄機密值(模型輸出、串流 stdout);預設含內建憑證樣式(`password=`、`user:pass@`、`Bearer`).成功之 `stdout` 套診斷家族會破壞模型輸出裡合法之 `password=…` 範例字樣——須有「三條成功路徑(正常、validate、max_tokens 放行)皆保留範例字樣」之案才殺得掉 A06／A07 變異(原測試只有一條路徑,另兩處存活).
- **變異存活要分「最後防線 = 冪等再遮」與「沒測到」**:`dispatchClaude` 之 `errorDetail` 再遮為冪等(`runExecCli` 已用 `maskDiag`,其機密值與樣式為超集),無輸入可區分,判等價(D06);其餘存活(Go 用量最後防線、探測最後防線、`apiErrorType`、`fetchQuotaJson` 讀本文失敗、`error` 欄位)皆為「該站點從未被測過」——補:`baseURL` getter 於金鑰通過後拋夾帶金鑰之例外、回應物件 `headers` getter 拋錯、`error.type` 回顯金鑰、替身 `fetch` 令串流讀取拋錯、`exe` 名含金鑰令 `ENOENT: spawn <exe> ENOENT`.
- **修前紅之作法**:`git archive HEAD src package.json` 解到 `./tmp/tdai4/pre/`、疊上工作樹全部測試,以 `node ../../../node_modules/mocha/bin/mocha.js` 跑(鏡像含 `package.json` 時 `npx mocha` 會當成獨立專案而找不到本地 mocha);47 項失敗.變異鏡像同法(只複製檔案,無目錄連結),錨點須恰出現一次否則報 `ANCHOR_ERROR`,通過＋失敗為 0 判無法判定.
- **「PATH 移除真 CLI」包裝**:`withPath.mjs` 過濾含 `claude`／`codex`／`opencode`／`agy` 之 PATH 目錄後再起 mocha(印出各 CLI 解析結果以證明確實移除),另以 `--real` 單跑 5 個 `api-` 測試;全套 13 pending 皆為預期略過(opencode 相關與免費清單比對、非 win32 專屬案),真 PATH 單跑 19 passing 0 pending.
- **盤點式測試要防空集合**:`unit-redactSites` 先斷言掃描檔數與站點全集(10＋入口),再斷言「無殘留自寫遮罩」;`split(…).join(` 之樣式須含巢狀括號與跨行(獨立複審指出單行 `[^)]*` 會漏掃).
- **獨立複審(sonnet,唯讀)之價值**:找出 3 條「既有而未動」之未涵蓋路徑(只給 `opt.env.ANTHROPIC_API_KEY`、另三家 REST 之錯誤本體、`dispatchOpencode` 之 stdout/stderr)與 README 敘述不符處(受影響欄位只有 `api-anthropic` 全套、精確家族不併 `-tail`、延遲描述漏單列分段);程式面無外洩.
- **工具殼陷阱**:此工具殼之 Bash 把 `grep -c $'\r'` 之 `$'\r'` 吃成空樣式(計出全部行數而誤判 CRLF),判行尾改用 `git ls-files --eol`;`decision-log.mjs` 之任務資料夾路徑須以單引號包(反斜線會被吃掉);Bash 守門擋 `cd`,改用 `npm --prefix`、`--cwd`、絕對路徑.

## 2026-11-24 tdai4b:補齊四條未涵蓋之金鑰外洩路徑(三家 REST、`dispatchOpencode`、`dispatchClaude` 之 env 金鑰、樣式集收斂;帳本 `rulebook_redact.md` R-REDACT-2～3)

- **遮蔽改成「全站點同一套清單」後,測試之「回聲取證」會被遮掉**:`dispatchOpencode` 注入金鑰後,結果 `stdout` 之 `OPENCODE_AUTH_CONTENT` 回聲也被遮蔽,14 個既有測試(`unit-dispatchOpencode` 5、`unit-dispatchAi` 1、`unit-dispatchAiFallback` 3、`unit-goQuotaGate` 2、`unit-opencodeAuthOpts` 1、`unit-providersOpencodeGoEntries` 2;前 9 個於受影響檔之試跑即現形,後 5 個要到全套才現形——改輸出遮罩後須跑全套而非只跑受影響檔)讀 `JSON.parse(stdout).env.OPENCODE_AUTH_CONTENT` 驗「本次注入了哪把金鑰」而轉紅——不是遮蔽有誤,是驗證通道被自己的修正封住.解法:假 CLI 另寫側通道報告(`fakeCliForTest` 於結束前寫 `<fd>/last-report.json`,`createFakeCli().lastReport()` 讀回,須於下一次呼叫前取),測試改讀側通道;不得把測試金鑰改短(<6)來躲遮蔽.遇「改了輸出內容之遮罩」先 Grep 測試是否以輸出回聲當證據.
- **獨立複審找到之「第二層」漏洞**:①`failureDetail`／`deniedRule`／上游原因用之 `secrets` 仍只含 `key`(不含自 `OPENCODE_AUTH_CONTENT` 解出之金鑰)——結果欄位與回調都遮了,而判中分支(免費池用盡、429、ask 被拒)另有欄位走另一份清單;②`ANTHROPIC_API_KEY` 在 Windows 不分大小寫,`opt.env` 同時有兩種大小寫名稱時只遮蔽第一個相符者,子進程實際用另一個;③key 帶頭尾空白(自檔案讀入未 `trim`)時 fetch 送出前去空白、伺服器回顯去空白者,遮蔽集合含原值而比對不到——機密值須展開變體(原值、去頭尾空白、去 `Bearer ` 前綴);④Responses 之 `INCOMPLETE_RESPONSE`／截斷裁定 `error` 含伺服器回傳之 status 與原因;⑤Typesafe 之 `modelResolved` 取自回應.教訓:**以「欄位全集」而非「站點」盤點**——列出結果物件每個欄位之來源(固定字串、外來文字、透傳),外來文字欄位逐一確認經遮蔽.
- **過度遮蔽之權衡**:`secretHeaderValues` 原只排除 Content-Type／Accept-Encoding,錯誤路徑全面遮蔽後,呼叫端自給之 `Accept`、`HTTP-Referer`、`X-Title` 之值出現於錯誤本體時被遮成 `***` 而無從診斷;加「已知非憑證標頭」排除表(預設仍拒絕:表外一律視為機密).樣式集(`sk-`／`pk_` 後接 12 字元以上等)為子字串規則,誤遮 SQL 約束名之類一般文字——屬 `failureDiag.maskDiag` 修前即有之取捨,README 明載.
- **互為備援之冗餘遮蔽,變異判等價之辨識**:S05(`redactResult` 之 `errorDetail` 再遮)、C08／X02(`diagSecrets`)、O03(`authSecretsOf` 另收 `key` 參數)皆為「下層遮蔽＋上層以同一清單再遮」或「注入內容必含 key」之冗餘,拿掉任一道都有另一道擋住;判等價之依據須寫明「無輸入可區分」並說明兩道使用同一清單.與之對照:O10(走訪略過屬性名 `type` 之整個子樹)初次存活是因 `key` 參數備援,補「只靠解析 auth 內容(env 自給、不給 key)且 provider 名稱恰為 `type`」之案(只有它抓得到)後轉殺死.
- **內部監看與呼叫端回調之包裝順序**:`dispatchOpencode` 之事件流累積、限額監看、ask 被拒監看都以 `userOnStdout`／`userOnStderr` 轉交呼叫端回調;遮蔽包裝須先於這些包裝(`optCli = omit(...)` 之後立即),內部判讀才仍收原文、只有呼叫端回調收遮蔽文字(`dispatchClaude` 之 `tap` 同).`authSecretsOf` 以「子進程實際收到之值」為準:`opt.env` 內名稱不分大小寫、`undefined` 表移除(不取本行程環境之值)、未給則取 `process.env`.
- **經驗檔整理**:`experience.md` 54KB→11.8KB,第 0～5 節抽至 `experience_20261124.md`(23.6KB)、第 6～10 節抽至 `experience_20261124b.md`(20.2KB);腳本自驗「抽出之檔去標頭＋主檔去註記後串回等於原檔」(逐字);同時 `rulebook_spawn.md` 逾 30KB(35KB)而把 R-REDACT 區段抽至 `rulebook_redact.md`(自驗同法);抽出後逐一更新引用該節之 `state_tdai*.md` 與帳本內之指標.
