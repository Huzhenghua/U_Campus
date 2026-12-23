window.__ModuleLoader__.load({
  id: '@local/unipus-study-companion',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const Fragment = React.Fragment;
    const { useEffect, useRef, useState } = React;

    const API = '/plugins/unipus-study-companion/api';
    const NS = 'unipusCompanion';

    const zh = {
      title: 'U校园学习助手',
      tagline: '选课 · 必修目录 · 自动学习',
      loading: '正在连接本地面板…',
      panelAria: 'U校园学习助手面板',
      toggleAria: '展开或收起 U校园学习助手',
      statusDisconnected: '未登录',
      statusAwaitingLogin: '等待登录',
      statusSignedIn: '已登录',
      statusCourseProgress: '必修 {done}/{total}',
      statusComplete: '必修已完成',
      statusLoading: '连接中',
      retryLoad: '重新加载状态',
      loginTitle: '先登录 U校园',
      loginIntro: '点击按钮会打开一个只属于本插件的 Microsoft Edge 学习窗口。请在窗口里自行输入账号、密码并完成验证码或二维码验证。本插件不会读取或保存你的密码。',
      loginPrivacy: '登录 Cookie 只保存在该专用 Edge 配置中；关闭窗口不会清除登录状态。',
      openLogin: '打开登录窗口',
      openingLogin: '正在打开登录窗口…',
      waitingTitle: '等待你在 Edge 窗口中完成登录',
      waitingBody: '验证码、扫码或二次验证也在该窗口完成。',
      waitingHint: '这个面板会自动检测；登录成功后会加载你的课程。',
      checkNow: '立即检查登录',
      checkingNow: '正在检查…',
      chooseTitle: '选择课程',
      selectPlaceholder: '请选择要学习的课程',
      courseOption: '{name} · 平台进度 {finished}/{total}',
      chooseHint: '数据来自当前登录账号。点击课程后会打开独立学习窗口并读取必修目录。',
      noCourses: '没有找到可用的教程。请确认当前账号已加入课程，然后刷新课程列表。',
      refreshCourses: '刷新课程',
      refreshingCourses: '正在刷新课程…',
      selectingCourse: '正在打开课程并读取必修目录…',
      requiredSummary: '必修 {done}/{total}',
      remaining: '还剩 {count} 项',
      optionalCount: '另有 {count} 项非必修',
      allDoneTitle: '必修内容已全部完成',
      allDoneBody: 'U校园的平台进度已标记所有必修项通过。本插件不会继续进入已完成内容。',
      pendingTitle: '待完成必修 · {count}',
      completedTitle: '已完成必修 · {count}',
      showCompleted: '查看已完成',
      hideCompleted: '收起已完成',
      completedTag: '已完成',
      noPending: '没有待完成的必修内容。',
      noRequired: '平台没有将本教程的任何内容标记为必修。',
      openTask: '打开',
      openingTask: '正在打开…',
      openTaskAria: '打开必修项：{name}',
      kindMedia: '视频',
      kindReading: '阅读',
      kindQuiz: '练习',
      kindVocab: '词汇',
      kindOther: '任务',
      manualHint: '可能需手动完成',
      showMore: '显示更多（还需显示 {count} 项）',
      currentTask: '当前打开的必修项',
      refreshProgress: '刷新进度',
      refreshingProgress: '正在刷新…',
      openNext: '打开下一项',
      openingNext: '正在打开下一项…',
      courseDataNote: '只有平台进度返回 pass 后才记为完成。',
      mediaVideo: '视频播放进度',
      mediaAudio: '音频播放进度',
      mediaNotReady: '视频/音频加载后，这里会显示窗口中的播放进度。',
      mediaPaused: '已暂停',
      mediaPlaying: '播放中',
      mediaEnded: '已播放完毕',
      logsTitle: '最近活动',
      noLogs: '暂无活动记录。',
      boundaryNote: '学习边界：只读取并处理必修项，不读取或操作非必修内容；自动学习会 2x 播放必修视频/音频并实时检测暂停、自动恢复继续播放；阅读驻留；遇到必修练习会把题目发到当前 DSH 对话，由 DSH AI 作答并调用工具填入、提交和验收（未接入 DSH 或未配置 AI 时改为面板手动填写）；需手机端作答或人工题型自动跳过；刷课时只随机进入必修页面并模拟操作保持活跃，不提交练习；不绕过验证码或风控。',
      closeWindow: '关闭专用学习窗口',
      confirmClose: '确定关闭专用 Edge 学习窗口吗？登录状态仍保存在该专用配置中。',
      errorTitle: '操作未完成',
      dismiss: '关闭提示',
      studentFallback: 'U校园用户',
      'log.loginOpened': '已打开专用登录窗口。请在该 Edge 窗口中登录。',
      'log.loginAwaiting': '等待登录；验证码或二次验证请在 Edge 窗口中完成。',
      'log.loggedIn': '已检测到 U校园登录。',
      'log.coursesLoaded': '已加载 {count} 门教程。',
      'log.courseSelected': '已选择课程：{name}。',
      'log.requiredLoaded': '已读取必修目录：{total} 项，已完成 {done} 项。',
      'log.taskOpened': '已打开必修项：{name}。',
      'log.progressRefreshed': '进度已刷新：必修 {done}/{total} 已完成。',
      'log.allDone': '所有必修内容已完成。',
      'log.browserClosed': '已关闭专用学习窗口。',
      'log.sessionRestored': '已恢复上次的登录状态。',
      'log.loginWindowClosed': '登录窗口已关闭，可重新打开。',
      'log.operationFailed': '操作未完成：{message}',
      'error.E_EDGE_NOT_FOUND': '未找到 Microsoft Edge。请安装 Edge 后重试。',
      'error.E_EDGE_SPAWN_DENIED': '当前进程无法启动 Microsoft Edge，请重试。',
      'error.E_EDGE_LAUNCH': 'Microsoft Edge 启动失败。',
      'error.E_EDGE_TIMEOUT': 'Microsoft Edge 启动超时，请关闭专用学习窗口后重试。',
      'error.E_NEED_LOGIN': '请先登录 U校园。',
      'error.E_COURSE_LIST': '获取课程列表失败，请稍后重试或重新登录。',
      'error.E_COURSE_NOT_FOUND': '找不到这门课程，请刷新课程列表。',
      'error.E_NO_ACTIVE': '请先选择课程并读取必修目录。',
      'error.E_TASK_NOT_FOUND': '找不到这项任务，请刷新进度后重试。',
      'error.E_TASK_DONE': '这项必修内容已经完成，不会再次进入。',
      'error.E_ALL_DONE': '已没有待完成的必修内容。',
      'error.E_PLAYER_AUTH': '未能读取学习页面的会话信息，请重新选择课程。',
      'error.E_PLAYER_OPEN': '打开课程学习窗口失败，请重试。',
      'error.E_PLAYER_TAB_MISSING': '学习窗口未打开，请重新选择课程。',
      'error.E_TREE': '获取课程目录失败，请重新选择课程。',
      'error.E_TREE_SHAPE': '课程目录结构异常，暂时无法读取。',
      'error.E_PROGRESS': '获取学习进度失败，请重新登录后再试。',
      'error.E_APP_AUTH': '登录可能已过期，请重新登录。',
      'error.E_APP_TAB_MISSING': '未找到 U校园学习窗口，请重新打开登录窗口。',
      'error.E_UNKNOWN_ACTION': '未知操作。',
      'error.E_FETCH': '无法连接本地面板，请刷新页面后重试。',
      'error.E_INVENTORY_INPUT': '课程或用户信息不完整，请重新选择课程。',
      'error.E_DISPOSED': '插件已停止，请重新加载插件。',
      'error.E_UNEXPECTED': '发生了未预期的错误，请重试。',
      'error.E_BODY_TOO_LARGE': '请求内容过大。',
      'error.E_BAD_JSON': '请求内容不是有效的 JSON。',
      'error.E_BAD_ACTION': '缺少操作。',
      'error.E_METHOD': '不支持该请求方法。',
      'error.E_NOT_FOUND': '接口不存在。',
      'error.E_VOCAB_PRACTICE_MOBILE': '词汇学练没有电脑端页面，请点击“开始自动学习”由插件自动完成。',
      'error.E_VOCAB_PRACTICE_INPUT': '课程或用户信息不完整，请重新选择课程。',
      'error.E_VOCAB_PRACTICE_CONTENT': '获取词汇学练内容失败。',
      'error.E_VOCAB_PRACTICE_ANSWER': '获取词汇学练答案失败。',
      'error.E_VOCAB_PRACTICE_SUBMIT': '词汇学练提交失败。',
      'error.E_VOCAB_PRACTICE_VERIFY': '词汇学练提交后进度未更新。',
      'error.E_UPDATE_NONE': '当前已是最新版本。',
      'error.E_UPDATE_DOWNLOAD': '下载更新失败，请检查网络或手动打开 Release 页面。',
      'error.E_UPDATE_BUSY': '已有更新正在进行，请稍候。',
      'error.E_UPDATE_BAD_PACKAGE': '更新包不完整或版本不匹配，已中止更新。',
      'error.E_UPDATE_INSTALL': '自动更新失败，请稍后重试或从 Release 页面手动下载。',
      'log.updateAvailable': '发现新版本 v{latest}（当前 v{current}），请点击更新。',
      'log.updateDownloaded': '已下载 v{version} 更新包：{path}。请在 DSH 插件页用该 zip 更新并完整重启 DSH NEXT。',
      'log.updateOpened': '已打开 v{version} 发布页，请下载后更新。',
      'log.updateInstalled': '已自动更新到 v{version}（原 v{from}），正在重新加载插件…',
      'log.updateRestartRequired': '已安装 v{version}；当前环境不支持热重载，请重启 DSH 使其生效。',
      updateAvailableTitle: '发现新版本 v{latest}',
      updateAvailableBody: '当前版本 v{current}，点击更新将自动下载并安装新版本。',
      updateNow: '点击更新',
      updateDismiss: '忽略此版本',
      updateDownloading: '正在下载更新…',
      updateInstalling: '正在下载并自动更新…',
      updateCheckNow: '检查更新',
      updateChecking: '正在检查更新…',
      updateCheckFailed: '自动检查更新失败（{error}），可点击“检查更新”重试；也可以直接对 AI 说“更新 U校园插件”自动下载并安装；不影响正常使用。',
      autoTitle: '自动完成必修',
      autoStart: '开始自动学习',
      fullScoreRedo: '未满分重做',
      fullScoreHint: '勾选后，「开始自动学习」会同时重做已通过但得分不足 100 的计分题（每题最多一次；未满分会自动跳过，不会死循环）。',
      fullScoreOptionCount: '未满分 {count} 题',
      'log.autoFullScoreMissed': '未满分重做未达成：{name} 得分 {score}，已跳过。',
      autoStop: '停止',
      autoStopping: '正在停止…',
      autoIdleHint: '只处理未完成的必修项：视频/音频 2x 播放并实时检测暂停、自动恢复继续播放；阅读停留；练习自动填入并提交；需手机端作答的题目自动跳过。',
      autoPhaseStarting: '准备中…',
      autoPhaseOpening: '正在打开：{name}',
      autoPhaseWatching: '正在 2x 播放：{name}',
      autoPhaseReading: '正在阅读驻留：{name}',
      autoPhaseQuiz: '正在读取题目：{name}',
      autoPhaseVocabPractice: '正在自动完成词汇学练：{name}',
      autoPhaseSolving: '正在 AI 作答：{name}',
      autoPhaseSubmitting: '正在提交：{name}',
      autoPhaseNeedsAnswer: '等待你提供答案：{name}',
      autoPhaseDone: '全部必修已完成',
      autoPhaseStopped: '已停止',
      autoPhaseFailed: '自动学习中断',
      autoPhaseVerifyNeeded: '平台尚未标记完成：{name}',
      autoPhaseMediaTimeout: '媒体播放超时：{name}',
      autoPhaseMediaStalled: '媒体播放卡住：{name}',
      autoPhaseApplyIncomplete: '答案未能全部填入：{name}',
      autoPhaseSubmitFailed: '提交未成功：{name}',
      autoPhaseDshWaiting: '已把题目发给 DSH，等待 AI 作答并提交：{name}',
      autoPhaseFinished: '本轮必修已处理完（部分项跳过或未标记）',
      autoPhaseError: '任务出错，已跳过：{name}',
      autoResultsTitle: '本轮结果',
      autoResultDone: '已完成',
      autoResultVerifyNeeded: '未标记完成，已跳过',
      autoResultManual: '需手动完成，已跳过',
      autoResultMobile: '需手机作答，已跳过',
      autoResultFailed: '出错，已跳过',
      autoResultOther: '未完成',
      autoAiReady: 'AI 答题已配置：{model}',
      autoAiMissing: '未配置外部 AI 答题：遇到必修练习会暂停并等待你填写答案。',
      autoDshReady: '已接入 DSH：遇到必修练习会自动把题目发到当前对话，由 DSH AI 作答并调用工具提交。',
      autoDshMissing: '未接入 DSH 会话：遇到必修练习会暂停并等待你在下方填写答案。',
      quizDshWaitingHint: '已自动把题目发给当前 DSH 对话，AI 作答并调用工具后会在此填入并提交。你也可以在下方手动填写答案作为兜底。',
      quizTitle: '必修练习 · 需要答案',
      quizHint: '按题目 id 填写答案 JSON：单选给字母（如 "B"），多选给完整字母（如 "A,C"），填空给答案文本。',
      quizMultiHint: '多选',
      quizDropdownHint: '下拉选择',
      scoreTag: '得分 {score}',
      redoTag: '需重做',
      hoursTitle: '刷课时',
      hoursStart: '开始刷课时',
      hoursStop: '停止刷课时',
      hoursStopping: '正在停止…',
      hoursPhaseStarting: '正在随机进入必修页面…',
      hoursPhaseRunning: '刷课时中：{unit}{name}',
      hoursPhaseStopped: '刷课时已停止',
      hoursPhaseFinished: '刷课时定时结束',
      hoursPhaseFailed: '刷课时中断',
      hoursMinutesLabel: '定时关闭（分钟，可留空）',
      hoursMinutesPlaceholder: '留空不定时',
      hoursShutdownLabel: '关闭后 1 分钟内关机（可取消）',
      hoursIdleHint: '随机进入一个必修页面并定时模拟鼠标、滚动等操作，躲避长时间未操作限制；不会提交练习，可随时停止或定时关闭。',
      hoursElapsed: '已刷 {elapsed}',
      hoursRemaining: '剩余 {remaining}',
      hoursActivityCount: '已模拟操作 {count} 次',
      hoursShutdownScheduled: '刷课时已关闭，将在 {seconds} 秒后关机。',
      hoursShutdownCancel: '取消关机',
      hoursShutdownCancelling: '正在取消…',
      hoursShutdownCancelled: '已取消关机。',
      hoursShutdownError: '关机安排失败：{message}',
      hoursError: '刷课时出错：{message}',
      quizChoices: '选择题',
      quizBlanks: '填空题',
      quizMaterial: '材料/正文',
      quizAnswersLabel: '答案 JSON',
      quizSubmit: '填入并提交',
      quizSubmitting: '正在填入并提交…',
      quizInvalidJson: '答案不是合法的 JSON，请检查格式。',
      'log.hoursStarted': '开始刷课时：随机进入 {name}（{unit}）。',
      'log.hoursStopping': '正在停止刷课时…',
      'log.hoursStopped': '刷课时已停止（已运行 {elapsed}）。',
      'log.hoursTimerFinished': '刷课时定时结束（已运行 {elapsed}）。',
      'log.hoursIdleDismissed': '检测到长时间未操作提示，已自动继续：{name}。',
      'log.hoursMediaResumed': '检测到媒体暂停，已恢复播放：{name}。',
      'log.hoursPageRestored': '学习页面发生跳转，已重新打开刷课时页面：{name}。',
      'log.hoursShutdownScheduled': '刷课时已关闭，将在 {seconds} 秒后关机；可在面板取消。',
      'log.hoursShutdownCancelled': '已取消关机。',
      'log.hoursTaskError': '刷课时出错：{message}',
      'error.E_HOURS_BUSY': '刷课时正在进行，请先停止。',
      'error.E_HOURS_INVALID': '定时关闭时间需为大于 0 的分钟数。',
      'error.E_HOURS_NO_TASK': '当前课程没有可用于刷课时的必修页面。',
      'error.E_SHUTDOWN_FAILED': '无法安排系统关机。',
      'error.E_SHUTDOWN_DISABLED': '系统关机已禁用。',
      'error.E_SHUTDOWN_CANCEL_FAILED': '取消关机失败，请立即在系统中手动取消。',
      'log.autoStarted': '开始自动学习必修：剩余 {count} 项。',
      'log.autoStopping': '正在停止自动学习…',
      'log.autoStopped': '自动学习已停止。',
      'log.autoTaskStarted': '开始处理必修项：{name}。',
      'log.autoWatching': '正在 2x 播放：{name}。',
      'log.autoReading': '正在阅读驻留：{name}。',
      'log.autoVocabulary': '正在自动浏览必修词汇卡片：{name}。',
      'log.autoVocabPractice': '正在自动完成必修词汇学练：{name}。',
      'log.autoQuiz': '正在读取练习题：{name}。',
      'log.autoNeedsAnswer': '练习题需要答案：{name}。',
      'log.autoTaskDone': '必修项已完成：{name}。',
      'log.autoRedoNeeded': '得分 {score} 低于 60（平台已记录通过，不重复作答）：{name}。',
      'log.autoTaskVerifyNeeded': '平台尚未标记完成：{name}（{status}）。',
      'log.autoManualSkipped': '已跳过需手动完成的必修项：{name}。',
      'log.autoMobileSkipped': '需在手机端作答，已跳过：{name}。',
      'log.autoMediaResumed': '检测到播放暂停，已恢复继续播放：{name}。',
      'log.autoAllDone': '全部必修已完成（共 {total} 项）。',
      'log.autoSttFailed': '听力转写失败，未使用转录：{message}',
      'log.autoDshAsked': '已把必修练习发给 DSH AI：{name}。',
      'log.autoDshUnavailable': '未能把题目发到 DSH（{reason}），请在面板中填写答案。',
      'log.autoDshPromptFailed': '把题目发到 DSH 失败：{message}',
      'log.autoTaskError': '任务出错，已跳过：{name}（{message}）。',
      'log.autoRoundFinished': '本轮必修处理结束：完成 {done}/{total}，跳过或出错 {skipped} 项。',
      'error.E_AUTO_BUSY': '自动学习正在进行，请先停止或等待完成。',
      'error.E_NO_QUIZ': '当前没有等待作答的题目。',
      'error.E_ANSWER_SHAPE': '答案格式不正确，应为 {"choice-1":"A","blank-1":"..."}。',
      'error.E_APPLY_INCOMPLETE': '有题目未能成功填入，请检查答案后重试。',
      'error.E_SUBMIT_FAILED': '未能提交当前练习。',
      'error.E_VERIFY_NEEDED': '平台尚未标记完成，请刷新进度或人工核对。',
      'error.E_AI_CONFIG': '未配置 AI 答题服务。',
      'error.E_AI_HTTP': 'AI 答题请求失败。',
      'error.E_AI_TIMEOUT': 'AI 答题请求超时。',
      'error.E_AI_JSON': 'AI 返回的不是合法 JSON。',
      'error.E_AI_SHAPE': 'AI 返回缺少 answers 对象。',
      'error.E_AI_RESPONSE': 'AI 接口返回异常。',
      'error.E_AI_EMPTY': 'AI 返回为空。',
      'error.E_STT_CONFIG': '未配置语音转写服务。',
      'error.E_AUDIO_DOWNLOAD': '下载音频失败。',
      'error.E_STT_HTTP': '语音转写请求失败。',
      'error.E_STT_RESPONSE': '语音转写返回异常。',
      'error.E_STT_EMPTY': '语音转写结果为空。',
      'error.E_NO_MEDIA': '当前任务没有可播放的媒体。',
      'error.E_PLAYER_TIMEOUT': '播放器页面尚未就绪。',
      'error.E_CLICK_VIEWPORT': '点击目标不在视口内。',
      'error.E_NO_AUDIO_URL': '缺少音频地址。',
      'error.E_QUIZ_BUSY': '正在处理答案，请稍候。',
      'error.E_QUIZ_SESSION': '当前会话不是发起自动学习的会话。',
      'error.E_DSH_TIMEOUT': '等待 DSH AI 作答超时，已跳过该题。',
      'error.E_MEDIA_TIMEOUT': '媒体播放超时，已跳过。',
      'error.E_MEDIA_STALLED': '媒体播放卡住，已跳过。',
      'error.E_MOBILE_ONLY': '该题需在手机端作答，已跳过。',
      'error.E_VOCAB_STALLED': '词汇卡片未能自动浏览完成。',
    };

    const en = {
      title: 'U Campus study companion',
      tagline: 'Courses · Required items · Auto study',
      loading: 'Connecting to the local companion…',
      panelAria: 'U Campus study companion panel',
      toggleAria: 'Expand or collapse the U Campus study companion',
      statusDisconnected: 'Not signed in',
      statusAwaitingLogin: 'Waiting for sign-in',
      statusSignedIn: 'Signed in',
      statusCourseProgress: 'Required {done}/{total}',
      statusComplete: 'Required work complete',
      statusLoading: 'Connecting',
      retryLoad: 'Reload state',
      loginTitle: 'Sign in to U Campus',
      loginIntro: 'The button opens a Microsoft Edge study window that belongs only to this plugin. Enter your account, password, and any captcha or QR confirmation yourself in that window. This plugin never reads or stores your password.',
      loginPrivacy: 'The sign-in cookie stays in this dedicated Edge profile. Closing the window does not clear the sign-in state.',
      openLogin: 'Open sign-in window',
      openingLogin: 'Opening the sign-in window…',
      waitingTitle: 'Finish signing in in the Edge window',
      waitingBody: 'Complete captchas, QR scans, or two-step checks in that window.',
      waitingHint: 'This panel checks automatically and loads your courses when sign-in succeeds.',
      checkNow: 'Check sign-in now',
      checkingNow: 'Checking…',
      chooseTitle: 'Choose a course',
      selectPlaceholder: 'Choose a course to study',
      courseOption: '{name} · Platform progress {finished}/{total}',
      chooseHint: 'Data comes from the signed-in account. Selecting a course opens its study window and reads the required-item list.',
      noCourses: 'No courses were found. Make sure the account has joined a course, then refresh the list.',
      refreshCourses: 'Refresh courses',
      refreshingCourses: 'Refreshing courses…',
      selectingCourse: 'Opening the course and reading its required items…',
      requiredSummary: 'Required {done}/{total}',
      remaining: '{count} left',
      optionalCount: 'Plus {count} optional items',
      allDoneTitle: 'All required items are complete',
      allDoneBody: 'The platform reports every required item as passed. Completed items are not opened again.',
      pendingTitle: 'Pending required · {count}',
      completedTitle: 'Completed required · {count}',
      showCompleted: 'Show completed',
      hideCompleted: 'Hide completed',
      completedTag: 'Completed',
      noPending: 'No required items are waiting.',
      noRequired: 'The platform has not marked any item in this course as required.',
      openTask: 'Open',
      openingTask: 'Opening…',
      openTaskAria: 'Open required item: {name}',
      kindMedia: 'Video',
      kindReading: 'Reading',
      kindQuiz: 'Exercise',
      kindVocab: 'Vocabulary',
      kindOther: 'Task',
      manualHint: 'May need manual work',
      showMore: 'Show more ({count} remaining)',
      currentTask: 'Current required item',
      refreshProgress: 'Refresh progress',
      refreshingProgress: 'Refreshing…',
      openNext: 'Open next item',
      openingNext: 'Opening next item…',
      courseDataNote: 'An item counts as complete only when the platform reports pass.',
      mediaVideo: 'Video playback progress',
      mediaAudio: 'Audio playback progress',
      mediaNotReady: 'Playback progress appears here after the video or audio loads in the study window.',
      mediaPaused: 'Paused',
      mediaPlaying: 'Playing',
      mediaEnded: 'Finished',
      logsTitle: 'Recent activity',
      noLogs: 'No activity yet.',
      boundaryNote: 'Study boundary: this plugin only reads and processes required items and never touches optional content. Auto study plays required video/audio at 2x with real-time pause detection and auto-resume, dwells on reading pages, and on required exercises sends the questions into the current DSH conversation so the DSH AI answers and calls the submit tool (or falls back to manual answers in the panel when DSH/AI is unavailable). Mobile-only and manual-only tasks are skipped automatically. Brush-hours mode only opens a random required page and simulates activity without submitting exercises; captchas and risk controls are not bypassed.',
      closeWindow: 'Close study window',
      confirmClose: 'Close the dedicated Edge study window? Your sign-in state stays in its dedicated profile.',
      errorTitle: 'Action did not complete',
      dismiss: 'Dismiss',
      studentFallback: 'U Campus user',
      'log.loginOpened': 'Opened the dedicated sign-in window. Sign in there.',
      'log.loginAwaiting': 'Waiting for sign-in; complete any captcha or two-step check in Edge.',
      'log.loggedIn': 'U Campus sign-in detected.',
      'log.coursesLoaded': 'Loaded {count} courses.',
      'log.courseSelected': 'Selected course: {name}.',
      'log.requiredLoaded': 'Read the required list: {total} items, {done} complete.',
      'log.taskOpened': 'Opened required item: {name}.',
      'log.progressRefreshed': 'Progress refreshed: {done}/{total} required items complete.',
      'log.allDone': 'All required content is complete.',
      'log.browserClosed': 'Closed the dedicated study window.',
      'log.sessionRestored': 'Restored the previous sign-in session.',
      'log.loginWindowClosed': 'The sign-in window was closed. You can open it again.',
      'log.operationFailed': 'Action did not complete: {message}',
      'error.E_EDGE_NOT_FOUND': 'Microsoft Edge was not found. Install Edge and retry.',
      'error.E_EDGE_SPAWN_DENIED': 'This process could not start Microsoft Edge. Please retry.',
      'error.E_EDGE_LAUNCH': 'Microsoft Edge did not start.',
      'error.E_EDGE_TIMEOUT': 'Microsoft Edge timed out while starting. Close the dedicated study window and retry.',
      'error.E_NEED_LOGIN': 'Sign in to U Campus first.',
      'error.E_COURSE_LIST': 'Could not load courses. Retry or sign in again.',
      'error.E_COURSE_NOT_FOUND': 'That course was not found. Refresh the course list.',
      'error.E_NO_ACTIVE': 'Choose a course and read its required list first.',
      'error.E_TASK_NOT_FOUND': 'That task was not found. Refresh progress and retry.',
      'error.E_TASK_DONE': 'This required item is already complete and will not be opened again.',
      'error.E_ALL_DONE': 'There are no pending required items.',
      'error.E_PLAYER_AUTH': 'Could not read the study page session. Select the course again.',
      'error.E_PLAYER_OPEN': 'Could not open the course study window. Retry.',
      'error.E_PLAYER_TAB_MISSING': 'The study window is not open. Select the course again.',
      'error.E_TREE': 'Could not load the course outline. Select the course again.',
      'error.E_TREE_SHAPE': 'The course outline has an unexpected shape right now.',
      'error.E_PROGRESS': 'Could not load progress. Sign in again.',
      'error.E_APP_AUTH': 'Your sign-in may have expired. Sign in again.',
      'error.E_APP_TAB_MISSING': 'The U Campus window was not found. Open the sign-in window again.',
      'error.E_UNKNOWN_ACTION': 'Unknown action.',
      'error.E_FETCH': 'Could not reach the local companion. Refresh the page and retry.',
      'error.E_INVENTORY_INPUT': 'Course or user information is incomplete. Select the course again.',
      'error.E_DISPOSED': 'The plugin stopped. Reload the plugin and retry.',
      'error.E_UNEXPECTED': 'An unexpected error occurred. Please retry.',
      'error.E_BODY_TOO_LARGE': 'The request body is too large.',
      'error.E_BAD_JSON': 'The request body is not valid JSON.',
      'error.E_BAD_ACTION': 'The action is missing.',
      'error.E_METHOD': 'That request method is not supported.',
      'error.E_NOT_FOUND': 'The endpoint was not found.',
      'error.E_VOCAB_PRACTICE_MOBILE': 'Vocabulary practice has no desktop page. Click "Start auto study" to complete it automatically.',
      'error.E_VOCAB_PRACTICE_INPUT': 'Course or user information is incomplete. Select the course again.',
      'error.E_VOCAB_PRACTICE_CONTENT': 'Could not load vocabulary practice content.',
      'error.E_VOCAB_PRACTICE_ANSWER': 'Could not load vocabulary practice answers.',
      'error.E_VOCAB_PRACTICE_SUBMIT': 'Could not submit vocabulary practice.',
      'error.E_VOCAB_PRACTICE_VERIFY': 'Progress was not updated after submitting vocabulary practice.',
      'error.E_UPDATE_NONE': 'You are already on the latest version.',
      'error.E_UPDATE_DOWNLOAD': 'Could not download the update. Check your network or open the release page manually.',
      'error.E_UPDATE_BUSY': 'An update is already in progress.',
      'error.E_UPDATE_BAD_PACKAGE': 'The update package is incomplete or its version does not match.',
      'error.E_UPDATE_INSTALL': 'Automatic update failed. Try again later or download the release manually.',
      'log.updateAvailable': 'New version v{latest} is available (current v{current}). Click update to download it.',
      'log.updateDownloaded': 'Downloaded v{version} update zip: {path}. Update the plugin with that zip in DSH and restart DSH NEXT.',
      'log.updateOpened': 'Opened the v{version} release page. Download it and update.',
      'log.updateInstalled': 'Updated to v{version} (from v{from}). Reloading the plugin…',
      'log.updateRestartRequired': 'Installed v{version}. This host cannot hot-reload; restart DSH to apply it.',
      updateAvailableTitle: 'New version v{latest} available',
      updateAvailableBody: 'Current version v{current}. Click update to download and install the new version automatically.',
      updateNow: 'Update now',
      updateDismiss: 'Skip this version',
      updateDownloading: 'Downloading update…',
      updateInstalling: 'Downloading and installing…',
      updateCheckNow: 'Check for updates',
      updateChecking: 'Checking for updates…',
      updateCheckFailed: 'Automatic update check failed ({error}). Click "Check for updates" to retry, or ask the AI to "update the U Campus plugin" to download and install it automatically; this does not affect normal use.',
      autoTitle: 'Auto-complete required items',
      autoStart: 'Start auto study',
      fullScoreRedo: 'Redo for full score',
      fullScoreHint: 'When checked, Start auto study also re-answers required graded exercises already passed with a score below 100 (one retry each; missed ones are skipped).',
      fullScoreOptionCount: '{count} below 100',
      'log.autoFullScoreMissed': 'Full-score retry did not reach 100: {name} scored {score}; skipped.',
      autoStop: 'Stop',
      autoStopping: 'Stopping…',
      autoIdleHint: 'Handles incomplete required items only: 2x video/audio playback with real-time pause detection and auto-resume, reading dwell, exercise fill/submit, and mobile-only exercises are skipped automatically.',
      autoPhaseStarting: 'Preparing…',
      autoPhaseOpening: 'Opening: {name}',
      autoPhaseWatching: 'Playing at 2x: {name}',
      autoPhaseReading: 'Dwelling on reading: {name}',
      autoPhaseQuiz: 'Reading exercise: {name}',
      autoPhaseVocabPractice: 'Completing vocabulary practice: {name}',
      autoPhaseSolving: 'Solving with AI: {name}',
      autoPhaseSubmitting: 'Submitting: {name}',
      autoPhaseNeedsAnswer: 'Waiting for your answers: {name}',
      autoPhaseDone: 'All required items are complete',
      autoPhaseStopped: 'Stopped',
      autoPhaseFailed: 'Auto study interrupted',
      autoPhaseVerifyNeeded: 'Platform has not marked it complete: {name}',
      autoPhaseMediaTimeout: 'Media playback timed out: {name}',
      autoPhaseMediaStalled: 'Media playback stalled: {name}',
      autoPhaseApplyIncomplete: 'Could not fill every answer: {name}',
      autoPhaseSubmitFailed: 'Submission failed: {name}',
      autoPhaseDshWaiting: 'Sent the exercise to DSH, waiting for the AI to answer and submit: {name}',
      autoPhaseFinished: 'This required-item round is done (some items were skipped or unmarked)',
      autoPhaseError: 'Task failed, skipped: {name}',
      autoResultsTitle: 'This run',
      autoResultDone: 'Complete',
      autoResultVerifyNeeded: 'Unmarked, skipped',
      autoResultManual: 'Manual task skipped',
      autoResultMobile: 'Mobile-only, skipped',
      autoResultFailed: 'Failed, skipped',
      autoResultOther: 'Incomplete',
      autoAiReady: 'AI answering configured: {model}',
      autoAiMissing: 'No external AI answering configured: auto study pauses on required exercises and waits for your answers.',
      autoDshReady: 'DSH connected: required exercises are sent to this conversation automatically; the DSH AI answers and submits through the tool.',
      autoDshMissing: 'DSH session not connected: auto study pauses on required exercises and waits for your answers below.',
      quizDshWaitingHint: 'The exercise was sent to this DSH conversation automatically. Once the AI answers and calls the tool, it will be filled and submitted here. You can also fill answers manually below as a fallback.',
      quizTitle: 'Required exercise · answers needed',
      quizHint: 'Fill an answers JSON keyed by item id: one letter for single choice (e.g. "B"), all letters for multi-select (e.g. "A,C"), and text for blanks.',
      quizMultiHint: 'multi-select',
      quizDropdownHint: 'dropdown',
      scoreTag: 'Score {score}',
      redoTag: 'Redo',
      hoursTitle: 'Brush class hours',
      hoursStart: 'Start brushing',
      hoursStop: 'Stop brushing',
      hoursStopping: 'Stopping…',
      hoursPhaseStarting: 'Opening a random required page…',
      hoursPhaseRunning: 'Brushing: {unit}{name}',
      hoursPhaseStopped: 'Brushing stopped',
      hoursPhaseFinished: 'Timed brushing finished',
      hoursPhaseFailed: 'Brushing interrupted',
      hoursMinutesLabel: 'Timed stop (minutes, optional)',
      hoursMinutesPlaceholder: 'Leave blank for no timer',
      hoursShutdownLabel: 'Shut down within 1 minute after closing (cancellable)',
      hoursIdleHint: 'Opens a random required page and periodically simulates mouse/scroll activity to avoid long-inactivity limits. It never submits exercises and can be stopped anytime or on a timer.',
      hoursElapsed: 'Elapsed {elapsed}',
      hoursRemaining: '{remaining} left',
      hoursActivityCount: 'Activity pulses {count}',
      hoursShutdownScheduled: 'Brushing stopped; shutting down in {seconds}s.',
      hoursShutdownCancel: 'Cancel shutdown',
      hoursShutdownCancelling: 'Cancelling…',
      hoursShutdownCancelled: 'Shutdown cancelled.',
      hoursShutdownError: 'Could not schedule shutdown: {message}',
      hoursError: 'Brushing error: {message}',
      quizChoices: 'Choices',
      quizBlanks: 'Blanks',
      quizMaterial: 'Material / text',
      quizAnswersLabel: 'Answers JSON',
      quizSubmit: 'Fill and submit',
      quizSubmitting: 'Filling and submitting…',
      quizInvalidJson: 'The answers are not valid JSON. Check the format.',
      'log.hoursStarted': 'Started brushing: random page {name} ({unit}).',
      'log.hoursStopping': 'Stopping brushing…',
      'log.hoursStopped': 'Brushing stopped (ran {elapsed}).',
      'log.hoursTimerFinished': 'Timed brushing finished (ran {elapsed}).',
      'log.hoursIdleDismissed': 'Detected an inactivity prompt and continued automatically: {name}.',
      'log.hoursMediaResumed': 'Detected paused media and resumed playback: {name}.',
      'log.hoursPageRestored': 'Study page navigated away; reopened the brushing page: {name}.',
      'log.hoursShutdownScheduled': 'Brushing stopped; system shutdown scheduled in {seconds}s. You can cancel it in the panel.',
      'log.hoursShutdownCancelled': 'Shutdown cancelled.',
      'log.hoursTaskError': 'Brushing error: {message}',
      'error.E_HOURS_BUSY': 'Brushing is running. Stop it first.',
      'error.E_HOURS_INVALID': 'Timed stop must be a positive number of minutes.',
      'error.E_HOURS_NO_TASK': 'This course has no required page available for brushing.',
      'error.E_SHUTDOWN_FAILED': 'Could not schedule the system shutdown.',
      'error.E_SHUTDOWN_DISABLED': 'System shutdown is disabled.',
      'error.E_SHUTDOWN_CANCEL_FAILED': 'Could not cancel the shutdown. Cancel it manually in the system immediately.',
      'log.autoStarted': 'Started auto study for required items: {count} left.',
      'log.autoStopping': 'Stopping auto study…',
      'log.autoStopped': 'Auto study stopped.',
      'log.autoTaskStarted': 'Starting required item: {name}.',
      'log.autoWatching': 'Playing at 2x: {name}.',
      'log.autoReading': 'Dwelling on reading: {name}.',
      'log.autoVocabulary': 'Browsing required vocabulary cards automatically: {name}.',
      'log.autoVocabPractice': 'Completing required vocabulary practice automatically: {name}.',
      'log.autoQuiz': 'Reading exercise: {name}.',
      'log.autoNeedsAnswer': 'Exercise needs answers: {name}.',
      'log.autoTaskDone': 'Required item complete: {name}.',
      'log.autoRedoNeeded': 'Scored {score} (below 60; platform already recorded a pass, not re-answered): {name}.',
      'log.autoTaskVerifyNeeded': 'Platform has not marked it complete: {name} ({status}).',
      'log.autoManualSkipped': 'Skipped a manual-only required item: {name}.',
      'log.autoMobileSkipped': 'Mobile-only exercise skipped: {name}.',
      'log.autoMediaResumed': 'Playback pause detected; resumed: {name}.',
      'log.autoAllDone': 'All required items are complete ({total} total).',
      'log.autoSttFailed': 'Listening transcription failed; continuing without it: {message}',
      'log.autoDshAsked': 'Sent the required exercise to the DSH AI: {name}.',
      'log.autoDshUnavailable': 'Could not send the exercise to DSH ({reason}); fill in answers in the panel.',
      'log.autoDshPromptFailed': 'Failed to send the exercise to DSH: {message}',
      'log.autoTaskError': 'Task failed, skipped: {name} ({message}).',
      'log.autoRoundFinished': 'Required-item round finished: {done}/{total} complete, {skipped} skipped or failed.',
      'error.E_AUTO_BUSY': 'Auto study is running. Stop it or wait for it to finish first.',
      'error.E_NO_QUIZ': 'There is no exercise waiting for answers.',
      'error.E_ANSWER_SHAPE': 'Answers must be shaped like {"choice-1":"A","blank-1":"..."}.',
      'error.E_APPLY_INCOMPLETE': 'Some answers could not be filled. Check them and retry.',
      'error.E_SUBMIT_FAILED': 'Could not submit the current exercise.',
      'error.E_VERIFY_NEEDED': 'The platform has not marked it complete yet. Refresh progress or check manually.',
      'error.E_AI_CONFIG': 'No AI answering service is configured.',
      'error.E_AI_HTTP': 'The AI answering request failed.',
      'error.E_AI_TIMEOUT': 'The AI answering request timed out.',
      'error.E_AI_JSON': 'The AI response was not valid JSON.',
      'error.E_AI_SHAPE': 'The AI response is missing an answers object.',
      'error.E_AI_RESPONSE': 'The AI endpoint returned an unexpected response.',
      'error.E_AI_EMPTY': 'The AI response was empty.',
      'error.E_STT_CONFIG': 'No speech-to-text service is configured.',
      'error.E_AUDIO_DOWNLOAD': 'Could not download the audio.',
      'error.E_STT_HTTP': 'The speech-to-text request failed.',
      'error.E_STT_RESPONSE': 'The speech-to-text endpoint returned an unexpected response.',
      'error.E_STT_EMPTY': 'The speech-to-text result was empty.',
      'error.E_NO_MEDIA': 'This task has no playable media.',
      'error.E_PLAYER_TIMEOUT': 'The player page is not ready yet.',
      'error.E_CLICK_VIEWPORT': 'The click target is outside the viewport.',
      'error.E_NO_AUDIO_URL': 'The audio URL is missing.',
      'error.E_QUIZ_BUSY': 'Answers are being processed. Please wait.',
      'error.E_QUIZ_SESSION': 'This conversation is not the one that started auto study.',
      'error.E_DSH_TIMEOUT': 'Timed out waiting for the DSH AI; the exercise was skipped.',
      'error.E_MEDIA_TIMEOUT': 'Media playback timed out; skipped.',
      'error.E_MEDIA_STALLED': 'Media playback stalled; skipped.',
      'error.E_MOBILE_ONLY': 'This exercise requires a phone; skipped.',
      'error.E_VOCAB_STALLED': 'Could not finish browsing the vocabulary cards automatically.',
    };

    const CSS = `
.ucp-root{width:100%;max-width:960px;margin:6px auto 0;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.55}
.ucp-root *{box-sizing:border-box}
.ucp-bar{width:100%;display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:linear-gradient(110deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 58%);color:inherit;font:inherit;text-align:left;cursor:pointer;transition:border-color .15s ease,background-color .15s ease}
.ucp-bar:hover{border-color:var(--dsw-alias-border-l2)}
.ucp-bar:focus-visible,.ucp-btn:focus-visible,.ucp-select:focus-visible,.ucp-disclosure:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ucp-barIcon{display:grid;place-items:center;width:30px;height:30px;flex:none;border-radius:9px;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent)}
.ucp-barText{display:flex;flex-direction:column;gap:1px;min-width:0}
.ucp-barTitle{font-size:13.5px;font-weight:600;white-space:nowrap}
.ucp-barSub{font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ucp-barSpacer{flex:1}
.ucp-chip{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:3px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:500}
.ucp-chipBrand{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent)}
.ucp-chipSuccess{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 11%,transparent)}
.ucp-chipWarn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 11%,transparent)}
.ucp-chevron{display:grid;place-items:center;flex:none;color:var(--dsw-alias-label-secondary)}
.ucp-panel{margin-top:6px;display:flex;flex-direction:column;gap:10px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);max-height:min(70vh,640px);overflow:auto}
.ucp-stack{display:flex;flex-direction:column;gap:9px}
.ucp-h{font-size:13px;font-weight:600;min-width:0;overflow-wrap:anywhere}
.ucp-muted{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.ucp-small{font-size:11.5px}
.ucp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ucp-grow{flex:1;min-width:0}
.ucp-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.ucp-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:6px 11px;font:inherit;font-size:12px;line-height:1.4;cursor:pointer;text-decoration:none;transition:border-color .15s ease,background-color .15s ease,color .15s ease}
.ucp-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2)}
.ucp-btn:disabled{opacity:.55;cursor:default}
.ucp-btnPrimary{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-layer-1));font-weight:600}
.ucp-btnPrimary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,var(--dsw-alias-bg-layer-1));border-color:var(--dsw-alias-brand-primary)}
.ucp-btnSmall{min-height:28px;padding:4px 9px;font-size:11.5px}
.ucp-btnLink{border-color:transparent;background:transparent;color:var(--dsw-alias-brand-primary);padding:4px 5px}
.ucp-btnLink:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);border-color:transparent}
.ucp-disclosure{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:28px;padding:4px 0;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.ucp-disclosure .ucp-muted{font-size:11.5px}
.ucp-field{display:flex;flex-direction:column;gap:4px}
.ucp-label,.ucp-listHead{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.ucp-select{width:100%;min-width:0;min-height:32px;appearance:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:7px 9px;font:inherit;font-size:12.5px}
.ucp-select:disabled{opacity:.6}
.ucp-userRow{display:flex;align-items:center;gap:8px;min-width:0}
.ucp-avatar{display:grid;place-items:center;width:28px;height:28px;flex:none;border-radius:50%;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent);font-weight:650;font-size:12px}
.ucp-userText{display:flex;flex-direction:column;min-width:0;flex:1}
.ucp-userName{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ucp-userSchool{font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ucp-wait{display:flex;align-items:flex-start;gap:9px;padding:9px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 28%,var(--dsw-alias-border-l1));border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent)}
.ucp-wait .ucp-spinner{margin-top:2px}
.ucp-loadingBox{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:12px}
.ucp-summary{display:flex;flex-direction:column;gap:7px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.ucp-summaryTop{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.ucp-summaryTop .ucp-muted{font-size:11.5px;white-space:nowrap}
.ucp-progress{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;border:1px solid var(--dsw-alias-border-l1)}
.ucp-progressFill{height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transition:width .25s ease}
.ucp-progressFillSuccess{background:var(--dsw-alias-state-success-primary)}
.ucp-metaRow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ucp-metaSpacer{flex:1}
.ucp-banner{padding:9px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 36%,var(--dsw-alias-border-l1));border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent)}
.ucp-banner .ucp-h{color:var(--dsw-alias-state-success-primary);margin-bottom:2px}
.ucp-error{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,var(--dsw-alias-border-l1));border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.5}
.ucp-errorText{flex:1;min-width:0;overflow-wrap:anywhere}
.ucp-list{list-style:none;display:flex;flex-direction:column;gap:5px;margin:0;padding:0}
.ucp-pendingScroll{padding-right:2px;margin-top:5px}
.ucp-unitTitle{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);margin:7px 1px 1px;letter-spacing:.01em}
.ucp-unitTitle:first-child{margin-top:1px}
.ucp-task{display:flex;align-items:center;gap:8px;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);min-width:0}
.ucp-taskDone{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 6%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 24%,var(--dsw-alias-border-l1))}
.ucp-taskMain{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.ucp-taskName{font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ucp-taskMeta{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.ucp-tag{display:inline-flex;align-items:center;padding:2px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.45;white-space:nowrap}
.ucp-tagWarn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent)}
.ucp-tagSuccess{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,transparent)}
.ucp-tagUnit{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent);font-weight:600}
.ucp-check{display:grid;place-items:center;width:18px;height:18px;flex:none;border-radius:50%;color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent)}
.ucp-media{display:flex;flex-direction:column;gap:6px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base)}
.ucp-mediaTop{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ucp-mediaTop .ucp-muted{font-size:11.5px;white-space:nowrap;font-variant-numeric:tabular-nums}
.ucp-logs{display:flex;flex-direction:column;gap:5px}
.ucp-logList{padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.ucp-logRow{display:flex;align-items:flex-start;gap:6px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);padding:1px 0}
.ucp-logTime{flex:none;font-variant-numeric:tabular-nums;opacity:.85}
.ucp-logDot{flex:none;color:var(--dsw-alias-state-idle-primary);line-height:1.35}
.ucp-logText{min-width:0;overflow-wrap:anywhere}
.ucp-logError{color:var(--dsw-alias-state-error-primary)}
.ucp-logSuccess{color:var(--dsw-alias-state-success-primary)}
.ucp-logSuccess .ucp-logDot,.ucp-logError .ucp-logDot{color:currentColor}
.ucp-footer{display:flex;flex-direction:column;gap:4px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}
.ucp-boundary{font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.ucp-auto{display:flex;flex-direction:column;gap:7px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.ucp-autoTop{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ucp-autoStatus{font-size:12px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.ucp-autoNote{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.ucp-autoResults{display:flex;flex-direction:column;gap:4px;padding-top:5px;border-top:1px solid var(--dsw-alias-border-l1)}
.ucp-autoResult{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary);min-width:0}
.ucp-autoResultName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.ucp-quiz{display:flex;flex-direction:column;gap:7px;padding:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1));border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-base))}
.ucp-quizList{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:3px;font-size:11.5px;line-height:1.5}
.ucp-quizItem{overflow-wrap:anywhere}
.ucp-quizOptions{margin:2px 0 0;padding-left:14px;color:var(--dsw-alias-label-secondary)}
.ucp-quizText{max-height:150px;overflow:auto;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:11.5px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.ucp-textarea{width:100%;min-height:110px;resize:vertical;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:8px 9px;font:12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace}
.ucp-textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.ucp-spinner{display:inline-block;width:12px;height:12px;flex:none;border:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);border-top-color:var(--dsw-alias-brand-primary);border-radius:50%;animation:ucpSpin .8s linear infinite}
.ucp-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@keyframes ucpSpin{to{transform:rotate(360deg)}}
@media (max-width:720px){.ucp-barSub{display:none}.ucp-bar{padding:8px 10px}.ucp-panel{padding:10px}}
@media (prefers-reduced-motion:reduce){.ucp-spinner{animation:none}.ucp-progressFill{transition:none}}
.ucp-root{max-width:980px;margin:8px auto 0;font-size:13px;line-height:1.55}
.ucp-bar{position:relative;gap:11px;padding:10px 14px;border-radius:14px;background:linear-gradient(120deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 54%,color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,var(--dsw-alias-bg-layer-1)));box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);transition:border-color .18s ease,box-shadow .18s ease,background-color .18s ease}
.ucp-bar:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 34%,var(--dsw-alias-border-l1));box-shadow:0 4px 16px color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent)}
.ucp-bar::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 1px 0 color-mix(in srgb,#fff 22%,transparent)}
.ucp-barIcon{width:34px;height:34px;border-radius:10px;background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent),color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}
.ucp-barText{gap:2px}
.ucp-barTitle{font-size:14px;font-weight:650;letter-spacing:.1px}
.ucp-barSub{font-size:11.5px;opacity:.92}
.ucp-chip{gap:6px;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:550;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 82%,transparent)}
.ucp-chip::before{content:"";width:5px;height:5px;flex:none;border-radius:50%;background:currentColor;opacity:.75}
.ucp-chevron{width:24px;height:24px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 70%,transparent)}
.ucp-panel{margin-top:8px;gap:12px;padding:14px;border-radius:16px;background:linear-gradient(180deg,var(--dsw-alias-bg-layer-1),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 38%,var(--dsw-alias-bg-layer-1)));max-height:min(76vh,700px);box-shadow:0 12px 32px color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent),0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 28%,transparent) transparent}
.ucp-panel::-webkit-scrollbar{width:8px;height:8px}
.ucp-panel::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 24%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}
.ucp-panel::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 40%,transparent);background-clip:padding-box}
.ucp-stack{gap:10px}
.ucp-h{font-size:13.5px;font-weight:650;letter-spacing:.1px}
.ucp-muted{line-height:1.6}
.ucp-btn{min-height:32px;border-radius:9px;padding:6px 12px;font-weight:500;background:var(--dsw-alias-bg-layer-1);box-shadow:0 1px 1px color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);transition:border-color .16s ease,background-color .16s ease,color .16s ease,box-shadow .16s ease,transform .08s ease}
.ucp-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l2))}
.ucp-btn:active:not(:disabled){transform:translateY(1px)}
.ucp-btnPrimary{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,var(--dsw-alias-border-l1));background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,var(--dsw-alias-bg-layer-1)),color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-1)));box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent),inset 0 1px 0 color-mix(in srgb,#fff 20%,transparent)}
.ucp-btnPrimary:hover:not(:disabled){background:linear-gradient(180deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-bg-layer-1)),color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-1)));border-color:var(--dsw-alias-brand-primary)}
.ucp-btnSmall{min-height:28px;padding:4px 10px;font-size:11.5px;border-radius:8px}
.ucp-btnLink{box-shadow:none;background:transparent;padding:4px 7px}
.ucp-select{min-height:36px;border-radius:10px;padding:8px 10px;transition:border-color .16s ease,box-shadow .16s ease}
.ucp-select:hover:not(:disabled){border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l2))}
.ucp-userRow{padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,var(--dsw-alias-bg-layer-1))}
.ucp-avatar{width:32px;height:32px;font-size:13px;background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent),color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}
.ucp-userName{font-size:13px}
.ucp-wait{padding:10px 11px;border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,transparent)}
.ucp-loadingBox{padding:9px 11px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 35%,transparent)}
.ucp-summary{gap:9px;padding:12px;border-radius:13px;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,var(--dsw-alias-border-l1));background:linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-base)),var(--dsw-alias-bg-base) 58%)}
.ucp-summaryTop{align-items:center}
.ucp-summaryTop .ucp-h{font-size:14px}
.ucp-summaryStats{display:flex;align-items:center;gap:7px;flex-wrap:wrap;justify-content:flex-end}
.ucp-summaryPct{display:inline-flex;align-items:center;padding:2px 8px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-brand-primary);font-size:11.5px;font-weight:650;font-variant-numeric:tabular-nums}
.ucp-progress{height:9px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 85%,var(--dsw-alias-border-l1));box-shadow:inset 0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.ucp-progressFill{background:linear-gradient(90deg,var(--dsw-alias-brand-primary),color-mix(in srgb,var(--dsw-alias-brand-primary) 72%,#fff));transition:width .3s cubic-bezier(.22,.8,.36,1)}
.ucp-progressFillSuccess{background:linear-gradient(90deg,var(--dsw-alias-state-success-primary),color-mix(in srgb,var(--dsw-alias-state-success-primary) 72%,#fff))}
.ucp-metaRow{gap:7px}
.ucp-banner{padding:10px 11px;border-radius:11px;background:linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent),color-mix(in srgb,var(--dsw-alias-state-success-primary) 5%,transparent))}
.ucp-error{padding:9px 11px;border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent)}
.ucp-update{display:flex;flex-direction:column;gap:7px;padding:10px 11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1));border-radius:11px;background:linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent),color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,transparent))}
.ucp-update .ucp-h{color:var(--dsw-alias-brand-primary)}
.ucp-list{gap:6px}
.ucp-pendingScroll{margin-top:6px}
.ucp-unitTitle{display:flex;align-items:center;gap:8px;margin:10px 1px 3px;font-size:11px;font-weight:650;letter-spacing:.3px;color:var(--dsw-alias-label-secondary)}
.ucp-unitTitle::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--dsw-alias-border-l1),transparent)}
.ucp-task{padding:8px 10px;border-radius:10px;transition:border-color .16s ease,box-shadow .16s ease,background-color .16s ease}
.ucp-task:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1));box-shadow:0 2px 10px color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);background:color-mix(in srgb,var(--dsw-alias-bg-base) 92%,var(--dsw-alias-brand-primary) 4%)}
.ucp-taskDone{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 6%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 22%,var(--dsw-alias-border-l1))}
.ucp-taskName{font-size:12.5px;font-weight:550}
.ucp-taskMeta{gap:6px}
.ucp-tag{padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:500;line-height:1.4;letter-spacing:.1px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 78%,transparent)}
.ucp-tagKind{color:color-mix(in srgb,var(--dsw-alias-label-primary) 62%,var(--dsw-alias-label-secondary));background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 62%,transparent)}
.ucp-tagUnit{font-weight:600;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent)}
.ucp-tagSuccess{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,transparent)}
.ucp-tagWarn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,transparent)}
.ucp-tagRedo{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);font-weight:600}
.ucp-check{width:20px;height:20px}
.ucp-media{padding:10px 11px;border-radius:11px;background:linear-gradient(180deg,var(--dsw-alias-bg-base),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 32%,var(--dsw-alias-bg-base)))}
.ucp-logs{gap:6px}
.ucp-logList{padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent);max-height:156px;overflow:auto;scrollbar-width:thin}
.ucp-logList::-webkit-scrollbar{width:6px}
.ucp-logList::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 24%,transparent);border-radius:999px}
.ucp-logRow{gap:6px;padding:2px 0;line-height:1.55}
.ucp-logRow + .ucp-logRow{border-top:1px solid color-mix(in srgb,var(--dsw-alias-border-l1) 55%,transparent);padding-top:4px}
.ucp-logTime{opacity:.72}
.ucp-logDot{font-size:9px;line-height:1.7}
.ucp-footer{gap:6px;padding-top:10px}
.ucp-boundary{padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 38%,transparent);font-size:10.8px;line-height:1.6}
.ucp-auto{gap:8px;padding:12px;border-radius:13px;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,var(--dsw-alias-border-l1));background:linear-gradient(155deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-base)),var(--dsw-alias-bg-base) 48%)}
.ucp-autoTop{gap:9px}
.ucp-autoStatus{display:flex;align-items:center;gap:7px;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 50%,transparent);font-size:12px;font-weight:500;line-height:1.45}
.ucp-statusDot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--dsw-alias-label-secondary);opacity:.65}
.ucp-autoStatusRunning .ucp-statusDot{background:var(--dsw-alias-brand-primary);opacity:1;animation:ucpPulse 1.4s ease-in-out infinite}
.ucp-autoStatusRunning{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent)}
.ucp-autoStatusText{min-width:0;overflow-wrap:anywhere}
.ucp-autoNote{padding-left:8px;border-left:2px solid color-mix(in srgb,var(--dsw-alias-border-l2) 80%,transparent);line-height:1.6}
.ucp-autoResults{gap:5px;padding-top:8px}
.ucp-autoResult{padding:5px 7px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 36%,transparent);gap:6px;font-size:11.5px}
.ucp-autoResult:hover{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 58%,transparent)}
.ucp-quiz{gap:8px;padding:12px;border-radius:13px;background:linear-gradient(150deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-base)),var(--dsw-alias-bg-base) 55%);box-shadow:0 2px 12px color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent)}
.ucp-quizText{padding:8px 10px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 62%,transparent);line-height:1.6}
.ucp-textarea{min-height:120px;border-radius:10px;padding:9px 10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 42%,var(--dsw-alias-bg-base));font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;transition:border-color .16s ease,box-shadow .16s ease}
.ucp-textarea:focus-visible{outline:none;border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent)}
.ucp-spinner{width:13px;height:13px}
.ucp-hours{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 20%,var(--dsw-alias-border-l1));background:linear-gradient(155deg,color-mix(in srgb,var(--dsw-alias-state-warn-primary) 5%,var(--dsw-alias-bg-base)),var(--dsw-alias-bg-base) 48%)}
.ucp-hoursRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ucp-input{width:128px;min-height:30px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:5px 8px;font:inherit;font-size:12px}
.ucp-input:disabled{opacity:.6}
.ucp-checkRow{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary);cursor:pointer}
.ucp-checkRow input{accent-color:var(--dsw-alias-brand-primary)}
.ucp-shutdown{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 36%,var(--dsw-alias-border-l1));border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);font-size:12px;color:var(--dsw-alias-state-warn-primary)}
@keyframes ucpPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.55}}
@media (max-width:720px){.ucp-root{margin-top:6px}.ucp-bar{gap:9px;padding:9px 11px;border-radius:13px}.ucp-panel{padding:11px;border-radius:14px;max-height:78vh}.ucp-summaryTop{align-items:flex-start;flex-direction:column;gap:4px}.ucp-summaryStats{justify-content:flex-start}.ucp-userRow{flex-wrap:wrap}.ucp-task{align-items:flex-start}.ucp-autoResult{flex-wrap:wrap}.ucp-autoResultName{flex-basis:100%;white-space:normal}}
@media (prefers-reduced-motion:reduce){.ucp-autoStatusRunning .ucp-statusDot{animation:none}}
`;

    function interpolate(template, params) {
      return String(template).replace(/\{(\w+)\}/g, (_, key) => params && params[key] !== undefined ? String(params[key]) : '');
    }

    function translate(tRaw, key, params, fallback) {
      let value = tRaw(key);
      if (typeof value !== 'string' || value === key) value = fallback !== undefined ? fallback : key;
      return params ? interpolate(value, params) : value;
    }

    function formatTime(iso) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      const pad = (value) => String(value).padStart(2, '0');
      return pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
    }

    function formatDuration(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const secs = total % 60;
      const pad = (value) => String(value).padStart(2, '0');
      return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
    }

    function BarIcon() {
      return h('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4 5.5c2.8-.7 5.4-.2 8 1.5 2.6-1.7 5.2-2.2 8-1.5v12.3c-2.8-.5-5.4 0-8 1.7-2.6-1.7-5.2-2.2-8-1.7V5.5Z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M9.4 11.1l1.9 1.9 3.5-4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    function Chevron({ up }) {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    function Spinner() {
      return h('span', { className: 'ucp-spinner', 'aria-hidden': true });
    }

    function CheckIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M5 12.5l4.3 4.3L19 7', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    function ProgressBar({ value, label, success }) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      return h('div', {
        className: 'ucp-progress',
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': pct,
      }, h('div', { className: 'ucp-progressFill' + (success ? ' ucp-progressFillSuccess' : ''), style: { width: pct + '%' } }));
    }

    function Panel({ tRaw, sessionId }) {
      const [state, setState] = useState(null);
      const [open, setOpen] = useState(false);
      const [busy, setBusy] = useState(null);
      const [error, setError] = useState(null);
      const [visible, setVisible] = useState(30);
      const [openingId, setOpeningId] = useState(null);
      const [booting, setBooting] = useState(true);
      const [quizAnswers, setQuizAnswers] = useState('');
      const [quizError, setQuizError] = useState(null);
      const [hoursMinutes, setHoursMinutes] = useState('');
      const [shutdownAfterClose, setShutdownAfterClose] = useState(false);
      const [fullScoreOpt, setFullScoreOpt] = useState(false);
      const manualRef = useRef(false);
      const pollRef = useRef(false);
      const handledEnded = useRef(new Set());
      const idRef = useRef(null);
      if (!idRef.current) idRef.current = 'ucp-' + Math.random().toString(36).slice(2, 9);
      const panelId = idRef.current + '-panel';
      const selectId = idRef.current + '-course';

      const T = (key, params, fallback) => translate(tRaw, key, params, fallback);
      const errorText = (entry) => {
        if (!entry) return '';
        const key = 'error.' + entry.code;
        return translate(tRaw, key, undefined, entry.message || entry.code || '');
      };
      const toneClass = (entry) => {
        if (entry.tone === 'error' || entry.code === 'operationFailed') return ' ucp-logError';
        if (entry.tone === 'success' || entry.code === 'allDone') return ' ucp-logSuccess';
        return '';
      };
      const logText = (entry) => {
        let value = null;
        if (entry.code === 'operationFailed' && entry.params?.code) {
          const errorKey = 'error.' + entry.params.code;
          const translated = tRaw(errorKey);
          if (typeof translated === 'string' && translated !== errorKey) value = translated;
        }
        if (!value) {
          const key = 'log.' + entry.code;
          value = tRaw(key);
          if (typeof value !== 'string' || value === key) value = entry.params?.message || entry.code;
        }
        return interpolate(value, entry.params || {});
      };
      const kindLabel = (kind) => {
        const key = kind === 'media' ? 'kindMedia' : kind === 'quiz' ? 'kindQuiz' : kind === 'vocabulary' ? 'kindVocab' : kind === 'reading' ? 'kindReading' : 'kindOther';
        return T(key);
      };
      const answersTemplate = (snapshot) => {
        const obj = {};
        for (const group of snapshot?.choices || []) obj[group.id] = '';
        for (const blank of snapshot?.blanks || []) obj[blank.id] = '';
        return JSON.stringify(obj, null, 2);
      };
      const autoPhaseText = (auto) => {
        if (!auto) return '';
        const name = auto.taskName || '';
        switch (auto.phase) {
          case 'starting': return T('autoPhaseStarting');
          case 'opening': return T('autoPhaseOpening', { name });
          case 'watching': return T('autoPhaseWatching', { name });
          case 'reading': return T('autoPhaseReading', { name });
          case 'quiz': return T('autoPhaseQuiz', { name });
          case 'vocab-practice': return T('autoPhaseVocabPractice', { name });
          case 'solving': return T('autoPhaseSolving', { name });
          case 'submitting': return T('autoPhaseSubmitting', { name });
          case 'needs-answer': return T('autoPhaseNeedsAnswer', { name });
          case 'dsh-waiting': return T('autoPhaseDshWaiting', { name });
          case 'done': return T('autoPhaseDone');
          case 'finished': return T('autoPhaseFinished');
          case 'stopped': return T('autoPhaseStopped');
          case 'failed': return T('autoPhaseFailed');
          case 'error': return T('autoPhaseError', { name });
          case 'verify-needed': return T('autoPhaseVerifyNeeded', { name });
          case 'media-timeout': return T('autoPhaseMediaTimeout', { name });
          case 'media-stalled': return T('autoPhaseMediaStalled', { name });
          case 'apply-incomplete': return T('autoPhaseApplyIncomplete', { name });
          case 'submit-failed': return T('autoPhaseSubmitFailed', { name });
          default: return '';
        }
      };
      const resultLabel = (status) => {
        if (status === 'done') return T('autoResultDone');
        if (status === 'verify-needed') return T('autoResultVerifyNeeded');
        if (status === 'manual-or-unsupported') return T('autoResultManual');
        if (status === 'mobile-skipped') return T('autoResultMobile');
        if (status === 'failed' || status === 'error') return T('autoResultFailed');
        return T('autoResultOther');
      };
      const hoursPhaseText = (hours) => {
        if (!hours) return '';
        switch (hours.phase) {
          case 'starting': return T('hoursPhaseStarting');
          case 'running': return T('hoursPhaseRunning', { unit: hours.unitLabel ? hours.unitLabel + ' · ' : '', name: hours.taskName || '' });
          case 'stopping': return T('hoursStopping');
          case 'stopped': return T('hoursPhaseStopped');
          case 'finished': return T('hoursPhaseFinished');
          case 'failed': return T('hoursPhaseFailed');
          default: return '';
        }
      };
      const autoResultHint = (item) => item?.detail?.message ? item.name + ' · ' + item.detail.message : item?.name || '';

      async function loadState() {
        setBooting(true);
        setError(null);
        try {
          const response = await fetch(API + '/state?bootstrap=1');
          const payload = await response.json().catch(() => null);
          if (payload && payload.ok && payload.state) setState(payload.state);
          else setError((payload && payload.error) || { code: 'E_FETCH', message: 'HTTP ' + response.status });
        } catch (failure) {
          setError({ code: 'E_FETCH', message: String(failure?.message || failure) });
        } finally {
          setBooting(false);
        }
      }

      useEffect(() => { loadState(); }, []);

      async function pollState() {
        try {
          const response = await fetch(API + '/state');
          const payload = await response.json().catch(() => null);
          if (payload && payload.ok && payload.state) setState(payload.state);
        } catch {}
      }

      async function request(action, payload = {}, options = {}) {
        if (options.silent) {
          if (manualRef.current || pollRef.current) return null;
          pollRef.current = true;
        } else {
          if (manualRef.current) return null;
          manualRef.current = true;
          setBusy(action);
          setError(null);
        }
        try {
          const response = await fetch(API + '/action', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(Object.assign({ action, quiet: Boolean(options.silent) }, payload, sessionId ? { sessionId } : {})),
          });
          const body = await response.json().catch(() => null);
          if (body && body.state) setState(body.state);
          if (!response.ok || !body || body.ok === false) {
            const failure = (body && body.error) || { code: 'E_FETCH', message: 'HTTP ' + response.status };
            if (!options.silent) setError(failure);
            return body;
          }
          if (!options.silent) setError(null);
          return body;
        } catch (failure) {
          if (!options.silent) setError({ code: 'E_FETCH', message: String(failure?.message || failure) });
          return null;
        } finally {
          if (options.silent) pollRef.current = false;
          else {
            manualRef.current = false;
            setBusy(null);
          }
        }
      }

      const awaiting = Boolean(state && state.awaitingLogin);
      useEffect(() => {
        if (!awaiting) return undefined;
        const timer = setInterval(() => { request('login/check', {}, { silent: true }); }, 2600);
        return () => clearInterval(timer);
      }, [awaiting]);

      // Keep the bar's status fresh while the learner studies in the Edge window, even
      // when this dock is collapsed. The panel component stays mounted while collapsed.
      const autoRefresh = Boolean(state && state.loggedIn && state.selectedCourseId);
      useEffect(() => {
        if (!autoRefresh) return undefined;
        const timer = setInterval(() => { request('refresh', {}, { silent: true }); }, 30000);
        return () => clearInterval(timer);
      }, [autoRefresh]);

      useEffect(() => {
        if (open && state && state.loggedIn && state.selectedCourseId) {
          request('refresh', {}, { silent: true });
        }
      }, [open]);

      const autoLive = Boolean(state && state.auto && (state.auto.running || state.auto.phase === 'dsh-waiting' || state.auto.phase === 'submitting'));
      useEffect(() => {
        if (!autoLive) return undefined;
        const timer = setInterval(pollState, 1500);
        return () => clearInterval(timer);
      }, [autoLive]);

      const hoursLive = Boolean(state && state.hours && (state.hours.running || state.hours.phase === 'starting' || state.hours.phase === 'stopping' || (state.hours.shutdown && state.hours.shutdown.scheduled && !state.hours.shutdown.cancelled)));
      useEffect(() => {
        if (!hoursLive) return undefined;
        const timer = setInterval(pollState, 1000);
        return () => clearInterval(timer);
      }, [hoursLive]);

      const pendingQuizId = state && state.auto && state.auto.pendingQuiz ? state.auto.pendingQuiz.taskId : null;
      useEffect(() => {
        if (!pendingQuizId) return;
        setQuizAnswers(answersTemplate(state.auto.pendingQuiz.snapshot));
        setQuizError(null);
      }, [pendingQuizId]);

      const updatePending = Boolean(state && state.update && !state.update.checkedAt && !state.update.dismissed);
      useEffect(() => {
        if (!updatePending) return undefined;
        const timer = setInterval(pollState, 3000);
        return () => clearInterval(timer);
      }, [updatePending]);

      const mediaKind = state && state.currentTask ? state.currentTask.kind : null;
      // Poll the managed player continuously for the selected course, including while it
      // sits on an exercise page. That lets hash navigation remap the current task (and
      // resume video progress) even after the learner navigates inside the Edge window.
      const playerPoll = Boolean(state && state.loggedIn && state.selectedCourseId);
      useEffect(() => {
        if (!playerPoll) return undefined;
        const timer = setInterval(async () => {
          const result = await request('media', {}, { silent: true });
          const primary = result?.state?.media?.primary;
          const endedId = result?.state?.currentTask?.id;
          if (primary && primary.ended && endedId && !handledEnded.current.has(endedId)) {
            handledEnded.current.add(endedId);
            await request('refresh', {}, { silent: true });
          }
        }, 1800);
        return () => clearInterval(timer);
      }, [playerPoll]);

      function handleSelectCourse(event) {
        const courseId = event.target.value;
        if (!courseId || courseId === state?.selectedCourseId) return;
        setVisible(30);
        request('course/select', { courseId });
      }

      async function handleOpenTask(taskId) {
        setOpeningId(taskId);
        try { await request('task/open', { taskId }); } finally { setOpeningId(null); }
      }

      function handleAutoStart() {
        setQuizError(null);
        request('auto/start', { rate: 2, fullScore: fullScoreOpt });
      }

      function handleAutoStop() {
        request('auto/stop');
      }

      function handleHoursStart() {
        request('hours/start', { minutes: hoursMinutes, shutdown: shutdownAfterClose });
      }

      function handleHoursStop() {
        request('hours/stop');
      }

      function handleHoursCancelShutdown() {
        request('hours/shutdown/cancel');
      }

      async function handleQuizSubmit() {
        let parsed;
        try { parsed = JSON.parse(quizAnswers); } catch {
          setQuizError(T('quizInvalidJson'));
          return;
        }
        setQuizError(null);
        const result = await request('quiz/answer', { answers: parsed });
        if (result && result.ok === false && result.error) setQuizError(errorText(result.error));
      }

      function handleCloseWindow() {
        if (!window.confirm(T('confirmClose'))) return;
        request('browser/close');
      }

      function dismissError() {
        setError(null);
        setState((previous) => previous ? Object.assign({}, previous, { error: null }) : previous);
      }

      const isTaskComplete = (task) => Boolean(task) && (task.complete === true || Number(task.pass || 0) > 0 || Number(task.pass2 || 0) > 0);
      // 已通过（pass/pass2=1）的任务不再进入待完成列表：平台对重复提交会计 0 分，
      // 低分仅作提示，不作为重新作答的依据。
      const pending = state && Array.isArray(state.tasks) ? state.tasks.filter((task) => task.required && !isTaskComplete(task)) : [];
