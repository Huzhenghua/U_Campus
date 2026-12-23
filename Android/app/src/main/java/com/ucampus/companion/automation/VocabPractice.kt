package com.ucampus.companion.automation

import com.ucampus.companion.core.CourseItem
import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.driver.AutomationDriver
import org.json.JSONArray
import org.json.JSONObject
import javax.crypto.Cipher
import javax.crypto.spec.SecretKeySpec
import kotlin.random.Random

/**
 * 词汇学练（vocabulary-learn-practice）完成器，移植自 Windows 端 player.mjs 的
 * decryptUnipusPayload / parseUnipusJson / buildVocabPracticePayload / completeVocabPractice。
 *
 * 词汇学练没有 PC 页面（PC 播放器会提示“请用手机 APP”），但它是必修任务树里的真实叶子，
 * 可通过移动端 content / answer / newExploration submit / progress 接口直接完成。
 */
object VocabPractice {
  private const val UCONTENT = "https://ucontent.unipus.cn"

  class VocabPracticeException(message: String) : Exception(message)

  /** 解密 `unipus.<hex>` 负载（AES-128-ECB，key = '1a2b3c4d' + k，无填充，去尾部 0 字节）。 */
  fun decryptPayload(cipher: String?, key: String?): String {
    if (cipher == null || !cipher.startsWith("unipus.")) return cipher.orEmpty()
    val keyBytes = ("1a2b3c4d" + (key ?: "")).toByteArray(Charsets.UTF_8)
    if (keyBytes.size != 16) throw VocabPracticeException("词汇学练密钥长度异常：${keyBytes.size}")
    val encrypted = hexToBytes(cipher.substring(7))
    val cipherObj = Cipher.getInstance("AES/ECB/NoPadding")
    cipherObj.init(Cipher.DECRYPT_MODE, SecretKeySpec(keyBytes, "AES"))
    val out = cipherObj.doFinal(encrypted)
    var end = out.size
    while (end > 0 && out[end - 1].toInt() == 0) end--
    return String(out, 0, end, Charsets.UTF_8)
  }

  private fun hexToBytes(hex: String): ByteArray {
    val clean = hex.trim()
    if (clean.length % 2 != 0) throw VocabPracticeException("词汇学练密文长度非法")
    return ByteArray(clean.length / 2) { index ->
      clean.substring(index * 2, index * 2 + 2).toInt(16).toByte()
    }
  }

  /** 解析解密后的 JSON，并把 16 位以上的 id 数字加引号，避免 org.json 按 double 解析丢精度。 */
  private val LONG_ID = Regex("""("(?:id|quesId|instanceId)":)(\d{16,})""")

  fun parseUnipusJson(text: String): JSONArray {
    val fixed = LONG_ID.replace(text, "$1\"$2\"")
    return runCatching { JSONArray(fixed) }.getOrElse {
      throw VocabPracticeException("词汇学练数据解析失败")
    }
  }

  private fun parseContent(item: JSONObject): JSONObject = when (val raw = item.opt("content")) {
    is JSONObject -> raw
    is String -> runCatching { JSONObject(raw) }.getOrNull() ?: JSONObject()
    else -> JSONObject()
  }

  private fun buildDictationRecords(word: String, bank: String): JSONArray? {
    val used = mutableSetOf<Int>()
    val records = JSONArray()
    for (ch in word) {
      var found = -1
      for (index in bank.indices) {
        if (bank[index] == ch && index !in used) {
          found = index
          break
        }
      }
      if (found < 0) return null
      used.add(found)
      records.put(JSONObject().put("value", ch.toString()).put("index", found))
    }
    return records
  }

  private data class BuiltAnswer(val answer: JSONObject, val answerVersion: Int, val judgeValue: String)

