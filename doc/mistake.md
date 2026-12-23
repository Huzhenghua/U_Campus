# 问题与错误记录

> 按发生顺序编号；状态：已解决 / 未解决。

## 索引

| 编号 | 时间 | 模块 | 问题摘要 | 状态 |
|---|---|---|---|---|
| 1 | 2026-12-21 | `tests/unit.mjs` | 测试用例对象字面量键未加引号导致 SyntaxError | 已解决 |
| 2 | 2026-12-22 | `client.js` / `companion.js` | 面板显示全部必修内容而非仅未完成必修项 | 已解决 |
| 3 | 2026-12-22 | `lib/player.mjs` | Unit 1 在平台已全部完成，但面板仍显示 6 个未完成必修（词汇学练） | 已解决 |
| 4 | 2026-12-22 | `lib/player.mjs` / `lib/pages/player.js` | “我知道了”弹窗未关闭时进入第一个视频导致反复播放/暂停循环 | 已解决 |
| 5 | 2026-12-22 | `lib/player.mjs` / `lib/companion.js` | 个别情况下错误跳回 Unit 1 第一个视频并误播 | 已解决 |
| 6 | 2026-12-22 | `lib/player.mjs` | 做题注入/切题时网页重定向到 Unit 1 第一个视频 | 已解决 |
| 7 | 2026-12-22 | `lib/player.mjs` / `lib/pages/player.js` | 一直卡在“程序正在初始化，请耐心等待” | 已解决 |
| 8 | 2026-12-23 | `lib/player.mjs` | 批量取分接口全部返回 null（instance 编码错误） | 已解决 |
| 9 | 2026-12-23 | `lib/quiz-types.mjs` | 普通填空题被误判为摘要/句子填空 | 已解决 |
| 10 | 2026-12-23 | `lib/player.mjs` | 词汇学练提交返回“题目数量不匹配”/`index out of range` | 已解决 |
| 11 | 2026-12-23 | `lib/companion.js` | 重复导入 `path` 导致 SyntaxError | 已解决 |
| 12 | 2026-12-23 | `lib/player.mjs` / `lib/companion.js` | “0 分需重做”误标导致已通过任务被反复作答 | 已解决 |
| 13 | 2026-12-23 | `lib/companion.js` / `client.js` | 更新检查失败被缓存 6 小时且无手动重试入口 | 已解决 |

## #1 测试用例对象字面量键未加引号导致 SyntaxError

- **现象**：运行 `node unipus-study-companion/tests/unit.mjs` 报错：
  `SyntaxError: Unexpected token '-'`，位置在 `assert.deepEqual(parsed.answers, { choice-1: 'B', 'blank-1': 'word' })`。
- **原因**：JSON 键 `choice-1` 含连字符，写成对象字面量时未加引号，被解析为减法表达式。
- **解决**：改为 `{ 'choice-1': 'B', 'blank-1': 'word' }`，重新运行 8 项离线测试全部通过。

## #2 面板显示全部必修内容而非仅未完成必修项

- **现象**：用户反馈面板列出全部必修内容，没有只显示未完成的必修项。
- **原因**：
  1. 面板此前保留“已完成必修”折叠区，展开后会显示全部已完成项，容易被误认为全部必修都列在待办里。
  2. 客户端仅依赖 Host 的 `complete` 字段；若 DSH 进程仍缓存旧版 Host/Client 代码（检查到 DSH NEXT 自 2026-12-21 21:35 启动后未重启），可能拿到缺失或不一致的完成状态。
- **解决**：
  1. `client.js` 移除已完成折叠区与 `showDone` 状态，`pending` 使用 `isTaskComplete(task)` 过滤（`complete === true || pass > 0 || pass2 > 0`），只渲染未完成必修项。
  2. `companion.js` 的 `publicTask` 增加 `pass/pass2` 输出，供客户端兜底判定。
  3. 真实进度接口核验：162 必修 / 52 已完成 / 110 未完成，完成判定与 `pass/pass2` 一致；新增第 18 项离线测试。
  4. 需完整重启 DSH NEXT 使 Host/Client 新代码生效。

## #3 Unit 1 平台已全部完成但面板仍显示 6 个未完成必修

