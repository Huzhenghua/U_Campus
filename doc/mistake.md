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
| 14 | 2026-12-23 | `Windows/electron` | Electron 客户端在 Agent 沙箱 Shell 内启动即崩溃（0xC0000005） | 已解决 |
| 15 | 2026-12-23 | `Windows/start.cmd` | `start.cmd` 被 cmd 解析成乱码命令，报 `'?Electron' 不是内部或外部命令`、`系统找不到文件 \node_modules\...` | 已解决 |
| 16 | 2026-12-23 | `Windows/sidecar/core/cdp.mjs` | 点「打开登录窗口」只弹出 Edge 默认新标签页，不跳转 U校园（CDP 连不上） | 已解决 |
| 17 | 2026-12-23 | `Windows/src/app.js` | 保存 AI 密钥提示“与本地服务通信失败：Cannot set properties of null (setting 'hidden')” | 已解决 |
| 18 | 2026-12-23 | `Android/*.gradle.kts` | Android 构建依赖解析失败：本机 `dl.google.com` 不可达、SDK 只有 platform 34 | 已解决 |
| 19 | 2026-12-23 | `Android/app/src/test` | JVM 单测里 `org.json` 调用抛 `RuntimeException: Method ... not mocked / Stub!` | 已解决 |
| 20 | 2026-12-23 | `Android/.../AutoLoop.kt` 等 | 移植自动学习时的 3 个 Kotlin 编译错误（构造器歧义/函数类型无默认参数/可空 receiver） | 已解决 |
| 21 | 2026-12-23 | `Android/.../WebViewDriver.kt` / `CompanionService.kt` | 必修进度显示 0/0，账号状态与进度不同步（WebView 跨线程、Authorization 格式、Cookie 域） | 已解决 |
| 22 | 2026-12-23 | `Android/.../WebViewDriver.kt` | 真机学习页陷入 SSO 跳转循环，读不到 `x-annotator-auth-token` → 进度仍 0/0（Android UA 走手机端分支） | 已解决 |
| 23 | 2026-12-23 | `Android/.../AnswerProvider.kt` | 编译报错 `Missing return statement`（`attempt()` 的 try 表达式未 return） | 已解决 |
| 24 | 2026-12-23 | `Android/.../AutoLoop.kt` | 自动学习任务报 `学习页面一直停在“程序正在初始化”`（打开 hash 后未 reload 解卡） | 已解决 |
| 25 | 2026-12-23 | `Android/.../CompanionService.kt` | 日志 `tasksFailed 获取课程目录失败：HTTP 0`（切换 Tab/停止时并发刷新同一 WebView，fetch 被导航打断） | 已解决 |
| 26 | 2026-12-23 | `Android/.../AutoLoop.kt` | 停止自动学习后误报 `autoTaskFailed: StandaloneCoroutine was cancelled`（取消异常被当失败） | 已解决 |
| 27 | 2026-12-23 | `Android/.../assets/js/mobile-adapt.js` | 学习页适配选择器猜错（`.pc-slier-menu-container` 不存在）、外层改 `display:block` 致题目高度塌缩为 0 | 已解决 |
| 28 | 2026-12-23 | `Android/.../ui/OverviewScreen.kt` | `FlowRow` 报实验性 API 编译错误（`@OptIn` 未覆盖到使用它的 Composable） | 已解决 |
| 29 | 2026-12-23 | `Android/.../ui/OverviewScreen.kt` | 品牌概览卡片与「账号与配置」卡片重叠（同一 `LazyColumn item` 内并列两张 Card 缺少纵向容器） | 已解决 |
| 30 | 2026-12-23 | `Android` 构建 | `AAPT2 ... Daemon startup failed`（`processDebugResources` 失败） | 已解决 |
| 31 | 2026-12-24 | `Android/.../VocabPracticeTest.kt` | 新增单测两处断言错误：`getString("value")` 取到 JSONArray；测试任务 `tab` 默认值让 quiz 进入优选池 | 已解决 |
| 32 | 2026-12-24 | `Android/.../HoursLoop.kt` | 点「开始刷课时」后卡在“程序正在初始化”，未真正进入学习页（简化版打开流程缺少 hash 校验与 reload 解卡） | 已解决 |
| 33 | 2026-12-24 | `Android/.../HoursService.kt` | 锁屏后刷课时被 vivo 系统冻结（`GreezeManager freezeUid reason=screen_off`，唤醒锁被 DISABLED），计时/活动中断 | 已解决 |
| 34 | 2026-12-24 | `Android/.../assets/js/player.js` `QuizSolver.kt` | 练习类任务「找不到提交按钮」，单词/视频任务正常；填答案途中页面重载后答案丢失 | 已解决 |
| 35 | 2026-12-24 | `Android/.../automation/Inventory.kt` `HoursLoop.kt` `AutoLoop.kt` | 刷课时本地计时在走，但平台「必修学习时长」不涨（只改 hash 的同文档跳转不换学习时长账簿；单节 1220 秒封顶后继续挂也不再累加） | 已解决 |

