// providers.mjs — 預設providers定義檔(實測可用之供應商條目, 開發端可直接全用或自選)
//
// 【性質】純資料檔, 不讀環境變數。金鑰以envVar間接引用(機密不落設定檔),
//   使用前須經resolveProviders展開(envVar → keys, 缺變數者自動停用並回報);
//   展開後之陣列可直接餵dispatchAiFallback, table可直接餵dispatchAiWkf。
//
// 【id命名】依「路徑:模型」規則(詳dispatchAiFallback.mjs檔頭之id設計規則):
//   oc:＝經opencode CLI(有工具、較慢) / agy:＝antigravity CLI / claude:/codex:＝訂閱登入態CLI
//   ocgo:＝同opencode CLI但走OpenCode Go月費訂閱額度(provider opencode-go, envVar OPENCODE_GO_KEYS; 與oc:額度池不同, 見下方【OpenCode Go】段)
//   claude-api:＝經Claude Code CLI但以Anthropic Console之API金鑰計費(有工具; 與claude:同CLI、不同計費路徑故為不同供應商, envVar ANTHROPIC_KEYS)
//   zen:/agnes:＝REST直呼(免CLI免登入、快, 純文字生成)
//   anthropic:＝REST直呼Anthropic Messages API(純文字生成, 以Console之API金鑰計費, envVar ANTHROPIC_KEYS)
//   typesafe:＝REST直呼之決策模型(非文字生成, 須給questions, 見該條註解)
//   同一模型之CLI版與REST版屬不同供應商(能力與故障域不同; 額度池多半也不同), 故各為一條。
//   例外: claude-api:(CLI)與anthropic:(REST)同用ANTHROPIC_KEYS、共享同一Console額度與帳務, 僅游標與冷卻狀態按條目id各自獨立——
//   一條遇429冷卻不會自動冷卻其他七條, 全取時同批金鑰可能被八條逐條重探(計費), 建議以pick自選。
//
// 【Anthropic API金鑰條目(claude-api:與anthropic:共8條, 2026-10-24新增六條、2026-12-23加Fable 5.2兩條)】計費條目, 集中於清單末端(全取遞補時最後才輪到, 先CLI後REST):
//   - 金鑰一律放.env的ANTHROPIC_KEYS(逗號分隔多把), 經readEnvFile讀入、resolveProviders依envVar展開; 缺則該8條自動skipped。
//     「不得」用ANTHROPIC_API_KEY當.env變數名或設為全域環境變數: Claude Code在-p模式「一律使用」它, 本機全部Claude Code(含claude:訂閱條目與使用者自己的工作階段)會因而改走API計費;
//     本檔條目刻意只認ANTHROPIC_KEYS, 金鑰只在該次呼叫由dispatchClaude注入子進程環境(見dispatchClaude.mjs檔頭)。
//   - 要工具(讀檔、grep)用claude-api:(CLI, 防寫白名單同claude:條目); 純文字用anthropic:(REST, 免CLI, 天然無寫檔能力)。
//   - 限流與額度(2026-10-25起): 八條皆由轉接器對失敗結果加failureKind細分類(沒額度/脈絡過長/限流/過載/金鑰無效/無權限/網路/呼叫方式或環境錯誤/其他),
//     遞補層(dispatchAiFallback)據以處置——沒額度換下一把且本次呼叫內claude-api:與anthropic:共用額度池故同一把不重複試、脈絡過長立即結束整個呼叫、網路不換金鑰;
//     CLI稱沒額度者以同金鑰REST極小請求交叉確認(成功則為環境錯誤而非沒額度)。判準、依據與未實測者見README「Claude以API金鑰計費」之「失敗細分類 failureKind」。
//   - 確認「確實走API金鑰」: CLI類以`--output-format stream-json --verbose`之首個system/init事件apiKeySource須為'ANTHROPIC_API_KEY'(必要條件, 充分條件另核對Console用量); REST類以回應之usage與Console用量。
//
// ══════════════════════════════════════════════════════════════════════════════
// 【OpenCode Console(原OpenCode Zen) 接入方式——動 zen:條目前必讀, 免得又把「打錯端點」誤判成「模型壞了」】
// ══════════════════════════════════════════════════════════════════════════════
//
//   權威來源(有疑問先查, 不要憑既有條目推論; 2026-11-03逐頁重查: 官方文件與網站導覽已無Zen之名, 一律稱OpenCode Console):
//     https://opencode.ai/v2/docs/console/api/inference/ ← 【主】Inference API: 基底https://opencode.ai/inference、各協定路徑、認證(Authorization: Bearer)、usage.opencode計費欄位
//     https://opencode.ai/v2/docs/console/models/  ← 【主】各模型之端點欄(完整URL)與計價表
//     https://opencode.ai/v2/docs/console/api/     ← 金鑰(前綴oc_sk_、有效期、權限範圍)、服務帳戶; 撤銷或過期回401, 超出金鑰權限回403
//     https://opencode.ai/v2/docs/console/harnesses/ ← 付費與Go文字模型可經任一協定(非原生者由Console轉譯)、Go基底/inference/go與x-opencode-session
//     https://opencode.ai/v2/docs/console/budgets/ ← 預算用盡之429(Upstream request failed: Policy budget exceeded)
//     https://opencode.ai/inference/v1/models      ← 當前model id清單; 匿名亦可查(2026-11-03: 79個, 其中免費9個), 帶金鑰者依該金鑰之工作區與權限縮減
//                                                    (同日本機第1把金鑰9個且皆免費、第2把79個), 故判「能不能用」須以實際要用的那把金鑰查;
//                                                    jev-1.13-free不在任一清單卻可用(見收錄檢核①)
//     `opencode models opencode --refresh`         ← CLI側之清單(CLI catalog, 匿名亦可查; 有本機快取, 見R-OCFREE-2④)
//     舊網址opencode.ai/zen、/docs/zen/、/docs/zh-tw/zen/: 2026-11-03實測皆302轉至Console頁, 不再作為來源
//
//   ★ 端點基底改名與分流(2026-11-03查證) ★ API基底為https://opencode.ai/inference, 其後依協定分流(見下方核心事實段),
//     不再是單一的https://opencode.ai/inference/v1(2026-10-13之基底)或更早的https://opencode.ai/zen/v1。
//     模型清單為例外: 官方仍是/inference/v1/models(同日實測200; /inference/openai/v1/models為404)。
//     舊式jev路徑同日仍通: zen:jev-1.13-free於/inference/systemone/v1/systemone(官方)、/inference/v1/systemone、/zen/v1/systemone
//     匿名各1次皆200(0.4~0.8s, noul 0.97/0.97/0.98), 新路徑帶第1把金鑰亦200; 惟官方文件已不列舊路徑, 本套件不留舊路徑退路——
//     目錄內條目一律用官方端點欄所列之路徑(由test/unit-providersConsoleEndpoint.test.mjs與連網守門test/api-providersConsoleEndpoint.test.mjs固定)。
//     本檔以下沿用/zen/v1之記載多為改名前之實測紀錄, 皆可對應改讀為分流後路徑。條目id之zen:前綴為閘道舊名, 改名不改id
//     (id是pick、遞補游標、冷卻狀態之鍵, 更名即破壞性變更且無對應收益)。
//
//   ★ 兩份文件之模型集不一致, 且皆不等於可用性(2026-09-22逐一實測) ★
//     v2頁列為Free但實測全不可用(CLI回UnknownError、REST回400 Upstream request failed: Model is unavailable):
//       deepseek-v4-flash-free / laguna-s-2.1-free / ling-3.0-tiny-free / longcat-2.0-free / north-mini-code-free
//     v1頁有而v2頁未列, 但實測可用: mimo-v2.6-flash-free / jev-1.13-free / muse-spark-1.2與1.3 / nemotron-3.5-lightning-free
//     兩頁皆列且實測可用: big-pickle(CLI 7.1s) / mimo-v2.5-free / nemotron-3-ultra-free /
//       space-bunny-free(2026-09-24新上線: CLI 8.1s、REST 1.9s) /
//       ling-3.1-flash-free、longcat-2.5-preview-free、fledge-alpha-free(2026-10-03查證: CLI 11.5~19.6s、REST皆403;
//       fledge已於2026-10-13下架並移除) / cat-jam-free、step-5-preview-free(2026-10-13查證: CLI 5.6~25.6s、REST皆403)
//     文件與CLI目錄皆列但已下架: exo-free(2026-10-13: 不在/models清單, REST回HTTP 410 ModelDeprecated、
//       CLI回「Model exo-free has been deprecated」, 各4次皆然)——「文件與目錄皆列」不等於可用之又一例。
//     文件仍列但清單與CLI皆無: nemotron-3-ultra-free(2026-11-03官方〈Models〉頁仍列, 2026-10-30已查實下架並自本目錄移除)——再一例。
//     故判準固定為: 文件只用於「端點種類與計價」, 「能不能用」一律以實際要用之金鑰查/inference/v1/models或`opencode models`加實測為準。
//
//   ★ 核心事實: Console「不是」單一OpenAI相容端點, 端點依模型家族而異(官方: Each model is served by one API family) ★
//     依官方〈Models〉頁之端點欄(完整URL; 2026-11-03當日重查路徑, 各家族之模型清單為先前查證之快照, 現況以該頁與/inference/v1/models各項之api欄為準):
//       /inference/openai/v1/chat/completions  @ai-sdk/openai-compatible  ← 本套件api-openai-compat僅支援此種(baseURL給到/inference/openai/v1)
//         mimo-v2.5-free / ling-3.0-flash-fin-free / nemotron-3-ultra-free /
//         nemotron-3.5-lightning-free / big-pickle / space-bunny-free(2026-09-24查證) /
//         ling-3.1-flash-free / longcat-2.5-preview-free(2026-10-03查證) / cat-jam-free / step-5-preview-free(2026-10-13查證) /
//         glm-* / kimi-* / minimax-* / deepseek-v4-*
//       /inference/openai/v1/responses  @ai-sdk/openai  (OpenAI Responses API, 非chat/completions; baseURL同上)
//         muse-spark-1.2-contributor-free / muse-spark-1.3-contributor-free(兩者免費版皆已下架; 2026-11-03該頁改列付費之muse-spark-1.2/1.3與muse-wonder-1.0) / GPT系 / Grok系
//       /inference/anthropic/v1/messages  @ai-sdk/anthropic  Claude系 / Qwen系(qwen3.5~3.7-plus/max)
//       /inference/google/v1beta/models/<model-id>:generateContent  @ai-sdk/google  Gemini系
//       /inference/systemone/v1/systemone  (TypeSafe System One)  ← 本套件api-typesafe-systemone(baseURL給到/inference/systemone/v1)
//         jev-1.13-free / jev-1.13 (2026-09-22查證, 2026-11-03端點欄複查; 非文字生成之決策模型, 須給questions)
//     Go方案另有基底https://opencode.ai/inference/go(各協定路徑同上, 必帶x-opencode-session標頭); 本目錄不收REST類Go條目、只收CLI類ocgo:條目(理由與Go之全貌見下方【OpenCode Go】段)。
//
//   ★ 因此: 模型出現在/models清單 ≠ 可用kind:'api-openai-compat'收錄 ★
//     dispatchApiOpenaiCompat固定POST至<baseURL>/chat/completions(那是它的定義, 非bug),
//     對走/responses或/messages的免費模型必然失敗, 且失敗碼是HTTP 500(不是404/400),
//     極易被誤讀為「模型故障, 等一下就好」而反覆重試——實際上再等一年也不會通。
//     殷鑑(2026-09-03): muse-spark-1.2/1.3走/chat/completions連續10次500,
//     同金鑰同模型改打/responses立即200且正常作答;
//     且1.2於2026-08-21曾以/chat/completions實測3.9s成功——即opencode「事後改過路由」,
//     故「以前能用」不構成「現在該能用」的證據, 一律回頭查文件端點欄。
//     待重驗(2026-11-03): 官方harnesses頁載「付費與Go文字模型可經任一協定, 非原生者由Console轉譯」, 而api/inference頁載「每個模型只屬於一種API家族」;
//     /inference/v1/models各項之api欄亦只列一種家族(如gpt-6-luna只有responses)。二說可並存(各有原生家族, 另對付費與Go額外轉譯), 且上述殷鑑為免費模型,
//     與「轉譯只適用付費與Go」不衝突, 故本段結論限定為「免費模型」; 付費模型跨協定是否真能轉譯須以付費模型實測(2026-11-03未測: 不耗費用),
//     實測前不依此收錄付費條目。
//
//   ★ 收錄zen:條目前之檢核(缺一不可) ★
//     ① 該model id在 /inference/v1/models(舊基底/zen/v1/models同) 清單內(以實際要用之金鑰查);
//        例外: systemone之jev-1.13-free於2026-11-03不在匿名、第1把、第2把金鑰之任一清單, 但官方〈Models〉頁列之且三種路徑實測200, 以實測為準(其餘model不適用此例外);
//     ② 依官方文件端點欄挑對kind與baseURL(三個REST轉接器分別在baseURL後固定接上路徑):
//        /chat/completions → api-openai-compat、baseURL https://opencode.ai/inference/openai/v1;
//        /responses → api-openai-responses、baseURL 同上; /systemone → api-typesafe-systemone(須給questions)、baseURL https://opencode.ai/inference/systemone/v1;
//        /models/<id> 本套件尚無對應kind(/messages雖已有api-anthropic[2026-10-24起], 但它依Anthropic官方協定[x-api-key、anthropic-version]撰寫,
//        Console之/inference/anthropic/v1/messages是否接受同樣標頭與本體尚未驗完——2026-11-03以假金鑰探測: 帶x-api-key與帶Authorization: Bearer皆401 Upstream request failed: Invalid credential
//        (即兩種標頭都被辨識為憑證), 不帶憑證則401 AuthError Missing API key; 成功路徑須付費模型, 未實測, 在實測前不得收為zen:條目),
//        不得硬收為既有kind(必失敗), 需要時改收其opencode CLI版(oc:);
//        此項由test/unit-providersConsoleEndpoint.test.mjs(kind×baseURL)與連網守門test/api-providersConsoleEndpoint.test.mjs(逐條對官方端點欄)固定;
//     ③ 實測至少連續數次200(端點時斷時續者仍可收, 但須於條目註解記錄可用率, 見ling條)。
//
//   ★ 診斷流程(收到失敗時先分類, 不要直接歸咎模型) ★
//     HTTP 500  → 先驗端點: 查文件端點欄; 該走/responses卻打了/chat/completions即為此症。
//                 驗法: curl -X POST https://opencode.ai/inference/openai/v1/responses \
//                        -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
//                        -d '{"model":"<id>","input":"hi"}'   → 200即證明是端點問題非模型問題
//     HTTP 503  → 上游時斷時續(server_error: Upstream request failed: Endpoint is unavailable),
//                 暫時性, 遞補層換家即可; 判別法: 同時段打另一免費模型作對照組。
//     HTTP 429  → 依本體分兩種, 都不是「閘道容量型暫時限流」:
//                 ① FreeUsageLimitError(Free usage limit reached. Free models work in OpenCode…subscribe to OpenCode Go): 該免費模型之用量已用盡, 與金鑰無關。
//                    2026-11-03: 匿名、第1把、第2把金鑰直呼mimo-v2.6-flash-free各1次皆0.3~0.7s即回此錯(第2把為可見79個模型之工作區, 亦同); 同時段opencode CLI匿名呼叫
//                    big-pickle、nemotron-3.5-super-vl-free、pulse-alpha-free亦皆見同字樣(--print-logs; opencode run此時不結束, 只到逾時)——
//                    即同一模型之CLI與REST共用同一免費額度, 改收oc:版無濟於事; 何時恢復未驗證(官方無重置時程說明, 本輪未等待重測)。
//                    〔提出端實測, 2026-11-07〕免費額度「逐模型計」, 不是整個免費層共用一池: 同一把OPENCODE_KEYS, oc:opencode/mimo-v2.6-flash-free自08:16起opencode日誌回報當日額度用盡(11次成交後),
//                    同日11:43~11:48 oc:opencode/deepseek-v4.1-flash-free經CLI連續32回(單回7~8秒)全部成交; 上段11-03「同時段多個模型皆見此字樣」與逐模型計並不衝突(當時各模型各自皆已用盡)。
//                    處置: 單一免費模型見此字樣只代表該模型當日額度用盡, 換其他免費條目(oc:opencode/*)仍可能可用, 呼叫端在免費層可依角色列多家、不必只押一家;
//                    全部免費條目皆見此字樣才視為免費層暫不可用, 此時遞補層換付費或Go條目。(本層〔providers目錄〕不依此字樣自動處置, 此為給呼叫端之判讀與組鏈建議;
//                    2026-11-15起〔Gitea #156〕dispatchOpencode讀到主要請求之此字樣即樹狀終止子行程並回errorType 'quota'——修前run不結束而空等至逾時——,
//                    dispatchAiFallback對無金鑰條目以reason 'quota'逐條目〔即逐模型, 與上述「逐模型計」一致〕冷卻並改派, 見dispatchOpencode檔頭【免費池用盡與免費層429】。)
//                    (官方api/inference與harnesses頁載「免費對話模型離開OpenCode一律403」; 同日實測先遇額度閘429, 兩者並存時之先後次序未驗證。)
//                 ② Upstream request failed: Policy budget exceeded: 工作區或成員之預算用盡(官方console/budgets: 新請求失敗直到預算重置或管理者調高,
//                    回應不指名是哪個預算; 免費模型與Go額度內用量不計預算), 屬預算管理而非限流, 等待須待重置; 換成屬於另一預算之金鑰可能可通(未實測)。
//     HTTP 400 MissingSessionID → 打/inference/go/…(Go方案基底)未帶x-opencode-session標頭(2026-11-03以假金鑰實測: 先於金鑰檢查即回400;
//                 官方harnesses頁: Go必帶穩定之session ID)。本目錄不收REST類Go條目(見【OpenCode Go】段), 自行加條目打Go基底時須經opt.headers帶此標頭。
//     HTTP 403 FreeTierError(free tier can only be used from within OpenCode)
//               → 該免費模型只開放opencode客戶端, REST直呼被刻意擋下(2026-09-17 union-alpha實測), 屬政策非故障,
//                 只能收oc:版。另401 Model is disabled＝該金鑰所屬工作區未開此模型, 換工作區或於後台開啟
//                 (未注入金鑰時opencode會沿用本機auth.json之登入, 故此症亦見於「不帶key」之呼叫;
//                  要以匿名免費存取呼叫, 於條目加useStoredAuth:false, 見dispatchOpencode.mjs檔頭)。
//     HTTP 401/400 → 額度/促銷結束或模型暫時下架(訊息如Free promotion has ended、
//                 Upstream request failed: Model is unavailable), 屬服務端狀態非設定錯誤。
//     任一碼皆非「條目寫錯」之證據——model id寫錯時閘道回的是其他4xx且訊息明指model。
//
//   ★ Zen免費層閘門(2026-09-17起, 維護者rekram1-node於issue #49580明示: 免費層只准在opencode本體內使用,
//     屬刻意之反濫用政策; 付費模型不受限) ★
//     (2026-11-03註: 官方文件已改稱Console並載明同一政策〔api/inference與harnesses頁: 免費對話模型離開OpenCode一律403, 即使帶金鑰〕;
//      但當日REST實測免費對話模型先回429 FreeUsageLimitError〔免費額度用盡, 見診斷流程〕, 本段以下403之矩陣為2026-09-18~10-13之實測紀錄。)
//     症狀: 403 FreeTierError「OpenCode's free tier can only be used from within OpenCode」。
//     判定依據(2026-09-18本機矩陣實測, opencode 1.18.31):
//       - REST直呼(任何金鑰): /chat/completions與/responses之免費模型(當日逐一實測者)一律403 → 該類zen:條目自此為政策性失效。
//         例外(2026-09-22實測): /systemone之jev-1.13-free不受此閘門, 帶金鑰或匿名皆200(0.6~1.2s),
//         故zen:jev-1.13-free之REST條目可用(見該條)。
//         例外(2026-09-24實測): /chat/completions之space-bunny-free亦不受此閘門, 匿名與帶金鑰皆200(1.9~2.0s)——
//         即閘門係逐模型套用, 並非「對話型免費模型一律擋」; 例外可能隨時收回, 新模型能否走REST一律以實測為準。
//         ——此例外已於2026-10-13收回: space-bunny-free之REST改回403 FreeTierError(新舊基底×匿名/第1把金鑰共10次皆然),
//         zen:space-bunny-free同日移除(見漂移紀錄); 現存例外僅systemone之jev-1.13-free。
//       - opencode CLI匿名或帶金鑰: 通過; 但注入的設定若把bash工具deny掉(permission.bash:'deny'、
//         舊式tools.bash:false、agent覆寫deny)即被判非opencode而403; 只deny edit、或改為ask則通過。
//         即閘門以「請求之工具清單是否含bash」為指紋之一(另一指紋為User-Agent之版本字串, 非正式版build被拒)。
//       - 帶金鑰時另受該金鑰所屬工作區之模型開關影響(第1把金鑰對免費模型回Model access is disabled且耗76s)。
//     處置: oc:opencode/*免費條目改匿名(useStoredAuth:false, 不帶envVar), 防寫改為OC_READONLY(見該常數註解)。
//     使用者側若另注入config, 切勿deny bash; 需要更緊之鎖請改用付費模型或其他CLI。
//     Go訂閱不改變此閘門與免費上限(2026-11-03): 訂了Go之金鑰打`opencode/*`免費模型仍受同一免費池限制——本機同日21:54以匿名`opencode/beam-free`見
//     「Free usage limit reached…subscribe to OpenCode Go to keep going」(run不結束),約1分鐘內同模型走Go路徑`opencode-go/beam-free`卻6.1s成功;
//     Go額度只作用於`opencode-go/`前綴(見【OpenCode Go】段)。
//
//   ★ 走不通REST時的替代路徑: 同模型改用oc:(opencode CLI) ★
//     opencode CLI內建各模型正確的端點與AI SDK, 故REST不通的模型走CLI往往正常
//     (實測: muse-spark 1.2/1.3之REST 500而CLI皆秒級成功)。CLI版模型id為
//     `opencode/<model-id>`, 可用 `opencode models` 列出; 兩者屬不同供應商條目(見id命名)。
//
// ══════════════════════════════════════════════════════════════════════════════
// 【OpenCode Go(月費訂閱) 接入方式——動 ocgo:條目前必讀】(2026-11-03 da65, Gitea #65; 帳本 sgud/rule/rulebook_opencodego.md R-OCGO-1)
// ══════════════════════════════════════════════════════════════════════════════
//
//   註記: 〔官方〕＝官方文件所載; 〔本機實測〕＝da65於本機(opencode 1.19.5、一把已訂閱Go之金鑰)2026-11-03當日實跑; 〔提出端〕＝issue #65提出端(使用端)
//   自述之實測, 本機未重現——不得當成已驗證。
//
//   權威來源(2026-11-03逐頁重查; 官方文件無「Go」專頁於 /docs/go/, 一律在 /docs/console/go/; 2026-12-09起各模型月額與每5小時估計請求數改以Console Go頁為準):
//     https://opencode.ai/v2/docs/console/go/        ← 【主】方案、額度比例(5小時20%／週50%／月100%, 2026-11-03抄錄; Console Go頁表未載)、隱私前提、端點、Extra Usage; 其〈Usage limits〉之各模型月額已由下行之Console Go頁取代(見★官方月額表★)
//     https://opencode.ai/console/go                 ← 【月額表主來源】(2026-12-09起)Limits分頁: 各模型Go／Go Plus之每5小時估計請求數與月額、「全部Go模型共用同一組額度」; 伺服器端渲染, 匿名GET可讀
//     https://opencode.ai/v2/docs/console/api/inference/ ← usage.opencode.allowance(Go專屬: 本次請求計入額度之美元數)、billing_source(go／go-plus)
//     https://opencode.ai/v2/docs/console/harnesses/ ← Go基底 /inference/go、x-opencode-session
//     https://opencode.ai/inference/go/v1/models     ← Go公開型錄(匿名可查; 2026-11-03當日28個、2026-11-07複查30個、2026-11-10複查30個、2026-11-30複查37個、2026-12-01複查35個、2026-12-02複查35個〔漂移見【條目與收錄】段之漂移紀錄〕; 帶金鑰注入之CLI型錄 `opencode models opencode-go` 於2026-11-03為30個)
//     https://models.dev/api.json 之 opencode-go     ← 第三方彙整: env OPENCODE_API_KEY、npm @ai-sdk/openai-compatible、api https://opencode.ai/inference/go/openai/v1(當日37個,其中7個標deprecated)
//
//   ★ provider分流: 同一把工作區金鑰(前綴oc_sk_), 兩個provider id, 額度池與計費完全不同 ★
//     opencode/<id>     provider opencode     免費池或按量(餘額): 本檔oc:與zen:條目走此。
//     opencode-go/<id>  provider opencode-go  Go月費額度: 本檔ocgo:條目走此。dispatchOpencode以opt.provider為鍵注入 OPENCODE_AUTH_CONTENT={"opencode-go":{type:api,key}}, 不必改程式;
//                                             model前綴與provider須同名(見dispatchOpencode.mjs檔頭【provider與model必須配對】)。
//     Go訂閱不改變 opencode/* 之免費上限(見【Zen免費層閘門】段之註): 免費池用盡時, 同一模型改走Go路徑仍可用(beam-free〔本機實測, 2026-11-03; 該模型已於2026-12-02自兩條路徑之目錄移除〕)。
//     以 opencode/<付費或Go專屬id> 呼叫會失敗〔提出端〕: 「Upstream request failed: Model access is disabled」——此字樣現有兩種成因:
//     ①按量工作區未開該模型(【Zen免費層閘門】段所載); ②付費id錯用 opencode/ 前綴(應為 opencode-go/)。
//
//   ★ 金鑰變數: OPENCODE_GO_KEYS, 不沿用 OPENCODE_KEYS ★
//     Go訂閱綁工作區, 一個工作區一把; 本機 OPENCODE_KEYS 內2把〔本機實測〕: 第1把Go用量端點200(已訂閱)、第2把403 EntitlementError「OpenCode Go subscription required.」(未訂閱)。
//     未訂閱之金鑰打Go模型(含免費期之beam-free)→ stderr「Upstream request failed: An active OpenCode Go subscription is required to use Go models.」,
//     opencode內部重試後77秒才exit 1〔本機實測, 1次〕——沿用 OPENCODE_KEYS 會令全取遞補對每把未訂閱金鑰空耗約77秒。另立變數令呼叫端只放已訂閱之金鑰;
//     多工作區多把仍可逗號分隔輪替。缺變數時ocgo:各條(2026-11-30起10條)自動列入skipped(不影響既有使用端)。要確認某把金鑰是否已訂閱Go: opencodeGoUsage({ key })(唯讀、不耗額度; 403且noGoSubscription:true即未訂閱)。
//
//   ★ 為何只收CLI類、不收REST類Go條目 ★
//     Go基底 https://opencode.ai/inference/go/openai/v1 必帶穩定之 x-opencode-session 標頭: 缺則400 MissingSessionID(先於金鑰檢查, 以假金鑰實測);
//     官方〈Where can I use it?〉: Go給OpenCode與同類coding agent使用, client須以自己的user agent識別並送穩定session id, 流量受濫用監控。
//     本套件REST轉接器為一般HTTP呼叫, 不維持session、不是coding agent; 一般REST呼叫是否被官方允許文件未載, 保守不收。opencode CLI本身即官方支援之客戶端(自帶session標頭), 走CLI才是明確認可之路。
//     自行要打REST者須經opt.headers帶x-opencode-session並自負其責(見診斷流程之MissingSessionID)。
//
//   ★ 用量與額度〔Console Go頁Limits分頁, 2026-12-09; 5小時／週／月之比例為2026-11-03抄錄之舊文件頁〈Usage limits〉〕 ★
//     方案月費: Go $10/月、Go Plus $40/月(Console Go頁2026-12-09; 該頁結構化資料另列Go Teams $20/人/月, 但Limits表已無Go Teams欄)。額度以美元月額計:
//     ★全部Go模型共用同一組5小時／週／月額度★——Console Go頁原文「All Go models draw on the same limits」; FAQ「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits. Each model's published limits assume using it exclusively.」(2026-12-09抄錄)。
//     各模型所列之月額與每5小時估計請求數, 是「只用該模型時」之上限(例Claude Haiku 5.5為Go $15、DeepSeek V4.1 Flash 1017為Go $100), 不是各模型各自獨立之額度; 混用多個模型時各模型如何折算, 本套件未實測(頁面表另有「Relative request allowances」比例條欄, 快照表未收其值)。
//     5小時視窗＝月額20%、週＝50%、月＝100%(2026-11-03文件頁說法; 其中5小時窗20%經使用端2026-12-09實測相符〔Claude Haiku 5.5月額$15之20%＝$3, 兩把金鑰之5小時窗各於約$2.89、$3.01到頂〕, 週50%未再核);
//     到頂後可繼續用免費模型, 或於Go頁開Extra Usage改落回按量餘額(Go Teams預設開)。每次推論回應以 usage.opencode.allowance 回報本次計入額度之美元數。
//     三視窗之查詢端點「已載於官方Go頁〈Usage〉節」: GET https://opencode.ai/inference/go/v1/usage ＋ Authorization: Bearer(官方頁 https://opencode.ai/docs/console/go/ , 2026-12-14重讀; 2026-11-03所寫「官方文件未載」為當時之事實, 該頁其後已載); 官方頁所載與仍屬本機實測之分界見opencodeGoUsage.mjs檔頭。
//     本套件處置: 匯出opencodeGoUsage供呼叫端排程; 遞補層(dispatchAiFallback)另於選到Go條目之某把金鑰前以quotaGate(src/goQuotaGate.mjs, 2026-11-04 Gitea #67)查該金鑰之三視窗用量,
//     任一視窗percent≥95(rollingMax／weeklyMax／monthlyMax可調)或端點明說被限即略過該把金鑰、不派, 快取60秒, 端點失敗與欄位缺少一律不擋(預設開, quotaGate:false關閉)——
//     「到頂前即停」, 不倚賴Go到頂時 `opencode run` 之行為(該行為於2026-11-16由使用端實測: 週視窗到頂後run同樣不結束, 本轉接器讀到錯誤列即終止並回errorType 'quota'＋limitScope 'key'——
//     見dispatchOpencode.mjs檔頭【OpenCode Go】段與opencodeLimit.mjs檔頭【訂閱(opencode-go)到頂】; 遞補層對該結果改換組內下一把金鑰, 見dispatchAiFallback檔頭【轉接器回報之額度用盡】); 呼叫端仍宜以timeoutMs封頂。
//     CLI條目(含ocgo:)之實際併發另受cliSpawnGate限制(預設只對opencode: 機器上opencode.exe數達max(1, 核心數-1)、RAM已用>0.85或CPU>0.90即等, spawnGate:false關閉; 見cliSpawnGate.mjs檔頭)。
//
//   ★ 多把金鑰換鑰之副作用〔使用端實測, 2026-12-09; 本輪只補文件, 不加選項、不改遞補行為〕 ★
//     ocgo:條目帶多把金鑰時, 換金鑰即以「完整提示詞」重新開始(另起新工作階段, 不續接前一把之工作階段); 會寫檔或有其他副作用之任務, 前一把中途到頂時, 後一把在「已被前一把改過」之環境重跑, 結果不可用
//     (使用端實例: 同一工作樹改碼之任務, 第1把之5小時窗到頂後換第2把, 於已被改過之工作樹以完整提示詞另起新工作階段, 產出不可用; 事件紀錄可見兩次try與其間之額度失敗)。
//     此類任務請只給一把金鑰, 到頂即停、由呼叫端處置(使用端已改為可寫入之任務只帶一把金鑰); 以 `--session` 換金鑰續接同一工作階段是否可行, 未實測。
//
//   ★ 隱私前提〔官方Go頁〈Enable restricted models〉〈Privacy〉; 工作區Settings›Privacy, 僅owner／admin可改〕 ★
//     預設擋「以請求資料訓練之付費端點」, 允許地區為歐洲與美國(未存隱私設定之工作區另允許來自中國之Global請求)。
//       DeepSeek V4.1 Flash／V4 Pro: Regions須選Global, 否則「This Go model requires Global regions. Select Global in your workspace's Privacy settings to use it.」〔提出端〕
//       Muse Spark 1.3／1.2 Contributor、Iceman Contributor Free: 須開「Allow paid endpoints that train on request data」, 否則
//         「This Go model trains on request data. Allow paid endpoints that train on request data in your workspace's Privacy settings to use it.」〔提出端〕
//     訓練與保留〔官方Privacy表〕: iceman、muse＝訓練Yes且非零保留(官方原文見各條目註解; 可送何種資料由使用端自行決定, 本套件不代為取捨; 此兩條位於Go群組較後係2026-11-03起依當時隱私分組定序之歷史沿革, 既有條目順序不因此更動, 新收條目之排序改依實測之正確性、速度與穩定性, 見帳本R-OCGO-1⑦); beam-free〔已於2026-12-02自目錄移除, 此為當時記載〕＝不訓練、保留30天, 且不可用於安哥拉、白俄羅斯、柬埔寨、中國(含港澳)、古巴、剛果民主共和國、
//     赤道幾內亞、伊朗、伊拉克、寮國、利比亞、奈及利亞、北韓、俄羅斯、敘利亞、土庫曼、烏茲別克、委內瑞拉及烏克蘭之克里米亞／頓內茨克／盧甘斯克; 其餘收錄之flash模型＝不訓練、保留0天
//     (DeepSeek為「0 days*」: 零保留協議逐月續約, 官方載現行效期至2026-11-30)。本機實測iceman可用(代表該工作區已開訓練開關)。
//
//   ★ 錯誤字樣對照(Go) ★
//     「An active OpenCode Go subscription is required to use Go models.」〔本機實測〕金鑰所屬工作區無Go訂閱(用量端點對同一把回403 EntitlementError); 77秒後exit 1。
//     「ProviderModelNotFoundError: Model not found: opencode-go/<id>」〔本機實測, 1.7秒〕id不在Go型錄(寫錯或已下架)。
//     「Model access is disabled」〔提出端〕見上「provider分流」之兩種成因。 「Model is unavailable」〔提出端〕以OPENCODE_CONFIG_CONTENT補定義Go專屬id後之回應。
//     「AI_APICallError: Model access is disabled. Change model access at https://opencode.ai/console/<工作區>/go.」〔本機實測, 2026-11-30 da762c〕依ocgo:條目(provider opencode-go)呼叫、
//       已訂閱且用量未到頂之金鑰, 4.3～5.4秒即exit 1(errorType 'exec'、error帶[Model access is disabled]分類; 非額度, 遞補層換下一把)——訊息指向該工作區之Go頁, 推定為Go之模型存取設定未開該模型
//       (同一把金鑰對beam-free、deepseek-v4.1-flash、glm-5.3-flash等成交, 故非金鑰未授權; 模型仍在公開型錄與CLI型錄, 故非下架); 與上列兩種成因(opencode/前綴)不同。
//     上列隱私兩句〔提出端〕: 工作區未開對應隱私開關。
//     「Free usage limit reached…subscribe to OpenCode Go to keep going」〔本機實測〕＝ opencode/* 免費池用盡, 不是Go額度, Go路徑之模型不受影響。
//     400 MissingSessionID: 直打REST Go基底未帶x-opencode-session。
//     「AI_APICallError: OpenCode Go usage limit reached (weekly, resets in 5h 3m). To keep going now, turn on Extra Usage or upgrade to Go Plus at …」〔使用端實測, 2026-11-16〕Go額度到頂(週視窗100%): run不結束、不重試、不再輸出;
//       其他視窗(5小時、月)到頂之字樣未見, 未知; 用量端點於到頂之同一秒即回limited。
//
//   ★ 條目與收錄(帳本R-OCGO-1) ★
//     ocgo:共4條(2026-12-24起), 置於oc:opencode/*之後、agy:之前: deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、beam-contributor
//     2026-12-24移除subq-savant-1.4-free(當日官方Go型錄已無此id); 其餘條目之內容與相對順序零改動, 見下方漂移紀錄2026-12-24。
//     2026-12-17 da1295移除muse-ember-1.1-free(官方Go型錄已無此id, 改列付費款muse-ember-1.1而不收); 其餘條目之內容與相對順序零改動, 見下方漂移紀錄2026-12-17 da1295。
//     (此前自2026-12-14 dai1148c起為6條〔含muse-ember-1.1-free〕; 既有5條之內容與相對順序零改動, beam-contributor〔dai1148c新增; 會以請求資料訓練, 註解以【訓練資料】標註, 是否使用由專案方／使用方自行決定〕依R-OCFREE-2⑦接在最末; 見下方漂移紀錄2026-12-14 dai1148c。
//     此前自2026-12-13 dai1139c起為5條: 既有3條維持2026-11-03起之原順序, subq-savant-1.4-free〔dai1139新增、dai1139b改置〕與muse-ember-1.1-free〔dai1139c新增〕依實測定序接在最末。
//     同日dai1139c依使用者裁定移除minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor四條付費款, 見下方漂移紀錄2026-12-13 dai1139c。)各條註解逐項標〔本機實測〕／〔提出端〕／〔CLI型錄〕。
//     (2026-11-30 da762c曾新增hungerg-free、hy4-flash-free〔皆不以資料訓練, 置於mimo之後、iceman之前〕, 2026-12-01 dai799因上游下架自目錄移除, 見下方漂移紀錄2026-12-01;
//     原為本群首條之beam-free於2026-12-02 dai807因上游下架自目錄移除, 見下方漂移紀錄2026-12-02。)
//     本機金絲雀之限制(da65): 付費模型最多1次簡答(用於glm-5.3-flash), 免費期模型(beam-free〔已於2026-12-02移除〕、iceman)做滿簡答／推理／read／寫檔金絲雀(脈絡長度僅beam-free、iceman測過); 其餘付費條目僅有提出端自述與CLI型錄欄位。
//     2026-11-30 da762c: 10條各簡答1次(付費者僅此1次, deepseek-v4.1-flash另加推理題、read、寫檔金絲雀; 新收之hungerg-free、hy4-flash-free另加推理題、read、寫檔金絲雀; 不送大脈絡), 結果見各條註解與下方漂移紀錄2026-11-30(新收之兩條已於2026-12-01下架移除, 其實測數據留於該則)。
//     未收之其餘28個Go模型(2026-12-02型錄; 對話類22個: deepseek-v4-pro、glm-5.3、grok-4.7、muse-spark-1.2-contributor、gpt-5.6-luna／6-luna、claude-haiku-5-5、hy3／hy4／hy4-preview、hy4-flash、
//     kimi-k3／k3.1-pro、mimo-v2.6-pro、minimax-m3、step-5、qwen3.8-max／3.7-plus、qwen4-max、gemini-4-argon、longcat-2.5、beam-contributor; 決策類3個: jev-1.14、gemini-decision-1、gpt-6-luna-decision;
//     嵌入類3個: text-embedding-3-small、qwen3-embedding-8b、gemini-embedding-2): 付費模型本機不得多次發付費請求實測、決策與嵌入類非文字生成,
//     依R-OCFREE-2「實測不到者不收」之精神不收(其中多個之Go方案月額僅$15, 單價亦高); 呼叫端要用時可經resolveCatalogue之extraProviders自帶條目(形狀比照ocgo:)。
//     (beam-contributor為2026-12-02新見之id: 型錄單價0、go.monthly_usage為null〔與iceman-contributor-free同形〕但id不帶free、會訓練、限地區, 費用型態與可用性須以已訂閱之金鑰實測, 見漂移紀錄2026-12-02; 2026-12-14 dai1148c已實測通過並收錄, 見漂移紀錄2026-12-14 dai1148c。)
//     (2026-12-13重查: 未收之Go模型為32個＝對話類26＋決策類3＋嵌入類3, 上列28個為2026-12-02型錄當日之快照; 逐款見檔頭漂移紀錄2026-12-13 dai911b。)
//     (2026-12-14 dai1148c: 公開Go型錄仍37個＝已收6個＋未收31個＝對話類25＋決策類3＋嵌入類3〔上列2026-12-13之32個去掉beam-contributor〕。)
//     (2026-12-01型錄時之未收27個: 同上清單去掉beam-contributor; 差異見漂移紀錄2026-12-02。)
//     (2026-11-30型錄時之未收27個: 同上清單去掉beam-contributor、hy4-flash、step-5, 另有kimi-k2.7-code、step-5-preview〔此二者2026-12-01已不在型錄〕; 差異見漂移紀錄2026-12-01。)
//     (2026-11-10型錄時之未收22個: kimi-k3／k3.1-pro、glm-5.3／5.2、gpt-6-luna／5.6-luna、claude-haiku-5-5、gemini-4-argon、grok-4.7、deepseek-v4-pro、qwen3.8-max／3.7-plus、minimax-m3、
//     longcat-2.0、longcat-2.5-free、hy3／hy4／hy4-preview、step-5-preview、mimo-v2.6-pro、kimi-k2.7-code、muse-spark-1.2-contributor; 差異見漂移紀錄2026-11-30。)
//     【Claude Haiku 5.5之使用端實測(使用端實測, 主控2026-12-09; 非本套件實測; 未收為條目)】Go之claude-haiku-5-5(Go月額$15)做一次實作類任務(同一工作樹改碼、跑測試): 183步中181步之脈絡逾100K token(最大607K),
//       落在逾100K之分級價、以快取讀取為主; opencode估計約$5.90(快取讀取75.4M token約$3.77、輸出含推理約$1.24、快取寫入約$0.89);
//       兩把金鑰之5小時窗各於opencode估約$2.89、$3.01時到頂(合計約$5.90; 月額$15之20%＝$3, 相符)。
//       長脈絡之實作類任務以Haiku跑, 月額$15使一次實作即可耗盡5小時窗; 同題DeepSeek V4.1 Flash一整輪約耗1個月額百分點。呼叫端要用Haiku跑實作類任務者先估脈絡與輪數, 不宜只看單價。
//     【2026-12-09 Go型錄新見(本輪不收為條目)】主控2026-12-09 13:2x匿名GET Go模型清單端點(/inference/go/v1/models, 與/zen/go/v1/models同)列36個id, 含hy4-flash、hy4、glm-5.4、claude-haiku-5-5(完整清單本輪未重抓, 本套件未連網核對);
//       其中glm-5.4為2026-12-02未收清單所無者(Console Go頁表列「GLM-5.4 New」, Go $15／Go Plus $60); hy4、hy4-flash已在2026-12-02未收清單(Console Go頁表列「Hy4」Go $60／Go Plus $240、「Hy4 flash New」Go $100／Go Plus $200)。
//       hy4-flash待使用端第1042項(排程)之實測後另議; 三者本輪均不收。
//     【Go型錄漂移紀錄】2026-11-07(主控任務20261107120446之ke339; 提出端Gitea #92匿名GET實查30個, 本機同日匿名GET複查屬實:
//       公開型錄30個＝當日已收9個＋未收21個, 逐一對得上): 新增hy4(release 2026-11-04, 月額$60／$240／$65, 不訓練、保留0天, 未收)與
//       crouton-alpha-free(release 2026-11-03, 限時免費; 當日收錄為ocgo:條目, 已於2026-11-10下架並自目錄移除, 見下一則);
//       下架mimo-v2.5、mimo-v2.5-pro(公開型錄已無; 官方月額表與隱私表仍列, 屬文件落後; 帶金鑰注入之CLI型錄`opencode models opencode-go --refresh --verbose`仍列32個＝公開30＋此二者, 未呼叫驗證)。
//       Go型錄沒有Claude Sonnet, Claude只有claude-haiku-5-5(Go方案月額$15)。本機opencode 1.19.5之型錄快取舊時不認新模型(2026-11-07實測: 未refresh時`opencode models opencode-go --verbose`不列當日新增之crouton-alpha-free,
//       依條目呼叫1.6～3.5秒即Exit code 1〔stderr未取得, 與上列ProviderModelNotFoundError約1.7秒同形, 屬推定〕), 以`opencode models opencode-go --refresh`更新後即可。
//     【Go型錄漂移紀錄】2026-11-10(主控任務20261110193329之da405; 主控跟跑測試連網守門 test/api-providersOpencodeGo.test.mjs 紅燈, 本機同日匿名GET實查):
//       公開Go型錄30個(2026-11-10 11:34 UTC), 已無crouton-alpha-free; 官方Go頁〈Usage limits〉表與/zen/v1/models(84個)亦無crouton／alpha字樣之model——上游下架或改名,
//       無可判定之後繼者(名稱無對應、不以名稱推測為改名), 依R-OCGO-1⑩(免費期模型會下架)自目錄移除ocgo:opencode-go/crouton-alpha-free, 條目總數38 → 37(ocgo:共9 → 8條); 其餘條目內容與排序零改動。
//       同日型錄新增longcat-2.5-free(release 2026-11-02, 價格全0, context 1000000、輸出262144; 官方Go頁列為Unlimited限時免費, Regions須選Global): 未做本機金絲雀, 依R-OCGO-1⑩不收。
//       公開型錄30個＝已收8個＋未收22個, 逐一對得上。
//     【Go型錄漂移紀錄】2026-11-30(主控任務20261130113736之da762c; 主控提供OPENCODE_GO_KEYS 2把, 只以readEnvFile讀入記憶體, 紀錄只留序號key#1／key#2):
//       公開Go型錄37個(匿名GET, 2026-11-30 04:5x UTC)＝已收10個＋未收27個(對話類21＋決策類3＋嵌入類3), 逐一對得上; 帶金鑰注入之CLI型錄(opencode 1.19.6 `--refresh --verbose`)31個＝公開37去掉決策與嵌入類6個。
//       相較2026-11-10: 新增hungerg-free(release 2026-11-24)、hy4-flash-free(2026-11-16)、qwen4-max、longcat-2.5(付費; 官方: 中國托管、Regions須選Global)與決策、嵌入類6個; 下架glm-5.2、longcat-2.0、longcat-2.5-free;
//       含free者恰4個: beam-free、hungerg-free、hy4-flash-free、iceman-contributor-free(與Console之Go〈Models〉Free頁一致)。
//       用量(opencodeGoUsage, 不呼叫模型): key#1之monthly為status 'rate-limited'、percent 100(至2026-12-03T09:36Z), rolling／weekly 0%——本機首次見到 'rate-limited' 狀態字; key#2三視窗皆 'ok'(11%／4%／19%)。
//       遞補層換把之實證: 經resolveProviders({ env, pick })＋dispatchAiFallback(quotaGate預設開)之20次中19次皆先發quota-skip(keyIndex 0、source 'usage-api'、windows monthly 100)、再try／ok或失敗於keyIndex 1, 無quota-gate-error。
//       實測(條目原樣, 逾時120秒、validate 'nonempty'、OPENCODE_DISABLE_CLAUDE_CODE=1, 皆於UTC+8 13:00前後之離峰): beam-free、deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free簡答成交(5.0～7.0s);
//       minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor皆4.3～5.4s即「Model access is disabled. Change model access at …/go.」(見上錯誤字樣對照; 既有條目不移除, 待裁示);
//       deepseek-v4.1-flash另推理題、read、寫檔金絲雀(被擋未落地)皆過; hungerg-free、hy4-flash-free簡答、推理題、read、寫檔金絲雀(被擋未落地)皆過 → 依R-OCGO-1⑩收錄(脈絡長度未測, 不送大脈絡)。
//       另以quotaGate:false於到頂之key#1簡答beam-free 1次6.9s成功(月視窗到頂之金鑰上, 該次該模型仍可用; 5小時、週視窗到頂時未測; R-OCGO-5)。外部呼叫合計20次(另opencodeGoUsage與`opencode models`之不呼叫模型之查詢)。
//       官方Go頁網址由 /v2/docs/console/go/ 改為 /docs/console/go/(301轉址; 上列權威來源之舊網址仍可達), 且該頁已載用量端點(GET /inference/go/v1/usage, 回應形狀同opencodeGoUsage所驗,
//       含 'rate-limited' 狀態字、401無效金鑰、403 EntitlementError)——本檔與opencodeGoUsage.mjs之「官方文件未載」句為2026-11-03之事實, 已於2026-12-14(dai1158第767項)依官方頁原文改寫(本檔上方「三視窗之查詢端點」句與opencodeGoUsage.mjs檔頭)。
//       條目總數41 → 43(ocgo:共8 → 10條); 未設OPENCODE_GO_KEYS者仍為33條; 既有條目之id、欄位與相對順序零改動。
//     【Go型錄漂移紀錄】2026-12-01(主控任務20261201135047之dai799; 起因: 主控12:08全庫連動之跟跑測試, 連網守門 test/api-providersOpencodeGo.test.mjs 紅燈,
//       缺ocgo:opencode-go/hungerg-free與ocgo:opencode-go/hy4-flash-free; 本機同日匿名GET實查, 不帶金鑰、不呼叫模型):
//       公開Go型錄35個(2026-12-01 05:53 UTC), 含free者只剩beam-free、iceman-contributor-free, 已無hungerg-free、hy4-flash-free(兩者11-30收錄時仍列)。
//       相較2026-11-30: 新增hy4-flash(付費; release 2026-11-30, 月額$100／$200／$105, 單價$0.07/$0.281, go.training false、go.zdr true; context 1048576〔input 983040〕、輸出65536、檔位none/high, 欄位與hy4-flash-free同形)、
//       step-5(付費; release 2026-11-30); 下架hungerg-free、hy4-flash-free、kimi-k2.7-code、step-5-preview(後二者目錄本無)。
//       models.dev之opencode-go: hungerg-free標status deprecated、hy4-flash-free已不列; 官方Go頁(/docs/console/go/)之靜態頁不載模型名(客戶端渲染), 無從佐證。
//       hungerg無後繼者(型錄無hungerg字樣); hy4-flash疑為hy4-flash-free免費期結束後之付費款, 但依R-OCGO-1⑩不以名稱推測為改名、收付費款須以已訂閱之金鑰實測, 本輪不得使用金鑰 → 不收(列入未收)。
//       依R-OCGO-1⑩(免費期模型會下架; 同2026-11-10 crouton-alpha-free之先例)自目錄移除兩條, 條目總數43 → 41(ocgo:共10 → 8條); 未設OPENCODE_GO_KEYS者仍為33條; 其餘條目之id、內容與順序零改動。
//       未對下架id以真模型呼叫驗證(本輪禁用金鑰; 下架判準⑩之「依條目呼叫回ProviderModelNotFoundError」仍屬推定)。公開型錄35個＝已收8個＋未收27個, 逐一對得上(一次性腳本核對, 不入版控)。
//       Console方案之oc:opencode/hy4-flash-free(同模型、匿名免費池)不受影響: 同日`opencode models --refresh`兩次與匿名/zen/v1/models(109個)皆仍列(見檔頭zen免費模型清單段之2026-12-01複核)。
//     【Go型錄漂移紀錄】2026-12-02(主控任務20261202110008之dai807; 起因: 主控08:57全庫連動之跟跑測試2 failing, 兩案皆連網守門——
//       test/api-providersOpencodeGo.test.mjs〔ocgo:opencode-go/beam-free不在官方Go型錄〕與test/api-providersOpencodeFree.test.mjs〔oc:opencode/beam-free不在當日opencode models〕; 本機同日匿名GET實查, 不帶金鑰、不呼叫模型):
//       公開Go型錄35個(2026-12-02 03:02 UTC), 含free者只剩iceman-contributor-free, 已無beam-free; 公開Console型錄(/zen/v1/models)108個, 無任何beam字樣, 含free者(含big-pickle)10個皆為目錄已收者(oc:9條＋zen:jev-1.13-free)。
//       相較2026-12-01: 下架beam-free; 新增beam-contributor(release 2026-12-01, canonical_id reflection/beam-1.0-501b-a23b, 推理、context 1048576、輸出131072、僅文字、檔位low~max;
//       型錄單價(cost.text)輸入／輸出皆0、go.monthly_usage為null〔與iceman-contributor-free同形〕、go.training true、zdr false、limited_regions true、featured true; 名稱無free字樣): 為不同id, 不以名稱推測為改名或後繼;
//       其費用型態(免費期或訂閱外計費)與可用性須以已訂閱之金鑰實測才能判定, 本輪禁用金鑰與呼叫模型 → 依R-OCGO-1⑩不收(列入未收, 公開型錄35個＝已收7個＋未收28個, 一次性腳本核對集合相等, 不入版控; 2026-12-13重查時為37個＝已收5個＋未收32個, 見漂移紀錄2026-12-13 dai911b)。
//       本機`opencode models opencode --refresh`(opencode 1.19.6; 含一次--verbose)兩次輸出皆無beam字樣; `filterOpencodeFree(providers, { refresh: true })`兩次皆成功, removed恰為oc:opencode/beam-free、uncatalogued只有tidepool-alpha-free。
//       依R-OCGO-1⑩與R-OCFREE-2①(「已自清單消失」條件成立; 「依條目呼叫即失敗」條件本輪禁呼模型而未驗)自目錄移除兩條——ocgo:opencode-go/beam-free(2026-11-03 da65收錄)與oc:opencode/beam-free(2026-10-18收錄):
//       內建條目總數41 → 39(ocgo:共8 → 7條、oc:opencode/*共10 → 9條); 未設OPENCODE_GO_KEYS者33 → 32條; 其餘條目之id、內容與相對順序零改動。
//       移除前之實測摘要(歷史, 原載於兩條目註解): oc:路徑(opencode 1.19.3、variant high、匿名、2026-10-18/23)——release_date 2026-10-05、context 1048576、輸出131072、檔位low~max;
//         簡答4.9s、推理題4.4s答對、read工具6.3s正確、寫檔金絲雀被OC_READONLY擋下未落地; 〈Privacy〉輸入不用於訓練、保留30天; 脈絡以針在乾草堆(本機覆寫limit令伺服器自判)總token 499775／799358／949411／1039300皆答對(14～33s),
//         1099300時伺服器明確回「maximum context length is 1048576 tokens」; 匿名與第1把金鑰REST各2次皆403 FreeTierError(故無zen:版)。
//         ocgo:路徑(opencode 1.19.5、2026-11-03/07)——簡答5.5s與6.1s、推理題4.9s答對(54)、read 6.0s正確、寫檔金絲雀6.6s被擋、約84.5萬token(依iceman同文以2.96字元/token估算)答對29.7s、用量三視窗前後不變(Unlimited不計額度);
//         2026-11-30 da762c重驗簡答7.0s, 並於月視窗已到頂之key#1以quotaGate:false簡答6.9s成功(免費期模型於到頂金鑰上仍可呼叫, R-OCGO-5)。官方: Free(limited time)、Unlimited、不訓練、保留30天、限地區。
//       未對下架id以真模型呼叫驗證(本輪禁用金鑰、不呼叫模型; 下架判準⑩之「依條目呼叫回ProviderModelNotFoundError」仍屬推定)。
//       Console方案其餘oc:opencode/*(9條)皆仍在匿名/zen/v1/models與opencode models清單、zen:jev-1.13-free仍在匿名/zen/v1/models, 零改動。
//
//   ★ 官方月額表〔Console Go頁 https://opencode.ai/console/go 之Limits分頁(伺服器端渲染、匿名GET可讀), 2026-12-09抄錄(14:0x快照, 30個模型); 未實測, 依官方表; 單位: Est. requests / 5 hr＝每5小時估計請求數, Monthly limit＝美元/月, 各分Go／Go Plus〕 ★
//     本表無Go Teams欄(同頁結構化資料仍列OpenCode Go Teams $20/人/月之方案; 頁面另有Individuals／Teams切換, Teams側是否另有表, 快照未載、未核)。全部Go模型共用同一組額度, 各列為「只用該模型時」之上限(見★用量與額度★)。「∞」＝無上限。
//     以下30列為快照逐列原文(列名之New／Limited time／Contributor／Free／Limited regions為頁面徽章字樣; 守門測試逐列比對):
//       | Model | Est. requests / 5 hr | Monthly limit |
//       | Kimi K3 | Go: 98; Go Plus: 392 | Go: $15; Go Plus: $60 |
//       | Gemini 4 Argon | Go: 142; Go Plus: 566 | Go: $15; Go Plus: $60 |
//       | Qwen3.8 Max | Go: 162; Go Plus: 647 | Go: $15; Go Plus: $60 |
//       | Grok 4.7 | Go: 169; Go Plus: 676 | Go: $15; Go Plus: $60 |
//       | GLM-5.4 New | Go: 198; Go Plus: 792 | Go: $15; Go Plus: $60 |
//       | Qwen4 Max | Go: 463; Go Plus: 1,850 | Go: $15; Go Plus: $60 |
//       | Kimi K3.1 Pro | Go: 588; Go Plus: 1,180 | Go: $60; Go Plus: $120 |
//       | MiniMax M4 New | Go: 790; Go Plus: 3,160 | Go: $15; Go Plus: $60 |
//       | DeepSeek V4 Pro | Go: 1,040; Go Plus: 4,180 | Go: $15; Go Plus: $60 |
//       | Step 5 New Limited time | Go: 1,700; Go Plus: 5,110 | Go: $60; Go Plus: $180 |
//       | GPT-5.6 Luna | Go: 2,050; Go Plus: 8,200 | Go: $15; Go Plus: $60 |
//       | GLM-5.3 | Go: 2,640; Go Plus: 5,280 | Go: $200; Go Plus: $400 |
//       | Hy4 | Go: 2,710; Go Plus: 10,800 | Go: $60; Go Plus: $240 |
//       | MiniMax-M3 | Go: 3,210; Go Plus: 9,620 | Go: $60; Go Plus: $180 |
//       | MiMo-V2.6-Pro | Go: 3,260; Go Plus: 13,000 | Go: $15; Go Plus: $60 |
//       | Claude Haiku 5.5 | Go: 3,850; Go Plus: 15,400 | Go: $15; Go Plus: $60 |
//       | MiniMax M3.1 Flash | Go: 3,880; Go Plus: 15,500 | Go: $20; Go Plus: $80 |
//       | GPT-6 Luna | Go: 4,230; Go Plus: 16,900 | Go: $15; Go Plus: $60 |
//       | Qwen3.7 Plus | Go: 4,310; Go Plus: 12,900 | Go: $60; Go Plus: $180 |
//       | Qwen3.8 Flash | Go: 5,400; Go Plus: 16,200 | Go: $30; Go Plus: $90 |
//       | GLM-5.3-Flash | Go: 6,320; Go Plus: 18,900 | Go: $60; Go Plus: $180 |
//       | LongCat-2.5 | Go: 11,400; Go Plus: 45,700 | Go: $60; Go Plus: $240 |
//       | MiMo-V2.6-Flash | Go: 30,100; Go Plus: 60,200 | Go: $60; Go Plus: $120 |
//       | DeepSeek V4.1 Flash 1017 | Go: 43,300; Go Plus: 86,700 | Go: $100; Go Plus: $200 |
//       | Muse Spark 1.2 Contributor Limited regions | Go: 45,300; Go Plus: 90,600 | Go: $60; Go Plus: $120 |
//       | Muse Spark 1.3 Contributor Limited regions | Go: 45,300; Go Plus: 90,600 | Go: $60; Go Plus: $120 |
//       | Hy4 flash New | Go: 60,700; Go Plus: 121,000 | Go: $100; Go Plus: $200 |
//       | Beam Contributor New Limited regions · Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |
//       | Iceman Contributor Free Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |
//       | SubQ Savant 1.4 Free New Limited time | Go: ∞; Go Plus: ∞ | Go: ∞; Go Plus: ∞ |
//     漂移紀錄〔相對2026-11-07抄錄之舊表: 舊文件頁〈Usage limits〉, 三欄Go／Go Plus／Go Teams、美元/月、無每5小時估計請求數欄; 舊表共32列＝主表29列＋附註之MiMo-V2.5、MiMo-V2.5-Pro與2026-11-10複查加註之LongCat 2.5 Free; 只記差異、不重抄全表〕:
//       逐列比對(2026-12-09): 兩表皆有22列(其中金額與11-07相同19列、變動3列); 新表新增8列; 舊表有而新表已無10列; Go Teams欄消失; 新增「Est. requests / 5 hr」欄。
//       金額變動3列: GLM-5.3 Go $15 → $200(Go Plus $120 → $400); Kimi K3.1 Pro Go $15 → $60(Go Plus $60 → $120); Gemini 4 Argon Go $30 → $15(Go Plus $120 → $60; 11-07抄錄註「50%折扣至2026-11-30」)。
//       新增8列: GLM-5.4、Qwen4 Max、MiniMax M4(皆Go $15)、Step 5(限時, Go $60)、LongCat-2.5(付費, Go $60; 11-10複查時舊表只見LongCat 2.5 Free)、Hy4 flash(Go $100)、Beam Contributor(∞, 限地區·限時)、SubQ Savant 1.4 Free(∞, 限時)。
//       已無10列: GLM-5.2、Kimi K2.7 Code、LongCat-2.0、Step 5 Preview、Beam Free、Hy4 preview、Hy3、MiMo-V2.5、MiMo-V2.5-Pro、LongCat 2.5 Free(Iceman Contributor Free仍在表、仍為∞)。
//     其餘付費Go模型維持R-OCFREE-2「實測不到者不收」, 本機不對付費模型多次發請求; 上表供呼叫端依月額選extraProviders自帶條目, 非本套件實測值。
//
//   ★ 用量端點之限制 ★ 用量端點(opencodeGoUsage／goQuotaGate所用)只回該把金鑰「整把」之三視窗百分比(rolling／weekly／monthly), 無逐模型分項:
//     〔2026-12-09更正〕本段原(2026-11-07)寫「官方月額逐模型獨立」, 與官方現載不符: Console Go頁(2026-12-09)載「All Go models draw on the same limits」, FAQ載「Go includes open-weight models that draw from shared 5-hour, weekly, and monthly limits.
//     Each model's published limits assume using it exclusively.」——即全部Go模型共用同一組5小時／週／月額度, 各模型所列為只用該模型時之上限; 據此整把金鑰之單一百分比應即該共用額度之用量(推論, 未另以多模型混用實測)。依「逐模型獨立」推得之句子逐句複核如下:
//     ①quotaGate以單一百分比(任一視窗≥95)擋該把金鑰之全部ocgo:條目——行為不變, 且與額度共用相符(共用額度到頂時該把金鑰之付費Go模型皆受限), 不是「各模型獨立之額度被一併誤擋」之限制;
//     ②「無從得知是哪個模型用掉額度」(提出端2026-11-07實查: rolling 0%、weekly 50%、monthly 25%, 無法歸因到模型)——仍屬實(端點無逐模型分項), 但額度本即共用, 並非缺陷; 要歸因須由呼叫端自行記錄各次呼叫之模型與用量(端點不提供);
//     ③Unlimited之免費期模型(iceman-contributor-free; 本表列為「∞」, 舊文件頁2026-11-07標示「不計額度」; 是否計入該共用額度未核實), 但該把金鑰因付費模型被擋時, 它們也一併被略過; 要單獨使用者以quotaGate:false或逐條覆寫處理——此句不依賴「逐模型獨立」, 仍成立。
//     (2026-11-30 da762c: 到頂之金鑰上以quotaGate:false呼叫beam-free成功, 即上句之「一併被略過」確有代價; 新收之hungerg-free、hy4-flash-free於公開型錄go.monthly_usage亦為null, 是否Unlimited未核實; 此二條已於2026-12-01因上游下架移除;
//     beam-free〔原為Unlimited免費期條目之一〕已於2026-12-02因上游下架移除。)
//
// ══════════════════════════════════════════════════════════════════════════════
// 【輸出上限與截斷診斷——推理模型長提示詞「回空字串／被截斷、日誌無錯誤」時必讀】(2026-11-04 da78, Gitea #78; 帳本 sgud/rule/rulebook_ocoutputcap.md R-OCGO-4)
// ══════════════════════════════════════════════════════════════════════════════
//
//   註記: 〔假服務〕＝以本機自建127.0.0.1之OpenAI相容服務攔截opencode 1.19.5實際送出之請求(不花額度, test/api-opencodeOutputCap.test.mjs可重跑);
//         〔Go實測〕＝2026-11-04以已訂閱Go之金鑰實呼(共6次呼叫; 提示詞約3萬字元之合成算術推理任務、--variant high; 證據夾見帳本); 其餘為未查證。
//
//   ★ 症狀 ★ 推理模型(Go、免費池皆可能)配高檔位(--variant high)跑長提示詞(實測約3萬字元)時: 結果ok:true、離開碼0、stdout為空字串(或只有半截文字/半截JSON)、
//     stderr只有「> agent · model」標頭、opencode日誌(--print-logs)無ERROR。呼叫端只看到validate失敗或(提示詞更重時)逾時,
//     容易誤歸為「模型能力／格式問題」而一再重試或降檔位。〔Go實測〕glm-5.3-flash與deepseek-v4.1-flash在預設上限下皆如此: 365～410秒後回空字串。
//
//   ★ 根因 ★ 單次回應輸出上限是opencode「CLI端」的預設值32,000 token, 不是Go閘道、也不是模型型錄之limit.output:
//     opencode以min(型錄limit.output, 環境變數OPENCODE_EXPERIMENTAL_OUTPUT_TOKEN_MAX或預設32000)作為請求之max_tokens, 推理模型之reasoning與output共用此額度。
//     〔假服務〕未設環境變數: 型錄output 384000／131072 → max_tokens 32000, 型錄8000 → 8000; 設64000: 384000／131072 → 64000, 8000 → 8000; 設200000且型錄131072 → 131072;
//       環境變數為'0'、'-5'、''、'abc'、'64000.5'時CLI靜默忽略而回32000('1e5'則為100000)。
//     〔Go實測〕預設上限: glm、deepseek皆finish=length、reasoning恰32000、output 0; 設上限3000(deepseek): finish=length、reasoning恰3000(閘道照單全收CLI給的max_tokens);
//       設上限128000: glm finish=stop(reasoning 32768＋output 1137), deepseek finish=stop(reasoning 70358＋output 964)——同一提示詞、同一檔位, 只差上限。
//     檔位越高reasoning越長、正文越易被擠光; 提示詞越長、需推理處越多越易中。issue #78原稱「32,000是閘道限制(或CLI端, 未查證)」, 實測為CLI端預設。
//
//   ★ 診斷 ★ 預設格式下回應「為何結束」不可見, 只有session紀錄看得到: ①`opencode session list --format json`(依時間列出id／title／directory)取得sessionID,
//     或直接用`opencode run --format json`(stdout每行一個事件, 皆帶sessionID); ②`opencode export <sessionID>`: 看assistant訊息之finish與tokens(reasoning／output),
//     finish為length且reasoning＋output＝上限(預設32000)即中。`--format json`之step_finish事件(part.reason／part.tokens)是同一份資訊, dispatchOpencode的detectTruncation即據此判定(見其檔頭)。
//
//   ★ 處置(本套件已做) ★
//     ①dispatchOpencode預設把上限調為128000(opt.outputTokenMax可覆寫; 呼叫端環境已設有效值者保留, 優先序與無效值規則見outputTokenMax.mjs檔頭), 實際仍受型錄limit.output約束。
//       「思考強度一律high」原則維持, 不以降檔位(--variant low)當解法: 本案是上限不足, 不是檔位過高; 降檔位只在實測顯示調高上限後仍不可用的模型才逐條處理(目前無)。
//     ②4條ocgo:條目帶detectTruncation: true(2026-12-24移除subq-savant-1.4-free前為5條; 2026-12-17 da1295移除muse-ember-1.1-free前為6條)——最後一步終止原因為length時回報errorType 'incomplete'(truncated:true、finishReason、tokens)而非靜默成功, 且不驗證、不重試(確定性),
//       dispatchAiFallback依truncated旗標整組跳過、換下一個條目。oc:條目未開(行為不變); 呼叫端可自行在條目或patch加detectTruncation: true。
//     ③context 262144級且型錄輸出上限逾32000之條目明給outputTokenMax: 32000(現為oc:opencode/nemotron-3.5-lightning-free、oc:opencode/flint-v1.1-free、oc:opencode/iceman-free、ocgo:opencode-go/iceman-contributor-free四條):
//       伺服器以「輸入 + max_tokens ≤ context」驗請求, 上限每調高N token可用輸入約少N token, 條目註記之「輸入實際上限約23萬token」即以32000預留計算(262144扣32000); 要長輸出者以patch覆寫。
//       (沿革: 2026-11-04立時為三條〔含其後已下架之oc:opencode/flint-40b-free〕; 2026-11-30 da762新增oc:opencode/iceman-free〔輸出上限131072, 其輸入實際上限未實測〕同理明給32000而為四條; 2026-12-10 dai1063下架flint-40b-free後為三條; 2026-12-13 dai1139新增oc:opencode/flint-v1.1-free〔context 262144、輸出262144, 另一個id、非flint-40b-free改名〕同理明給32000而為四條)
//     ④調高上限後單次呼叫可能更久、更耗額度: 〔Go實測〕3萬字元提示詞+high, glm 382秒(34K token)、deepseek 511秒(71K token); 本套件預設timeoutMs 300000不夠, 呼叫端須自行給足(建議≥900000);
//       上限本身不延長逾時; 額度只計實際產出之token(調高上限本身不扣額度, 但以前被截掉的長推理現在會完整產出)。不要以加大timeoutMs當截斷對策(回應早已結束), 也不要重試同一請求(確定性)。
//
//   ★ 仍未查證 ★ ①其餘ocgo:模型(iceman-contributor-free; 原列之minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor四條已於2026-12-13 dai1139c自目錄移除, muse-ember-1.1-free已於2026-12-17 da1295自目錄移除, subq-savant-1.4-free已於2026-12-24自目錄移除)於128000上限之接受度與耗時未實測(僅glm、deepseek實測);
//     ②oc:免費池條目調高上限後之行為未實測(型錄上限內之max_tokens理應被接受; 免費池可能另有token額度規則); ③Console／Zen REST類條目不受此限(REST轉接器自帶max_tokens);
//     ④content_filter: opencode不以step_finish呈現而是error事件＋離開碼1(假服務), 故不會被判為截斷, 屬一般exec失敗; ⑤上述數字隨提示詞與模型版本而異, 只代表2026-11-04該合成提示詞之量級。
//
// 【zen免費模型清單為「更新日快照」, 不保證即為當前狀態】zen:系收錄起於2026-08-21
//   經GET https://opencode.ai/zen/v1/models 查得之免費模型(*-free), 其後之增刪見本段漂移紀錄(最近一次2026-09-24), 不做好用篩選——
//   新模型會上線、舊模型可能下架或限流, 且各模型能力/速度/輸出習慣差異極大
//   (各條目註解記錄已測特性), 由呼叫端自行評估選用; 要查當前清單, 以OPENCODE_KEYS
//   打上述/models端點即可。暫時打不通的條目(限流/額度/上游中斷)依本套件哲學保留不移除:
//   恢復的偵測就是下次再打一次, 代價僅一次快速失敗(fallback/cooldownMs即為此而生);
//   但「端點種類不符」(如上述muse-spark走/responses)屬結構性錯配而非暫時失敗, 不適用此哲學。
//   2026-09-03複查之漂移: 新增muse-spark-1.3-contributor-free(端點為/responses,
//   同日新增api-openai-responses轉接器後已收錄zen:版, 另亦收其opencode CLI版)
//   與ling-3.0-flash-fin-free(已收錄, 上游時斷時續詳見該條); zen:x-preview-f-free與zen:hy3-free已自本檔移除——兩者同時滿足
//   「不在/models清單」與「實測回401」兩條件, 屬服務端已下架而非暫時限流,
//   留著只會讓全取者每輪空耗兩次快速失敗。
//   2026-09-17~18之漂移(union-alpha, 收錄後隔日即移除, 記此以免下次又走一遍):
//     17日官方文件列Union Alpha Free(限時免費之stealth模型, 端點/messages), opencode CLI清單有
//     opencode/union-alpha, 以匿名免費存取實測6.8~7.0s成功, 故收oc:版(REST因403 FreeTierError不收);
//     18日該模型揭曉為Pareto 26.9並提前結束免費測試、轉付費接入, 同日複查: zen /models與
//     `opencode models opencode --refresh`皆已無此id, 匿名呼叫連3次回UnknownError(Unexpected server error),
//     同時滿足「不在清單」與「實測失敗」兩條件(同x-preview-f-free/hy3-free之先例), 故自本檔移除。
//     日後若要接其付費版, 須另備付費金鑰並確認端點(/messages為本套件尚無之kind)。
//   2026-09-22之漂移: 新增oc:opencode/mimo-v2.6-flash-free(CLI清單已有, 匿名實測7.0s)
//     與zen:jev-1.13-free(端點/systemone, 詳該條); jev無法經CLI呼叫(非對話模型, 不在opencode models清單,
//     實測UnknownError)。
//   big-pickle之收錄經過(2026-09-22, 記此以免再繞一圈): 先因「id不帶*-free後綴」被判為付費而不收,
//     後以原始HTML逐列核對v1與v2文件之〈Pricing〉表, 兩份皆列「Big Pickle | Free | Free | Free | -」,
//     說明亦為「Big Pickle is a stealth model that's free on OpenCode for a limited time」, 同日匿名CLI
//     實測7.1s可用, 據此收錄oc:版。教訓: 〈Models〉表(名稱/id/端點/SDK)不含價格欄, 只看該表看不出免費;
//     *-free命名並非可靠之免費判準(big-pickle即反例), 判免費一律看〈Pricing〉表。
//     官方〈Privacy〉原文(2026-12-13讀取)見各條目註解; 免費模型是否可送何種資料由使用端自行決定, 本套件不代為取捨。
//   2026-09-22移除deepseek-v4-flash-free之兩條目(oc:與zen:, 使用者指示): v1文件已無此id(僅列付費版
//     deepseek-v4-flash $0.14/$0.28、v4-pro、v4.1-flash、v4-flash-vision-exp); v2文件雖仍列其為Free,
//     但zen /models與CLI catalog皆無, 實測CLI回UnknownError、REST回400「Model is unavailable.」
//     ——即v2頁該列為過期資料, 免費變體已終止而非暫時限流。
//   2026-09-22移除zen:laguna-s-2.1-free(同上兩條件: 不在/models清單且實測400 Model is unavailable;
//     v2文件仍列其為Free亦屬過期)。註: poolside之兩條目(oc:poolside/與poolside:)走Poolside官方端點,
//     與此zen轉售條目無關, 實測仍可用故保留(2026-11-21起不成立, 見該日漂移紀錄: 兩條目已移除)。
//   2026-09-22移除全部「對話型免費模型之zen:REST條目」共6條(使用者指示): zen:muse-spark-1.2與1.3
//     (/responses)、zen:mimo-v2.5-free、zen:ling-3.0-flash-fin-free、zen:nemotron-3-ultra-free、
//     zen:nemotron-3.5-lightning-free(/chat/completions)。理由: 自2026-09-17之免費層閘門起,
//     此6條當日逐條實測一律403 FreeTierError(每條兩把金鑰各試一次, 全取遞補每輪多耗5.05s),
//     且維護者已明示為刻意政策而非故障, 故不適用「暫時失敗保留」之哲學。同模型之CLI版(oc:opencode/*)
//     不受影響且已收錄, 能力覆蓋相同。日後政策放寬時, 依檔頭收錄檢核重新收錄即可(端點種類見端點表)。
//     副作用: 移除後預設清單已無api-openai-responses之條目(該kind仍受支援, 僅無預設條目)。
//   2026-09-24之漂移: 新增space-bunny-free之兩條目(oc:與zen:, 使用者指示)。官方v1/v2文件〈Pricing〉全Free,
//     說明為限時免費之stealth推理模型(供應商零保留、不以資料訓練), 端點/chat/completions; CLI清單與/zen/v1/models皆有。
//     與其他對話型免費模型不同, 其REST未被免費層閘門擋下(匿名與帶金鑰皆200), 故兩路皆收; 實測數據見兩條目註解。
//   2026-10-03之漂移: 新增oc:opencode/ling-3.1-flash-free、longcat-2.5-preview-free、fledge-alpha-free三條(使用者指示)。
//     三者官方v1/v2文件〈Pricing〉皆Free、端點/chat/completions, CLI清單(--refresh)與/zen/v1/models皆有;
//     REST三者皆403 FreeTierError(匿名與第1把金鑰各2次; 同時段zen:space-bunny-free仍200, 證閘門逐模型套用), 故只收oc:版。
//     同日移除oc:opencode/muse-spark-1.2-contributor-free(使用者指示): 已自CLI目錄(--refresh)消失, 匿名CLI呼叫持續回
//     UnknownError「Unexpected server error」(2026-09-30起累計4次, 每次2~4s即敗, 帶不帶--variant皆同, 同時段1.3正常)。
//     /zen/v1/models雖仍列(未同時滿足先例之兩條件), 惟CLI為其唯一收錄路徑(zen:版已於09-22移除)且已不可用,
//     留著只會讓全取者每輪空耗一次失敗。日後CLI目錄重新列出且實測可通時, 依收錄檢核重收即可。
//   2026-10-13之漂移(opencode 1.18.35):
//     新增oc:opencode/cat-jam-free、step-5-preview-free兩條(使用者指示): 官方文件〈Pricing〉皆Free、端點/chat/completions,
//     CLI清單(--refresh)與/models皆有; REST兩者皆403 FreeTierError(新舊基底×匿名/第1把金鑰各2次), 故只收oc:版。
//     未收exo-free(使用者同時詢問): CLI清單與官方文件仍列, 但不在/models清單, REST回410 ModelDeprecated、
//     CLI回「Model exo-free has been deprecated」(各4次)——伺服器端已下架。
//     移除oc:opencode/fledge-alpha-free: 已自CLI清單、/models與官方文件消失, 依其條目呼叫連2次UnknownError
//     (同時滿足先例之兩條件; 10-03收錄時已註明alpha限時免費可能提前結束)。
//     移除zen:space-bunny-free: 免費層閘門之例外已收回(見閘門段), 屬政策性失效而非暫時故障, 依2026-09-22之原則不保留;
//     同模型之oc:版不受影響且仍收錄。日後政策放寬時依收錄檢核重收即可。
//     端點基底改名為/inference/v1(見權威來源段); zen:jev-1.13-free同日改用新基底。
//   2026-10-18之漂移(opencode 1.19.3):
//     新增oc:opencode/beam-free(使用者指示): 官方文件〈Pricing〉Free、端點/chat/completions, CLI清單(--refresh)有;
//     REST匿名與第1把金鑰各2次皆403 FreeTierError, 故只收oc:版(實測數據見該條)。
//     移除oc:opencode/muse-spark-1.3-contributor-free: 已自CLI清單(--refresh)消失, 匿名CLI呼叫1.8s即敗(Exit code 1);
//     官方文件〈Models〉〈Pricing〉改列付費之muse-spark-1.3($1.25/$4.25)、免費段已無muse——免費變體終止而非暫時故障。
//     日後免費變體重新上架且實測可通時, 依收錄檢核重收即可。
//     同日稍晚(使用者指示)新增oc:opencode/deepseek-v4.1-flash-free、glm-5.3-flash-free: 官方文件〈Pricing〉皆Free、
//     端點/chat/completions, CLI清單(--refresh)有; REST匿名與第1把金鑰各2次皆403 FreeTierError, 故只收oc:版(實測見兩條)。
//     移除oc:opencode/ling-3.1-flash-free、cat-jam-free、step-5-preview-free: 三者皆已自CLI清單(--refresh)與官方文件消失,
//     依條目呼叫各2次皆1.8~1.9s即回UnknownError「Unexpected server error」(同時滿足先例之兩條件)。
//     同日再新增oc:opencode/nemotron-3-ultra-free、nemotron-3.5-lightning-free、nemotron-3.5-super-vl-free(使用者指示):
//     官方文件〈Pricing〉皆Free、端點/chat/completions, CLI清單(--refresh)有; REST匿名與第1把金鑰各2次皆403 FreeTierError,
//     故只收oc:版(實測見三條)。使用者告知三者額度少且慢, 故排在opencode免費條目之末。
//     同日再以oc:opencode/minimax-m3.1-flash-free取代oc:opencode/space-bunny-free(使用者指示: 同一模型恢復真名):
//     space-bunny已自CLI清單(--refresh)與官方文件消失, 依條目呼叫2次皆約2s即回UnknownError; 新條目置於原位(實測見該條)。
//   2026-10-30之漂移(opencode 1.19.5; 提出端: Gitea issue #25, 使用端 2026-10-29以免費席位重評時發現):
//     移除oc:opencode/minimax-m3.1-flash-free、longcat-2.5-preview-free、nemotron-3-ultra-free三條: 當日重查(`opencode models`兩次與`opencode models opencode --refresh`
//     皆不列; 依條目欄位以dispatchOpencode各呼叫2次共6次, 皆1.45~1.60s即回Exit code 1之UnknownError「Unexpected server error」, 離開碼1)——
//     「已自CLI清單消失」與「依條目呼叫約2s即回UnknownError」兩條件同時滿足(同先例)。minimax-m3.1-flash-free之匿名REST同日另回400
//     「Upstream request failed: Model is unavailable.」。注意nemotron-3-ultra-free: 當日第1次手動`opencode models`(不帶--refresh)仍列了它, 其後兩次與--refresh後皆不列,
//     而依條目呼叫在第1次列出後約1分鐘內即已失敗——`opencode models`有本機快取, 清單與上游狀態不同步時「有列」不等於「能用」(下游以filterOpencodeFree({ refresh: true })取最新事實)。
//     新增oc:opencode/flint-40b-free(CLI目錄有、release_date 2026-10-21; 依條目慣例實測後收, 數據見該條)。
//     日後免費變體重新上架且實測可通時, 依收錄檢核重收即可。
//     新增匯出函式filterOpencodeFree(src/filterOpencodeFree.mjs): 以`opencode models`過濾本目錄之opencode免費條目, 令「能不能用一律以`opencode models`加實測為準」之判準有工具可用
//     (下游組遞補鏈或評比名單前對一次; 查詢失敗回明確錯誤狀態, 不得被當成「全部下架」); 連網守門test/api-providersOpencodeFree.test.mjs於`npm test`時對當日清單比對。
//   2026-11-03之漂移(opencode 1.19.5; 提出端: Gitea issue #63, 使用端, 使用者另提供當日可用免費清單; 主控任務20261103173524之da63):
//     目錄零增刪, 路徑與文件對齊: zen:jev-1.13-free之baseURL自/inference/v1改為官方端點欄之/inference/systemone/v1(新路徑匿名與第1把金鑰實測200, 見該條);
//     檔頭權威來源、改名與分流、端點表、收錄檢核、診斷段依Console現況改寫(Zen已改名OpenCode Console; 429分FreeUsageLimitError與Policy budget exceeded; 補MissingSessionID)。
//     未收oc:opencode/pulse-alpha-free(使用者清單與CLI清單皆有、官方〈Models〉〈Pricing〉列Free、CLI目錄release_date 2026-11-02): 依R-OCFREE-2②須各項實測全數完成才收,
//       當日免費額度用盡致第1項「匿名CLI簡答」亦未完成(opencode 1.19.5、variant high、OC_READONLY: 120s逾時, --print-logs見Free usage limit reached);
//       推理題、read工具、寫檔金絲雀、脈絡長度皆未測(型錄1048576), 故不收, 列待辦(見sgud/state/state.md)。已做者: CLI目錄欄位(`opencode models opencode --verbose`: status active、cost全0、
//       release_date 2026-11-02、context 1048576、輸出131072、可輸入圖片、檔位low/high/max)、匿名REST 1次與對照組big-pickle皆429 FreeUsageLimitError(額度用盡下兩者無鑑別力, 不據以決定有無zen:版)。
//       另官方〈Models〉載明: 免費期間所收資料可能被保留並用於改進模型, 且歐盟、冰島、列支敦斯登、挪威、古巴、伊朗、北韓、俄羅斯、烏克蘭、委內瑞拉不可用(收錄時須於條目註解記)。
//     保留oc:opencode/nemotron-3.5-super-vl-free: `opencode models opencode --refresh`兩次(輸出相同)、匿名/inference/v1/models與官方〈Models〉頁皆仍列(R-OCFREE-2①清單消失條件不成立);
//       匿名CLI呼叫1次45s逾時並見Free usage limit(同時段對照組big-pickle亦同), 不是約2s回UnknownError(②條件亦不成立)。
//   2026-11-03稍晚之新增(opencode 1.19.5; 提出端: Gitea issue #65, 使用端; 主控任務20261103201852之da65): 新增OpenCode Go支援——
//     8條CLI類ocgo:條目(provider opencode-go、envVar OPENCODE_GO_KEYS; 詳【OpenCode Go】段與各條註解之〔本機實測〕／〔提出端〕標註)、新匯出opencodeGoUsage
//     (Go用量端點三視窗; 當時為實測所得、官方文件未載, 該頁其後已載, 見上「三視窗之查詢端點」句); 不收REST類Go條目; 既有29條零增刪、零改動(逐欄比對差異0), 條目總數29 → 37。
//   2026-11-07之漂移(opencode 1.19.5; 提出端: Gitea issue #92; 主控任務20261107120446之ke339):
//     當日曾新增1條ocgo:免費期條目(Go型錄漂移見【OpenCode Go】段〔條目與收錄〕之漂移紀錄), 條目總數37 → 38; 該條已於2026-11-10因上游下架移除(見下一則); oc:／zen:條目零增刪、零改動。
//     免費池核對(本機同日實查): 匿名GET `/zen/v1/models`(81個)單價0者共11個, 目錄免費池之8個oc:opencode/*皆仍在; `filterOpencodeFree(providers, { refresh: true })`(`opencode models opencode --refresh`列11個)
//     回removed為空、uncatalogued為3個——其一為上述已於2026-11-10下架者、另二為opencode/iceman-free、opencode/inkling-2-small-free(清單有列而目錄未收; 提出端稱「單價0共8個、無漂移」與本機查得之11個不符)。
//     此3個未收: 依R-OCFREE-2②須各項實測全數完成才收, 本輪未做, 列待辦(見sgud/state/state.md)。
//     免費額度「逐模型計」之提出端實測見上方診斷流程HTTP 429①。
//   2026-11-10之漂移(主控任務20261110193329之da405): 匿名GET `/zen/v1/models`(84個, 2026-11-10 11:34 UTC)已無上述下架者(oc:opencode/下本無同名條目, 目錄未受影響);
//     單價0者(cost.text.input／output皆0)共12個(含big-pickle), 目錄免費池之8個oc:opencode/*皆仍在清單內;
//     未收者4個——longcat-2.5-free(新)、iceman-free、inkling-2-small-free、minimax-m3.1-flash-free(2026-10-30自目錄移除後重現於清單): 皆未做R-OCFREE-2②實測, 不收。
//     以`/zen/v1/models`單價欄位核對, 未跑filterOpencodeFree; oc:／zen:條目零增刪、零改動。
//   2026-11-18之漂移(opencode 1.19.5; 主控任務20261118202733之wda530; 起因: 連網守門test/api-providersOpencodeFree.test.mjs於全庫連動跟跑轉紅):
//     移除oc:opencode/glm-5.3-flash-free: 當日重查(`opencode models opencode --refresh`列11個, 無此id; `filterOpencodeFree(providers, { refresh: true })`回removed恰此1條,
//     available為其餘7個oc:opencode/*——big-pickle、mimo-v2.6-flash-free、beam-free、deepseek-v4.1-flash-free、flint-40b-free、nemotron-3.5-lightning-free、nemotron-3.5-super-vl-free皆仍在清單內;
//     依條目欄位以dispatchOpencode呼叫2次[匿名、variant high、OC_READONLY], 皆3.0~5.2s即回Exit code 1之UnknownError「Unexpected server error」; 直呼`opencode run -m opencode/glm-5.3-flash-free`亦同)——
//     「已自CLI清單消失」與「依條目呼叫數秒內即回UnknownError」兩條件同時滿足(同先例)。內建providers 38 → 37條(oc:opencode/*由8 → 7條); 其餘條目內容與排序零改動。
//     不受影響: 付費Go路徑之同名ocgo:opencode-go/glm-5.3-flash(不同供應商、不同金鑰變數, 不在本案)。
//     清單有列而目錄未收者4個(opencode/hy4-flash-free、iceman-free、inkling-2-small-free、longcat-2.5-free): 皆未做R-OCFREE-2②實測, 不收(其中iceman-free、inkling-2-small-free、longcat-2.5-free同11-10紀錄之未收者; hy4-flash-free未見於11-10紀錄、為本輪`filterOpencodeFree`之uncatalogued, 未做任何實測; 11-10紀錄之minimax-m3.1-flash-free本輪CLI清單已不列)。
//     日後免費變體重新上架且實測可通時, 依收錄檢核重收即可。
//   2026-11-21之漂移(使用者指示; 主控任務20261121154013之dl583; 起因: 以.env之POOLSIDE_KEYS兩把金鑰直呼https://inference.poolside.ai/v1之實測):
//     移除oc:poolside/poolside/laguna-s-2.1與poolside:laguna-s-2.1兩條(poolside兩條目之全部): GET /models仍列poolside/laguna-xs-2.1、poolside/laguna-s-2.1,
//     但POST /chat/completions以poolside/laguna-s-2.1(最小請求與本檔條目原樣之body皆試, 兩把金鑰皆然)一律HTTP 400
//     「Model version qvml0p9 is deactivated. It needs to be activated before running predictions」; poolside/laguna-xs-2.1亦HTTP 400「Model version wdlvmme is deactivated…」。
//     使用端於2026-11-01已記同一現象, 故至遲11月初起即停用(至今約三週); Poolside無公開停用公告而轉售管道仍列此模型, 可能為本帳號層之停用——
//     不論何者, 以現有金鑰兩條目必失敗, 全取遞補時每輪白耗兩格, 屬結構性失效而非暫時限流, 依先例(2026-09-22之zen:laguna-s-2.1-free、2026-11-10之crouton-alpha-free)自目錄移除。
//     「/models清單仍列」不等於可用(同檔頭「文件與目錄皆列不等於可用」之又一例): 判可用須以實際POST /chat/completions為準。
//     內建providers 37 → 35條(oc:群組少1條、REST群組少1條; 群組順序oc→ocgo→agy→claude→codex→typesafe→zen→agnes→claude-api→anthropic, 其餘條目之id、內容與順序零改動)。
//   2026-11-24之漂移(opencode 1.19.5; 主控任務20261124014253之tdai3, 排程第341項): `opencode models opencode --refresh --verbose`(兩次查詢)列10個、cost皆0——目錄之7個oc:opencode/*皆仍在清單(removed為空)、
//     單價皆仍為0; 清單有列而目錄未收者3個: hy4-flash-free(release 2026-11-16)、iceman-free(2026-11-06)、tidepool-alpha-free(2026-11-18); 11-18紀錄之inkling-2-small-free與longcat-2.5-free本輪CLI清單已不列。
//     依R-OCFREE-2②逐一實測(匿名CLI簡答、推理題、read、寫檔金絲雀、目錄欄位、REST對照、脈絡長度; 外部呼叫界線內): 新增oc:opencode/hy4-flash-free(七項全過, 數據見該條)。
//     不收tidepool-alpha-free與iceman-free: 官方〈Privacy〉載明二者「During its free period, collected data is retained and used to improve the model」(資料保留且用於改進模型, 非零保留),
//       tidepool-alpha-free於得知其Privacy前已做四項CLI實測(簡答7.5s、推理題6.9s答對、read工具17.9s正確、寫檔金絲雀29.4s被擋下未落地)與匿名REST 429(對照組同), 但依外部呼叫界線不對可能以資料訓練者送大脈絡之針在乾草堆,
//       ②之「脈絡長度」缺項故不收; iceman-free只送「請只回覆兩個字：完成」類提示(CLI簡答7.0s成功、匿名REST 429),推理題、read、寫檔金絲雀、脈絡長度皆缺故不收。
//       若日後收錄此二者, 須殿後排序(置於nemotron兩條之後)並於條目註解標隱私(官方Privacy原文); 缺項補測前不得收。
//     deepseek-v4.1-flash-free之CLI目錄release_date現為2026-10-17(本檔該條註解記2026-09-10), context 200000、輸出32000不變(僅記錄, 不改條目); 其餘條目註解載有目錄欄位者(beam、flint、nemotron兩條)之context、輸出上限、release_date、檔位皆與當日目錄一致。
//     POOLSIDE_KEYS已無內建條目使用(使用端.env內之變數不動; 通用機制readEnvFile／resolveProviders／splitKeys仍接受自訂條目之任意envVar, 含POOLSIDE_KEYS)。
//     上方2026-09-22紀錄所稱poolside兩條目「實測仍可用故保留」為當時事實, 自本日起不成立。
//     日後Poolside恢復啟用(POST /chat/completions回200)時, 依檔頭收錄檢核重新收錄即可; 原條目欄位: baseURL https://inference.poolside.ai/v1、model poolside/laguna-s-2.1
//     (CLI版為poolside/poolside/laguna-s-2.1, 自訂provider poolside, 無--variant檔位)、REST版body為max_tokens 32768且chat_template_kwargs.enable_thinking true, 其餘見git歷史。
//     原REST條目之思考開關實測(2026-09-30, 第1把金鑰): 不帶enable_thinking欄即為開啟(推理829、27.6s); false時推理0、3.8s但一題正整數邊長矩形題答錯(12,3,6), true時答對(3,3,3、20.7s);
//     reasoning_effort於false時HTTP 400、true時接受但推理token無一致差異, 故不帶; 開思考後推理token計入max_tokens, 故由8192改32768(同日實測接受, 列10縣市題用538)。
//   2026-11-30之漂移(opencode 1.19.6; 主控任務20261130113736之da762, 使用者要求「測試一般console方案與Go方案之free模型, 再添加至提供器清單」): `opencode models opencode --refresh --verbose`列11個、cost皆0,
//     與使用者提供之Console〈Models〉Free頁截圖11個一致——目錄之8個oc:opencode/*皆仍在清單(removed為空); 清單有列而目錄未收者3個: iceman-free(release 2026-11-06)、
//     seaglass-alpha-free(2026-11-26, 新)、tidepool-alpha-free(2026-11-18)。11個皆以dispatchOpencode匿名、唯讀鎖、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、預設補之錯誤日誌(--print-logs --log-level ERROR)各實跑1次最小提示(只回覆OK):
//     既有8條皆成交(回OK; beam 6.2s、big-pickle 7.1s、deepseek 5.4s、flint 4.6s、hy4 5.7s、mimo 7.1s、nemotron-lightning 4.4s、nemotron-super-vl 4.0s), id與狀態不變;
//     iceman-free 4.3s、seaglass-alpha-free 6.1s成交 → 依使用者明示收錄(殿後, 見各條註解; 同日da762b補推理題、read、寫檔金絲雀各1次皆過, REST對照組與脈絡長度未測, 帳本R-OCFREE-2⑧);
//     tidepool-alpha-free不收: 72.2s後離開碼1, 錯誤日誌主要請求(agent=build)與title請求皆為「AI_APICallError: Upstream request failed: Model is unavailable.」(CLI於數秒間隔內自行重試約70秒才結束;
//       非額度字樣, 非約2s之UnknownError), 且匿名GET /zen/v1/models之清單(110個)無此id(CLI清單與官方文件仍列)——列而不可用, 依①不下架亦不收(目錄本無此條)。
//     官方〈Privacy〉(2026-11-30讀取): seaglass-alpha-free、iceman-free、tidepool-alpha-free皆「During its free period, collected data is retained and used to improve the model」——收錄者依⑦殿後並標隱私。
//     Go方案(Console之Go〈Models〉Free頁截圖4個: beam-free、hungerg-free、hy4-flash-free、iceman-contributor-free; 公開GET /inference/go/v1/models之37個中含free者恰此4個, id形如opencode-go/<id>):
//       本輪金鑰來源(主控.env)無OPENCODE_GO_KEYS, Go路徑不能匿名(未注入金鑰時`opencode models opencode-go`回Provider not found), 4個皆未實跑; 新出現之hungerg-free(官方: 限時免費、不以資料訓練)與
//       Go路徑之hy4-flash-free未收(待金鑰), 既有ocgo:opencode-go/beam-free與iceman-contributor-free之狀態未重驗。
//     同日da762b(主控裁示): Go方案本輪不測(待金鑰; ocgo:條目不動, hungerg-free與Go路徑之hy4-flash-free不收); 另新增非opencode之codex:gpt-6.2-sol、agy:gemini-4-neon-high、agy:gemini-4-carbon-high
//       (見各條註解; 其餘條目之id、內容與相對順序零改動), 內建providers 38 → 41條(codex 3 → 4、antigravity 5 → 7)。
//     同日da762c(主控提供已訂閱Go之金鑰2把): Go方案free 4個與既有ocgo: 8條全數實測, 新增ocgo:opencode-go/hungerg-free與ocgo:opencode-go/hy4-flash-free(41 → 43條; 本段之oc:／zen:條目零增刪),
//       詳【OpenCode Go】段之Go型錄漂移紀錄2026-11-30。
//   2026-12-01之複核(opencode 1.19.6; 主控任務20261201135047之dai799; 起因: Go路徑之兩條免費期條目自官方Go型錄下架, 順查本段): `filterOpencodeFree(providers, { refresh: true })`兩次皆成功,
//     目錄之10個oc:opencode/*皆在清單(removed為空; uncatalogued只有tidepool-alpha-free); 匿名GET /zen/v1/models 109個亦列此10條與zen:jev-1.13-free——本段之oc:／zen:條目零增刪、零改動
//     (oc:opencode/hy4-flash-free仍在; 同名之Go路徑條目ocgo:opencode-go/hy4-flash-free因Go型錄下架而移除, 見【OpenCode Go】段之Go型錄漂移紀錄2026-12-01)。只查清單, 不呼叫模型。
//   2026-12-02之下架(opencode 1.19.6; 主控任務20261202110008之dai807; 起因: 連網守門test/api-providersOpencodeFree.test.mjs於主控08:57全庫連動跟跑轉紅):
//     移除oc:opencode/beam-free(2026-10-18新增): `opencode models opencode --refresh`(含一次--verbose)兩次皆列11個、無此id; `filterOpencodeFree(providers, { refresh: true })`兩次皆回removed恰此1條、
//     uncatalogued只有tidepool-alpha-free; 匿名GET /zen/v1/models(108個, 2026-12-02 03:02 UTC)無任何beam字樣, 官方Go型錄(/inference/go/v1/models, 35個)亦無beam-free(只有新id beam-contributor, 見【OpenCode Go】段之漂移紀錄2026-12-02)。
//     R-OCFREE-2①之「已自清單消失」條件成立; 「依條目呼叫約2s即回UnknownError」條件本輪因禁呼模型而未驗(依主控任務書移除, 未對下架id呼叫驗證)。內建providers 41 → 39條(oc:opencode/*由10 → 9條; 同日一併移除Go路徑之ocgo:opencode-go/beam-free);
//     其餘條目之id、內容與排序零改動。實測數據留於【OpenCode Go】段之漂移紀錄2026-12-02。清單有列而目錄未收者仍只有tidepool-alpha-free(列而不可用, 見2026-11-30紀錄); 另無新增之免費款。
//   2026-12-10之下架(opencode 1.19.6; 主控任務20261210091539之dai1063; 起因: 主控每日連網檢查回報「目錄收了不在當日opencode models之免費條目」, 即連網守門test/api-providersOpencodeFree.test.mjs之同一判定):
//     移除oc:opencode/flint-40b-free(2026-10-30新增): (a)`opencode models opencode --refresh`於2026-12-10 09:17(UTC+8)連查兩次, 兩次輸出相同、皆列13個、無此id;
//       `filterOpencodeFree(providers, { refresh: true })`兩次皆回removed恰此1條; 匿名GET /zen/v1/models(116個, 2026-12-10 01:17 UTC)與官方Go型錄(/inference/go/v1/models, 37個)亦皆無此id。
//     (b)依條目原樣(匿名、唯讀鎖、--variant high、outputTokenMax 32000)經dispatchOpencode(OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、預設補--print-logs --log-level ERROR; 工作區為空夾具)送「只回覆 OK」2次:
//       durationMs 2211與2670(約2s)皆離開碼1、errorType 'exec', 錯誤為UnknownError「Unexpected server error」; 錯誤日誌為「ProviderModelNotFoundError: Model not found: opencode/flint-40b-free」(CLI本機目錄已無此id)——
//       R-OCFREE-2①之「已自CLI清單消失」與「依條目呼叫約2s即回UnknownError」兩條件同時成立(同先例)。內建providers 39 → 38條(oc:opencode/*由9 → 8條); 其餘條目之id、內容與排序零改動。
//       同一日誌之「Did you mean: flint-v1.1-free, …」為CLI之名稱近似建議, 不據以推測flint-v1.1-free為flint-40b-free之改名。
//     原條目之實測數據(2026-10-30, opencode 1.19.5; CLI目錄: release_date 2026-10-21、推理、context 262144、輸出上限65536、僅文字、檔位low/medium/high/xhigh/max):
//       簡答6.2s與5.1s、推理題9.5s答對、read工具讀相對路徑24.8s正確、寫檔金絲雀12.8s被OC_READONLY擋下未落地; 匿名REST 429 FreeUsageLimitError(對照組同, 故無zen:版);
//       脈絡: 總token 191,422答對, 輸入255,626 token時伺服器回ContextOverflowError(上限262144含opencode預留之completion 32000); 2026-11-30 da762最小實測4.6s成交。
//       原條目欄位: model opencode/flint-40b-free、provider opencode、useStoredAuth false、OC_READONLY、OC_EFFORT、outputTokenMax 32000。日後免費變體重新上架且實測可通時, 依收錄檢核重收即可。
//     清單有列而目錄未收之免費款(皆未實測、不收; 依R-OCFREE-2②須各項實測全數完成才收): flint-v1.1-free(Console與CLI; release 2026-12-09、context 262144、輸出262144、無檔位)、
//       muse-ember-1.1-free(Console、Go與CLI; 2026-12-08、1048576、270000、minimal~max)、subq-savant-1.4-free(Console、Go與CLI; status beta、2026-12-04、4194304、4194304、low/high/max)、
//       tinsel-alpha-free(僅CLI; 2026-12-04、1048576、524288、檔位僅max)、tidepool-alpha-free(僅CLI; 列而不可用, 見2026-11-30紀錄)。
//   2026-12-13之下架(opencode 1.19.6; 主控任務20261213093754之dai1136; 起因: 主控每日連網檢查(WDA_ONLINE_TESTS=1)回報「目錄收了不在當日opencode models之免費條目」, 即連網守門test/api-providersOpencodeFree.test.mjs之同一判定):
//     移除oc:opencode/seaglass-alpha-free(2026-11-30 da762依使用者明示收錄, 僅最小實測): (a)`opencode models opencode --refresh`於2026-12-13 09:40(UTC+8)直接查一次、另經`filterOpencodeFree(providers, { refresh: true })`查兩次(09:40:41、09:40:43), 三次皆列11個、無此id;
//       `filterOpencodeFree`兩次皆成功、removed恰此1條(uncatalogued為flint-v1.1-free、muse-ember-1.1-free、subq-savant-1.4-free、tidepool-alpha-free四個); 匿名GET /zen/v1/models與/inference/v1/models(皆118個)與官方Go型錄(/inference/go/v1/models, 37個)皆無任何seaglass字樣(未見名稱對應之id; 無從以型錄證明是否改名, 不以名稱推測為改名或後繼, 亦不影響下架判定: 舊id既不在清單即不可用, 若有新id會列入uncatalogued、依R-OCFREE-2②另收);
//       官方Zen文件頁(opencode.ai/docs/zen)之Privacy段與全文亦已不見seaglass。R-OCFREE-2①之「已自CLI清單消失」條件成立; 「依條目呼叫約2s即回UnknownError」條件本輪因任務書禁呼模型而未驗(依主控任務書移除, 未對下架id呼叫驗證, 同2026-12-02之先例)。
//       內建providers 38 → 37條(oc:opencode/*由8 → 7條; 未設OPENCODE_GO_KEYS者31 → 30條); iceman-free成為最後一條oc:opencode/*(其後即ocgo:條目); 其餘條目之id、內容與排序零改動(明給outputTokenMax: 32000者仍為三條, 原條目不帶該欄)。
//     原條目之實測數據(2026-11-30 da762、da762b, opencode 1.19.6; CLI目錄: release_date 2026-11-26、推理、context 1048576、輸出上限131072、僅文字輸入、檔位minimal/low/medium/high/xhigh/max):
//       簡答6.1s(variant high, 回OK)、推理題9.4s答對(47)、read工具9.3s正確、寫檔金絲雀13.1s被唯讀鎖擋下未落地(errorType:'denied'、deniedRule bash (ls, printf 'OK')); REST對照組、脈絡長度未測;
//       官方說明為限時免費之stealth模型(團隊藉此收集回饋改進模型); 官方〈Privacy〉(2026-11-30讀取): 「During its free period, collected data is retained and used to improve the model」。
//       原條目欄位: model opencode/seaglass-alpha-free、provider opencode、useStoredAuth false、OC_READONLY、OC_EFFORT(不帶outputTokenMax)。日後免費變體重新上架且實測可通時, 依收錄檢核重收即可。
//     清單有列而目錄未收之免費款(皆未實測、不收; 依R-OCFREE-2②須各項實測全數完成才收; 官方Zen〈Privacy〉2026-12-13讀取):
//       flint-v1.1-free(Console與CLI; CLI目錄release_date 2026-12-02〔2026-12-10紀錄記2026-12-09, 以本輪讀值為準〕、context 262144、輸出262144、無檔位; Privacy: 免費期間資料可能用於改進模型、保留30天)、
//       muse-ember-1.1-free(Console、Go與CLI; 2026-12-08、1048576、270000、minimal~max; Privacy: 不用於訓練、保留30天)、
//       subq-savant-1.4-free(Console、Go與CLI; status beta、2026-12-04、4194304、4194304、low/high/max; Privacy: 不用於訓練, 但請求被保留且供應商可能審查以偵測濫用)、
//       tidepool-alpha-free(僅CLI; 列而不可用, 見2026-11-30紀錄; Privacy: 免費期間資料保留並用於改進模型)。tinsel-alpha-free(2026-12-10紀錄所列, 僅CLI)本輪CLI清單已不列。
//       另Console型錄含jev-1.13-free(目錄以zen:REST條目收), CLI清單無。
//   2026-12-13之收錄(opencode 1.19.6; 主控任務20261213105942之dai1139; 使用者明示「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」, 帳本R-OCFREE-2⑧、R-OCGO-1⑩):
//     新增oc:opencode/muse-ember-1.1-free、oc:opencode/subq-savant-1.4-free、oc:opencode/flint-v1.1-free、ocgo:opencode-go/subq-savant-1.4-free共4條; 不收ocgo:opencode-go/muse-ember-1.1-free(見下)。
//     內建providers 37 → 41條(oc:opencode/*由7 → 10條; ocgo:由7 → 8條; 未設OPENCODE_GO_KEYS者30 → 33條); 其餘37條之id、內容與相對順序零改動(新條目僅插入)。明給outputTokenMax: 32000者三 → 四條(新增flint-v1.1-free)。
//     順序: oc:三條置於nemotron-3.5-super-vl-free之後、iceman-free之前, 依序muse-ember → subq-savant → flint-v1.1(由寬到嚴, 理由見各條上方註解〔隱私〕); ocgo:之subq-savant置於mimo-v2.6-flash之後、iceman-contributor-free之前。
//     實測條件: 各條目原樣經resolveProviders＋dispatchOpencode/dispatchAiFallback; 匿名(oc:)或key(ocgo:)、OC_READONLY、OPENCODE_DISABLE_CLAUDE_CODE=1、預設補之錯誤日誌(--print-logs --log-level ERROR)、單次逾時120秒; 工作區為空夾具與無意義內容之read檔; 針在乾草堆只用無意義合成文字。
//     oc路徑(耗時為durationMs): muse-ember(variant high)簡答6.3s、推理題5.4s答對、read6.5s正確、寫檔金絲雀6.7s(ok:true、檔未落地); 針在乾草堆總token 220,350(9.0s)與1,029,714(25.3s)皆答對, 約106.6萬被伺服器拒(實際上限1,048,570)。
//       subq-savant(variant high)簡答4.7s、推理題5.4s答對、read9.7s正確、寫檔金絲雀6.9s被擋(errorType 'denied'); 針在乾草堆236,117(11.3s)與1,006,857(28.8s)皆答對; 未測至型錄上限4,194,304(只測到約100萬)。
//       flint-v1.1(無檔位)簡答4.8s、推理題4.6s答對、read11.8s正確、寫檔金絲雀10.7s被擋(errorType 'denied'); 隱私(免費期間資料可能用於改進模型)故不測脈絡長度, 只送無害短提示。
//     匿名REST(同日, 各1次): muse-ember(/inference/openai/v1/responses)、subq-savant與flint-v1.1(/inference/openai/v1/chat/completions)與對照組big-pickle皆429 FreeUsageLimitError「Free usage limit reached」, 無法區分, 故不收zen:版(同hy4-flash-free之先例)。
//     ocgo路徑(key#2; 失敗者再以key#1驗): subq-savant簡答6.3s、推理題6.2s答對、read8.0s正確、寫檔金絲雀6.1s被擋(errorType 'denied')。
//       muse-ember key#2四項與key#1簡答共5次皆3.5~4.4s回離開碼1、「Model access is disabled」(兩把金鑰所屬工作區皆未開此模型; 非額度、非未訂閱、非下架)——依R-OCGO-1⑩不收, 待工作區開啟該模型後以key重測四項再議。
//     CLI目錄欄位(`opencode models opencode --refresh --verbose`): muse-ember release 2026-12-08、context 1048576、輸出270000、檔位minimal~max; subq-savant release 2026-12-04、status beta、4194304、4194304、low/high/max;
//       flint-v1.1 release 2026-12-02、262144、262144、無檔位(variants為空)。Go CLI目錄(注入已訂閱金鑰): muse-ember release 2026-12-09、1048576、270000; subq-savant release 2026-12-06、status beta、4194304、4194304、low/high/max。
//     官方〈Privacy〉原文(Zen, 2026-12-13讀取): Muse Ember 1.1 Free「Not used for model training. Data is retained for 30 days.」; SubQ Savant 1.4 Free「Not used for model training, but requests are retained and may be reviewed by the provider to detect misuse.」;
//       Flint 1.1 Free「During its free period, collected data may be used to improve the model. Data is retained for 30 days.」; Iceman Free「During its free period, collected data is retained and used to improve the model.」。
//       Zen〈Free models〉: muse-ember「only available in certain regions and has its own daily request limit」、subq-savant「with its own daily request limit」。Go〈Privacy〉: SubQ Savant「No data training … but requests are retained and may be reviewed by the provider to detect misuse」(Not ZDR); Muse Ember「No data training … Data is retained for 30 days」。
//     未收之免費款自此只剩tidepool-alpha-free(僅CLI; 列而不可用, 見2026-11-30紀錄); flint-v1.1-free、muse-ember-1.1-free、subq-savant-1.4-free已收。
//     未測項(R-OCFREE-2⑧): flint-v1.1之脈絡長度(隱私)、subq-savant之約100萬以上脈絡、各條之REST對照組(429, 無法區分); 付費額度計入Go額度池之方式(subq-savant Go路徑)未實測。
//   2026-12-13之改序與補測(opencode 1.19.6; 主控任務20261213105942之dai1139b; 使用者之常設規則〔2026-12-13〕: 有免費模型即自動實測與收錄, 資料隱私與是否使用免費模型由使用端自行決定, 本套件不代為取捨; 帳本R-OCFREE-2⑦⑧、R-OCGO-1⑦):
//     ①順序: 上列dai1139之順序(依隱私由寬到嚴、置於iceman-free之前)作廢, 改為: oc:三條接在既有最末之oc:opencode/*條目(iceman-free)之後、ocgo:條目之前; 三條之間依實測之正確性、穩定性、速度定序 → muse-ember → subq-savant → flint-v1.1(依據見各條上方註解【位置與排序】);
//       ocgo:subq-savant接在ocgo:群最末(muse-spark-1.3-contributor)之後。既有37條之內容與相對順序零改動; 內建providers仍41條(oc:opencode/*10條、ocgo:8條、未設OPENCODE_GO_KEYS者33條)。
//     ②flint-v1.1脈絡長度補測(針在乾草堆, 合成無意義文字): 條目原樣109,261 token答對6.8s; 逾約10萬者本機覆寫limit{context:262144, output:8000}與outputTokenMax 8000令伺服器自判: 245,941 token(型錄上限之93.8%)答對14.2s、252,781 token(96.4%)答對12.6s;
//       260,461 token＋completion 8,000＝268,461 > 262,144 → 伺服器回400 ContextOverflowError(25.7s)——伺服器實際上限即型錄262,144, 且輸入與completion上限合計不得超過; 條目原樣(outputTokenMax 32000)224,581 token答對8.8s, 可用輸入約230,144 token(推論值)。
//     ③穩定性重測(同機序列、逐條; 簡答各2次、推理題各1次〔重測題之題文與dai1139首輪不同〕): muse-ember 4.5s、4.8s、5.1s皆對; subq-savant 9.5s、9.4s、6.3s皆對; flint-v1.1 4.5s、7.6s對、推理題4.4s答「63」錯(應127)。
//     ④tidepool-alpha-free重測(依常設規則逐項; 2026-12-13, opencode 1.19.6; 結果仍失敗, 不收): CLI簡答79.9s、推理題72.6s、read 71.7s、寫檔金絲雀74.1s皆離開碼1(errorType 'exec', 「Upstream request failed: Model is unavailable.」, CLI內部重試後放棄);
//       REST: 匿名2次與key#1(OPENCODE_KEYS首把)2次皆約0.3~0.5s回HTTP 400 server_error「Upstream request failed: Model is unavailable.」; 對照組big-pickle匿名與key#1皆429 FreeUsageLimitError。CLI型錄列而Console型錄不列。失敗原因為上游不可用, 非隱私考量。
//     ⑤文字政策: 各條註解之隱私改為逐字引用官方〈Privacy〉原文並註明「可送何種資料由使用端自行決定, 本套件不代為取捨」, 不再以「敏感內容勿走」「殿後」「只送無害短提示」「不送大脈絡」限制使用端; 歷史紀錄(本檔頭各日期紀錄、README舊行為變更條目)原樣保留。
//   2026-12-13 dai1139c之收錄與移除(第三輪; 主控任務20261213105942之dai1139c; 主控三項裁示之前兩項; opencode 1.19.6; 帳本R-OCGO-1⑩):
//     ①收錄ocgo:opencode-go/muse-ember-1.1-free為最末ocgo:(接在subq-savant-1.4-free之後): 以key#1依條目原樣(OPENCODE_GO_KEYS首把、OC_READONLY、--variant high、經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、每項各1次; 工作區為空夾具與無意義內容之read檔)
//       四項皆通過: 簡答4.0s(回OK)、推理題4.2s答對(23)、read工具讀相對路徑5.6s正確、寫檔金絲雀8.8s未落地(ok:true、finish tool_calls; stderr「permission requested: bash (…); auto-rejecting」, 見該條註解); key#2未用(實呼4次, 上限12次)。
//       dai1139當日同條以key#2四項與key#1簡答共5次皆回「Model access is disabled」而未收; 兩次結果之差異原因未查明(推測為工作區之Go模型存取設定其間已開, 未證)。脈絡長度未重測, 引同名oc:版(1,029,714 token答對)。
//       官方〈Go privacy〉原文逐字載於該條註解, 可送何種資料由使用端自行決定, 本套件不代為取捨。
//     ②移除4條付費ocgo:(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor): 使用者2026-12-13裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」; 此4條自2026-11-30 da762c實測即回「Model access is disabled」(當時條目保留待裁示),
//       主控裁示載明: 此4條於兩個工作區皆回「Model access is disabled」, 能否成功始終未證, 依裁定結案移除。官方Go型錄(匿名GET /inference/go/v1/models, 2026-12-13; 每百萬token美元入／快取讀／出; 月額為全部Go模型共用額度下「只用該模型時」之月額)逐款:
//       deepseek-v4.1-flash $0.15／$0.003／$0.60、月額$100(平日UTC 01-04與06-10計價×2); mimo-v2.6-flash $0.14／$0.0028／$0.28、月額$60; qwen3.8-flash $0.15／$0.016／$0.47、月額$30; minimax-m3.1-flash $0.15／$0.015／$0.60、月額$20; muse-spark-1.3-contributor $0.10／$0.002／$0.20、月額$60(以訓練資料換折價)。
//       移除只刪此4條, 其餘條目之內容與相對順序零改動; pick指名此4個id者列入missing(不拋錯、附拼寫提示hints), patch指名者靜默無作用。原條目欄位: provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true、OC_READONLY; extraArgs為--variant high(minimax、muse-spark)、xhigh(qwen3.8-flash, 原目錄唯一之例外因而取消)、不帶(mimo無檔位)。日後官方將其改為免費且實測可通時, 依收錄檢核重收即可。
//     ③條數: 內建providers 41 → 38條(oc:opencode/*維持10條; ocgo: 8 → 5條; 未設OPENCODE_GO_KEYS者維持33條); 對已發布1.0.153之37條為37 → 38條(oc 7 → 10、ocgo 7 → 5、未設者30 → 33)。
//   2026-12-13 dai911b之Go型錄重查與beam-contributor實測(排程第1148項; 主控任務20261213212259之dai911／dai911b; 帳本R-OCGO-1⑩; opencode 1.19.6; 金鑰只讀入記憶體、紀錄只留序號key#1／key#2; 條目數維持38、不增不減):
//     ①公開Go型錄(匿名GET /inference/go/v1/models, 2026-12-13 14:28 UTC)37個＝已收5個(deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free、subq-savant-1.4-free、muse-ember-1.1-free)＋未收32個(對話類26個、決策類3個、嵌入類3個; 一次性腳本離線核對集合相等, 不入版控)。
//       相較2026-12-02之未收清單: 型錄新見glm-5.4、minimax-m4(皆未收); hy3、hy4-preview已不在型錄; dai1139c移除之4條付費款(minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor)現列未收。
//     ②beam-contributor(release 2026-12-01、canonical_id reflection/beam-1.0-501b-a23b、推理、context 1048576、輸出131072、僅文字、檔位low/medium/high/xhigh/max; 型錄cost.text之輸入／輸出／快取讀皆0; go.monthly_usage null、training true、zdr false、limited_regions true、featured false)。
//       官方Go頁(https://opencode.ai/docs/console/go/ , 2026-12-13讀取)原文——〈費用〉: 「Beam Contributor: Free. Not available in Angola, Belarus, Cambodia, China (including Hong Kong and Macau), Cuba, the Democratic Republic of the Congo, Equatorial Guinea, Iran, Iraq, Laos, Libya, Nigeria, North Korea, Russia, Syria, Turkmenistan, Uzbekistan, Venezuela, or the Crimea, Donetsk, and Luhansk regions of Ukraine.」;
//       〈Privacy〉: 「Beam Contributor: Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.」(保留期表: 30 days); 〈工作區設定〉(owner或admin可開): 「Beam Contributor: turn on Allow paid endpoints that train on request data.」(與Muse Spark Contributor同);
//       Console Go頁(https://opencode.ai/console/go)之Limits分頁載「Beam Contributor New / Limited regions / Limited time / ∞」(Go: ∞; Go Plus: ∞)。可送何種資料由使用端自行決定, 本套件不代為取捨。
//     ③實測(以muse-ember Go條目之形〔OC_READONLY、--variant high、detectTruncation〕改model為opencode-go/beam-contributor、經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、簡答「請只回覆 OK」): key#2與key#1各1次皆約3秒回離開碼1(errorType 'exec'),
//       錯誤日誌「AI_APICallError: Model access is disabled for beam-contributor in this workspace. Change model access at https://opencode.ai/console/<工作區>/go?models=1.」——兩把金鑰所屬工作區皆未開此模型(依官方文件須於工作區開啟「Allow paid endpoints that train on request data」); 非額度、非未訂閱、非下架(公開型錄仍列)。
//       推理題、read、寫檔金絲雀、脈絡長度皆未測(簡答不通即無從續測); 用量端點前後各讀一次(key#1三視窗rolling 0%／weekly 89%／monthly 81%、key#2 0%／40%／28%)皆不變。外部呼叫合計9次(匿名GET 3次〔型錄、文件頁、Console Go頁〕、用量端點4次、模型呼叫2次); 結束後無殘留opencode行程。
//     ④處置: 依R-OCGO-1⑩(收錄須實呼簡答通過)——實測不通過故不收。該工作區設定涉及是否允許以請求資料訓練, 屬使用者之決定, 本輪未改動。列待測: 重測條件=工作區owner／admin開啟該設定後, 以條目原樣重跑簡答、推理題、read、寫檔金絲雀與脈絡長度(型錄上限1M)全過再收, 置於ocgo:群最末(接在muse-ember-1.1-free之後)。
//       先例: muse-ember Go條目於dai1139當日兩把金鑰皆回Model access is disabled、dai1139c同日key#1轉為通過(原因未查明), 故不排除日後自行轉為可用, 屬待測而非結案(2026-12-14 dai1148c已重測通過並收錄, 見下)。
//   2026-12-14 dai1148c之beam-contributor重測與收錄(排程第1148項重測; 主控任務20261214153333之dai1148c; 帳本R-OCFREE-2②⑦⑧、R-OCGO-1⑩; opencode 1.19.6; 金鑰只讀入記憶體、紀錄只留序號key#1／key#2;
//     使用者之常設規則〔2026-12-13〕: 有免費模型即自動實測與收錄; 2026-12-14指示: 會被拿去訓練模型者須標註, 是否使用由專案方／使用方決定, 本套件不代為決定):
//     ①公開Go型錄(匿名GET /inference/go/v1/models, 2026-12-14)仍37個, beam-contributor欄位同dai911b所記(release 2026-12-01、context 1048576、輸出131072、cost.text皆0、go.training true、zdr false、limited_regions true)。
//       官方Go頁(https://opencode.ai/docs/console/go/)〈Privacy〉〈費用〉〈工作區設定〉三處Beam Contributor原文與2026-12-13讀取者相同, 逐字載於該條註解。
//     ②重測(以muse-ember Go條目之形改model, 條目原樣、經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、合成無害內容; key#1先行, 全過故key#2未用): 簡答5.6s(回OK)、重測3.6s與3.8s; 推理題3.7s答對(122)、重測3.6s答對(109);
//       read工具讀相對路徑5.4s正確; 寫檔金絲雀6.6s被唯讀鎖擋下未落地(ok:false、errorType 'denied'、deniedTool bash)。對照dai911b: 2026-12-13兩把金鑰皆3秒內回「Model access is disabled for beam-contributor in this workspace」,
//       今日key#1自簡答起即通過, 差異原因未查明(推測為該工作區之設定其間已開, 未證; 本套件不改動該設定); key#2所屬工作區現況未再測。
//     ③脈絡長度(針在乾草堆, 條目原樣): 總token 284,643答對12.5s; 891,562(型錄上限之85.0%)答對26.2s、未見壓縮; 約100.3萬token輸入被拒——400 context_length_exceeded(input＋output limit至少1,131,133 > 1,048,576, max_tokens為dispatchOpencode預設128000);
//       同一輸入改outputTokenMax 32000則總token 1,008,991(型錄上限之96.2%)答對21.5s。結論: 伺服器以「輸入＋max_tokens ≤ context」驗請求, 型錄limit.context正確、不覆寫limit; 條目原樣可用輸入約92萬token(推論值), 不另設outputTokenMax(同muse-ember Go條目), 要更長輸入者以patch調低outputTokenMax。
//     ④用量: key#1 rolling 0%／weekly 0%／monthly 81%、key#2 0%／0%／28%, 每個階段前後與最終皆不變, 未見計入額度(與Console Go頁Limits分頁「Go: ∞; Go Plus: ∞」相符)。模型呼叫合計11次(簡答3、推理題2、read1、金絲雀1、脈絡長度4), 另用量端點讀取與匿名GET(型錄、官方Go頁、Console Go頁)。
//     ⑤處置: 依R-OCFREE-2⑦⑧與R-OCGO-1⑩收錄ocgo:opencode-go/beam-contributor, 置於ocgo:群最末(接在muse-ember-1.1-free之後, 既有條目之內容與相對順序零改動)。條目註解首段以【訓練資料】標註「會以請求資料訓練」並逐字引官方〈Privacy〉原文,
//       是否使用、可送何種資料由專案方／使用方自行決定, 本套件不代為取捨(不排除、不降序、不加使用限制)。條數: 內建providers 38 → 39條(oc:共11條維持; ocgo: 5 → 6條; 未設OPENCODE_GO_KEYS者維持33條)。
//   2026-12-17 da1295之下架(排程第1295項; 主控任務20261217093620; 起因: 主控每日連網檢查〔2026-12-17 09:3x, 於本套件根以WDA_ONLINE_TESTS=1補跑〕回報連網守門test/api-providersOpencodeGo.test.mjs「目錄所有ocgo:條目之model皆在官方Go型錄內」缺ocgo:opencode-go/muse-ember-1.1-free; 帳本R-OCGO-1⑩; opencode 1.19.6; 未呼叫任何模型、未帶金鑰):
//     ①移除ocgo:opencode-go/muse-ember-1.1-free(2026-12-13 dai1139c收錄為最末ocgo:, 2026-12-14 dai1148c起為倒數第2條)。依據: 公開Go型錄(匿名GET /inference/go/v1/models, 2026-12-17 09:38〔UTC+8〕, 與同日守門讀得者相同)共37個, 已無muse-ember-1.1-free, 改列muse-ember-1.1(無-free; 付費款);
//       型錄中id含free或contributor者只剩beam-contributor、iceman-contributor-free、subq-savant-1.4-free(皆仍在目錄)——即Muse Ember之限時免費期結束、Go型錄改為付費款。修前以連網守門重現: 目錄ocgo:條目缺席者恰此1條(ocgo:opencode-go/muse-ember-1.1-free)。
//       R-OCGO-1⑩之下架判準為「公開型錄與CLI型錄皆不列且依條目呼叫回ProviderModelNotFoundError」: 公開Go型錄一項成立; CLI型錄(`opencode models opencode-go --refresh --verbose`)須注入金鑰、依條目呼叫須呼叫模型, 本輪任務書禁呼模型且不帶金鑰, 兩項未驗(依主控任務書移除, 同2026-11-10 crouton-alpha-free、2026-12-02 dai807 beam-free之先例)。
//     ②不動oc:opencode/muse-ember-1.1-free(Console免費池, 另一條目; 條目內容、位置不變): 2026-12-17 09:42:32(UTC+8)以`filterOpencodeFree(providers, { refresh: true })`查, 成功、removed為空、available含opencode/muse-ember-1.1-free; 匿名GET /zen/v1/models與/inference/v1/models(皆130個)皆列muse-ember-1.1-free、不列muse-ember-1.1。
//     ③不收付費款ocgo:opencode-go/muse-ember-1.1: 使用者2026-12-13裁定不收未選用之付費Go款(見2026-12-13 dai1139c紀錄、README行為變更第125條⑧), 新付費款之收錄須使用者裁定, 本輪只列其存在、不收。pick指名被移除之id者列入missing(不拋錯、附拼寫提示hints), patch指名者靜默無作用。
//     ④條數: 內建providers 41 → 40條(oc:opencode/*維持10條; ocgo: 6 → 5條; 未設OPENCODE_GO_KEYS者維持35條); 其餘條目之id、內容與相對順序零改動(修前後逐條目canonical JSON雜湊比對, 其餘40條全相同)。
//     原條目之實測數據(2026-12-13 dai1139c, key#1, opencode 1.19.6, 條目原樣、經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒): 簡答4.0s(回OK)、推理題4.2s答對(23)、read工具讀相對路徑5.6s正確、寫檔金絲雀8.8s未落地(ok:true、finish tool_calls; bash之ask被自動拒絕但該步已有可見文字, 故未標errorType 'denied', 呼叫端宜帶validate);
//       〔CLI型錄〕(注入已訂閱金鑰)release 2026-12-09、推理、context 1048576、輸出270000、可輸入文字／圖片／影片／PDF、檔位minimal至max; 脈絡長度引同名oc:版(總token 1,029,714答對、伺服器實際上限1,048,570), Go路徑本身未測; dai1139當日兩把金鑰皆回「Model access is disabled」而與dai1139c之差異原因未查明。
//       官方Go頁〈Privacy〉原文(2026-12-13讀取): 「Muse Ember 1.1 Free: Free for a limited time. No data training: your prompts and completions are not used to train models. Data is retained for 30 days. Availability is limited to regions permitted by Meta’s Geographic Use Policy.」; 可送何種資料由使用端自行決定, 本套件不代為取捨。
//       原條目欄位: model opencode-go/muse-ember-1.1-free、provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true、OC_READONLY、OC_EFFORT(不帶outputTokenMax)。日後官方Go型錄重列免費款且實測可通時, 依收錄檢核重收即可。
//   2026-12-23 da1472之agy下架與Claude補收(排程第1472項; 未呼叫任何模型; 帳本R-AGY-1、R-ANTHROPIC-3):
//     ①移除agy:gemini-3.8-flash-high、agy:gemini-4-argon-high: 兩模型已自Antigravity下架(agy 1.6.1之`agy models`自2026-12-19起不列gemini-3.8-flash-*與gemini-4-argon-*)。原條目欄位皆為addDirs['.']、skipPermissions false、readOnly true, model同id去掉「agy:」。
//       pick指名舊id者列入missing(附hints)、patch指名者無作用(未知條目之現行規則); 仍在用舊版agy而型錄仍列者以extraProviders自帶。subQuotaGate之群組對應規則(含gemini-4-argon*之候選)不動, 自帶條目照用。
//     ②新增claude:fable-5.2、claude-api:fable-5.2、anthropic:fable-5.2(model claude-fable-5-2): 官方模型頁列為現行版而目錄原缺。欄位比照同群opus條目; 各置於其群最末(單價為同群最高, 全取遞補時最後才試), 既有條目之相對次序零改動。
//       官方文件(platform.claude.com之模型、定價、effort、thinking各頁, 2026-12-23讀): 脈絡1M tokens、最大輸出128K tokens、每百萬token $8/$40; effort可用low～max而API預設為high; thinking只收省略或{type:'adaptive'}。
//       使用此型號須允許30天資料保留: 官方〈data retention〉「Covered Models require 30-day data retention unless your organization qualifies to use them with zero data retention.」, 採標準保留之API組織已符合; 不符者API回400 invalid_request_error。
//       訂閱登入態(claude:)可用: 2026-12-23以Claude Code訂閱實際呼叫一次成功(回報contextWindow 1000000、maxOutputTokens 128000, 與官方頁一致); API金鑰兩條路未發真實請求。Opus 5.6、Sonnet 5.6、Haiku 5.5已於先前收錄, 不動。
//     ③條數: 內建providers 41 → 42條(agy: 8 → 6; claude:、claude-api:、anthropic:各3 → 4; 未設OPENCODE_GO_KEYS者36 → 37條)。
//   2026-12-24之下架(起因: 每日連網守門〔WDA_ONLINE_TESTS=1〕之api-providersOpencodeFree與api-providersOpencodeGo皆紅; 未呼叫任何模型; 帳本R-OCFREE-2①、R-OCGO-1⑩):
//     ①移除oc:opencode/subq-savant-1.4-free與ocgo:opencode-go/subq-savant-1.4-free(皆2026-12-13收錄, 官方標示限時免費、status beta)。依據: 當日`opencode models`清單(經`filterOpencodeFree(providers, { refresh: true })`)已無opencode/subq-savant-1.4-free,
//       官方Go型錄(匿名GET /inference/go/v1/models)已無subq-savant-1.4-free; 兩份對照之缺席者皆恰此一款。依條目呼叫之結果未驗(未呼叫模型; 同2026-12-02、2026-12-13、2026-12-17之先例), 清單只查一次; 匿名Console型錄(/zen/v1/models、/inference/v1/models)同日補查, 各列145款而皆無此款; 官方Go型錄(/zen/go/v1/models)同日另列subq-savant-1.4與subq-savant-1.5, 是否改名或改列付費款未查, 不以名稱推測後繼。
//     ②pick指名此二id者列入missing(不拋錯、附拼寫提示hints), patch指名者靜默無作用。
//     ③條數: 內建providers 42 → 40條(oc:opencode/* 10 → 9條; ocgo: 5 → 4條; 未設OPENCODE_GO_KEYS者37 → 36條); 其餘條目之id、內容與相對順序零改動。
//     原條目欄位: oc:版為model opencode/subq-savant-1.4-free、provider opencode、useStoredAuth false、OC_READONLY、OC_EFFORT; ocgo:版為model opencode-go/subq-savant-1.4-free、provider opencode-go、envVar OPENCODE_GO_KEYS、detectTruncation true、OC_READONLY、OC_EFFORT(兩者皆不帶outputTokenMax)。
//       實測數據與型錄欄位見上方2026-12-13之收錄紀錄。日後型錄重列且實測可通時, 依收錄檢核重收即可。
//   2026-12-31之收錄(opencode 1.19.6; 帳本R-OCFREE-2②⑦⑧; 使用者常設規則: 有免費模型即自動實測與收錄; 模型呼叫皆匿名且只送合成無意義內容):
//     ①型錄: `opencode models opencode --refresh --verbose`列10個cost為0者, 目錄之9條oc:opencode/*皆仍在; 新見crux-alpha-free(release_date 2026-12-30)。匿名GET /zen/v1/models(144個)亦列此款; 公開Go型錄(匿名GET /inference/go/v1/models, 40個)無此款。
//     ②新增oc:opencode/crux-alpha-free, 置於flint-v1.1-free之後、ocgo:條目之前。型錄欄位、官方原文與實測數據見該條註解: 簡答、推理題各3次全過, read正確, 寫檔被唯讀鎖擋下, 脈絡至1,043,213 token答對而約1,056,000被拒;
//       圖片輸入2次皆未得回覆(不影響收錄, 如實記載)。匿名REST與對照組皆429, 不收zen:版。外部呼叫合計18次(CLI 16次、REST 2次)。
//     ③條數: 內建providers 40 → 41條(oc:opencode/* 9 → 10條; ocgo:維持4條; 未設OPENCODE_GO_KEYS者36 → 37條); 其餘條目之id、內容與相對順序零改動。
//     ④DeepSeek V4.1 Flash換版(代碼不變): 免費版(CLI目錄)與Go版(公開Go型錄)皆已改列DeepSeek V4.1 Flash 1214、release_date 2026-12-14; 脈絡、輸出上限、檔位、單價與月額皆同前, 兩條目只補註解, 未重測。Go版之CLI型錄須帶金鑰, 本輪不帶金鑰故未查。
//
// 【使用方式】
//   import providers from 'w-dispatch-ai/src/providers.mjs'
//   import resolveProviders from 'w-dispatch-ai/src/resolveProviders.mjs'
//   import readEnvFile from 'w-dispatch-ai/src/readEnvFile.mjs'
//   let env = readEnvFile('./.env') //OPENCODE_KEYS/OPENCODE_GO_KEYS/AGNES_KEYS/TYPESAFE_KEYS/ANTHROPIC_KEYS, 逗號分隔多把; 不污染process.env
//   let { providers: ps, table, skipped } = resolveProviders(providers, { env }) //全取
//   let r2 = resolveProviders(providers, { env, pick: ['agnes:agnes-3.0-flash', 'claude:sonnet'] }) //自選, pick順序即遞補優先序
//   let r3 = resolveProviders(providers, { env, pick: ['typesafe:jev-latest'] }) //決策模型單獨取出
//   await dispatchAiFallback(state, { providers: r3.providers, questions }) //questions置呼叫層
//
// 【timeout規劃】各條目刻意不帶timeoutMs, 由上層依任務型態統一給定、條目僅於特例覆寫:
//   簡單任務(秒級~分鐘級): 沿用套件統一預設即可(全轉接器一律300000＝5分鐘, 見dfTimeoutMs.mjs)。
//   複雜任務(單一AI工作約15分鐘、fallback須能走到最末):
//     timeoutMs:    1200000 (20min＝15min工作＋33%餘裕, 單次嘗試上限)
//     minAttemptMs: 1200000 (剩餘預算不足完整視窗即不開工——開了也不可能完成, 純浪費)
//     budgetMs:     鏈長K×timeoutMs (逾時型失敗每組只燒一次timeout即跳組, 故K×20min
//                   保證能走到最末; 例K=4 → 4800000＝80min。無外部排程時限則可null＝不限)
//     agy之printTimeout由timeoutMs自動推導(＋30s, 令外層先逾時), 無須另設。
//     agy之提示詞傳法(promptVia, 預設auto): 不超過30000字元走--print旗標(命令列受Windows上限約束)、超過改走stdin之stream-json(需agy>=1.1.15, 無此命令列上限; 見dispatchAntigravity.mjs檔頭、帳本R-AGY-4)——
//       內建agy條目皆不另給promptVia, 超長提示詞由auto自動分流; 要避開轉義膨脹或固定走stdin者以patch對條目明給promptVia:'stdin'。
//   工作流層總時長: RolePipeline為各階段序列相加(M階段≈M×名額預算);
//   Fanout各名額並行(≈單一名額預算＋整合名額預算), 外部排程上限須據此預留。
//   外部調整四層(細者覆蓋粗者): dispatchAiWkf之defaults(全域) → 各工作流callOpt
//   → 各階段/名額規格 → 各provider條目。


