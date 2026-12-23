package com.ucampus.companion.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Brand = darkColorScheme(
  primary = Color(0xFF38BDF8),
  onPrimary = Color(0xFF06202E),
  primaryContainer = Color(0xFF0E3A4F),
  onPrimaryContainer = Color(0xFFC9EEFF),
  secondary = Color(0xFF22D3EE),
  background = Color(0xFF0B1120),
  onBackground = Color(0xFFE2E8F0),
  surface = Color(0xFF111A2E),
  onSurface = Color(0xFFE2E8F0),
  surfaceVariant = Color(0xFF1B2740),
  onSurfaceVariant = Color(0xFF9FB0C9),
  error = Color(0xFFF87171),
  outline = Color(0xFF2C3B57),
)

/** 客户端固定深色外观，与 Windows 端保持一致。 */
@Composable
fun UcampusTheme(content: @Composable () -> Unit) {
  MaterialTheme(colorScheme = Brand, typography = Typography(), content = content)
}
