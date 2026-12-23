package com.ucampus.companion.driver

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import org.json.JSONTokener
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume

/**
 * 基于 WebView 的驱动实现：页面内 evaluateJavascript + fetch，
 * 与 Windows 端 CdpAutomationDriver 的语义一一对应（open / evaluate / fetch）。
 *
 * WebView 由界面层创建并 [attach]，驱动只负责在页面上下文执行脚本，
 * 这样切到别的 Tab 后仍能继续工作，也便于后续替换成其它驱动。
 */
class WebViewDriver : AutomationDriver {
  override val label: String = "webview"

  private var webView: WebView? = null
  private var trustedTouch: TrustedTouch? = null
  private var pageFinished: CompletableDeferred<Unit>? = null

  /** 由容器在初始化时注入的移动端适配脚本，页面加载完成后立即执行。 */
  var mobileAdaptScript: String = ""

  private val _loading = MutableStateFlow(false)
  val loading: StateFlow<Boolean> = _loading

  private val _url = MutableStateFlow("")
  val url: StateFlow<String> = _url

  private val pending = ConcurrentHashMap<String, CompletableDeferred<FetchResult>>()
  private val tokens = AtomicLong(0)

  /** 从学习页请求头里抓到的会话信息（等价于 Windows 端 capturePlayerAuth 的产物）。 */
  private val playerAuthHeaders = ConcurrentHashMap<String, String>()
  private val _playerAuth = MutableStateFlow<Map<String, String>>(emptyMap())

  /** 清除缓存的播放器认证信息，用于账号切换或重新加载进度时。 */
  override fun clearPlayerAuth() {
    playerAuthHeaders.clear()
    _playerAuth.value = emptyMap()
  }

  /** 页面通过 JS 桥回传 fetch 结果；evaluateJavascript 不会等待 Promise。 */
  private inner class Bridge {
    @JavascriptInterface
    fun deliver(token: String, payload: String) {
      val deferred = pending.remove(token) ?: return
      val result = runCatching {
        val json = JSONObject(payload)
        FetchResult(json.optInt("status", 0), json.optString("text", ""), json.optString("error", ""))
      }.getOrElse { FetchResult(0, "", it.message ?: "bridge payload error") }
      deferred.complete(result)
    }
  }

