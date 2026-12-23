package com.ucampus.companion.core

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat

/**
 * 后台保活辅助：识别厂商、检查电池优化白名单与通知权限，
 * 并给出各厂商「自启动 / 后台高耗电」设置的跳转入口。
 *
 * 说明：国产 ROM（vivo GreezeManager、OPPO 应用速冻、华为应用启动管理等）
 * 会忽略标准的 Doze 白名单，必须让用户在厂商自有开关里放行，应用无法代劳。
 */
object KeepAlive {
  enum class Vendor(val label: String, val tip: String) {
    XIAOMI(
      "小米 / Redmi",
      "设置 → 应用设置 → 应用管理 → 本应用 → 省电策略选「无限制」，并允许「自启动」。",
    ),
    VIVO(
      "vivo / iQOO",
      "设置 → 电池 → 后台耗电管理 → 本应用选「允许后台高耗电」，并在「自启动」中允许。",
    ),
    OPPO(
      "OPPO / 一加 / realme",
      "设置 → 电池 → 更多设置 → 应用速冻，关闭本应用的自动速冻；并在「自启动管理」中允许。",
    ),
    HUAWEI(
      "华为",
      "设置 → 应用 → 应用启动管理 → 本应用关闭「自动管理」，勾选「允许自启动 / 允许后台活动」。",
    ),
    HONOR(
      "荣耀",
      "设置 → 应用 → 应用启动管理 → 本应用关闭「自动管理」，勾选「允许自启动 / 允许后台活动」。",
    ),
    SAMSUNG(
      "三星",
      "设置 → 电池 → 后台使用限制，把本应用加入「永不休眠的应用」。",
    ),
    MEIZU(
      "魅族",
      "设置 → 电量管理 → 后台管理 → 本应用允许后台运行。",
    ),
    OTHER(
      "其它机型",
      "请在系统设置的「电池 / 应用管理」中允许本应用后台运行，并关闭针对本应用的省电限制。",
    ),
  }

  fun currentVendor(): Vendor {
    val raw = (Build.MANUFACTURER + " " + Build.BRAND + " " + Build.DEVICE).lowercase()
    return when {
      raw.contains("xiaomi") || raw.contains("redmi") || raw.contains("poco") -> Vendor.XIAOMI
      raw.contains("vivo") || raw.contains("iqoo") -> Vendor.VIVO
      raw.contains("oppo") || raw.contains("realme") || raw.contains("oneplus") || raw.contains("oplus") -> Vendor.OPPO
      raw.contains("honor") -> Vendor.HONOR
      raw.contains("huawei") -> Vendor.HUAWEI
      raw.contains("samsung") -> Vendor.SAMSUNG
      raw.contains("meizu") -> Vendor.MEIZU
      else -> Vendor.OTHER
    }
  }

  fun deviceLabel(): String = "${Build.MANUFACTURER} ${Build.MODEL}".trim()

  data class Status(
    val batteryWhitelisted: Boolean,
    val notificationsEnabled: Boolean,
  ) {
    /** 各厂商实际还要求自启动/后台活动，这里只按可检测项给粗略判断。 */
    val probablySafe: Boolean get() = batteryWhitelisted && notificationsEnabled
  }

  fun readStatus(context: Context): Status {
    val app = context.applicationContext
    val whitelisted = runCatching {
      val pm = app.getSystemService(Context.POWER_SERVICE) as? PowerManager
      pm?.isIgnoringBatteryOptimizations(app.packageName) ?: false
    }.getOrDefault(false)
    val notifications = runCatching {
      NotificationManagerCompat.from(app).areNotificationsEnabled()
    }.getOrDefault(false)
    return Status(whitelisted, notifications)
  }

  /** 直接弹出系统「忽略电池优化」授权（部分 ROM 上会被替换为自有页面或无效）。 */
  fun requestIgnoreBatteryOptimizations(context: Context) {
    val app = context.applicationContext
    if (readStatus(app).batteryWhitelisted) {
      openBatteryOptimizationList(app)
      return
    }
    val requested = runCatching {
      app.startActivity(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
          .setData(Uri.parse("package:${app.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }.isSuccess
    if (!requested) openBatteryOptimizationList(app)
  }

  fun openBatteryOptimizationList(context: Context) {
    val app = context.applicationContext
    runCatching {
      app.startActivity(
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
  }

  /** 本应用的系统详情页（应用信息 → 电池 / 权限 / 通知）。 */
  fun openAppDetails(context: Context) {
    val app = context.applicationContext
    runCatching {
      app.startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
          .setData(Uri.parse("package:${app.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
  }

  fun openNotificationSettings(context: Context) {
    val app = context.applicationContext
    runCatching {
      app.startActivity(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, app.packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
  }

  /** 跳厂商的自启动 / 后台管理页；全部不可用时回落到应用详情页。返回是否命中厂商页。 */
  fun openVendorBackgroundSettings(context: Context): Boolean {
    val app = context.applicationContext
    for (component in vendorBackgroundComponents(currentVendor())) {
      val intent = Intent().setComponent(component).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val resolved = runCatching { app.packageManager.resolveActivity(intent, 0) }.getOrNull() != null
      if (!resolved) continue
      if (runCatching { app.startActivity(intent) }.isSuccess) return true
    }
    openAppDetails(app)
    return false
  }

  private fun vendorBackgroundComponents(vendor: Vendor): List<ComponentName> = when (vendor) {
    Vendor.XIAOMI -> listOf(
      component("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
      component("com.miui.securitycenter", "com.miui.powercenter.PowerSettings"),
      component("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"),
    )
    Vendor.VIVO -> listOf(
      component("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
      component("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"),
      component("com.vivo.abe", "com.vivo.applicationbehaviorengine.ui.ExcessivePowerManagerActivity"),
    )
    Vendor.OPPO -> listOf(
      component("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
      component("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"),
      component("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"),
      component("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerUsageModelActivity"),
      component("com.coloros.oppoguardelf", "com.coloros.powermanager.fuelgaue.PowerUsageModelActivity"),
    )
    Vendor.HUAWEI -> listOf(
      component("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
      component("com.huawei.systemmanager", "com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity"),
      component("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
    )
    Vendor.HONOR -> listOf(
      component("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
      component("com.hihonor.systemmanager", "com.hihonor.systemmanager.appcontrol.activity.StartupAppControlActivity"),
    )
    Vendor.SAMSUNG -> listOf(
      component("com.samsung.android.lool", "com.samsung.android.sm.ui.battery.BatteryActivity"),
      component("com.samsung.android.sm", "com.samsung.android.sm.ui.battery.BatteryActivity"),
    )
    Vendor.MEIZU -> listOf(
      component("com.meizu.safe", "com.meizu.safe.permission.SmartBGActivity"),
      component("com.meizu.safe", "com.meizu.safe.security.SHOW_APPSEC"),
    )
    Vendor.OTHER -> emptyList()
  }

  private fun component(pkg: String, cls: String) = ComponentName(pkg, cls)
}