## #35 刷课时计时不计入必修学习时长

**现象**：刷课时界面「已挂 mm:ss」正常计时，但 U校园「学习记录 / 必修学习时长」不增加。

**取证**（真机 CDP + 平台 `studyRecord` 接口实测）：
1. `GET https://uai.unipus.cn/api/tla/learningDetail/studyRecord/unitTaskSituation` 返回每个小节的 `duration`（秒），即学习时长来源。
2. 在学习页里用 `location.href` 改 hash 跳到小节 A（同文档导航，没有重新加载）：65 秒后旧小节仍在 +60 秒，A 保持 567 不动 → **平台按「整页加载那一刻 URL 里的小节」记账**。
3. 给 URL 加一次性 `&_r=<随机数>` 强制整页加载后再看：A 567 → 627（+60），旧小节停止增长。
4. 我们 `WebViewDriver.open` 把「同 base URL 只差 hash」当同文档跳转（只 loadUrl hash 变化，不重新加载页面），于是刷课时/自动学习切任务时时长算在旧小节上（常常已封顶）。

**修复**（1.5.2）：
- `Inventory.forceReloadUrl/taskPlayerUrl`：在 `#` 之前插入 `_r=<nonce>`，强制文档重载。
- `HoursLoop.openTask` / `AutoLoop.openTask` 每次导航（含重试、重开）都用 `taskPlayerUrl`。
- 单节时长上限 1220 秒（20分20秒）：`pickRandomHoursTask` 优先 `duration < 1220` 的小节并支持 `excludeId`；`HoursLoop` 每节停满 1220 秒自动切到下一个未达标小节（日志 `hoursTaskSwitched`，同时更新任务显示和通知）。

**验证**（真机，1.5.2）：开始刷课时后 URL 带 `&_r=…` 整页加载到 `Understanding`；5 分 37 秒（含锁屏 95 秒）后该小节 `duration` 746 → 1044 秒（+298），锁屏期间 867 → 1044（+177）持续累计。

## #34 练习任务「找不到提交按钮」

**现象**：用户反馈只能做单词/视频类任务，练习（Exercise）类日志 `提交按钮未找到`；填答案过程中页面刷新，答案丢失。

**取证**：用 CDP 连真机 WebView 读实际 DOM，提交按钮是
`<div class="question-common-course-page"><div class="course-page-buttons"><a class="btn">提 交</a></div></div>`。
`auto.js textTarget` 把文本折叠成 `提 交`（保留空格），再用 `^(提交|提交答案|…)$` 整词匹配 → 永不命中；同页实测旧正则返回 `[]`。

**修复**：
1. `player.js` 新增 `submitTarget()`：去空白匹配 `^(提交|提交答案|提交作业|提交本页|交卷|…)$`，选择器覆盖 `#pc-foot`/`.pc-foot`/`.question-common-course-page a.btn`，优先视口内未禁用按钮，`scrollIntoView` 后重新读坐标。
2. `auto.js textTarget` 与 `player.js genericTarget` 增加「去全部空白再匹配一次」，兼容「提 交」「确 定」。
3. `QuizSolver.submit` 多轮重试：失败 → 滚到页底重找 → 关提示弹窗重找 → 输出诊断（底部按钮文本/候选数）。
4. 点击错位：选择题与提交按钮都改为「先停顿 → 重新取坐标 → 立即点击」。
5. 页面重载：`pageToken()` 对比填答案前后，发现重载用新快照重填一次。

