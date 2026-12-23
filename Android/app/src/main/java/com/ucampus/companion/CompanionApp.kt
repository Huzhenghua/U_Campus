package com.ucampus.companion

import android.app.Application
import android.content.pm.ApplicationInfo
import android.webkit.WebView

class CompanionApp : Application() {
  override fun onCreate() {
    super.onCreate()
    Container.init(this)
    // 调试构建下允许用 chrome://inspect 连 WebView，便于排查页面内脚本问题。
    val debuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    if (debuggable) WebView.setWebContentsDebuggingEnabled(true)
  }
}