  @SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
  fun attach(view: WebView) {
    webView = view
    trustedTouch = TrustedTouch(view)
    @Suppress("DEPRECATION")
    view.settings.javaScriptEnabled = true
    @Suppress("DEPRECATION")
    view.settings.domStorageEnabled = true
    @Suppress("DEPRECATION")
    view.settings.databaseEnabled = true
    // ucontent 的 PC 学习页（pc.html）会按 UA 判断平台：Android UA 会走手机端分支
    //（请求 /api/auth/api/user 并判定未登录，陷入 SSO 跳转循环，读不到课程目录）。
    // 与 Windows 端一致，使用桌面 Chrome UA 让它走 PC 分支。
    @Suppress("DEPRECATION")
    val rawUa = view.settings.userAgentString.orEmpty()
    if (rawUa.contains("Android", ignoreCase = true)) {
      val desktopUa = rawUa
        .replace(Regex("\\(Linux; Android[^)]*\\)"), "(Windows NT 10.0; Win64; x64)")
        .replace(" Mobile", "")
        .replace("Version/4.0 ", "")
      @Suppress("DEPRECATION")
      view.settings.userAgentString = desktopUa
    }
    // PC 学习页按宽屏左右分栏渲染，手机窄屏下目录会把题目挤没。
    // 保持布局视口=设备宽度（让页面级适配 CSS 生效），并允许双指缩放作为兜底。
    @Suppress("DEPRECATION")
    view.settings.useWideViewPort = false
    @Suppress("DEPRECATION")
    view.settings.loadWithOverviewMode = false
    @Suppress("DEPRECATION")
    view.settings.setSupportZoom(true)
    @Suppress("DEPRECATION")
    view.settings.builtInZoomControls = true
    @Suppress("DEPRECATION")
    view.settings.displayZoomControls = false
    // SSO/CAS 跳转链跨 sso.unipus.cn / ucontent.unipus.cn / uai.unipus.cn，
    // 必须允许第三方 cookie，否则学习页拿不到会话、陷入登录循环。
    CookieManager.getInstance().setAcceptCookie(true)
    CookieManager.getInstance().setAcceptThirdPartyCookies(view, true)
    view.addJavascriptInterface(Bridge(), BRIDGE_NAME)
    view.webViewClient = object : WebViewClient() {
      override fun onPageStarted(target: WebView?, url: String?, favicon: Bitmap?) {
        _loading.value = true
        if (url != null) _url.value = url
      }

      override fun onPageFinished(target: WebView?, url: String?) {
        _loading.value = false
        if (url != null) _url.value = url
        // 每次页面落定后立即注入移动端适配（目录抽屉 + 题目占满屏宽），脚本幂等。
        if (mobileAdaptScript.isNotEmpty()) {
          target?.evaluateJavascript("try{$mobileAdaptScript}catch(e){}", null)
        }
        pageFinished?.complete(Unit)
      }

      override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?,
      ): WebResourceResponse? {
        // 学习页（ucontent）的接口请求头里带着 x-annotator-auth-token，
        // 这是读取课程目录/进度的凭据；WebView 里没有 CDP 的 Network 事件，只能在这里抓。
        val target = request?.url?.toString().orEmpty()
        if (target.contains(UCONTENT_HOST) && target.contains("/course/api/")) {
          var changed = false
          for ((key, value) in request?.requestHeaders.orEmpty()) {
            when (key.lowercase()) {
              "authorization" -> {
                playerAuthHeaders["Authorization"] = value
                changed = true
              }
              "x-annotator-auth-token" -> {
                playerAuthHeaders["x-annotator-auth-token"] = value
                changed = true
              }
            }
          }
          if (changed) _playerAuth.value = playerAuthHeaders.toMap()
        }
        return null
      }
    }
    _url.value = view.url.orEmpty()
  }

  fun detach() {
    // 保留驱动实例，但解除对 WebView 的引用，避免界面重建后持有已销毁的 View。
    webView = null
    trustedTouch = null
  }

  override suspend fun tap(cssX: Double, cssY: Double, shouldStop: () -> Boolean): Boolean =
    trustedTouch?.tap(cssX, cssY, shouldStop) ?: false

  override suspend fun swipe(
    fromX: Double, fromY: Double, toX: Double, toY: Double,
    shouldStop: () -> Boolean,
  ): Boolean = trustedTouch?.swipe(fromX, fromY, toX, toY, shouldStop) ?: false

  override suspend fun open(url: String) {
    val view = requireView()
    // SPA 的 hash 路由切换不会触发 onPageFinished，同文档跳转不能再干等页面加载。
    // view.url 属于 WebView 方法，必须回主线程读取，否则后台线程调用会抛
    // "A WebView method was called on thread ..."，导致打开课程失败、进度读不到。
    val currentUrl = withContext(Dispatchers.Main) { view.url }
    val sameDocument = stripHash(currentUrl.orEmpty()) == stripHash(url)
    val signal = CompletableDeferred<Unit>()
    pageFinished = signal
    withContext(Dispatchers.Main) { view.loadUrl(url) }
    if (sameDocument) {
      delay(400)
      return
    }
    withTimeoutOrNull(PAGE_TIMEOUT_MS) { signal.await() }
  }

  override suspend fun reload() {
    val view = requireView()
    withContext(Dispatchers.Main) { view.reload() }
  }

  private fun stripHash(url: String): String = url.substringBefore('#')

  override suspend fun evaluate(script: String): String? {
    val view = requireView()
    val expression = """
      (function(){try{var v=($script);return JSON.stringify({ok:true,value:v===undefined?null:v});}catch(e){return JSON.stringify({ok:false,error:String((e&&e.message)||e)});}})()
    """.trimIndent()
    val raw = withContext(Dispatchers.Main) {
      suspendCancellableCoroutine<String?> { cont ->
        view.evaluateJavascript(expression) { result ->
          if (cont.isActive) cont.resume(result)
        }
      }
    } ?: return null
    // evaluateJavascript 返回的是「被 JSON 编码的字符串」，需要先还原成原始字符串。
    val decoded = runCatching { JSONTokener(raw).nextValue() as? String }.getOrNull() ?: return null
    val parsed = runCatching { JSONObject(decoded) }.getOrNull() ?: return null
    return if (parsed.optBoolean("ok", false)) {
      val value = parsed.opt("value")
      if (value == null || value == JSONObject.NULL) null else value.toString()
    } else {
      null
    }
  }

  override suspend fun currentUrl(): String {
    val view = webView ?: return _url.value
    return withContext(Dispatchers.Main) { view.url } ?: _url.value
  }

  override suspend fun fetch(
    url: String,
    method: String,
    headers: Map<String, String>,
    body: String?,
  ): FetchResult {
    val view = requireView()
    val token = tokens.incrementAndGet().toString()
    val deferred = CompletableDeferred<FetchResult>()
    pending[token] = deferred
    val script = buildFetchScript(url, method, headers, body, token)
    withContext(Dispatchers.Main) { view.evaluateJavascript(script, null) }
    val result = withTimeoutOrNull(FETCH_TIMEOUT_MS) { deferred.await() }
    pending.remove(token)
    return result ?: FetchResult(0, "", "页面 fetch 超时")
  }

  private fun buildFetchScript(
    url: String,
    method: String,
    headers: Map<String, String>,
    body: String?,
    token: String,
  ): String {
    val headerJson = JSONObject().apply { headers.forEach { (key, value) -> put(key, value) } }
    val options = StringBuilder()
    options.append("method:").append(JSONObject.quote(method)).append(',')
    options.append("credentials:'include',")
    options.append("headers:").append(headerJson.toString()).append(',')
    if (body != null) options.append("body:").append(JSONObject.quote(body)).append(',')
    return """
      (function(){
        (async function(){
          try{
            var r = await fetch(${JSONObject.quote(url)}, {${options}});
            var t = await r.text();
            $BRIDGE_NAME.deliver(${JSONObject.quote(token)}, JSON.stringify({status:r.status, text:t, error:''}));
          }catch(e){
            $BRIDGE_NAME.deliver(${JSONObject.quote(token)}, JSON.stringify({status:0, text:'', error:String((e&&e.message)||e)}));
          }
        })();
      })();
    """.trimIndent()
  }

  private fun requireView(): WebView =
    webView ?: throw IllegalStateException("学习窗口尚未就绪，请先打开「学习」页")

  override suspend fun capturePlayerAuth(timeoutMs: Long): Map<String, String> {
    val deadline = System.currentTimeMillis() + timeoutMs
    android.util.Log.i("UcampusLog", "capturePlayerAuth start keys=${_playerAuth.value.keys}")
    // 先被动等待：页面加载时通常已经发起过 /course/api/ 请求。
    while (System.currentTimeMillis() < deadline) {
      val current = _playerAuth.value
      if (current["x-annotator-auth-token"] != null) return current
      delay(250)
    }
    // 页面可能早于本次调用就已加载完，拦截器没抓到请求头；
    // 与 Windows 端 capturePlayerAuth 一致，reload 一次让播放器重新发起带凭据的请求。
    val view = webView ?: return _playerAuth.value
    android.util.Log.i("UcampusLog", "capturePlayerAuth fallback reload")
    withContext(Dispatchers.Main) { view.reload() }
    val reloadDeadline = System.currentTimeMillis() + minOf(timeoutMs, 15_000L)
    while (System.currentTimeMillis() < reloadDeadline) {
      val current = _playerAuth.value
      if (current["x-annotator-auth-token"] != null) return current
      delay(250)
    }
    android.util.Log.i("UcampusLog", "capturePlayerAuth miss keys=${_playerAuth.value.keys}")
    return _playerAuth.value
  }

  private companion object {
    const val BRIDGE_NAME = "UcampusBridge"
    const val UCONTENT_HOST = "ucontent.unipus.cn"
    const val PAGE_TIMEOUT_MS = 20_000L
    const val FETCH_TIMEOUT_MS = 40_000L
  }
}
