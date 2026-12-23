package com.ucampus.companion.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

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

object AppPalette {
  val Success = Color(0xFF34D399)
  val Warning = Color(0xFFFBBF24)
  val Danger = Color(0xFFF87171)
  val Info = Color(0xFF38BDF8)
}

object AppShapes {
  val Card = RoundedCornerShape(16.dp)
  val Item = RoundedCornerShape(12.dp)
  val Pill = RoundedCornerShape(50)
}

/** 客户端固定深色外观，与 Windows 端保持一致。 */
@Composable
fun UcampusTheme(content: @Composable () -> Unit) {
  MaterialTheme(
    colorScheme = Brand,
    typography = Typography(),
    shapes = Shapes(small = AppShapes.Item, medium = AppShapes.Card, large = AppShapes.Card),
    content = content,
  )
}

/** 统一的分组卡片：圆角 + 细描边 + 左侧强调条标题。 */
@Composable
fun SectionCard(title: String, content: @Composable ColumnScope.() -> Unit) {
  Card(
    modifier = Modifier.fillMaxWidth(),
    shape = AppShapes.Card,
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.45f)),
  ) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        Box(
          Modifier
            .size(width = 3.dp, height = 18.dp)
            .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(2.dp)),
        )
        Text(
          title,
          style = MaterialTheme.typography.titleMedium,
          color = MaterialTheme.colorScheme.onSurface,
          fontWeight = FontWeight.SemiBold,
        )
      }
      content()
    }
  }
}

/** 胶囊状态徽章。 */
@Composable
fun StatusPill(label: String, color: Color, modifier: Modifier = Modifier) {
  Text(
    label,
    style = MaterialTheme.typography.labelMedium,
    color = color,
    fontWeight = FontWeight.SemiBold,
    modifier = modifier
      .background(color.copy(alpha = 0.12f), AppShapes.Pill)
      .padding(horizontal = 10.dp, vertical = 4.dp),
  )
}

/** 圆角进度条。 */
@Composable
fun AppProgressBar(fraction: Float, modifier: Modifier = Modifier) {
  Box(
    modifier
      .fillMaxWidth()
      .height(8.dp)
      .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(4.dp)),
  ) {
    if (fraction > 0f) {
      Box(
        Modifier
          .fillMaxWidth(fraction.coerceIn(0f, 1f))
          .height(8.dp)
          .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(4.dp)),
      )
    }
  }
}
