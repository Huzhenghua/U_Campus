package com.ucampus.companion.driver

/**
 * 自动化驱动抽象（对齐 Windows 端 AutomationDriver）：
 * 业务层只依赖本接口，Android 用 WebView 实现，后续可换成 UiAutomator2 / Mobilewright。
 */
interface AutomationDriver {
  val label: String

  /** 打开页面并等待加载结束（超时不抛错，由调用方自行判定）。 */
  suspend fun open(url: String)

  /** 重新加载当前页面（hash 路由已稳定后解卡“程序正在初始化”）。 */
  suspend fun reload()

  /** 在页面上下文执行 JS 表达式，返回可 JSON 序列化的值。 */
  suspend fun evaluate(script: String): String?

  /** 当前页面地址。 */
  suspend fun currentUrl(): String

  /** 在页面上下文发起 fetch（自带登录 Cookie），供接口读取复用。 */
  suspend fun fetch(
    url: String,
    method: String = "GET",
    headers: Map<String, String> = emptyMap(),
    body: String? = null,
  ): FetchResult

  /**
   * 抓取学习页会话信息（Authorization / x-annotator-auth-token）。
   * 对应 Windows 端 capturePlayerAuth：Android 侧通过 WebViewClient 拦截请求头实现。
   * 拿不到时返回空 Map，由调用方决定报错。
   */
  suspend fun capturePlayerAuth(timeoutMs: Long = 15000): Map<String, String>

  /** 清除缓存的学习页会话凭据（账号切换时调用，避免用旧 token 读进度）。 */
  fun clearPlayerAuth()

  /**
   * 可信触摸点击：CSS 像素坐标（相对 WebView 视口），由原生 MotionEvent 派发，
   * 页面收到的是 isTrusted=true 的 touch/click。返回 false 表示驱动不支持，
   * 调用方应降级到页面内合成点击（__UC__.clickPoint）。
   */
  suspend fun tap(cssX: Double, cssY: Double, shouldStop: () -> Boolean = { false }): Boolean = false

  /** 可信触摸滑动（CSS 像素坐标）；返回 false 表示不支持或已中止。 */
  suspend fun swipe(
    fromX: Double, fromY: Double, toX: Double, toY: Double,
    shouldStop: () -> Boolean = { false },
  ): Boolean = false
}

/** 页面内 fetch 的结果；status=0 表示 JS 侧异常。 */
data class FetchResult(val status: Int, val text: String = "", val error: String = "")
