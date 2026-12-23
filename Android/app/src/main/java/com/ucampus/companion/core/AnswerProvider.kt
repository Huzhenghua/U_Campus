package com.ucampus.companion.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

/** 作答结果：成功时 [json] 为 `{"answers":{...}}` 原文，失败时带可读 [error]。 */
data class AnswerResult(
  val ok: Boolean,
  val json: String = "",
  val error: String = "",
)

/**
 * 答题能力抽象。Windows 端是 provider.solve()，Android 端保持同名语义，
 * 后续接入 WebView 自动答题时只替换调用方，不动 Provider。
 */
interface AnswerProvider {
  fun isConfigured(): Boolean
  suspend fun solve(questionText: String): AnswerResult
}

/**
 * OpenAI 兼容 Provider（/chat/completions）。
 * 只输出 JSON；请求体不发送 response_format，因为不少第三方兼容服务不支持该字段会直接 400。
 */
class OpenAICompatibleProvider(private val configProvider: () -> AiConfig) : AnswerProvider {

  override fun isConfigured(): Boolean = configProvider().configured

  override suspend fun solve(questionText: String): AnswerResult = withContext(Dispatchers.IO) {
    val config = configProvider()
    val candidates = candidateConfigs(config)
    if (candidates.isEmpty()) {
      return@withContext AnswerResult(false, error = "未配置 AI Provider（缺少 Base URL 或模型）")
    }
    var lastError = ""
    for (candidate in candidates) {
      val first = attempt(candidate, questionText)
      if (first.ok) return@withContext first
      lastError = first.error
      // 兼容性兜底：备用网关可能不识别 kilo-auto/free，从 /models 里挑一个可用模型再试一次
      if (lastError.contains("model", ignoreCase = true)) {
        val discovered = discoverModel(candidate)
        if (discovered != null && discovered != candidate.model) {
          val retry = attempt(candidate.copy(model = discovered), questionText)
          if (retry.ok) return@withContext retry
          lastError = retry.error
        }
      }
    }
    AnswerResult(false, error = lastError)
  }

  /** 配置了 API Key 时只用用户配置；匿名时按「用户配置 → 内置免费网关」顺序回退。 */
  private fun candidateConfigs(config: AiConfig): List<AiConfig> {
    if (config.apiKey.isNotBlank()) return if (config.configured) listOf(config) else emptyList()
    val list = mutableListOf<AiConfig>()
    if (config.configured) list.add(config)
    for (free in AiConfig.FREE_CANDIDATES) {
      if (list.none { it.baseUrl.trim().trimEnd('/').equals(free.baseUrl.trim().trimEnd('/'), ignoreCase = true) }) {
        list.add(free)
      }
    }
    return list
  }

  private fun attempt(config: AiConfig, questionText: String): AnswerResult {
    val endpoint = config.baseUrl.trim().trimEnd('/') + "/chat/completions"
    val body = JSONObject()
      .put("model", config.model.trim())
      .put("temperature", config.temperature)
      .put("max_tokens", 2048)
      .put("messages", JSONArray().apply {
        put(JSONObject().put("role", "system").put("content", SYSTEM_PROMPT))
        put(JSONObject().put("role", "user").put("content", questionText.take(MAX_INPUT)))
      })

    var connection: HttpURLConnection? = null
    return try {
      connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 20000
        readTimeout = 90000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("Accept", "application/json")
        if (config.apiKey.isNotBlank()) {
          setRequestProperty("Authorization", "Bearer ${config.apiKey.trim()}")
        }
      }
      connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
      val status = connection.responseCode
      val stream = if (status in 200..299) connection.inputStream else connection.errorStream
      val text = stream?.bufferedReader()?.use(BufferedReader::readText).orEmpty()
      if (status !in 200..299) {
        return AnswerResult(false, error = "HTTP $status：" + text.take(300))
      }
      val content = JSONObject(text)
        .optJSONArray("choices")
        ?.optJSONObject(0)
        ?.optJSONObject("message")
        ?.optString("content", "")
        .orEmpty()
      val json = extractJsonObject(content)
      if (json.isNullOrBlank()) {
        return AnswerResult(false, error = "AI 返回内容无法解析为 JSON：" + content.take(200))
      }
      AnswerResult(true, json = json)
    } catch (error: Exception) {
      AnswerResult(false, error = error.message ?: error.javaClass.simpleName)
    } finally {
      connection?.disconnect()
    }
  }

  /** 读取 /models 列表，优先挑带 free 的模型。 */
  private fun discoverModel(config: AiConfig): String? {
    var connection: HttpURLConnection? = null
    return try {
      val endpoint = config.baseUrl.trim().trimEnd('/') + "/models"
      connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = 15000
        readTimeout = 20000
        setRequestProperty("Accept", "application/json")
      }
      if (connection.responseCode !in 200..299) return null
      val text = connection.inputStream.bufferedReader().use(BufferedReader::readText)
      val data = JSONObject(text).optJSONArray("data") ?: return null
      val ids = (0 until data.length()).mapNotNull { index ->
        data.optJSONObject(index)?.optString("id")?.takeIf { it.isNotBlank() }
      }
      ids.firstOrNull { it.contains("free", ignoreCase = true) } ?: ids.firstOrNull()
    } catch (_: Exception) {
      null
    } finally {
      connection?.disconnect()
    }
  }

  /** 兼容 ```json 包裹与前后多余说明，只取最外层对象。 */
  private fun extractJsonObject(raw: String): String? {
    val start = raw.indexOf('{')
    val end = raw.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    val candidate = raw.substring(start, end + 1)
    return runCatching { JSONObject(candidate); candidate }.getOrNull()
  }

  private companion object {
    const val MAX_INPUT = 12000
    val SYSTEM_PROMPT = listOf(
      "You are an expert U Campus (Unipus) English course answering engine.",
      "You receive one exercise written as plain text, possibly with options labelled A/B/C/D and blanks marked [blank#1].",
      "Answer accurately and concisely from the given text and general English knowledge.",
      "Return ONLY a JSON object shaped {\"answers\":{\"blank-1\":\"...\"}}.",
      "Use \"choice-1\" style keys for multiple-choice items and put a single option letter as the value;",
      "use multi-letter values like \"A,C\" when the question is clearly multi-select;",
      "use \"blank-N\" style keys for fill-in blanks in reading order and put the exact word or phrase;",
      "for translation or short-answer tasks return the complete answer text as the value.",
      "No markdown fences, no explanation, JSON only.",
    ).joinToString(" ")
  }
}