  private fun buildAnswer(content: JSONObject, answerItem: JSONObject): BuiltAnswer {
    val replyType = content.optString("replyType").ifBlank { content.optString("type") }
    if (replyType == "vocabulary") {
      val answer = JSONObject()
        .put("value", JSONArray())
        .put("children", JSONArray().put(JSONObject().put("value", JSONArray()).put("isDone", true)))
        .put("progress", JSONObject())
        .put("record", JSONObject().put("url", ""))
      return BuiltAnswer(answer, 2, "")
    }
    val rawAnswer = answerItem.opt("answer")
    val parsed = when (rawAnswer) {
      is JSONObject -> rawAnswer
      is String -> runCatching { JSONObject(rawAnswer) }.getOrNull()
      else -> null
    }
    val answerText = parsed?.optJSONArray("children")
      ?.optJSONObject(0)
      ?.optJSONArray("answers")
      ?.optString(0)
      .orEmpty()
    if (replyType == "word-dictation") {
      val bank = content.optJSONArray("children")
        ?.optJSONObject(0)
        ?.optJSONArray("options")
        ?.optJSONObject(0)
        ?.optString("value")
        .orEmpty()
      val child = JSONObject().put("value", JSONArray().put(answerText)).put("isDone", true)
      val records = buildDictationRecords(answerText, bank)
      if (records != null) child.put("extra", JSONObject().put("records", records))
      val answer = JSONObject().put("value", JSONArray()).put("children", JSONArray().put(child))
      return BuiltAnswer(answer, if (answerText.isEmpty()) 1 else answerText.length, answerText)
    }
    val child = JSONObject().put("value", JSONArray().put(answerText)).put("isDone", true)
    val answer = JSONObject().put("value", JSONArray()).put("children", JSONArray().put(child))
    return BuiltAnswer(answer, 1, answerText)
  }

  /** 构造 newExploration/submit 请求体（字段与 Windows 端 buildVocabPracticePayload 一致）。 */
  fun buildPayload(
    contentItems: JSONArray,
    answerItems: JSONArray,
    courseId: String,
    groupId: String,
    openId: String,
    courseVersion: Int,
  ): JSONObject {
    val answerById = mutableMapOf<String, JSONObject>()
    for (index in 0 until answerItems.length()) {
      val item = answerItems.optJSONObject(index) ?: continue
      val id = item.opt("id")?.toString().orEmpty()
      if (id.isNotBlank()) answerById[id] = item
    }
    val quesDatas = JSONArray()
    val isCompleted = JSONArray()
    val judges = JSONArray()
    for (index in 0 until contentItems.length()) {
      val item = contentItems.optJSONObject(index) ?: continue
      val content = parseContent(item)
      val itemId = item.opt("id")?.toString().orEmpty()
      val answerItem = answerById[itemId] ?: answerItems.optJSONObject(index) ?: JSONObject()
      val built = buildAnswer(content, answerItem)
      quesDatas.put(
        JSONObject()
          .put("instanceId", itemId)
          .put("answer", built.answer.toString())
          .put("context", JSONObject().put("state", "submitted").toString())
          .put("contextVersion", 1)
          .put("answerVersion", built.answerVersion),
      )
      val type = content.optString("type")
      val isStudy = content.optInt("category", -1) == 0 ||
        Regex("^(discussion|rich-text-read)$", RegexOption.IGNORE_CASE).matches(type)
      if (!isStudy) {
        isCompleted.put(true)
        val childReplyType = content.optJSONArray("children")?.optJSONObject(0)?.optString("replyType").orEmpty()
        val replyType = content.optString("replyType").ifBlank { childReplyType.ifBlank { type } }
        judges.put(
          JSONObject()
            .put("value", built.judgeValue)
            .put("question_type", type)
            .put("reply_type", replyType)
            .put(
              "versions",
              JSONObject().put("course", courseVersion).put("group", 1).put("template", 1).put("answer", 3).put("content", 0),
            )
            .put("payloads", JSONArray()),
        )
      }
    }
    return JSONObject()
      .put("quesDatas", quesDatas)
      .put("groupId", groupId)
      .put("isCompleted", isCompleted)
      .put("thirdPartyJudges", judges.toString())
      .put("submitType", if (isCompleted.length() > 0) 1 else 2)
      .put("hideLoading", false)
      .put("associationGroupId", "")
      .put("associationUnitId", "")
      .put("courseId", courseId)
      .put("openId", openId)
      .put("version", "default")
  }

