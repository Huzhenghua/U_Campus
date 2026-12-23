package com.ucampus.companion.automation

import com.ucampus.companion.core.TaskItem
import com.ucampus.companion.driver.AutomationDriver
import com.ucampus.companion.driver.PageLib
import org.json.JSONObject

/**
 * 题目作答与提交（页面侧），对应 Windows 端
 * publicQuizSnapshot / applyAnswers / submitCurrent 的核心部分。
 * 只负责“读题 → 填答案 → 提交”，AI 调用在 Kotlin 侧 Provider 里。
 */
object QuizSolver {

  data class ApplyReport(val applied: Int, val failed: Int, val skipped: List<String>)

  suspend fun snapshot(driver: AutomationDriver): JSONObject? {
    val raw = PageLib.call(driver, "snapshot") ?: return null
    return runCatching { JSONObject(raw) }.getOrNull()
  }

  /** 把渲染快照转成给 AI 的纯文本输入（结构比 PC 端扁平，但题型信息一致）。 */
  fun buildPrompt(snapshot: JSONObject, task: TaskItem): String {
    val builder = StringBuilder()
    builder.appendLine("Course task: ${task.title}")
    val directions = snapshot.optString("directions", "")
    if (directions.isNotBlank()) builder.appendLine("Directions: $directions")
    val mainText = snapshot.optString("mainText", "")
    if (mainText.isNotBlank()) builder.appendLine("Page text:\n${mainText.take(12000)}")
    val material = snapshot.optString("materialText", "")
    if (material.isNotBlank()) builder.appendLine("Material:\n${material.take(6000)}")
    val wordBank = snapshot.optJSONArray("wordBank")
    if (wordBank != null && wordBank.length() > 0) {
      val words = (0 until wordBank.length()).joinToString(", ") { wordBank.optString(it, "") }
      builder.appendLine("Word bank: $words")
    }
    val choices = snapshot.optJSONArray("choices")
    if (choices != null) {
      for (index in 0 until choices.length()) {
        val group = choices.optJSONObject(index) ?: continue
        val id = group.optString("id", "")
        val kind = group.optString("kind", "choice")
        val prompt = group.optString("prompt", "")
        val options = group.optJSONArray("options")
        val optionText = if (options == null) "" else (0 until options.length()).joinToString(" | ") { i ->
          val option = options.optJSONObject(i) ?: return@joinToString ""
          "${option.optString("key", "")}. ${option.optString("text", "")}"
        }
        builder.appendLine("Item $id (type=$kind): $prompt")
        if (optionText.isNotBlank()) builder.appendLine("  options: $optionText")
      }
    }
    val blanks = snapshot.optJSONArray("blanks")
    if (blanks != null) {
      for (index in 0 until blanks.length()) {
        val blank = blanks.optJSONObject(index) ?: continue
        builder.appendLine("Item ${blank.optString("id", "")} (type=text): ${blank.optString("prompt", "")}")
      }
    }
    return builder.toString()
  }

  /**
   * 按 answers（{"answers":{"choice-1":"B","blank-2":"word"}}）操作页面：
   * 选择题点坐标、填空题直接写值。下拉/排序等复杂题型记为 skipped，交由手动接管。
   */
  suspend fun apply(driver: AutomationDriver, snapshot: JSONObject, answersJson: String): ApplyReport {
    val answers = runCatching {
      val root = JSONObject(answersJson)
      root.optJSONObject("answers") ?: root
    }.getOrNull() ?: return ApplyReport(0, 0, listOf("answers 不是合法 JSON"))

    var applied = 0
    var failed = 0
    val skipped = mutableListOf<String>()

    val choices = snapshot.optJSONArray("choices")
    if (choices != null) {
      for (index in 0 until choices.length()) {
        val group = choices.optJSONObject(index) ?: continue
        val id = group.optString("id", "")
        if (id.isBlank()) {
          skipped.add(group.optString("prompt", "dropdown"))
          continue
        }
        val value = answers.optString(id, "").trim()
        if (value.isBlank()) { skipped.add(id); continue }
        val letter = value.first().uppercaseChar().toString()
        val target = PageLib.call(driver, "optionTarget", "[\"$id\",\"$letter\"]")
          ?: throw IllegalStateException("无法定位选项 $id.$letter")
        val point = runCatching { JSONObject(target) }.getOrNull()
        if (point == null || point.isNull("x")) { failed += 1; continue }
        val click = "__UC__.clickPoint(${point.optDouble("x")}, ${point.optDouble("y")})"
        val result = runCatching { PageLib.run(driver, click) }.getOrNull()
        if (result != null && result.contains("\"ok\":true")) applied += 1 else failed += 1
        kotlinx.coroutines.delay(180)
      }
    }

    val blanks = snapshot.optJSONArray("blanks")
    if (blanks != null) {
      for (index in 0 until blanks.length()) {
        val blank = blanks.optJSONObject(index) ?: continue
        val id = blank.optString("id", "")
        if (id.isBlank()) continue
        val value = answers.optString(id, "")
        if (value.isBlank()) { skipped.add(id); continue }
        val quoted = JSONObject.quote(value)
        val result = runCatching { PageLib.call(driver, "fillBlank", "[\"$id\",$quoted]") }.getOrNull()
        if (result != null && result.contains("\"ok\":true")) applied += 1 else failed += 1
        kotlinx.coroutines.delay(150)
      }
    }

    if (snapshot.optJSONObject("sequence") != null) skipped.add("sequence")
    return ApplyReport(applied, failed, skipped)
  }

  /** 点提交并处理确认弹窗；返回是否点到了提交按钮。 */
  suspend fun submit(driver: AutomationDriver): Boolean {
    val clicked = runCatching {
      PageLib.run(driver, "__UC__.clickText(/^(提交|提交答案|提交作业|提交本页|Submit|Done)$/i)")
    }.getOrNull()
    if (clicked == null || !clicked.contains("\"ok\":true")) return false
    kotlinx.coroutines.delay(1500)
    // 二次确认弹窗（确定/确认/是/OK）
    runCatching { PageLib.run(driver, "__UC__.clickText(/^(确定|确认|是|好的|OK|Yes)$/i)") }
    kotlinx.coroutines.delay(1200)
    return true
  }

  /** 关闭“我知道了/继续”这类提示弹窗。 */
  suspend fun dismissNotice(driver: AutomationDriver) {
    for (attempt in 0..2) {
      val target = runCatching { PageLib.call(driver, "noticeTarget") }.getOrNull() ?: return
      val point = runCatching { JSONObject(target) }.getOrNull() ?: return
      if (point.isNull("x")) return
      runCatching {
        PageLib.run(driver, "__UC__.clickPoint(${point.optDouble("x")}, ${point.optDouble("y")})")
      }
      kotlinx.coroutines.delay(800)
    }
  }
}
