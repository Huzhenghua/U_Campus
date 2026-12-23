package com.ucampus.companion.core

/** 一个可学习的教程（对应 Windows 端 normalizeCourses 的 tutorial）。 */
data class CourseItem(
  val id: String,
  val name: String,
  val finished: Int,
  val total: Int,
  val offeringId: String = "",
  val classId: String = "",
  val schCourseId: String = "",
  val resourcePk: String = "",
) {
  val progressText: String get() = "$finished/$total"
}

/** 必修任务叶子，字段与 Windows 端 flattenTaskTree 的输出对齐。 */
data class TaskItem(
  val id: String,
  val unit: String,
  val unitLabel: String,
  val title: String,
  val name: String,
  val base: String,
  val tab: String,
  /** media / reading / vocabulary / quiz / vocab-practice / other */
  val kind: String,
  val path: String,
  val complete: Boolean,
  val graded: Boolean,
  val score: Int? = null,
  val duration: Int = 0,
  val likelyManual: Boolean = false,
  val needsRedo: Boolean = false,
) {
  val kindLabel: String
    get() = when (kind) {
      "media" -> "视频/音频"
      "reading" -> "阅读"
      "vocabulary" -> "词汇卡"
      "quiz" -> "练习"
      "vocab-practice" -> "词汇学练"
      else -> "其他"
    }
}

/** 自动学习运行态，phase 取值与 Windows 端 runAutoLoop 保持一致。 */
data class AutoState(
  val running: Boolean = false,
  val phase: String = "idle",
  val taskId: String = "",
  val taskName: String = "",
  val totalPending: Int = 0,
  val totalDone: Int = 0,
  val startedAt: Long = 0,
  val detail: String = "",
  val mediaCurrent: Double = 0.0,
  val mediaDuration: Double = 0.0,
  val rate: Double = 2.0,
  val answeredCount: Int = 0,
)

/** 刷课时运行态：在一个必修任务页驻留，定时模拟活动保持在线时长。 */
data class HoursState(
  val running: Boolean = false,
  /** idle / starting / running / stopping / stopped / finished / failed */
  val phase: String = "idle",
  val taskId: String = "",
  val taskName: String = "",
  val unitLabel: String = "",
  val startedAt: Long = 0L,
  /** 定时结束时间戳（0 表示不限时） */
  val endsAt: Long = 0L,
  val elapsedSeconds: Int = 0,
  val activityCount: Int = 0,
  val idleDismissed: Int = 0,
  val mediaResumed: Int = 0,
  val redirectCount: Int = 0,
  val detail: String = "",
  val error: String = "",
) {
  val timed: Boolean get() = endsAt > 0L
  val remainingSeconds: Int
    get() = if (endsAt <= 0L) 0 else ((endsAt - System.currentTimeMillis()) / 1000L).toInt().coerceAtLeast(0)
}

/** 需要人工/AI 接管的题目。 */
data class PendingQuiz(
  val taskId: String,
  val title: String,
  /** no-provider / ai-failed */
  val reason: String,
  val message: String = "",
  val snapshotJson: String = "",
  val draftAnswers: String = "",
)

/** 一条运行日志，字段与 Windows 端 state.logs 对齐（code + params 交给文案层渲染）。 */
data class LogEntry(
  val at: Long,
  val code: String,
  val params: Map<String, String> = emptyMap(),
  val tone: String = "info",
)

/** AI Provider 配置，读写格式与 Windows 端 data/ai.json 完全一致。 */
data class AiConfig(
  val baseUrl: String = "",
  val apiKey: String = "",
  val model: String = "",
  val temperature: Double = 0.1,
) {
  val configured: Boolean get() = baseUrl.isNotBlank() && model.isNotBlank()

  /** 只暴露 origin，避免把完整端点带进界面。 */
  val baseUrlOrigin: String
    get() = runCatching {
      val uri = java.net.URI(baseUrl.trim())
      if (uri.scheme == null || uri.authority == null) "" else "${uri.scheme}://${uri.authority}"
    }.getOrDefault("")

  companion object {
    /** 匿名免费模型（无需 API Key）。 */
    const val FREE_MODEL = "kilo-auto/free"
    const val FREE_BASE_URL = "https://api.kilo.ai/api/gateway"
    const val FREE_BASE_URL_FALLBACK = "https://api.aifreeapikeys.com/v1"

    /** 内置匿名免费网关，按优先级排列；调用失败时依次回退。 */
    val FREE_CANDIDATES: List<AiConfig> = listOf(
      AiConfig(baseUrl = FREE_BASE_URL, apiKey = "", model = FREE_MODEL),
      AiConfig(baseUrl = FREE_BASE_URL_FALLBACK, apiKey = "", model = FREE_MODEL),
    )

    /** 开箱即用的默认配置：主用 kilo 免费网关。 */
    val defaultFree: AiConfig get() = FREE_CANDIDATES.first()
  }
}

/** 客户端整体状态（Compose 直接订阅，等价于 Windows 端 /api/state 的 view()）。 */
data class CompanionState(
  val loggedIn: Boolean = false,
  val awaitingLogin: Boolean = false,
  val userName: String = "",
  val userSchool: String = "",
  val courses: List<CourseItem> = emptyList(),
  val selectedCourseId: String = "",
  val tasks: List<TaskItem> = emptyList(),
  val auto: AutoState = AutoState(),
  val hours: HoursState = HoursState(),
  val pendingQuiz: PendingQuiz? = null,
  val logs: List<LogEntry> = emptyList(),
  val aiConfig: AiConfig = AiConfig(),
  val questionDraft: String = "",
  val answerJson: String = "",
  val answering: Boolean = false,
  val answerError: String = "",
  val webUrl: String = "",
  val update: UpdateInfo = UpdateInfo(),
) {
  val requiredTotal: Int get() = tasks.size
  val requiredDone: Int get() = tasks.count { it.complete }
}
