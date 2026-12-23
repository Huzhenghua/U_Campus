package com.ucampus.companion

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.ucampus.companion.ui.RootScreen
import com.ucampus.companion.ui.UcampusTheme

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      UcampusTheme { RootScreen() }
    }
  }
}