**状态**：已解决（1.5.1）；真机 CDP 验证 `submitTarget()` 能定位 `提 交`，待有新练习任务时复验完整提交流程。

## #33 锁屏后刷课时被 vivo 冻结

**现象**：真机（vivo）开始刷课时后按电源键锁屏，约 30 秒后 `dumpsys power` 显示 `Ucampus:Hours` 变为 `DISABLED (isFrozen=true)`，日志停止；解锁后才恢复。

**原因**：vivo 的 `GreezeManager` 按 `PolicyMaker reason=freeze_able` 在 `screen_off` 时冻结应用。即使已持有 `PARTIAL_WAKE_LOCK` 并启动前台服务（`isForeground=true`），仍会被按 `reason=screen_off` 冻结。

**修复**：1）`HoursService` 声明 `foregroundServiceType="specialUse|mediaPlayback"` 并声明 `FOREGROUND_SERVICE_MEDIA_PLAYBACK` 权限；2）服务运行期间用 `AudioTrack` 循环播放 8kHz 全零静音（音量 0，不申请音频焦点），系统判定为 `active audio`，不再冻结；3）`MainActivity` 在刷课时期间 `setShowWhenLocked(true)`；4）开始刷课时若未加入电池优化白名单，弹系统「忽略电池优化」授权。停止时释放音轨/唤醒锁/前台服务并恢复 `setShowWhenLocked(false)`。

**验证**：锁屏 50 秒后 `Ucampus:Hours` 仍为 `ACQ ... isFrozen=false`，`PolicyMaker reason=active audio`；解锁后界面显示 `驻留中 · 已挂 02:12 · 活动 3 次`，再点停止输出 `hoursStopped`，前台服务停止、唤醒锁释放。

**状态**：已解决

## #32 刷课时卡在“程序正在初始化”

**现象**：点击「开始刷课时」后日志只有 `hoursStarted`，页面一直停在“程序正在初始化”，无法进入任务页。

**原因**：`HoursLoop.loop()` 只做了简化的 `driver.open(url) + delay`，未像 `AutoLoop.openTask()` 那样在 hash 路由稳定后检测初始化并 `reload()` 解卡。

**修复**：在 `HoursLoop` 中新增与 `AutoLoop` 一致的 `openTask()` / `waitPlayerReady()`（hash 落点校验、卡初始化时 `reload()` 解卡、等待播放器就绪、关闭提示弹窗），首次打开与重定向恢复都改走 `openTask()`，新增日志 `hoursTaskReload`。

**状态**：已解决

## #31 VocabPracticeTest 单测断言错误

**现象**：`buildsDictationRecordsWithRepeatedChars` 抛 `JSONObject["value"] is not a string (JSONArray)`；`pickRandomHoursTaskSkipsVocabPracticeAndPrefersReading` 第二个断言失败。

**原因**：1）听写题 `child.value` 是数组，测试误用 `getString`；2）`HoursLoop.pickRandomHoursTask` 按 Windows 端逻辑会把 `tab=text/video` 的任务也放入优选池，测试里 `quiz` 任务默认 `tab="text"` 导致 0.0 抽到 quiz。

**修复**：测试改用 `child.getJSONArray("value")`；测试工厂函数默认 `tab="quiz"`（真实 quiz 任务的 tab 也不是 text）。重跑全部单测通过。

**状态**：已解决

## #30 AAPT2 Daemon startup failed

**现象**：增量构建时 `:app:processDebugResources` 失败，报 `AAPT2 aapt2-8.7.3-... Daemon #0: Daemon startup failed`。

**原因**：Gradle 守护进程里残留的 AAPT2 守护进程异常（环境瞬时问题），并非代码错误。

**修复**：`gradle --stop` 停止 Gradle 守护进程并结束残留 `aapt2` 进程，再重新 `:app:assembleDebug :app:testDebugUnitTest --offline`，构建成功。

**状态**：已解决

---

## #29 总览页两张卡片重叠

**现象**：`StatusCard` 中品牌概览卡片与「账号与配置」卡片叠在一起。

