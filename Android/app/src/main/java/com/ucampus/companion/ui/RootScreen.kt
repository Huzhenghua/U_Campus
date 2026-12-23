package com.ucampus.companion.ui

import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Article
import androidx.compose.material.icons.outlined.FactCheck
import androidx.compose.material.icons.outlined.Help
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.LibraryBooks
import androidx.compose.material.icons.outlined.Login
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.viewmodel.compose.viewModel
import com.ucampus.companion.Container
import com.ucampus.companion.core.CompanionState

private enum class Tab(val label: String, val icon: ImageVector) {
  Overview("总览", Icons.Outlined.Home),
  Learn("学习", Icons.Outlined.School),
  Logs("日志", Icons.Outlined.Article),
  Settings("设置", Icons.Outlined.Settings),
  Status("进度", Icons.Outlined.FactCheck),
}

@Composable
fun RootScreen() {
  val vm: CompanionViewModel = viewModel()
  val state by vm.state.collectAsState()
  val tabName by vm.tab.collectAsState()
  val current = runCatching { Tab.valueOf(tabName) }.getOrDefault(Tab.Overview)
  var showGuide by remember { mutableStateOf(!vm.hasSeenGuide()) }

  Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
    // 学习窗口始终保留在组合中：切到其它页不销毁 WebView，登录态与页面进度不丢。
    Box(
      Modifier
        .fillMaxSize()
        .padding(top = if (current == Tab.Learn) 64.dp else 0.dp, bottom = 60.dp),
    ) {
      LearnWebHost(Modifier.fillMaxSize())
    }

    if (current == Tab.Learn) {
      LearnTopBar(
        state = state,
        onLogin = vm::openLogin,
        onCheck = vm::checkLogin,
        onCourses = vm::openCourseManagement,
        modifier = Modifier.align(Alignment.TopCenter),
      )
    }

    if (current != Tab.Learn) {
      Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Box(Modifier.padding(bottom = 60.dp)) {
          when (current) {
            Tab.Overview -> OverviewScreen(state = state, vm = vm)
            Tab.Logs -> LogsScreen(state = state, onClear = vm::clearLogs)
            Tab.Settings -> SettingsScreen(state = state, vm = vm)
            Tab.Status -> StatusScreen(state = state, vm = vm)
            Tab.Learn -> Unit
          }
        }
      }
    }

    BottomBar(
      current = current,
      onSelect = { vm.selectTab(it.name) },
      onHelp = { showGuide = true },
      modifier = Modifier.align(Alignment.BottomCenter),
    )

    if (showGuide) {
      GuideDialog(onDismiss = {
        showGuide = false
        vm.markGuideSeen()
      })
    }
  }
}

@Composable
private fun BottomBar(
  current: Tab,
  onSelect: (Tab) -> Unit,
  onHelp: () -> Unit,
  modifier: Modifier = Modifier,
) {
  Surface(
    color = MaterialTheme.colorScheme.surface,
    modifier = modifier.fillMaxWidth(),
    shadowElevation = 8.dp,
  ) {
    Row(
      Modifier.fillMaxWidth().height(60.dp).padding(horizontal = 4.dp),
      horizontalArrangement = Arrangement.SpaceEvenly,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      for (tab in Tab.entries) {
        val selected = tab == current
        val tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
        Column(
          modifier = Modifier
            .weight(1f)
            .background(
              color = if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
              shape = RoundedCornerShape(12.dp),
            )
            .clickable { onSelect(tab) }
            .padding(vertical = 6.dp),
          horizontalAlignment = Alignment.CenterHorizontally,
          verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
          Icon(tab.icon, contentDescription = null, tint = tint, modifier = Modifier.size(20.dp))
          Text(tab.label, style = MaterialTheme.typography.labelSmall, color = tint, maxLines = 1)
        }
      }
      // 固定的帮助入口：随时重新打开使用教程
      Column(
        modifier = Modifier
          .background(
            color = Color.Transparent,
            shape = RoundedCornerShape(12.dp),
          )
          .clickable(onClick = onHelp)
          .padding(vertical = 6.dp, horizontal = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
      ) {
        Icon(
          Icons.Outlined.Help,
          contentDescription = "使用教程",
          tint = MaterialTheme.colorScheme.secondary,
          modifier = Modifier.size(20.dp),
        )
        Text("帮助", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.secondary, maxLines = 1)
      }
    }
  }
}

@Composable
private fun LearnTopBar(
  state: CompanionState,
  onLogin: () -> Unit,
  onCheck: () -> Unit,
  onCourses: () -> Unit,
  modifier: Modifier = Modifier,
) {
  Surface(color = MaterialTheme.colorScheme.surface, modifier = modifier.fillMaxWidth()) {
    Row(
      Modifier.fillMaxWidth().height(64.dp).padding(horizontal = 8.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
      Icon(
        Icons.Outlined.Public,
        contentDescription = null,
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.size(16.dp),
      )
      Text(
        state.webUrl.ifBlank { "https://uai.unipus.cn/app/home" },
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier.weight(1f).padding(start = 6.dp),
      )
      TextButton(onClick = onLogin, contentPadding = PaddingValues(horizontal = 8.dp)) {
        Icon(Icons.Outlined.Login, contentDescription = null, modifier = Modifier.size(16.dp))
        Text("登录", style = MaterialTheme.typography.labelMedium)
      }
      TextButton(onClick = onCheck, contentPadding = PaddingValues(horizontal = 8.dp)) {
        Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
        Text("检查", style = MaterialTheme.typography.labelMedium)
      }
      TextButton(onClick = onCourses, contentPadding = PaddingValues(horizontal = 8.dp)) {
        Icon(Icons.Outlined.LibraryBooks, contentDescription = null, modifier = Modifier.size(16.dp))
        Text("课程", style = MaterialTheme.typography.labelMedium)
      }
    }
  }
}

@Composable
private fun LearnWebHost(modifier: Modifier = Modifier) {
  var webRef by remember { mutableStateOf<WebView?>(null) }
  AndroidView(
    modifier = modifier,
    factory = { context ->
      WebView(context).apply {
        layoutParams = ViewGroup.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT,
        )
        // SSO 登录要跨域带 Cookie，必须允许第三方 Cookie。
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        Container.driver.attach(this)
        webRef = this
        loadUrl(HOME_URL)
      }
    },
  )
  DisposableEffect(Unit) {
    onDispose {
      Container.driver.detach()
      webRef?.destroy()
      webRef = null
    }
  }
}

private const val HOME_URL = "https://uai.unipus.cn/app/home"
