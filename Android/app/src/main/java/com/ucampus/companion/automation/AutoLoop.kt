package com.ucampus.companion.automation

import com.ucampus.companion.core.AnswerProvider
import com.ucampus.companion.core.AutoState
import com.ucampus.companion.core.CourseItem
import com.ucampus.companion.core.PendingQuiz
import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.driver.AutomationDriver
import com.ucampus.companion.driver.PageLib
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import kotlin.math.abs
import kotlin.random.Random

/**
 * 自动学习主循环（移动端），对应 Windows 端 runAutoLoop。
 * 规则同 2.23.0：只做未完成的必修、出错自动跳过、手机端题跳过、
 * 视频末尾随机 1-4s 快进、拟人停顿、完成后自动下一项。
 */
class AutoLoop(
  private val driver: AutomationDriver,
  private val provider: AnswerProvider,
  private val logSink: (code: String, params: Map<String, String>, tone: String) -> Unit,
  private val onState: (AutoState) -> Unit,
  private val onQuiz: (PendingQuiz?) -> Unit,
  private val onTasks: (List<TaskItem>) -> Unit,
) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private var job: Job? = null
  @Volatile private var stopped = false
  private var manualSlot: CompletableDeferred<String?>? = null
  private var tutorial: CourseItem? = null
  private var ssoId: String = ""
  private var token: String = ""
  private var courseVersion: Int = 0
  private var state = AutoState()

  val running: Boolean get() = job?.isActive == true

  private fun log(code: String, params: Map<String, String> = emptyMap(), tone: String = "info") {
    logSink(code, params, tone)
  }

  fun start(course: CourseItem, sessionSsoId: String, rate: Double, maxMinutes: Int) {
    if (running) return
    stopped = false
    tutorial = course
    ssoId = sessionSsoId
    state = AutoState(
      running = true,
      phase = "starting",
      startedAt = System.currentTimeMillis(),
      rate = rate,
    )
    onState(state)
    job = scope.launch {
      try {
        loop(course, rate, maxMinutes)
      } catch (cancel: CancellationException) {
        // 用户点「停止」会取消协程，属于正常停止，不能记成任务失败
        throw cancel
      } catch (error: Exception) {
        log("autoTaskFailed", mapOf("name" to "-", "detail" to (error.message ?: "").take(160)), "error")
        state = state.copy(running = false, phase = "failed", detail = error.message ?: "")
        onState(state)
      }
    }
  }

  fun stop() {
    stopped = true
    manualSlot?.complete(null)
    manualSlot = null
    job?.cancel()
    job = null
    state = state.copy(running = false, phase = "stopped", detail = "")
    onState(state)
    log("autoStopped", emptyMap(), "info")
  }

  /** 手动接管提交：json 为 null 表示跳过该题。 */
  fun provideManualAnswer(json: String?) {
    manualSlot?.complete(json)
    manualSlot = null
  }

  // ---- 主循环 ----

  private suspend fun loop(course: CourseItem, rate: Double, maxMinutes: Int) {
    val deadline = System.currentTimeMillis() + maxMinutes * 60_000L
    log("autoOpening", mapOf("name" to course.name))
    driver.open(Inventory.playerUrl(course))
    delay(3000)
    PageLib.inject(driver)

    val auth = driver.capturePlayerAuth(20_000)
    token = auth["x-annotator-auth-token"].orEmpty()
    if (token.isBlank()) {
      throw IllegalStateException("未拿到学习页会话信息，请在「学习」页打开课程后再开始")
    }
    val inventory = Inventory.load(driver, course, ssoId)
    courseVersion = inventory.courseVersion
    var tasks = inventory.tasks.toMutableList()
    onTasks(tasks)
    var pending = inventory.tasks.filter { !it.complete }
    val doneCount = inventory.tasks.count { it.complete }
    log("autoInventory", mapOf("pending" to pending.size.toString(), "done" to doneCount.toString()))
    publish { it.copy(phase = "idle", totalPending = pending.size, totalDone = doneCount) }
    if (pending.isEmpty()) { finish("done"); return }

    while (!stopped && System.currentTimeMillis() < deadline) {
      val task = pending.firstOrNull() ?: break
      publish {
        it.copy(
          taskId = task.id,
          taskName = task.name,
          phase = "opening",
          detail = "${task.unitLabel} · ${task.kindLabel}",
          mediaCurrent = 0.0,
          mediaDuration = 0.0,
        )
      }
      val handled = try {
        processTask(task, rate)
      } catch (cancel: CancellationException) {
        throw cancel
      } catch (error: Exception) {
        log("autoTaskFailed", mapOf("name" to task.name, "detail" to (error.message ?: "").take(160)), "error")
        null
      }

      val complete = handled ?: Inventory.leafComplete(driver, course, ssoId, task.unit, token, task.id) ?: false
      pending = pending.filterNot { it.id == task.id }
      if (complete) {
        // 标记任务完成并同步到 UI 任务列表，保持进度与账号状态同步
        tasks = tasks.map { if (it.id == task.id) it.copy(complete = true) else it }.toMutableList()
        onTasks(tasks)
        publish { it.copy(totalPending = pending.size, totalDone = it.totalDone + 1) }
        log("autoTaskDone", mapOf("name" to task.name))
      } else {
        publish { it.copy(totalPending = pending.size) }
        log("autoTaskSkipped", mapOf("name" to task.name), "warn")
      }
      // 完成后与下一项间隔 2–4.5s（对应插件拟人节奏）
      HumanPacing.pause(2000, 2500) { stopped }
    }

    if (stopped) return
    finish(if (pending.isEmpty()) "done" else "finished")
  }

  private suspend fun finish(phase: String) {
    publish { it.copy(running = false, phase = phase, detail = "") }
    log(if (phase == "done") "autoFinished" else "autoStopped", emptyMap(), "info")
  }

  private suspend fun processTask(task: TaskItem, rate: Double): Boolean? {
    return when (task.kind) {
      "media" -> {
        openTask(task)
        watchMedia(rate, task.path)
        true
      }
      "reading" -> {
        openTask(task)
        dwell(seconds = 120, expectedPath = task.path)
        true
      }
      "vocabulary" -> {
        openTask(task)
        traverseVocabulary(expectedPath = task.path)
        true
      }
      "quiz" -> {
        openTask(task)
        solveQuiz(task)
      }
      "vocab-practice" -> {
        // 词汇学练没有 PC 页面（播放器会提示“请用手机 APP”），直接走移动端接口完成
        val course = tutorial ?: error("course missing")
        publish { it.copy(phase = "reading", detail = "词汇学练") }
        log("vocabPracticeStarted", mapOf("name" to task.name))
        val passed = VocabPractice.complete(driver, course, ssoId, token, task, courseVersion) { stopped }
        if (stopped) throw CancellationException("已停止")
        if (passed) {
          log("vocabPracticeDone", mapOf("name" to task.name))
          true
        } else {
          log("vocabPracticeFailed", mapOf("name" to task.name), "warn")
          false
        }
      }
      else -> {
        if (task.likelyManual) {
          log("autoManualTask", mapOf("name" to task.name), "warn")
          false
        } else {
          openTask(task)
          delay(2500)
          true
        }
      }
    }
  }

  /** 打开任务对应的播放器页并等待渲染完成（对应 PC 端 gotoLeaf/openLeaf + waitPlayerReady）。 */
  private suspend fun openTask(task: TaskItem) {
    val course = tutorial ?: error("course missing")
    // 每次导航带一次性 `_r` 参数强制整页加载：平台的「学习时长」只记在整页加载那一刻
    // URL 里的小节上，只改 hash 的同文档跳转不换账本，时长会算到上一节上。
    fun taskUrl() = Inventory.taskPlayerUrl(course, task.path)
    driver.open(taskUrl())
    delay(1200)
    if (currentLeafPath() != task.path) {
      // 当前页面的路由同步可能覆盖 hash，再导航一次确保落到目标任务
      driver.open(taskUrl())
      delay(1200)
    }
    // 让 SPA 完成 hash 路由切换；过早刷新会被平台重置到 Unit 1 第一个视频
    delay(2500)
    PageLib.inject(driver)
    val quick = QuizSolver.snapshot(driver)
    if (quick == null || quick.optBoolean("initializing")) {
      // 平台从裸地址打开时会一直卡在“程序正在初始化”，hash 稳定后强制刷新解卡
      log("autoTaskReload", mapOf("name" to task.name), "warn")
      driver.reload()
      delay(4500)
    }
    var snap = waitPlayerReady(30_000)
    if (snap == null || !snap.optBoolean("isPlayer") || snap.optBoolean("initializing") || currentLeafPath() != task.path) {
      if (currentLeafPath() != task.path) {
        driver.open(taskUrl())
        delay(1800)
      }
      if (snap == null || !snap.optBoolean("isPlayer") || snap.optBoolean("initializing") || currentLeafPath() != task.path) {
        // 只在路由稳定后再刷新，并重新等待播放器就绪
        log("autoTaskReload", mapOf("name" to task.name), "warn")
        driver.reload()
        delay(4500)
        snap = waitPlayerReady(30_000)
      }
    }
    if (snap?.optBoolean("initializing") == true) {
      throw IllegalStateException("学习页面一直停在“程序正在初始化”")
    }
    // 部分学习提示弹窗会在正文渲染后稍晚出现
    delay(1200)
    repeat(4) {
      if (stopped) return
      val current = QuizSolver.snapshot(driver) ?: return@repeat
      if (!current.optBoolean("noticeVisible")) return@repeat
      QuizSolver.dismissNotice(driver) { stopped }
      delay(700)
    }
  }

  /** 等待播放器真正就绪（与 PC 端 waitPlayerReady 判定一致）。 */
  private suspend fun waitPlayerReady(timeoutMs: Long): JSONObject? {
    val started = System.currentTimeMillis()
    var last: JSONObject? = null
    while (!stopped && System.currentTimeMillis() - started < timeoutMs) {
      runCatching { PageLib.inject(driver) }
      val snap = QuizSolver.snapshot(driver)
      if (snap != null) {
        last = snap
        val mainText = snap.optString("mainText", "")
        val loadingTail = mainText == "加载中" || mainText.endsWith("加载中")
        if (snap.optBoolean("isPlayer") && !snap.optBoolean("initializing") &&
          mainText.length > 80 && !loadingTail
        ) return snap
      }
      delay(700)
    }
    return last
  }

  /** 当前 hash 里 /courseware/ 之后的叶子路径（与 PC 端 currentLeafPath 一致）。 */
  private suspend fun currentLeafPath(): String {
    val hash = runCatching { driver.evaluate("location.hash || ''") }.getOrNull().orEmpty()
    if (!hash.contains("/courseware/")) return ""
    val raw = hash.substringAfterLast("/courseware/").substringBefore('?').substringBefore('#')
    return runCatching { android.net.Uri.decode(raw) }.getOrDefault(raw)
  }

  /** 视频/音频监护：500ms 轮询 + 路径巡检 + 末尾随机 1-4s 快进 + 卡住自动续播。 */
  private suspend fun watchMedia(rate: Double, expectedPath: String) {
    val started = System.currentTimeMillis()
    val seekDelay = 1200L + HumanPacing.rand(0, 1600) // 播放后随机 1.2–2.8s 再快进
    PageLib.call(driver, "mediaCmd", "[\"play\", $rate]")
    publish { it.copy(phase = "watching") }
    val deadline = started + 45 * 60_000L
    var lastTime = -1.0
    var stall = 0
    var seeked = false
    var ticks = 0
    while (!stopped && System.currentTimeMillis() < deadline) {
      delay(500)
      ticks += 1
      // 每 ~5 秒巡检一次页面路径，防止平台跳转后继续在错误的页上刷时长
      if (expectedPath.isNotBlank() && ticks % 10 == 0 && currentLeafPath() != expectedPath) {
        log("autoTaskRedirected", mapOf("expected" to expectedPath, "actual" to currentLeafPath()), "warn")
        break
      }
      val snapshot = QuizSolver.snapshot(driver) ?: continue
      if (snapshot.optBoolean("noticeVisible")) QuizSolver.dismissNotice(driver) { stopped }
      val media = pickMedia(snapshot) ?: continue
      val duration = media.optDouble("duration", 0.0)
      val position = media.optDouble("currentTime", 0.0)
      publish { it.copy(mediaCurrent = position, mediaDuration = duration) }
      if (media.optBoolean("ended")) break
      if (!seeked && duration > 0 && System.currentTimeMillis() - started >= seekDelay) {
        if (duration <= 2 || position >= duration - 1) {
          seeked = true
        } else {
          // 末尾随机快进 1-4s，与 PC 端一致
          PageLib.call(driver, "mediaCmd", "[\"seekNearEnd\", 4]")
          seeked = true
        }
      }
      if (abs(position - lastTime) < 0.05) stall += 1 else stall = 0
      lastTime = position
      if (stall >= 8) {
        PageLib.call(driver, "mediaCmd", "[\"play\", $rate]")
        stall = 0
      }
    }
    PageLib.call(driver, "pauseAll")
  }

  private fun pickMedia(snapshot: JSONObject): JSONObject? {
    val list = snapshot.optJSONArray("media") ?: return null
    val preferred = snapshot.optInt("primaryMediaIndex", -1)
    if (preferred in 0 until list.length()) {
      list.optJSONObject(preferred)?.let { return it }
    }
    for (index in 0 until list.length()) {
      val media = list.optJSONObject(index) ?: continue
      if (media.optDouble("duration", 0.0) > 0.5) return media
    }
    return null
  }

  /** 阅读/图文驻留：随机间隔滚动 + 路径巡检，模拟人工阅读。 */
  private suspend fun dwell(seconds: Int, expectedPath: String) {
    publish { it.copy(phase = "reading", detail = "驻留 ${seconds}s") }
    val deadline = System.currentTimeMillis() + seconds * 1000L
    var ticks = 0
    while (!stopped && System.currentTimeMillis() < deadline) {
      val step = 4_000L + HumanPacing.rand(0, 4_000) // 4–8s 随机节奏，避免固定周期
      val wait = minOf(step, maxOf(0L, deadline - System.currentTimeMillis()))
      delay(wait)
      ticks += 1
      if (expectedPath.isNotBlank() && ticks % 3 == 0 && currentLeafPath() != expectedPath) {
        log("autoTaskRedirected", mapOf("expected" to expectedPath, "actual" to currentLeafPath()), "warn")
        break
      }
      val snap = runCatching { QuizSolver.snapshot(driver) }.getOrNull()
      if (snap?.optBoolean("noticeVisible") == true) QuizSolver.dismissNotice(driver) { stopped }
      val dy = 180 + HumanPacing.rand(0, 220)
      // 优先用原生可信滑动翻页；不支持时回退到 JS scrollBy
      val vp = runCatching { driver.evaluate("[window.innerWidth, window.innerHeight]") }.getOrNull()
      val vpArr = vp?.let { runCatching { org.json.JSONArray(it) }.getOrNull() }
      val swiped = if (vpArr != null && vpArr.length() == 2) {
        val w = vpArr.optDouble(0)
        val h = vpArr.optDouble(1)
        val cx = w * (0.42 + Random.nextDouble() * 0.16)
        val startY = h * (0.68 + Random.nextDouble() * 0.08)
        val endY = startY - dy
        driver.swipe(cx, startY, cx, endY) { stopped }
      } else false
      if (!swiped) PageLib.run(driver, "window.scrollBy(0, $dy);")
      val left = maxOf(0L, (deadline - System.currentTimeMillis()) / 1000)
      publish { it.copy(detail = "驻留 ${left}s") }
    }
  }

  /** 词汇卡翻页：拟人节奏点击“下一个/继续” + 路径巡检，点不动就结束。 */
  private suspend fun traverseVocabulary(expectedPath: String) {
    publish { it.copy(phase = "reading", detail = "词汇卡翻页") }
    var misses = 0
    var steps = 0
    while (!stopped && steps < 200 && misses < 2) {
      if (expectedPath.isNotBlank() && steps % 8 == 0 && currentLeafPath() != expectedPath) {
        log("autoTaskRedirected", mapOf("expected" to expectedPath, "actual" to currentLeafPath()), "warn")
        break
      }
      val snap = runCatching { QuizSolver.snapshot(driver) }.getOrNull()
      if (snap?.optBoolean("noticeVisible") == true) QuizSolver.dismissNotice(driver) { stopped }
      val ok = HumanPacing.tapText(driver, "/^(下一个|下一张|继续|Next|Continue)$/i") { stopped }
      if (ok) misses = 0 else misses += 1
      steps += 1
      delay(220L + HumanPacing.rand(0, 320))
    }
  }

  /** 练习页：快照 → AI 作答（或手动接管）→ 填答案 → 提交。 */
  private suspend fun solveQuiz(task: TaskItem): Boolean? {
    var snapshot = QuizSolver.snapshot(driver) ?: return false
    if (snapshot.optBoolean("initializing")) {
      // 卡在“程序正在初始化”时题目区是空的：此时填答案会失败、提交按钮也不存在，先刷新解卡
      log("autoTaskReload", mapOf("name" to task.name), "warn")
      driver.reload()
      delay(4500)
      PageLib.inject(driver)
      snapshot = QuizSolver.snapshot(driver) ?: return false
    }
    if (snapshot.optBoolean("mobileOnly")) {
      log("autoMobileOnly", mapOf("name" to task.name), "warn")
      return false
    }
    val prompt = QuizSolver.buildPrompt(snapshot, task)
    if (prompt.length < 40) {
      log("autoQuizEmpty", mapOf("name" to task.name), "warn")
      return false
    }

    publish { it.copy(phase = "solving") }
    var answers: String? = null
    if (provider.isConfigured()) {
      val result = provider.solve(prompt)
      if (result.ok) answers = result.json
      else log("autoAiFailed", mapOf("detail" to result.error.take(140)), "warn")
    }

    if (answers == null) {
      val quiz = PendingQuiz(
        taskId = task.id,
        title = task.name,
        reason = if (provider.isConfigured()) "ai-failed" else "no-provider",
        message = if (provider.isConfigured()) "AI 作答失败，请手动填写答案 JSON，或跳过此题。" else "未配置 AI Provider，请手动填写答案 JSON，或跳过此题。",
        snapshotJson = snapshot.toString(),
      )
      onQuiz(quiz)
      publish { it.copy(phase = "needs-answer") }
      val slot = CompletableDeferred<String?>()
      manualSlot = slot
      answers = withTimeoutOrNull(MANUAL_WAIT_MS) { slot.await() }
      manualSlot = null
      onQuiz(null)
      publish { it.copy(phase = "solving") }
      if (answers.isNullOrBlank()) {
        log("autoManualSkipped", mapOf("name" to task.name), "warn")
        return false
      }
    }

    val tokenBefore = QuizSolver.pageToken(driver)
    var report = QuizSolver.apply(driver, snapshot, answers) { stopped }
    log(
      "autoApplied",
      mapOf("applied" to report.applied.toString(), "failed" to report.failed.toString()),
      if (report.failed > 0) "warn" else "info",
    )
    // 部分题型在填入过程中会整页重载（React 路由重渲染 / 平台刷新），答案与提交按钮会一起丢失。
    // 这里对比页面标识，发现重载就用新快照重填一次。
    if (QuizSolver.pageToken(driver) != tokenBefore) {
      log("autoPageReloaded", mapOf("name" to task.name), "warn")
      val freshSnap = QuizSolver.snapshot(driver)
      if (freshSnap != null) {
        report = QuizSolver.apply(driver, freshSnap, answers) { stopped }
        log(
          "autoReapplied",
          mapOf("applied" to report.applied.toString(), "failed" to report.failed.toString()),
          if (report.applied == 0) "warn" else "info",
        )
      }
    }
    if (report.applied == 0) return false
    delay(600L + HumanPacing.rand(0, 600))
    if (task.path.isNotBlank() && currentLeafPath() != task.path) {
      log("autoTaskRedirected", mapOf("expected" to task.path, "actual" to currentLeafPath()), "warn")
      return false
    }
    val submitted = QuizSolver.submit(driver) { stopped }
    if (submitted) {
      publish { it.copy(answeredCount = it.answeredCount + 1) }
      log("autoSubmitted", mapOf("name" to task.name))
    } else {
      // 输出页面底部按钮文本等线索，便于定位是按钮缺失、按钮被禁用还是页面仍在加载
      val probe = QuizSolver.probe(driver)
      val footer = probe?.optJSONArray("footerButtons")?.let { arr ->
        (0 until arr.length()).joinToString("/") { arr.optString(it, "") }
      }.orEmpty()
      val candidates = probe?.optJSONArray("candidates")?.length() ?: 0
      log(
        "autoSubmitFailed",
        mapOf("name" to task.name, "buttons" to footer.ifBlank { "无" }, "candidates" to candidates.toString()),
        "warn",
      )
    }
    delay(1000L + HumanPacing.rand(0, 2000))
    return submitted
  }

  private fun publish(block: (AutoState) -> AutoState) {
    state = block(state)
    onState(state)
  }

  private companion object {
    const val MANUAL_WAIT_MS = 15 * 60 * 1000L
  }
}