- **现象**：U校园单元目录中 Unit 1 可见必修均为“已完成”，但面板待完成列表仍显示 Unit 1 的 `iExplore 1-3`、`iExplore 1-4`、`iExplore 2-1`~`iExplore 2-4` 共 6 项。
- **原因**：这 6 项属于任务树中的独立“词汇学练”模块（`base=vocabulary-learn-practice`）。平台资源详情页不展示该模块，但后端进度 `strategies.required=true` 且 `pass=0/pass2=0`，`course-strategy-info` 的 `requiredTask` 也包含它们，因此插件按进度将其列为未完成必修。Unit 1 实际共 41 个此类 required 项，其中 33 个为目录中展示的必修（全部已完成）。
- **解决**：`flattenTaskTree` 排除 `base=vocabulary-learn-practice` 以及祖先名为“词汇学练 / Vocabulary practice”的叶子；真实进度核验 Unit 1 变为 33 必修 / 33 完成 / 0 待完成。新增第 19 项离线测试。需完整重启 DSH NEXT 生效。

## #4 “我知道了”弹窗未关闭导致视频反复播放/暂停循环

- **现象**：出现“我知道了”弹窗时，没有点击关闭而直接进入 Unit 1 第一个视频，视频一直循环播放/暂停。
- **原因**：
  1. `gotoLeaf` 在页面刚就绪时检查弹窗，弹窗延迟出现时会漏掉。
  2. `watchMedia` 播放过程中不检测弹窗；弹窗把视频暂停后，插件每 500ms 调用 `play()`，被弹窗反复拦截，形成播放/暂停循环。
- **解决**：
  1. `gotoLeaf` 就绪后额外等待 1.2s 并多轮关闭“我知道了”，快照仍显示弹窗时再补关。
  2. 页面库 `mediaCmd` 返回可见的 `notice` 目标；`watchMedia` 每 500ms 检测到弹窗先点击“我知道了”再恢复播放，弹窗持续 15 秒无法关闭则返回 `notice-blocked` 并跳过任务。
  3. `dwellReading` 与 `submitCurrent` 也加入弹窗检测。
  4. 页面库版本升为 6，新增第 21 项离线测试；需完整重启 DSH NEXT 生效。

## #5 个别情况下错误跳回 Unit 1 第一个视频并误播

- **现象**：自动学习过程中，页面总会错误跳回 Unit 1 第一个视频（Setting the scene）并播放。
- **排查**：130 个必修任务路径全部为合法 4 段 ID；实测 Unit 3/5/6 多类任务路由正常，平台只在个别路由竞争/深链重载时重置到默认首个视频。旧代码不校验实际 hash，跳到哪里就当目标任务播放，导致反复回到第一个视频；此外外部已完成但本地状态未更新的任务也可能被重新打开。
- **解决**：
  1. `gotoLeaf` reload 前校验 hash，被路由同步覆盖时重新导航。
  2. `openLeafWithCdp` 校验实际 `location.hash` 尾段是否等于 `task.path`；不匹配重试一次，仍不匹配抛 `E_TASK_REDIRECTED` 并跳过。
  3. `watchMedia`/`dwellReading` 每 500ms 校验 `leafPath`，发现跳走立即中止并报错，不误播错误视频。
  4. 自动循环打开任务前先 `refreshTaskProgress` 刷新该任务，已完成则直接跳过。
  5. 弹窗按钮匹配扩展到“知道了 / 我明白了 / 明白 / Got it / I see”；页面库版本升为 9，新增第 23 项离线测试；需完整重启 DSH NEXT 生效。

## #6 做题注入/切题时网页重定向到 Unit 1 第一个视频

- **现象**：每次做题注入答案（或从一道题切到下一题）时，网页重定向到 Unit 1 第一个视频（Setting the scene）。
- **根因**：`gotoLeaf` 在 `Page.navigate` 改变 hash 后仅等 900ms 就调用 `Page.reload`；此时平台 SPA 的 hash 路由切换尚未完成，被强制 reload 后会回退到课程默认首个视频。做题注入时 `openLeafWithCdp` 重新打开当前题页，同 URL 导航 + 900ms 立即 reload，同样触发该竞态。
- **证据**：对照实验各 2 次——900ms 立即 reload 2/2 跳回 Unit 1 视频；不 reload 2/2 正常；等 3000ms 再 reload 2/2 正常。
- **解决**：`gotoLeaf` 改为导航后等待 SPA 路由稳定（约 2.5s），再用 `waitPlayerReady` 检查；不主动 reload，仅在页面未就绪或 hash 不匹配且路由稳定后才 reload 兜底。修复后同场景 3/3 保持目标页。新增第 24 项离线测试；需完整重启 DSH NEXT 生效。