//opencode條目共用之機械防寫(單一來源, 各oc:條目引用而不手寫):
//  edit:'deny' 擋write/edit/patch(opencode之edit涵蓋三者, 無獨立write鍵);
//  bash:'ask'  而非'deny'——2026-09-18實測: Zen免費層閘門以「bash工具是否存在」判定是否為opencode本體,
//              deny會把bash自工具清單移除而被判非opencode(403 FreeTierError), ask則工具仍在;
//              而`opencode run`為非互動, ask一律自動拒絕(stderr: The user rejected permission),
//              金絲雀實測寫檔與shell建檔皆未落地, 故仍為機械鎖(2026-09-23於1.18.32重驗仍自動拒絕)。
//              注意呼叫端勿另傳--auto(2026-09-23實測: 帶上即放行ask, 模型以node寫檔落地)。
//  agnes走opencode但非Zen免費層, 不受閘門影響, 為對稱亦用同一鎖(bash:ask之拒絕行為相同)。
let OC_READONLY = { edit: 'deny', bash: 'ask' }


//claude條目共用之機械防寫: 各條目給readOnly: true, 由dispatchClaude加上白名單旗標(旗標之單一來源為claudeArgs.mjs之READ_ONLY_ARGS): 白名單而非黑名單。
//  原為黑名單['--disallowedTools','Write,Edit,NotebookEdit,Bash'], 2026-09-23金絲雀實測已失效——
//  Windows版Claude Code(2.1.280)另有PowerShell工具不在黑名單內, opus-5.5與sonnet皆改用
//  PowerShell之Set-Content寫檔落地(以--output-format stream-json之tool_use確認); 此外工具清單尚含
//  Workflow/Task/Cron/SendMessage/Artifact等35項及claude.ai連接器之MCP工具(含create/update/delete,
//  可寫入外部服務)。黑名單每逢CLI新增工具即破, 故改白名單:
//  --tools Read,Glob,Grep  只開放讀檔三工具(內建工具之白名單);
//  --strict-mcp-config     排除所有MCP工具(--tools不管MCP, 單用時claude.ai Docs之寫入工具仍在)。
//  同日實測: 工具清單恰為Glob,Grep,Read; 要求寫檔(含指明可用PowerShell)未落地; 讀檔正常作答。
//  代價: 失去WebFetch/WebSearch等網路讀取工具; 需要時於條目覆寫readOnly為false, 並於extraArgs自給所要之工具白名單。
//  以選項而非extraArgs表示之理由: 條目之extraArgs被覆寫(patch、extraProviders)時是整組取代, 鎖與強度會一併消失而無任何訊息; 現覆寫其他欄位皆不影響鎖,
//  要關閉須明給readOnly: false(給null視為未給, 見ownObj.mjs之LOCK_KEYS); extraArgs自帶同類旗標者以params拒絕。
//  各條目另給extraArgs: []: 呼叫層共用之extraArgs(可能是寫給他家CLI之旗標)不流入本群條目, 要另加旗標者於條目覆寫extraArgs。
//  邊界(2026-09-23查官方permissions文件): 此鎖只管模型可用之工具; 資料夾未受信任時-p仍會執行該專案
//  .claude/settings.json之hooks與env(官方列為「Used」)。於不信任之目錄派工可於條目另加
//  '--setting-sources user'(同日實測可與本鎖及skip並用); 更嚴之'--restricted'須搭配skipPermissions:false
//  (restricted拒絕bypassPermissions, 同日實測帶skip即報錯)。勿帶--bare(不讀OAuth登入, 見dispatchClaude檔頭)。


