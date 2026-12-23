package com.ucampus.companion.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.ucampus.companion.core.CompanionState
import com.ucampus.companion.core.LogEntry
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val TIME_FORMAT = SimpleDateFormat("HH:mm:ss", Locale.getDefault())

@Composable
fun LogsScreen(state: CompanionState, onClear: () -> Unit) {
  Column(Modifier.fillMaxWidth()) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text("运行日志（${state.logs.size} 条）", style = MaterialTheme.typography.titleMedium)
      OutlinedButton(onClick = onClear) { Text("清空") }
    }
    if (state.logs.isEmpty()) {
      Text(
        "暂无日志。",
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = 16.dp),
      )
      return@Column
    }
    LazyColumn(
      modifier = Modifier.fillMaxWidth(),
      contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      items(state.logs.reversed()) { entry -> LogRow(entry) }
    }
  }
}

@Composable
private fun LogRow(entry: LogEntry) {
  val toneColor = when (entry.tone) {
    "error" -> MaterialTheme.colorScheme.error
    "warn" -> Color(0xFFFBBF24)
    else -> MaterialTheme.colorScheme.onSurface
  }
  Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(
      TIME_FORMAT.format(Date(entry.at)),
      style = MaterialTheme.typography.labelSmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Text(LogText.text(entry.code, entry.params), style = MaterialTheme.typography.bodySmall, color = toneColor)
  }
}