  /**
   * 完成一个必修词汇学练叶子：content → 解密 → 拟人等待 → answer → 提交 → 校验进度。
   * 返回 true 表示进度已通过；shouldStop 触发时返回 false。
   */
  suspend fun complete(
    driver: AutomationDriver,
    course: CourseItem,
    ssoId: String,
    token: String,
    task: TaskItem,
    courseVersionIn: Int,
    shouldStop: () -> Boolean = { false },
  ): Boolean {
    if (token.isBlank()) throw VocabPracticeException("缺少学习页会话信息，请重新打开课程")
    val headers = mapOf(
      "x-annotator-auth-token" to token,
      "Accept" to "application/json, text/plain, */*",
    )
    var courseVersion = courseVersionIn
    if (courseVersion <= 0) {
      val tree = fetchJson(driver, "$UCONTENT/course/api/course/${course.id}/default", headers, "读取课程版本")
      courseVersion = tree.optInt("version", 0)
    }
    val contentRes = fetchJson(
      driver,
      "$UCONTENT/course/api/v3/content/${course.id}/${task.id}/default",
      headers,
      "获取词汇学练内容",
    )
    if (contentRes.optInt("code", -1) != 0) {
      throw VocabPracticeException("获取词汇学练内容失败：code=${contentRes.optInt("code", -1)}")
    }
    val contentItems = parseUnipusJson(decryptPayload(contentRes.optString("content"), contentRes.optString("k")))

    // 模拟学习阶段：按词卡数量拟人等待
    var wordCount = 0
    for (index in 0 until contentItems.length()) {
      val item = contentItems.optJSONObject(index) ?: continue
      val content = parseContent(item)
      val type = content.optString("type").ifBlank { content.optString("replyType") }
      if (type.equals("vocabulary", ignoreCase = true)) {
        wordCount = content.optJSONArray("contents")?.length() ?: 0
        break
      }
    }
    val learnMs = if (wordCount > 0) {
      minOf(25_000L, maxOf(4_000L, wordCount * (900 + Random.nextDouble() * 800).toLong()))
    } else {
      (4_000 + Random.nextDouble() * 3_000).toLong()
    }
    HumanPacing.pause(learnMs, 0, shouldStop)
    if (shouldStop()) return false

    val answerRes = fetchJson(
      driver,
      "$UCONTENT/course/api/v3/answer/${course.id}/${task.id}/default",
      headers,
      "获取词汇学练答案",
    )
    if (answerRes.optInt("code", -1) != 0) {
      throw VocabPracticeException("获取词汇学练答案失败：code=${answerRes.optInt("code", -1)}")
    }
    val answerRaw = answerRes.opt("data")
      ?.takeIf { it != JSONObject.NULL }
      ?.toString()
      ?: answerRes.optString("content")
    val answerItems = parseUnipusJson(decryptPayload(answerRaw, answerRes.optString("k")))

    // 模拟逐题作答的思考时间
    val scoredCount = maxOf(1, contentItems.length() - 1)
    val answerMs = minOf(90_000L, maxOf(6_000L, scoredCount * (1_500 + Random.nextDouble() * 2_200).toLong()))
    HumanPacing.pause(answerMs, 0, shouldStop)
    if (shouldStop()) return false
    HumanPacing.pause(1_500, 1_800, shouldStop)
    if (shouldStop()) return false

    val payload = buildPayload(contentItems, answerItems, course.id, task.id, ssoId, courseVersion)
    val submitHeaders = headers + ("Content-Type" to "application/json; charset=utf-8")
    val submitRes = fetchJson(
      driver,
      "$UCONTENT/course/api/v3/newExploration/submit",
      submitHeaders,
      "提交词汇学练",
      method = "POST",
      body = payload.toString(),
    )
    if (submitRes.optInt("code", -1) != 0) {
      throw VocabPracticeException(
        "词汇学练提交失败：code=${submitRes.optInt("code", -1)} ${submitRes.optString("message")}".trim(),
      )
    }
    val submitState = submitRes.optJSONObject("data")?.optJSONObject("state") ?: JSONObject()
    HumanPacing.pause(1_200, 1_800, shouldStop)

    val progressRes = fetchJson(
      driver,
      "$UCONTENT/api/mobile/user_module/${course.id}/${task.id}/progress/v2",
      headers,
      "校验词汇学练进度",
    )
    val progressState = progressRes.optJSONObject("data")?.optJSONObject("state") ?: JSONObject()
    val stateValue = progressState.optInt("state", submitState.optInt("state", 0))
    val scoreAvg = progressState.optDouble("score_avg", submitState.optDouble("score_avg", 0.0))
    return stateValue == 1 || scoreAvg > 0
  }

  private suspend fun fetchJson(
    driver: AutomationDriver,
    url: String,
    headers: Map<String, String>,
    action: String,
    method: String = "GET",
    body: String? = null,
  ): JSONObject {
    val response = driver.fetch(url, method, headers, body)
    if (response.status != 200) throw VocabPracticeException("${action}失败：HTTP ${response.status}")
    return runCatching { JSONObject(response.text) }.getOrNull()
      ?: throw VocabPracticeException("${action}返回的不是合法 JSON")
  }
}