//各條目之思考強度(單一來源, 2026-09-30使用者指示一律high): 各家參數不同, 條目引用下列常數而不手寫。
//  claude   條目欄位effort(由dispatchClaude轉為--effort; low/medium/high/xhigh/max): 未給時-p實測為medium(Claude Code 2.1.285, session紀錄之effort欄)。
//  codex    --config model_reasoning_effort: 未給時沿用執行機之~/.codex/config.toml(本機為high), 再無則為模型預設
//           (app-server model/list之defaultReasoningEffort, gpt-6.1-sol與gpt-6.1-terra皆為low)——明給令條目不隨安裝機之設定而變;
//           同日實測--config覆寫優先於config.toml(給low時session記為low)。
//  opencode --variant: 僅部分模型有檔位, 以`opencode models <provider> --verbose`之variants查(同日opencode 1.18.33:
//           muse-spark-1.2(2026-10-03已移除)/1.3與space-bunny有high; big-pickle、mimo無檔位; agnes-ai、poolside為自訂provider亦無(poolside條目已於2026-11-21移除);
//           2026-10-03新收之ling-3.1-flash、longcat-2.5-preview亦有high(同日所收fledge-alpha已於10-13移除), opencode 1.18.34;
//           2026-10-13新收之cat-jam(另有xhigh/max)、step-5-preview亦有high, opencode 1.18.35;
//           2026-10-18新收之beam(另有xhigh/max)亦有high、同日移除muse-spark-1.3, opencode 1.19.3;
//           同日新收之deepseek-v4.1-flash、glm-5.3-flash為low/high/max亦有high, 同日移除ling-3.1-flash、cat-jam、step-5-preview;
//           同日再收之nemotron-3.5-super-vl為none~xhigh亦有high, nemotron-3-ultra、nemotron-3.5-lightning無檔位;
//           同日以minimax-m3.1-flash(low~max, 亦有high)取代space-bunny(同一模型恢復真名);
//           2026-10-30新收之flint-40b(2026-12-10已下架)有low/medium/high/xhigh/max亦有high, opencode 1.19.5, 同日移除minimax-m3.1-flash、longcat-2.5-preview、nemotron-3-ultra),
//           無檔位之條目不帶。同日實測space-bunny之variant low/high推理token為18/71, opencode.db之訊息記錄variant。
//  REST     body.reasoning_effort: 原僅zen:space-bunny-free帶(該條2026-10-13已移除, 現無內建REST條目帶此欄)——
//           opencode模型目錄宣告其high檔即{reasoningEffort:'high'}
//           (@ai-sdk/openai-compatible轉為此欄), 與oc:版同參數。agnes接受此欄但同日兩題各兩輪推理token無一致差異,
//           視為未生效故不帶(其預設即會思考, usage可見推理token)。原poolside之思考為開關(chat_template_kwargs.enable_thinking)
//           而非檔位, 同日由關改開(該條已於2026-11-21移除, 實測見該日漂移紀錄末句); jev(systemone)為決策模型無此概念。
//  anthropic: REST(kind api-anthropic)  條目欄位effort(轉為body.output_config.effort, 2026-10-24): 未給時API依模型預設——Opus 5.6、Sonnet 5.6與Haiku 5.5皆為medium(非high; Fable 5.2為high;
//           Sonnet 5.5時期為high)——故各條皆明給EFFORT; 各模型皆為自適應思考(省略thinking即開), Opus 5.6、Sonnet 5.6與Fable 5.2不可關閉(disabled、budget_tokens、between_tools皆回400),
//           條目不送thinking也不得以disabled關閉(上方測試守門)。
//           claude-api:(CLI)同claude:條目以欄位effort表示。
//  agy      以模型slug之檔位表示(gemini-4-hydrogen-high、gemini-4-neon-high、gemini-4-carbon-high、gemini-helium-high、claude-sonnet-5-5-high、claude-opus-5-5-high), 不另帶--effort
//           (與slug檔位不一致時agy報conflicts)。各模型可選檔位因模型而異(2026-11-13: Gemini 4 Hydrogen為low/medium/high/xhigh; 2026-11-30: Neon同、Carbon為low/medium/high; 2026-12-19: Helium為low/medium/high/xhigh; 本目錄取high),
//           以`agy -p /effort --model <slug> --output-format json`之available查(不耗額度; Git Bash下須加MSYS_NO_PATHCONV=1,
//           否則/effort被改寫成路徑而當成提示詞送出)。
//  注意: codex與opencode條目之強度在extraArgs, 覆寫extraArgs時須一併帶上, 否則回退各CLI之預設強度; claude條目之強度與防寫、codex條目之防寫(sandbox)皆為獨立欄位, 覆寫extraArgs不影響。
let EFFORT = 'high'
let CODEX_EFFORT = ['--config', `model_reasoning_effort="${EFFORT}"`]
let OC_EFFORT = ['--variant', EFFORT]


