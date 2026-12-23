package com.ucampus.companion

import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.ucampus.companion.ui.RootScreen
import com.ucampus.companion.ui.UcampusTheme

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      UcampusTheme {
        val state by Container.service.state.collectAsState()
        val hoursRunning = state.hours.running
        // 刷课时运行期间显示在锁屏之上，避免锁屏后 Activity 进入后台被系统冻结导致计时中断
        LaunchedEffect(hoursRunning) {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(hoursRunning)
          } else if (hoursRunning) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
          } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
          }
        }
        RootScreen()
      }
    }
  }
}
