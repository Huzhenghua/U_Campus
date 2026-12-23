package com.ucampus.companion.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ucampus.companion.core.CompanionState
import com.ucampus.companion.core.TaskItem

/**
 * 学习状态页：按「已学习 / 未学习 / 需要重新学习」分组展示必修任务。
 * - 已学习：complete == true
 * - 未学习：complete == false 且 kind != "vocab-practice"
 * - 需要重新学习：complete == false 且 kind == "vocab-practice"
 */
@Composable
fun StatusScreen(state: CompanionState, vm: CompanionViewModel) {
  // 页面进入时始终刷新进度，确保与账号状态同步（无论 tasks 是否为空）
  LaunchedEffect(state.selectedCourseId, state.loggedIn) {
    if (state.loggedIn && state.selectedCourseId.isNotBlank()) {
      vm.refreshTasks()
    }
  }
  
  val completed = state.tasks.filter { it.complete }
  val notLearned = state.tasks.filter { !it.complete && it.kind != "vocab-practice" }
  val needRelearn = state.tasks.filter { !it.complete && it.kind == "vocab-practice" }

  LazyColumn(
    modifier = Modifier.fillMaxWidth(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item { SummaryCard(completed.size, notLearned.size, needRelearn.size, onRefresh = vm::refreshTasks) }
    item { GroupCard("已学习（${completed.size}）", completed, isCompletedGroup = true, vm = vm) }
    item { GroupCard("未学习（${notLearned.size}）", notLearned, isCompletedGroup = false, vm = vm) }
    item { GroupCard("需要重新学习（${needRelearn.size}）", needRelearn, isCompletedGroup = false, vm = vm) }
  }
}

@Composable
private fun SummaryCard(done: Int, todo: Int, relearn: Int, onRefresh: () -> Unit) {
  SectionCard("学习状态总览") {
    Row(horizontalArrangement = Arrangement.SpaceBetween) {
      StatusBadge("已学习 $done", Color(0xFF34D399))
      StatusBadge("未学习 $todo", MaterialTheme.colorScheme.onSurfaceVariant)
      StatusBadge("需重学 $relearn", MaterialTheme.colorScheme.error)
      TextButton(onClick = onRefresh) { Text("刷新", style = MaterialTheme.typography.labelSmall) }
    }
  }
}

@Composable
private fun StatusBadge(label: String, color: Color) {
  Text(
    label,
    style = MaterialTheme.typography.labelLarge,
    color = color,
    fontWeight = FontWeight.Bold,
  )
}

@Composable
private fun GroupCard(title: String, tasks: List<TaskItem>, isCompletedGroup: Boolean, vm: CompanionViewModel) {
  SectionCard(title) {
    if (tasks.isEmpty()) {
      Text(
        "暂无任务",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    } else {
      LazyColumn(
        modifier = Modifier.fillMaxWidth().height((tasks.size.coerceAtMost(8) * 52 + 4).dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        items(tasks, key = { it.id }) { task ->
          StatusTaskItem(task, isCompletedGroup, vm)
        }
      }
    }
  }
}

@Composable
private fun StatusTaskItem(task: TaskItem, isCompleted: Boolean, vm: CompanionViewModel) {
  Card(
    modifier = Modifier.fillMaxWidth(),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
    onClick = { vm.openTask(task.id) },
  ) {
    Row(
      modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Column(Modifier.weight(1f)) {
        Text(
          task.name,
          style = MaterialTheme.typography.bodySmall,
          maxLines = 1,
          fontWeight = FontWeight.Medium,
        )
        Text(
          "${task.unitLabel} · ${task.kind}",
          style = MaterialTheme.typography.labelSmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
      Text(
        if (isCompleted) "已完成" else "待完成",
        style = MaterialTheme.typography.labelSmall,
        color = if (isCompleted) Color(0xFF34D399) else MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

@Composable
private fun SectionCard(title: String, content: @Composable () -> Unit) {
  Card(
    modifier = Modifier.fillMaxWidth(),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
  ) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
      content()
    }
  }
}