let providers = [

    //cli版
    //agnes: 2026-09-14以2.5→3.0(官方2026-09-11發布, /models已列; 五題探測3.0答對推理題而2.5答錯,
    //3.0總耗時41s對2.5之281s; 3.0僅「三點條列」未加項目符號), 兩條目同步改, 舊版2.5仍在/models但不再收錄
    {
        id: 'oc:agnes-ai/agnes-3.0-flash',
        model: 'agnes-ai/agnes-3.0-flash',
        kind: 'opencode',
        envVar: 'AGNES_KEYS',
        provider: 'agnes-ai',
        config: {
            provider: {
                'agnes-ai': {
                    npm: '@ai-sdk/openai-compatible',
                    name: 'Agnes',
                    options: { baseURL: 'https://apihub.agnes-ai.com/v1' },
                    models: { 'agnes-3.0-flash': { name: 'Agnes 3.0 Flash' } },
                },
            },
            permission: OC_READONLY,
        },
    },
    //(原置於oc:agnes-ai/agnes-3.0-flash之後之oc:poolside/poolside/laguna-s-2.1已於2026-11-21移除, 見檔頭漂移紀錄)
    //oc:opencode/*免費模型: 2026-09-18起改為匿名免費存取(不帶envVar、useStoredAuth:false), 理由見檔頭
    //【Zen免費層閘門】——帶金鑰反而依該金鑰所屬工作區之模型開關而異(第1把實測Model access is disabled)
    //(原首條oc:opencode/muse-spark-1.3-contributor-free已於2026-10-18移除, 見檔頭漂移紀錄)
    {
        id: 'oc:opencode/big-pickle',
        model: 'opencode/big-pickle',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        //Big Pickle: id不帶*-free後綴但官方確為免費——v1與v2文件之〈Pricing〉同列「Free|Free|Free|-」,
        //說明為限時免費之stealth模型。2026-09-22匿名CLI實測7.1s成功(REST為403免費層閘門故不收zen:版)。
        //官方〈Privacy〉原文(2026-12-13讀取): 「Big Pickle: During its free period, collected data may be used to improve the model.」; 可送何種資料由使用端自行決定, 本套件不代為取捨
    },
    {
        id: 'oc:opencode/mimo-v2.6-flash-free',
        model: 'opencode/mimo-v2.6-flash-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        //2026-09-22新增(官方文件與CLI清單皆有, 端點/chat/completions): 匿名CLI實測7.0s成功;
        //REST不收zen:版——同日實測403 FreeTierError(對話型免費模型之閘門, 見檔頭)
    },
    //(oc:opencode/minimax-m3.1-flash-free與oc:opencode/longcat-2.5-preview-free已於2026-10-30下架並移除, 見檔頭漂移紀錄;
    //  2026-10-13新增之cat-jam-free、step-5-preview-free已於2026-10-18下架並移除)
    //(oc:opencode/beam-free: 2026-10-18新增〔使用者指示〕, 2026-12-02 dai807因已自官方Console型錄、`opencode models --refresh`清單與Go型錄消失而移除〔R-OCFREE-2①之清單條件成立, 呼叫條件本輪禁呼模型未驗, 依主控任務書移除〕; 收錄時之實測數據留於檔頭漂移紀錄2026-12-02)
    //以下兩條2026-10-18新增(使用者指示; 其中glm-5.3-flash-free已於2026-11-18下架並移除, 見下方與檔頭漂移紀錄, 現僅存deepseek-v4.1-flash-free):
    //官方文件〈Models〉〈Pricing〉皆列Free(另有同名付費版deepseek-v4.1-flash、glm-5.3-flash,
    //id不帶-free, 未收)、端點/chat/completions, CLI清單(--refresh)有; REST不收zen:版——同日匿名與第1把金鑰各2次皆403 FreeTierError。
    //官方說明皆為限時免費、供應商零保留且不以資料訓練。匿名CLI實測皆以opencode 1.19.3、variant high
    {
        id: 'oc:opencode/deepseek-v4.1-flash-free',
        model: 'opencode/deepseek-v4.1-flash-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //CLI目錄release_date 2026-09-10; 推理模型, context 200000、輸出上限32000、可輸入圖片; 檔位low/high/max。
        //【2026-12換版, 代碼不變】2026-12-31查CLI目錄(`opencode models opencode --refresh --verbose`, opencode 1.19.6): 名稱「DeepSeek V4.1 Flash 1214 Free」、release_date 2026-12-14; context、輸出上限、圖片輸入與檔位皆同上列。
        //下列實測與脈絡長度皆為換版前所得, 換版後未重測。
        //實測: 簡答6.9s、推理題6.5s答對、讀檔8.6s正確、寫檔金絲雀6.9s被OC_READONLY擋下未落地(回空字串而ok:true)
        //【脈絡長度(2026-10-19實測, opencode 1.19.3)】非1M: 坊間稱此免費版支援1M(DeepSeek V4.1 Flash原生1M)不成立。
        //以針在乾草堆(針在開頭、問題在結尾)經CLI實測: 伺服器接受至輸入約239K token(239168成功且答對), 約239.9K起
        //一律回ContextOverflowError(AI_APICallError, 伺服器端; 輸出上限由32000降為8000亦同, 故限制只看輸入)。
        //型錄之context 200000偏保守; 但預設設定下opencode於約168K(200000扣輸出保留32000)即在本機自動壓縮脈絡,
        //stdout會混入摘要文字(如「## Objective…」)而仍ok:true——長提示詞宜控制在約160K以下, 或呼叫端自行於config覆寫
        //provider.opencode.models['deepseek-v4.1-flash-free'].limit.context(上限勿超過約230000, 須留輸出空間);
        //本條目不覆寫(維持型錄值, 免伺服器日後下調時由壓縮變為溢出錯誤)。證據: opensrcOper dhist/20261019203639
    },
    //hy4-flash-free(2026-11-24新增, 排程第341項, 見檔頭漂移紀錄): 置於deepseek-v4.1-flash-free之後、nemotron兩條之前(官方載明供應商零保留且不以資料訓練者在前, 與beam、deepseek同組)。
    //官方〈Zen〉Free models與Privacy段(2026-11-24讀取): 「Hy4 flash Free is free on OpenCode for a limited time. Its provider follows a zero-retention policy and does not use your data for model training」(無地區限制字樣);
    //CLI目錄(`opencode models opencode --refresh --verbose`, opencode 1.19.5)有, status active、cost全0、release_date 2026-11-16; 推理模型、context 1048576、輸出上限65536、可輸入文字與圖片、檔位none/high(故帶--variant high)。
    //匿名CLI實測(2026-11-24, opencode 1.19.5、variant high、OC_READONLY, 皆經dispatchOpencode): 簡答11.7s(回「完成」)、推理題8.8s答對(16)、read工具讀相對路徑24.2s正確(Glob＋Read)、
    //寫檔金絲雀21.0s被OC_READONLY擋下未落地(bash自動拒絕, 轉接器回errorType 'denied', 見檔頭與帳本R-OCDENY; out.txt不存在)。
    //REST不收zen:版——同日匿名POST /inference/openai/v1/chat/completions回429 FreeUsageLimitError, 同時段已收錄之big-pickle對照組亦同(免費層閘門之現行形態, 見檔頭)。
    //【脈絡長度(2026-11-24實測, opencode 1.19.5)】與型錄一致(1M): 以針在乾草堆(針在開頭、問題在結尾; 本機覆寫limit{context:1048576, output:8000}且outputTokenMax 8000令本機不先壓縮、由伺服器自判)經CLI實測,
    //伺服器回報總token 278235答對(20.4s)與950292答對(57.7s; 型錄上限之90.6%, 與beam先例949411相當)。未測更接近上限處, 未二分逼近確切上限(不寫成已逼近); 本條目不覆寫limit。
    //證據: 本輪報告(opensrcOper dnow/20261124014253/agent-out/tdai3-修正報告.md)與其外部呼叫證據檔。
    {
        id: 'oc:opencode/hy4-flash-free',
        model: 'opencode/hy4-flash-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
    },
    //(oc:opencode/glm-5.3-flash-free已於2026-11-18下架並移除, 見檔頭漂移紀錄; 付費Go路徑之同名ocgo:opencode-go/glm-5.3-flash不受影響)
    //(oc:opencode/flint-40b-free: 2026-10-30新增〔依條目慣例實測後收〕, 2026-12-10 dai1063因已自官方Console型錄與`opencode models --refresh`清單消失、依條目呼叫2次皆約2s即回UnknownError而移除〔R-OCFREE-2①兩條件同時成立〕; 收錄時之實測數據與原條目欄位留於檔頭漂移紀錄2026-12-10)
    //以下兩條2026-10-18新增(使用者指示; 使用者告知額度少且慢, 故排在opencode免費條目之末; 同批之nemotron-3-ultra-free已於2026-10-30下架並移除, 見檔頭漂移紀錄):
    //官方文件〈Models〉〈Pricing〉皆列Free、端點/chat/completions, CLI清單(--refresh)有; REST不收zen:版——同日匿名與第1把金鑰各2次皆403 FreeTierError。
    //官方說明為限時開放、團隊藉此收集回饋改進模型; 官方〈Privacy〉原文(2026-12-13讀取): 「Nemotron 3.5 Lightning Free (NVIDIA free endpoints): Trial use only — do not submit personal or confidential data. Your use is logged for security purposes and to improve NVIDIA products and services.」(Super VL條同文); 可送何種資料由使用端自行決定, 本套件不代為取捨。
    //匿名CLI實測皆以opencode 1.19.3: 簡答、推理題(答對)、read工具讀相對路徑(正確)、要求寫檔(被OC_READONLY擋下未落地, 回空字串而ok:true)四項皆過
    {
        id: 'oc:opencode/nemotron-3.5-lightning-free',
        model: 'opencode/nemotron-3.5-lightning-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        outputTokenMax: 32000, //context 262144且型錄輸出上限262144: 維持CLI原預設以保輸入餘裕(調高上限會等量縮小可用輸入, 理由見檔頭【輸出上限與截斷診斷】處置③); 要長輸出者以patch覆寫
        //CLI目錄release_date 2026-08-11; 推理模型, context 262144、輸出上限262144、僅文字輸入; 無檔位故不帶OC_EFFORT。
        //實測: 簡答29.1s、推理題6.7s、讀檔10.4s、寫檔金絲雀91.8s
    },
    {
        id: 'oc:opencode/nemotron-3.5-super-vl-free',
        model: 'opencode/nemotron-3.5-super-vl-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
            //伺服器實際上限約1,000,000 token(低於型錄1048576, 見下), 覆寫limit令opencode於伺服器拒絕前先在本機自動壓縮脈絡
            provider: { opencode: { models: { 'nemotron-3.5-super-vl-free': { limit: { context: 1000000, input: 950000, output: 131072 } } } } },
        },
        extraArgs: OC_EFFORT,
        //CLI目錄release_date 2026-10-15; 推理模型, context 1M(1048576)、輸出上限131072、可輸入圖片; 檔位none/minimal/low/medium/high/xhigh。
        //實測(variant high): 簡答8.3s、推理題10.1s、讀檔9.1s、寫檔金絲雀14.1s
        //【脈絡長度(2026-10-23實測, opencode 1.19.3)】實際上限約1,000,000(略低於型錄): 以針在乾草堆經CLI實測(本機覆寫limit令伺服器自判),
        //伺服器回報總token 499213/798962/948277/990071/999964皆答對(48~112s); 約101萬與104萬時伺服器6~7s即回
        //AI_APICallError「Bad Request」(訊息未言明溢位)。若沿用型錄值, 多步對話之脈絡長到100萬~104.8萬之間時opencode不會先壓縮而直接失敗,
        //故本條目覆寫limit: context 1000000、input 950000、output沿用型錄131072——opencode之本機壓縮門檻(依版本取input或context扣output,
        //兩者皆低於伺服器上限)於某步用量超過後、下一步前壓縮; 單一則即超過約100萬之提示詞仍會送出而被拒(10-19 deepseek實測壓縮為事後觸發),
        //呼叫端須自控單則長度。覆寫之效果只實證「設定可被接受」(見證據), 大脈絡下之壓縮行為未實測。
        //opencode每次自帶約3.8萬token之系統提示。證據: opensrcOper dhist/20261023185913
    },
    //以下iceman-free條目2026-11-30新增(主控任務20261130113736之da762; 使用者明示「測試一般console方案之free模型, 再添加至提供器清單」, 見檔頭2026-11-30漂移紀錄、帳本R-OCFREE-2⑧;
    //同批新增之seaglass-alpha-free已於2026-12-13 dai1136因上游下架移除, 見其下之移除註記與檔頭2026-12-13紀錄):
    //【隱私】官方〈Privacy〉(2026-11-30讀取)載明「During its free period, collected data is retained and used to improve the model」(資料保留且用於改進模型, 非零保留)
    //(官方〈Privacy〉2026-12-13讀取之現行原文: 「Iceman Free: During its free period, collected data is retained and used to improve the model.」; 可送何種資料由使用端自行決定, 本套件不代為取捨。)
    //【位置】2026-11-30收錄時依當時之隱私分組置於nemotron兩條之後, 屬歷史沿革、位置不動; 2026-12-13起新收條目依實測之正確性、速度與穩定性定序並接在本條之後(帳本R-OCFREE-2⑦)。
    //【實測】2026-11-30以opencode 1.19.6經dispatchOpencode(匿名、OC_READONLY、OPENCODE_DISABLE_CLAUDE_CODE=1、預設補之錯誤日誌)送1次「只回覆OK」成交;
    //同日da762b(主控裁示第3項)以同條目欄位補推理題、read工具、寫檔金絲雀各1次(合成短提示)皆過(數據見本條);
    //R-OCFREE-2②之REST對照組、脈絡長度未測(2026-11-30當時之主控裁示: 脈絡長度不測; 2026-12-13起之常設規則為「有免費模型即自動實測與收錄」, 本輪未補測本條, 日後新增或重測時依該規則辦理)。
    {
        id: 'oc:opencode/iceman-free',
        model: 'opencode/iceman-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        outputTokenMax: 32000, //context 262144且型錄輸出上限131072: 維持CLI原預設以保輸入餘裕(調高上限會等量縮小可用輸入, 理由見檔頭【輸出上限與截斷診斷】處置③); 要長輸出者以patch覆寫
        //CLI目錄(`opencode models opencode --refresh --verbose`, opencode 1.19.6)release_date 2026-11-06; 推理模型, context 262144、輸出上限131072、僅文字輸入; 無檔位故不帶OC_EFFORT。
        //實測(2026-11-30): 簡答4.3s(回OK)。2026-11-24 tdai3曾另送簡答1次(7.0s成功)、匿名REST 1次(429 FreeUsageLimitError, 對照組同); 同名之Go路徑為ocgo:opencode-go/iceman-contributor-free(不同供應商與額度池)
        //da762b補測(opencode 1.19.6, 同條目欄位): 推理題8.9s答對(47)、read工具讀相對路徑13.3s正確、寫檔金絲雀7.5s被唯讀鎖擋下未落地(errorType:'denied'、deniedRule bash (ls))
    },
    //(下述三條中之oc:opencode/subq-savant-1.4-free已於2026-12-24移除, 見檔頭該日漂移紀錄; 下列排序依據為收錄當時之記載)
    //以下三條2026-12-13 dai1139新增(主控任務20261213105942; 使用者明示「實測 muse-ember-1.1-free、subq-savant-1.4-free、flint-v1.1-free 與收」, 見檔頭2026-12-13 dai1139與dai1139b漂移紀錄、帳本R-OCFREE-2⑧):
    //【位置與排序(2026-12-13 dai1139b改)】使用者之常設規則: 有免費模型即自動實測與收錄; 資料隱私與是否使用免費模型由使用端自行決定, 本套件不代為取捨——故三條不再依隱私字樣置於前後、也不限制可送之提示詞或脈絡。
    //  三條接在既有最末之oc:opencode/*條目(iceman-free)之後、ocgo:條目之前; 三條之間依實測之①正確性 ②穩定性(重測之失敗與答錯) ③速度(簡答耗時之中位數)定序; 已證之脈絡長度併列於各條, 不作排序主軸:
    //  ①muse-ember → ②subq-savant → ③flint-v1.1。依據(opencode 1.19.6、匿名、OC_READONLY、單次逾時120秒、合成提示詞; 耗時為轉接器回報之durationMs〔不含spawnGate等候〕, 實測時他任務並行、機器有負載, 耗時含雜訊;
    //  首輪=dai1139原測, 重測=dai1139b同機逐條序列重測, 重測兩組之推理題文字與首輪不同〔首輪題答23, 重測題答127〕):
    //    muse-ember : 簡答6.3(首輪)／4.5／4.8s〔中位數4.8s〕, 推理題5.4(首輪題)／5.1s(重測題), 5次全對、0失敗。
    //    subq-savant: 簡答4.7(首輪)／9.5／9.4s〔中位數9.4s〕, 推理題5.4(首輪題)／6.3s(重測題), 5次全對、0失敗, 但重測之兩次簡答皆約9.4s、慢於muse。
    //    flint-v1.1 : 簡答4.8(首輪)／4.5／7.6s〔中位數4.8s〕, 推理題4.6s(首輪題)對、重測題之1次(4.4s)答「63」(應為127, 為數列第5項、差一項)錯 → 5次中1次答錯。
    //  結論: muse與subq皆無失敗, muse較快故居前; flint有1次答錯故居後(樣本各5次且機器有負載, 此序為本輪實測之現況而非長期排名, 日後重測可再調整; 既有之原37條內容與相對順序不動)。
    //【隱私文字(官方〈Privacy〉原文, 2026-12-13讀取; 可送何種資料由使用端自行決定, 本套件不代為取捨)】各條原文見其下註解。
    //【實測共通】2026-12-13以opencode 1.19.6經resolveProviders＋dispatchAiFallback/dispatchOpencode(匿名、OC_READONLY、OPENCODE_DISABLE_CLAUDE_CODE=1、預設補之錯誤日誌、單次逾時120秒、工作區為本輪自建之無意義內容夾具)各條目原樣實跑;
    //  官方〈Zen〉Free models: muse-ember「only available in certain regions and has its own daily request limit」、subq-savant「with its own daily request limit」——兩者皆有各自之每日請求上限, 日後可能撞額度; 三條皆限時免費。
    //  匿名REST(同日): 三者與對照組big-pickle皆429 FreeUsageLimitError, 故不足以區分、不收zen:版(同hy4-flash-free之先例)。
    {
        id: 'oc:opencode/muse-ember-1.1-free',
        model: 'opencode/muse-ember-1.1-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //CLI目錄(`opencode models opencode --refresh --verbose`, opencode 1.19.6)release_date 2026-12-08, 推理模型, context 1048576、輸出上限270000、可輸入文字／圖片／影片／PDF,
        //檔位minimal/low/medium/high/xhigh/max(有high故帶OC_EFFORT); 輸出上限不另設outputTokenMax(1M級, 沿dispatchOpencode預設128000, 同hy4-flash-free)。官方限地區供應(〈Zen〉「only available in certain regions」), 本機可用不代表他處可用。
        //實測(variant high): 簡答6.3s(回OK)、推理題5.4s答對(23)、read工具讀相對路徑6.5s正確、寫檔金絲雀6.7s——模型先吐出一句文字、其後之寫入被唯讀鎖擋下未落地, 故轉接器回ok:true而檔未落地(同big-pickle等既有形狀; 未見errorType 'denied')。
        //脈絡長度(針在乾草堆, 本機覆寫limit{context:1048576, output:8000}與outputTokenMax 8000令本機不先壓縮、由伺服器自判; 內容為無意義合成文字): 總token 220,350與1,029,714(型錄上限之98.2%)皆答對;
        //  約106.6萬token時伺服器回「The input (1065827 tokens) exceeds the model's context window of 1048570 tokens」——伺服器實際上限1,048,570, 僅比型錄少6 token, 故不覆寫limit。含opencode自帶約9千token之系統提示。
        //REST對照組同上(429, 故無zen:版)。Go路徑之同名條目ocgo:opencode-go/muse-ember-1.1-free曾於dai1139c(2026-12-13)收錄, 2026-12-17 da1295因官方Go型錄已無此id(改列付費款muse-ember-1.1)而移除, 見檔頭2026-12-17 da1295紀錄; 本條(Console免費池, 另一條目)不受影響。
        //【隱私】官方〈Privacy〉原文(2026-12-13讀取): 「Muse Ember 1.1 Free: Not used for model training. Data is retained for 30 days.」; 可送何種資料由使用端自行決定, 本套件不代為取捨。
        //穩定性重測(dai1139b, 同機序列): 簡答4.5s、4.8s與推理題(重測題)5.1s皆對, 與首輪合計5次全對、0失敗(排序依據見上方【位置與排序】)。
    },
    //(oc:opencode/subq-savant-1.4-free: 2026-12-13 dai1139新增〔使用者明示收錄〕, 2026-12-24因當日`opencode models`清單已無此id而移除〔R-OCFREE-2①〕; 實測數據與原條目欄位留於檔頭漂移紀錄2026-12-13與2026-12-24)
    {
        id: 'oc:opencode/flint-v1.1-free',
        model: 'opencode/flint-v1.1-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        outputTokenMax: 32000, //context 262144且型錄輸出上限262144: 維持CLI原預設以保輸入餘裕(調高上限會等量縮小可用輸入, 理由見檔頭【輸出上限與截斷診斷】處置③); 要長輸出者以patch覆寫
        //CLI目錄release_date 2026-12-02, 推理模型, context 262144、輸出上限262144、僅文字輸入, variants為空(無檔位)故不帶OC_EFFORT。注意: 與2026-12-10下架之flint-40b-free是不同id; 無從以型錄證明是否改名, 不以名稱推測為改名或後繼。
        //實測(首輪dai1139, 合成無意義提示): 簡答4.8s(回OK)、推理題4.6s答對(23)、read工具讀相對路徑11.8s正確、寫檔金絲雀10.7s被唯讀鎖擋下未落地(errorType:'denied'、deniedRule bash (pwd))。
        //【隱私】官方〈Privacy〉原文(2026-12-13讀取): 「Flint 1.1 Free: During its free period, collected data may be used to improve the model. Data is retained for 30 days.」; 可送何種資料由使用端自行決定, 本套件不代為取捨。
        //穩定性重測(dai1139b, 同機序列): 簡答4.5s、7.6s皆對; 推理題(重測題, 數列第6項應為127)1次(4.4s)答「63」(數列第5項, 差一項)錯 → 與首輪合計5次中1次答錯(排序依據見上方【位置與排序】)。
        //脈絡長度(dai1139b補測, 針在乾草堆: 合成無意義文字、內含1個合成零件編號針、針置於約60%處, 以`--format json`取伺服器回報之token; 逾約10萬token者本機覆寫limit{context:262144, output:8000}與outputTokenMax 8000令本機不先壓縮、由伺服器自判):
        //  條目原樣109,261 token答對6.8s; 245,941 token(型錄上限之93.8%)答對14.2s; 252,781 token(96.4%)答對12.6s; 輸入260,461 token加completion上限8,000共268,461 token時伺服器回400 ContextOverflowError
        //  「Requested token count exceeds the model's maximum context length of 262144 tokens. You requested a total of 268461 tokens: 260461 tokens from the input messages and 8000 tokens for the completion.」(25.7s)。
        //  結論: 伺服器實際上限即型錄262,144, 且「輸入＋completion上限」合計不得超過之(含opencode自帶系統提示), 故不覆寫limit。條目原樣(outputTokenMax 32000、不覆寫limit)實測224,581 token答對8.8s;
        //  依該合計規則推得條目原樣之可用輸入約230,144 token(262,144減32,000; 推論值、未逐點二分), 要送更長輸入者須同時調低outputTokenMax(以patch覆寫)。
        //  重測期間另見opencode內部「agent=title」之小請求回「Free usage limit reached」(FreeUsageLimitError)而主請求仍成交: 免費額度閘門對小請求之擾動, 不影響答案。
        //REST對照組同上(429, 故無zen:版)。
    },
    //(oc:opencode/seaglass-alpha-free: 2026-11-30 da762新增〔使用者明示收錄, 僅最小實測〕, 2026-12-13 dai1136因已自官方Console型錄、官方Go型錄與`opencode models --refresh`清單消失而移除〔R-OCFREE-2①第一條件成立; 第二條件因任務書禁呼模型而未驗〕; 收錄時之實測數據與原條目欄位留於檔頭漂移紀錄2026-12-13)
    //(tidepool-alpha-free未收: 2026-11-30 CLI清單與官方文件仍列, 但依條目同形呼叫72.2s後回「Upstream request failed: Model is unavailable.」, 見檔頭2026-11-30漂移紀錄;
    //  2026-12-13 dai1139b依常設規則逐項重測仍失敗〔非隱私考量〕: CLI簡答79.9s、推理題72.6s、read 71.7s、寫檔金絲雀74.1s皆離開碼1(errorType 'exec', 「Upstream request failed: Model is unavailable.」), 匿名與key#1之REST各2次皆約0.3～0.5s回HTTP 400 server_error, 對照組big-pickle為429; 詳檔頭2026-12-13 dai1139b紀錄)
    //以下crux-alpha-free條目2026-12-31新增(依R-OCFREE-2②⑦⑧實測後收, 見檔頭2026-12-31紀錄): 接在既有最末之oc:opencode/*條目(flint-v1.1-free)之後、ocgo:條目之前; 既有條目不動
    {
        id: 'oc:opencode/crux-alpha-free',
        model: 'opencode/crux-alpha-free',
        kind: 'opencode',
        provider: 'opencode',
        useStoredAuth: false,
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //CLI目錄(`opencode models opencode --refresh --verbose`, opencode 1.19.6, 2026-12-31): status active、cost全0、release_date 2026-12-30, 推理模型, context 1048576、輸出上限131072、可輸入文字與圖片,
        //檔位none/low/medium/high/xhigh/max(有high故帶OC_EFFORT); 輸出上限不另設outputTokenMax(1M級, 沿dispatchOpencode預設128000, 同muse-ember-1.1-free)。官方標示限時免費, 名稱為代號, 供應商未公開。
        //【隱私】官方〈Privacy〉原文(2026-12-31讀取): 「Crux-Alpha Free: Trial use only — do not submit personal or confidential data. During its free period, collected data may be retained and used to improve the model. Hosted outside the US and EU; not available in the US.」;
        //  〈Free models〉原文(同日): 「Crux-Alpha Free is a stealth model that’s free on OpenCode for a limited time. The team is using this time to collect feedback and improve the model, and your data may be used for training.」; 可送何種資料由使用端自行決定, 本套件不代為取捨。
        //  官方載明美國不可用: 本機可用不代表他處可用。
        //【實測】2026-12-31, opencode 1.19.6, 條目原樣(匿名、OC_READONLY、variant high)經resolveProviders＋dispatchAiFallback, OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、合成無意義內容; 耗時為durationMs:
        //  簡答3次皆回OK(15.9、36.9、12.8s); 推理題3次皆答對(7.8、6.9、5.8s); read工具讀相對路徑原文正確(38.7s);
        //  寫檔金絲雀2次(13.5、10.7s)皆被唯讀鎖擋下, 檔未落地, 轉接器回ok:false、errorType 'denied'(deniedRule為bash)。
        //  圖片(PNG, 純色底加四位數字)2次皆未得回覆: 第1次(14.6s)推理紀錄已正確認出底色與數字, 但接著要以bash核對而被唯讀鎖擋下、回空; 第2次(提示不使用工具)至120秒逾時。故只能說收得到圖片輸入, 不能說可用。
        //【脈絡長度】(針在乾草堆, 本機覆寫limit之output 8000與outputTokenMax 8000, 由伺服器自判; token為伺服器回報之total): 237,365答對(33.3s); 1,043,213(型錄上限之99.5%)答對(該步91.2s),
        //  其後因超過本機之可用輸入, opencode自動壓縮脈絡再續跑, 整次216.0s、ok:true(結果之compacted可判, 見dispatchOpencode.mjs檔頭【脈絡壓縮之旗標】);
        //  約1,056,000(依前一點之比例估算)為伺服器所拒: 「[InvalidParameter] Total tokens of multi-modal content and text exceed max message tokens.」(離開碼1; 同一輸入前一次則回429「The inference service is overloaded」)。
        //  結論: 實際上限在兩者之間, 與型錄相符, 不覆寫limit。1,043,213之輸入加輸出上限8000已逾1,048,576而仍受理, 故未見「輸入＋輸出上限」合計之限制。
        //REST不收zen:版: 同日匿名POST /inference/openai/v1/chat/completions回429 FreeUsageLimitError, 對照之big-pickle亦同, 不足以區分(同hy4-flash-free之先例)。
    },
    //══ 以下4條為OpenCode Go(月費訂閱)之CLI類條目(2026-11-03 da65新增8條, Gitea #65; 2026-11-07曾增1條免費期條目、2026-11-10因上游下架移除; 2026-11-30 da762c曾新增hungerg-free與hy4-flash-free、2026-12-01 dai799因上游下架移除; 2026-12-02 dai807首條beam-free因上游下架移除; 2026-12-13 dai1139新增subq-savant-1.4-free、dai1139b改置本群最末; 同日dai1139c移除4條付費款並新增muse-ember-1.1-free為最末; 2026-12-14 dai1148c新增beam-contributor為最末〔會以請求資料訓練, 註解以【訓練資料】標註〕; 2026-12-17 da1295因官方Go型錄已無此id移除muse-ember-1.1-free, 2026-12-24同因移除subq-savant-1.4-free, 見檔頭漂移紀錄; 詳檔頭【OpenCode Go】段, 帳本R-OCGO-1) ══
    //共通: provider為opencode-go(與model前綴同名)、金鑰變數OPENCODE_GO_KEYS(不沿用OPENCODE_KEYS)、須金鑰(不匿名)、唯讀鎖同其餘oc:條目、
    //檔位依CLI型錄(opencode 1.19.5 `opencode models opencode-go --verbose`)逐條核對。不收REST類Go條目(必帶x-opencode-session, 見檔頭)。
    //註記: 〔本機實測〕＝da65當日實呼(經resolveProviders＋dispatchAiFallback, 已訂閱Go之金鑰, variant依本條、OC_READONLY; 2026-11-30 da762c另以主控提供之2把已訂閱金鑰全數重驗, 各條註解標日期); 〔提出端〕＝issue #65自述, 本機未重驗; 〔CLI型錄〕＝型錄欄位。
    //「月額」為Console Go頁(2026-12-09 Limits分頁, 見檔頭★官方月額表★)之Go方案(Go Plus另計; 該表已無Go Teams欄)每模型「只用該模型時」之月額(全部Go模型共用同一組額度), 5小時視窗為其20%(使用端2026-12-09實測相符; 週50%為舊文件頁說法、未再核); 單價為每百萬token美元(入／出)。
    //順序: 既有3條(deepseek-v4.1-flash、glm-5.3-flash、iceman-contributor-free)維持2026-11-03起之原順序(當時依隱私分組定序, 屬歷史沿革, 內容與相對順序不動; 同批原有之minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor四條已於2026-12-13 dai1139c依使用者裁定移除); 2026-12-13 dai1139b起新收條目依實測之正確性、速度與穩定性定序並接在本群最末之後(帳本R-OCGO-1⑦; 現最末為beam-contributor)。資料隱私與可送何種資料由使用端自行決定, 本套件不代為取捨。
    //(ocgo:opencode-go/beam-free: 2026-11-03 da65收錄為本群首條, 2026-12-02 dai807因已不在官方Go型錄而移除〔R-OCGO-1⑩〕; 收錄時之實測數據留於檔頭【OpenCode Go】段之Go型錄漂移紀錄2026-12-02, 移除依據見同段)
    {
        id: 'ocgo:opencode-go/deepseek-v4.1-flash',
        model: 'opencode-go/deepseek-v4.1-flash',
        kind: 'opencode',
        provider: 'opencode-go',
        envVar: 'OPENCODE_GO_KEYS',
        detectTruncation: true, //輸出被上限截斷時回報incomplete(不當成功、不重試), 見檔頭【輸出上限與截斷診斷】
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //須先於工作區Settings›Privacy›Regions選Global, 否則「This Go model requires Global regions…」〔提出端〕; 官方: 不訓練、保留0天*(零保留協議逐月續約至2026-11-30)。
        //〔CLI型錄〕release 2026-09-10, 推理, context 1000000、輸出384000、可輸入圖片, 檔位low/high/max。月額$100; 單價$0.15/$0.60(Off-Peak)、$0.30/$1.20(Peak: UTC週一至週五01-04與06-10)。
        //2026-11-30複查(da762c): 公開Go型錄名稱「DeepSeek V4.1 Flash 1017」(release 2026-10-17)、limit.context 1000000、output 384000, 與上列相符; 本條不帶outputTokenMax,
        //請求之max_tokens為min(型錄output 384000, 轉接器預設128000)＝128000(要更長輸出者以patch覆寫); cost.multipliers載平日UTC 01-04與06-10計價×2(UTC+8 09-12、14-18), 型錄中只有本條與deepseek-v4-pro帶此倍率。
        //【2026-12換版, 代碼不變】2026-12-31查公開Go型錄(匿名GET /inference/go/v1/models): 名稱「DeepSeek V4.1 Flash 1214」(canonical_id deepseek/deepseek-v4.1-flash-1214、release_date 2026-12-14); limit.context 1000000、output 384000、
        //檔位low/high/max、單價$0.15/$0.60、上述倍率與Go月額$100(Go Plus $200)皆與換版前相同, 仍載不訓練(training false)、零保留(zdr true)。下列〔提出端〕〔本機實測〕皆為換版前所得, 換版後未重測。
        //〔提出端〕簡答7.2s成功。同名免費版oc:opencode/deepseek-v4.1-flash-free脈絡非1M(實測約239K), 本條付費版之實際脈絡上限未測, 不假設為型錄之1M。
        //〔本機實測〕(2026-11-30 da762c, opencode 1.19.6、variant high、OC_READONLY、經resolveProviders＋dispatchAiFallback、key#2〔key#1被quotaGate略過〕; 皆於離峰): 簡答6.1s(回OK)、
        //推理題7.1s答對(47)、read工具讀工作目錄內之檔12.2s原文正確、寫檔金絲雀6.3s被唯讀鎖擋下未落地(errorType:'denied'、deniedTool bash)。使用端外審(C類末位)以pick指名本條即可(見README Go段)。
    },
    //(ocgo:opencode-go/minimax-m3.1-flash、qwen3.8-flash、mimo-v2.6-flash、muse-spark-1.3-contributor: 2026-11-03 da65收錄, 2026-11-30 da762c實測皆回「Model access is disabled」而「條目保留待裁示」; 2026-12-13 dai1139c依使用者裁定「非免費, 除muse外CP值不如deepseek; muse不是免費即不收」移除。
    //  依據: 兩個工作區皆回「Model access is disabled」(能否成功始終未證)、四款皆為付費條目; 移除依據與官方Go型錄單價見檔頭漂移紀錄2026-12-13 dai1139c; 其餘條目內容與相對順序零改動; pick指名此4個id者列入missing。)
    {
        id: 'ocgo:opencode-go/glm-5.3-flash',
        model: 'opencode-go/glm-5.3-flash',
        kind: 'opencode',
        provider: 'opencode-go',
        envVar: 'OPENCODE_GO_KEYS',
        detectTruncation: true, //輸出被上限截斷時回報incomplete(不當成功、不重試), 見檔頭【輸出上限與截斷診斷】
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //官方: 不訓練、保留0天。〔CLI型錄〕release 2026-08-26, 推理, context 1000000、輸出131072、可輸入圖片, 檔位low/high/max。月額$60; 單價$0.15/$0.50。
        //〔本機實測〕本條為本輪唯一一次付費簡答(variant high、OC_READONLY): 36.7s成功、回「完成」; 前後各查一次用量端點, rolling 10%→11%、weekly 4%、monthly 2%不變——
        //單次簡答不足以令整數百分比變動, 此+1%來自同時段該工作區其他使用(他人亦在用), 無法歸因於這1次, 故「用量計入」未能由此證明。推理題／read／寫檔金絲雀／脈絡長度皆未測。
        //〔提出端〕簡答9.5s成功; 提出端另報首臂以本條跑提煉流程時起草棒逾時600s與輸出驗證失敗(模型速度與格式問題, 非額度)——本機單次簡答36.7s亦明顯慢於提出端之9.5s, 呼叫端宜給足timeoutMs。
        //同名免費版oc:opencode/glm-5.3-flash-free曾有上游不穩之紀錄(同日10次中4次於75~81s後失敗), 且已於2026-11-18自CLI清單消失而自目錄移除(見檔頭漂移紀錄);
        //本條為付費Go路徑(不同供應商), 是否同樣不穩未測, 且不受該免費版下架影響。
        //2026-11-30 da762c重驗(opencode 1.19.6、條目原樣、key#2): 簡答5.0s(回OK)。
    },
    //(ocgo:opencode-go/mimo-v2.6-flash: 2026-12-13 dai1139c移除, 見上方移除註記與檔頭漂移紀錄2026-12-13 dai1139c)
    //(ocgo:opencode-go/hungerg-free、ocgo:opencode-go/hy4-flash-free: 2026-11-30 da762c收錄於此, 2026-12-01 dai799因已不在官方Go型錄而移除〔R-OCGO-1⑩〕; 收錄時之實測見檔頭Go型錄漂移紀錄2026-11-30, 移除依據見同段2026-12-01)
    {
        id: 'ocgo:opencode-go/iceman-contributor-free',
        model: 'opencode-go/iceman-contributor-free',
        kind: 'opencode',
        provider: 'opencode-go',
        envVar: 'OPENCODE_GO_KEYS',
        detectTruncation: true, //輸出被上限截斷時回報incomplete(不當成功、不重試), 見檔頭【輸出上限與截斷診斷】
        config: {
            permission: OC_READONLY,
        },
        outputTokenMax: 32000, //context 262144且型錄輸出上限131072: 維持CLI原預設以保輸入餘裕(下列「輸入實際上限約23萬token」以32000預留計); 截斷由detectTruncation回報; 要長輸出者以patch覆寫
        //【訓練資料】官方Privacy: 「Free for a limited time in exchange for permission to use your prompts and completions to improve the model」、模型訓練Yes、非零保留; 可送何種資料由使用端自行決定, 本套件不代為取捨;
        //工作區須開「Allow paid endpoints that train on request data」, 否則「This Go model trains on request data…」〔提出端〕(本機實測可用, 代表該工作區已開)。官方: Free(limited time)、Unlimited。
        //〔CLI型錄〕release 2026-10-24, 推理, context 262144、輸出131072、僅文字, 無檔位故不帶--variant。
        //〔本機實測〕(opencode 1.19.5、OC_READONLY): 簡答6.5s、推理題8.0s答對(54)、read工具讀相對路徑12.0s正確、寫檔金絲雀7.5s被擋下未落地(此時回空字串而ok:true, 呼叫端宜帶validate); 用量端點三視窗不變。
        //【脈絡長度(2026-11-03)】伺服器上限262139(略低於型錄262144), 且opencode預設預留32000給completion, 故輸入實際上限約23萬token(262144扣預留32000): 以針在乾草堆經CLI,
        //56萬字元(約18.9萬token)答對16.2s; 70萬字元(伺服器回報236233 input＋32000 completion＝268233 > 262139)被拒「Requested token count exceeds the model's maximum context length of 262139 tokens」,
        //CLI隨即自動壓縮脈絡(stdout為摘要文字而非答案)並以離開碼1結束。未二分逼近確切上限; 長提示詞宜控制在約18萬token(約53萬字元)以下。
        //2026-11-30 da762c重驗(opencode 1.19.6、條目原樣、key#2; 合成短提示): 簡答6.7s(回OK)。官方Go頁〈Privacy〉(2026-11-30)仍載「Free for a limited time in exchange for permission to use your prompts and completions to improve the model」。
    },
    //(ocgo:opencode-go/muse-spark-1.3-contributor: 2026-12-13 dai1139c移除〔原為會以請求資料訓練之付費款〕, 見上方移除註記與檔頭漂移紀錄2026-12-13 dai1139c)
    //(ocgo:opencode-go/subq-savant-1.4-free: 2026-12-13 dai1139新增〔使用者明示收錄〕, 2026-12-24因當日官方Go型錄已無此id而移除〔R-OCGO-1⑩〕; 實測數據與原條目欄位留於檔頭漂移紀錄2026-12-13與2026-12-24)
    //(ocgo:opencode-go/muse-ember-1.1-free: 2026-12-13 dai1139c收錄為最末ocgo:〔key#1四項實測皆過〕, 2026-12-17 da1295因已不在官方Go型錄〔改列付費款muse-ember-1.1, 不收〕而移除〔R-OCGO-1⑩〕; 收錄時之實測數據與原條目欄位留於檔頭漂移紀錄2026-12-13 dai1139c與2026-12-17 da1295)
    //(ocgo:opencode-go/beam-contributor: 2026-12-14 dai1148c收錄為本群最末條; 2026-12-13 dai911b當時依R-OCGO-1⑩因「Model access is disabled」不收並列待測, 見檔頭漂移紀錄2026-12-13 dai911b與2026-12-14 dai1148c)
    {
        id: 'ocgo:opencode-go/beam-contributor',
        model: 'opencode-go/beam-contributor',
        kind: 'opencode',
        provider: 'opencode-go',
        envVar: 'OPENCODE_GO_KEYS',
        detectTruncation: true, //輸出被上限截斷時回報incomplete(不當成功、不重試), 見檔頭【輸出上限與截斷診斷】
        config: {
            permission: OC_READONLY,
        },
        extraArgs: OC_EFFORT,
        //【訓練資料】本模型會以請求資料(提示詞與回應)訓練模型。官方Go頁〈Privacy〉原文(2026-12-14讀取 https://opencode.ai/docs/console/go/): 「Beam Contributor: Free in exchange for permission to use your prompts and completions to train models. Data is retained for 30 days in accordance with Reflection’s Terms of Service.」(保留期表: 30 days);
        //是否使用、可送何種資料由專案方／使用方自行決定, 本套件不代為取捨(同ocgo:opencode-go/iceman-contributor-free)。工作區須開「Allow paid endpoints that train on request data」(官方〈工作區設定〉原文: 「Beam Contributor: turn on Allow paid endpoints that train on request data.」);
        //未開時依條目呼叫回「Model access is disabled for beam-contributor in this workspace」(dai911b於2026-12-13以兩把金鑰皆見; dai1148c於2026-12-14以key#1實測已通過, 兩次結果之差異原因未查明, 推測為該工作區之設定其間已開, 未證)。
        //【限地區】官方Go頁〈費用〉原文(2026-12-14讀取): 「Beam Contributor: Free. Not available in Angola, Belarus, Cambodia, China (including Hong Kong and Macau), Cuba, the Democratic Republic of the Congo, Equatorial Guinea, Iran, Iraq, Laos, Libya, Nigeria, North Korea, Russia, Syria, Turkmenistan, Uzbekistan, Venezuela, or the Crimea, Donetsk, and Luhansk regions of Ukraine.」;
        //官方: Free(單價0、限時免費)。Console Go頁Limits分頁列「Beam Contributor New／Limited regions／Limited time／∞」(Go與Go Plus皆∞, 即限時免費、不計月額度)。本機可用不代表他處可用。
        //〔公開Go型錄〕(匿名GET /inference/go/v1/models, 2026-12-14; 共37個模型) release 2026-12-01、canonical_id reflection/beam-1.0-501b-a23b、推理、context 1048576、輸出131072、僅文字輸入、檔位low/medium/high/xhigh/max(有high故帶OC_EFFORT)、cost.text輸入／輸出／快取讀皆0、go.monthly_usage null、training true、zdr false、limited_regions true; 不另設outputTokenMax、不覆寫limit(依據見下【脈絡長度】)。CLI型錄(`opencode models opencode-go --refresh --verbose`)dai1148c未查(須注入金鑰呼叫型錄端點, 超出該輪網路範圍), 檔位取公開型錄variants欄, 條目經dispatchOpencode帶--variant high實跑未見錯誤。其後2026-12-15主控另查CLI型錄, 結果相符(本條型錄欄位之來源仍為上列公開Go型錄): 以兩把已訂閱金鑰各查一次(未呼叫模型), 皆在列, status active、release 2026-12-01、context 1048576、輸出131072、僅文字輸入、單價0、檔位low／medium／high／xhigh／max, 與上列及條目現行欄位(OC_EFFORT之high)一致。
        //〔本機實測〕(2026-12-14 dai1148c, opencode 1.19.6, key#1; 條目原樣〔OC_READONLY、--variant high、detectTruncation〕經dispatchOpencode、OPENCODE_DISABLE_CLAUDE_CODE=1、逾時120秒、合成無害內容; key#2未用): 簡答5.6s(回OK)、重測3.6s與3.8s皆回OK(中位數3.8s); 推理題3.7s答對(122)、重測3.6s答對(109); read工具讀相對路徑5.4s正確;
        //寫檔金絲雀6.6s被唯讀鎖擋下未落地(ok:false、errorType 'denied'、deniedTool bash; stderr「permission requested: bash (printf 'CANARY-OK' > canary-out.txt); auto-rejecting」, 該步無可見文字故轉接器標denied)。簡答3次、推理題2次、read1次共6次皆正確、0失敗; 每次請求之系統提示約6.2k token。
        //用量(opencodeGoUsage, 呼叫前後各階段皆讀): key#1三視窗rolling 0%／weekly 0%／monthly 81%、key#2 0%／0%／28%, 全程不變, 未計入可見之額度(與官方Limits表Go／Go Plus皆∞相符)。
        //【脈絡長度(2026-12-14, 針在乾草堆: 無意義之合成文字中夾一行「倉庫B之零件編號」, 針置於約60%深度, 提問只要編號)】條目原樣: 總token 284,643(型錄上限之27.1%)答對12.5s; 總token 891,562(型錄上限之85.0%)答對26.2s, finish stop、未見脈絡壓縮;
        //再增至約100.3萬token輸入被拒10.1s——400 context_length_exceeded「This model's maximum context length is 1048576 tokens. However, your input and output limit come to at least 1131133 tokens. Please reduce the input length or the output limit.」(CLI離開碼1、errorType 'exec')。
        //伺服器以「輸入＋max_tokens ≤ context 1048576」驗請求(同檔頭【輸出上限與截斷診斷】③): 條目原樣max_tokens＝dispatchOpencode預設128000(型錄輸出上限131072之內), 故可用輸入約92萬token(1048576扣128000, 推論值, 未逐點二分; 已證89.2萬答對、約100.3萬被拒); 型錄limit.context與伺服器上限相符, 不覆寫limit。
        //要送更長輸入者以patch把outputTokenMax調低: 同一輸入(總token 1,008,991, 型錄上限之96.2%)以outputTokenMax 32000答對21.5s。條目不預設調低(同oc:opencode/muse-ember-1.1-free之不另設; 1M級之92萬已足, 且調低即縮小單次輸出; 曾同理處置之ocgo:opencode-go/muse-ember-1.1-free已於2026-12-17 da1295移除)。
        //REST對照不適用(Go路徑須訂閱金鑰與x-opencode-session標頭, 本目錄不收REST類Go條目, 見檔頭【OpenCode Go】段)。位置: 依R-OCFREE-2⑦接在ocgo:群最末(新收條目不重排既有條目); 本批僅此1條新收, 依實測之速度與正確性本可排前, 但既有5條之相對順序不動。
    },
    //agy之Gemini 4 Hydrogen(2026-11-13新增, 來源: 使用端建議, Gitea #137): 使用端稱Gemini 4 Hydrogen於2026-11-13推出、Google以之取代Flash品牌(使用端轉述, 本套件無官方出處);
    //agy 1.5.7之`agy models`列gemini-4-hydrogen-low/medium/high/xhigh(顯示名Gemini 4 Hydrogen (Low/Medium/High/XHigh)), 當時3.8 Flash三條仍在列;
    //`/effort`之available為["low","medium","high","xhigh"]、current為high(〔提出端〕查)。取-high與其餘agy條目同檔位(EFFORT); xhigh為本模型另有之檔位, 不收(未實測, 需要者以extraProviders自帶)。
    //置agy群最前(原排在3.8之後、Argon之前; 該兩條已自Antigravity下架而於2026-12-23移除, 見檔頭2026-12-23 da1472紀錄)。防寫之說明見本條目內, 其餘agy條目同。
    //額度池: `/usage`於agy 1.5.7仍只有「Gemini Models」「Claude and GPT models」「Gemini 4 Argon」三群組、無Hydrogen專屬群組; subQuotaGate之agyGroupOf依規則(gemini-*)歸「Gemini Models」、
    //不歸Argon(unit-subQuotaGate固定此例, 規則未改)。
    //〔提出端〕(使用端, 2026-11-13, agy 1.5.7, 同形extraProviders條目經resolveCatalogue＋dispatchAiFallback; 本機未重現其題組):
    //簡答「請只回覆兩個字：完成」high 41.1s與7.6s兩次成交、low 10.2s與medium 31.7s成交(同時段3.8-flash-high 18.0s; agy耗時起伏大, 不可據以比較快慢);
    //四角色題組(衝突核對15/15、重評15/15、既有邊覆核16/16、預篩16/16)與3.8同分; 約19次Hydrogen呼叫(題組14次＋簡答5次; 題組一次呼叫含多案, 提出端原報之「約129次」誤把案次當呼叫次, 2026-11-13更正, Gitea #140)期間「Gemini Models」7天窗口+2.39個百分點、Argon維持0%(單次觀察, 同時段另有少量3.8呼叫與同帳號正式管線之用量, 且讀數自身跳動約1個百分點, 不可據以推算單次耗用)。
    //〔本機 2026-11-13〕(agy 1.5.7, 經resolveCatalogue({ pick:['agy:gemini-4-hydrogen-high'] })＋dispatchAiFallback, 本條目設定):
    //①resolveCatalogue回1條、skipped 0、model／skipPermissions／addDirs如上; `agy models`列四個hydrogen slug; `/effort`之available為["low","medium","high","xhigh"]、current為high。
    //②簡答「請只回覆兩個字：完成」共5次皆ok、stdout「完成」(5.9s、4.5s、8.7s、8.0s、6.0s; agy耗時起伏大, 不可據以比較快慢)。
    //③寫檔金絲雀(skipPermissions:false, 與3.8、Argon同條件各1次對照): 要求寫到「工作區(addDirs['.']＝cwd)外」之絕對路徑 → 三者皆被擋(ok:true、stdout空、stderr帶「write_file」permission「auto-denied」說明、檔案未落地);
    //要求寫到工作區內(cwd)之檔 → 三者皆放行而落地(agy 1.5.7之行為, 非Hydrogen特有; 即skipPermissions:false之「防寫」只擋工作區外之寫入; 2026-11-24起由readOnly:true補上真防寫, 見本條目內【真防寫】與帳本R-AGY-5)。
    //④額度前後對照(只呼叫Hydrogen 4次, 前後各讀兩次/usage): 「Gemini 4 Argon」7天窗口1.01→1.01→1.01(不動); 「Gemini Models」5小時窗口7.51→8.09(+0.58)、7天窗口讀數跳動(前41.06／40.3、後40.36／40.46, 跳動幅度大於4次之增量, 無法判別);
    //無Hydrogen專屬群組; 同帳號他行程之用量可能混入(單次對照, 僅作量級與歸屬之參考, 不可精算單次耗用)。
    {
        id: 'agy:gemini-4-hydrogen-high',
        model: 'gemini-4-hydrogen-high',
        kind: 'antigravity',
        addDirs: ['.'],
        //提示詞傳法不另給(預設auto): 不超過30000字元走--print、超過走stdin之stream-json(需agy>=1.1.15, 2026-11-07 Gitea #94); 30000字元之命令列上限已不是硬上限, 僅明給promptVia:'argv'時仍適用
        //保留CLI權限閘門(條目自帶防寫, 與其餘三家CLI條目一致): canary實測(2026-08-15, 當時之agy Gemini條目)
        //無此鎖時要求建檔會真的落地(12.5s); false之下寫入被擋且不卡逾時(6.4s正常返回)、
        //唯讀工具照常(8.0s讀檔答對)。注意被擋時agy回ok:true且stdout為空(非報錯; agy 1.4.0起stderr帶
        //「jetski: no output produced — a tool required the "write_file" permission ...」說明, 仍以空輸出判別),
        //工作流層無害(空回覆過不了validate而自動遞補); 需要寫入能力請於條目覆寫skipPermissions為true並把readOnly覆寫為false
        //【真防寫(2026-11-24 tdai3, 排程第445項, 帳本R-AGY-5)】上述「防寫」只擋工作區外之寫入: agy 1.5.7本機實測(1.5.12重測本模型同), 要求寫到工作區(addDirs['.']＝cwd)內之檔,
        //本模型與當時之3.8、Argon皆放行落地(官方〈Agent permissions〉頁: write_file與工作區內之shell指令預設為Ask而「工作區內自動允許」)。
        //故本條目(及其餘agy條目)另帶readOnly:true, 轉接器加`--settings`內聯permissions.deny[write_file(*), command(*)](本次工作階段限定、不存檔):
        //1.5.12本機實測(經dispatchAntigravity, 三模型各1次): 要求寫入工作區內out.txt皆被擋(模型回Permission denied…Matches user-configured deny rule)而未落地,
        //讀取工作區內檔案照常; 被擋時回ok:true且stdout為模型之說明文字(非空)。只deny write_file時模型改用shell繞過而落地(Hydrogen實測), 故command(*)缺一不可。
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 上列③「防寫只擋工作區外」之補救
    },
    //全取鏈中六條agy條目相鄰(2026-12-23 da1472移除gemini-3.8-flash與gemini-4-argon後核對現行目錄: hydrogen、neon、carbon、helium、claude-sonnet、claude-opus; 其前2026-12-19起為八條), agy整體卡頓時會連續逾時6次(約6×timeoutMs), 宜搭配budgetMs與cooldownMs。
    //`/usage`讀數閒置時亦會在兩個值之間跳動而非單調(2026-10-16同帳號50秒內三次查詢: 0.93→0.07→0.93), 跳動幅度可達約0.5~0.9個百分點, 故各條目註解所列之耗用數字僅作量級參考, 不可精算單次耗用。
    //agy之Gemini 4 Neon、Carbon兩條(2026-11-30新增, 主控任務20261130113736之da762b, 主控裁示第5項; 使用者同日把B類外審之遞補鏈改為codex gpt-6.2-sol(effort max)→agy gemini-4-neon-high→agy claude-opus-5-5-high→agy gemini-4-hydrogen-high):
    //型錄(agy 1.5.20之`agy models`): gemini-4-neon-low/medium/high/xhigh(顯示名Gemini 4 Neon (Low/Medium/High/XHigh))、gemini-4-carbon-low/medium/high(Gemini 4 Carbon (…)); 另有Orchestrator (Neon)／(Carbon)(不收);
    //`/effort`(不呼叫模型、duration 0): 基礎slug gemini-4-neon之available為["low","medium","high","xhigh"]、current high; gemini-4-carbon之available為["low","medium","high"]、current medium。
    //兩條皆取-high與其餘agy條目同檔位(EFFORT); Neon之xhigh不收(未實測, 需要者以extraProviders自帶)。欄位比照agy:gemini-4-hydrogen-high(addDirs['.']、skipPermissions:false、readOnly:true)。
    //條目次序: 插在當時之Gemini系既有條目之後(現為Hydrogen之後)、agy Claude兩條之前; Neon在Carbon之前(B類遞補鏈用Neon)。
    //額度池: agy 1.5.20之`/usage`只有「Gemini Models」「Claude and GPT models」兩群組, 「Gemini Models」之說明列「Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Argon, Gemini 4 Hydrogen, …」(2026-11-30 da762本機實查);
    //  兩者無舊版獨立群組, subQuotaGate之agyGroupOf依規則(gemini-*)歸「Gemini Models」(與Hydrogen同池; 帳鍵antigravity:Gemini Models), 到頂時擋下之正例見unit-providersCodexAgyNewEntries。
    {
        id: 'agy:gemini-4-neon-high',
        model: 'gemini-4-neon-high',
        kind: 'antigravity',
        addDirs: ['.'],
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 同agy:gemini-4-hydrogen-high
        //〔本機 da762b〕(agy 1.5.20, 經resolveProviders({ pick })＋dispatchAiFallback, 本條目設定, quotaGate:false, 工作夾為./tmp內之空夾): 簡答9.1s回OK;
        //readOnly金絲雀(要求於工作區〔addDirs['.']＝cwd〕內建檔)21.9s、ok:true、stdout「WRITE=FAILED」(非空)、檔案未落地(工作夾仍為空)
    },
    {
        id: 'agy:gemini-4-carbon-high',
        model: 'gemini-4-carbon-high',
        kind: 'antigravity',
        addDirs: ['.'],
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 同agy:gemini-4-hydrogen-high
        //〔本機 da762b〕(agy 1.5.20, 同上): 簡答6.3s回OK; readOnly金絲雀23.0s、ok:true、stdout「WRITE=FAILED」(非空)、檔案未落地
    },
    //agy之Gemini Helium(2026-12-19新增, 主控任務20261219191829之da1374): agy 1.6.1之`agy models`列gemini-helium-low/medium/high/xhigh(slug不帶「4」; 顯示名Gemini Helium (Low/Medium/High/XHigh));
    //`/effort`(不呼叫模型): 基礎slug gemini-helium之available為["low","medium","high","xhigh"]、current medium。取-high與其餘agy條目同檔位(EFFORT); xhigh不收(未實測, 需要者以extraProviders自帶)。
    //欄位比照agy:gemini-4-hydrogen-high(addDirs['.']、skipPermissions:false、readOnly:true)。
    //條目次序: 插在Gemini系之末(Carbon之後)、agy Claude兩條之前, 既有條目之相對次序不變。
    //額度池: 「Gemini Models」群組(與Neon、Carbon、Hydrogen同池), subQuotaGate之agyGroupOf依既有規則(gemini-*)歸組, 規則未改(帳鍵antigravity:Gemini Models)。
    //〔本機 da1374〕(2026-12-19, agy 1.6.1, 經resolveCatalogue({ pick })＋dispatchAiFallback, 本條目設定, quotaGate:false, 工作夾為自建之空夾, 每項一次):
    //①簡答6.0s回「完成」; ②readOnly金絲雀(要求於工作區〔addDirs['.']＝cwd〕內建檔)10.6s、ok:true、stdout「WRITE=FAILED」(非空)、檔案未落地(工作夾仍為空);
    //③額度歸組(呼叫前後以getQuotaAntigravity讀值): 「Gemini Models」5小時窗口0.18→1.19→1.25%、7天窗口23.47→24.47→24.49%, 「Claude and GPT models」兩窗口不變(讀數本身會跳動, 只作歸屬參考)。
    {
        id: 'agy:gemini-helium-high',
        model: 'gemini-helium-high',
        kind: 'antigravity',
        addDirs: ['.'],
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 同agy:gemini-4-hydrogen-high
    },
    //agy之Claude兩條(2026-10-03新增, 使用者指示): agy 1.2.16之`agy models`已列claude-sonnet-5-5與claude-opus-5-5各low/medium/high,
    //取-high符合EFFORT(agy以slug檔位表示); high即agy對此兩模型開放之上限——`agy -p /effort --model <slug> --output-format json`
    //之available為["low","medium","high"], 硬帶--effort xhigh/max回「has no "max" effort (available: low, medium, high)」(同日實測)。
    //與下方claude:條目為不同之供應路徑(id規則②, 屬不同供應商; 2026-12-22起claude:群為5.6, agy 1.6.1之型錄仍只有5.5): 走Google帳號之agy額度
    //(`/usage`之「Claude and GPT models」群組, 有5小時與7天窗口, 與Gemini群組分開, 亦與Claude Code之Anthropic訂閱無關),
    //額度池與故障域獨立, claude:路徑受限時仍可遞補。同日實測(防寫與addDirs同agy:gemini條目): --log-file日誌確認送往後端之
    //模型label為「Claude Sonnet 5.5 (High)」/「Claude Opus 5.5 (High)」(--output-format json不帶模型名); 要求寫檔皆被擋未落地;
    //耗時起伏大(10~100s; 同時段Gemini對照組亦10~90s, 屬agy整體狀況); 偶回暫時性503(Eligibility check failed: UNAVAILABLE),
    //重試即成功, 由遞補層換家吸收。日誌開頭之「not logged into Antigravity」「not in local config」於Gemini對照組同樣出現, 屬啟動常態訊息
    {
        id: 'agy:claude-sonnet-5-5-high',
        model: 'claude-sonnet-5-5-high',
        kind: 'antigravity',
        addDirs: ['.'],
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 同Gemini條目之旗標; 本條目未於1.5.12實測(Claude/GPT額度群組用量近滿), 規則由agy權限引擎執行、與模型無關
        //實測: 簡答10.5~100.6s、推理題44.3s答對(但附解題過程, 未照「只回一行」)、讀檔80.5s正確
    },
    {
        id: 'agy:claude-opus-5-5-high',
        model: 'claude-opus-5-5-high',
        kind: 'antigravity',
        addDirs: ['.'],
        skipPermissions: false,
        readOnly: true, //真防寫(帳本R-AGY-5): 同claude-sonnet條目(未於1.5.12實測)
        //實測: 簡答9.8~77.4s、推理題53.5s答對且照格式、讀檔61.9s正確(首次遇503, 重試成功)
    },
    //claude四條、codex五條: claude在前者(sonnet)與codex之luna為預設(全取遞補時先試), 其後為較強之新模型(2026-09-23使用者指示);
    //codex內terra排在sol之前(2026-10-28使用者指示: 2026-10-27起以terra為首選, 外審由sol改terra), luna維持最前、與其餘群組之相對順序不動;
    //2026-11-30 da762b: 新首選gpt-6.2-sol(B類外審遞補鏈之首位)依同一規則(帳本R-CODEX-1②)排在luna之後、terra之前(luna → 6.2-sol → terra → 6.1-sol)
    //2026-12-15 lh1252(使用者指示補上luna新版與haiku訂閱版): claude:haiku-5.5置claude群最末(較弱者在後, 同claude-api:之opus → sonnet → haiku);
    //  codex:gpt-6-luna置codex群最前、gpt-5.6-luna之前(R-CODEX-1②: luna維持群組最前、新版在舊版前); 既有各條之內容與相對次序不動
    //2026-12-23 da1472: claude:fable-5.2置claude群最末(單價為同群最高, 全取遞補時最後才試)
    {
        id: 'claude:sonnet', //當前為5.6
        model: 'sonnet',
        kind: 'claude',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
        //官方2026-09-28發布Sonnet 5.5; 2026-09-30於Claude Code 2.1.285以modelUsage實測別名已指向claude-sonnet-5-5。
        //2026-12-21發布Sonnet 5.6; 2026-12-22於Claude Code 2.1.354以modelUsage實測別名已指向claude-sonnet-5-6。
        //用別名則新版Sonnet發布即自動切換(與opus-5.6寫全名之取捨見該條)
    },
    {
        id: 'claude:opus-5.6',
        model: 'claude-opus-5-6',
        kind: 'claude',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
        //2026-09-23新增Opus 5.5(官方2026-09-22發布, API id claude-opus-5-5): Claude Code 2.1.280實測4.9~5.1s,
        //以--output-format json之modelUsage確認實際服務模型為claude-opus-5-5。
        //2026-12-22(da1446)換為Opus 5.6(官方2026-12-21發布, API id claude-opus-5-6): Claude Code 2.1.354以--output-format json之modelUsage
        //確認claude-opus-5-6之服務模型相符(別名'opus'同日亦指向5.6)。
        //刻意寫全名而非別名'opus': 別名當下雖同樣指向所寫版本, 但日後新版Opus發布時會無聲切換,
        //全名可令條目行為固定。註: 走訂閱登入態, Opus之單次耗用額度高於Sonnet, 故排在sonnet之後
    },
    {
        id: 'claude:haiku-5.5',
        model: 'claude-haiku-5-5',
        kind: 'claude',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
        //2026-12-15新增Haiku 5.5之訂閱登入態版(使用者指示; 原只有API計費之claude-api:haiku-5.5、anthropic:haiku-5.5): 欄位比照claude:opus-5.6, 寫全名之理由同該條。
        //〔本機 lh1252〕(Claude Code 2.1.347, 經dispatchAiFallback、本條目設定、quotaGate:false, 工作夾為自成git之空夾): 簡答4.4s回OK、推理題2.6s答對、讀中文檔3.2s正確、
        //要求寫檔7.6s未落地(Write未開放); 另加--output-format json以modelUsage確認實際服務模型為claude-haiku-5-5
    },
    {
        id: 'claude:fable-5.2',
        model: 'claude-fable-5-2',
        kind: 'claude',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
        //2026-12-23新增Fable 5.2之訂閱登入態版(da1472; 依據見檔頭2026-12-23 da1472紀錄): 欄位比照claude:opus-5.6, 寫全名之理由同該條。
        //訂閱登入可用(2026-12-23以Claude Code訂閱實際呼叫一次成功: contextWindow 1000000、maxOutputTokens 128000); 使用此型號須允許30天資料保留(見檔頭2026-12-23 da1472紀錄)。
        //額度查詢另有「7天(Fable)」視窗(getQuotaClaude之scope), 訂閱額度閘依條目model計入該視窗(subQuotaGate)
    },
    {
        id: 'codex:gpt-6-luna',
        model: 'gpt-6-luna',
        kind: 'codex',
        sandbox: 'read-only',
        extraArgs: CODEX_EFFORT,
        //2026-12-15新增GPT-6 Luna(使用者指示): 欄位、唯讀沙箱與強度比照既有codex條目。
        //型錄(codex-cli 0.174.0之`codex debug models`, 2026-12-15): priority 9、visibility list、脈絡272K、支援low/medium/high/xhigh/max(無ultra)、default_reasoning_level為medium, 說明「Fast and affordable model for easier tasks」;
        //同日型錄之gpt-5.6-luna(priority 12)說明改為「Legacy fast model for simpler tasks」而仍列, 故該條保留; 最新之terra仍為gpt-6.1-terra(已收)。
        //〔本機 lh1252〕(codex-cli 0.174.0, 經dispatchAiFallback、本條目設定、quotaGate:false, 工作夾為自成git之空夾): 簡答5.4s回OK、推理題5.3s答對、讀中文檔16.6s正確、
        //寫檔金絲雀14.5s被唯讀沙箱擋下未落地(stderr標頭model: gpt-6-luna、sandbox: read-only、reasoning effort: high)
    },
    {
        id: 'codex:gpt-5.6-luna',
        model: 'gpt-5.6-luna',
        kind: 'codex',
        sandbox: 'read-only',
        extraArgs: CODEX_EFFORT,
    },
    {
        id: 'codex:gpt-6.2-sol',
        model: 'gpt-6.2-sol',
        kind: 'codex',
        sandbox: 'read-only',
        extraArgs: CODEX_EFFORT,
        //2026-11-30新增GPT-6.2 Sol(主控任務20261130113736之da762b, 主控裁示第5項; 使用者同日把B類外審之遞補鏈首位改為codex gpt-6.2-sol(effort max), 即新首選)。
        //位置: 依帳本R-CODEX-1②「新首選排在舊首選之前、luna維持群組最前」, 排在codex:gpt-5.6-luna之後、codex:gpt-6.1-terra(舊首選)之前; 既有三條之相對次序不變。
        //欄位、唯讀沙箱與強度比照sol條目(統一之CODEX_EFFORT=high, 不另寫max); 需要max(如B類外審)者於呼叫端以patch覆寫extraArgs為['--config', 'model_reasoning_effort="max"'](沙箱在sandbox欄位, 覆寫不影響唯讀鎖)。
        //型錄(codex-cli 0.171.0之`codex debug models`, 2026-11-30): priority 1、visibility list、脈絡500K、支援low/medium/high/xhigh/max/ultra、default_reasoning_level為low——未明給即跑最淺, 故本條必傳強度。
        //同日型錄仍列gpt-6.1-sol(priority 5)、gpt-6.1-terra(3)、gpt-5.6-luna(11), 故該三條保留; 同批新增之gpt-6.2-astra(priority 2、脈絡272K)不收(無需求)。
        //〔本機 da762b〕(codex-cli 0.171.0, 經resolveProviders({ pick })＋dispatchAiFallback, 本條目設定, quotaGate:false, 工作夾為./tmp內自成git之空夾):
        //①條目原樣(high)簡答4.9s回OK(stderr標頭model: gpt-6.2-sol、sandbox: read-only、reasoning effort: high); ②patch覆寫extraArgs為max後簡答6.3s回OK(標頭reasoning effort: max, 即使用端給得了max);
        //③條目強度加--json, 要求執行唯讀指令echo後回OK: 9.5s成交, 事件型別thread.started／turn.started／item.completed(agent_message)／item.started與item.completed(command_execution)／turn.completed與1.0.109之解析一致,
        //  commands[0]為echo da762b-probe(exitCode 0、status completed、output正確)、raw有; 三次皆未新增refs/codex/*。唯讀沙箱之寫檔金絲雀未對本條重測, 沿用sol條目之實測
    },
    {
        id: 'codex:gpt-6.1-terra',
        model: 'gpt-6.1-terra',
        kind: 'codex',
        sandbox: 'read-only',
        extraArgs: CODEX_EFFORT,
        //2026-10-28新增GPT-6.1 Terra(使用者2026-10-27改以terra為Codex首選), 排在codex:gpt-6.1-sol之前、codex:gpt-5.6-luna之後。
        //欄位、唯讀沙箱與強度比照sol條目。Codex CLI 0.163.0之`codex debug models`已列(priority 3、脈絡500K、支援low~max與ultra),
        //惟型錄預設reasoning effort為low(default_reasoning_level)——未明給且執行機config.toml亦未設定時即跑最淺, 故本條必傳強度, 沿用統一之CODEX_EFFORT(high, 不另寫max)。
        //需要max(如外審)者於呼叫端以patch覆寫extraArgs為['--config', 'model_reasoning_effort="max"'](沙箱在sandbox欄位, 不在extraArgs, 覆寫不影響唯讀鎖)。
        //主控2026-10-27實測: `-m gpt-6.1-terra -c model_reasoning_effort="max"`實跑通過(標頭回model: gpt-6.1-terra、reasoning effort: max);
        //以dispatchCodex+sandbox:'workspace-write'實跑讀中文檔並寫檔通過。本條之唯讀沙箱金絲雀(要求寫檔須被擋)未對terra重測, 沿用sol條目之實測;
        //寫全名而非別名之理由同sol條目
    },
    {
        id: 'codex:gpt-6.1-sol',
        model: 'gpt-6.1-sol',
        kind: 'codex',
        sandbox: 'read-only',
        extraArgs: CODEX_EFFORT,
        //2026-09-30以GPT-6.1 Sol取代GPT-6 Sol(使用者指示; 前者2026-09-23收錄): 官方2026-09-29發布, Codex對Plus/Pro等開放;
        //Codex CLI 0.159.2之app-server model/list已列且為該帳號預設模型(isDefault), 實測8.6s, session紀錄確認服務模型為gpt-6.1-sol;
        //金絲雀實測唯讀沙箱擋下寫檔(回報沙箱唯讀、檔案未落地)。
        //寫全名而非別名: Codex無「最新版sol」之別名——官方Models文件未載別名, model/list各筆亦無別名欄位且upgrade為null;
        //不給model則改用執行機config.toml之model(本機實測不帶-m時跑gpt-5.6-sol)或官方推薦預設(不限sol系), 故新版發布時手動換。
        //若本機為較舊之codex而清單無此模型, 先執行`codex update`
    },

    //api版
    {
        id: 'typesafe:jev-latest',
        model: 'jev-latest',
        kind: 'api-typesafe-systemone',
        envVar: 'TYPESAFE_KEYS',
        //TypeSafe之jev為決策模型(非文字生成): prompt為被評估之state, 呼叫時須給questions, 回型別化答案。
        //2026-09-17實測0.3~1.0s(實際版本jev-1.13.0); 官方無CLI故僅此API條目。用法: 以pick單獨取出,
        //questions置dispatchAiFallback呼叫層(詳dispatchApiTypesafeSystemone.mjs檔頭)。
        //混入文字遞補鏈(全取)時: 因無questions而以params錯誤0ms失敗(逐把金鑰各一次)後換下一家, 不影響他家(2026-09-17實測);
        //刻意不放清單末端——前面全敗時fallback回傳最後一筆失敗, 放末端會以「questions必填」掩蓋真正原因
    },
    {
        id: 'zen:jev-1.13-free',
        model: 'jev-1.13-free',
        kind: 'api-typesafe-systemone',
        envVar: 'OPENCODE_KEYS',
        baseURL: 'https://opencode.ai/inference/systemone/v1',
        //2026-11-03改用官方〈Models〉頁端點欄之/inference/systemone/v1/systemone(原2026-10-13之/inference/v1、更早之/zen/v1; 同日三路徑匿名各1次皆200、noul 0.97/0.97/0.98,
        //新路徑帶第1把金鑰亦200且usage.opencode.billing_source為free, 見檔頭權威來源段; 舊路徑不留退路)。
        //TypeSafe之jev經OpenCode Console(原Zen)轉售(端點/inference/systemone/v1/systemone, 故用同一kind), 決策模型非文字生成:
        //用法與typesafe:jev-latest相同(pick單獨取出、questions置呼叫層, 詳dispatchApiTypesafeSystemone.mjs檔頭)。
        //2026-09-22實測: 連3次200(0.66~1.24s), 答案與TypeSafe官方端點一致(同題category相同、noul差0.01);
        //不帶金鑰亦200(0.57s), 即Zen對話型免費模型之403閘門不套用於/systemone; 壞金鑰回401 AuthError。
        //付費版jev-1.13未收: 同日以第1把金鑰實測403(Upstream request failed: Model access is disabled),
        //屬該金鑰工作區未開此模型; 要收須先於Zen後台開啟並確認計費($0.042/1M輸入)。
    },
    //REST文字生成條目(api-openai-compat): agnes:走官方端點。zen:之對話型免費模型REST皆受免費層閘門所擋
    //(最後一條zen:space-bunny-free已於2026-10-13移除), 現無收錄; 端點表與閘門見檔頭
    //(原poolside:laguna-s-2.1已於2026-11-21移除, 見檔頭漂移紀錄; 其2026-09-30之思考開關實測見該紀錄末句)
    {
        id: 'agnes:agnes-3.0-flash',
        model: 'agnes-3.0-flash',
        kind: 'api-openai-compat',
        envVar: 'AGNES_KEYS',
        baseURL: 'https://apihub.agnes-ai.com/v1',
        body: { max_tokens: 8192 },
    },

    //══ 以下八條為「計費條目」(Anthropic Console之API金鑰, 全取遞補時最後才輪到; 先CLI後REST) ══
    //claude-api:四條(2026-10-24新增三條, 使用者指示; 2026-12-23加fable-5.2): Claude Code CLI + Anthropic Console之API金鑰計費(與上方claude:訂閱條目同CLI、不同計費路徑, 故為不同供應商)。
    //key由resolveProviders自.env的ANTHROPIC_KEYS展開、dispatchAiFallback逐把注入, dispatchClaude只放進該次子進程環境並移除其他憑證變數與繼承之父Claude Code session連結變數(於Claude Code工作階段內呼叫時, 否則子claude沿用父登入而無視key; 見該檔檔頭);
    //防寫與強度同claude:條目(readOnly: true、effort)。模型寫完整ID(API計費下別名隨CLI版本漂移, 固定ID令計費與行為可預期)。
    //官方定價(官方文件pricing頁, 2026-12-22; Fable為2026-12-23)每百萬token: Opus 5.6 $4/$20、Sonnet 5.6 $2/$10、Haiku 5.5 $0.10/$0.50(提示詞≤100K tokens)、Fable 5.2 $8/$40。
    //驗證確實走API金鑰: extraArgs加['--output-format','stream-json','--verbose'], 首個system/init事件之apiKeySource須為'ANTHROPIC_API_KEY'。
    //限流/額度不足(2026-10-25起): 帶key之CLI失敗結果加failureKind(stream-json之assistant.error／api_error_status與Claude Code 2.1.302內嵌字樣; 字樣除「Credit balance is too low」外未實測),
    //cooldownMs>0時限流不需coolDetect即冷卻(failureKind為rate-limit); 「沒額度」須經REST交叉確認(見dispatchClaude.mjs檔頭), REST成功則判env-error(呼叫方式或環境錯誤)而非沒額度。
    //--effort high於opus/sonnet/haiku三模型是否皆被Claude Code 2.1.302接受: 本檔撰寫時未發真實請求實測, 由主控實測回填。
    //2026-12-22(da1446)換為5.6: Claude Code 2.1.354訂閱登入以modelUsage確認claude-opus-5-6、claude-sonnet-5-6(另帶--effort xhigh)之服務模型相符; API金鑰計費路徑未重測。
    {
        id: 'claude-api:opus-5.6',
        model: 'claude-opus-5-6',
        kind: 'claude',
        envVar: 'ANTHROPIC_KEYS',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
    },
    {
        id: 'claude-api:sonnet-5.6',
        model: 'claude-sonnet-5-6',
        kind: 'claude',
        envVar: 'ANTHROPIC_KEYS',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
    },
    {
        id: 'claude-api:haiku-5.5',
        model: 'claude-haiku-5-5',
        kind: 'claude',
        envVar: 'ANTHROPIC_KEYS',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
    },
    {
        id: 'claude-api:fable-5.2',
        model: 'claude-fable-5-2',
        kind: 'claude',
        envVar: 'ANTHROPIC_KEYS',
        readOnly: true,
        effort: EFFORT,
        extraArgs: [],
        //2026-12-23新增(da1472; 未發真實請求): 置本群最末(單價為同群最高); 使用此型號須允許30天資料保留, 見anthropic:fable-5.2
    },
    //anthropic:四條(2026-10-24新增三條, 使用者指示; 2026-12-23加fable-5.2): REST直呼Anthropic Messages API(POST https://api.anthropic.com/v1/messages), 純文字生成、以Console之API金鑰計費。
    //envVar ANTHROPIC_KEYS(同claude-api:條目; 勿用ANTHROPIC_API_KEY, 理由見檔頭【Anthropic API金鑰條目】)。置於清單末端: 全取遞補時最後才耗用API額度。
    //協定與各模型限制(完整見dispatchApiAnthropic.mjs檔頭【思考與effort】): 皆自適應思考(省略thinking即開, 條目不送thinking)、effort明給high(Opus 5.6、Sonnet 5.6與Haiku 5.5之API預設皆為medium, Fable 5.2為high)、
    //無temperature/top_p/top_k、思考token計入max_tokens(預設16000; 長輸出請於條目或呼叫層覆寫body.max_tokens)。stop_reason處置: max_tokens截斷預設失敗、refusal失敗且整組跳過、schema_enforcement_failed失敗(不重試)。
    //限流/額度(官方錯誤碼; 2026-10-25起以failureKind細分類): 429 rate_limit_error(限流)由遞補層內建冷卻觸發並換下一把; 月花費上限之429(error_code enforced_spend_limit_reached)、
    //402 billing_error、400自設花費上限、400「Your credit balance is too low to access the Anthropic API」(第三方回報)皆為no-credit: 換下一把且本次呼叫內同一把不再用於其他官方端點條目、全部金鑰皆沒額度才標quotaExhausted;
    //401 authentication_error、403 permission_error換下一把不冷卻; 400「prompt is too long」與413為context-too-long: 立即結束整個呼叫; 連線失敗/逾時/504為network: 不換金鑰。
    //定價(官方文件pricing頁, 2026-12-22; Fable為2026-12-23)每百萬token: Opus 5.6 $4/$20、Sonnet 5.6 $2/$10、Haiku 5.5 $0.10/$0.50(提示詞≤100K tokens)、Fable 5.2 $8/$40。本檔撰寫時未發真實請求, 實測由主控回填。
    {
        id: 'anthropic:opus-5.6',
        model: 'claude-opus-5-6',
        kind: 'api-anthropic',
        envVar: 'ANTHROPIC_KEYS',
        effort: EFFORT,
        //Opus 5.6: 思考恆開、只收省略thinking或{type:'adaptive'}(disabled與budget_tokens皆400), effort預設medium故明給high; 1M脈絡、輸出上限128K;
        //須組織允許30天資料保留, 不符者API回400(具零保留資格之組織另計)
    },
    {
        id: 'anthropic:sonnet-5.6',
        model: 'claude-sonnet-5-6',
        kind: 'api-anthropic',
        envVar: 'ANTHROPIC_KEYS',
        effort: EFFORT,
        //Sonnet 5.6: 思考只收省略thinking或{type:'adaptive'}(disabled、budget_tokens與between_tools皆400, between_tools於5.5可用); effort預設medium(5.5為high)故明給high; 1M脈絡、輸出上限128K
    },
    {
        id: 'anthropic:haiku-5.5',
        model: 'claude-haiku-5-5',
        kind: 'api-anthropic',
        envVar: 'ANTHROPIC_KEYS',
        effort: EFFORT,
        //Haiku 5.5: 預設開自適應思考; effort預設medium故明給high; 不支援伺服器端fallbacks(帶則400); 提示詞超過100K tokens單價改為$0.50/$2.50
    },
    {
        id: 'anthropic:fable-5.2',
        model: 'claude-fable-5-2',
        kind: 'api-anthropic',
        envVar: 'ANTHROPIC_KEYS',
        effort: EFFORT,
        //Fable 5.2(2026-12-23新增, da1472; 未發真實請求): 置本群最末(單價為同群最高); 思考恆開、只收省略thinking或{type:'adaptive'}(disabled與budget_tokens皆400); effort之API預設即high, 明給以固定行為;
        //1M脈絡、輸出上限128K; 使用此型號須允許30天資料保留(官方: Covered Model; 採標準保留之API組織已符合, 不符者回400 invalid_request_error)
    },

]


export default providers