**原因**：`StatusCard` 作为 `LazyColumn` 的一个 `item`，内部直接并列两张 `Card`，没有 `Column` 纵向容器，Compose 将两张卡片绘制在同一位置。

**修复**：用 `Column(verticalArrangement = Arrangement.spacedBy(12.dp))` 包裹两张卡片，品牌卡片拆为 `BrandOverviewCard`。

**状态**：已解决（真机截图确认）

---

## #28 FlowRow 实验性 API 编译错误

**现象**：`OverviewScreen.kt` 用 `FlowRow` 自动换行按钮，编译报 `The API of this layout is experimental and is likely to change in the future`。

**原因**：只在顶层 `OverviewScreen` 加了 `@OptIn(ExperimentalLayoutApi::class)`，但 `@OptIn` 不会传播到子 Composable；`LoginCard` / `CourseCard` / `AutoCard` 各自直接调用了 `FlowRow`。

**修复**：给每个直接使用 `FlowRow` 的 Composable 都加 `@OptIn(ExperimentalLayoutApi::class)`。

**状态**：已解决

---

## #27 学习页适配选择器与高度塌缩

**现象**：1.2.2 注入适配脚本后，真机学习页仍只看到目录、题目区被压极小；改成 `display:block` 后题目区内容高度塌缩为 0（空白）。

**原因**：按猜测的 `.pc-slier-menu-container` 写选择器，与真实 DOM 不符。通过 `chrome://inspect`（`WebView.setWebContentsDebuggingEnabled(true)` + `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`）读到真实结构：`ucontent` 为「左 `section.pc-main-container` 题目 + 右 `aside.pc-slider-menu` 目录（min-width:300px）」，题目区被 flex 挤到 50px；`uai` 为「左 aside 导航 120px + 右内容 280px，header 带 `margin-left:-100px`」。外层改 `display:block` 使题目区失去 flex 纵向拉伸，内部 `.question-wrap` 高度归 0。

**修复**：`mobile-adapt.js`（version 3）改为按真实选择器适配：目录 `position:fixed` 脱离文档流成为抽屉，外层保持 flex 纵向拉伸，题目区自动占满宽高；`uai` 页面同样抽屉化导航并清除 header 负 margin；补 `uc-menu-only` 防止课程根页白屏；词汇卡片改上下堆叠。

**状态**：已解决（真机 CDP + 截图验证通过）

---

## #26 停止自动学习后误报 StandaloneCoroutine was cancelled

**现象**：点「停止」后日志出现 `autoTaskFailed {name=Task 3, detail=StandaloneCoroutine was cancelled}` 与 `autoTaskFailed {name=-, ...}`。

**原因**：`stop()` 取消协程，`runCatching` 把 `CancellationException` 当成普通异常记录。

**修复**：`AutoLoop.start()` 与任务处理分支显式捕获 `CancellationException` 并重新抛出，不再记为失败。

**状态**：已解决

---

## #25 刷新任务目录报 HTTP 0（并发刷新同一 WebView）

**现象**：运行日志中 `tasksFailed {detail=获取课程目录失败：HTTP 0}`，同一时刻多线程同时打 `refreshTasksCalled` / `capturePlayerAuth`。

**原因**：界面切 Tab 的 `LaunchedEffect`、选课、自动学习等会并发调用 `refreshTasks()`，多次 `inspectCourse` 共用同一 WebView 并发 fetch，且与自动学习打开任务页的 `open()` 导航互相打断，JS fetch 抛出 → status=0。

**修复**：`CompanionService` 增加 `refreshMutex`，刷新任务目录互斥串行；自动学习进行中跳过刷新并记录 `refreshBusy`；上一次刷新未结束也跳过。

**状态**：已解决

---

## #24 自动学习任务卡在“程序正在初始化”

**现象**：`autoTaskFailed {name=Vocabulary, detail=学习页面一直停在“程序正在初始化”}`，随后任务被跳过。

**原因**：`AutoLoop.openTask()` 直接 `open(hash URL)` 后只轮询 9s，没有 PC 端 `gotoLeaf` 的“路由稳定后 reload 解卡”逻辑，平台从裸地址/旧页面切 hash 时可能一直处于初始化态。

