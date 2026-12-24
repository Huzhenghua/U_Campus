package com.ucampus.companion.automation

import com.ucampus.companion.core.CourseItem
import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.driver.AutomationDriver
import org.json.JSONArray
import org.json.JSONObject

/**
 * 必修任务目录读取，规则与 Windows 端 player.mjs 的
 * loadInventory + flattenTaskTree 保持一致：
 * - 目录来自 ucontent 的 course/api/course/{instance}/default；
 * - 进度来自 course/api/v2/course_progress/{instance}/{unit}/{ssoId}/default；
 * - 只保留 strategies.required 的叶子；pass>0 或 pass2>0 视为已完成。
 */
object Inventory {
  const val UCONTENT = "https://ucontent.unipus.cn"

  data class Result(val tasks: List<TaskItem>, val courseVersion: Int, val missing: List<String>)

  class InventoryException(message: String) : Exception(message)

  suspend fun load(driver: AutomationDriver, tutorial: CourseItem, ssoId: String): Result {
    val auth = driver.capturePlayerAuth(15_000)
    val token = auth["x-annotator-auth-token"]
      ?: throw InventoryException("未拿到学习页会话信息（x-annotator-auth-token），请在「学习」页重新打开课程后再试")
    val headers = mapOf(
      "x-annotator-auth-token" to token,
      "Accept" to "application/json, text/plain, */*",
    )

    val treeResponse = driver.fetch("$UCONTENT/course/api/course/${tutorial.id}/default", headers = headers)
    if (treeResponse.status != 200) {
      throw InventoryException("获取课程目录失败：HTTP ${treeResponse.status}")
    }
    val treePayload = runCatching { JSONObject(treeResponse.text) }.getOrNull()
      ?: throw InventoryException("课程目录不是合法 JSON")
    if (treePayload.optInt("code", -1) != 0) {
      throw InventoryException("课程目录返回异常：code=${treePayload.optInt("code", -1)}")
    }
    val tree = when (val raw = treePayload.opt("course")) {
      is JSONObject -> raw
      is String -> runCatching { JSONObject(raw) }.getOrNull()
        ?: throw InventoryException("课程目录结构异常")
      else -> throw InventoryException("课程目录结构异常")
    }
    val units = tree.optJSONArray("units") ?: throw InventoryException("课程目录缺少 units")
    val courseVersion = treePayload.optInt("version", 0)

    val progressByUnit = mutableMapOf<String, JSONObject>()
    for (index in 0 until units.length()) {
      val unitNode = units.optJSONObject(index) ?: continue
      val unitUrl = unitNode.optString("url", "")
      if (unitUrl.isBlank() || unitUrl == "undefined") continue
      val progress = driver.fetch(
        "$UCONTENT/course/api/v2/course_progress/${tutorial.id}/$unitUrl/$ssoId/default",
        headers = headers,
      )
      if (progress.status != 200) continue
      val rt = runCatching { JSONObject(progress.text) }.getOrNull()?.optJSONObject("rt") ?: continue
      if (rt.optJSONObject("leafs") != null) progressByUnit[unitUrl] = rt
    }
    if (progressByUnit.isEmpty()) {
      throw InventoryException("获取学习进度失败，登录可能已过期，请重新登录")
    }

    val collector = Collector(progressByUnit)
    for (index in 0 until units.length()) {
      val unitNode = units.optJSONObject(index) ?: continue
      val unitUrl = unitNode.optString("url", "")
      val unitTitle = unitNode.optString("name", unitUrl)
      collector.walk(unitNode, emptyList(), emptyList(), unitUrl, unitTitle, index + 1)
    }
    return Result(collector.tasks.toList(), courseVersion, collector.missing.toList())
  }

  /**
   * 读取单个叶子的最新完成状态（对应 Windows 端 refreshTaskProgress）。
   * 返回 null 表示读不到（网络或登录问题），由调用方决定是否重试。
   */
  suspend fun leafComplete(
    driver: AutomationDriver,
    tutorial: CourseItem,
    ssoId: String,
    unit: String,
    token: String,
    taskId: String,
  ): Boolean? {
    if (unit.isBlank() || token.isBlank()) return null
    val headers = mapOf(
      "x-annotator-auth-token" to token,
      "Accept" to "application/json, text/plain, */*",
    )
    val response = driver.fetch(
      "$UCONTENT/course/api/v2/course_progress/${tutorial.id}/$unit/$ssoId/default",
      headers = headers,
    )
    if (response.status != 200) return null
    val leaf = runCatching { JSONObject(response.text) }.getOrNull()
      ?.optJSONObject("rt")
      ?.optJSONObject("leafs")
      ?.optJSONObject(taskId) ?: return null
    val state = leaf.optJSONObject("state")
    val pass = state?.optInt("pass", 0) ?: 0
    val pass2 = state?.optInt("pass2", 0) ?: 0
    return pass > 0 || pass2 > 0
  }

