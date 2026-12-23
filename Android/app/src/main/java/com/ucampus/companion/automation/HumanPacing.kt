package com.ucampus.companion.automation

import com.ucampus.companion.driver.AutomationDriver
import com.ucampus.companion.driver.PageLib
import kotlinx.coroutines.delay
import kotlin.random.Random

/**
 * 拟人节奏（降风控），移植自 Windows 端 `lib/player.mjs` 的
 * `humanPause` / `humanReviewPause`：每次点击/填写前至少等待 1.5 秒并叠加随机抖动，
 * 提交前做审题停顿与随机滚动，避免操作看起来像瞬间执行的脚本。
 *
 * WebView 没有 CDP Input 通道，因此可信鼠标轨迹（`mouse.mjs` 的 `humanClick`）无法原样移植，
 * 这里保留所有可移植的时间节奏与页面内滚动模拟。
 *
 * 调试时可通过系统属性 `ucampus.fast=1`（等价于插件 `DSH_UNIPUS_FAST=1`）或 [fast] 跳过等待。
 */
object HumanPacing {
  @Volatile var fast: Boolean = runCatching { System.getProperty("ucampus.fast") == "1" }.getOrDefault(false)

  suspend fun pause(minMs: Long = 1500, jitterMs: Long = 1500, shouldStop: () -> Boolean = { false }) {
    if (fast) return
    val total = minMs.coerceAtLeast(0) + if (jitterMs > 0) Random.nextLong(0, jitterMs + 1) else 0
    // 分段等待以便及时响应停止
    var left = total
    while (left > 0 && !shouldStop()) {
      val step = minOf(left, 250L)
      delay(step)
      left -= step
    }
  }

  /** 提交前审题停顿（1.8–4.4s）+ 随机滚动模拟鼠标活动（对应插件 humanReviewPause）。 */
  suspend fun reviewPause(driver: AutomationDriver, shouldStop: () -> Boolean = { false }) {
    if (fast) return
    pause(1800, 2600, shouldStop)
    if (shouldStop()) return
    runCatching {
      val dy = if (Random.nextBoolean()) -42 else 42
      PageLib.run(driver, "window.scrollBy(0, $dy);")
    }
    pause(180, 320, shouldStop)
  }

  fun rand(min: Int, maxExclusive: Int): Int =
    if (maxExclusive <= min) min else Random.nextInt(min, maxExclusive)

  /**
   * 可信触摸点击（含拟人等待与降级）：先等 ≥1.5s + 抖动，再尝试原生 MotionEvent 点击；
   * 若驱动不支持或派发失败，回退到页面内 __UC__.clickPoint 合成点击。返回是否点中。
   */
  suspend fun tap(
    driver: AutomationDriver,
    x: Double,
    y: Double,
    shouldStop: () -> Boolean = { false },
  ): Boolean {
    pause(1500, 1500, shouldStop)
    if (driver.tap(x, y, shouldStop)) return true
    val result = runCatching { PageLib.run(driver, "__UC__.clickPoint($x, $y)") }.getOrNull()
    return result != null && result.contains("\"ok\":true")
  }

  /**
   * 按文本定位并可信点击（含拟人等待与降级）：先取坐标，再走 [tap]。
   * 用于提交/确认/翻页等按钮，避免直接用 JS 合成点击。
   */
  suspend fun tapText(
    driver: AutomationDriver,
    pattern: String,
    shouldStop: () -> Boolean = { false },
  ): Boolean {
    val raw = runCatching { PageLib.run(driver, "__UC__.textTarget($pattern)") }.getOrNull() ?: return false
    val point = runCatching { org.json.JSONObject(raw) }.getOrNull() ?: return false
    if (point.optBoolean("ok") != true) return false
    return tap(driver, point.optDouble("x"), point.optDouble("y"), shouldStop)
  }
}