**修复**：`AutomationDriver`/`WebViewDriver` 新增 `reload()`；`openTask()` 对齐 PC 端：校验 `location.hash` 落到目标任务 → 等待 SPA 路由稳定 → 若 `initializing` 则 reload 后再等（`waitPlayerReady`）→ 关闭学习提示弹窗。日志新增 `autoTaskReload`。

**状态**：已解决（代码+编译+安装完成，自动学习点按复测因手机锁屏未能执行）

---

## #23 Kotlin 编译错误 Missing return statement

**现象**：拆分 `OpenAICompatibleProvider.solve()` 为 `attempt()` 后编译报 `AnswerProvider.kt:119:3 Missing return statement`。

**原因**：`attempt()` 用 `try { ... } catch { ... } finally { ... }` 作为函数体最后表达式，Kotlin 不会把它当作返回值（`solve()` 里有 `return@withContext` 才没暴露）。

**修复**：`attempt()` 改为 `return try { ... } catch ... finally ...`。

**状态**：已解决

---

## #22 真机学习页陷入 SSO 跳转循环，读不到 `x-annotator-auth-token`（UA 分支）

**现象**：真机上登录态正常、课程列表能拉到，但 `inspectCourse` 打开 `ucontent/_explorationpc_default/pc.html` 后页面每 ~0.3s 重载一次（`pc.html → /api/auth/api/user → sso.unipus.cn/sso/login → pc.html` 循环），`/course/api/course/...` 请求根本没发出，`capturePlayerAuth` 永远拿不到 `x-annotator-auth-token`，最后 `tasksFailed`，进度仍 0/0。

**排查**（在 `LogBus.add` 镜像 `android.util.Log`，tag `UcampusLog`，用 `adb logcat -s UcampusLog:*` 观察）：
1. 页面内同步 XHR 探针：`GET /auth/api/user` 返回 200 且带当前用户信息 → WebView 对 ucontent 其实已登录，登录态没问题；
2. `GET /course/api/course/.../default` 返回 `{"code":2,"course":"","version":0}` → 缺 `x-annotator-auth-token`；
3. 被拦截的实际请求 URL 是 `/api/auth/api/user`（多了 `/api` 前缀），而不是探针的 `/auth/api/user`；
4. 在 `common.js` 里定位到 URL 拼接规则：`3==getMode()&&isPhone()&&(/^\/api/.test(S)||(S="/api"+S))` —— **Android UA 被 pc.html 判定为手机平台（isPhone=true / mode=3）**，改走 `/api/auth/api/user`，该分支判定未登录并跳 SSO 登录，回到 pc.html 再次判定失败，形成死循环。

**修复**（`WebViewDriver.attach`）：
1. 将 WebView 的 `userAgentString` 中 `(Linux; Android …)` 替换为 `(Windows NT 10.0; Win64; x64)`，去掉 ` Mobile` 与 `Version/4.0 `，与 Windows 端桌面 Chrome 一致，让 pc.html 走 PC 分支；
2. 同时 `CookieManager.setAcceptThirdPartyCookies(view, true)`，保证 SSO/CAS 跨子域跳转携带 cookie；
3. 保留 `LogBus` → logcat 镜像（tag `UcampusLog`）方便后续真机排查。

**真机验证**（`adb`）：
- `UcampusLog: loggedIn` → `courses` → `capturePlayerAuth start keys=[Authorization, x-annotator-auth-token]` → `tasksLoaded {count=162, pending=13}`；
- 总览「必修进度」显示 `149/162`（账号 胡振华 / 安徽工业大学），课程行同样显示 `149/162`；
- 点「刷新进度」后日志再次 `refreshTasksCalled → capturePlayerAuth → tasksLoaded {162, 13}`，数字保持一致；
- 「进度」页显示 已学习 149 / 未学习 5 / 需重学 8，与 149/162 对得上。

**状态**：已解决

---

## #21 必修进度显示 0/0，账号状态与进度不同步

**现象**：点击"刷新进度"后必修进度仍为 0/0；切换账号后进度仍显示上一账号的数据。

