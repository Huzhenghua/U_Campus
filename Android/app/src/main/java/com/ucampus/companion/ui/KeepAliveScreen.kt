package com.ucampus.companion.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.OpenInNew
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.ucampus.companion.core.KeepAlive

/** 后台保活状态快照：回到前台时自动刷新，用于界面提示。 */
@Composable
fun rememberKeepAliveStatus(): KeepAlive.Status {
  val context = LocalContext.current
  val owner = LocalLifecycleOwner.current
  var status by remember { mutableStateOf(KeepAlive.readStatus(context)) }
  DisposableEffect(owner) {
    val observer = LifecycleEventObserver { _, event ->
      if (event == Lifecycle.Event.ON_RESUME) status = KeepAlive.readStatus(context)
    }
    owner.lifecycle.addObserver(observer)
    onDispose { owner.lifecycle.removeObserver(observer) }
  }
  return status
}

/** 申请通知权限（Android 13+）；返回申请动作，调用后系统弹窗。 */
@Composable
fun rememberNotificationPermissionRequester(): () -> Unit {
  val context = LocalContext.current
  var status by remember { mutableStateOf(KeepAlive.readStatus(context)) }
  val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
    status = KeepAlive.readStatus(context)
  }
  return {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !status.notificationsEnabled) {
      launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
    } else if (!status.notificationsEnabled) {
      KeepAlive.openNotificationSettings(context)
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KeepAliveScreen(onBack: () -> Unit) {
  val context = LocalContext.current
  val status = rememberKeepAliveStatus()
  val requestNotification = rememberNotificationPermissionRequester()
  val vendor = remember { KeepAlive.currentVendor() }

  Column(Modifier.fillMaxWidth()) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
      TextButton(onClick = onBack) {
        Icon(Icons.Outlined.ArrowBack, contentDescription = null, modifier = Modifier.size(18.dp))
        Text("返回")
      }
      Text("后台保活", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
    }

    LazyColumn(
      modifier = Modifier.fillMaxWidth(),
      contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 80.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      item {
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("当前状态", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
            Text("机型：${KeepAlive.deviceLabel()}", style = MaterialTheme.typography.bodySmall)
            StatusLine(
              ok = status.batteryWhitelisted,
              okText = "已加入电池优化白名单",
              badText = "未加入电池优化白名单",
            )
            StatusLine(
              ok = status.notificationsEnabled,
              okText = "通知权限已允许（前台服务通知可显示）",
              badText = "通知权限未允许（前台服务通知不显示，锁屏更容易被冻结）",
            )
            Text(
              "刷课时会在锁屏后继续计时，但国产系统（vivo / OPPO / 华为 / 小米等）会按自己的省电策略冻结后台应用，" +
                "请按下方厂商说明放行；两项都打勾后锁屏成功率最高。",
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
        }
      }

      item {
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("一键设置", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
            FlowRow(
              horizontalArrangement = Arrangement.spacedBy(8.dp),
              verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
              Button(onClick = { KeepAlive.requestIgnoreBatteryOptimizations(context) }) {
                Text("加入电池优化白名单")
              }
              OutlinedButton(
                onClick = { requestNotification() },
                enabled = !status.notificationsEnabled,
              ) { Text("授权通知") }
              OutlinedButton(onClick = { KeepAlive.openVendorBackgroundSettings(context) }) {
                Text("自启动 / 后台管理")
              }
              OutlinedButton(onClick = { KeepAlive.openBatteryOptimizationList(context) }) {
                Text("电池优化设置")
              }
              OutlinedButton(onClick = { KeepAlive.openAppDetails(context) }) {
                Text("应用详情页")
              }
            }
          }
        }
      }

      item {
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
          Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
              "你的机型：${vendor.label}",
              style = MaterialTheme.typography.titleMedium,
              color = MaterialTheme.colorScheme.primary,
            )
            Text(vendor.tip, style = MaterialTheme.typography.bodyMedium)
            Text(
              "系统页面若未跳出，说明该 ROM 屏蔽了跳转，请按上面的路径手动查找本应用的「自启动 / 后台耗电 / 省电策略」开关。",
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
        }
      }
    }
  }
}

@Composable
private fun StatusLine(ok: Boolean, okText: String, badText: String) {
  Row(
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    Icon(
      if (ok) Icons.Outlined.CheckCircle else Icons.Outlined.WarningAmber,
      contentDescription = null,
      tint = if (ok) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
      modifier = Modifier.size(16.dp),
    )
    Text(
      if (ok) okText else badText,
      style = MaterialTheme.typography.bodySmall,
      color = if (ok) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.error,
    )
  }
}

/** 保活状态提示条（供刷课时卡片等复用）：未达标时提示并给出跳转入口。 */
@Composable
fun KeepAliveHint(onOpen: () -> Unit, modifier: Modifier = Modifier) {
  val status = rememberKeepAliveStatus()
  if (status.probablySafe) return
  Row(
    modifier = modifier.fillMaxWidth(),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.spacedBy(6.dp),
  ) {
    Icon(
      Icons.Outlined.WarningAmber,
      contentDescription = null,
      tint = MaterialTheme.colorScheme.error,
      modifier = Modifier.size(16.dp),
    )
    Text(
      "当前未加入白名单，可能锁屏被冻结",
      style = MaterialTheme.typography.labelSmall,
      color = MaterialTheme.colorScheme.error,
      modifier = Modifier.weight(1f),
    )
    TextButton(onClick = onOpen) {
      Icon(Icons.Outlined.OpenInNew, contentDescription = null, modifier = Modifier.size(14.dp))
      Text("去设置", style = MaterialTheme.typography.labelSmall)
    }
  }
}

@Composable
fun KeepAliveEntryRow(onOpen: () -> Unit) {
  val status = rememberKeepAliveStatus()
  val requestNotification = rememberNotificationPermissionRequester()
  Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text("后台保活", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
    Text(
      (if (status.batteryWhitelisted) "电池优化白名单：已加入" else "电池优化白名单：未加入") +
        " · " +
        (if (status.notificationsEnabled) "通知权限：已允许" else "通知权限：未允许"),
      style = MaterialTheme.typography.bodySmall,
      color = if (status.probablySafe) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
    )
    FlowRowButtons(
      onOpenGuide = onOpen,
      onRequestNotification = requestNotification,
      notificationEnabled = status.notificationsEnabled,
    )
    Text(
      "锁屏后刷课时仍可能被 vivo / OPPO / 华为等系统冻结，需在厂商的「自启动 / 后台高耗电」里放行本应用。",
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FlowRowButtons(
  onOpenGuide: () -> Unit,
  onRequestNotification: () -> Unit,
  notificationEnabled: Boolean,
) {
  FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Button(onClick = onOpenGuide) {
      Icon(Icons.Outlined.BatteryChargingFull, contentDescription = null, modifier = Modifier.size(16.dp))
      Text("保活引导")
    }
    OutlinedButton(onClick = onRequestNotification, enabled = !notificationEnabled) {
      Icon(Icons.Outlined.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
      Text("授权通知")
    }
  }
}