## #7 一直卡在“程序正在初始化，请耐心等待”

- **现象**：修复 #6 后学习窗口一直停在“程序正在初始化，请耐心等待 ! undefined 我知道了”。
- **原因**：`enterTutorial` 打开无 hash 的播放器入口 URL，平台侧可能初始化失败；2.12.0 去掉了导航后的主动 reload，而 `waitPlayerReady` 只检查域名与文本长度，把初始化页误判为已就绪，未触发兜底 reload。
- **解决**：
  1. 页面快照新增 `initializing`（匹配“程序正在初始化/请耐心等待”），`waitPlayerReady` 拒绝初始化中的快照。
  2. `gotoLeaf` 在 hash 稳定后若仍 `initializing`，自动 `Page.reload` 目标 URL 恢复；仍失败抛 `E_PLAYER_INIT_STUCK`。
  3. `enterTutorial` 读取清单后直接把学习窗口打开到第一个未完成必修任务，避免停在无 hash 入口页。
  4. 页面库版本升为 10，新增第 25 项测试；真实复现恢复成功（6 个填空、`initializing=false`）；需完整重启 DSH NEXT 生效。

## #8 批量取分接口全部返回 null（instance 编码错误）

- **现象**：新增低分重做功能后，`fetchModuleScores` 对已完成 quiz 批量取分时所有任务都返回 `null`。
- **原因**：模块接口 URL 使用 `encodeURIComponent(instance)`，把 `instanceId` 中的 `+` 编码成了 `%2B`，服务端返回 `{"success":false,"code":1,"msg":"data not exist"}`。
- **解决**：URL 中 `instance` 保持原始拼接（仅 `leafId`/`version` 做编码）；实测 5 个任务 636ms 返回正确 `score_avg`，`loadInventory` 识别出 90 个已完成 quiz 中的 13 个低分项。

## #9 普通填空题被误判为摘要/句子填空

- **现象**：新增题型专属提示词后，离线测试中普通填空题（`base: 'basic-fill'`）被分类为 `summary-fill`。
- **原因**：`classifyQuestionTypes` 把题干中出现 `[blank#N]` 一律当作摘要/句子填空的特征，但 `[blank#N]` 是插件为所有填空统一生成的定位标记，并非摘要题独有。
- **解决**：移除 `[blank#]` 判定条件，仅依据 `base/tab/directions` 中的 `fillblank/scoop/summary/table/摘要/表格/完成句子` 等特征识别摘要填空；普通填空回归 `fill-blank`，29 项测试通过。

## #10 词汇学练提交返回“题目数量不匹配”/`index out of range`

- **现象**：调研 `vocabulary-learn-practice` 时，第一次提交全部 11 道题（含 1 张学习卡片 + 10 道练习）返回 `{"code":300100,"message":"题目数量不匹配"}`；改为只提交 10 道练习后返回 `{"code":2,"message":"runtime error: index out of range [10] with length 10"}`。
- **原因**：
  1. 平台 `submit` 逻辑对 `isStudyQuestion` 为 true 的题目（`category=0` 的 Study 学习卡片）不会把其 `isCompleted`、`thirdPartyJudges` 加入提交数组，但 `quesDatas` 仍会包含该卡片；第一次把 11 项全部塞进 `isCompleted/thirdPartyJudges`，触发数量不匹配。
  2. 只提交 10 道练习时 `quesDatas` 缺少学习卡片，服务端按内容题目顺序读取第 11 项时越界。
