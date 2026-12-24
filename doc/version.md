# 版本迭代记录

## Android 1.5.2 — 2026-12-24

**主题**：修复刷课时「本地计时在走但平台必修学习时长不涨」。

### 根因（真机 CDP + 平台接口实测）

- 平台按「**整页加载那一刻 URL 里的小节**」记学习时长（`uai.unipus.cn/api/tla/learningDetail/studyRecord/unitTaskSituation` 的每节 `duration`）。
  - 实测：`location.href` 只改 hash 跳到新小节（同文档）65 秒后，旧小节仍 +60 秒、新小节 0 增长；
  - 给 URL 加一次性 `&_r=` 参数强制整页加载后，新小节才开始增长（567 → 627）。
- 我们 `WebViewDriver.open` 明确把「同 base URL 只差 hash」视为同文档跳转不重载，因此刷课时/自动学习切换任务时学习时长仍记在上一节（往往已达上限）。
- 平台对单个必修小节有学习时长上限（约 1220 秒 = 20 分 20 秒），原来刷课时一直挂同一节，停满后继续挂也不再累加。

### 与 1.5.1 的对照

| 项目 | 1.5.1 | 1.5.2 |
|---|---|---|
| 任务页打开方式 | `Inventory.playerUrl` → 同 base 仅 hash 变化 → WebView 同文档跳转不重载，学习时长记在旧小节 | `Inventory.forceReloadUrl/taskPlayerUrl` 在 `#` 前加 `_r=<nonce>` 强制整页加载；`HoursLoop.openTask`、`AutoLoop.openTask` 每次导航/重试/重开都使用 |
| 刷课时选节 | 随机任意必修非学练小节（可能是已封顶的） | `pickRandomHoursTask` 优先 `duration < 1220` 的未达标小节，支持 `excludeId`，全达标时兜底 |
| 长时间挂机 | 一直停在同一节，满 1220 秒后不再涨 | 每节停满 1220 秒自动切到另一个未达标小节，更新任务显示与前台通知，日志 `hoursTaskSwitched` |
| 版本号 | versionCode 19 / 1.5.1 | versionCode 20 / 1.5.2 |

### 变更文件

- `automation/Inventory.kt`：新增 `forceReloadUrl`、`taskPlayerUrl`。
- `automation/HoursLoop.kt`：`openTask` 使用 `taskPlayerUrl`；新增 `STUDY_CAP_SECONDS/MILLIS`、轮换切换逻辑（`allTasks`、`leafStartedAt`、`hoursTaskSwitched`）；`pickRandomHoursTask` 优选未达标小节 + `excludeId`。
- `automation/AutoLoop.kt`：`openTask` 使用 `taskPlayerUrl`（顺带让自动学习各任务也按整页加载记账）。
- `ui/LogText.kt`：新增 `hoursTaskSwitched`。
- `test/.../VocabPracticeTest.kt`：新增 `pickRandomHoursTaskPrefersUnderCapAndExcludesCurrent`。
- `app/build.gradle.kts`：versionCode 20 / versionName 1.5.2。

### 验证（真机 1.5.2）

- 点「开始刷课时」→ `hoursStarted {name=Understanding, unit=Unit 1}` → 页面 URL 带 `&_r=995241349839040` 整页加载到 `Understanding`。
- 平台 `studyRecord`：该小节 `duration` 746 → 867 → 1044 秒（总时长 5 分 37 秒，含锁屏 95 秒）；锁屏期间 867 → 1044（+177）仍在累计。
- 点「停止」→ `hoursStopping` / `hoursStopped {elapsed=5分37秒}`。

### 发布

