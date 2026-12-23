package com.ucampus.companion.automation

import com.ucampus.companion.core.AnswerProvider
import com.ucampus.companion.core.AiConfig
import com.ucampus.companion.core.AutoState
import com.ucampus.companion.core.CompanionState
import com.ucampus.companion.core.ConfigStore
import com.ucampus.companion.core.CourseParser
import com.ucampus.companion.core.LogBus
import com.ucampus.companion.core.PendingQuiz
import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.core.UpdateChecker
import com.ucampus.companion.core.UpdateInfo
import com.ucampus.companion.driver.AutomationDriver
import android.content.Context
import android.os.PowerManager
import android.webkit.CookieManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import org.json.JSONObject

/**
 * 移动端状态机（第二阶段 MVP）。
 * 与 Windows 端 service.mjs 共用同一套接口与 Provider 语义，但把自动化面收敛为：
 * 打开学习窗口 → 检测登录 → 拉课程/进度 → AI 辅助作答。
 * 自动播放/自动答题/词汇学练留待 WebView 驱动接入后实现（driver 已留出 evaluate/fetch）。
 */
class CompanionService(
  private val driver: AutomationDriver,
  private val provider: AnswerProvider,
  private val configStore: ConfigStore,
  private val logBus: LogBus,
  private val cookieHeader: () -> String,
  private val appVersion: String = "",
  private val appContext: Context? = null,
) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private val _state = MutableStateFlow(
    CompanionState(aiConfig = configStore.loadAi(), update = UpdateInfo(currentVersion = appVersion)),
  )
  val state: StateFlow<CompanionState> = _state

  private var authJwt: String = ""
  private var userSsoId: String = ""
  private var userSchoolId: String = "0"
  /** 刷新任务目录串行化：避免页面切换时多次并发刷新共用同一个 WebView（fetch 被导航打断 → HTTP 0）。 */
  private val refreshMutex = Mutex()

  private val autoLoop = AutoLoop(
    driver = driver,
    provider = provider,
    logSink = { code, params, tone -> log(code, params, tone) },
    onState = { auto -> _state.update { it.copy(auto = auto) } },
    onQuiz = { quiz -> _state.update { it.copy(pendingQuiz = quiz) } },
    onTasks = { tasks -> _state.update { it.copy(tasks = tasks) } },
  )

  private val hoursLoop = HoursLoop(
    driver = driver,
    logSink = { code, params, tone -> log(code, params, tone) },
    onState = { hours -> _state.update { it.copy(hours = hours) } },
    appContext = appContext,
  )

  private fun log(code: String, params: Map<String, String> = emptyMap(), tone: String = "info") {
    logBus.add(code, params, tone)
  }

  /** 打开 U校园移动端首页（首次会让用户在 WebView 里完成 SSO 登录）。 */
  fun openLogin() {
    scope.launch {
      _state.update { it.copy(awaitingLogin = true) }
      try {
        driver.open(APP_HOME)
        log("loginOpened")
        checkLogin()
      } catch (error: Exception) {
        _state.update { it.copy(awaitingLogin = false) }
        log("webNotReady", tone = "error")
      }
    }
  }

  /** 直接打开学习窗口（「打开登录窗口」按钮走这里：切到学习页而不是弹新窗口）。 */
  fun openLearnPage() {
    scope.launch {
      val target = if (_state.value.loggedIn) COURSE_MANAGEMENT else APP_HOME
      _state.update { it.copy(awaitingLogin = !it.loggedIn) }
      runCatching { driver.open(target) }
        .onSuccess { log("loginOpened") }
        .onFailure { log("webNotReady", tone = "error") }
    }
  }

  /** 检测登录态；已登录就顺带拉课程。 */
  fun checkLogin() {
    scope.launch {
      val info = detectUserInfo()
      if (info == null) {
        log("loginAwaiting")
        _state.update { it.copy(loggedIn = false) }
        return@launch
      }
      val newSsoId = info.optString("ssoId", "")
      // 检测账号是否切换：清空旧账号的进度数据，防止显示他人进度
      if (userSsoId.isNotBlank() && newSsoId != userSsoId) {
        hoursLoop.stop()
        _state.update {
          it.copy(tasks = emptyList(), pendingQuiz = null, selectedCourseId = "", courses = emptyList())
        }
        // 播放器会话凭据属于旧账号，必须一起清掉，否则会用旧 token 读进度
        driver.clearPlayerAuth()
        log("accountSwitched", mapOf("oldSsoId" to userSsoId, "newSsoId" to newSsoId))
      }
      userSsoId = newSsoId
      userSchoolId = info.optString("schoolId", info.optString("school", "0")).ifBlank { "0" }
      _state.update {
        it.copy(
          loggedIn = true,
          awaitingLogin = false,
          userName = info.optString("name", ""),
          userSchool = info.optString("schName", ""),
        )
      }
      log("loggedIn")
      refreshCourses()
    }
  }

  fun refreshCourses() {
    scope.launch {
      val headers = appHeaders()
      val result = runCatching { driver.fetch(COURSE_LIST, headers = headers) }.getOrNull()
      if (result == null || result.status == 0) {
        log("networkFailed", mapOf("detail" to (result?.error ?: "")), "error")
        return@launch
      }
      if (result.status != 200) {
        log("sessionExpired", mapOf("status" to result.status.toString()), "warn")
        _state.update { it.copy(loggedIn = false) }
        return@launch
      }
      val courses = runCatching { CourseParser.parse(JSONObject(result.text)) }.getOrDefault(emptyList())
      _state.update { current ->
        val keep = courses.any { it.id == current.selectedCourseId }
        current.copy(courses = courses, selectedCourseId = if (keep) current.selectedCourseId else "")
      }
      log("coursesLoaded", mapOf("count" to courses.size.toString()))

      // 关键：如果当前未选课程且有课程，自动选第一门并刷新任务进度，保持与账号状态同步
      if (_state.value.selectedCourseId.isBlank() && courses.isNotEmpty()) {
        selectCourse(courses.first().id)
      } else if (_state.value.selectedCourseId.isNotBlank()) {
        // 已选课程：顺带刷新任务进度，保持进度与账号状态同步
        refreshTasks()
      }
    }
  }

  fun selectCourse(courseId: String) {
    if (courseId != _state.value.selectedCourseId) hoursLoop.stop()
    _state.update { it.copy(selectedCourseId = courseId, tasks = emptyList(), pendingQuiz = null) }
    // 选课后自动刷新任务目录，确保进度与账号状态同步
    if (_state.value.loggedIn && userSsoId.isNotBlank()) {
      refreshTasks()
    }
    val name = _state.value.courses.firstOrNull { it.id == courseId }?.name.orEmpty()
    log("courseSelected", mapOf("name" to name))
  }

  /** 打开课程的课程管理页，方便用户在 WebView 里手动学习。 */
  fun openCourseManagement() {
    scope.launch {
      runCatching { driver.open(COURSE_MANAGEMENT) }
        .onFailure { log("webNotReady", tone = "error") }
    }
  }

  // ---- 自动学习 ----

  fun startAuto(rate: Double? = null, maxMinutes: Int? = null) {
    val course = _state.value.courses.firstOrNull { it.id == _state.value.selectedCourseId }
    if (course == null) {
      log("autoNeedCourse", tone = "warn")
      return
    }
    if (userSsoId.isBlank()) {
      log("autoNeedLogin", tone = "warn")
      return
    }
    if (autoLoop.running) return
    if (hoursLoop.running) {
      log("autoHoursBusy", tone = "warn")
      return
    }
    log("autoStarted", mapOf("name" to course.name))
    autoLoop.start(course, userSsoId, rate ?: 2.0, maxMinutes ?: 240)
  }

  fun stopAuto() = autoLoop.stop()

  // ---- 刷课时 ----

  /** 开始刷课时：随机挑一个必修任务页驻留，minutes 为定时分钟数（null 表示不限时）。 */
  fun startHours(minutes: Int? = null) {
    val course = _state.value.courses.firstOrNull { it.id == _state.value.selectedCourseId }
    if (course == null) {
      log("autoNeedCourse", tone = "warn")
      return
    }
    if (userSsoId.isBlank()) {
      log("autoNeedLogin", tone = "warn")
      return
    }
    if (autoLoop.running) {
      log("hoursAutoBusy", tone = "warn")
      return
    }
    if (hoursLoop.running) return
    if (_state.value.tasks.isEmpty()) {
      log("hoursNoTask", tone = "warn")
      return
    }
    requestIgnoreBatteryOptimizations()
    if (!hoursLoop.start(course, _state.value.tasks, minutes)) {
      log("hoursNoTask", tone = "warn")
    }
  }

  /** 未加入电池优化白名单时，弹出系统“忽略电池优化”授权，减少锁屏被冻结的概率。 */
  private fun requestIgnoreBatteryOptimizations() {
    val context = appContext?.applicationContext ?: return
    runCatching {
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      if (pm.isIgnoringBatteryOptimizations(context.packageName)) return
      val intent = android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
        data = android.net.Uri.parse("package:${context.packageName}")
        addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }
  }

  fun stopHours() = hoursLoop.stop()

  /** 手动接管：提交答案 JSON（文本可直接是 {"answers":{...}}）。 */
  fun submitManualAnswer(text: String) {
    val trimmed = text.trim()
    if (trimmed.isBlank()) {
      log("answerEmpty", tone = "warn")
      return
    }
    autoLoop.provideManualAnswer(trimmed)
  }

  fun skipPendingQuiz() {
    autoLoop.provideManualAnswer(null)
  }

  /** 只刷新任务目录（不启动自动学习），用于界面上的「刷新进度」。 */
  fun refreshTasks() {
    if (autoLoop.running) {
      // 自动学习期间播放器正在切换任务页，此时刷新会打开/打断当前页面导致 fetch 失败
      log("refreshBusy", mapOf("detail" to "自动学习进行中"), "warn")
      return
    }
    if (hoursLoop.running) {
      log("refreshBusy", mapOf("detail" to "刷课时进行中"), "warn")
      return
    }
    if (!refreshMutex.tryLock()) {
      // 上一次刷新还没结束（例如切换页面重复触发），直接跳过避免并发冲突
      log("refreshBusy", mapOf("detail" to "上一次刷新尚未结束"), "warn")
      return
    }
    scope.launch {
      try {
        doRefreshTasks()
      } finally {
        refreshMutex.unlock()
      }
    }
  }

  private suspend fun doRefreshTasks() {
    log("refreshTasksCalled", mapOf("ssoId" to userSsoId, "courseId" to _state.value.selectedCourseId))
    // 先重新检测登录态，确保 userSsoId 是当前账号的，防止进度跟账号不同步
    val info = detectUserInfo()
    if (info == null) {
      log("loginAwaiting")
      _state.update { it.copy(loggedIn = false) }
      return
    }
    val newSsoId = info.optString("ssoId", "")
    if (userSsoId.isNotBlank() && newSsoId != userSsoId) {
      // 账号已切换，清空旧数据
      _state.update { it.copy(tasks = emptyList(), pendingQuiz = null, selectedCourseId = "", courses = emptyList()) }
      // 播放器会话凭据属于旧账号，必须一起清掉，否则会用旧 token 读进度
      driver.clearPlayerAuth()
      log("accountSwitched", mapOf("oldSsoId" to userSsoId, "newSsoId" to newSsoId))
    }
    userSsoId = newSsoId
    userSchoolId = info.optString("schoolId", info.optString("school", "0")).ifBlank { "0" }
    _state.update {
      it.copy(
        loggedIn = true,
        awaitingLogin = false,
        userName = info.optString("name", ""),
        userSchool = info.optString("schName", ""),
      )
    }

    val course = _state.value.courses.firstOrNull { it.id == _state.value.selectedCourseId }
    if (course == null) {
      log("autoNeedCourse", tone = "warn")
      return
    }
    if (userSsoId.isBlank()) {
      log("autoNeedLogin", tone = "warn")
      return
    }
    runCatching {
      inspectCourse(course)
    }.onSuccess { tasks ->
      _state.update { it.copy(tasks = tasks) }
      log("tasksLoaded", mapOf("count" to tasks.size.toString(), "pending" to tasks.count { task -> !task.complete }.toString()))
    }.onFailure { error ->
      log("tasksFailed", mapOf("detail" to (error.message ?: "").take(140)), "error")
    }
  }

  /** 打开单个任务页（队列里点「打开」）。 */
  fun openTask(taskId: String) {
    val course = _state.value.courses.firstOrNull { it.id == _state.value.selectedCourseId } ?: return
    val task = _state.value.tasks.firstOrNull { it.id == taskId } ?: return
    scope.launch {
      runCatching { driver.open(Inventory.playerUrl(course, task.path)) }
        .onFailure { log("webNotReady", tone = "error") }
    }
  }

  /** 打开播放器根页并读取任务目录（不启动循环）。 */
  private suspend fun inspectCourse(course: com.ucampus.companion.core.CourseItem): List<TaskItem> {
    val current = driver.currentUrl()
    if (!current.contains("pc.html") || !current.contains(course.id)) {
      driver.open(Inventory.playerUrl(course))
      kotlinx.coroutines.delay(2500)
    }
    com.ucampus.companion.driver.PageLib.inject(driver)
    return Inventory.load(driver, course, userSsoId).tasks
  }

  fun saveAiConfig(config: AiConfig) {
    configStore.saveAi(config)
    _state.update { it.copy(aiConfig = config) }
    log("configSaved")
  }

  fun importAiConfig(text: String) {
    val parsed = configStore.importAiJson(text)
    if (parsed == null) {
      log("configImportFailed", tone = "error")
      return
    }
    _state.update { it.copy(aiConfig = parsed) }
    log("configImported")
  }

  fun exportAiConfig(): String = configStore.exportAiJson()

  fun updateQuestionDraft(text: String) {
    _state.update { it.copy(questionDraft = text) }
  }

  /** 手动接管：把题目文本交给 Provider 求解，结果以 JSON 形式展示。 */
  fun askAi() {
    val question = _state.value.questionDraft.trim()
    if (question.isEmpty()) {
      log("answerEmpty", tone = "warn")
      return
    }
    scope.launch {
      _state.update { it.copy(answering = true, answerError = "", answerJson = "") }
      val result = provider.solve(question)
      if (result.ok) {
        _state.update { it.copy(answering = false, answerJson = result.json) }
        log("aiAnswered")
      } else {
        _state.update { it.copy(answering = false, answerError = result.error) }
        log("aiFailed", mapOf("detail" to result.error.take(120)), "error")
      }
    }
  }

  fun clearLogs() = logBus.clear()

  /**
   * 检查 Android 客户端更新（与 DSH 插件更新通道分开，只识别 android-v* Release）。
   * 每次应用启动自动调用一次，设置页也可手动触发。
   */
  fun checkUpdate(manual: Boolean = false) {
    if (_state.value.update.checking) return
    scope.launch {
      _state.update { it.copy(update = it.update.copy(checking = true, error = "")) }
      if (manual) log("updateChecking")
      val result = UpdateChecker.check(appVersion)
      _state.update { it.copy(update = result.copy(checking = false)) }
      when {
        result.error.isNotBlank() ->
          log("updateFailed", mapOf("detail" to result.error.take(120)), "warn")
        result.hasUpdate ->
          log("updateAvailable", mapOf("version" to result.latestVersion, "current" to result.currentVersion))
        result.hasRelease ->
          log("updateLatest", mapOf("version" to result.currentVersion))
        else ->
          log("updateNoRelease", mapOf("version" to result.currentVersion))
      }
    }
  }

  // ---- 内部实现 ----

  /**
   * 三级兜底识别登录态：
   * 1) 直接靠 WebView 的 Cookie 调 user/info；
   * 2) 读页面 localStorage 里的 jwt 再带 Authorization 重试；
   * 3) 从 CookieManager 抓 jwt（非 HttpOnly 时可用）。
   *
   * Authorization 的取值格式与 Windows 端保持一致：user/info 与课程列表接口
   * 用的是 jwt 原值（不带 Bearer 前缀），只有 platform-entry 才需要 Bearer。
   */
  private suspend fun detectUserInfo(): JSONObject? {
    // 清除缓存的 JWT，强制重新从 Cookie/localStorage 获取当前账号信息，避免旧账号缓存
    authJwt = ""
    // 尝试多个 cookie 域，覆盖 SSO 签发在根域或主域的情况
    for (host in listOf("https://uai.unipus.cn", "https://unipus.cn", "https://sso.unipus.cn")) {
      val cookie = runCatching { CookieManager.getInstance().getCookie(host).orEmpty() }.getOrNull().orEmpty()
      val jwt = runCatching { JWT_IN_COOKIE.find(cookie)?.groupValues?.get(1) }.getOrNull()
      if (!jwt.isNullOrBlank()) {
        authJwt = stripBearer(jwt)
        fetchUserInfo(authJwt)?.let { return it }
      }
    }
    // 其次从页面 localStorage 读取 JWT
    val fromPage = driver.evaluate(LOCAL_JWT_EXPR)
    if (!fromPage.isNullOrBlank()) {
      authJwt = stripBearer(fromPage)
      fetchUserInfo(authJwt)?.let { return it }
    }
    // 最后尝试无 Authorization 的 Cookie 直连（部分环境服务端接受 cookie 凭据）
    fetchUserInfo("")?.let { return it }
    return null
  }

  private suspend fun fetchUserInfo(authorization: String): JSONObject? {
    val headers = mutableMapOf(
      "u-platform" to "2",
      "u-app-id" to "116",
      "Accept" to "application/json, text/plain, */*",
    )
    if (authorization.isNotBlank()) headers["Authorization"] = stripBearer(authorization)
    val result = runCatching { driver.fetch(APP_INFO, headers = headers) }.getOrNull() ?: return null
    if (result.status != 200) return null
    val json = runCatching { JSONObject(result.text) }.getOrNull() ?: return null
    return json.optJSONObject("value")?.optJSONObject("userInfo")
  }

  private fun appHeaders(): Map<String, String> {
    val headers = mutableMapOf(
      "u-platform" to "2",
      "u-app-id" to "116",
      "u-school" to userSchoolId,
      "u-openid" to userSsoId,
      "Accept" to "application/json, text/plain, */*",
      "Content-Type" to "application/json",
    )
    if (authJwt.isNotBlank()) headers["Authorization"] = stripBearer(authJwt)
    return headers
  }

  private fun normalizeJwt(raw: String): String =
    if (raw.startsWith("Bearer ", ignoreCase = true)) raw else "Bearer ${raw.trim()}"

  /** 去掉 Bearer 前缀，只保留 jwt 原值（与 Windows 端 appHeaders 一致）。 */
  private fun stripBearer(raw: String): String =
    raw.trim().removePrefix("Bearer ").removePrefix("bearer ").trim()

  private companion object {
    const val APP_HOME = "https://uai.unipus.cn/app/home"
    const val APP_INFO = "https://uai.unipus.cn/api/account/user/info"
    const val COURSE_LIST = "https://uai.unipus.cn/api/cmgt/course/getCourseListByStudent"
    const val COURSE_MANAGEMENT = "https://uai.unipus.cn/app/cmgt/course-management"

    val JWT_IN_COOKIE = Regex("(?:^|;)\\s*jwt=([^;]+)")
    val LOCAL_JWT_EXPR = """
      (function(){
        try{
          var persistent = JSON.parse(localStorage.getItem('PORTAL_STATE_PERSISTENT')||'{}');
          var token = JSON.parse(localStorage.getItem('__token')||'{}');
          return persistent.Authorization
            || (persistent.tokenInfo && persistent.tokenInfo.jwt)
            || token.jwt
            || '';
        }catch(e){ return ''; }
      })()
    """.trimIndent()
  }
}