**根因**：
1. `WebViewDriver.open()` 在后台协程中直接读取 `view.url`（WebView 方法必须在主线程调用），抛出 `A WebView method was called on thread ...`，导致 `inspectCourse` 中断、`tasks` 为空 → 0/0。
2. `CompanionService.detectUserInfo()` 给 `Authorization` 头错误加了 `Bearer ` 前缀；Windows 端 `user/info` 与课程列表接口使用 jwt 原值，导致账号态检测失败 → ssoId 为空 → 进度读不到。
3. `CookieManager.getInstance().getCookie("https://uai.unipus.cn")` 读不到 SSO 签发在根域 `.unipus.cn` 的 jwt cookie，登录态无法从 Cookie 恢复。
4. `capturePlayerAuth()` 仅被动等待，页面早已加载完时拦截器没捕获到带凭据的请求，拿不到 `x-annotator-auth-token`。
5. 账号切换时未清理播放器会话缓存，旧 token 被复用读取旧账号进度。

**修复**：
1. `open()` 中 `view.url` 改为 `withContext(Dispatchers.Main) { view.url }`。
2. `Authorization` 头改为 `stripBearer()` 取 jwt 原值；`detectUserInfo()` 优先从 CookieManager 读取 jwt（与 Windows 端 `getJwtCookie` 一致）。
3. `COOKIE_HOST` 从 `https://uai.unipus.cn` 改为 `https://unipus.cn`。
4. `capturePlayerAuth()` 增加 reload 兜底：被动等待超时后 reload 页面，重新拦截带凭据的请求。
5. 账号切换时调用 `driver.clearPlayerAuth()` 清除旧会话凭据。

**状态**：已解决

---

## #20 移植自动学习时的 3 个 Kotlin 编译错误

- **现象**：`gradle :app:assembleDebug` 报
  1. `AutoLoop.kt:88 No value passed for parameter 'p3'`（4 处）；
  2. `Inventory.kt:189 None of the following candidates is applicable / Overload resolution ambiguity`；
  3. `WebViewDriver.kt:94 Only safe (?.) or non-null asserted (!!.) calls are allowed on a nullable receiver`。
- **原因**：
  1. 函数类型的构造参数 `(String, Map, String) -> Unit` **没有默认值**，调用 `log("x", mapOf(...))` 少传 tone；把参数改名 `logSink` 并包一层带默认值的私有 `log` 后解决；
  2. `String(node.optString(...))` 命中 `String(...)` 的多个 Java 构造器（`String(char[])` 等），Kotlin 无法消解；直接去掉 `String(...)` 包装；
  3. `shouldInterceptRequest` 的 `request` 形参是 `WebResourceRequest?`，`request?.url` 判空后仍不能直接 `request.requestHeaders`，改为 `request?.requestHeaders.orEmpty()`。
- **规则**：Kotlin 里不要用 `String(x)` 做“转字符串”（用 `x.toString()`）；函数类型参数一律给默认值或调用方全量传参；可空形参进入作用域后所有成员访问都要 `?.`。

## #19 Android JVM 单测里 org.json 全是空桩

- **现象**：`gradle :app:testDebugUnitTest` 时 `JSONObject(...)` 直接抛 `java.lang.RuntimeException: Method put in org.json.JSONObject not mocked. See http://...... for details`。
- **原因**：JVM 单测跑的是 `android.jar` 里的 `org.json` 桩实现，所有方法体都是 `throw new RuntimeException("Stub!")`，只有在设备/模拟器上才由真实实现替换。
- **解决**：给测试配置真实实现 `testImplementation("org.json:json:20231013")`，并保证它与 `implementation` 不冲突（只在 test scope）。
- **验证**：`CourseParserTest` 4/4 通过。

## #18 Android 构建依赖解析失败（dl.google.com 不可达 / 只有 SDK 34）

- **现象**：`gradle :app:assembleDebug` 无法解析 `androidx.*`；直接用 `Invoke-WebRequest` 访问 `dl.google.com` 报 TLS 失败，`curl` 直连超时；本机 SDK 只有 `platforms/android-34` 与 `build-tools/34.0.0`，没有 35。
- **原因**：本机网络到 Google Maven 不通（`maven.aliyun.com` 正常），而 AGP 8.7 默认 `buildToolsVersion = 35.0.0`、Compose 新版依赖要求 `compileSdk 35`，两者都需要从 Google 源下载。
- **解决**：
  1. `settings.gradle.kts` 的 pluginManagement 与 dependencyResolutionManagement 都优先配置阿里云镜像（google / gradle-plugin / public），官方源仅作兜底；
  2. 显式 `compileSdk = 34` + `buildToolsVersion = "34.0.0"`，避免 AGP 触发自动下载；
  3. Compose 选 BOM `2024.06.00`（Compose 1.6.8，minCompileSdk 34），不选 2024.09+（要求 35）；
  4. `local.properties` 写 `sdk.dir=D:\\Android\\Sdk`。
