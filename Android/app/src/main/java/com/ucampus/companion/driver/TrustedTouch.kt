package com.ucampus.companion.driver

import android.annotation.SuppressLint
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.webkit.WebView
import com.ucampus.companion.automation.HumanPacing
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlin.math.sin
import kotlin.random.Random

/**
 * 安卓端专属可信触摸注入器。
 *
 * 与 Windows 端 `mouse.mjs`（CDP `Input.dispatchMouseEvent`）不同，安卓 WebView 没有 CDP 输入通道，
 * 但可以直接把原生 `MotionEvent` 交给 `WebView.dispatchTouchEvent`：事件进入 Chromium 原生输入管线，
 * 页面收到的是 `isTrusted === true` 的 touch/pointer/click，而非 `__UC__.clickPoint` 的 JS 合成事件。
 *
 * 坐标换算：页面 JS `getBoundingClientRect()` 为 CSS 像素；在 `width=device-width, initial-scale=1`
 * 的视口下 1 CSS px = 1 dp = density 物理像素，而 View 的 MotionEvent 坐标是物理像素，
 * 故 `viewPx = cssPx * density`。
 */
class TrustedTouch(private val view: WebView) {
  private val density: Float get() = view.resources.displayMetrics.density.coerceAtLeast(1f)

  /** 拟人点击：落点微抖 + 若干微移 + 随机按压缩放，全程原生可信触摸。 */
  suspend fun tap(cssX: Double, cssY: Double, shouldStop: () -> Boolean = { false }): Boolean =
    withContext(Dispatchers.Main) {
      if (shouldStop()) return@withContext false
      runCatching {
        val tx = cssX.toFloat() * density
        val ty = cssY.toFloat() * density
        if (tx < 0 || ty < 0 || tx > view.width || ty > view.height) return@withContext false
        val down = SystemClock.uptimeMillis()
        // 落点加入 ±1.5 CSS px 抖动，避免每次点击像素级重合
        val jx = (Random.nextFloat() - 0.5f) * 3f * density
        val jy = (Random.nextFloat() - 0.5f) * 3f * density
        dispatch(down, down, MotionEvent.ACTION_DOWN, tx + jx, ty + jy)
        val steps = 2 + Random.nextInt(3)
        var t = down
        for (i in 1..steps) {
          if (shouldStop()) {
            dispatch(down, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, tx, ty)
            return@withContext false
          }
          if (!HumanPacing.fast) {
            t += (14 + Random.nextInt(22)).toLong()
            delay((t - SystemClock.uptimeMillis()).coerceAtLeast(0))
          }
          val progress = i.toFloat() / steps
          dispatch(down, t, MotionEvent.ACTION_MOVE, tx + jx * (1 - progress), ty + jy * (1 - progress))
        }
        if (!HumanPacing.fast) {
          t += (55 + Random.nextInt(85)).toLong()
          delay((t - SystemClock.uptimeMillis()).coerceAtLeast(0))
        }
        dispatch(down, t, MotionEvent.ACTION_UP, tx, ty)
        true
      }.getOrDefault(false)
    }

  /** 拟人滑动：缓出曲线 + 轻微弧度，用于模拟手指翻页/滚动。 */
  suspend fun swipe(
    fromX: Double, fromY: Double, toX: Double, toY: Double,
    shouldStop: () -> Boolean = { false },
  ): Boolean = withContext(Dispatchers.Main) {
    if (shouldStop()) return@withContext false
    runCatching {
      val sx = fromX.toFloat() * density
      val sy = fromY.toFloat() * density
      val ex = toX.toFloat() * density
      val ey = toY.toFloat() * density
      val down = SystemClock.uptimeMillis()
      dispatch(down, down, MotionEvent.ACTION_DOWN, sx, sy)
      val steps = 10 + Random.nextInt(6)
      val duration = 260 + Random.nextInt(180)
      val arc = (Random.nextFloat() - 0.5f) * 18f * density
      for (i in 1..steps) {
        if (shouldStop()) {
          dispatch(down, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, ex, ey)
          return@withContext false
        }
        val t = down + duration.toLong() * i / steps
        if (!HumanPacing.fast) delay((t - SystemClock.uptimeMillis()).coerceAtLeast(0))
        val progress = i.toFloat() / steps
        val eased = 1 - (1 - progress) * (1 - progress)
        val x = sx + (ex - sx) * eased + sin(Math.PI * progress).toFloat() * arc
        val y = sy + (ey - sy) * eased
        dispatch(down, t, MotionEvent.ACTION_MOVE, x, y)
      }
      dispatch(down, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, ex, ey)
      true
    }.getOrDefault(false)
  }

  @SuppressLint("Recycle")
  private fun dispatch(down: Long, event: Long, action: Int, x: Float, y: Float) {
    val pressure = 0.35f + Random.nextFloat() * 0.35f
    val size = 0.16f + Random.nextFloat() * 0.14f
    val ev = MotionEvent.obtain(down, event, action, x, y, pressure, size, 0, 1f, 1f, 0, 0)
    ev.source = InputDevice.SOURCE_TOUCHSCREEN
    view.dispatchTouchEvent(ev)
    ev.recycle()
  }
}
