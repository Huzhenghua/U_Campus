package com.ucampus.companion

import android.app.Application
import android.webkit.CookieManager
import com.ucampus.companion.automation.CompanionService
import com.ucampus.companion.automation.HumanPacing
import com.ucampus.companion.core.CompanionState
import com.ucampus.companion.core.ConfigStore
import com.ucampus.companion.core.LogBus
import com.ucampus.companion.core.OpenAICompatibleProvider
import com.ucampus.companion.driver.PageLib
import com.ucampus.companion.driver.WebViewDriver
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** 极简依赖容器：把驱动、Provider、配置、日志装配成一个可用的服务实例。 */
object Container {
  // SSO 签发的 jwt cookie 可能落在 uai.unipus.cn 或根域 .unipus.cn，
  // 这里保留主域，detectUserInfo 会同时尝试多个域。
  private const val COOKIE_HOST = "https://uai.unipus.cn"
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  lateinit var logBus: LogBus
    private set
  lateinit var configStore: ConfigStore
    private set
  lateinit var driver: WebViewDriver
    private set
  lateinit var service: CompanionService
    private set

  /** 界面订阅的唯一状态源（状态 + 日志 + 当前页面地址合并）。 */
  lateinit var uiState: StateFlow<CompanionState>
    private set

  fun init(app: Application) {
    if (::service.isInitialized) return
    logBus = LogBus()
    configStore = ConfigStore(app)
    HumanPacing.fast = configStore.loadFast() || HumanPacing.fast
    PageLib.init(app)
    driver = WebViewDriver()
    driver.mobileAdaptScript = PageLib.mobileAdaptScript()
    val provider = OpenAICompatibleProvider { configStore.loadAi() }
    val versionName = runCatching {
      app.packageManager.getPackageInfo(app.packageName, 0).versionName.orEmpty()
    }.getOrDefault("")
    service = CompanionService(
      driver = driver,
      provider = provider,
      configStore = configStore,
      logBus = logBus,
      cookieHeader = { CookieManager.getInstance().getCookie(COOKIE_HOST).orEmpty() },
      appVersion = versionName,
      appContext = app,
    )
    uiState = combine(service.state, logBus.logs, driver.url) { state, logs, url ->
      state.copy(logs = logs, webUrl = url)
    }.stateIn(scope, SharingStarted.Eagerly, service.state.value)
    scope.launch { logBus.add("appReady") }
    // 每次运行同时检查更新（与 DSH 插件更新通道分开，仅识别 android-v* Release）
    service.checkUpdate(manual = false)
  }
}