- **规则**：本机 Android 相关依赖一律走阿里云镜像；升级 AGP/Compose 前先确认目标 `compileSdk` 在本机已安装，否则会卡在下载。

## #17 保存 AI 密钥报 `Cannot set properties of null (setting 'hidden')`

- **现象**：设置页填好 Base URL / API Key / 模型后点「保存配置」，弹出
  `与本地服务通信失败：Cannot set properties of null (setting 'hidden')`，配置状态行不刷新。
- **原因**：`app.js` 的元素映射写成 `shutdownCancel: $('#shutdown-cancel')`，而 HTML 里的 id 是 `shutdown-cancel` **少写了 `btn-` 前缀**（实际为 `#btn-shutdown-cancel`）。`applyState()` 中 `renderHours()` 执行 `el.shutdownCancel.hidden = ...` 时元素为 `null` 而抛错。
- **连带影响**：`renderHours()` 抛错后，同一轮 `renderLogs()`、`renderCfgStatus()` 都不再执行 → 看起来像“保存失败/状态没更新”，实际 `config/save` 已成功落盘。
- **放大问题**：`action()` 把 `applyState()` 包在同一个 `try` 里，渲染异常被 `catch` 捕获后统一报成“与本地服务通信失败”，掩盖了真实原因。
- **解决**：
  1. id 修正为 `$('#btn-shutdown-cancel')`；
  2. `action()` 的 `try` 只包 `fetch` + `json()`，`applyState()` 移出，渲染异常不再伪装成通信失败。
- **规则**：HTML 元素 id 与 `el` 映射必须同名；新增/改名 DOM id 时同步改 `app.js`，并保证 `renderXxx` 系列互不阻断（必要时逐个 try）。

## #16 登录窗口只打开 Edge 默认页、不跳转 U校园（CDP 连不上）

- **现象**：客户端点「打开登录窗口」后，Edge 被成功拉起并停在默认新标签页（`edge://newtab`），没有跳到 `https://uai.unipus.cn/app/home`；界面无跳转、无登录页。
- **定位证据**：
  - `%APPDATA%\U校园学习助手\data\browser.json` 已写入 `port`/`tabs.A`，说明 Edge 启动与 `openTab` 都已执行到一半；
  - 该文件里 `lastTab` 仍为 `null`，而 `openTab` 只有在 CDP 导航成功后才写 `lastTab` → 说明异常发生在 `connectCDP` 阶段（写 `tabs.A` 之后、导航之前）；
  - 用 Electron 自带 Node 实测：`node=20.18.0 electron=31.7.7 WebSocket=undefined`。
- **原因**：`core/cdp.mjs` 的 CDP 客户端直接用全局 `WebSocket`（文件头注释写的是 “Node >= 22”）。Electron 31 内置 Node 20.18 **没有全局 WebSocket**，因此 `new WebSocket(url)` 抛 `WebSocket is not defined`，导航代码根本没执行。该问题在真实桌面必然复现，与沙箱无关。
- **解决**：在 `core/cdp.mjs` 内置一个最小 RFC6455 客户端 `NodeWebSocket`（`net`/`tls` 握手 + 文本帧收发 + 分片重组 + ping/pong + mask），并按 `typeof globalThis.WebSocket === 'function' ? 全局 : NodeWebSocket` 选择实现，使 sidecar 在 Node 20 上可用、在 Node 22+ 仍走原生实现。
- **验证**：用 Electron 的 Node 20 跑临时脚本连真实 Edge（159.0.4402.72）CDP：握手成功 → `Page.navigate` 生效 → `location.href` 变为 `https://sso.unipus.cn/sso/login?service=...`（未登录的正常跳转），`result=PASS`；`npm test` 10 项全部通过。
- **复现期间的额外坑**：`_onData` 首次实现只在握手阶段拼接 buffer，握手完成后的数据帧被丢弃，表现为 `timeout Runtime.evaluate (33000ms)`；已修正为「握手后继续 concat 再解析帧」。