  /** 播放器 URL，与 Windows 端 playerUrlFor 一致。 */  fun playerUrl(tutorial: CourseItem, path: String = ""): String {
    val query = buildString {
      append("cid=").append(tutorial.classId)
      append("&theme=3264FA")
      append("&aitutorialId=").append(tutorial.schCourseId)
      append("&cloudCurriculaId=").append(tutorial.offeringId)
      append("&source=cloud")
      append("&sourceCallBackUrl=").append("https://uai.unipus.cn/app/cmgt/resource-detail/?courseResourceId=").append(tutorial.resourcePk)
      append("&courseResourceId=").append(tutorial.resourcePk)
    }
    var url = "$UCONTENT/_explorationpc_default/pc.html?$query"
    if (path.isNotBlank()) url += "#/${tutorial.id}/courseware/$path"
    return url
  }

  /**
   * 给播放器 URL 加一次性随机查询参数，强制**整页加载**。
   *
   * 平台的「学习时长」只记在整页加载那一刻 URL 里的小节上：同文档的 hash 路由切换
   * （只改 # 后面）不会换账本，时长仍然算到上次整页加载的那一节（通常已达 1220 秒上限），
   * 表现为本地计时在走、平台学习时长不涨。查询串不同 → WebView 重新加载文档 → 账本切到目标小节。
   */
  fun forceReloadUrl(url: String, nonce: Long = System.nanoTime()): String {
    val hashIndex = url.indexOf('#')
    val base = if (hashIndex >= 0) url.substring(0, hashIndex) else url
    val hash = if (hashIndex >= 0) url.substring(hashIndex) else ""
    val sep = if (base.contains('?')) '&' else '?'
    return "$base${sep}_r=$nonce$hash"
  }

  /** 打开指定任务并强制整页加载（用于切换任务/小节的场景）。 */
  fun taskPlayerUrl(tutorial: CourseItem, path: String): String =
    forceReloadUrl(playerUrl(tutorial, path))

  private class Collector(private val progressByUnit: Map<String, JSONObject>) {
    val tasks = mutableListOf<TaskItem>()
    val missing = mutableListOf<String>()

    fun walk(
      node: JSONObject,
      urls: List<String>,
      names: List<String>,
      unit: String,
      unitTitle: String,
      unitNumber: Int,
    ) {
      val url = node.optString("url", "")
      val hasUrl = url.isNotEmpty() && url != "undefined"
      val nextUrls = if (hasUrl) urls + url else urls
      val nodeName = node.optString("name", "")
      val nextNames = if (nodeName.isNotEmpty()) names + nodeName else names

      val children = node.optJSONArray("children")
      if (children != null && children.length() > 0) {
        for (index in 0 until children.length()) {
          val child = children.optJSONObject(index) ?: continue
          walk(child, nextUrls, nextNames, unit, unitTitle, unitNumber)
        }
        return
      }
      if (!hasUrl) return

      val base = node.optString("base", "")
      val tab = node.optString("tab_type", "")
      val isVocabPractice = base.equals("vocabulary-learn-practice", ignoreCase = true)
      val leafs = progressByUnit[unit]?.optJSONObject("leafs")
      val progress = leafs?.optJSONObject(url)
      if (progress == null) missing.add(url)
      val strategies = progress?.optJSONObject("strategies")
      if (strategies?.optBoolean("required", false) != true) return

      val state = progress.optJSONObject("state")
      val pass = state?.optInt("pass", 0) ?: 0
      val pass2 = state?.optInt("pass2", 0) ?: 0
      val tabLower = tab.lowercase()
      val isRichText = base.equals("rich-text-read", ignoreCase = true) || tabLower == "interaction"
      val isVocabularyPage = base.equals("vocabulary", ignoreCase = true) || tabLower == "vocabulary"
      val likelyManual = !isVocabPractice && !isRichText && !isVocabularyPage &&
        (MANUAL_BASE.containsMatchIn(base) || tabLower !in setOf("task", "text", "video", "check"))
      val kind = when {
        isVocabPractice -> "vocab-practice"
        isVocabularyPage -> "vocabulary"
        isRichText -> "reading"
        tabLower == "video" -> "media"
        tabLower == "text" -> "reading"
        tabLower == "task" -> "quiz"
        tabLower == "check" -> "vocabulary"
        else -> "other"
      }
      val unitLabel = if (UNIT_PREFIX.containsMatchIn(unitTitle)) unitTitle else "Unit $unitNumber"
      // scoreDetail 全 0 表示该任务不参与计分（如 discussion），0 分不能作为“需重做”依据。
      val scoreDetail = node.optJSONArray("scoreDetail")
      val graded = scoreDetail?.let { array -> anyPositive(array) } ?: true

      tasks.add(
        TaskItem(
          id = url,
          unit = unit,
          unitLabel = unitLabel,
          title = (nextNames + node.optString("name", url)).joinToString(" > "),
          name = node.optString("name", url),
          base = base,
          tab = tab,
          kind = kind,
          path = nextUrls.joinToString("/"),
          complete = pass > 0 || pass2 > 0,
          graded = graded,
          duration = progress.optInt("duration", 0),
          likelyManual = likelyManual,
        ),
      )
    }

    private fun anyPositive(array: JSONArray): Boolean {
      for (index in 0 until array.length()) {
        if (array.optDouble(index, 0.0) > 0) return true
      }
      return false
    }
  }

  private val MANUAL_BASE = Regex(
    "roleplay|presentation|discussion|multimedia_upload|scoopforsentencesrecord|exit_ticket",
    RegexOption.IGNORE_CASE,
  )
  private val UNIT_PREFIX = Regex("^Unit\\b", RegexOption.IGNORE_CASE)
}