const fullScoreCandidates = state && Array.isArray(state.tasks) ? state.tasks.filter((task) => task.required && task.kind === 'quiz' && isTaskComplete(task) && task.score !== null && task.score !== undefined && Number(task.score) < 100) : [];
      const totalRequired = state?.requiredTotal || 0;
      const doneRequired = state?.requiredDone || 0;
      const progressPct = totalRequired > 0 ? Math.round((doneRequired / totalRequired) * 100) : 0;
      const displayError = error || state?.error || null;
      const latestLog = state?.logs?.length ? state.logs[state.logs.length - 1] : null;
      const userName = state?.user?.name || '';
      const avatarChar = (userName || 'U').trim().slice(0, 1).toUpperCase();

      let chipText = T('statusLoading');
      let chipClass = 'ucp-chip';
      if (state) {
        if (state.completion) {
          chipText = T('statusComplete');
          chipClass += ' ucp-chipSuccess';
        } else if (state.awaitingLogin) {
          chipText = T('statusAwaitingLogin');
          chipClass += ' ucp-chipWarn';
        } else if (!state.loggedIn) {
          chipText = T('statusDisconnected');
        } else if (state.selectedCourseId) {
          chipText = T('statusCourseProgress', { done: doneRequired, total: totalRequired });
          chipClass += ' ucp-chipBrand';
        } else {
          chipText = T('statusSignedIn');
          chipClass += ' ucp-chipBrand';
        }
      }

      const children = [];
      if (displayError) {
        children.push(h('div', { className: 'ucp-error', role: 'alert', key: 'error' },
          h('span', { className: 'ucp-errorText' }, T('errorTitle') + ': ' + errorText(displayError)),
          h('button', { type: 'button', className: 'ucp-btn ucp-btnLink ucp-btnSmall', onClick: dismissError, 'aria-label': T('dismiss') }, '×'),
        ));
      }

      const updateInfo = state && state.update ? state.update : null;
      if (updateInfo && updateInfo.available && !updateInfo.dismissed) {
        children.push(h('div', { className: 'ucp-update', role: 'status', key: 'update' },
          h('div', { className: 'ucp-updateTop' },
            h('div', { className: 'ucp-updateText' },
              h('div', { className: 'ucp-h' }, T('updateAvailableTitle', { latest: updateInfo.latest })),
              h('div', { className: 'ucp-muted ucp-small' }, T('updateAvailableBody', { current: updateInfo.current, latest: updateInfo.latest })),
            ),
          ),
          h('div', { className: 'ucp-actions' },
            h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnPrimary', onClick: () => request('update/install'), disabled: Boolean(busy) },
              busy === 'update/install' ? h(Fragment, null, h(Spinner), T('updateInstalling')) : T('updateNow'),
            ),
            h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnLink', onClick: () => request('update/dismiss'), disabled: Boolean(busy) }, T('updateDismiss')),
          ),
        ));
      } else if (updateInfo && updateInfo.error) {
        // 检查失败（如网络无法访问 GitHub）时给出提示与手动重试入口，避免一次失败被长时间缓存。
        children.push(h('div', { className: 'ucp-update', role: 'status', key: 'updateError' },
          h('div', { className: 'ucp-muted ucp-small' }, T('updateCheckFailed', { error: updateInfo.error })),
          h('div', { className: 'ucp-actions' },
            h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall', onClick: () => request('update/check'), disabled: Boolean(busy) },
              busy === 'update/check' ? h(Fragment, null, h(Spinner), T('updateChecking')) : T('updateCheckNow'),
            ),
          ),
        ));
      }

      if (!state) {
        children.push(h('div', { className: 'ucp-loadingBox', key: 'loading', role: 'status' },
          booting
            ? h(Fragment, null, h(Spinner), T('loading'))
            : h('button', { type: 'button', className: 'ucp-btn ucp-btnPrimary ucp-btnSmall', onClick: loadState }, T('retryLoad')),
        ));
      } else if (!state.loggedIn) {
        children.push(h('div', { className: 'ucp-stack', key: 'login' },
          h('div', null,
            h('div', { className: 'ucp-h' }, T('loginTitle')),
            h('div', { className: 'ucp-muted' }, T('loginIntro')),
          ),
          state.awaitingLogin ? h('div', { className: 'ucp-wait', role: 'status' },
            h(Spinner),
            h('div', null,
              h('div', { className: 'ucp-h' }, T('waitingTitle')),
              h('div', { className: 'ucp-muted' }, T('waitingBody')),
              h('div', { className: 'ucp-muted' }, T('waitingHint')),
            ),
          ) : null,
          h('div', { className: 'ucp-actions' },
            state.awaitingLogin
              ? h('button', { type: 'button', className: 'ucp-btn ucp-btnPrimary', onClick: () => request('login/check'), disabled: Boolean(busy) },
                busy === 'login/check' ? h(Fragment, null, h(Spinner), T('checkingNow')) : T('checkNow'),
              )
              : h('button', { type: 'button', className: 'ucp-btn ucp-btnPrimary', onClick: () => request('login/start'), disabled: Boolean(busy) },
                busy === 'login/start' ? h(Fragment, null, h(Spinner), T('openingLogin')) : T('openLogin'),
              ),
          ),
          h('div', { className: 'ucp-muted ucp-small' }, T('loginPrivacy')),
        ));
      } else {
        children.push(h('div', { className: 'ucp-userRow', key: 'user' },
          h('span', { className: 'ucp-avatar', 'aria-hidden': true }, avatarChar),
          h('div', { className: 'ucp-userText' },
            h('span', { className: 'ucp-userName' }, userName || T('studentFallback')),
            state.user?.school ? h('span', { className: 'ucp-userSchool' }, state.user.school) : null,
          ),
          h('button', { type: 'button', className: 'ucp-btn ucp-btnLink ucp-btnSmall', onClick: () => request('courses/refresh'), disabled: Boolean(busy) },
            busy === 'courses/refresh' ? T('refreshingCourses') : T('refreshCourses'),
          ),
        ));

        if (!state.courses || state.courses.length === 0) {
          children.push(h('div', { className: 'ucp-stack', key: 'nocourses' },
            h('div', { className: 'ucp-muted' }, T('noCourses')),
          ));
        } else {
          children.push(h('div', { className: 'ucp-stack', key: 'courses' },
            h('div', { className: 'ucp-field' },
              h('label', { className: 'ucp-label', htmlFor: selectId }, T('chooseTitle')),
              h('select', {
                id: selectId,
                className: 'ucp-select',
                value: state.selectedCourseId || '',
                onChange: handleSelectCourse,
                disabled: Boolean(busy),
              },
                h('option', { value: '', disabled: true }, T('selectPlaceholder')),
                ...state.courses.map((course) => h('option', { key: course.id, value: course.id },
                  T('courseOption', { name: course.name, finished: course.finished, total: course.total }),
                )),
              ),
            ),
            h('div', { className: 'ucp-muted ucp-small' }, T('chooseHint')),
          ));
        }

        if (busy === 'course/select') {
          children.push(h('div', { className: 'ucp-loadingBox', key: 'selecting', role: 'status' }, h(Spinner), T('selectingCourse')));
        }

        if (state.selectedCourseId) {
          children.push(h('div', { className: 'ucp-summary', key: 'summary' },
            h('div', { className: 'ucp-summaryTop' },
              h('div', { className: 'ucp-h' }, T('requiredSummary', { done: doneRequired, total: totalRequired })),
              h('div', { className: 'ucp-summaryStats' },
                h('span', { className: 'ucp-summaryPct' }, progressPct + '%'),
                h('span', { className: 'ucp-muted' }, T('remaining', { count: pending.length })),
              ),
            ),
            h(ProgressBar, {
              value: totalRequired > 0 ? (doneRequired / totalRequired) * 100 : 0,
              label: T('requiredSummary', { done: doneRequired, total: totalRequired }),
              success: Boolean(state.completion),
            }),
            h('div', { className: 'ucp-metaRow' },
              h('span', { className: 'ucp-metaSpacer' }),
              h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnLink', onClick: () => request('update/check'), disabled: Boolean(busy), title: T('updateCheckNow') },
                busy === 'update/check' ? h(Fragment, null, h(Spinner), T('updateChecking')) : T('updateCheckNow'),
              ),
              h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall', onClick: () => request('refresh'), disabled: Boolean(busy) },
                busy === 'refresh' ? h(Fragment, null, h(Spinner), T('refreshingProgress')) : T('refreshProgress'),
              ),
              pending.length > 0 ? h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnPrimary', onClick: () => request('task/next'), disabled: Boolean(busy) },
                busy === 'task/next' ? h(Fragment, null, h(Spinner), T('openingNext')) : T('openNext'),
              ) : null,
            ),
            h('div', { className: 'ucp-muted ucp-small' }, T('courseDataNote')),
            state.completion ? h('div', { className: 'ucp-banner', role: 'status', key: 'donebanner' },
              h('div', { className: 'ucp-h' }, T('allDoneTitle')),
              h('div', { className: 'ucp-muted' }, T('allDoneBody')),
            ) : null,
          ));

          const auto = state.auto || {};
          const ai = state.ai || {};
          const dsh = state.dsh || {};
          const autoMedia = auto.media;
          const autoResults = Array.isArray(auto.results) ? auto.results.slice(-5).reverse() : [];
          const quiz = auto.pendingQuiz || null;
          const autoStoppable = Boolean(auto.running || auto.phase === 'dsh-waiting' || auto.phase === 'needs-answer');
          const autoStatusText = auto.running && auto.stopRequested ? T('autoStopping') : autoPhaseText(auto);
          children.push(h('div', { className: 'ucp-auto', key: 'auto' },
            h('div', { className: 'ucp-autoTop' },
              h('div', { className: 'ucp-h' }, T('autoTitle')),
              autoStoppable
                ? h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall', onClick: handleAutoStop, disabled: Boolean(busy) && busy !== 'auto/stop' },
                  busy === 'auto/stop' ? T('autoStopping') : T('autoStop'))
                : h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnPrimary', onClick: handleAutoStart, disabled: Boolean(busy) || Boolean(quiz) || (pending.length === 0 && !(fullScoreOpt && fullScoreCandidates.length > 0)) },
                  T('autoStart')),
            ),
            h('label', { className: 'ucp-muted ucp-small ucp-fullScoreOption', title: T('fullScoreHint'), style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: fullScoreOpt, disabled: Boolean(busy) || autoStoppable, onChange: (ev) => setFullScoreOpt(Boolean(ev.target.checked)) }),
              T('fullScoreRedo') + ' · ' + T('fullScoreOptionCount', { count: fullScoreCandidates.length }),
            ),
            h('div', { className: 'ucp-autoStatus' + (auto.running ? ' ucp-autoStatusRunning' : ''), role: 'status' },
              h('span', { className: 'ucp-statusDot', 'aria-hidden': true }),
              h('span', { className: 'ucp-autoStatusText' }, autoStatusText),
            ),
            autoMedia && autoMedia.duration > 0 ? h('div', { className: 'ucp-mediaTop' },
              h('span', { className: 'ucp-muted' }, autoMedia.tag === 'video' ? T('mediaVideo') : T('mediaAudio')),
              h('span', { className: 'ucp-muted' }, formatDuration(autoMedia.currentTime) + ' / ' + formatDuration(autoMedia.duration) + ' · ' + (autoMedia.ended ? T('mediaEnded') : autoMedia.paused ? T('mediaPaused') : T('mediaPlaying'))),
            ) : null,
            autoMedia && autoMedia.duration > 0 ? h(ProgressBar, {
              value: (autoMedia.currentTime / autoMedia.duration) * 100,
              label: T('autoTitle'),
              success: Boolean(autoMedia.ended),
            }) : null,
            auto.detail && auto.detail.totalSeconds ? h('div', { className: 'ucp-muted ucp-small' }, formatDuration(auto.detail.elapsedSeconds) + ' / ' + formatDuration(auto.detail.totalSeconds)) : null,
            h('div', { className: 'ucp-autoNote' }, T('autoIdleHint')),
            h('div', { className: 'ucp-autoNote' }, ai.configured
              ? T('autoAiReady', { model: ai.model })
              : dsh.promptAvailable && dsh.sessionBound
                ? T('autoDshReady')
                : T('autoDshMissing')),
            autoResults.length ? h('div', { className: 'ucp-autoResults' },
              h('div', { className: 'ucp-muted ucp-small' }, T('autoResultsTitle')),
              autoResults.map((item, index) => h('div', { className: 'ucp-autoResult', key: item.taskId + '-' + (item.at || index) },
                h('span', { className: 'ucp-autoResultName', title: autoResultHint(item) }, (item.unitLabel ? item.unitLabel + ' · ' : '') + item.name),
                h('span', { className: 'ucp-tag' + (item.status === 'done' ? ' ucp-tagSuccess' : item.status === 'manual-or-unsupported' ? '' : ' ucp-tagWarn') }, resultLabel(item.status)),
                item.progress && item.progress.score !== undefined && item.progress.score !== null
                  ? h('span', { className: 'ucp-tag' + (Number(item.progress.score) < 60 ? ' ucp-tagWarn' : ' ucp-tagSuccess'), title: item.progress.scoreText || '' }, T('scoreTag', { score: Math.round(Number(item.progress.score)) }))
                  : null,
              )),
            ) : null,
          ));

          const hours = state.hours || {};
          const shutdownInfo = hours.shutdown || {};
          const hoursRunning = Boolean(hours.running || hours.phase === 'starting' || hours.phase === 'stopping');
          const hoursStatus = hoursPhaseText(hours);
          const shutdownPending = Boolean(shutdownInfo.scheduled && !shutdownInfo.cancelled);
          const hoursError = hours.error || null;
          const shutdownError = shutdownInfo.error || null;
          children.push(h('div', { className: 'ucp-auto ucp-hours', key: 'hours' },
            h('div', { className: 'ucp-autoTop' },
              h('div', { className: 'ucp-h' }, T('hoursTitle')),
              hoursRunning
                ? h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall', onClick: handleHoursStop, disabled: Boolean(busy) && busy !== 'hours/stop' },
                  busy === 'hours/stop' ? T('hoursStopping') : T('hoursStop'))
                : h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnPrimary', onClick: handleHoursStart, disabled: Boolean(busy) || Boolean(auto.running) },
                  T('hoursStart')),
            ),
            !hoursRunning ? h('div', { className: 'ucp-hoursRow' },
              h('label', { className: 'ucp-checkRow' },
                h('span', { className: 'ucp-label' }, T('hoursMinutesLabel')),
                h('input', {
                  className: 'ucp-input',
                  type: 'number',
                  min: 1,
                  max: 1440,
                  step: 1,
                  value: hoursMinutes,
                  placeholder: T('hoursMinutesPlaceholder'),
                  onChange: (event) => setHoursMinutes(event.target.value),
                  disabled: Boolean(busy),
                }),
              ),
              h('label', { className: 'ucp-checkRow' },
                h('input', {
                  type: 'checkbox',
                  checked: shutdownAfterClose,
                  onChange: (event) => setShutdownAfterClose(event.target.checked),
                  disabled: Boolean(busy),
                }),
                h('span', null, T('hoursShutdownLabel')),
              ),
            ) : null,
            hoursStatus ? h('div', { className: 'ucp-autoStatus' + (hoursRunning ? ' ucp-autoStatusRunning' : ''), role: 'status' },
              h('span', { className: 'ucp-statusDot', 'aria-hidden': true }),
              h('span', { className: 'ucp-autoStatusText' }, hoursStatus),
            ) : null,
            hoursRunning || hours.elapsedSeconds > 0 ? h('div', { className: 'ucp-muted ucp-small' },
              T('hoursElapsed', { elapsed: formatDuration(hours.elapsedSeconds) })
                + (hoursRunning && hours.remainingSeconds !== null && hours.remainingSeconds !== undefined ? ' · ' + T('hoursRemaining', { remaining: formatDuration(hours.remainingSeconds) }) : '')
                + (hours.activityCount ? ' · ' + T('hoursActivityCount', { count: hours.activityCount }) : ''),
            ) : null,
            h('div', { className: 'ucp-autoNote' }, T('hoursIdleHint')),
            hoursError ? h('div', { className: 'ucp-error', role: 'alert' }, h('span', { className: 'ucp-errorText' }, T('hoursError', { message: errorText(hoursError) }))) : null,
            shutdownPending ? h('div', { className: 'ucp-shutdown', role: 'status' },
              h('span', { className: 'ucp-grow' }, T('hoursShutdownScheduled', { seconds: shutdownInfo.remainingSeconds })),
              h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall', onClick: handleHoursCancelShutdown, disabled: Boolean(busy) },
                busy === 'hours/shutdown/cancel' ? T('hoursShutdownCancelling') : T('hoursShutdownCancel')),
            ) : null,
            !shutdownPending && shutdownInfo.cancelled ? h('div', { className: 'ucp-muted ucp-small' }, T('hoursShutdownCancelled')) : null,
            shutdownError ? h('div', { className: 'ucp-error', role: 'alert' }, h('span', { className: 'ucp-errorText' }, T('hoursShutdownError', { message: errorText(shutdownError) }))) : null,
          ));

          if (quiz) {
            const quizSnap = quiz.snapshot || {};
            children.push(h('div', { className: 'ucp-quiz', key: 'quiz' },
              h('div', { className: 'ucp-h' }, T('quizTitle')),
              h('div', { className: 'ucp-muted' }, (quiz.unitLabel ? quiz.unitLabel + ' · ' : '') + (quiz.title || quiz.taskName || '')),
              quizSnap.materialText ? h('div', null,
                h('div', { className: 'ucp-label' }, T('quizMaterial')),
                h('div', { className: 'ucp-quizText' }, quizSnap.materialText),
              ) : null,
              quizSnap.mainText ? h('details', null,
                h('summary', { className: 'ucp-muted ucp-small' }, T('quizMaterial')),
                h('div', { className: 'ucp-quizText' }, quizSnap.mainText),
              ) : null,
              quiz.askedDsh ? h('div', { className: 'ucp-muted ucp-small' }, T('quizDshWaitingHint')) : null,
              h('div', { className: 'ucp-muted ucp-small' }, T('quizHint')),
              (quizSnap.choices || []).length ? h('div', null,
                h('div', { className: 'ucp-label' }, T('quizChoices')),
                h('ul', { className: 'ucp-quizList' }, (quizSnap.choices || []).map((group) => h('li', { className: 'ucp-quizItem', key: group.id },
                  h('div', null, group.id + (group.kind === 'dropdown' ? ' · ' + T('quizDropdownHint') : group.multiHint ? ' · ' + T('quizMultiHint') : '') + ' · ' + (group.prompt || '')),
                  h('ul', { className: 'ucp-quizOptions' }, (group.options || []).map((option) => h('li', { key: option.key }, option.key + '. ' + option.text))),
                ))),
              ) : null,
              (quizSnap.blanks || []).length ? h('div', null,
                h('div', { className: 'ucp-label' }, T('quizBlanks')),
                h('ul', { className: 'ucp-quizList' }, (quizSnap.blanks || []).map((blank) => h('li', { className: 'ucp-quizItem', key: blank.id },
                  blank.id + (blank.placeholder ? ' (' + blank.placeholder + ')' : '') + ' · ' + (blank.prompt || ''),
                ))),
              ) : null,
              h('label', { className: 'ucp-label' }, T('quizAnswersLabel')),
              h('textarea', {
                className: 'ucp-textarea',
                value: quizAnswers,
                onChange: (event) => setQuizAnswers(event.target.value),
                rows: 8,
                spellCheck: false,
              }),
              quizError ? h('div', { className: 'ucp-error', role: 'alert' }, h('span', { className: 'ucp-errorText' }, quizError)) : null,
              h('div', { className: 'ucp-actions' },
                h('button', { type: 'button', className: 'ucp-btn ucp-btnSmall ucp-btnPrimary', onClick: handleQuizSubmit, disabled: Boolean(busy) },
                  busy === 'quiz/answer' ? h(Fragment, null, h(Spinner), T('quizSubmitting')) : T('quizSubmit')),
              ),
            ));
          }

          if (state.currentTask && (mediaKind === 'media' || state.media?.primary)) {
            const primary = state.media?.primary;
            children.push(h('div', { className: 'ucp-media', key: 'media' },
              h('div', { className: 'ucp-h' }, T('currentTask') + ': ' + (state.currentTask.unitLabel ? state.currentTask.unitLabel + ' · ' : '') + state.currentTask.name),
              primary && primary.duration > 0 ? h(Fragment, null,
                h('div', { className: 'ucp-mediaTop' },
                  h('span', { className: 'ucp-muted' }, primary.tag === 'video' ? T('mediaVideo') : T('mediaAudio')),
                  h('span', { className: 'ucp-muted' }, formatDuration(primary.currentTime) + ' / ' + formatDuration(primary.duration) + ' · ' + (primary.ended ? T('mediaEnded') : primary.paused ? T('mediaPaused') : T('mediaPlaying'))),
                ),
                h(ProgressBar, {
                  value: (primary.currentTime / primary.duration) * 100,
                  label: primary.tag === 'video' ? T('mediaVideo') : T('mediaAudio'),
                  success: Boolean(primary.ended),
                }),
              ) : h('div', { className: 'ucp-muted' }, T('mediaNotReady')),
            ));
          }

          const pendingChildren = [];
          let lastUnit = null;
          for (const task of pending.slice(0, visible)) {
            if (task.unitTitle && task.unitTitle !== lastUnit) {
              pendingChildren.push(h('li', { className: 'ucp-unitTitle', key: 'unit-' + task.unit }, (task.unitLabel && task.unitTitle && task.unitTitle !== task.unitLabel ? task.unitLabel + ' · ' : '') + task.unitTitle));
              lastUnit = task.unitTitle;
            }
            pendingChildren.push(h('li', { className: 'ucp-task', key: task.id },
              h('div', { className: 'ucp-taskMain' },
                h('div', { className: 'ucp-taskName', title: task.title }, task.name),
                h('div', { className: 'ucp-taskMeta' },
                  task.unitLabel || task.unitTitle ? h('span', { className: 'ucp-tag ucp-tagUnit', title: task.unitTitle || task.unitLabel }, task.unitLabel || task.unitTitle) : null,
                  h('span', { className: 'ucp-tag ucp-tagKind' }, kindLabel(task.kind)),
                  task.likelyManual ? h('span', { className: 'ucp-tag ucp-tagWarn' }, T('manualHint')) : null,
                ),
              ),
              h('button', {
                type: 'button',
                className: 'ucp-btn ucp-btnSmall ucp-btnPrimary',
                onClick: () => handleOpenTask(task.id),
                disabled: Boolean(busy),
                'aria-label': T('openTaskAria', { name: task.name }),
              }, openingId === task.id ? h(Fragment, null, h(Spinner), T('openingTask')) : T('openTask')),
            ));
          }

          children.push(h('div', { key: 'pending' },
            h('div', { className: 'ucp-listHead' }, T('pendingTitle', { count: pending.length })),
            pending.length === 0
              ? h('div', { className: 'ucp-muted' }, T(totalRequired === 0 ? 'noRequired' : 'noPending'))
              : h('div', { className: 'ucp-pendingScroll' },
                h('ul', { className: 'ucp-list' }, pendingChildren),
                pending.length > visible ? h('button', { type: 'button', className: 'ucp-btn ucp-btnLink ucp-btnSmall', onClick: () => setVisible((value) => value + 30) },
                  T('showMore', { count: pending.length - visible }),
                ) : null,
              ),
          ));

        }
      }

      if (state) {
        const logs = (state.logs || []).slice(-8).reverse();
        children.push(h('div', { className: 'ucp-logs', key: 'logs' },
          h('div', { className: 'ucp-listHead' }, T('logsTitle')),
          logs.length === 0
            ? h('div', { className: 'ucp-muted' }, T('noLogs'))
            : h('div', { className: 'ucp-logList' }, logs.map((entry) => h('div', { key: entry.id, className: 'ucp-logRow' + toneClass(entry) },
              h('span', { className: 'ucp-logTime' }, formatTime(entry.at)),
              h('span', { className: 'ucp-logDot', 'aria-hidden': true }, '•'),
              h('span', { className: 'ucp-logText' }, logText(entry)),
            ))),
        ));
        children.push(h('div', { className: 'ucp-footer', key: 'footer' },
          h('div', { className: 'ucp-boundary' }, T('boundaryNote')),
          state.browser?.running ? h('div', { className: 'ucp-actions' },
            h('button', { type: 'button', className: 'ucp-btn ucp-btnLink ucp-btnSmall', onClick: handleCloseWindow, disabled: Boolean(busy) }, T('closeWindow')),
          ) : null,
        ));
      }

      return h('div', { className: 'ucp-root' },
        h('style', null, CSS),
        h('button', {
          type: 'button',
          className: 'ucp-bar',
          onClick: () => setOpen((value) => !value),
          'aria-expanded': open,
          'aria-controls': panelId,
          'aria-label': T('toggleAria') + ' · ' + T('title') + ' · ' + chipText,
          'aria-busy': Boolean(busy),
        },
          h('span', { className: 'ucp-barIcon' }, h(BarIcon)),
          h('span', { className: 'ucp-barText' },
            h('span', { className: 'ucp-barTitle' }, T('title')),
            h('span', { className: 'ucp-barSub' }, T('tagline')),
          ),
          h('span', { className: 'ucp-barSpacer' }),
          busy ? h(Spinner) : null,
          h('span', { className: chipClass }, chipText),
          h('span', { className: 'ucp-chevron' }, h(Chevron, { up: open })),
        ),
        open ? h('section', { id: panelId, className: 'ucp-panel', 'aria-label': T('panelAria'), 'aria-busy': Boolean(busy) }, ...children) : null,
        h('span', { className: 'ucp-sr', 'aria-live': 'polite' }, latestLog ? logText(latestLog) : ''),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.locale;
        ctx.effect(() => locale.register(NS, { zh, en }), 'unipus-study-companion: locale');
        const boundT = locale.bind(NS);

        function Entry({ sessionId }) {
          const [, setRevision] = useState(0);
          useEffect(() => locale.subscribe(() => setRevision((value) => value + 1)), []);
          return h(Panel, { tRaw: boundT, sessionId });
        }

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'unipus-study-companion',
          order: 30,
        }, Entry));
      },
    };
  },
});