- **解决**：`buildVocabPracticePayload` 构造 `quesDatas` 时包含全部题目（`instanceId` 使用内容项 `id`），而 `isCompleted`/`thirdPartyJudges` 仅包含 `category!==0` 且非 Discussion/RichTextRead 的题目；`submitType` 按平台规则在存在非 Study 题时为 1、全 Study 时为 2。修正后 `7fa174b850054bd` 提交返回 `code:0`、`score_avg:100`、`state:1`，进度变为 `pass=1/pass2=1`。同时记录：未开始过的模块 `GET /api/mobile/user_module/{courseId}/{groupId}` 返回 `data not exist` 属正常现象，进度应读取 `/progress/v2`；解析解密内容时需把 16 位以上数字 id 保留为字符串，避免 JS 精度丢失。

## #11 重复导入 `path` 导致 SyntaxError

- **现象**：为版本更新功能在 `lib/companion.js` 顶部添加 `node:fs` 导入时，同时写入了 `import path from 'node:path'`，执行 `node --check lib/companion.js` 报 `SyntaxError: Identifier 'path' has already been declared`。
- **原因**：`lib/companion.js` 原文件第 1 行已存在 `import path from 'node:path'`，新增导入造成重复声明。
- **解决**：删除新增的重复 `path` 导入，仅保留原有 `path` 与新增的 `fs`；重新执行 `node --check` 与全部离线测试通过（32 项单元测试、270 键文案一致）。

## #12 “0 分需重做”误标导致已通过任务被反复作答

- **现象**：部分必修练习做完后平台未给出有效评分（`score_avg=0`），插件把它们误标为“0 分需重做”，并每轮自动学习都重新作答一次；重复作答后平台仍计 0 分，形成死循环。
- **原因**：
  1. 旧的重做判定只看 `score_avg < 60`，把 0 分也当成“低分”。但实测平台数据表明：`pass/pass2=1` 即已记录通过；对已通过任务的**重复提交平台会正常计 0 分**；未计分题型（任务树 `scoreDetail` 全 0，如 discussion）的 0 分也不代表答错。
  2. `pendingRequired()` 用 `(!task.complete || task.needsRedo)` 排队，`verifyTaskOutcome` 对低分返回 `redo-needed`，导致已通过任务反复进入队列。
- **解决**（2.22.0）：
  1. `flattenTaskTree` 读取任务树 `scoreDetail` 计算 `graded`（含非零权重才参与计分）；新增 `shouldRedoTask(task)`：仅 `graded && 0 < score < 60` 才标记 `needsRedo`，0 分/未计分题型/无分数一律不标记。
  2. `pendingRequired()` 只保留 `!task.complete`；`runAutoLoop` 对已通过任务直接记 done 并跳过；`verifyTaskOutcome` 不再返回 `redo-needed`（移除 `E_REDO_LOW_SCORE`）；完成判定不再被 `needsRedo` 挡住。
  3. 面板待办列表只显示未完成任务，移除“需重做”徽章与结果标签；`log.autoRedoNeeded` 改为低分提示（平台已记录通过，不重复作答）。
  4. 新增 33 项离线测试覆盖新规则；实测数据（90 个已完成练习中 8 个 0 分项）在新规则下全部不再进入重做队列。

## #13 更新检查失败被缓存 6 小时且无手动重试入口

- **现象**：面板从未出现“发现新版本”提示；排查发现更新检查请求失败（网络无法访问 `api.github.com`）后，`checkedAt` 已写入，6 小时 TTL 内每次 `/state` 轮询都被缓存挡住，不会重试；`update/check` action 存在但面板没有按钮，用户无法手动触发。
- **原因**：`maybeCheckUpdate` 的 TTL 判断不区分成功与失败——失败也按成功同样缓存 6 小时（`UPDATE_CHECK_TTL_MS`）。
- **解决**（2.23.0）：
  1. `lib/update.mjs` 新增 `UPDATE_RETRY_MS = 10 分钟`；`maybeCheckUpdate` 的缓存 TTL 改为 `this.update.error ? UPDATE_RETRY_MS : UPDATE_CHECK_TTL_MS`——失败只缓存 10 分钟，之后每次打开面板自动重试。
  2. 重查失败时保留上一次成功检查的 `available/latest`（不清掉已知的新版本提示）；首次检查即失败则记录 error 并在面板显示失败提示条。
  3. 面板新增“检查更新”按钮（课程摘要操作行 + 失败提示条内），调用 `update/check`（force），auto/刷课时运行中也可点（在白名单内）。
  4. 用 mock Release 服务验证 14 项断言：构造函数自动触发且仅 1 次、成功 TTL 挡重复、force 立即重查、失败保留上次结果、10 分钟后自动重试、恢复后回到长缓存、禁用开关生效；真实 GitHub API 验证版本一致时不误报。