## #15 `start.cmd` 被解析成乱码命令

- **现象**：`& "D:\...\Windows\start.cmd"` 输出
  `'?Electron' 不是内部或外部命令`、`'T' 不是内部或外部命令`、`'IR'`、`'tart]'`，最后 `系统找不到文件 \node_modules\electron\dist\electron.exe`。
- **原因**：脚本文件是 **UTF-8（含中文注释）+ LF 换行**。cmd.exe 在 GBK 代码页下按 GBK 解码 UTF-8 中文，多字节序列把后随 ASCII 字符吞掉，导致 `set`/`echo` 行被拆成命令执行；`%DST%` 因此从未被赋值，最终路径退化成 `\node_modules\...`。
- **解决**：`start.cmd` 改为 **纯 ASCII 内容 + CRLF 换行（无 BOM）**，并在启动前校验 `%LOCALAPPDATA%`、`electron.exe` 是否存在，给出明确提示。
- **规则**：Windows 批处理脚本（`.cmd`/`.bat`）在本项目内一律只用 ASCII + CRLF；需要中文提示请改用 PowerShell 脚本或让 UI 承担。

## #14 Electron 客户端在 Agent 沙箱 Shell 内启动即崩溃（0xC0000005）

- **现象**：`Windows/node_modules/electron/dist/electron.exe . --no-sandbox` 在 Trae Agent 命令 Shell（沙箱）中启动，主进程无任何 JS 日志即以退出码 `-1073741819`（0xC0000005 访问冲突）崩溃，GPU/renderer 子进程未创建，sidecar 未派生。
- **原因**：Agent 沙箱限制了 Electron 的多进程模型（GPU 进程/renderer 进程派生被拦截），属运行环境限制，非代码缺陷。这与 lib/browser.mjs 注释中记录的"sandboxed hosts 中 Node 能创建子进程但 Edge 立即退出"现象一致。
- **已解决**：分三层修复。
  1. **ESM 主进程崩溃**：最小复现（`type:"module"` + `main.mjs`）必崩、同等 CJS 应用正常，且与路径/盘符无关（`%TEMP%`、含空格、含括号、`D:` 均复现）→ 主进程入口统一改为 CJS（[main.cjs](file:///d:/Program%20Files%20(x86)/Trae_project/U_campus/Windows/electron/main.cjs)），`package.json` 设 `"type": "commonjs"`，sidecar 仍用 ESM 由 `ELECTRON_RUN_AS_NODE` 运行。
  2. **sidecar 路径解析 bug**：以绝对路径启动应用目录时 `app.isPackaged` 会误判为 true，导致去找 `resources\sidecar\server.mjs` 并报 `Cannot find module`；改为用 `fs.existsSync(开发态路径)` 探测，开发态优先、打包态回退 `process.resourcesPath`。
  3. **工作区被 IDE 监听导致瞬时退出**：在 `U_campus\Windows` 内直接启动，Electron 无输出即退出；镜像到工作区外路径（`start.cmd` → `%LOCALAPPDATA%\UcampusApp`）后正常常驻。
- **另附**：npm 安装脚本策略拦截 electron postinstall，且本环境 `@electron/get` 新版 API（`artifactName`）与 electron 33 的 install.js 不兼容——解决办法：用 npmmirror 手动下载 `electron-v33.4.11-win32-x64.zip` 解压到 `node_modules/electron/dist` 并写 `path.txt`（内容 `electron.exe`）。注意 electron 33.4.11 在本机 `--version` 即崩溃，最终选用 **31.7.7**（该版本的 Node 20.18 无全局 WebSocket，见 #16）。
- **另附**：npm 安装脚本策略拦截 electron postinstall，且本环境 `@electron/get` 新版 API（`artifactName`）与 electron 33 的 install.js 不兼容——解决办法：用 npmmirror 手动下载 `electron-v33.4.11-win32-x64.zip` 解压到 `node_modules/electron/dist` 并写 `path.txt`（内容 `electron.exe`）。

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
