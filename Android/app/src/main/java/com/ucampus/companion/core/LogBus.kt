package com.ucampus.companion.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update

/** 环形日志缓冲：只保留最近 [limit] 条，供 UI 订阅。 */
class LogBus(private val limit: Int = 300) {
  private val _logs = MutableStateFlow<List<LogEntry>>(emptyList())
  val logs: StateFlow<List<LogEntry>> = _logs

  fun add(code: String, params: Map<String, String> = emptyMap(), tone: String = "info") {
    val entry = LogEntry(System.currentTimeMillis(), code, params, tone)
    // 同时镜像到 logcat，便于 adb 侧排查（tag: UcampusLog）
    runCatching {
      val line = if (params.isEmpty()) code else "$code $params"
      if (tone == "error") android.util.Log.e("UcampusLog", line) else android.util.Log.i("UcampusLog", line)
    }
    _logs.update { current ->
      val next = current + entry
      if (next.size > limit) next.takeLast(limit) else next
    }
  }

  fun clear() {
    _logs.value = emptyList()
  }
}