## #14 自动更新频繁失败：只走 github.com 下载、旧 zip 无校验、下载后还需手动安装

- **现象**：面板经常提示更新检查失败；点“点击更新”后下载失败/卡住；即使下载成功，还要手动去 DSH 插件页用 zip 更新并重启，用户反馈“经常出 bug，导致不能自动更新”。
- **原因**：
  1. `downloadReleaseZip` 只请求 `browser_download_url`（github.com 不稳定），无重试；
  2. `openUpdate` 只要目标文件存在且 size>0 就跳过下载（残包会被永久复用）；下载直接写最终路径；
  3. 没有 zip 完整性 / 大小 / 版本校验；
  4. 下载后没有安装动作（只 reveal 文件），不算自动更新；
  5. 更新检查只有 api.github.com 一条路。
- **解决**（2.24.0）：
  1. 下载：GitHub API asset 端点优先 + browser 下载 URL 回退；每个 URL 重试 2 次；assetSize 校验；ZIP 头/EOCD 校验；`.part` 原子写入；不再复用旧 zip。
  2. 新增 `extractZip` / `findPackageRoot` / `copyDirectory`；`installUpdate()` 校验版本后备份并原地替换，再调用 `hmr.reconcileProfile()` 热重载（`ctx.get('hmr')`，`runExclusive`）。
  3. 面板“点击更新”改调 `update/install`（自动更新），新增 `installing` 状态与对应文案。
  4. 更新检查重试 + github releases/latest 页面回退（解析 302 后的 tag）。
  5. 测试 34 项通过；真实 2.23.0 zip 解压/定位/下载验证通过。
## #15 段落匹配题选项较多时下拉菜单被裁剪，点击落到菜单外 → E_CLICK_VIEWPORT

- **现象**：段落匹配题（下拉选择）经常 `提交答案失败：点击目标不在视口内。`，任务被跳过（12-22 日志中多次出现，均为 paragraph-match）。
- **原因**：下拉菜单最大高度约 250px，内部可滚动。选项较多（如 12 个 Para.）时，靠后的选项（Para. 11/12）在 DOM 中存在但被裁剪在菜单可视区之外；`isVis` 只看宽高 / display，不判断裁剪 / 视口，`dropdownOptionTarget` 直接返回它的 rect 中心 → 点击落在菜单外或被点位置在视口外 → trustedClick 抛 E_CLICK_VIEWPORT。
- **解决**（2.25.0）：
  1. `lib/pages/player.js` 的 `dropdownOptionTarget` 找到目标 li 后先 `scrollIntoView({ block:'nearest', inline:'nearest', behavior:'instant' })`，再取坐标（page lib 14 → 15）。
  2. 实测 12 选项题（Unit 5 iExplore1 Task 3）：修复后 7 个选项全 selected 并提交 100 分；7 选项题正常。
  3. 测试 35 项通过，新增 scrollIntoView token 断言。
## #16 已通过未满分题无法重做（2.22 之后 complete 就跳过）

- **需求**：把已通过但没满分的必修计分题做满分。
- **原因**：2.22.0 为避免“低分重做→平台 0 分→再重做”死循环，改成 `pendingRequired` 只含 `!task.complete`，`runAutoLoop` 遇到 complete 直接跳过。已通过但 score<100 的题从此无法再被自动学习处理。
- **解决**（2.26.0）：新增 `fullScore` 模式（`auto/start` 传 `fullScore: true`，面板“满分重做”按钮）：`pendingRequired` 追加“已通过但分数已知 <100 的计分 quiz”，`runAutoLoop` 放行这类 complete 任务重做一轮；仍 <100 则 `autoSkipped` + `autoFullScoreMissed` 防止死循环。加了 score null/undefined 守卫（Number(null)=0 会误判）。
- **测试**：35 passed；pendingRequired 逻辑验证通过。
