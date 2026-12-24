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
  suspend fun apply(
    driver: AutomationDriver,
    snapshot: JSONObject,
    answersJson: String,
    shouldStop: () -> Boolean = { false },
  ): ApplyReport {
    val answers = runCatching {
      val root = JSONObject(answersJson)
      root.optJSONObject("answers") ?: root
    }.getOrNull() ?: return ApplyReport(0, 0, listOf("answers 不是合法 JSON"))

    var applied = 0
    var failed = 0
    val skipped = mutableListOf<String>()
    // 答题前审题停顿（2–5s），与插件 applyAnswers 一致
    HumanPacing.pause(2000, 3000, shouldStop)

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
        val point = locateOption(driver, id, letter)
        if (point == null) {
          failed += 1
          continue
        }
        // 先做拟人停顿，再重新取一次坐标：停顿期间题目区可能重排（React 重渲染），
        // 沿用旧坐标会点到别的元素上（例如误点目录/返回），表现为“页面自己刷新了”。
        HumanPacing.pause(1500, 1500, shouldStop)
        if (shouldStop()) return ApplyReport(applied, failed, skipped)
        val fresh = locateOption(driver, id, letter) ?: point
        val tapped = driver.tap(fresh.first, fresh.second, shouldStop) ||
          runCatching { PageLib.run(driver, "__UC__.clickPoint(${fresh.first}, ${fresh.second})") }
            .getOrNull()?.contains("\"ok\":true") == true
        if (tapped) {
          applied += 1
        } else {
          failed += 1
        }
        kotlinx.coroutines.delay(320L + HumanPacing.rand(0, 380))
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
        // 每次填写前 ≥1.5s + 随机抖动
        HumanPacing.pause(1500, 1500, shouldStop)
        val result = runCatching { PageLib.call(driver, "fillBlank", "[\"$id\",$quoted]") }.getOrNull()
        if (result != null && result.contains("\"ok\":true")) applied += 1 else failed += 1
        kotlinx.coroutines.delay(240L + HumanPacing.rand(0, 320))
      }
    }

    if (snapshot.optJSONObject("sequence") != null) skipped.add("sequence")
    return ApplyReport(applied, failed, skipped)
  }

  /** 点提交并处理确认弹窗；返回是否点到了提交按钮。 */
  suspend fun submit(driver: AutomationDriver, shouldStop: () -> Boolean = { false }): Boolean {
    // 提交前审题停顿（1.8–4.4s）+ 随机滚动（对应插件 humanReviewPause）
    HumanPacing.reviewPause(driver, shouldStop)
    if (trySubmit(driver, shouldStop)) {
      confirmIfNeeded(driver, shouldStop)
      kotlinx.coroutines.delay(1000L + HumanPacing.rand(0, 2500))
      return true
    }
    // 提交按钮通常在学习页底部工具栏（#pc-foot），可能不在视口内或被懒渲染，滚到底再找一次
    runCatching {
      PageLib.run(
        driver,
        "(function(){try{window.scrollTo(0, Math.max(document.body?document.body.scrollHeight:0, document.documentElement.scrollHeight||0));}catch(e){}" +
          "var f=document.querySelector('#pc-foot,.pc-foot,footer');if(f&&f.scrollIntoView)try{f.scrollIntoView({block:'end'});}catch(e){}})()",
      )
    }
    kotlinx.coroutines.delay(1200L + HumanPacing.rand(0, 800))
    if (trySubmit(driver, shouldStop)) {
      confirmIfNeeded(driver, shouldStop)
      kotlinx.coroutines.delay(1000L + HumanPacing.rand(0, 2500))
      return true
    }
    // 也可能被“我知道了 / 长时间未操作”这类提示弹窗挡住
    dismissNotice(driver, shouldStop)
    kotlinx.coroutines.delay(700L + HumanPacing.rand(0, 500))
    if (trySubmit(driver, shouldStop)) {
      confirmIfNeeded(driver, shouldStop)
      kotlinx.coroutines.delay(1000L + HumanPacing.rand(0, 2500))
      return true
    }
    return false
  }

  /** 定位并点击提交按钮；停顿后重新取坐标，避免页面重排导致点偏。 */
  private suspend fun trySubmit(driver: AutomationDriver, shouldStop: () -> Boolean): Boolean {
    val first = submitTarget(driver) ?: return false
    if (!first.optBoolean("ok")) return false
    HumanPacing.pause(900, 900, shouldStop)
    val fresh = submitTarget(driver)?.takeIf { it.optBoolean("ok") } ?: first
    val x = fresh.optDouble("x")
    val y = fresh.optDouble("y")
    return driver.tap(x, y, shouldStop) ||
      runCatching { PageLib.run(driver, "__UC__.clickPoint($x, $y)") }.getOrNull()?.contains("\"ok\":true") == true
  }

  private suspend fun submitTarget(driver: AutomationDriver): JSONObject? =
    runCatching { PageLib.call(driver, "submitTarget") }.getOrNull()
      ?.let { runCatching { JSONObject(it) }.getOrNull() }

  /** 提交按钮探测结果（footer 按钮文本、候选数量、滚动位置），用于失败时输出诊断。 */
  suspend fun probe(driver: AutomationDriver): JSONObject? =
    runCatching { PageLib.call(driver, "submitProbe") }.getOrNull()
      ?.let { runCatching { JSONObject(it) }.getOrNull() }

  /** 页面标识：填答案前后对比，判断页面是否被整体重载（表现为答案丢失、提交按钮消失）。 */
  suspend fun pageToken(driver: AutomationDriver): String =
    runCatching { PageLib.call(driver, "pageToken") }.getOrNull().orEmpty()

  private suspend fun confirmIfNeeded(driver: AutomationDriver, shouldStop: () -> Boolean) {
    kotlinx.coroutines.delay(1100L + HumanPacing.rand(0, 900))
    // 二次确认弹窗（确定/确认/继续提交/是/OK）
    val state = runCatching { PageLib.call(driver, "snapshot") }.getOrNull() ?: return
    val dialogs = runCatching { JSONObject(state).optJSONArray("dialogs")?.length() ?: 0 }.getOrDefault(0)
    if (dialogs <= 0) return
    HumanPacing.tapText(driver, "/^(确定|确认|继续提交|提交|确认提交|是|好的|OK|Yes)$/i", shouldStop)
    kotlinx.coroutines.delay(1400L + HumanPacing.rand(0, 1200))
  }

  /** 取出某选择题某个选项的中心坐标（页面可能已重排，需在点击前重新取）。 */
  private suspend fun locateOption(
    driver: AutomationDriver,
    id: String,
    letter: String,
  ): Pair<Double, Double>? {
    val raw = runCatching { PageLib.call(driver, "optionTarget", "[\"$id\",\"$letter\"]") }.getOrNull() ?: return null
    val point = runCatching { JSONObject(raw) }.getOrNull() ?: return null
    if (point.isNull("x")) return null
    return point.optDouble("x") to point.optDouble("y")
  }

  /** 关闭“我知道了/继续”这类提示弹窗。 */
  suspend fun dismissNotice(driver: AutomationDriver, shouldStop: () -> Boolean = { false }) {
    for (attempt in 0..2) {
      val target = runCatching { PageLib.call(driver, "noticeTarget") }.getOrNull() ?: return
      val point = runCatching { JSONObject(target) }.getOrNull() ?: return
      if (point.isNull("x")) return
      HumanPacing.tap(driver, point.optDouble("x"), point.optDouble("y"), shouldStop)
      kotlinx.coroutines.delay(700L + HumanPacing.rand(0, 500))
    }
  }
}
