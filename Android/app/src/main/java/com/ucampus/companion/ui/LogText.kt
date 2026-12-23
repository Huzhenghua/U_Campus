package com.ucampus.companion.ui

/** 日志 code → 中文文案（对应 Windows 端 lang-zh.mjs 的 log.* 字典）。 */
object LogText {
  private val MAP = mapOf(
    "appReady" to "客户端已就绪",
    "loginOpened" to "已打开 U校园登录窗口，请在「学习」页完成登录",
    "loginAwaiting" to "尚未检测到登录态，请在「学习」页完成 SSO 登录",
    "loggedIn" to "登录成功",
    "coursesLoaded" to "课程已加载：{count} 个教程",
    "courseSelected" to "已选择课程：{name}",
    "configSaved" to "AI 配置已保存",
    "configImported" to "AI 配置导入成功",
    "configImportFailed" to "配置导入失败：不是合法的 ai.json",
    "aiAnswered" to "AI 已返回答案",
    "aiFailed" to "AI 作答失败：{detail}",
    "answerEmpty" to "请先粘贴题目内容",
    "sessionExpired" to "登录已失效（HTTP {status}），请重新登录",
    "networkFailed" to "请求课程列表失败 {detail}",
    "webNotReady" to "学习窗口尚未就绪，请先打开「学习」页",
    "autoStarted" to "开始自动学习：{name}",
    "autoOpening" to "正在打开学习页：{name}",
    "autoInventory" to "必修队列已加载：待完成 {pending} 项，已完成 {done} 项",
    "autoTaskDone" to "任务完成：{name}",
    "autoTaskSkipped" to "任务跳过（未确认完成）：{name}",
    "autoTaskFailed" to "任务异常：{name} {detail}",
    "autoTaskReload" to "学习页卡在初始化，已刷新重试：{name}",
    "autoAiFailed" to "AI 作答失败：{detail}",
    "autoApplied" to "答案已填入（成功 {applied} 处，失败 {failed} 处）",
    "autoSubmitted" to "已提交：{name}",
    "autoSubmitFailed" to "提交按钮未找到：{name}",
    "autoMobileOnly" to "手机端专用任务，已跳过：{name}",
    "autoManualTask" to "需要人工完成的任务，已跳过：{name}",
    "autoManualSkipped" to "手动接管已跳过：{name}",
    "autoQuizEmpty" to "题目内容为空，已跳过：{name}",
    "autoStopped" to "自动学习已停止",
    "autoFinished" to "自动学习完成，必修任务已全部处理",
    "autoNeedCourse" to "请先登录并选择课程",
    "autoNeedLogin" to "登录信息缺失，请先在「学习」页完成登录",
    "refreshTasksCalled" to "开始刷新任务目录（ssoId={ssoId}, courseId={courseId}）",
    "refreshBusy" to "跳过本次刷新：{detail}",
    "updateChecking" to "正在检查更新…",
    "updateAvailable" to "发现新版本 {version}（当前 {current}）",
    "updateLatest" to "已是最新版本（{version}）",
    "updateNoRelease" to "暂无 Android 客户端 Release（当前 {version}）",
    "updateFailed" to "检查更新失败：{detail}",
    "vocabPracticeStarted" to "开始词汇学练：{name}",
    "vocabPracticeDone" to "词汇学练完成：{name}",
    "vocabPracticeFailed" to "词汇学练未通过校验：{name}",
    "hoursStarted" to "开始刷课时：{name}（{unit}）",
    "hoursStopping" to "正在停止刷课时…",
    "hoursStopped" to "已停止刷课时，累计 {elapsed}",
    "hoursTimerFinished" to "刷课时定时结束，累计 {elapsed}",
    "hoursTaskError" to "刷课时出错：{detail}",
    "hoursIdleDismissed" to "已关闭挂机提示：{name}",
    "hoursMediaResumed" to "已恢复暂停的媒体：{name}",
    "hoursPageRestored" to "页面被重定向，已重新打开任务页：{name}",
    "hoursTaskReload" to "学习页卡在初始化，已强制刷新解卡：{name}",
    "keepAliveWarning" to "后台保活未就绪（电池优化 {battery} · 通知权限 {notify}），锁屏后可能被系统冻结，请到「设置 → 后台保活」放行",
    "hoursNoTask" to "暂无可刷课时的必修任务，请先刷新课程进度",
    "hoursAutoBusy" to "自动学习进行中，无法开始刷课时",
    "autoHoursBusy" to "刷课时进行中，无法开始自动学习",
  "tasksLoaded" to "必修任务已刷新：共 {count} 项，待完成 {pending} 项",
    "tasksFailed" to "刷新必修任务失败：{detail}",
  )

  fun text(code: String, params: Map<String, String>): String {
    val template = MAP[code] ?: return code
    var out = template
    for ((key, value) in params) out = out.replace("{$key}", value)
    return out
  }
}