- 提交：`8c663e4`（fix(android): 1.5.2 刷课时强制整页加载以正确累计学习时长，单节封顶后自动换节），已推送 `main`。
- Tag：`android-v1.5.2`（已推送）。
- Release：[Android 客户端 1.5.2](https://github.com/Huzhenghua/U_Campus/releases/tag/android-v1.5.2)，附件 `UcampusCompanion-1.5.2.apk`（15,230,862 字节）。

## Android 1.5.1 — 2026-12-24

**主题**：修复练习（Exercise）类任务「找不到提交按钮」——平台按钮文案是「提 交」（带空格），旧的整词精确匹配失败。

### 真机取证（CDP 连 WebView 实际 DOM）

```
<div class="question-common-course-page question-common-course-page--with-tip">
  <div class="course-page-tip">提交时间… 提交平均分：--</div>
  <a class="course-page-tip-detail">作答详情</a>
  <div class="course-page-buttons"><a class="btn">提 交</a></div>
</div>
```

旧逻辑用 `auto.js textTarget` 把文本折叠成空格形式（`提 交`）再用 `^(提交|提交答案|…)$` 整词匹配 → **恒不命中**；实测同页旧正则返回空数组，新逻辑返回 `{ok:true,text:"提交",tag:"A",cls:"btn",inView:true}`。

### 与 1.5.0 的对照

| 项目 | 1.5.0 | 1.5.1 |
|---|---|---|
| 提交按钮识别 | `textTarget` 整词精确匹配，`提 交` 匹配不到 | 新增 `player.js submitTarget()`：按去空白文本匹配，选择器覆盖 `#pc-foot` / `.pc-foot` / `.question-common-course-page a.btn`，优先视口内且未禁用的按钮，自动 `scrollIntoView` 后回读取坐标 |
| 按钮匹配通用性 | `auto.js textTarget` / `genericTarget` 只匹配折叠空格文本 | 两者都增加「去掉全部空白再匹配一次」，兼容「提 交」「确 定」等文案 |
| 提交重试 | 只试一次 | 失败后滚到页面底部再找一次；再失败就关闭提示弹窗后重试；仍失败输出诊断（底部按钮文本、候选数量） |
| 点击错位（“填着填着页面刷新了”） | 先取坐标再停顿 1.5s+，期间重排会点偏 | 选择题改为「先停顿 → 重新取坐标 → 立即点击」，提交按钮同样停顿后重新定位 |
| 页面重载兜底 | 无 | `pageToken()`（href + `performance.timeOrigin`）对比填答案前后；发现重载则用新快照重填一次（`autoPageReloaded` / `autoReapplied`） |
| 初始化卡死 | 只在上层 `openTask` 解卡 | `solveQuiz` 内检测 `initializing` 再次 reload 解卡 |
| 版本号 | versionCode 18 / 1.5.0 | versionCode 19 / 1.5.1 |

### 变更文件

- `assets/js/player.js`：新增 `SUBMIT_RE` / `submitElements` / `submitProbe` / `submitTarget` / `pageToken`，导出到 `__DSH_UNIPUS__`（version 16）；`genericTarget` 增加去空白匹配。
- `assets/js/auto.js`：`textTarget` 增加去空白匹配。
- `automation/QuizSolver.kt`：`submit()` 改为多轮重试（底部滚动 / 关弹窗）；`trySubmit()` 停顿后重新定位；新增 `probe()`、`pageToken()`、`locateOption()`；选择题点击改为「停顿→重新取坐标→点击」。
- `automation/AutoLoop.kt`：`solveQuiz` 增加页面重载检测与重填、初始化解卡、失败时输出底部按钮诊断。
- `ui/LogText.kt`：新增 `autoPageReloaded` / `autoReapplied`，`autoSubmitFailed` 补充底部按钮与候选数。
- `app/build.gradle.kts`：versionCode 19 / versionName 1.5.1。

### 验证

- 真机 CDP 实测：同一练习页旧正则 `[]`，新 `submitTarget()` → `{ok:true, text:"提交", tag:"A", cls:"btn", x:300, y:613.5, inView:true}`；补丁后 `__UC__.textTarget` 也能定位 `提 交`。
- `assembleDebug` + `testDebugUnitTest` 通过；APK 内 `assets/js/player.js` 已确认含 `submitTarget` 与 version 16，`auto.js` 含去空白匹配。
- 已安装 1.5.1（`updateLatest {version=1.5.1}`）；当前账号必修已全部完成（`pending=0`），无法用真实未做题再跑一次自动提交，需有新练习任务时复验。

## Android 1.5.0 — 2026-12-24

**主题**：新增「后台保活」引导页与通知权限申请，让锁屏刷课时在各厂商 ROM 上更容易持续。

### 与 1.4.3 的对照

| 项目 | 1.4.3 | 1.5.0 |
|---|---|---|
| 保活引导 | 无（仅在开始刷课时自动弹一次系统电池优化授权） | 新增 `core/KeepAlive.kt` + `ui/KeepAliveScreen.kt`：识别厂商（小米/Redmi、vivo/iQOO、OPPO/一加/realme、华为、荣耀、三星、魅族、其它），展示电池优化白名单与通知权限状态，一键跳厂商「自启动 / 后台管理」页（ComponentName 逐个探测，全部不可用回落应用详情页）、电池优化设置、应用详情页 |
| 通知权限 | 未申请（Android 13+ 前台服务通知不显示） | 设置页「后台保活」卡片与引导页提供「授权通知」按钮，运行时申请 `POST_NOTIFICATIONS`；授权后卡片状态自动刷新 |
| 刷课时卡片提示 | 无 | 未同时满足「电池优化白名单 + 通知权限」时显示「当前未加入白名单，可能锁屏被冻结」+「去设置」入口，直达引导页 |
| 开始刷课时 | 自动弹系统电池优化授权（会打断刚打开的学习页） | 改为写日志 `keepAliveWarning`（含电池优化/通知状态），由用户从引导页处理，不再抢焦点 |
| 厂商说明 | 无 | 按厂商给出具体开关路径（如小米「省电策略 → 无限制」、vivo「后台耗电管理」、OPPO「应用速冻」、华为/荣耀「应用启动管理 → 手动管理」、三星「永不休眠的应用」） |
| 版本号 | versionCode 17 / 1.4.3 | versionCode 18 / 1.5.0 |

### 变更文件

- `core/KeepAlive.kt`（新增）：厂商枚举与说明、`readStatus`（`isIgnoringBatteryOptimizations` + `areNotificationsEnabled`）、电池优化/通知/应用详情跳转、厂商后台管理页探测。
- `ui/KeepAliveScreen.kt`（新增）：`rememberKeepAliveStatus`（ON_RESUME 自动刷新）、`rememberNotificationPermissionRequester`、`KeepAliveScreen`、`KeepAliveHint`、`KeepAliveEntryRow`。
- `ui/SettingsScreen.kt`：新增「后台保活」卡片（状态 + 保活引导 + 授权通知）。
- `ui/RootScreen.kt`：新增保活引导页覆盖层与返回；设置/总览都可进入。
- `ui/OverviewScreen.kt`：刷课时卡片新增保活提示与跳转。
- `automation/CompanionService.kt`：开始刷课时不再弹系统页面，改为 `keepAliveWarning` 日志。
- `ui/LogText.kt`：新增 `keepAliveWarning` 文案。
- `app/build.gradle.kts`：versionCode 18 / versionName 1.5.0。

### 验证（小米真机）

- 设置页「后台保活」显示「电池优化白名单：已加入 · 通知权限：未允许」。
- 点「授权通知」→ 系统弹窗「允许“U校园学习助手”发送通知？」→ 选「始终允许」→ `POST_NOTIFICATIONS: granted=true`，卡片自动变为「已允许」。
- 引导页显示「机型：Xiaomi 2605EPN8EC」「你的机型：小米 / Redmi」及对应开关路径。
- 点「自启动 / 后台管理」成功打开 `com.miui.securitycenter/...AutoStartManagementActivity`。
- 临时移出电池优化白名单后，总览刷课时卡片出现「当前未加入白名单，可能锁屏被冻结」+「去设置」，点击正确进入引导页；随后恢复白名单。

## Android 1.4.3 — 2026-12-24

**主题**：修复刷课时卡在“程序正在初始化”；锁屏/息屏后真正持续刷课时（对抗国产 ROM 冻结）。

### 与 1.4.1 的对照

| 项目 | 1.4.1 | 1.4.3 |
|---|---|---|
| 进入任务页 | 简化 `driver.open + delay`，常卡在“程序正在初始化” | 新增 `HoursLoop.openTask()`/`waitPlayerReady()`（与 AutoLoop 一致）：hash 落点校验、卡初始化时 `reload()` 解卡、等待播放器就绪、关闭提示弹窗；首次打开与重定向恢复都走该流程，新增日志 `hoursTaskReload` |
| 锁屏后台存活 | 仅 `PARTIAL_WAKE_LOCK`，锁屏后进程被冻结、唤醒锁被 DISABLED | 新增前台服务 `HoursService`（常驻通知，类型 `specialUse\\|mediaPlayback`）+ 静音 `AudioTrack`（8kHz 全零、音量 0、不抢音频焦点）使系统判定 `active audio`，vivo `GreezeManager` 不再按 `screen_off` 冻结；保留唤醒锁 |
| 锁屏交互 | 跳过真实手势 | 保持不变（`isKeyguardLocked` 时用页面内 JS 点击/滚动/事件） |
| 电池优化 | 无 | 开始刷课时若未在白名单，弹系统「忽略电池优化」授权；`MainActivity` 刷课时期间 `setShowWhenLocked(true)`，停止后恢复 |
| 停止清理 | 释放唤醒锁 | 额外停止静音音轨、停止前台服务、恢复 `showWhenLocked(false)` |
| 版本号 | versionCode 15 / 1.4.1 | versionCode 17 / 1.4.3（1.4.2 为中间构建，未单独发布） |

### 变更文件

- `automation/HoursLoop.kt`：新增 `openTask`、`waitPlayerReady`；`loop` 与重定向恢复改走 `openTask`；启动/结束时启停 `HoursService`。
- `automation/HoursService.kt`（新增）：前台服务（常驻通知）+ 静音音轨保活。
- `automation/CompanionService.kt`：构造传入 `appContext`；`startHours` 前请求忽略电池优化。
- `MainActivity.kt`：根据 `state.hours.running` 切换 `setShowWhenLocked`。
- `AndroidManifest.xml`：`WAKE_LOCK`、`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`、`FOREGROUND_SERVICE_SPECIAL_USE`、`FOREGROUND_SERVICE_MEDIA_PLAYBACK` 权限与 `HoursService` 声明。
- `Container.kt`：传递 `appContext`。
- `ui/LogText.kt`：新增 `hoursTaskReload` 文案。
- `app/build.gradle.kts`：versionCode 17 / versionName 1.4.3。

### 验证（vivo 真机）

- 点「开始刷课时」→ `hoursStarted` → `hoursTaskReload`（解卡）→ 界面显示 `驻留中 · 已挂 00:50 · 活动 1 次`，不再卡在初始化。
- 锁屏 50 秒后：`Ucampus:Hours` 仍为 `ACQ ... isFrozen=false`，系统策略 `PolicyMaker reason=active audio`；解锁后显示 `已挂 02:12 · 活动 3 次`（锁屏期间活动计数持续增加）。
- 点「停止」→ `hoursStopping` / `hoursStopped {elapsed=2分40秒}`，前台服务停止、唤醒锁释放。

## Android 1.4.1 — 2026-12-24

**主题**：刷课时支持锁屏/息屏继续运行；定时时长改为用户自定义。

### 与 1.4.0 的对照

| 项目 | 1.4.0 | 1.4.1 |
|---|---|---|
| 定时时长 | 固定按钮「刷 30 分钟」 | 自定义输入框（1~1440 分钟）+「定时开始」按钮；不填点「开始刷课时」仍为不限时 |
| 锁屏运行 | 息屏后 CPU 休眠，计时/活动可能中断 | 刷课时启动时获取 `PARTIAL_WAKE_LOCK`（最长 12 小时兜底），停止/定时结束/出错时释放；锁屏后 WebView 计时与网络请求继续 |
| 锁屏活动策略 | 统一真实触摸 + JS 事件 | `KeyguardManager.isKeyguardLocked` 为真时跳过系统手势（避免误触锁屏界面），改用页面内 `__UC__.clickPoint` + JS 活动事件 + 滚动 + 恢复媒体，并在状态显示「锁屏活动保持中」 |
| 权限 | 无唤醒锁 | `AndroidManifest.xml` 新增 `WAKE_LOCK` |
| 版本号 | versionCode 14 / 1.4.0 | versionCode 15 / 1.4.1 |

### 变更文件

- `Android/app/src/main/AndroidManifest.xml`：新增 `android.permission.WAKE_LOCK`。
- `automation/HoursLoop.kt`：构造新增 `appContext`；`acquireWakeLock/releaseWakeLock`、`isScreenLocked`；`pulse()` 锁屏时跳过真实手势并返回 `locked` 标记；状态 detail 显示「锁屏活动保持中」。
- `automation/CompanionService.kt` / `Container.kt`：传递 `appContext`。
- `ui/OverviewScreen.kt`：HoursCard 将「刷 30 分钟」改为自定义分钟输入 +「定时开始」；文案标注锁屏可继续。
- `app/build.gradle.kts`：versionCode 15 / versionName 1.4.1。

### 验证

- `assembleDebug` + `testDebugUnitTest` 通过；已安装 1.4.1，`dumpsys package` 确认 `WAKE_LOCK: granted=true`，启动日志 `appReady` → `updateLatest {version=1.4.1}`。
- 锁屏实跑（启动刷课时后锁屏观察日志与唤醒锁）需解锁后点按验证。

## Android 1.4.0 — 2026-12-24

**主题**：安卓端实现「词汇学练」与「刷课时」。

### 与 1.3.1 的对照

| 项目 | 1.3.1 | 1.4.0 |
|---|---|---|
| 词汇学练（vocab-practice） | 打开 PC 页面只点「下一个」翻页，无法完成 | 新增 `VocabPractice.kt`：移植 Windows 端 `completeVocabPractice`，走移动端接口（content → AES 解密 → 拟人等待 → answer → `newExploration/submit` → `progress/v2` 校验），不再打开 PC 页面 |
| 刷课时 | 无（UI 标注未实现） | 新增 `HoursLoop.kt` 与总览页「刷课时」卡片：随机选必修任务页驻留，每 20~40 秒拟人活动（滑动/滚动/关提示弹窗/关挂机提示/恢复暂停媒体），页面被重定向自动重开；支持不限时/30 分钟定时/手动停止 |
| 互斥保护 | — | 自动学习与刷课时共用学习页不能同时运行；运行中互相拒绝并记日志；刷新任务跳过；切换课程/账号切换时自动停止刷课时 |
| 状态显示 | — | `HoursState`：阶段、驻留任务、已挂时长、剩余/不限时、活动次数、关挂机提示/恢复媒体/重开页面次数；任务队列高亮当前刷课时任务 |
| 新增日志 | — | `vocabPracticeStarted/Done/Failed`、`hoursStarted/Stopping/Stopped/TimerFinished/TaskError/IdleDismissed/MediaResumed/PageRestored/NoTask/AutoBusy`、`autoHoursBusy` |
| 版本号 | versionCode 13 / 1.3.1 | versionCode 14 / 1.4.0 |

### 变更文件

- `automation/VocabPractice.kt`（新增）：`decryptPayload`（AES-128-ECB，key=`1a2b3c4d`+k）、`parseUnipusJson`（保护 16 位以上 id 精度）、`buildPayload`（vocabulary/word-dictation/普通题答案与 thirdPartyJudges）、`complete`。
- `automation/HoursLoop.kt`（新增）：驻留循环、活动脉冲、重定向恢复、定时结束、`pickRandomHoursTask`。
- `automation/AutoLoop.kt`：保存 `courseVersion`；`vocab-practice` 分支改调 `VocabPractice.complete`。
- `automation/CompanionService.kt`：挂载 `HoursLoop`，新增 `startHours/stopHours`；与自动学习、刷新、课程/账号切换互斥处理。
- `core/Models.kt`：新增 `HoursState`，`CompanionState` 增加 `hours`。
- `ui/CompanionViewModel.kt`：新增 `startHours/stopHours`。
- `ui/OverviewScreen.kt`:新增「刷课时」卡片、状态与计时展示；任务队列高亮刷课时任务；更新「本版范围」说明。
- `ui/LogText.kt`：新增词汇学练与刷课时日志文案。
- `app/src/test/.../VocabPracticeTest.kt`（新增）：长 id 解析、payload 构造、听写 records、刷课时任务挑选单测。
- `app/build.gradle.kts`：versionCode 14 / versionName 1.4.0。

### 验证

- `assembleDebug` + `testDebugUnitTest` 通过（含新增 4 个单测）；已安装到手机（`versionName=1.4.0`）。
- 待真机解锁后实测：词汇学练接口提交成功回写进度、刷课时驻留与活动日志。

## Android 1.3.1 — 2026-12-23

**主题**：设置页「文档」卡片底部新增「觉得好用？给个 Star ⭐」入口（点击打开 GitHub 仓库）。

- 变更文件：`ui/SettingsScreen.kt`；`app/build.gradle.kts`（versionCode 13 / 1.3.1）。
- 已发布：tag `android-v1.3.1`，附件 `UcampusCompanion-1.3.1.apk`。

## Android 1.3.0 — 2026-12-23

**主题**：设置页新增「应用更新」检查（启动自动检查）与「文档」入口，帮助文档移入设置，并与 DSH 插件更新通道分离。

### 与 1.2.7 的对照

| 项目 | 1.2.7 | 1.3.0 |
|---|---|---|
| 帮助入口 | 底部栏固定「帮助」问号按钮 | 移到「设置 → 文档 → 使用教程 / 帮助文档」；底部栏恢复 5 个 Tab |
| 设置页文档 | 无 | 新增「文档」卡片：使用教程、GitHub 仓库、更新日志 / Releases、项目说明 README、问题反馈 Issues（打开外部浏览器） |
| 更新检查 | 无 | 新增「应用更新」卡片：显示当前版本与检查结果，支持手动「检查更新」；发现新版本显示「下载 APK」「查看 Release」 |
| 启动检查 | 无 | 每次应用启动自动检查一次（`Container` 初始化时调用 `service.checkUpdate()`），结果写入运行日志 |
| 与插件隔离 | — | 只识别 tag 前缀 `android-v*` 的 Release 及 `.apk` 附件，忽略插件 `v2.x` 发布与 zip；独立文件 `UpdateChecker.kt`，不复用插件更新代码 |
| 失败回退 | — | GitHub API 失败时回退解析 `github.com/Huzhenghua/U_Campus/releases` 页面中的 `android-v*` tag |
| 版本号 | versionCode 11 / 1.2.7 | versionCode 12 / 1.3.0 |

### 变更文件

- `core/UpdateChecker.kt`（新增）：`UpdateInfo`、`UpdateChecker`（版本比较、API/HTML 解析、更新检查、独立常量）。
- `core/Models.kt`：`CompanionState` 新增 `update: UpdateInfo`。
- `automation/CompanionService.kt`：构造新增 `appVersion`；新增 `checkUpdate(manual)`，写入状态并记录 `updateChecking/updateAvailable/updateLatest/updateNoRelease/updateFailed` 日志。
- `Container.kt`：读取应用 `versionName`，启动时自动调用 `service.checkUpdate(manual = false)`。
- `ui/CompanionViewModel.kt`：新增 `checkUpdate()`。
- `ui/SettingsScreen.kt`：新增「应用更新」「文档」卡片与 `DocRow`、`updateStatusText`；参数新增 `onOpenGuide`。
- `ui/RootScreen.kt`：移除底部固定「帮助」按钮，`SettingsScreen` 传入 `onOpenGuide = { showGuide = true }`。
- `ui/LogText.kt`：新增更新检查相关中文日志文案。
- `app/build.gradle.kts`：versionCode 12 / versionName 1.3.0。
- `app/src/test/.../UpdateCheckerTest.kt`（新增）：版本比较、API 过滤插件 Release、HTML 回退解析单测。

### 验证

- `assembleDebug` + `testDebugUnitTest` 通过；真机安装 1.3.0 并启动，日志 `appReady` → `updateNoRelease {version=1.3.0}`（GitHub API 可达，无 android-v* Release 时正确忽略插件 v2.x 发布）。
- 真机创建 `android-v1.3.0` Release 后，后续启动应能识别为最新版本。

## Android 1.2.7 — 2026-12-23

**主题**：底部新增「帮助」入口随时重看教程，修复总览页品牌卡片与「账号与配置」卡片重叠。

### 问题与修复

- **卡片重叠**：1.2.6 的 `StatusCard` 内品牌概览卡片与「账号与配置」卡片并列写在 `LazyColumn` 的单个 `item` 中，缺少外层纵向容器导致两张卡片叠在一起。修复：把两张卡片包进带 `12.dp` 间距的 `Column`，品牌卡片拆为 `BrandOverviewCard`。
- **帮助入口**：底部栏在 5 个 Tab 之外新增固定「帮助」按钮（问号图标），点击可随时重新打开 4 步使用指导弹窗 `GuideDialog`，不必卸载或清除数据。

### 与 1.2.6 的对照

| 项目 | 1.2.6 | 1.2.7 |
|---|---|---|
| 底部栏 | 5 个 Tab | 5 个 Tab + 固定「帮助」问号按钮（重开使用教程） |
| 总览顶部卡片 | 品牌卡片与「账号与配置」卡片重叠 | `Column` 纵向排列 + 12.dp 间距，无重叠 |

### 文件变更

- 修改：`OverviewScreen.kt`（`StatusCard` 拆分为 `Column` + `BrandOverviewCard`）、`RootScreen.kt`（`BottomBar` 增加 `onHelp` 与帮助按钮）、`Android/app/build.gradle.kts`（1.2.6 → 1.2.7，versionCode 10 → 11）

### 验证

- `./gradlew assembleDebug testDebugUnitTest --offline`：BUILD SUCCESSFUL
- 真机安装确认：总览页两张卡片不再重叠，底部「帮助」按钮可重新弹出教程

## Android 1.2.6 — 2026-12-23

**主题**：统一 UI 设计体系，并新增首次进入的分步使用指导弹窗。

### 与 1.2.5 的对照

| 项目 | 1.2.5 | 1.2.6 |
|---|---|---|
| 主题体系 | 仅配色 + 默认 Shape | `Theme.kt` 补充 `AppPalette`（成功/警告/危险/信息色）、`AppShapes`（Card/Item/Pill）、全局 `Shapes`；新增通用 `SectionCard`（圆角+细描边+左强调条）、`StatusPill`（胶囊徽章）、`AppProgressBar`（圆角进度条） |
| 总览页 | 运行状态为纯文本行 | 顶部品牌概览卡片（应用名 + 登录状态徽章 + 必修进度条与百分比），账号与配置独立分组卡片；按钮 FlowRow 自动换行 |
| 进度页 / 状态徽章 | 平铺文字徽章、各自重复 SectionCard | 复用通用 `SectionCard` 与 `StatusPill`，统一圆角与配色 |
| 底栏 | 图标+选中高亮 | 增加阴影分层 |
| 首次引导 | 无 | 新增 `GuideDialog.kt`：4 步向导（欢迎与合规说明 → 登录 → 自动学习/AI 配置 → 学习页与防风控），带图标、步骤圆点、上一步/下一步/跳过/开始使用；首次进入弹出，看完或跳过后写入 `ConfigStore.guide_seen` 不再重复 |
| 设置页 | — | 沿用 1.2.5 的快速模式开关与驱动说明 |

### 文件变更

- 新增：`Android/app/src/main/java/com/ucampus/companion/ui/GuideDialog.kt`
- 修改：`Theme.kt`（设计体系与通用组件）、`OverviewScreen.kt`（品牌概览卡片）、`StatusScreen.kt`（复用通用组件）、`RootScreen.kt`（首次引导入口 + 底栏阴影）、`core/ConfigStore.kt`（`hasSeenGuide`/`markGuideSeen`）、`ui/CompanionViewModel.kt`（转发）、`Android/app/build.gradle.kts`（1.2.5 → 1.2.6，versionCode 9 → 10）

### 验证

- `./gradlew assembleDebug testDebugUnitTest --offline`：BUILD SUCCESSFUL
- 真机安装后确认首次进入弹出 4 步指导弹窗，关闭后不再重复弹出

## Android 1.2.5 — 2026-12-23

**主题**：安卓端专属防风控机制——原生可信触摸注入（`isTrusted=true`）替代 JS 合成点击/滑动。

### 背景与思路

- PC 端靠 CDP `Input.dispatchMouseEvent` 发可信鼠标轨迹（`mouse.mjs`），安卓 WebView 没有 CDP 输入通道，只能用 `__UC__.clickPoint` 发 JS 合成 `PointerEvent/MouseEvent`（`isTrusted=false`），这是安卓端防风控的短板。
- 安卓端独有的底座：`WebView.dispatchTouchEvent(MotionEvent)` 把原生触摸事件送进 Chromium 原生输入管线，页面收到 `isTrusted=true` 的 `pointerdown/touchstart/click`。以此为核心定制一套安卓专属机制。

### 与 1.2.4 的对照

| 项目 | 1.2.4 | 1.2.5 |
|---|---|---|
| 点击通道 | `__UC__.clickPoint` JS 合成事件（`isTrusted=false`） | 原生 `MotionEvent` 注入（`isTrusted=true`），失败自动降级 JS 合成 |
| 触摸拟人化 | 仅时间节奏 | 新增 `TrustedTouch.kt`：落点 ±1.5px 抖动、按下时长随机 55–140ms、2–4 个微移 MOVE、压力/接触面积随机、`SOURCE_TOUCHSCREEN`；按 `cssPx * density` 换算坐标 |
| 滑动手势 | `window.scrollBy` JS 滚动 | 阅读驻留优先用原生可信 `swipe`（缓出曲线 + 轻微弧度 + 随机时长 260–440ms），失败回退 `scrollBy` |
| 接入范围 | — | 选项点击、提交/确认按钮、提示弹窗、词汇翻页、阅读滚动全部改为可信触摸优先 |
| 页面辅助 | `auto.js` v1 | v2 新增 `textTarget(pattern)` 返回按钮坐标（供原生触摸定位），`clickText` 复用之 |
| 降级与开关 | 仅系统属性 `ucampus.fast=1` | 统一 `HumanPacing.tap/tapText`（可信触摸 + 拟人等待 + 降级）；设置页新增「快速模式」开关，持久化到 `ConfigStore` |
| 继承机制 | — | 拟人等待、审题停顿、提交随机化、路径巡检（`autoTaskRedirected`）全部保留 |

### 文件变更

- 新增：`Android/app/src/main/java/com/ucampus/companion/driver/TrustedTouch.kt`
- 修改：`AutomationDriver.kt`（新增 `tap`/`swipe` 默认方法）、`WebViewDriver.kt`（attach 时创建 `TrustedTouch`，实现 `tap`/`swipe`）、`HumanPacing.kt`（`tap`/`tapText`）、`QuizSolver.kt`、`AutoLoop.kt`、`assets/js/auto.js`（v2）、`core/ConfigStore.kt`、`Container.kt`、`ui/CompanionViewModel.kt`、`ui/SettingsScreen.kt`、`Android/app/build.gradle.kts`（1.2.4 → 1.2.5，versionCode 8 → 9）

### 验证

- `node --check assets/js/auto.js`、`./gradlew assembleDebug testDebugUnitTest --offline`：通过
- 真机 CDP 事件探针：系统真实触摸在 CSS (200,288) 产生 `pointerdown/touchstart/click` 均为 `isTrusted=true`，`dpr=3` 与 `cssPx * density` 换算一致
- 未验证：真机自动学习一轮中由 `TrustedTouch` 发起的点击/滑动端到端效果与得分（需本人账号在设备上确认）

## Android 1.2.4 — 2026-12-23

**主题**：把 Windows 插件的拟人节奏/降风控措施补齐到安卓端，并同步页面库到 v15。

### 问题

- 对照插件与安卓端实现发现：插件的防风控（拟人节奏、可信鼠标轨迹、提交随机化、刷课时等）安卓端只移植了「视频末尾随机快进、播放监护、部分短随机延时」，核心的 `humanPause`、审题停顿、提交随机等待、阅读/词汇拟人节奏、播放中路径巡检均未应用；`assets/js/player.js` 也落后插件一个版本（14 vs 15，缺长下拉选项 `scrollIntoView` 修复）。

### 与 1.2.3 的对照

| 项目 | 1.2.3 | 1.2.4 |
|---|---|---|
| 拟人等待 | 无统一 `humanPause`，点击/填写多为固定短延时 | 新增 `HumanPacing.kt`：`pause(minMs,jitterMs)`（默认 ≥1.5s + 随机抖动，分段可中断）、`reviewPause`（提交前 1.8–4.4s + 随机滚动）、`rand`；支持 `ucampus.fast=1` 或 `HumanPacing.fast` 跳过等待 |
| 答题 apply | 点击前无等待、点击后固定 180/150ms | 审题停顿 2–5s；每题点击/填写前 ≥1.5s + 抖动；点击后 320–700ms、填写后 240–560ms 随机 |
| 提交 submit | 提交前后固定 1500/1200/2000ms | 提交前 `reviewPause` + ≥1.5s；提交后 1100–2000ms；有确认弹窗时再 ≥1.5s + 1400–2600ms；结算 1000–3500ms 随机 |
| 任务间隔 | 1200–2700ms | 2000–4500ms（与插件一致） |
| 视频监护 | 900ms 轮询、固定末尾快进 | 500ms 轮询、播放后随机 1.2–2.8s 再快进、每 ~5s 路径巡检（`autoTaskRedirected`） |
| 阅读驻留 | 固定每 5s 滚动 320px | 4–8s 随机间隔、180–400px 随机滚动、路径巡检、弹窗拟人关闭 |
| 词汇卡翻页 | 400–800ms、无拟人等待 | 点击前 ≥1.5s + 抖动、间隔 220–540ms、路径巡检、弹窗拟人关闭 |
| 页面库 | `player.js` v14 | 同步插件 v15（`dropdownOptionTarget` 先 `scrollIntoView` 再量坐标） |
| 未移植 | — | 可信鼠标轨迹（`mouse.mjs` 依赖 CDP Input）、刷课时/关机（WebView 无 CDP 输入通道，按键/滚轮模拟效果弱） |

### 文件变更

- 新增：`Android/app/src/main/java/com/ucampus/companion/automation/HumanPacing.kt`
- 修改：`QuizSolver.kt`（apply/submit/dismissNotice 拟人节奏与可中断）、`AutoLoop.kt`（任务间隔、媒体/阅读/词汇节奏与路径巡检）、`Android/app/src/main/assets/js/player.js`（v14 → v15）、`Android/app/build.gradle.kts`（1.2.3 → 1.2.4，versionCode 7 → 8）

### 验证

- `node --check` / diff 确认 `player.js` 与插件一致（v15）
- `./gradlew assembleDebug testDebugUnitTest --offline`：BUILD SUCCESSFUL
- 未验证：真机完整自动学习一轮的真实节奏与得分（需本人账号在设备上确认）

## Android 1.2.3 — 2026-12-23

**主题**：按真机 DOM 修正学习页适配（题目区全宽、目录抽屉化），扩展 uai 课程页适配，并优化客户端 UI。

### 问题

- 1.2.2 的适配按猜测的 `.pc-slier-menu-container` 编写，与真实页面不符。通过 WebView 调试通道（CDP）读到真实结构：`ucontent` 学习页是「左侧 `section.pc-main-container` 题目区 + 右侧 `aside.pc-slider-menu` 目录（固定 300px）」，窄屏下题目区被 flex 挤到仅 50px；`uai` 页面是「左侧 aside 导航 120px + 右侧内容 280px，且 header 带 `margin-left:-100px`」。
- 首版把外层容器改成 `display:block` 导致题目区失去 flex 纵向拉伸，内容高度塌缩为 0（空白页）。
- 词汇卡片 PC 三列布局在窄屏把释义挤成窄条，操作按钮与「目录」按钮重叠。
- 客户端总览页「自动学习」一行 4 个按钮把「刷新进度」挤成两行；顶栏/底栏纯文字，层次偏平。

### 与 1.2.2 的对照

| 项目 | 1.2.2 | 1.2.3 |
|---|---|---|
| 学习页侧栏选择器 | `.pc-slier-menu-container`（不存在） | 真实 `.pc-slider-menu`（右侧目录）→ 抽屉；题目区 `.pc-main-container` 全宽 |
| 高度塌缩 | 外层 `display:block` 导致内容高 0 | 保持 flex 纵向拉伸，目录 `position:fixed` 脱离文档流，题目区自动占满宽高 |
| 课程根页 | 目录可能被误收起白屏 | `uc-menu-only` 时目录全宽显示，进入题目后自动抽屉化 |
| uai 页面 | 未适配（课程页右侧被裁） | 左侧导航抽屉化 + 内容/header 全宽，左侧「菜单」按钮 |
| 词汇卡片 | 三列挤窄、按钮重叠 | 上下堆叠 + 按钮横向换行 |
| 客户端 UI | 纯文字顶栏/底栏、按钮挤成两行 | 底栏加图标与选中高亮、顶栏按钮加图标、总览按钮改 `FlowRow` 自动换行 |

### 文件变更

- 改写：`Android/app/src/main/assets/js/mobile-adapt.js`（version 3，ucontent + uai 双适配）
- 修改：`Android/app/src/main/java/com/ucampus/companion/ui/RootScreen.kt`（图标+选中高亮）、`OverviewScreen.kt`（FlowRow 按钮换行）、`Android/app/build.gradle.kts`（1.2.2 → 1.2.3，versionCode 6 → 7）

### 验证

- `node --check` 通过；`./gradlew assembleDebug testDebugUnitTest --offline`：BUILD SUCCESSFUL
- 真机（adb 安装 + CDP 布局读取 + 截图）确认：学习页题目区 380px 全宽、目录抽屉收起、词汇释义可读、按钮完整；uai 首页/课程页导航收起、卡片全宽；仅目录页不白屏

## Android 1.2.2 — 2026-12-23

**主题**：安卓端学习页移动端适配——目录改为可折叠抽屉，题目占满屏宽。

### 问题

- 安卓端为绕过 U校园 SSO 跳转循环，把 WebView UA 伪装成桌面 Chrome（见 mistake.md #22），于是 `ucontent.unipus.cn` 的 PC 学习页（`pc.html`）按宽屏左右分栏渲染。
- 手机窄屏下左侧目录侧栏（`.pc-slier-menu-container`）抢占宽度、题目主内容被挤出可视区，进入「学习」后基本只能看到目录、看不到题目。
- WebView 未配置移动端 viewport 与缩放，页面字号与布局无法自适应。

### 与 1.2.1 的对照

| 项目 | 1.2.1 | 1.2.2 |
|---|---|---|
| UA | 桌面 Chrome（保留，避免 SSO 循环） | 不变 |
| WebView 视口 | 默认（未显式配置） | 显式 `useWideViewPort=false`、`loadWithOverviewMode=false`，开启双指缩放（隐藏缩放按钮） |
| 学习页布局 | PC 宽屏左右分栏，窄屏下目录挤占题目区 | 注入 `assets/js/mobile-adapt.js`：窄屏（≤900px）强制 `width=device-width` viewport，目录侧栏变为贴边「目录」按钮 + 可折叠抽屉，点击章节自动收起；题目主内容占满屏宽，面包屑/媒体/选项/表格防溢出 |
| 仅目录页 | 同上一行 | 检测到还没有题目/媒体内容时（`uc-menu-only`）目录全宽显示，不隐藏，避免课程根页白屏 |
| 注入时机 | 仅 `PageLib.inject` | `WebViewDriver.onPageFinished` 每次加载完成注入 + `PageLib.inject` 兜底 SPA hash 切换（脚本幂等，带 `MutationObserver`） |
| 自动化兼容 | `player.js` / `auto.js` | 仅改 CSS 布局与 viewport，不改题目 DOM，选择器与坐标点击语义不变 |

### 文件变更

- 新增：`Android/app/src/main/assets/js/mobile-adapt.js`
- 修改：`Android/app/src/main/java/com/ucampus/companion/driver/PageLib.kt`（加载与兜底注入）、`WebViewDriver.kt`（视口/缩放设置、`onPageFinished` 注入、脚本字段）、`Container.kt`（装配脚本）、`Android/app/build.gradle.kts`（1.2.1 → 1.2.2，versionCode 5 → 6）

### 验证

- `node --check Android/app/src/main/assets/js/mobile-adapt.js`：通过
- `./gradlew assembleDebug testDebugUnitTest --offline`：BUILD SUCCESSFUL，APK 已含 `assets/js/mobile-adapt.js`
- 未验证：真机登录状态下的实际布局效果（需本人账号在设备上确认目录抽屉与题目显示）

## 2.30.0 — 2026-12-23

**主题**：修复“检查更新失败”，并新增 AI 对话更新——`unipus_update_plugin` 工具可下载安装最新 Release（或安装本地已下载的 zip）。

### 问题

- **检查更新失败**：在系统代理 / 加速器使用自签证书的环境（例如 Steam++ hosts 加速）下，DSH 的 Node `fetch` 访问 `api.github.com` 报 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`（`fetch failed`）→ 面板一直显示“自动检查更新失败”，没有更新入口，用户只能手动去 GitHub 下载 zip。
- **下载了却没装进 harness**：手动从仓库 Release 下载的 `unipus-study-companion-<版本>.zip` 只落在电脑上；README 只写“在 DSH 中安装/更新插件后重启”，实际没有可用的安装入口（插件不在 npm，`plugin_manager` 无法直接装）。

### 修复

- `lib/update.mjs` 新增 `isCertificateError` / `insecureGet` / `fetchUrlBuffer`：仍先用正常 `fetch`；**只有遇到证书类错误**（`UNABLE_TO_VERIFY_LEAF_SIGNATURE`、`SELF_SIGNED_CERT_IN_CHAIN` 等）才回退到原生 `https` 请求（`rejectUnauthorized:false`，自动跟随重定向）。仅用于 GitHub 更新源；下载的 zip 仍有大小、ZIP 结构、版本号校验。`fetchLatestRelease`、`fetchLatestReleaseViaPage`、`downloadReleaseZip` 全部改用它。
- `lib/companion.js`：把 `installUpdate()` 的解压→校验→备份→替换→HMR 热重载部分抽成可复用的 `applyUpdateZip()`；`installUpdate()` 增加 `E_UPDATE_CHECK` 报错透传。
- 新增 DSH 工具 **`unipus_update_plugin`**（`lib/dsh-tool.mjs` 的 `createUpdateTool`，在 `index.js` 注册）：用户对 AI 说“更新 U校园插件”即可：
  - 不带参数 → `installLatestFromRepo()`：检查 GitHub 最新 Release → 下载 zip → 解压校验 → 备份并原地替换已安装插件文件 → 通过 DSH HMR 热重载（无需手动重启）。
  - 带 `zipPath` → `installLocalUpdateZip(zipPath)`：直接安装已经从仓库 Release 页面下载到本地的 release zip。
- 客户端“检查更新失败”的提示补充：也可以直接对 AI 说“更新 U校园插件”自动下载并安装。

### 测试

- `node tests/unit.mjs`：36 passed / 0 failed；语法检查通过。
- 实测：用 DSH 的 Node 复现出 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`，修复后 `fetchLatestRelease` 成功拿到 2.29.0 与 asset 信息；下载真实 release zip（139260 字节）→ 解压 → 临时插件目录 `installUpdate()` 成功（28 个文件、reload hook 被调用 1 次）。

## 2.29.0 — 2026-12-23

**主题**：修复“未满分重做”在 DSH 桥接（`unipus_answer_quiz`）路径下未满分题被无限重发的问题。

### 问题

- 2.26 的“未满分则跳过”（`autoSkipped` + `log.autoFullScoreMissed`）只写在 `runAutoLoop()` 的 outcome 分支（外部 AI 直答路径）。
- DSH 桥接路径走 `submitQuizAnswers()`：提交后 `verifyTaskOutcome` → status `done`（任务已通过）→ 直接 `log autoTaskDone` → `resumeAutoLoop()`，**没有 autoSkipped** → `pendingRequired()` 仍包含这道仍未满分的题 → 同一题被反复重发（实测 94 分翻译题循环提示）。
- 另外一个分数坑：`Number(null)=0` 的问题 2.26 已修（`task.score` null 守卫）。

### 修复

- `lib/companion.js` `submitQuizAnswers()`：`outcome.status === 'done'` 时，若 `autoOptions.fullScore` 且 `task.kind === 'quiz'` 且 `task.score` 已知且 `< 100` → `autoSkipped.add(task.id)` + `log('autoFullScoreMissed', …)`；否则照旧 `autoTaskDone`。
- 与 `runAutoLoop()` 的外部 AI 路径行为保持一致（每题只重做一轮，未满分跳过）。

### 测试

- `node tests/unit.mjs`：35 passed / 0 failed；语法检查通过。

## 2.28.0 — 2026-12-23

**主题**：文案调整——“满分重做”改名为“未满分重做”。

### 变更

- `client.js`：`fullScoreRedo` 文案 `满分重做` → `未满分重做`；`log.autoFullScoreMissed` 文本同步为“未满分重做未达成：…”。
- `lib/companion.js` 注释同步措辞；逻辑无改动（仍为 2.27 的可选勾选项 `fullScoreOpt` → `auto/start fullScore`）。

### 测试

- `node tests/unit.mjs`：35 passed / 0 failed
- `node tests/client-contract.mjs`：通过（279 键中英文一致）

## 2.27.0 — 2026-12-23

**主题**：把“满分重做”从独立按钮改为「开始自动学习」的可选勾选项（默认不勾选）。

### 变更

- `client.js`：自动学习区新增复选框 **“满分重做 · 未满分 N 题”**（`fullScoreOpt` state，默认 false）。勾选后点「开始自动学习」→ `auto/start` 带 `fullScore: true`；不勾选保持原行为（只做未完成任务）。
- 「开始自动学习」按钮 disabled 条件：没有未完成任务时，若勾选了满分重做且存在未满分候选（score<100 的已通过计分题）仍可点。
- 去掉独立的「满分重做」按钮 / `handleFullScoreStart`。
- 字典：`fullScoreHint`、`fullScoreOptionCount` 文案更新；复选框在自动学习运行中禁用。
- 服务端逻辑沿用 2.26.0（`autoOptions.fullScore` → `pendingRequired` 追加未满分题 → `runAutoLoop` 放行重做一轮）。

### 测试

- `node tests/unit.mjs`：35 passed / 0 failed
- `node tests/client-contract.mjs`：通过（279 键中英文一致）

## 2.26.0 — 2026-12-23

**主题**：新增“满分重做”模式：把已通过但未满分的必修计分题重做一遍。

### 功能说明

- `auto/start` 新增 `fullScore: true` 选项（面板新增“满分重做”按钮）：`pendingRequired()` 在原有未完成项之外，把 `required && kind === 'quiz' && graded !== false && 已通过 && 分数已知 && 分数 < 100` 的任务也加入队列。
- `runAutoLoop` 的 `task.complete` 跳过条件放行这类任务（只重做“已通过但未满分”的计分题，其他已通过任务不动）；提交并验收后：
  - 得分变 100 → 正常 `autoTaskDone`；
  - 仍然 < 100 → `autoSkipped.add(task.id)` + 日志 `autoFullScoreMissed`，每题只重做一轮，避免死循环。
- `client.js`：自动学习区新增“满分重做”按钮（`fullScoreCandidates` 为空时禁用）+ 文案 `fullScoreRedo` / `fullScoreHint` / `log.autoFullScoreMissed`。
- 修正 `Number(null) = 0` 导致 score 未知的已通过题被误算作“未满分”（对 score 做 null/undefined 守卫）。

### 测试

- `node tests/unit.mjs`：35 passed / 0 failed
- `node tests/client-contract.mjs`：通过（279 键中英文一致）
- `pendingRequired` 逻辑验证：normal 只含未完成；fullScore 模式加入 complete+80 的 quiz，排除 100 / 未计分 / score=null 的题。

## 2.25.0 — 2026-12-23

**主题**：修复段落匹配题（下拉选择）选项较多时点不中的问题。

### 问题

- 段落匹配题（“identify the paragraph from which …”）是下拉选择题。当文章段落多、选项较多时（例如 `Pursue your dream > iExplore 1 > Understanding the text > Task 3` 有 Para. 1–Para. 12 共 12 个选项），下拉菜单有最大高度（约 250px）并在菜单内部滚动，**靠后的选项（Para. 11 / Para. 12）被裁剪在菜单可视区之外**。
- `dropdownOptionTarget` 只用 `isVis` 判断选项“可见”（只看宽高 / display / visibility / opacity，**不看是否被裁剪**），直接返回被裁剪选项 rect 的中心坐标；点击落在菜单之外（或视口之外）→ `E_CLICK_VIEWPORT：点击目标不在视口内` → `提交答案失败：点击目标不在视口内。`，该题被记错并跳过。
- 12-22 的自动学习记录里：`Culture counts iExplore 1 Task 3`（7 选项）、`Pursue your dream iExplore 1 / iExplore 2 Task 3`（12 选项）、`For a better planet iExplore 1 / iExplore 2 Task 2` 等段落题都因此失败；7 个选项以内的短下拉正常。

### 修复

- `lib/pages/player.js`（page lib 版本 14 → 15）：`dropdownOptionTarget` 找到目标选项后先
  `el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })` 把它滚进菜单可视区，再 `elInfo(el)` 取 rect 中心坐标。
- `tests/unit.mjs`：version 断言 15，并加入 scrollIntoView token 断言。

### 验证

- 修复前（2.24.0，`Pursue your dream iExplore1 Task 3`，12 选项，答案 F,L,D,A,K,C,I）：`applyAnswers` 在 Para. 12 / Para. 11 选中失败，复现 `E_CLICK_VIEWPORT`。
- 修复后同一题：7/7 全 selected（含 Para. 12 → L、Para. 11 → K），`submitCurrent` 提交成功，**100 分**（12-23 09:52:54）。
- 7 选项题（`Culture counts iExplore1 Task 3`）在 2.24 与 2.25 下 `applyAnswers` + `submitCurrent` 均成功 100 分。
- `node tests/unit.mjs`：35 passed / 0 failed；`node tests/client-contract.mjs`：通过（279 键一致）。

## 2.24.0 — 2026-12-23

**主题**：真正的自动更新——修复下载/检查不稳定导致的频繁失败，把“点击更新”升级为 下载→校验→解压→备份→原地替换→HMR 热重载（无需手动装 zip / 重启）。

### 问题（为什么总是“不能自动更新”）

- “点击更新”下载用 `browser_download_url`（github.com），该域名经常访问不了/超时；失败后只打开 Release 页面，实际没更新。
- 旧 zip 只要“文件存在且 size>0”就直接复用；下载又直接写最终路径，中断会留下残包，之后每次都被当成已下载。
- 没有 zip 完整性 / 大小 / 版本校验，残缺包也照样算“成功”。
- 下载完还要手动去 DSH 插件页装 zip、完整重启，流程经常卡住。
- 更新检查只请求 `api.github.com`，偶发失败后只能等 10 分钟 TTL。

### 修复

- `lib/update.mjs`
  - `parseRelease` 保留 `assetApiUrl`（GitHub API asset 端点，`Accept: application/octet-stream`）、`assetSize`、`assetDigest`。
  - `downloadReleaseZip` 支持 URL 列表：优先 API asset 端点，失败回退 `browser_download_url`；每个 URL 重试 2 次；校验 HTTP 状态、非空、`assetSize` 一致、ZIP 头 + EOCD；先写 `.part` 再原子 rename；**不再复用旧 zip**。
  - 新增 `readZipEntries` / `extractZip`（纯 Node zlib 解析中央目录，支持 stored/deflate，防路径穿越）、`findPackageRoot`（按 `@local/unipus-study-companion` 校验 package.json）、`copyDirectory`。
  - `fetchLatestRelease` 失败重试 1 次（1.2s 间隔）；仍失败则回退 `github.com/.../releases/latest`（跟随 302 从最终 URL 解析 tag，构造下载地址）。自定义 `DSH_UNIPUS_UPDATE_URL` 不触发回退。
- `lib/companion.js`
  - 新增 `installUpdate()`：下载 → 解压 → 校验 `package.json` 版本 === latest 且含 `index.js` → 备份到 `<dataDir>/updates/backup-<from>-<ts>/` → `copyDirectory` 覆盖插件目录 → 700ms 后调用 reload hook（`hmr.runExclusive(() => hmr.reconcileProfile())`）热重载。
  - 新 action `update/install`（也在 auto/刷课时白名单内）；`publicUpdate()` 增加 `installing`；`dispose()` 清理 reload 定时器。
- `index.js`：通过 `ctx.get('hmr')` 把 `reconcileProfile` 接成 reload hook。
- `client.js`：更新横幅按钮改调 `update/install`，新增 `updateInstalling`、`log.updateInstalled`、`log.updateRestartRequired`、`error.E_UPDATE_BUSY / E_UPDATE_BAD_PACKAGE / E_UPDATE_INSTALL`。

### 测试

- `node --check`（index.js、lib/update.mjs、lib/companion.js、client.js、tests/unit.mjs）：通过
- `node tests/unit.mjs`：34 passed / 0 failed（新增 zip 解压 / 找包根 / 复制 1 项）
- `node tests/client-contract.mjs`：通过（279 键中英文一致）
- 真实数据验证：真实 2.23.0 release zip 解压 28 个文件、找到根目录、版本 2.23.0；真实 API：latest 2.23.0、assetSize 132304；API asset 端点下载 132304 字节一致。

## Android 客户端 1.2.1 — 2026-12-23

**主题**：根据真机运行日志修复自动学习任务卡在初始化、并发刷新冲突与停止误报错误。

### 与 1.2.0 的对照

| 项目 | 1.2.0 | 1.2.1 |
|---|---|---|
| 打开任务页 | 直接 `open(hash)` 后仅轮询 9s，卡在「程序正在初始化」直接抛错跳过 | 对齐 PC 端 `gotoLeaf`：校验 hash 落到目标任务，卡初始化时在路由稳定后 `reload()` 一次解卡，并重试等待播放器就绪（`waitPlayerReady` 判断主文案长度/加载中） |
| 打开任务后 | 不处理学习提示弹窗 | 就绪后自动关闭「我知道了/继续」类提示弹窗 |
| 刷新任务目录 | 任何时机都能并发触发（切 Tab 的 LaunchedEffect → 多份并发 fetch，被自动学习导航打断报 `获取课程目录失败：HTTP 0`） | 互斥串行化；自动学习进行中跳过并记日志 `refreshBusy`；上一次未结束也跳过 |
| 停止自动学习 | 取消协程被记成 `autoTaskFailed: StandaloneCoroutine was cancelled` | 取消异常不再当作失败，仅记录「自动学习已停止」 |
| 日志文案 | — | 新增 `autoTaskReload`（学习页卡在初始化，已刷新重试）、`refreshBusy` |
| 版本号 | versionCode 4 / 1.2.0 | versionCode 5 / 1.2.1 |

### 变更文件

- `driver/AutomationDriver.kt`、`driver/WebViewDriver.kt`：驱动新增 `reload()`。
- `automation/AutoLoop.kt`：重写 `openTask()`（hash 校验 → 稳定路由 → 卡初始化 reload 解卡 → waitPlayerReady → 关提示弹窗）；新增 `currentLeafPath()`；取消异常不再按失败记录。
- `automation/CompanionService.kt`：`refreshTasks()` 增加 `Mutex` 串行化与自动学习期间跳过；拆分 `doRefreshTasks()`。
- `ui/LogText.kt`：新增 `autoTaskReload` / `refreshBusy` 中文文案。

### 验证

- 真机日志原问题：`autoTaskFailed {name=Vocabulary, detail=学习页面一直停在“程序正在初始化”}`、`tasksFailed {detail=获取课程目录失败：HTTP 0}`（多线程并发 3 次）、`autoStopped` 后出现 `StandaloneCoroutine was cancelled`。
- 1.2.1 安装后真机验证：`loggedIn` → `coursesLoaded {count=1}` → `tasksLoaded {count=162, pending=13}` 正常。
- 自动学习流程验证受手机锁屏阻塞（无法点按「开始自动学习」），需解锁后复测。

## Android 客户端 1.2.0 — 2026-12-23

**主题**：内置默认匿名免费 AI 配置，开箱即可「问 AI」。

### 与 1.1.1 的对照

| 项目 | 1.1.1 | 1.2.0 |
|---|---|---|
| 首次启动 AI 配置 | 空配置（`baseUrl=""`），需手动填 Base URL / API Key / 模型 | 自动使用内置匿名免费配置：`https://api.kilo.ai/api/gateway` + 模型 `kilo-auto/free`，无需 API Key |
| 调用失败回退 | 无 | 匿名调用失败自动回退到 `https://api.aifreeapikeys.com/v1`（同一模型）；若报模型不可用则读取 `/models` 优先选用带 `free` 的模型重试一次 |
| 设置页 | 仅「保存配置 / 导入 / 导出」 | 新增「套用默认免费模型」按钮；状态区显示「匿名免费（无需 API Key）」；说明默认模型与回退端点 |
| 已配置付费 Key 的用户 | 使用自己的配置 | 不变：填写了 API Key 时只用用户配置，不走免费回退 |
| 版本号 | versionCode 3 / 1.1.1 | versionCode 4 / 1.2.0 |

### 变更文件

- `core/Models.kt`：`AiConfig` 增加 `FREE_MODEL = "kilo-auto/free"`、`FREE_BASE_URL = "https://api.kilo.ai/api/gateway"`、`FREE_BASE_URL_FALLBACK = "https://api.aifreeapikeys.com/v1"`、`FREE_CANDIDATES`、`defaultFree`。
- `core/ConfigStore.kt`：`loadAi()` 在未保存/解析失败时返回 `AiConfig.defaultFree`。
- `core/AnswerProvider.kt`：`solve()` 改为按候选列表逐个尝试（用户配置 → 免费网关），失败后自动切换；匿名候选报模型错误时用 `GET {base}/models` 发现可用模型并重试一次。
- `ui/SettingsScreen.kt`：新增「套用默认免费模型」按钮，状态文案区分「匿名免费」。

### 验证

- `curl` 实测 `POST https://api.kilo.ai/api/gateway/chat/completions`（`model: kilo-auto/free`，无 Authorization）返回 HTTP 200；
- `https://api.aifreeapikeys.com/v1` 在当前开发网络被 Cloudflare 重置（curl 35），无法直连验证，仅作为匿名回退端点保留；
- `assembleDebug` + `testDebugUnitTest` 通过，APK 已安装到手机（安装时手机处于锁屏，未能在真机上点按验证「问 AI」）。

## Android 客户端 1.1.1 — 2026-12-23

**主题**：修复真机「必修进度 0/0、进度与账号不同步」。

### 与 1.1.0 的对照

| 项目 | 1.1.0 | 1.1.1 |
|---|---|---|
| 学习页容器 | WebView 使用默认 Android UA | 改用桌面 Chrome UA（`(Windows NT 10.0; Win64; x64)`，去掉 `Mobile`/`Version/4.0`），与 Windows 端一致 |
| 第三方 Cookie | 未设置（默认拒绝） | `CookieManager.setAcceptThirdPartyCookies(view, true)`，SSO/CAS 跨子域跳转可带 cookie |
| 登录态识别 | 只用 uai 域 cookie + `Bearer` 前缀 | CookieManager 多域（uai / unipus.cn / sso.unipus.cn）读取 jwt，`Authorization` 用 jwt 原值 |
| 任务目录读取 | 依赖页面请求被动捕获 token，页面若跳 SSO 循环则 0/0 | 桌面 UA 后 pc.html 直接走 PC 分支，`/course/api/course/...` 正常发出，token 立即捕获 |
| 播放器会话缓存 | 账号切换时不清理 | 账号切换调用 `clearPlayerAuth()` |
| 诊断能力 | 仅 UI 日志 | `LogBus.add` 同时镜像 `android.util.Log`（tag `UcampusLog`），可用 `adb logcat -s UcampusLog:*` 观察 |
| 版本号 | versionCode 2 / 1.1.0 | versionCode 3 / 1.1.1 |

### 关键修复（对应 doc/mistake.md #21、#22）

1. `WebViewDriver.open()` 中 `view.url` 读取切主线程（`withContext(Dispatchers.Main)`）；
2. `WebViewDriver.attach()` 设置桌面 UA + 允许第三方 Cookie；
3. `CompanionService.detectUserInfo()` 多域读取 jwt cookie，`Authorization` 使用 jwt 原值（`stripBearer`）；
4. `capturePlayerAuth()` 增加 reload 兜底；账号切换时 `clearPlayerAuth()`；
5. `refreshTasks()` 先重新检测登录态并检测账号切换，切换时清空旧账号课程/任务。

### 真机验证（vivo 2605EPN8EC，Android，`adb`）

- 启动 → 打开登录窗口 → 点「检查」→ 日志依次出现 `loggedIn`、`tasksLoaded {count=162, pending=13}`；
- 总览「必修进度」显示 **149/162**，账号 胡振华 / 安徽工业大学；课程行同步显示 `149/162`；
- 点击「刷新进度」→ `refreshTasksCalled → capturePlayerAuth keys=[Authorization, x-annotator-auth-token] → tasksLoaded {162, 13}`，数字一致；
- 「进度」页：已学习 149 / 未学习 5 / 需重学 8，与 149/162 对账一致。

### 已知限制（延续 1.1.0）

- 词汇学练（`vocab-practice`）仍按手机端题处理（自动进入翻卡，不提交答案）；
- 练习页排序题/无 id 下拉组走手动接管；
- 自动学习需保持 App 在前台。

## Android 客户端 1.1.0 — 2026-12-23

**主题**：UI 优化 + 「打开登录窗口」改为跳转学习页 + 补齐自动学习主干能力（对齐 Windows 端 runAutoLoop）。

### 交互与 UI 变更

| 项目 | 1.0.0 | 1.1.0 |
|---|---|---|
| 「打开登录窗口」 | 在 WebView 里加载首页，但停留在总览页 | 直接切到「学习」页并在其中加载 U校园（已登录则打开课程管理页） |
| 底部导航 | 4 个纯文字按钮 | 由 ViewModel 统一管理（便于程序化跳转），自动学习/打开任务会自动切到学习页 |
| 总览页 | 状态 / 登录 / 课程 / AI 作答 | 新增「自动学习」卡片（阶段、剩余/已完成、当前任务、播放进度条）、「必修任务队列」（可点开）、「题目接管」卡片 |
| 状态栏 | 课程数 | 必修进度 `已完成/总数` + AI Provider 模型与端点 |

### 自动学习实现（对应 Windows 端 runAutoLoop）

新增文件：
- `automation/Inventory.kt`：读 `course/api/course/{instance}/default` 与按单元读 `course_progress`，`flattenTaskTree` 规则逐条移植（只取 `strategies.required`、`pass/pass2>0` 视为完成、`scoreDetail` 全 0 不参与计分、vocab-practice/reading/vocabulary/quiz 类型判定）。
- `automation/AutoLoop.kt`：主循环与任务分发。
- `automation/QuizSolver.kt`：快照 → AI Prompt → 填答案 → 提交。
- `driver/PageLib.kt` + `assets/js/player.js` + `assets/js/auto.js`：页面侧能力（player.js 与 Windows 端逐字节一致；auto.js 提供可信点击/按文本点按钮）。

覆盖度对照：

| 能力 | Windows 端 | Android 1.1.0 |
|---|---|---|
| 必修任务目录 | `loadInventory` + `flattenTaskTree` | 同接口、同规则（Kotlin 移植） |
| 打开任务 | `playerUrlFor` + `gotoLeaf` | `Inventory.playerUrl` + `driver.open`（hash 路由不空等 onPageFinished） |
| 视频播放监护 | `watchMedia` 0.5s 轮询 + 末尾随机 1-4s 快进 + 卡住续播 | 0.9s 轮询 `mediaCmd` + `seekNearEnd(1-4s)` + 停滞 8 次续播 |
| 阅读驻留 | `dwellReading` | 5s 步进 + 滚动，默认 120s |
| 词汇卡 | `traverseVocabulary` | 点「下一个/继续」，连续 2 次点不到即结束 |
| 练习 | AI `solveWithAI` → `applyAnswers` → `submitCurrent` | `Provider.solve` → 选项点坐标 + `fillBlank` → 按文本点提交并处理确认弹窗 |
| 手动接管 | `needs-answer` + `quiz/answer` + `quiz/skip` | 同语义：`PendingQuiz` + 15 分钟等待，UI 提交 JSON 或跳过 |
| 进度刷新 | `refreshTaskProgress`（单叶 course_progress） | `Inventory.leafComplete`（同接口） |
| 出错跳过 | 有 | 有（每项失败即跳过并记录日志） |
| 词汇学练 | 移动端 `user_module/answer/submit` 接口 | 未实现 → 按「手机端题」跳过并记日志 |
| 刷课时 / 关机 | 有 | 未实现 |

### 验收

1. `gradle :app:assembleDebug` 通过，产物 `app-debug.apk`（14.37 MB，versionName 1.1.0 / versionCode 2）。
2. `gradle :app:testDebugUnitTest` 通过（`CourseParserTest` 4/4）。
3. 仍未在真机运行验证：本机无设备、无模拟器镜像。

### 已知限制

- `x-annotator-auth-token` 依赖 `WebViewClient.shouldInterceptRequest` 从学习页请求头捕获；若某些机型/内核不回传该头，自动学习会提示「未拿到学习页会话信息」，需真机确认后补兜底（例如页面内读取 axios 默认头）。
- 练习页的题型覆盖：单选/多选（按字母）、填空、下拉中的「有 id 的选项组」；排序（sequence）与无 id 的下拉组会记为 skipped，需走手动接管。
- 未做前台服务，自动学习期间需保持 App 在前台或系统未回收进程。

## Android 客户端 1.0.0 — 2026-12-23

**主题**：第二阶段 MVP（`Android/`）——原生壳 + 配置同步 + 手动 WebView 接管，Driver/Provider 与 Windows 端同构，为后续替换为 UiAutomator2 / Mobilewright 留出接口。

### 架构（`Android/` 目录）

```
Android/
├── settings.gradle.kts          阿里云 Maven 镜像（本机 dl.google.com 不可达）
├── build.gradle.kts             AGP 8.7.3 / Kotlin 2.0.21 / compose plugin
├── app/build.gradle.kts         compileSdk 34 · buildTools 34.0.0 · minSdk 26
└── app/src/main/java/com/ucampus/companion/
    ├── CompanionApp.kt          Application 入口（Debug 下开 WebView 远程调试）
    ├── Container.kt             依赖装配 + uiState（state/logs/url 合并）
    ├── MainActivity.kt          单 Activity + Compose
    ├── core/                    与 UI/驱动无关的业务层
    │   ├── Models.kt            CourseItem / LogEntry / AiConfig / CompanionState
    │   ├── CourseParser.kt      课程列表纯解析（可 JVM 单测）
    │   ├── ConfigStore.kt       ai.json 等价配置（SharedPreferences，兼容 base_url 别名）
    │   ├── AnswerProvider.kt    AnswerProvider 接口 + OpenAI 兼容实现
    │   └── LogBus.kt            环形日志（StateFlow）
    ├── driver/
    │   ├── AutomationDriver.kt  驱动抽象（open/evaluate/currentUrl/fetch）
    │   └── WebViewDriver.kt     WebView 实现：evaluateJavascript + JS 桥回传 fetch 结果
    ├── automation/CompanionService.kt   状态机：登录检测 / 课程拉取 / 手动接管
    └── ui/                      Compose 界面（总览 / 学习 / 日志 / 设置）
```

### 与 Windows 端对照

| 项目 | Windows 客户端 1.0.0 | Android 客户端 1.0.0 |
|---|---|---|
| 运行形态 | Electron 主进程 + Node sidecar | 单 Activity + Canvas WebView（无独立后台进程） |
| UI | 原生 HTML/CSS + SSE | Jetpack Compose（4 个 Tab） |
| 自动化载体 | 专用 Edge + CDP | App 内 WebView（evaluateJavascript） |
| Driver 抽象 | `CdpAutomationDriver` | `WebViewDriver`（同签名 open/evaluate/fetch） |
| 页面取数 | `pageFetch`（页面内 fetch + credentials） | `driver.fetch`（页面内 fetch + AndroidBridge 回调） |
| 登录态识别 | jwt Cookie + localStorage 兜底 | 直接 fetch → localStorage jwt → CookieManager jwt 三级兜底 |
| AI 答题 | `OpenAICompatibleProvider`（/chat/completions） | 同名同请求体（不发送 response_format 以兼容第三方） |
| 配置格式 | `data/ai.json` | `SharedPreferences` 存同结构 JSON，支持导入/导出互通 |
| 任务范围 | 自动播放/答题/词汇学练/刷课时/关机 | 本版仅登录 + 课程进度 + 手动接管作答（自动学习待接入） |

### 验收结果

1. `gradle :app:assembleDebug` 通过，产物 `app/build/outputs/apk/debug/app-debug.apk`（14.28 MB）。
2. `gradle :app:testDebugUnitTest` 通过：`CourseParserTest` 4/4（教学班去重、archived 跳过、id 回退顺序、空列表），无需设备。
3. 业务层与 UI 解耦：`core/`、`driver/`、`automation/` 均不引用 Compose，`CompanionService` 只依赖 `AutomationDriver` + `AnswerProvider`。

### 已知限制 / 后续

- 本机未连接真机、无模拟器（SDK 里没有 emulator 与 system-images），因此只做了编译与 JVM 单测验证，运行时行为需装到手机上确认。
- 自动播放、自动答题、词汇学练、刷课时未实现：WebViewDriver 已提供 `evaluate`/`fetch`，后续按 Windows 端 `runAutoLoop` 规则逐项接入，业务层无需改。
- 长时任务存活（前台服务 + 通知）尚未启用，当前依赖 Activity 前台运行。
- `compileSdk` 固定 34：本机只有 platform 34，且 `dl.google.com` 不可达，无法自动下载 35；依赖因此选 Compose BOM 2024.06.00（1.6.8）。

## Windows 客户端 1.0.0 — 2026-12-23

**主题**：独立 DSH Windows 端产品化 MVP（第一阶段）——Electron 客户端 + Node sidecar 自动化服务，核心逻辑脱离 UI 与 DSH 对话。

### 架构（`Windows/` 目录）

```
Windows/
├── electron/
│   ├── main.mjs            # 窗口生命周期、sidecar 进程托管（ELECTRON_RUN_AS_NODE）、IPC
│   └── preload.cjs         # contextBridge 最小暴露（sidecar 端口）
├── sidecar/                # 独立 Node 自动化服务（与 UI 解耦，可单独运行）
│   ├── server.mjs          # 本地 HTTP：GET /health、GET /api/state、POST /api/action、GET /api/events(SSE)
│   ├── service.mjs         # 核心服务（companion.js 移植）：登录→课程→任务队列→播放/答题→提交→记录
│   ├── provider.mjs        # AnswerProvider 层：OpenAICompatibleProvider / ManualProvider
│   ├── driver/
│   │   └── cdp-driver.mjs  # AutomationDriver 实现：封装 core/* CDP 自动化模块
│   └── core/               # 从 unipus-study-companion/lib 平移的纯 Node 模块
│       (cdp/browser/app/player/ai/quiz-types/mouse/stt/util/power + pages/player.js + launch-edge.ps1)
├── src/                    # 渲染进程 UI（无构建步骤，原生 HTML/JS/CSS）
│   ├── index.html / app.js / styles.css / lang-zh.mjs
└── tests/unit.mjs          # 验收测试（FakeDriver 全闭环）
```

### 与 DSH 插件架构的对照

| 项目 | DSH 插件（unipus-study-companion 2.23.0） | Windows 客户端 1.0.0 |
|---|---|---|
| 运行形态 | cordis 插件，寄宿 DSH NEXT | 独立 Electron 进程 + Node sidecar 子进程 |
| UI | DSH 面板（client.js 注入 webview） | 原生窗口：总览/任务队列、日志、设置 |
| AI 答题 | OpenAI 兼容 API + DSH 会话兜底（sessionController.prompt） | 独立 AnswerProvider（`provider.solve()`），AI 失败/未配置自动进入手动接管，无 DSH 依赖 |
| 自动化 | lib 模块直接调用 | 注入式 AutomationDriver（`CdpAutomationDriver`），Driver 可替换 |
| 业务状态机 | companion.js（与 DSH/更新检查耦合） | service.mjs（移除 sessionController/dsh-tool/update.mjs，保留自动学习/刷课时/关机/低分重做全部规则） |
| 任务规则 | 出错跳过、词汇学练移动端接口、0.5s 播放监护、拟人节奏、0 分误判防护 | 全量保留（同一套 core 模块 + 同一份 runAutoLoop 逻辑） |
| 通信 | DSH webServer + sessionId 绑定 | 本地 HTTP + SSE（`/api/events` 实时推送日志与状态） |
| 配置 | env / dataDir json / 面板 | 设置页 UI → `config/save`（ai.json / stt.json），Provider 热切换 |
| 验收测试 | 33 项 | 10 项（静态依赖检查 + FakeDriver 闭环 + Provider 路径 + 白名单 + 0 分防护） |

### 验收结果（按第一阶段标准）

1. **核心逻辑不依赖 UI**：`service.mjs` 静态检查无 electron/client.js/require 引用；服务在纯 Node 进程独立运行（冒烟：`/health`、`/api/state`、`login/check` 29ms、`config/save` Provider 热切换、SSE hello 全部通过）。
2. **不依赖 DSH 对话**：sessionController/dsh-tool/会话绑定全部移除；AI 答题走独立 Provider。
3. **Driver 可替换**：FakeDriver 注入同一 service 跑通完整闭环（登录→选课→视频播放→AI 作答→提交→词汇学练→记录）；CDP 驱动与 Fake 驱动互换不影响服务层。
4. **闭环功能**：登录（专用 Edge 窗口）→ 识别课程（必修目录）→ 播放（随机末尾 1-4s 快进 + 暂停恢复）/答题（AI Provider 或手动接管）/词汇学练（移动端接口）→ 提交 → 得分记录，任务队列实时展示进度/得分/低分标记。
5. **异常接管**：AI 失败或未配置时 quiz 暂停挂起（`needs-answer`），客户端显示题目快照 + 答案 JSON 输入，支持填入提交（`quiz/answer`）与跳过（`quiz/skip`），恢复后队列继续。

### 真实桌面验证修复（同日补丁，仍属 1.0.0）

| 问题 | 根因 | 修复 | 文档 |
|---|---|---|---|
| 工作区内 `npm start` 无窗口、无输出 | ESM 主进程入口在本机崩溃；以绝对路径启动时 `app.isPackaged` 误判导致 sidecar 路径找错；工作区被 IDE 监听时进程瞬时退出 | 主进程改 CJS + `"type":"commonjs"`；sidecar 路径改 `fs.existsSync` 探测；`start.cmd` 镜像到 `%LOCALAPPDATA%\UcampusApp` 后启动 | mistake.md #14 |
| `start.cmd` 输出乱码命令、`系统找不到文件 \node_modules\...` | 脚本为 UTF-8 中文 + LF 换行，cmd.exe 按 GBK 解码把行拆坏，`%DST%` 未赋值 | 脚本改纯 ASCII + CRLF，并增加 `%LOCALAPPDATA%`/`electron.exe` 存在性校验 | mistake.md #15 |
| 点「打开登录窗口」只弹出 Edge 默认新标签页，不跳 U校园 | Electron 31 内置 Node 20.18 无全局 `WebSocket`，`core/cdp.mjs` 直接 `new WebSocket()` 抛 `WebSocket is not defined`，导航从未执行 | `cdp.mjs` 内置最小 RFC6455 客户端（net/tls 握手、文本帧收发、分片重组、ping/pong），有全局实现时优先用原生 | mistake.md #16 |
| 保存 AI 密钥报 `Cannot set properties of null (setting 'hidden')`，误报为“与本地服务通信失败” | `app.js` 中 `shutdownCancel` 选择器写成 `#shutdown-cancel`（实际 id 为 `#btn-shutdown-cancel`），`renderHours()` 抛错并阻断 `renderLogs()`/`renderCfgStatus()`；`action()` 又把渲染异常包在同一 `try` 里 | 修正 id；`action()` 的 `try` 只包网络请求，`applyState()` 移出 | mistake.md #17 |

验证：用 Electron 的 Node 20 直连真实 Edge（159.0.4402.72）CDP，`Page.navigate` 到 `uai.unipus.cn/app/home` 后正确重定向到 `sso.unipus.cn/sso/login`；`npm test` 10 项全部通过。

### 已知限制

- Agent 沙箱内 Electron 无法完整启动（mistake.md #14），UI 层需在真实桌面运行 `start.cmd` 验证；`npm install` 后若 electron 二进制缺失按 mistake.md #14 附注手动安装。
- sidecar 运行时依赖宿主 Node 提供的 `fetch`（Node 18+）；WebSocket 已内置，不再要求 Node 22。
- 打包（electron-builder NSIS）配置已就绪但未出安装包；Android 端（第二阶段）待启动。


## 2.23.0 — 2026-12-23

**主题**：修复自动更新检查的触发可靠性：失败短重试 + 面板手动检查入口。

### 问题

- 检查失败（国内网络访问 `api.github.com` 受限、超时、GitHub 速率限制）后 `checkedAt` 被写入，**6 小时 TTL 内 `/state` 轮询全部被缓存挡住**，用户长时间收不到任何更新提示。
- `update/check` action 已存在但面板没有按钮，首次检查失败后用户无法手动重试（只能重启插件）。

### 修复

- **失败短重试**（`lib/companion.js` + `lib/update.mjs`）：`maybeCheckUpdate` 的缓存 TTL 改为动态——成功结果缓存 6 小时（`UPDATE_CHECK_TTL_MS`），失败只缓存 10 分钟（新增 `UPDATE_RETRY_MS`），之后每次打开面板自动重试；检查失败不影响任何学习功能。
- **失败结果保留策略**：重查失败时保留上一次成功检查的 `available/latest`（网络抖动不清掉已知的新版本提示）；首次检查即失败则 `available=false` + `error` 记录。
- **面板手动入口**（`client.js`）：
  - 课程摘要操作行新增“检查更新”按钮（`request('update/check')`，auto/刷课时运行中也在白名单内可点）；
  - 检查失败且无已知新版本时，面板显示失败提示条 + 重试按钮；
  - 新增文案：`updateCheckNow`、`updateChecking`、`updateCheckFailed`（中英文）。

### 与 2.22.0 的对照

| 项目 | 2.22.0 | 2.23.0 |
|---|---|---|
| 检查触发 | 启动 + `/state`（6h TTL）+ 手动 action（无 UI 入口） | 启动 + `/state`（成功 6h / 失败 10min TTL）+ 面板“检查更新”按钮 |
| 失败处理 | 失败结果缓存 6 小时，期间无提示且无法重试 | 失败 10 分钟后自动重试；面板显示失败提示 + 手动重试；保留上次成功结果 |
| 文案字典 | 270 键 | 273 键（新增 `updateCheckNow`、`updateChecking`、`updateCheckFailed`） |
| 测试 | 33 项 | 33 项（更新测试补充 update.mjs 导出、TTL 分支、手动入口断言） |
| 构建产物 | `dist/unipus-study-companion-2.22.0.zip` | `dist/unipus-study-companion-2.23.0.zip` |

### 文件变更

- 改写：`lib/update.mjs`（新增 `UPDATE_RETRY_MS`）、`lib/companion.js`（动态 TTL）、`client.js`（手动检查按钮、失败提示条、文案）
- 更新：`tests/unit.mjs`、插件 `README.md`、`package.json`（2.23.0）
- 记录：`doc/version.md`、`doc/mistake.md`（#13）

### 测试结果

- `node --check`（`lib/update.mjs`、`lib/companion.js`、`client.js`、`lib/player.mjs`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（33 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（273 键中英文一致）
- 触发链路验证（本地 mock Release 服务，14 项断言全部通过）：构造函数自动触发且仅 1 次请求；成功 TTL 挡住重复检查；force（update/check）立即重查；失败记录 error 且保留上次成功结果；失败后 10 分钟 TTL 到期自动重试；恢复成功后 error 清空并回到 6 小时长缓存；`DSH_UNIPUS_DISABLE_UPDATE_CHECK=1` 生效。
- 真实 GitHub API 验证：本地 `2.22.0` 与线上最新一致，`needsUpdate=false` 不误报。

## 2.22.0 — 2026-12-23

**主题**：修复“0 分需重做”误标与已通过任务被反复作答的死循环。

### 问题

- 实测平台数据（本课程 94 个必修练习中 90 个已完成）：pass/pass2=1 即平台已记录通过；对已通过任务的重复提交，平台会正常计 0 分；未计分题型（任务树 `scoreDetail` 全 0，如 discussion）的 0 分也不代表答错。
- 旧逻辑把任何 `score_avg < 60`（含 0 分）都标为“需重做”，并把这些已通过任务重新排进自动学习队列：作答 → 平台计 0 分 → 仍低于 60 → 下一轮再次作答，形成重复作答死循环。

### 修复

- **重做判定规则重写**：新增 `shouldRedoTask(task)`（`lib/player.mjs`）——仅当任务参与计分（`scoreDetail` 含非零权重，`flattenTaskTree` 新增 `graded` 字段）、平台记录分数 **大于 0** 且低于 60 时才标记 `needsRedo`。0 分（重复提交正常计分 / 未计分题型）与无分数不再触发“需重做”。
- **已通过任务不再重新作答**：
  - `pendingRequired()` 只保留 `!task.complete` 的任务；
  - `runAutoLoop` 打开任务前检查改为 `if (task.complete)` 直接记 done 并跳过（低分只追加 `autoRedoNeeded` 提示日志）；
  - `verifyTaskOutcome` 不再返回 `redo-needed` 状态（移除 `E_REDO_LOW_SCORE`），已通过任务一律返回 done；
  - 完成判定 `counts()` 不再把 `needsRedo` 挡在完成之外。
- **面板同步**：待完成列表只显示未完成任务（移除 `|| task.needsRedo`）、移除“需重做 · N”摘要徽章与任务行低分标签、移除 `redo-needed` 结果标签；`log.autoRedoNeeded` 文案改为“平台已记录通过，不重复作答”。

### 与 2.21.0 的对照

| 项目 | 2.21.0 | 2.22.0 |
|---|---|---|
| 重做判定 | `score < 60` 即需重做（0 分也触发） | `graded && 0 < score < 60`；0 分/未计分题型不触发 |
| 已通过任务队列 | `!complete \|\| needsRedo`，低分已通过任务每轮重新作答 | 仅 `!complete`，已通过任务永不重新作答 |
| 处理结果状态 | 低分返回 `redo-needed`（E_REDO_LOW_SCORE） | 已通过一律 `done`，低分仅日志提示 |
| 完成判定 | 全部完成且无“需重做”项 | 全部必修 pass/pass2=1 |
| 面板 | 待办含低分已通过任务 + 需重做徽章 | 待办仅未完成任务，无重做徽章 |
| 测试 | 32 项 | 33 项（新增 `shouldRedoTask` 规则与“已通过不重复作答”断言） |
| 构建产物 | `dist/unipus-study-companion-2.21.0.zip` | `dist/unipus-study-companion-2.22.0.zip` |

### 文件变更

- 改写：`lib/player.mjs`（`shouldRedoTask`、`flattenTaskTree` 增加 `graded`、两处 `needsRedo` 计算改用新规则）
- 改写：`lib/companion.js`（导入 `shouldRedoTask`；`pendingRequired`/`counts`/`runAutoLoop`/`verifyTaskOutcome` 移除重做排队与 `redo-needed` 状态）
- 改写：`client.js`（待办过滤、移除重做徽章/标签、文案调整）
- 更新：`tests/unit.mjs`、插件与根目录 `README.md`、`package.json`（2.22.0）
- 记录：`doc/version.md`、`doc/mistake.md`（#12）

### 测试结果

- `node --check`（`lib/player.mjs`、`lib/companion.js`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（33 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（270 键中英文一致）
- 规则验证：`shouldRedoTask` 对 0 分（重复提交正常计分）、`scoreDetail` 全 0（未计分）、无分数、非必修均返回 false；59.5 分且 `graded` 返回 true；任务树 `scoreDetail:[0]` 节点 `graded=false`。

## 2.21.0 — 2026-12-23

**主题**：新增插件版本自动检测与一键更新提示；按“拟人节奏、降低风控”调整点击/填写、视频快进、自动提交与词汇学练。

### 功能说明

- **版本自动检测与更新提醒**：新增 `lib/update.mjs`，查询 GitHub 最新 Release（`https://api.github.com/repos/Huzhenghua/U_Campus/releases/latest`）并与本地 `package.json` 版本做 semver 比较；启动、每次读取状态（6 小时缓存）和手动 `update/check` 时检查。发现新版本时，状态返回 `update` 信息，面板顶部显示更新横幅：“发现新版本 vX.Y.Z”，提供“点击更新”与“忽略此版本”。点击更新会下载最新 zip 到 `<dataDir>/updates/` 并在资源管理器定位（失败则打开 Release 页面），提示在 DSH 插件页用 zip 更新并重启。支持 `DSH_UNIPUS_UPDATE_URL` 覆盖检查地址、`DSH_UNIPUS_DISABLE_UPDATE_CHECK=1` 关闭检查、`DSH_UNIPUS_DISABLE_EXTERNAL_OPEN=1` 禁止打开外部窗口（调试用）。
- **拟人节奏**：新增 `humanPause(minMs = 1500, jitterMs = 1500)`，所有 `trustedClick` 人类点击（选项、下拉触发/选项、提交/确认、弹窗关闭、词汇卡片翻页、刷课时弹窗）点击前至少等待 1.5 秒 + 随机抖动；所有 `fillBlank` 填写前同样等待 ≥1.5 秒 + 抖动；`applyAnswers` 开始时增加 2–5 秒审题停顿；排序题每次移动前等待 ≥1.5 秒 + 抖动；点击/填写后的稳定等待改为随机 0.2–0.6 秒。
- **视频随机快进**：页面库版本 13 → 14，`seekNearEnd` 改为随机定位到视频最后 1–4 秒内的任意时间点（`duration - random(1, 4)`，短视频自动收缩上限）；`watchMedia` 播放后随机等待 1.2–2.8 秒再快进，并把目标范围上限由 3 改为 4；不支持 seek/`seekable` 不包含/时长 ≤1.5 秒仍回退倍速播放。
- **自动提交降风控**：`submitCurrent` 在点击提交前新增 `humanReviewPause`（1.8–4.4 秒停留 + 随机鼠标移动/滚轮），提交与确认点击均走拟人点击（≥1.5 秒 + 抖动）；提交后确认弹窗等待、确认后等待与最终结果等待全部改为随机区间（最终等待在 `waitMs` 基础上再叠加 0–2.5 秒）。
- **词汇学练降风控**：`completeVocabPractice` 增加可中断的拟人等待（`shouldStop`）：按词汇卡片词数模拟学习阅读时间（约 4–25 秒）、按练习题数模拟逐题作答时间（每题约 1.5–3.7 秒，整体 6–90 秒），提交前再等待 1.5–3.3 秒，提交后等待 1.2–3 秒再读进度；完成后与下一项间隔 2–4.5 秒；自动学习停止时可在提交前中断并返回 `stopped`。
- 新增文案：`updateAvailableTitle`、`updateAvailableBody`、`updateNow`、`updateDismiss`、`updateDownloading`、`log.updateAvailable/updateDownloaded/updateOpened`、`error.E_UPDATE_NONE/E_UPDATE_DOWNLOAD`。

### 与 2.20.0 的对照

| 项目 | 2.20.0 | 2.21.0 |
|---|---|---|
| 版本检测 | 无 | 自动检查 GitHub 最新 Release，面板横幅提醒 + “点击更新”下载/定位 zip，可忽略此版本 |
| 点击/填写节奏 | 选项/提交有人类鼠标轨迹，但填写无等待、点击间隔短 | 每次点击/填写前 ≥1.5 秒 + 随机抖动；审题停顿 2–5 秒 |
| 视频快进 | 固定 `duration - 3` 秒 | 随机落在最后 1–4 秒内，播放后随机延迟 1.2–2.8 秒再 seek |
| 自动提交 | 固定等待（1200/1500/6000ms） | 提交前审题/鼠标滚动停顿 1.8–4.4 秒，确认点击拟人化，各阶段等待随机化 |
| 词汇学练 | 获取内容/答案后立即提交（约 1 秒完成） | 模拟学习 4–25 秒 + 逐题作答 6–90 秒 + 提交前后随机停顿，完成后间隔 2–4.5 秒 |
| 页面库版本 | 13 | 14 |
| 文案字典 | 260 键 | 270 键（新增 5 个更新 UI 文案、3 个更新日志、2 个更新错误） |
| 测试 | 30 项 | 32 项（新增更新检测/更新流程与拟人节奏测试） |
| 构建产物 | `dist/unipus-study-companion-2.20.0.zip` | `dist/unipus-study-companion-2.21.0.zip` |

### 文件变更

- 新增：`lib/update.mjs`（版本读取/比较、Release 解析、拉取与下载、打开文件夹/浏览器）
- 改写：`lib/player.mjs`（`humanPause`、`trustedClick`/`fillBlank`/排序/词汇卡片/弹窗/刷课时拟人节奏、`humanReviewPause` 与提交随机等待、视频随机 seek 延迟、`completeVocabPractice` 拟人等待与可中断）
- 改写：`lib/companion.js`（更新状态与动作 `update/check`、`update/open`、`update/dismiss`；状态视图与 `/state` 触发检查；词汇学练传入 `shouldStop` 并在完成后间隔）
- 改写：`lib/pages/player.js`（`seekNearEnd` 随机 1–4 秒；版本 14）
- 改写：`client.js`（更新横幅/按钮/忽略、更新待检查时轮询、新文案与样式）
- 更新：`tests/unit.mjs`、`README.md`、根目录 `README.md`、`package.json`（2.21.0）
- 记录：`doc/version.md`、`doc/mistake.md`（#11）

### 测试结果

- `node --check`（`lib/player.mjs`、`lib/companion.js`、`lib/update.mjs`、`lib/pages/player.js`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（32 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（270 键中英文一致）
- 更新流程验证：本地 mock Release 服务返回 `v9.9.9`，`view().update` 正确显示 `available:true`、`latest:"9.9.9"`，`openUpdate()` 下载 zip 到 `updates/` 并返回路径，`dismissUpdate()` 后不再提示；真实 GitHub API 返回当前最新 `v2.20.0`，与本地版本一致不误报。
- 拟人节奏验证：`humanPause(1500, 1500)` 实测等待约 1.55 秒；`DSH_UNIPUS_FAST=1` 时立即返回。
- 视频快进验证：在模拟 `<video>` 上连续 30 次调用 `seekNearEnd(4)`，目标偏移全部落在 `[1.137, 3.703]` 秒（30 个不同值）；3 秒短视频目标落在 0.51–1.95 秒。

## 2.20.0 — 2026-12-23

**主题**：合并 Sunday-zr 2.14.0 的三处修复（Vocabulary 补点、Reading in detail 180 秒、拖动排序走 React fiber `onSortEnd`），修复“题目做不了”的问题。

### 修复

- **Reading in detail 驻留 30 秒 → 180 秒**：`rich-text-read` 纯阅读页实测需约 3 分钟；30 秒时平台不会标记完成。`companion.js` 的 `pureReading` 分支改为 `180`。
- **拖动排序（sequence）拖拽无效**：react-sortable-hoc 列表对可信鼠标拖拽不敏感。新增页面库 `sequenceSortMove(oldIndex, newIndex)`：沿 `sequence-reply-view-item-text` 元素的 React fiber 链找到 `props.onSortEnd` 并调用 `onSortEnd({oldIndex,newIndex})`；`applySequenceAnswers` 先走 fiber，失败再回退原可信鼠标拖拽。页面库版本 12 → 13。
- **Vocabulary 完成后平台记录延迟**：`traverseVocabulary` 连续点“下一个”到 45/45 后会再补点一次（`ratio === lastRatio` 时返回 completed），但平台进度有 3–10 秒落库延迟，原 `verifyTaskOutcome` 只查一次会误判为 verify-needed。`companion.js` 的 vocabulary 分支在 verify 未完成后最多再轮询 10 次 × 2 秒（20 秒）。

### 文件变更

- 改写：`lib/companion.js`、`lib/player.mjs`、`lib/pages/player.js`、`tests/unit.mjs`
- 更新：`package.json`（2.20.0）、`README.md`、`unipus-study-companion/README.md`
- 新增：`dist/unipus-study-companion-2.20.0.zip`

### 测试结果

- `node --check`（lib/player.mjs、lib/companion.js、lib/pages/player.js）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过

## 2.19.0 — 2026-12-23

**主题**：支持电脑端被拦截、要求“请在手机APP中学习”的必修“词汇学练”（`vocabulary-learn-practice`）模块自动完成。

### 功能说明

- **纳入必修清单**：`flattenTaskTree` 不再排除 `vocabulary-learn-practice`，改为 `kind: 'vocab-practice'`、`likelyManual: false`；仅保留平台进度中 `strategies.required=true` 的正式必修项（实测本课程 48 个词汇学练中 32 个为必修，其余 16 个为选修自动忽略）。
- **移动端接口完成**：新增 `completeVocabPractice(active, task)`：
  - `GET /course/api/v3/content/{courseId}/{groupId}/default` 获取加密内容，`GET /course/api/v3/answer/{courseId}/{groupId}/default` 获取标准答案，使用 `AES-128-ECB`（key = `1a2b3c4d` + 响应 `k`）解密；解析 JSON 时保留 16 位以上数字 id 为字符串，避免 JS 精度丢失。
  - 按题型构造答案：学习卡片（`vocabulary`，含无 `replyType` 的同类项）、听音拼写（`word-dictation`，按选项字母池生成 `extra.records`）、单选（`singlechoice`，直接使用标准答案字母）。
  - 构造 `quesDatas`（包含全部题目，含学习卡片）、`isCompleted` 与 `thirdPartyJudges`（仅非 Study 题目，`category=0` 的学习卡片不纳入），`submitType` 按平台 `getSubmitType` 规则计算，`POST /course/api/v3/newExploration/submit` 提交，再用 `/api/mobile/user_module/{courseId}/{groupId}/progress/v2` 验收 `state=1`。
  - 实测：Unit 1 `iExplore 1-3`、`iExplore 1-4` 均返回 `score_avg=100`、`state=1`，平台进度 `pass/pass2` 变为 1/1。
- **自动学习流程**：`runAutoLoop` 在打开页面前拦截 `kind === 'vocab-practice'`，直接调用 `completeVocabPractice` 并验收进度，不再触发电脑端重定向；失败按既有规则记录错误并跳过。
- **避免误跳转**：选择课程时初始打开任务、刷课时随机任务都跳过 `vocab-practice`；手动“打开”该任务会提示改用“开始自动学习”。
- 新增文案：`autoPhaseVocabPractice`、`log.autoVocabPractice`、`error.E_VOCAB_PRACTICE_MOBILE/INPUT/CONTENT/ANSWER/SUBMIT/VERIFY`。

### 与 2.18.0 的对照

| 项目 | 2.18.0 | 2.19.0 |
|---|---|---|
| 词汇学练必修项 | 被 `flattenTaskTree` 排除，不显示不处理 | 纳入必修清单，`kind=vocab-practice`，自动完成 |
| 完成方式 | 无（电脑端点击会提示“请在手机APP中学习”并重定向） | 调用移动端 content/answer/submit 接口，使用平台标准答案提交并验收 |
| 初始页面/刷课时 | 可能选中词汇学练导致重定向 | 自动跳过 `vocab-practice` |
| 手动打开 | 触发 `E_TASK_REDIRECTED` | 明确提示“词汇学练没有电脑端页面，请点击开始自动学习” |
| 文案字典 | 252 键 | 260 键（新增 1 个阶段、1 个日志、6 个错误文案） |
| 测试 | 30 项 | 30 项（原“排除词汇学练”用例改为“纳入并构造移动端提交载荷”） |
| 构建产物 | `dist/unipus-study-companion-2.18.0.zip` | `dist/unipus-study-companion-2.19.0.zip` |

### 文件变更

- 改写：`lib/player.mjs`（`flattenTaskTree` 纳入 `vocab-practice`；新增 `decryptUnipusPayload`、`parseUnipusJson`、`buildVocabPracticePayload`、`completeVocabPractice`；`loadInventory` 记录 `courseVersion`；初始任务与刷课时排除 `vocab-practice`）
- 改写：`lib/companion.js`（导入并调用 `completeVocabPractice`；`runAutoLoop` 增加 `vocab-practice` 分支；`openTask` 增加手动打开提示）
- 改写：`client.js`（新增 `autoPhaseVocabPractice`、`log.autoVocabPractice` 及 6 个 `E_VOCAB_PRACTICE_*` 中英文文案与阶段展示）
- 更新：`tests/unit.mjs`（新增词汇学练纳入、AES 解密、id 保留、提交载荷构造与模块接线检查）、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#10）

### 测试结果

- `node --check`（`lib/player.mjs`、`lib/companion.js`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（30 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（260 键中英文一致）
- 实机验证：`completeVocabPractice` 对未完成必修词汇学练 `7fa1eac7c00c0fd` 返回 `{ok:true, score:100, scorePct:1}`，刷新进度 `pass=1/pass2=1/complete=true`；此前 `7fa174b850054bd` 同样由 0 分变为 100 分。

## 2.18.0 — 2026-12-23

**主题**：支持段落匹配、单词-释义排序匹配（`sequence`）、词汇卡片页（`vocabulary`），并将纯阅读页（`rich-text-read`）改为约 30 秒驻留。

### 功能说明

- **段落匹配**：题型识别新增 `paragraph-match`（下拉选项为 `Para. 1…` 或题干要求定位段落），专属提示词要求圈出关键词/同义改写、逐段定位并注意段落可重复使用，输出段落选项字母。
- **配对/排序匹配（`sequence`）**：
  - 页面库新增 `getSequence()` / `sequenceState()` / `sequenceDragTargets()`，提取单词列表（`seq-1`…）与释义 A–G 及当前顺序。
  - 快照新增 `sequence` 字段；`publicQuizSnapshot`、DSH 提示词与外部 AI payload 均包含配对题数据，题型新增 `matching` 专属提示词。
  - `applyAnswers` 新增 `applySequenceAnswers`：把 AI 返回的单词→释义字母映射转换为目标顺序，使用可信鼠标拖拽逐项调整释义行顺序，并在拖拽后校验最终顺序；`submitCurrent` 允许仅包含 `sequence` 的页面提交。
  - 实测：Unit 6 Exercise 2 成功提取 7 个单词与 A–G 释义，交换前两项后顺序正确变为 `B,A,C,D,E,F,G`，再恢复为 `A,B,C,D,E,F,G`。
- **词汇卡片页（`vocabulary`）**：`flattenTaskTree` 不再把 `vocabulary`/`Vocabulary` 标为人工任务，`kind` 为 `vocabulary`；`classifySnapshot` 返回 `vocabulary`；新增 `traverseVocabulary()` 自动点击 `.action.next` 浏览全部卡片，直到 `ratio` 不再变化或按钮禁用，然后验收平台进度。实测 Unit 6 Reading Vocabulary 47 张卡片自动浏览后平台进度标记完成。
- **纯阅读页（`rich-text-read`）**：不再被当作 `manual` 或 `reading-audio`，`kind` 为 `reading`、`classifySnapshot` 返回 `reading`；自动学习驻留 30 秒（未显式配置 `studySeconds` 时）后验收进度。
- 新增日志/错误文案：`log.autoVocabulary`、`error.E_VOCAB_STALLED`。

### 与 2.17.0 的对照

| 项目 | 2.17.0 | 2.18.0 |
|---|---|---|
| 段落匹配 | 仅通用下拉提示 | 新增 `paragraph-match` 专属提示词 |
| 单词-释义配对 | 不支持（`sequence` 页面无法作答） | 提取 `sequence`、AI 输出单词→释义字母、拖拽重排后提交 |
| 词汇卡片页 | 按人工任务跳过 | 自动浏览全部卡片并验收 |
| 纯阅读页 | 误判为 `manual` / `reading-audio` | 识别为 `reading`，驻留约 30 秒 |
| 页面库版本 | `version = 11` | 升为 `12`（新增 `sequenceState/sequenceDragTargets`、`richText/vocabulary` 快照字段） |
| 文案字典 | 250 键 | 252 键（新增 `log.autoVocabulary`、`error.E_VOCAB_STALLED`） |
| 测试 | 29 项 | 30 项（新增段落匹配/排序匹配/词汇/纯阅读检查） |
| 构建产物 | `dist/unipus-study-companion-2.17.0.zip` | `dist/unipus-study-companion-2.18.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（版本 12；`getSequence/sequenceState/sequenceDragTargets`；快照新增 `sequence/richText/vocabulary`）
- 改写：`lib/player.mjs`（`kind`/`likelyManual` 支持阅读与词汇页；`applySequenceAnswers`/`dragBetween`；`traverseVocabulary`；`publicQuizSnapshot` 增加 `sequence`；`classifySnapshot` 支持新页面类型）
- 改写：`lib/companion.js`（导入 `traverseVocabulary`；新增 `vocabulary` 分支；`rich-text-read` 30 秒驻留；`autoVocabulary` 日志）
- 改写：`lib/quiz-types.mjs`（新增 `paragraph-match`、`matching` 分类与专属规则）
- 改写：`lib/dsh-tool.mjs`（提示词与工具说明加入配对题 `seq-*`）
- 改写：`lib/ai.mjs`（payload 加入 `sequence` 与 `matching` items；system prompt 加入配对规则）
- 改写：`client.js`（新增 `log.autoVocabulary`、`error.E_VOCAB_STALLED` 中英文文案）
- 更新：`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node --check`（`lib/pages/player.js`、`lib/player.mjs`、`lib/companion.js`、`lib/quiz-types.mjs`、`lib/dsh-tool.mjs`、`lib/ai.mjs`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（30 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（252 键中英文一致）
- 实机验证：`sequence` 页面提取与拖拽重排通过；`vocabulary` 页面 47 张卡片自动浏览后平台标记完成。

## 2.17.0 — 2026-12-23

**主题**：为向 AI 提问的每个题型设计专属提示词，提高答题正确率。

### 功能说明

- 新增共享题型识别模块 `lib/quiz-types.mjs`：根据 `base/tab`、题目要求 `directions`、题干与选项/填空结构、词库、材料、听力转写等自动识别题型，并输出中英文专属作答要求。
- 覆盖题型与专属策略：
  - 内嵌下拉选择（Collocations）：判断词性、搭配和语义，只输出选项字母。
  - 选词填空：必须从词库选词，按语法变形、注意固定搭配且不重复用词。
  - 摘要/句子填空：结合上下文、语法与搭配，只填当前 `[blank#N]` 对应的缺失词/短语。
  - 普通填空：根据题干、上下文、语法和搭配填写，保持时态/单复数/大小写。
  - 简答题/改写：严格按题目要求，改写保持原意，输出完整句子，不加题号/解释/多版本。
  - 翻译：保持时态、语态、主谓一致与文化/专业表达，输出完整自然译文。
  - 单项选择 / 多项选择：逐项排除与核对，多选输出逗号分隔的完整字母集合。
  - 判断题：逐点核对材料，注意绝对化词、否定、因果和范围，选择对应 True/False 的选项字母。
  - 阅读理解：定位题干/选项关键词与原文证据，警惕偷换概念、范围扩大、无中生有和因果倒置。
  - 听力题：以 `[听力转写]` 为主要依据，预测考点并定位同义替换与干扰项。
  - 词汇题：结合词义、词性、搭配、构词法和上下文作答。
- DSH 对话提示词 `formatQuizPrompt` 新增“本题题型”和“[题型专属要求]”段落；外部 AI 求解器 `buildSolverMessages` 的 system prompt 按当前页面题型只加入对应规则，并在 payload 中附带 `questionTypes/questionTypeLabels`。
- `pending` 增加 `tab` 字段，便于结合 `base/tab` 识别题型。

### 与 2.16.0 的对照

| 项目 | 2.16.0 | 2.17.0 |
|---|---|---|
| 题型提示词 | 通用提示 + 少量条件提示（选词填空/简答） | 按题型识别结果生成专属提示词（12 类题型策略） |
| 题型识别 | 无独立分类 | `lib/quiz-types.mjs` 统一识别并输出中英文规则 |
| DSH 提示词 | 通用作答说明 | 增加“本题题型”和“[题型专属要求]”段落 |
| 外部 AI 提示词 | 单一通用 system 规则 | 通用规则 + 当前页面题型专属规则，payload 附带题型字段 |
| 测试 | 28 项 | 29 项（新增各题型分类与专属提示词检查） |
| 构建产物 | `dist/unipus-study-companion-2.16.0.zip` | `dist/unipus-study-companion-2.17.0.zip` |

### 文件变更

- 新增：`lib/quiz-types.mjs`（题型分类、中文/英文专属作答规则）
- 改写：`lib/dsh-tool.mjs`（DSH 提示词注入题型与专属要求）
- 改写：`lib/ai.mjs`（外部 AI system prompt 注入题型专属规则与 payload 字段）
- 改写：`lib/companion.js`（`pending` 增加 `tab` 字段）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#9）

### 测试结果

- `node --check`（`lib/quiz-types.mjs`、`lib/dsh-tool.mjs`、`lib/ai.mjs`、`lib/companion.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（29 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（250 键中英文一致）

## 2.16.0 — 2026-12-23

**主题**：新增“刷课时”模式：随机进入必修页面、自动模拟操作躲避长时间未操作限制，支持随时停止、定时停止，以及关闭后 1 分钟内关机（可取消）。

### 功能说明

- 面板新增“刷课时”卡片：
  - 点击“开始刷课时”后从当前课程的必修页面中随机选择一个进入（优先阅读/视频页，避免练习页）。
  - 每 20–40 秒随机模拟鼠标移动、滚轮滚动、Shift 按键事件；页面库新增 `idlePrompt()` 检测“长时间未操作/继续学习”等提示并自动点击继续；若媒体暂停则按 1x 恢复播放；学习页面被跳转时自动重新打开原刷课时页面。
  - 可随时点击“停止刷课时”，也可填写分钟数定时关闭（留空为不定时，范围 1–1440 分钟）。
  - 可选勾选“关闭后 1 分钟内关机（可取消）”：刷课时结束（手动停止、定时结束或关闭学习窗口）时调用 `lib/power.mjs` 执行 `shutdown /s /t 60`，面板显示倒计时并可点击“取消关机”执行 `shutdown /a`；取消失败会报错并提示手动取消。重新开始刷课时会自动取消尚未执行的关机倒计时。
  - 刷课时运行期间会阻止自动学习/打开任务等操作；自动学习运行期间也会阻止开始刷课时，避免互相抢占学习窗口。

### 与 2.15.0 的对照

| 项目 | 2.15.0 | 2.16.0 |
|---|---|---|
| 学习模式 | 仅自动完成必修 | 新增独立“刷课时”模式，可与自动学习互斥运行 |
| 页面选择 | 按队列顺序处理未完成必修 | 从必修页面随机选择（优先阅读/视频页） |
| 防长时间未操作 | 无 | 随机模拟鼠标/滚轮/按键，自动关闭未操作提示，恢复暂停媒体，页面被跳转自动恢复 |
| 停止方式 | 仅手动停止/整轮结束 | 随时手动停止 + 分钟数定时关闭 |
| 关机选项 | 无 | 关闭后 60 秒关机，面板倒计时，可取消（`shutdown /a`） |
| 页面库版本 | `version = 10` | 升为 `11`（新增 `idlePrompt()` 与快照 `idlePrompt` 字段） |
| 文案字典 | 212 键 | 250 键（新增刷课时、关机与日志/错误文案，中英文一致） |
| 测试 | 26 项 | 28 项（新增刷课时随机选页/模拟活动、60 秒关机与取消检查） |
| 构建产物 | `dist/unipus-study-companion-2.15.0.zip` | `dist/unipus-study-companion-2.16.0.zip` |

### 文件变更

- 新增：`lib/power.mjs`（系统关机/取消关机命令封装，`SHUTDOWN_DELAY_SECONDS = 60`，支持 `DSH_UNIPUS_DISABLE_SHUTDOWN=1` 测试禁用）
- 改写：`lib/pages/player.js`（页面库版本 11，新增 `idlePrompt()`、快照 `idlePrompt/idlePromptText`）
- 改写：`lib/player.mjs`（新增 `pickRandomHoursTask`、`hoursActivityPulse`）
- 改写：`lib/companion.js`（刷课时状态机、定时器、活动循环、页面跳转恢复、关机安排/取消、互斥控制）
- 改写：`client.js`（刷课时卡片、分钟输入、关机勾选、倒计时/取消按钮、新增中英文文案与样式）
- 更新：`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node --check`（`lib/pages/player.js`、`lib/player.mjs`、`lib/companion.js`、`lib/power.mjs`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（28 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（250 键中英文一致）
- 关机测试通过 `DSH_UNIPUS_DISABLE_SHUTDOWN=1` 禁用真实关机，仅校验命令参数为 `shutdown /s /t 60` 与取消参数 `/a`。

## 2.15.0 — 2026-12-23

**主题**：必修测试低于 60 分标记为“需重做”，每轮点击“开始自动学习”时自动重新填写并提交。

### 分数来源与判定

- 平台进度接口只返回 `pass/pass2/perm`，不含分数；分数通过 ucontent 移动端模块接口两步读取：
  1. `GET https://ucontent.unipus.cn/api/mobile/user_module/{instance}/{leafId}` → `data.state.version`；
  2. `GET .../{leafId}-{version}` → `data.state.__EXTEND_DATA__.__SUBMIT_INFO__.state.score_avg`（缺失时用 `record_grade.scorePct * 100`）。
- 注意 `instance` 含 `+`，拼接 URL 时不能 `encodeURIComponent`（否则服务端返回 `data not exist`）。
- 判定规则：必修 quiz 且已完成且分数 `< 60` → `needsRedo: true`；面板与自动学习队列都把这类任务视为待完成。
- 成绩缓存：`active.scoreCache` 缓存 5 分钟，`loadInventory` 仅补齐缺失/过期分数；`refreshTaskProgress` 打开任务前刷新单任务分数；提交后优先使用页面分数横幅并回写缓存。
- 每轮点击“开始自动学习”会重置 `autoSkipped`，因此低分项会再次进入队列重新作答；同一轮内重做后仍 `< 60` 会通过 `autoSkipped` 跳过，避免无限循环。

### 与 2.14.0 的对照

| 项目 | 2.14.0 | 2.15.0 |
|---|---|---|
| 分数读取 | 仅在提交后读取页面分数横幅用于展示 | 额外批量读取已完成必修练习的平台历史分数（并发 6，实测 90 题约 3.5s） |
| 低分处理 | 提交后不再处理 | 低于 60 分标记 `needsRedo`，面板显示“需重做”与得分标签，摘要显示“需重做 · N” |
| 待完成判定 | 未完成必修 | 未完成必修 + 已完成但 `needsRedo` 的必修 |
| 自动学习队列 | 只处理未完成项 | 每轮开始重新纳入低分项二次作答；同轮重做后仍低分跳过并记录日志 `autoRedoNeeded` |
| 完成判定 | 所有必修 `complete` | 所有必修 `complete` 且非 `needsRedo` |
| 文案字典 | 210 键 | 212 键（新增 `redoTag`、`log.autoRedoNeeded`，中英文一致） |
| 测试 | 25 项 | 26 项（新增低分重做检查） |
| 构建产物 | `dist/unipus-study-companion-2.14.0.zip` | `dist/unipus-study-companion-2.15.0.zip` |

### 实测数据（2026-12-23）

- 必修 130 项，quiz 94 项，已完成 quiz 90 项，其中 13 项 `< 60`（Unit1 5 项、Unit3 1 项、Unit5 5 项、Unit6 2 项），均正确标记 `needsRedo`。
- `loadInventory` 首轮取分耗时约 3473ms，缓存 90 条；单任务取分测试 5 个 id 约 636ms。

### 文件变更

- 改写：`lib/player.mjs`（`REDO_SCORE_THRESHOLD`、`fetchModuleScores`、`loadInventory`/`refreshTaskProgress` 分数与 `needsRedo`、`scoreCache`）
- 改写：`lib/companion.js`（`publicTask` 分数字段、`counts.requiredRedo`、`pendingRequired` 包含 `needsRedo`、`verifyTaskOutcome` 返回 `redo-needed`、每轮重置重做队列、`autoRedoNeeded` 日志）
- 改写：`client.js`（`redoTag`/`log.autoRedoNeeded` 文案、`ucp-tagRedo` 样式、待办包含低分项、摘要“需重做 · N”、任务/结果行低分标签）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#8）

### 测试结果

- `node --check`（`lib/player.mjs`、`lib/companion.js`、`client.js`）：通过
- `node unipus-study-companion/tests/unit.mjs`：通过（26 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（212 键中英文一致）

## 2.14.0 — 2026-12-22

**主题**：优化 DSH 中插件面板的视觉与交互层次。

### 与 2.13.0 的对照

| 项目 | 2.13.0 | 2.14.0 |
|---|---|---|
| 顶部插件栏 | 普通边框条 | 渐变高亮背景、图标底纹、状态圆点 chip、悬浮阴影反馈 |
| 必修进度卡 | 标题 + 剩余数量 + 普通进度条 | 增加完成百分比胶囊标签、渐变进度条、品牌色描边与浅渐变背景 |
| 自动学习卡片 | 纯文本状态 | 状态圆点（运行时脉冲动画）、状态条、结果行卡片化、说明左侧强调线 |
| 任务列表 | 普通行 | 单元标题带分隔线；任务行圆角卡片 + 悬浮高亮；题型标签弱化，单元/状态标签更清晰 |
| 日志区 | 无限高度 | 限高 156px 内部滚动，行间分隔，时间弱化 |
| 面板容器 | 常规内边距/滚动条 | 16px 圆角、分层背景、阴影、自定义滚动条，移动端自适应 |
| 文案字典 | 210 键 | 不变（210 键中英文一致），纯样式与结构增强 |

### 文件变更

- 改写：`client.js`（追加界面主题覆盖样式、进度百分比、自动学习状态点、题型标签类）
- 更新：`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node --check unipus-study-companion/client.js`：通过
- `node unipus-study-companion/tests/client-contract.mjs`：通过（210 键中英文一致）
- `node unipus-study-companion/tests/unit.mjs`：通过（25 项）

## 2.13.0 — 2026-12-22

**主题**：修复一直卡在“程序正在初始化，请耐心等待”。

### 根因

- 选择课程时 `enterTutorial` 打开的是无 hash 的播放器入口 URL；该 URL 在平台侧可能初始化失败并显示“程序正在初始化，请耐心等待 / ! undefined 我知道了”，页面一直不进入课程内容。
- 2.12.0 为避免做题注入时过早 reload 导致跳回 Unit 1，去掉了每次导航后的主动 reload；同时 `waitPlayerReady` 只判断 `isPlayer`（域名正确）和文本长度，会把“程序正在初始化”的页面误判为就绪，因此不再触发兜底 reload，表现为一直卡在初始化。

### 与 2.12.0 的对照

| 项目 | 2.12.0 | 2.13.0 |
|---|---|---|
| 初始化状态识别 | 不识别“程序正在初始化” | 快照新增 `initializing` 标志；`waitPlayerReady` 拒绝初始化中的快照 |
| 卡住恢复 | 初始化页被当成就绪，不重载 | 目标 hash 稳定后若仍 `initializing`，先 reload 目标 URL 再等待；仍失败抛 `E_PLAYER_INIT_STUCK` |
| 选择课程后的窗口 | 停在无 hash 的入口页，可能一直初始化 | 读取任务清单后直接打开第一个未完成必修任务（无未完成则第一个任务） |
| 页面库版本 | `version = 9` | 升为 `10` |
| 测试 | 24 项 | 25 项（新增初始化卡住检测与恢复检查） |
| 构建产物 | `dist/unipus-study-companion-2.12.0.zip` | `dist/unipus-study-companion-2.13.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（快照 `initializing`、页面库版本 10）
- 改写：`lib/player.mjs`（`waitPlayerReady` 过滤初始化页、`gotoLeaf` 初始化卡住时 reload 恢复、`enterTutorial` 打开首个未完成任务）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#7）

### 测试结果

- 真实复现：无 hash 入口页显示“程序正在初始化，请耐心等待 ! undefined 我知道了”；修复后 `gotoLeaf` 自动 reload 目标题页，hash 保持目标，识别 6 个填空，`initializing=false`
- `node unipus-study-companion/tests/unit.mjs`：通过（25 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 210，中英文一致）

## 2.12.0 — 2026-12-22

**主题**：定位并修复“做题注入/切到下一题时网页重定向到 Unit 1 第一个视频”的根因。

### 根因与证据

- 复现路径：打开 Unit 3 题库页 → 等待/关闭“我知道了” → 导航到 Unit 5 填空题；旧 `gotoLeaf` 在 `Page.navigate` 后仅等 900ms 就 `Page.reload`。
- 对照实验（同一账号、同一页面，各 2 次）：
  - `navigate` 后 900ms 立刻 reload：**2/2 被平台重置到 Unit 1 > Setting the scene**（`7add491b3002be3/7c489d3e90051ba/7c489d4c300ca2c/7c489d53b00ca2c`）；
  - `navigate` 后不 reload：**2/2 保持目标 Unit 5 页面**；
  - `navigate` 后等 3000ms 再 reload：**2/2 保持目标页面**。
- 结论：平台 SPA 在 hash 路由切换尚未完成时被强制 reload，会回退到课程默认首个视频（Unit 1 第一个视频）。做题注入时 `openLeafWithCdp` 会重新打开当前题页，同样触发这个竞态。

### 与 2.11.0 的对照

| 项目 | 2.11.0 | 2.12.0 |
|---|---|---|
| 导航等待 | `Page.navigate` 900ms 后立即 `Page.reload` | 先等 SPA 路由切换稳定（约 2.5s），再 `waitPlayerReady`；不主动 reload |
| reload 条件 | 每次导航都 reload | 仅在页面未就绪或 hash 不匹配、且路由已稳定后才 reload 兜底 |
| 同题重开（做题注入） | 同 URL + 立即 reload，触发重置 | 不 reload，直接复用当前题页/等待 SPA 切换 |
| 实测验证 | 复现 2/2 跳回 Unit 1 视频 | 修复后同场景 3/3 保持 Unit 5 目标页，`isPlayer=true`、识别 6 个填空 |
| 测试 | 23 项 | 24 项（新增 gotoLeaf 禁止 900ms 立即 reload 检查） |
| 构建产物 | `dist/unipus-study-companion-2.11.0.zip` | `dist/unipus-study-companion-2.12.0.zip` |

### 文件变更

- 改写：`lib/player.mjs`（`gotoLeaf` 路由等待与延迟兜底 reload）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#6）

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（24 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 210，中英文一致）
- 真实页面复现修复：同场景 3/3 通过

## 2.11.0 — 2026-12-22

**主题**：排查并修复会错误跳回 Unit 1 第一个视频的情况。

### 排查结果

- 检查当前课程全部 130 个必修任务的 path：均为 4 段合法 ID，无空段/重复段/异常字符。
- 实测 Unit 3/5/6 的阅读、视频、选词填空、翻译、单选、排序等代表任务路由：直接导航与 `navigate + reload` 后 hash 均保持目标路径，平台不会稳定重定向。
- 发现当前学习标签页实际停在 `Unit 1 > Setting the scene`（Unit 1 第一个视频）；说明平台在个别时机/路由竞争下会把深链重置到默认首个视频，而旧代码没有校验，会直接把该视频当作目标任务播放，导致反复回到第一个视频。

### 与 2.10.0 的对照

| 项目 | 2.10.0 | 2.11.0 |
|---|---|---|
| 导航后校验 | 不检查实际 hash，跳到哪就处理哪 | `openLeafWithCdp` 校验 `location.hash` 尾段是否等于 `task.path`；不匹配重试一次，仍不匹配抛 `E_TASK_REDIRECTED` 并跳过，不误播 |
| 重载前保护 | `Page.navigate` 900ms 后直接 reload | reload 前先检查 hash，被页面路由同步覆盖时重新导航到目标 URL |
| 播放中校验 | 不检查页面是否跳走 | `watchMedia` 每 500ms 比对 `mediaCmd.leafPath` 与 `expectedPath`，跳走立即返回 `task-redirected`，记录 `E_TASK_REDIRECTED` |
| 阅读中校验 | 不检查页面是否跳走 | `dwellReading` 每 500ms 比对 `leafPath`，跳走返回 `redirected` 并报错 |
| 已完成任务 | 直接打开并播放 | 打开前先 `refreshTaskProgress` 刷新单个任务，已完成则直接记完成并跳过，避免重播旧视频 |
| 弹窗按钮 | 只匹配“我知道了” | 扩展匹配“知道了 / 我明白了 / 明白 / Got it / I see” |
| 页面库版本 | `version = 7` | 升为 `9`（新增 `leafPath()` 并在 `mediaCmd` 返回） |
| 测试 | 22 项 | 23 项（新增错误跳转防护检查） |
| 构建产物 | `dist/unipus-study-companion-2.10.0.zip` | `dist/unipus-study-companion-2.11.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（`noticeButton()` 扩展、`leafPath()`、`mediaCmd` 返回 `leafPath`、页面库版本 9）
- 改写：`lib/player.mjs`（`gotoLeaf` reload 前 hash 校验、`openLeafWithCdp` 目标校验与重试、`watchMedia`/`dwellReading` 路径校验）
- 改写：`lib/companion.js`（打开任务前刷新单任务进度、`E_TASK_REDIRECTED` 处理）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#5）

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（23 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 210，中英文一致）
- `node --check`：页面库、player、companion 通过

## 2.10.0 — 2026-12-22

**主题**：视频播放优先快进到最后约 3 秒；无法快进时回退到倍速播放。

### 与 2.9.0 的对照

| 项目 | 2.9.0 | 2.10.0 |
|---|---|---|
| 视频播放策略 | 全程按配置倍速（默认 2x）播放 | 时长 > 4 秒且未接近结尾时，先把 `currentTime` 设为 `duration - 3`，再播放最后约 3 秒 |
| 快进失败回退 | 无 | `seekable` 不包含目标、设置 `currentTime` 抛错、时长未知或 ≤4 秒时，保持原有 `playbackRate` 倍速播放 |
| 弹窗与恢复 | 每 500ms 处理“我知道了”并恢复播放 | 保留，且快进后重置暂停计时与进度时间，避免误判卡住 |
| 页面库版本 | `version = 6` | 升为 `7`，新增 `mediaCmd('seekNearEnd', 3, idx)` |
| 测试 | 21 项 | 22 项（新增快进与倍速回退检查） |
| 构建产物 | `dist/unipus-study-companion-2.9.0.zip` | `dist/unipus-study-companion-2.10.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（`mediaCmd` 新增 `seekNearEnd` 动作、`seekable` 检查、页面库版本 7）
- 改写：`lib/player.mjs`（`watchMedia` 首次拿到有效时长后快进到 `duration - 3`，失败回退倍速）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（22 项）
- `node --check`：页面库与 player 通过

## 2.9.0 — 2026-12-22

**主题**：修复“我知道了”弹窗未关闭时直接进入 Unit 1 第一个视频导致反复播放/暂停循环的问题。

### 与 2.8.0 的对照

| 项目 | 2.8.0 | 2.9.0 |
|---|---|---|
| 页面加载弹窗 | `waitPlayerReady` 后立刻尝试关闭，弹窗稍晚出现时会漏掉 | 内容就绪后额外等待 1.2 秒，再最多 4 轮关闭“我知道了”；若快照仍显示弹窗再补关一次 |
| 播放中弹窗 | `watchMedia` 不检测弹窗，弹窗暂停视频后每 500ms 调 `play()`，形成反复播放/暂停 | 页面库 `mediaCmd` 每次返回当前可见的 `notice` 目标；`watchMedia` 每 500ms 检查到弹窗先点“我知道了”，再恢复播放；持续 15 秒无法关闭则返回 `notice-blocked` 并跳过 |
| 阅读/提交 | 阅读驻留与提交前不处理弹窗 | `dwellReading` 每 500ms 检查并关闭弹窗；`submitCurrent` 提交前若检测到弹窗先关闭 |
| 页面库版本 | `version = 5` | 升为 `6`，已打开标签页自动重新注入 |
| 测试 | 20 项 | 21 项（新增延迟弹窗处理检查） |
| 构建产物 | `dist/unipus-study-companion-2.8.0.zip` | `dist/unipus-study-companion-2.9.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（`mediaCmd` 返回 `notice`、页面库版本 6）
- 改写：`lib/player.mjs`（`gotoLeaf` 延迟弹窗重试、`watchMedia` 播放中关闭弹窗与 `notice-blocked`、`dwellReading`/`submitCurrent` 弹窗处理）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#4）

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（21 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 210，中英文一致）
- `node --check`：页面库与 player 通过

## 2.8.0 — 2026-12-22

**主题**：提交测试/作业后读取页面分数并显示（能显示就显示）。

### 与 2.7.0 的对照

| 项目 | 2.7.0 | 2.8.0 |
|---|---|---|
| 页面快照 | 只读取题干、选项、输入框与进度 | 新增 `result`：从 `.course-page-tip-score` / `.course-page-tip-time` 读取 `score`（如“提交平均分：100”）、`scoreText`、`submittedAtText`；兼容“得分/分数/成绩/Score”等文案 |
| 提交后等待 | 等待固定时间后取快照 | 若首次快照没取到分数，额外再等 1.5s 重试一次，尽量拿到分数横幅 |
| 任务结果 | `progress` 只有 `pass/pass2/duration` | `verifyTaskOutcome` 把页面分数写入 `progress.score`（优先页面分数，其次进度接口的 `score/score2`），并保留 `scoreText/submittedAtText` |
| 面板显示 | 本轮结果只显示任务名与状态标签 | 有分数时追加“得分 N”绿色标签，无分数不显示 |
| DSH 工具返回 | `pass/pass2` | 有分数时追加“，得分 N” |
| 页面库版本 | `version = 4` | 升为 `5`，已打开标签页会自动重新注入 |
| 测试 | 19 项 / 209 键 | 20 项 / 210 键（新增 `scoreTag` 与分数提取/透传检查） |
| 真实页面验证 | — | 在已提交的 Task 1 页面验证 `snapshot.result = { score: 100, scoreText: "提交平均分：100", submittedAtText: "11-10 15:57:52" }` |
| 构建产物 | `dist/unipus-study-companion-2.7.0.zip` | `dist/unipus-study-companion-2.8.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（`pageResult()`、快照 `result` 字段、页面库版本 5）
- 改写：`lib/player.mjs`（`submitCurrent` 分数横幅等待重试）
- 改写：`lib/companion.js`（`verifyTaskOutcome` 透传分数、`submittedScore`）
- 更新：`lib/dsh-tool.mjs`（工具消息返回得分）、`client.js`（`scoreTag` 与结果行显示）、`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（20 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 210，中英文一致）
- `node --check`：修改的页面库、player、companion、dsh-tool、client 均通过
- 真实页面：已提交练习页提取到分数 100 与提交时间 11-10 15:57:52

## 2.7.0 — 2026-12-22

**主题**：排除平台隐藏的“词汇学练”模块（`vocabulary-learn-practice`），使 Unit 1 等单元在面板中的完成状态与 U校园单元目录显示一致。

### 与 2.6.0 的对照

| 项目 | 2.6.0 | 2.7.0 |
|---|---|---|
| 必修清单 | 只要进度接口 `strategies.required=true` 就纳入，包含任务树中“词汇学练”下的 32 个 `vocabulary-learn-practice` 任务 | 在 `flattenTaskTree` 中排除 `base=vocabulary-learn-practice` 及祖先名为“词汇学练 / Vocabulary practice”的叶子 |
| Unit 1 显示 | 41 个必修，35 已完成、6 个“词汇学练”未完成（iExplore 1-3/1-4、2-1..2-4），面板显示 Unit 1 未完成 | 33 个必修，33 已完成、0 待完成，Unit 1 不再出现在待完成列表 |
| 原因说明 | 平台资源详情页不显示“词汇学练”，但后端 `requiredTask` 仍包含这些任务，导致插件按后端进度列出 6 个用户看不到的“未完成必修” | 以平台单元目录实际展示的必修内容为准，过滤独立隐藏模块 |
| 测试 | 18 项 | 19 项（新增隐藏词汇学练模块排除测试） |
| 构建产物 | `dist/unipus-study-companion-2.6.0.zip` | `dist/unipus-study-companion-2.7.0.zip` |

### 文件变更

- 改写：`lib/player.mjs`（`flattenTaskTree` 过滤 `vocabulary-learn-practice` / “词汇学练”）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#3）

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（19 项）
- 真实进度核验：Unit 1 必修由 41 变为 33，33 个全部已完成、待完成 0；其余单元同步排除隐藏词汇学练任务

## 2.6.0 — 2026-12-22

**主题**：修复面板显示全部必修内容而不是仅未完成必修项的问题；彻底移除已完成列表渲染，并加强完成状态兜底过滤。

### 与 2.5.0 的对照

| 项目 | 2.5.0 | 2.6.0 |
|---|---|---|
| 待完成列表 | `pending = required && !task.complete`；已完成项放在可展开的“已完成必修”折叠区 | `pending = required && !isTaskComplete(task)`，仅渲染未完成必修；已完成项不再出现在面板列表 |
| 完成判定 | 依赖 Host 序列化的 `complete` 字段 | 客户端增加兜底：`complete === true || pass > 0 || pass2 > 0`；Host `publicTask` 增加 `pass/pass2` 字段 |
| 已完成区 | 保留折叠区，展开后显示全部已完成必修 | 删除已完成折叠区与相关渲染/CSS，避免被误认为“显示全部必修” |
| 真实进度核验 | — | 真实课程进度：162 个必修，52 个已完成（`pass=1`），110 个未完成；当前代码应只展示 110 项 |
| 运行环境提示 | — | 检查到 DSH NEXT 进程自 2026-12-21 21:35 启动后未重启，Host/Client 仍加载旧插件代码；需完整重启 DSH NEXT 后新版本才生效 |
| 测试 | 17 项 | 18 项（新增面板仅显示未完成必修与移除已完成区检查） |
| 构建产物 | `dist/unipus-study-companion-2.5.0.zip` | `dist/unipus-study-companion-2.6.0.zip` |

### 文件变更

- 改写：`client.js`（`isTaskComplete` 兜底过滤、移除已完成折叠区及 `showDone` 状态）
- 改写：`lib/companion.js`（`publicTask` 输出 `pass/pass2`）
- 更新：`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`、`doc/mistake.md`（#2）

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（18 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 209，中英文一致）
- 真实进度接口核验：162 必修 / 52 已完成 / 110 待完成，`flattenTaskTree` 的 `complete` 判定与平台 `pass/pass2` 一致

## 2.5.0 — 2026-12-22

**主题**：针对摘要/图示填空（`fillblank-scoop`）、选词填空（`material-banked-cloze`）、简答/改写（`short_answer`）四类截图题型优化题目提取与 AI 提示；必修内容显示单元标签；核验四类必修任务点检测无误判。

### 与 2.4.0 的对照

| 项目 | 2.4.0 | 2.5.0 |
|---|---|---|
| 摘要/图示填空（`fillblank-scoop`） | 同段多个空共享同一题干（多个空替换为 `[blank]`），AI 难以区分目标空；正文混入“笔记确定取消删除”等界面文字 | 每个空在题干中标记目标位置 `[blank#N]`，其余空为 `[blank]`；清理笔记工具条、`.question-number`、`.option-wrapper`、`.placeholder`、`textarea` 等噪声；8 空摘要题与 8 空图示题均可逐空区分 |
| 选词填空（`material-banked-cloze`） | 词库未单独提取，正文中词库词重复出现；AI 需自行从重复文本中猜词库 | 新增 `wordBank` 提取（`complex/drift/eventual/lack/stable/transition/unique`），DSH 消息增加 `[词库]` 与“选词填空（注意变形）”说明，外部 AI payload 增加 `wordBank`；正文去除词库重复与已填内容 |
| 简答/改写（`short_answer`） | 题干末尾带 `[blank]`，未告知改写要求；`maxLength` 读取不到（1000 字上限在 `data-count`） | 题干直接取 `.question-inputbox-header`；从 `data-count="0/1000"` 读取 `maxLength=1000`；DSH 消息标明“简答题/改写（完整句子）”，要求直接给完整改写句、不加题号/解释；外部 AI 规则同步补充 |
| 题目要求/方向 | 未单独传递 | 快照新增 `directions`，DSH 消息新增 `[题目要求]`，外部 AI payload 新增 `directions` |
| 必修内容单元标签 | 仅待完成列表有单元分组标题 | 任务树展平生成 `unitNumber/unitLabel`（如 `Unit 1`）；待完成列表、已完成列表每项显示单元标签，当前任务、本轮结果与练习卡片标题也带单元；单元标题悬停显示完整名称 |
| 页面库版本 | `__DSH_UNIPUS__.version = 3` | 升为 `4`，重新注入可覆盖已打开标签页的旧页面库 |
| 测试 | 15 项 | 17 项（新增单元标签测试与四类题型提示/词库/定向空/字数上限测试） |
| 真实页面核验 | 下拉题验证 | 在真实页面核验四类必修点：均分类为 `quiz`（非手动/非错误），空白数分别为 8 / 7 / 6 / 8，词库 7 词、简答 `maxLength=1000`，`fillBlank` 均成功写入（测试值已清空恢复） |
| 构建产物 | `dist/unipus-study-companion-2.4.0.zip` | `dist/unipus-study-companion-2.5.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（定向空标记 `[blank#N]`、`getWordBank`、`directions`、textarea 题干与字数上限、正文清理、页面库版本 4）
- 改写：`lib/player.mjs`（`flattenTaskTree` 生成 `unitNumber/unitLabel`，快照公开 `wordBank/directions/blank.number`）
- 更新：`lib/dsh-tool.mjs`（选词填空/简答改写/翻译分类提示、`[词库]`、`[题目要求]`、单元行）、`lib/ai.mjs`（`wordBank/taskBase/directions`、简答/选词规则）、`lib/companion.js`（`publicTask`/结果/待作答单元信息、外部 AI 传 `base`）、`client.js`（单元标签样式与展示位置）、`tests/unit.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（17 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 209，中英文一致）
- `node --check`：`lib/pages/player.js`、`lib/player.mjs`、`lib/dsh-tool.mjs`、`lib/ai.mjs`、`lib/companion.js`、`client.js` 语法检查通过
- 真实页面：四类必修点均识别为 `quiz`，无检测报错；题干/词库/字数上限提取正确；`fillBlank` 对 4 类输入均生效，随后已把测试写入清空并重载确认

## 2.4.0 — 2026-12-22

**主题**：支持内嵌“点击选择”下拉选择题（`basic-scoop-content-dropdown`），修复此类题目 AI 无法识别与作答的问题。

### 与 2.3.0 的对照

| 项目 | 2.3.0 | 2.4.0 |
|---|---|---|
| 内嵌下拉题识别 | 只读取 `.option-wrap` 选项组与输入框；下拉题快照 `choices`/`blanks` 为空，被当成阅读/未知跳过 | 页面快照识别 `.scoop-select-wrapper` 下拉框：从隐藏测量区读取选项，提取题干（下拉位置标记为 `[select]`）、当前已选项，作为 `kind:"dropdown"` 的单选题加入 `choices` |
| 题型分类 | 下拉题无法判定为 quiz | 下拉题归入 `choices` 后分类为 `quiz`，可进入 DSH/外部 AI 答题闭环 |
| AI 题目消息 | 只说明选择题/填空题 | 题目消息标明“下拉选择/单选”，要求返回一个选项字母；外部 AI items 增加 `inputType:"inline-dropdown-single-choice"` |
| 答案填入 | `applyAnswers` 仅支持点击 `.option` 与填写输入框 | 新增下拉处理：可信点击触发器展开 Ant Design 下拉菜单，按选项字母/文本匹配并点击，回读 `.user-answer-text` 与 `selected` 状态验证；已选项匹配时跳过；支持重试与失败记录 |
| 页面库版本 | `__DSH_UNIPUS__.version = 2`（已打开的标签页不会刷新旧库） | 页面库版本升为 `3`，重新注入即可覆盖旧标签页中的页面库 |
| 面板文案 | 208 个字典键 | 新增 `quizDropdownHint`（下拉选择/dropdown），共 209 键；题目列表显示“下拉选择”标记 |
| 测试 | 13 项离线测试 | 15 项离线测试（新增下拉题快照/分类/元数据检查，以及 DSH 与外部 AI 题目消息格式检查） |
| 真实页面验证 | — | 在真实下拉题页面验证：识别 6 个下拉题及选项、分类为 `quiz`、可信点击展开并选择全部 6 项且状态校验通过（未提交） |
| 构建产物 | `dist/unipus-study-companion-2.3.0.zip` | `dist/unipus-study-companion-2.4.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（`getDropdownGroups`、`dropdownTriggerTarget`、`dropdownOptionTarget`、`dropdownState`，快照并入下拉选项，页面库版本 3）
- 改写：`lib/player.mjs`（`publicQuizSnapshot` 保留 `kind/current/selected`、`applyAnswers` 支持下拉展开/选择/校验）
- 更新：`lib/dsh-tool.mjs`（题目消息与工具说明支持下拉选择）、`lib/ai.mjs`（外部 AI items 标记下拉题）、`client.js`（`quizDropdownHint` 文案与下拉题标签）、`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（15 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 209，中英文一致）
- `node --check`：`lib/pages/player.js`、`lib/player.mjs`、`lib/dsh-tool.mjs`、`lib/ai.mjs`、`client.js` 语法检查通过
- 真实页面（Collocations 下拉题）：快照识别 6 题、`classifySnapshot` 返回 `quiz`、`applyAnswers` 填入 6 项全部 `ok:true`（未点击提交）

## 2.3.0 — 2026-12-22

**主题**：手机端题目自动跳过；视频暂停实时检测并恢复继续播放。

### 与 2.2.0 的对照

| 项目 | 2.2.0 | 2.3.0 |
|---|---|---|
| 手机端题目 | 页面若同时有控件会按 quiz 处理，可能尝试填入/提交 | 页面快照检测“手机端/移动端/扫码/二维码/U校园 APP”等提示与可见二维码；分类优先返回 `mobile`，自动跳过并记录 `mobile-skipped`，不点选/不提交 |
| 视频暂停检测 | 每 1 秒检查，暂停时调用 play；持续 25 秒判卡住 | 每 0.5 秒实时检查；检测到暂停立即置前页面并恢复播放（play 被拒时静音兜底重试）；首次恢复记录 `autoMediaResumed`；持续 20 秒才判卡住 |
| 结果/日志 | 手动题型跳过 | 新增 `mobile-skipped` 结果标签“需手机作答，已跳过”与 `autoMobileSkipped`、`autoMediaResumed` 日志及中英文文案 |
| 测试 | 12 项 | 13 项（新增手机端分类优先、页面检测与 0.5 秒轮询/恢复回调检查） |
| 构建产物 | `dist/unipus-study-companion-2.2.0.zip` | `dist/unipus-study-companion-2.3.0.zip` |

### 文件变更

- 改写：`lib/pages/player.js`（页面 `mobileOnly`/`mobileHints`/`qrVisible` 检测、`play` 静音兜底）、`lib/player.mjs`（`classifySnapshot` 优先返回 `mobile`、`watchMedia` 0.5 秒轮询与 `onResume`）、`lib/companion.js`（`mobile-skipped` 跳过与日志、`autoMediaResumed`）
- 更新：`client.js`、`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（13 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 208，中英文一致）
- `node --check`：`lib/player.mjs`、`lib/pages/player.js`、`lib/companion.js`、`client.js` 语法检查通过

## 2.2.0 — 2026-12-22

**主题**：自动学习遇到错误或平台未标记时不再停下——自动跳过该必修点、标记错误并继续下一点，直到整轮结束。

### 与 2.1.0 的对照

| 项目 | 2.1.0 | 2.2.0 |
|---|---|---|
| 任务出错（打开失败/播放超时/卡住/AI 或填入/提交失败） | 停在 `failed`/`media-timeout` 等状态，等待人工处理 | 记入结果 `status=error`（含 code/message 详情）并 `autoSkipped`，继续下一必修点 |
| 平台未标记完成 | 停在 `verify-needed` | 仍回读平台进度用于标记，但记入 `verify-needed` 后继续下一项 |
| 答题提交结果 | 成功才继续，否则停住 | 成功、未标记、填入/提交失败都继续；校验类错误（答案格式/会话不符）仍保留待作答供修正 |
| DSH 等待作答 | 无限等待 | 默认 5 分钟超时（`dshTimeoutMs` 可调），超时标记错误并跳过继续 |
| 整轮结束状态 | `done` / `idle` | `done`（全部完成）或 `finished`（含跳过/出错），并记录 `autoRoundFinished` 汇总 |
| 结果展示 | 标签“待核对/出错” | 标签“未标记完成，已跳过/出错，已跳过”，悬停显示错误详情 |
| 测试 | 11 项 | 12 项（新增自动跳过/继续与汇总逻辑检查） |
| 构建产物 | `dist/unipus-study-companion-2.1.0.zip` | `dist/unipus-study-companion-2.2.0.zip` |

### 文件变更

- 改写：`lib/companion.js`（`pushResult`、`finishAutoRound`、`resumeAutoLoop`、`armDshWaitTimer`、任务错误跳过与继续逻辑）
- 更新：`client.js`（`finished`/`error` 阶段、结果标签与错误详情悬停）、`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（12 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 204，中英文一致）
- `node --check`：`lib/companion.js`、`client.js` 语法检查通过

## 2.1.0 — 2026-12-22

**主题**：接入 DSH 原生 AI 答题闭环——遇到必修练习自动把题目发到当前对话，由 DSH AI 作答并调用工具完成填入、提交与验收。

### 与 2.0.0 的对照

| 项目 | 2.0.0 | 2.1.0 |
|---|---|---|
| 必修练习答题 | 仅外部 OpenAI 兼容 AI 或面板手动填写答案 JSON | **默认**把题目发到当前 DSH 对话，由 DSH AI 作答并调用 `unipus_answer_quiz` 工具提交；外部 AI 与面板手动填写保留为优先/兜底 |
| Host 依赖 | 仅 `webServer` | 新增嵌套 `ctx.inject(['tools', 'sessionController'])`：注册 Agent 工具、绑定当前 `sessionId`、调用 `sessionController.prompt` 注入题目消息 |
| 会话绑定 | 无 | 面板把 session 作用域注入的 `sessionId` 随操作传给 Host；工具调用校验来源会话 |
| 工具 | 无 | `unipus_answer_quiz`（参数 `answers`，返回 `{ok,status,message}`；执行时复用同一份页面快照完成点选/填空/提交/进度验收） |
| 面板状态 | 自动学习、等待答案 | 新增 `dsh-waiting` 阶段与状态轮询、DSH 接入提示、已发给 DSH 的题目提示；等待时可停止或手动填写兜底 |
| 并发保护 | 无 | `quizBusy` 互斥，避免面板与工具同时提交；答案输入兼容对象/JSON 字符串/`{answers:{...}}` |
| 测试 | 8 项离线测试 | 11 项离线测试（新增 DSH 题目消息、工具契约、无裸 `@deepseek-ai` 导入检查）+ 假 Host 上下文的 `apply` 冒烟 |
| 构建产物 | `dist/unipus-study-companion-2.0.0.zip` | `dist/unipus-study-companion-2.1.0.zip` |

### 文件变更

- 新增：`lib/dsh-tool.mjs`（DSH 题目消息格式化 + 工具定义）
- 改写：`index.js`（嵌套 inject 注册工具与 sessionController 桥接）、`lib/companion.js`（`askDshForQuiz`、`submitQuizAnswers`、`quizBusy`、会话校验、`dsh` 状态）、`client.js`（sessionId 传递、DSH 提示、`dsh-waiting` 阶段与轮询、答案卡片提示）、`tests/unit.mjs`、`tests/client-contract.mjs`、`README.md`、`package.json`、`locale/`
- 记录：`doc/version.md`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（11 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 197，中英文一致）
- `node --check`：`index.js`、`lib/companion.js`、`lib/dsh-tool.mjs`、`client.js` 语法检查通过
- 假 Host 上下文冒烟：`apply` 注册 HTTP 桥、`unipus_answer_quiz` 工具与 DSH 桥接 effect 均成功
- 未验证：真实 DSH 会话中的题目注入、DSH AI 调用工具及真实账号提交（需在运行中的 DSH 内用本人账号确认）

## 2.0.0 — 2026-12-21

**主题**：借鉴 66Union/ucampus-auto，改写为「只处理必修项」的自动学习插件（含答题）。

### 与 1.0.0 的对照

| 项目 | 1.0.0（只读进度面板） | 2.0.0（只处理必修的自动学习） |
|---|---|---|
| 定位 | 只读进度面板，不自动播放、不填写/提交答案 | 自动完成必修：播放、阅读驻留、练习填入并提交 |
| 任务读取范围 | 读取全部叶子后按 `required=true` 统计/展示 | 展平时直接丢弃非必修叶子，`tasks` 只含必修项；不读取/不打开/不处理选修 |
| 视频/音频 | 只读 DOM 显示播放进度 | 自动在页面内真实 2x 播放至结束/超时/卡住，再回读进度验收 |
| 阅读页 | 手动阅读 | 自适应驻留（40–480 秒）后回读进度验收 |
| 练习/答题 | 无 | 页面快照（选择题/填空）→ AI 或面板人工答案 → 可信鼠标点选 + 原生 setter 填空 → 提交 → 进度验收 |
| 手动题型 | 标记 `likelyManual`，由用户手动打开 | 自动跳过并记录，不自动提交 |
| 失败策略 | 无自动流程 | 每项只以平台 `pass/pass2` 为准；未通过停在待核对，不对同一项反复重试 |
| 新增模块 | — | `lib/mouse.mjs`、`lib/pages/player.js`、`lib/ai.mjs`、`lib/stt.mjs`；扩展 `lib/player.mjs`、`lib/companion.js`、`client.js` |
| 新增动作 | — | `auto/start`、`auto/stop`、`quiz/answer` |
| 面板 | 选课、必修列表、媒体进度、日志 | 增加自动学习控制/阶段/结果、AI 状态、练习题展示与答案 JSON 输入 |
| 可选 AI/STT | 无 | 支持 OpenAI 兼容 `ai.json`/`stt.json` 或 `DSH_UNIPUS_AI_*`/`DSH_UNIPUS_STT_*`（兼容 `UCAMPUS_*`） |
| 隐私 | 凭据仅 Host 内存，不返回前端 | 保持一致；`publicQuizSnapshot` 不暴露媒体 URL；AI 配置只暴露是否配置与模型名 |
| 许可声明 | 仅参考 CDP/会话/只读流程 | 更新 `THIRD_PARTY_NOTICES.md`，注明新增改写范围；仍未包含伪造官方答案检索辅助 |

### 文件变更

- 新增：`lib/mouse.mjs`、`lib/pages/player.js`、`lib/ai.mjs`、`lib/stt.mjs`、`doc/version.md`、`doc/mistake.md`
- 改写：`lib/player.mjs`、`lib/companion.js`、`client.js`、`README.md`、`THIRD_PARTY_NOTICES.md`、`package.json`、`locale/zh.json`、`locale/en.json`、`tests/unit.mjs`、`tests/client-contract.mjs`
- 构建产物：`dist/unipus-study-companion-2.0.0.zip`

### 测试结果

- `node unipus-study-companion/tests/unit.mjs`：通过（8 项）
- `node unipus-study-companion/tests/client-contract.mjs`：通过（字典键 188，中英文一致）
- `node --check`：`client.js`、`lib/companion.js`、`lib/player.mjs`、`lib/pages/player.js` 语法检查通过
- `node unipus-study-companion/tests/browser-smoke.mjs`：通过（未登录识别为 `needsLogin`，`stage=sso-login`，Edge 159）
- 未验证：真实账号登录后的自动播放/答题/提交（仓库无真实凭据）
