package com.ucampus.companion.driver

import android.content.Context
import org.json.JSONObject

/**
 * 页面侧脚本管理：
 * - `assets/js/player.js` 与 Windows 端 `core/pages/player.js` 完全一致（题目快照/选项坐标/媒体控制）；
 * - `assets/js/auto.js` 提供可信点击、按文本点按钮等动作。
 * 通过 evaluate 注入后，用 [call] 调用 `globalThis.__DSH_UNIPUS__` 上的方法。
 */
object PageLib {
  private var playerScript = ""
  private var helperScript = ""
  private var mobileAdaptScript = ""

  fun init(context: Context) {
    if (playerScript.isNotEmpty()) return
    playerScript = context.assets.open("js/player.js").bufferedReader().use { it.readText() }
    helperScript = context.assets.open("js/auto.js").bufferedReader().use { it.readText() }
    mobileAdaptScript = context.assets.open("js/mobile-adapt.js").bufferedReader().use { it.readText() }
  }

  /** 供 WebViewDriver 在页面加载完成时注入（onPageFinished 是同步回调，不走 suspend）。 */
  fun mobileAdaptScript(): String = mobileAdaptScript

  suspend fun inject(driver: AutomationDriver) {
    driver.evaluate(playerScript)
    driver.evaluate(helperScript)
    // SPA hash 路由切换不触发 onPageFinished，这里再兜底注入一次（脚本幂等）。
    if (mobileAdaptScript.isNotEmpty()) driver.evaluate(mobileAdaptScript)
  }

  /** 调用页面内 `__DSH_UNIPUS__[method](...args)`，返回 JSON 文本（对象/数组/原始值都被序列化）。 */
  suspend fun call(driver: AutomationDriver, method: String, args: String = "[]"): String? {
    val expression = "(()=>{const L=globalThis.__DSH_UNIPUS__;if(!L)throw new Error('player lib not injected');" +
      "return JSON.stringify(L[${JSONObject.quote(method)}](...$args));})()"
    return driver.evaluate(expression)
  }

  /** 直接执行一段页面表达式（用于点击等辅助动作）。 */
  suspend fun run(driver: AutomationDriver, expression: String): String? = driver.evaluate(expression)
}
