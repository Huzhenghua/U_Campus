package com.ucampus.companion.automation

import android.app.KeyguardManager
import android.content.Context
import android.os.PowerManager
import com.ucampus.companion.core.CourseItem
import com.ucampus.companion.core.HoursState
import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.driver.AutomationDriver
import com.ucampus.companion.driver.PageLib
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import kotlin.random.Random

/**
 * 刷课时循环，移植自 Windows 端 service.mjs runHoursLoop + player.mjs hoursActivityPulse：
 * 随机挑一个必修任务页驻留，定时做拟人活动（滑动/滚动/关闭提示弹窗/恢复暂停媒体）避免触发挂机检测；
 * 页面被平台重定向时自动重新打开；支持手动停止与定时结束。
 */
class HoursLoop(
  private val driver: AutomationDriver,
  private val logSink: (code: String, params: Map<String, String>, tone: String) -> Unit,
  private val onState: (HoursState) -> Unit,
  private val appContext: Context? = null,
) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private var job: Job? = null
  @Volatile private var stopped = false
  private var finished = true
  private var state = HoursState()
  private var wakeLock: PowerManager.WakeLock? = null
  private var allTasks: List<TaskItem> = emptyList()

  val running: Boolean get() = job?.isActive == true

  private fun log(code: String, params: Map<String, String> = emptyMap(), tone: String = "info") {
    logSink(code, params, tone)
  }

  private fun publish(block: (HoursState) -> HoursState) {
    state = block(state)
    onState(state)
  }

  /** 启动刷课时；没有可用任务时返回 false。 */
  fun start(course: CourseItem, tasks: List<TaskItem>, minutes: Int?): Boolean {
    if (running) return false
    val task = pickRandomHoursTask(tasks) ?: return false
    allTasks = tasks
    val now = System.currentTimeMillis()
    val durationMinutes = minutes?.takeIf { it > 0 }?.coerceIn(1, 1440)
    stopped = false
    finished = false
    acquireWakeLock()
    appContext?.let { HoursService.start(it, "刷课时中：${task.name}") }
    state = HoursState(
      running = true,
      phase = "starting",
      taskId = task.id,
      taskName = task.name,
      unitLabel = task.unitLabel,
      startedAt = now,
      endsAt = if (durationMinutes != null) now + durationMinutes * 60_000L else 0L,
    )
    onState(state)
    log(
      "hoursStarted",
      mapOf("name" to task.name, "unit" to task.unitLabel, "minutes" to (durationMinutes?.toString() ?: "")),
    )
    job = scope.launch {
      try {
        loop(course, task)
      } catch (cancel: CancellationException) {
        throw cancel
      } catch (error: Exception) {
        log("hoursTaskError", mapOf("name" to task.name, "detail" to (error.message ?: "").take(160)), "error")
        finish("failed", error.message ?: "")
      }
    }
    return true
  }

  fun stop() {
    if (finished) return
    stopped = true
    log("hoursStopping")
    publish { it.copy(phase = "stopping") }
    job?.cancel()
    job = null
    finish("stopped", "")
  }

  private fun finish(reason: String, error: String) {
    if (finished) return
    finished = true
    stopped = true
    releaseWakeLock()
    appContext?.let { HoursService.stop(it) }
    val now = System.currentTimeMillis()
    val elapsed = if (state.startedAt > 0L) {
      ((now - state.startedAt) / 1000L).toInt().coerceAtLeast(0)
    } else state.elapsedSeconds
    val phase = when (reason) {
      "finished" -> "finished"
      "failed" -> "failed"
      else -> "stopped"
    }
    publish {
      it.copy(
        running = false,
        phase = phase,
        elapsedSeconds = elapsed,
        error = error.ifBlank { it.error },
      )
    }
    when (reason) {
      "finished" -> log("hoursTimerFinished", mapOf("elapsed" to formatSpan(elapsed)))
      "failed" -> {}
      else -> log("hoursStopped", mapOf("elapsed" to formatSpan(elapsed)))
    }
  }

  private suspend fun loop(course: CourseItem, initialTask: TaskItem) {
    var task = initialTask
    openTask(course, task)
    var leafStartedAt = System.currentTimeMillis()
    publish { it.copy(phase = "running", detail = "驻留中") }

    var nextPulseAt = System.currentTimeMillis() + activityDelay()
    var lastCheckAt = System.currentTimeMillis()
    var lastTickAt = System.currentTimeMillis()
    while (!stopped) {
      val now = System.currentTimeMillis()
      if (state.endsAt > 0L && now >= state.endsAt) {
        finish("finished", "")
        return
      }
      if (now - lastTickAt >= 1000L) {
        lastTickAt = now
        val elapsed = ((now - state.startedAt) / 1000L).toInt().coerceAtLeast(0)
        publish { it.copy(elapsedSeconds = elapsed) }
      }
      // 平台对单个必修小节的时长上限约 1220 秒，停满后继续挂也不会再涨；
      // 到点换到另一个未达标的小节，学习时长才能接着累计。
      if (now - leafStartedAt >= STUDY_CAP_MILLIS) {
        val next = pickRandomHoursTask(allTasks, excludeId = task.id)
        if (next != null && next.id != task.id) {
          try {
            openTask(course, next)
            log("hoursTaskSwitched", mapOf("from" to task.name, "to" to next.name))
            task = next
            leafStartedAt = System.currentTimeMillis()
            publish { it.copy(taskId = task.id, taskName = task.name, unitLabel = task.unitLabel, detail = "驻留中") }
            appContext?.let { HoursService.update(it, "刷课时中：${task.name}") }
          } catch (cancel: CancellationException) {
            throw cancel
          } catch (error: Exception) {
            // 换页失败就继续留在当前小节，下一个周期再试
            publish { it.copy(detail = "切换小节失败：${(error.message ?: "").take(40)}") }
            leafStartedAt = System.currentTimeMillis()
          }
        } else {
          leafStartedAt = System.currentTimeMillis()
        }
      }
      if (now >= nextPulseAt) {
        try {
          val pulse = pulse(task)
          if (pulse.idleDismissed) {
            publish { it.copy(idleDismissed = it.idleDismissed + 1) }
            log("hoursIdleDismissed", mapOf("name" to task.name))
          }
          if (pulse.mediaResumed) {
            publish { it.copy(mediaResumed = it.mediaResumed + 1) }
            log("hoursMediaResumed", mapOf("name" to task.name))
          }
          publish {
            it.copy(
              activityCount = it.activityCount + 1,
              detail = if (pulse.locked) "锁屏活动保持中" else "活动保持中",
            )
          }
        } catch (cancel: CancellationException) {
          throw cancel
        } catch (error: Exception) {
          publish { it.copy(detail = "活动失败：${(error.message ?: "").take(60)}") }
        }
        nextPulseAt = System.currentTimeMillis() + activityDelay()
      }
      if (now - lastCheckAt >= 5000L) {
        lastCheckAt = now
        if (currentLeafPath() != task.path) {
          publish { it.copy(redirectCount = it.redirectCount + 1) }
          log("hoursPageRestored", mapOf("name" to task.name))
          openTask(course, task)
          leafStartedAt = System.currentTimeMillis()
          publish { it.copy(detail = "驻留中") }
        }
      }
      delay(500)
    }
  }

  /**
   * 打开任务页并等待播放器就绪（与 AutoLoop.openTask 一致：处理 hash 路由、解卡“程序正在初始化”、关闭提示弹窗）。
   *
   * 这里每次都用 `Inventory.taskPlayerUrl` 生成带一次性 `_r` 参数的 URL：平台的「学习时长」
   * 只记在整页加载那一刻 URL 里的小节上，只改 hash 的同文档跳转不会切换，
   * 会导致刷课时本地计时在走、平台学习时长不涨。
   */
  private suspend fun openTask(course: CourseItem, task: TaskItem) {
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
      // 平台从裸地址/跨页进入时会一直卡在“程序正在初始化”，hash 稳定后强制刷新解卡
      log("hoursTaskReload", mapOf("name" to task.name), "warn")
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
        log("hoursTaskReload", mapOf("name" to task.name), "warn")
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

  /** 等待播放器真正就绪（与 AutoLoop.waitPlayerReady 判定一致）。 */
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

  private fun activityDelay(): Long = 20_000L + Random.nextLong(0L, 20_000L)

  /** 持有 PARTIAL_WAKE_LOCK，使锁屏/息屏后 CPU 不休眠，WebView 计时器与网络请求继续执行。 */
  private fun acquireWakeLock() {
    val context = appContext?.applicationContext ?: return
    runCatching {
      if (wakeLock?.isHeld == true) return
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Ucampus:Hours").apply {
        setReferenceCounted(false)
        acquire(12 * 60 * 60 * 1000L)
      }
    }
  }

  private fun releaseWakeLock() {
    runCatching {
      if (wakeLock?.isHeld == true) wakeLock?.release()
    }
    wakeLock = null
  }

  private fun isScreenLocked(): Boolean {
    val context = appContext?.applicationContext ?: return false
    val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    return km?.isKeyguardLocked == true
  }

  private data class PulseResult(
    val idleDismissed: Boolean = false,
    val mediaResumed: Boolean = false,
    val locked: Boolean = false,
  )

  /** 一次拟人活动脉冲：关闭提示弹窗/挂机提示、真实触摸滑动、页面滚动、恢复暂停媒体。 */
  private suspend fun pulse(task: TaskItem): PulseResult {
    var idleDismissed = false
    var mediaResumed = false
    // 锁屏/息屏时系统级触摸可能落到锁屏界面，改用页面内 JS 点击与活动事件，避免误触解锁界面
    val locked = isScreenLocked()

    // 关闭“我知道了”等提示弹窗
    val notice = runCatching {
      PageLib.call(driver, "noticeTarget")?.let { JSONObject(it) }
    }.getOrNull()
    if (notice != null && !notice.isNull("x")) {
      val x = notice.optDouble("x")
      val y = notice.optDouble("y")
      if (locked) {
        runCatching { PageLib.run(driver, "__UC__.clickPoint($x, $y)") }
      } else {
        tapPoint(x, y)
        delay(400L + HumanPacing.rand(0, 400))
      }
    }

    // 处理“长时间未操作/是否继续学习”等挂机提示
    val idle = runCatching {
      PageLib.call(driver, "idlePrompt")?.let { JSONObject(it) }
    }.getOrNull()
    if (idle != null && idle.optBoolean("found")) {
      val target = idle.optJSONObject("target")
      if (target != null && !target.isNull("x")) {
        val x = target.optDouble("x")
        val y = target.optDouble("y")
        if (locked) {
          runCatching { PageLib.run(driver, "__UC__.clickPoint($x, $y)") }
        } else {
          tapPoint(x, y)
          delay(600L + HumanPacing.rand(0, 400))
        }
        idleDismissed = true
      }
    }

    // 真实触摸滑动 + 页面滚动，重置页面活动计时（锁屏时跳过系统手势）
    if (!locked) {
      val viewport = runCatching { driver.evaluate("[window.innerWidth, window.innerHeight]") }.getOrNull()
        ?.let { runCatching { JSONArray(it) }.getOrNull() }
      if (viewport != null && viewport.length() == 2) {
        val w = viewport.optDouble(0).coerceAtLeast(320.0)
        val h = viewport.optDouble(1).coerceAtLeast(240.0)
        val cx = w * (0.35 + Random.nextDouble() * 0.3)
        val startY = h * (0.65 + Random.nextDouble() * 0.08)
        val endY = startY - (140 + Random.nextDouble() * 120)
        driver.swipe(cx, startY, cx, endY) { stopped }
      }
    }
    runCatching {
      PageLib.run(driver, "window.scrollBy(0, ${if (Random.nextBoolean()) 60 else -60});")
    }
    // 补充页面事件（部分挂机检测只监听 mousemove / keydown / wheel）
    runCatching {
      PageLib.run(
        driver,
        "(function(){try{" +
          "window.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:Math.random()*innerWidth,clientY:Math.random()*innerHeight}));" +
          "window.dispatchEvent(new MouseEvent('wheel',{bubbles:true,deltaY:36}));" +
          "document.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',code:'ShiftLeft',keyCode:16,bubbles:true}));" +
          "document.dispatchEvent(new KeyboardEvent('keyup',{key:'Shift',code:'ShiftLeft',keyCode:16,bubbles:true}));" +
          "window.dispatchEvent(new Event('focus'));" +
          "}catch(e){}})()",
      )
    }

    // 媒体被暂停则恢复（正常 1.0 倍速，刷课时不加速）
    val mediaList = runCatching { PageLib.call(driver, "mediaList") }.getOrNull()
      ?.let { runCatching { JSONArray(it) }.getOrNull() }
    val primaryIndex = runCatching { PageLib.call(driver, "primaryMediaIndex")?.toIntOrNull() }.getOrNull() ?: -1
    if (mediaList != null && primaryIndex in 0 until mediaList.length()) {
      val media = mediaList.optJSONObject(primaryIndex)
      if (media != null && media.optBoolean("paused") && !media.optBoolean("ended")) {
        val played = runCatching { PageLib.call(driver, "mediaCmd", "[\"play\", 1, $primaryIndex]") }.getOrNull()
        if (played != null && played.contains("\"ok\":true")) mediaResumed = true
      }
    }
    return PulseResult(idleDismissed, mediaResumed, locked)
  }

  private suspend fun tapPoint(x: Double, y: Double) {
    if (driver.tap(x, y) { stopped }) return
    runCatching { PageLib.run(driver, "__UC__.clickPoint($x, $y)") }
  }

  /** 当前 hash 里 /courseware/ 之后的叶子路径（与 AutoLoop.currentLeafPath 一致）。 */
  private suspend fun currentLeafPath(): String {
    val hash = runCatching { driver.evaluate("location.hash || ''") }.getOrNull().orEmpty()
    if (!hash.contains("/courseware/")) return ""
    val raw = hash.substringAfterLast("/courseware/").substringBefore('?').substringBefore('#')
    return runCatching { android.net.Uri.decode(raw) }.getOrDefault(raw)
  }

  private fun formatSpan(seconds: Int): String {
    val total = seconds.coerceAtLeast(0)
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    return when {
      h > 0 -> "${h}小时${m}分${s}秒"
      m > 0 -> "${m}分${s}秒"
      else -> "${s}秒"
    }
  }

  companion object {
    /** 平台对单个必修小节的学习时长上限（20 分 20 秒 = 1220 秒，达到后继续停留不再累加）。 */
    const val STUDY_CAP_SECONDS = 1220
    const val STUDY_CAP_MILLIS = STUDY_CAP_SECONDS * 1000L

    /**
     * 随机挑一个必修任务用于刷课时：优先阅读/视频/词汇页，跳过词汇学练。
     * 优先挑学习时长还没到上限（[STUDY_CAP_SECONDS]）的小节；全部达标时退回任意可用小节。
     */
    fun pickRandomHoursTask(
      tasks: List<TaskItem>,
      excludeId: String? = null,
      random: () -> Double = { Random.nextDouble() },
    ): TaskItem? {
      val candidates = tasks.filter { it.kind != "vocab-practice" }
      if (candidates.isEmpty()) return null
      val withoutCurrent = if (excludeId != null && candidates.any { it.id != excludeId }) {
        candidates.filter { it.id != excludeId }
      } else candidates
      val underCap = withoutCurrent.filter { it.duration < STUDY_CAP_SECONDS }
      val base = if (underCap.isNotEmpty()) underCap else withoutCurrent
      val preferred = base.filter {
        it.kind == "reading" || it.kind == "media" || it.kind == "vocabulary" ||
          it.tab == "text" || it.tab == "video"
      }
      val pool = if (preferred.isNotEmpty()) preferred else base
      val value = random().let { if (it.isFinite()) it else 0.0 }
      val index = minOf(pool.size - 1, maxOf(0, (value * pool.size).toInt()))
      return pool[index]
    }
  }
}
