package com.ucampus.companion.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.ucampus.companion.core.CompanionState
import com.ucampus.companion.core.CourseItem
import com.ucampus.companion.core.TaskItem

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OverviewScreen(
  state: CompanionState,
  vm: CompanionViewModel,
  onOpenKeepAlive: () -> Unit = {},
) {
  LazyColumn(
    modifier = Modifier.fillMaxWidth(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item { StatusCard(state) }
    item { LoginCard(state, vm) }
    item { CourseCard(state, vm) }
    item { AutoCard(state, vm) }
    item { HoursCard(state, vm, onOpenKeepAlive) }
    item { TaskQueueCard(state, vm) }
    state.pendingQuiz?.let { quiz ->
      item { TakeOverCard(state, quiz.title, quiz.message, vm) }
    }
    item { AiCard(state, vm) }
    item { ScopeCard() }
  }
}

@Composable
private fun StatusRow(label: String, value: String) {
  Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
    Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(value, style = MaterialTheme.typography.bodyMedium)
  }
}

@Composable
private fun StatusCard(state: CompanionState) {
  // 两张卡片必须在同一个 Column 内纵向排列，否则在 LazyColumn 的单个 item 中会相互重叠
  Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
    BrandOverviewCard(state)
    SectionCard("账号与配置") {
      StatusRow("登录", if (state.loggedIn) state.userName.ifBlank { "已登录" } else "未登录")
      StatusRow("学校", state.userSchool.ifBlank { "—" })
      StatusRow(
        "AI 答题",
        if (state.aiConfig.configured) "${state.aiConfig.model} @ ${state.aiConfig.baseUrlOrigin}" else "未配置",
      )
    }
  }
}

@Composable
private fun BrandOverviewCard(state: CompanionState) {
  // 顶部品牌概览：状态徽章 + 必修进度条，一屏掌握整体情况
  Card(
    modifier = Modifier.fillMaxWidth(),
    shape = AppShapes.Card,
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
  ) {
    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
          Text(
            "U校园 · 学习助手",
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
            fontWeight = FontWeight.Bold,
          )
          Text(
            "仅处理必修内容 · 安卓端",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.72f),
          )
        }
        StatusPill(
          if (state.loggedIn) "已登录" else "未登录",
          if (state.loggedIn) AppPalette.Success else AppPalette.Warning,
        )
      }
      val fraction = if (state.requiredTotal == 0) 0f else state.requiredDone.toFloat() / state.requiredTotal
      AppProgressBar(fraction)
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(
          "必修进度 ${state.requiredDone}/${state.requiredTotal}",
          style = MaterialTheme.typography.labelLarge,
          color = MaterialTheme.colorScheme.onPrimaryContainer,
          fontWeight = FontWeight.SemiBold,
        )
        if (state.requiredTotal > 0) {
          Text(
            "${(fraction * 100).toInt()}%",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
          )
        }
      }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LoginCard(state: CompanionState, vm: CompanionViewModel) {
  SectionCard("登录") {
    Text(
      if (state.loggedIn) "已登录。可到「学习」页浏览课程，或直接开始自动学习。"
      else "点「打开登录窗口」会跳到「学习」页并在其中加载 U校园，完成 SSO 登录后回到这里点「我已登录」。",
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Button(onClick = vm::openLogin) { Text("打开登录窗口") }
      OutlinedButton(onClick = vm::checkLogin) { Text("我已登录，检查状态") }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CourseCard(state: CompanionState, vm: CompanionViewModel) {
  SectionCard("课程") {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      OutlinedButton(onClick = vm::refreshCourses) { Text("刷新课程") }
      OutlinedButton(onClick = vm::openCourseManagement) { Text("打开课程页") }
    }
    if (state.courses.isEmpty()) {
      Text(
        "还没有课程数据，登录后点「刷新课程」。",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
  if (state.courses.isNotEmpty()) {
    LazyColumn(
      modifier = Modifier.fillMaxWidth().height(courseListHeight(state.courses.size)),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      items(state.courses, key = { it.id }) { course ->
        CourseRow(course, selected = course.id == state.selectedCourseId, onSelect = { vm.selectCourse(course.id) })
      }
    }
  }
}

private fun courseListHeight(count: Int) = (count.coerceAtMost(5) * 56 + 4).dp

@Composable
private fun CourseRow(course: CourseItem, selected: Boolean, onSelect: () -> Unit) {
  Card(
    modifier = Modifier.fillMaxWidth().selectable(selected = selected, onClick = onSelect),
    colors = CardDefaults.cardColors(
      containerColor = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
    ),
  ) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        course.name.ifBlank { course.id },
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.weight(1f),
      )
      Text(course.progressText, style = MaterialTheme.typography.labelLarge)
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AutoCard(state: CompanionState, vm: CompanionViewModel) {
  val auto = state.auto
  SectionCard("自动学习") {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Button(onClick = { vm.startAuto() }, enabled = !auto.running && !state.hours.running) { Text("开始自动学习") }
      OutlinedButton(onClick = vm::stopAuto, enabled = auto.running) { Text("停止") }
      OutlinedButton(onClick = vm::refreshTasks) { Text("刷新进度") }
      OutlinedButton(onClick = vm::openStatusScreen) { Text("查看进度") }
    }
    if (auto.startedAt > 0L) {
      val label = PHASE_LABEL[auto.phase] ?: auto.phase
      Text(
        "$label · 剩余 ${auto.totalPending} 项 · 已完成 ${auto.totalDone} 项" +
          if (auto.answeredCount > 0) " · 已作答 ${auto.answeredCount} 题" else "",
        style = MaterialTheme.typography.bodySmall,
        color = if (auto.running) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
      )
      if (auto.taskName.isNotBlank()) {
        Text(
          "当前：${auto.taskName}" + if (auto.detail.isNotBlank()) "（${auto.detail}）" else "",
          style = MaterialTheme.typography.bodyMedium,
          maxLines = 2,
        )
      }
      if (auto.mediaDuration > 0) {
        AppProgressBar((auto.mediaCurrent / auto.mediaDuration).toFloat())
        Text(
          "播放 ${fmtTime(auto.mediaCurrent)} / ${fmtTime(auto.mediaDuration)} @${auto.rate}x",
          style = MaterialTheme.typography.labelSmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
      if (auto.running) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
          Text("运行中，可在「学习」页观察进度", style = MaterialTheme.typography.labelSmall)
        }
      }
    } else {
      Text(
        "选择课程后点「开始自动学习」：按必修队列逐项打开，视频自动播放并在末尾随机快进，" +
          "练习由 AI 作答（未配置则弹出手动接管）。",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HoursCard(state: CompanionState, vm: CompanionViewModel, onOpenKeepAlive: () -> Unit = {}) {
  val hours = state.hours
  var customMinutes by remember { mutableStateOf("") }
  val minutesValue = customMinutes.trim().toIntOrNull()
  val validMinutes = minutesValue != null && minutesValue in 1..1440
  SectionCard("刷课时") {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Button(onClick = { vm.startHours() }, enabled = !hours.running && !state.auto.running) { Text("开始刷课时") }
      OutlinedButton(onClick = vm::stopHours, enabled = hours.running) { Text("停止") }
    }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      OutlinedTextField(
        value = customMinutes,
        onValueChange = { input -> customMinutes = input.filter { it.isDigit() }.take(4) },
        modifier = Modifier.width(112.dp),
        singleLine = true,
        enabled = !hours.running && !state.auto.running,
        label = { Text("分钟") },
        placeholder = { Text("如 45") },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
      )
      OutlinedButton(
        onClick = { minutesValue?.let { vm.startHours(it) } },
        enabled = !hours.running && !state.auto.running && validMinutes,
      ) { Text("定时开始") }
    }
    Text(
      "自定义定时：输入 1~1440 分钟后点「定时开始」；不填直接点「开始刷课时」为不限时。",
      style = MaterialTheme.typography.labelSmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    KeepAliveHint(onOpen = onOpenKeepAlive)
    if (hours.running || hours.phase != "idle") {
      val label = HOURS_PHASE_LABEL[hours.phase] ?: hours.phase
      Text(
        "$label · 已挂 ${fmtDuration(hours.elapsedSeconds)}" +
          (if (hours.timed) " · 剩余 ${fmtDuration(hours.remainingSeconds)}" else " · 不限时") +
          " · 活动 ${hours.activityCount} 次",
        style = MaterialTheme.typography.bodySmall,
        color = if (hours.running) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
      )
      if (hours.taskName.isNotBlank()) {
        Text(
          "驻留：${hours.taskName}" +
            if (hours.unitLabel.isNotBlank()) "（${hours.unitLabel}）" else "" +
            if (hours.detail.isNotBlank()) " · ${hours.detail}" else "",
          style = MaterialTheme.typography.bodyMedium,
          maxLines = 2,
        )
      }
      if (hours.idleDismissed > 0 || hours.mediaResumed > 0 || hours.redirectCount > 0) {
        Text(
          "已关闭挂机提示 ${hours.idleDismissed} 次 · 已恢复媒体 ${hours.mediaResumed} 次 · 重开页面 ${hours.redirectCount} 次",
          style = MaterialTheme.typography.labelSmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
      if (hours.error.isNotBlank()) {
        Text(hours.error, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
      }
      if (hours.running) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
          Text("刷课时运行中（锁屏/息屏也可继续计时）", style = MaterialTheme.typography.labelSmall)
        }
      }
    } else {
      Text(
        "随机选择一个必修任务页驻留计时，每 20~40 秒自动做拟人活动（滑动/滚动/关提示/恢复媒体）防止挂机检测；" +
          "页面被跳转时自动重新打开。运行期间持有唤醒锁并常驻前台服务，锁屏/息屏后仍可继续计时（锁屏时改用页面内活动）。" +
          "若仍被系统后台清理，请在系统电池设置中允许本应用「后台高耗电」。与自动学习共用学习页，不能同时运行。",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
}

private val HOURS_PHASE_LABEL = mapOf(
  "idle" to "空闲",
  "starting" to "启动中",
  "running" to "驻留中",
  "stopping" to "停止中",
  "stopped" to "已停止",
  "finished" to "定时结束",
  "failed" to "出错",
)

private fun fmtDuration(seconds: Int): String {
  val total = seconds.coerceAtLeast(0)
  val h = total / 3600
  val m = (total % 3600) / 60
  val s = total % 60
  return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}

private val PHASE_LABEL = mapOf(
  "idle" to "空闲",
  "starting" to "启动中",
  "opening" to "打开任务",
  "watching" to "播放中",
  "reading" to "阅读/词汇",
  "solving" to "AI 作答中",
  "needs-answer" to "等待作答",
  "stopped" to "已停止",
  "finished" to "本轮结束",
  "done" to "全部完成",
  "failed" to "失败",
)

private fun fmtTime(sec: Double): String {
  val total = sec.toInt().coerceAtLeast(0)
  return "%02d:%02d".format(total / 60, total % 60)
}

@Composable
private fun TaskQueueCard(state: CompanionState, vm: CompanionViewModel) {
  if (state.tasks.isEmpty()) return
  SectionCard("必修任务队列（${state.requiredDone}/${state.requiredTotal}）") {
    AppProgressBar(if (state.requiredTotal == 0) 0f else state.requiredDone.toFloat() / state.requiredTotal)
    LazyColumn(
      modifier = Modifier.fillMaxWidth().height(taskListHeight(state.tasks.size)),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      items(state.tasks, key = { it.id }) { task ->
        TaskRow(task, state.auto.taskId == task.id || (state.hours.running && state.hours.taskId == task.id), vm)
      }
    }
  }
}

private fun taskListHeight(count: Int) = (count.coerceAtMost(6) * 52 + 4).dp

@Composable
private fun TaskRow(task: TaskItem, active: Boolean, vm: CompanionViewModel) {
  val chipColor = when {
    active -> MaterialTheme.colorScheme.primary
    task.complete -> Color(0xFF34D399)
    else -> MaterialTheme.colorScheme.onSurfaceVariant
  }
  Card(
    modifier = Modifier.fillMaxWidth().clickable { vm.openTask(task.id) },
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
  ) {
    Row(
      Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Column(Modifier.weight(1f)) {
        Text(task.name, style = MaterialTheme.typography.bodySmall, maxLines = 1, fontWeight = FontWeight.Medium)
        Text(
          "${task.unitLabel} · ${task.kindLabel}",
          style = MaterialTheme.typography.labelSmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
      Text(
        when {
          active -> "进行中"
          task.complete -> "已完成"
          else -> "待完成"
        },
        style = MaterialTheme.typography.labelSmall,
        color = chipColor,
      )
    }
  }
}

@Composable
private fun TakeOverCard(state: CompanionState, title: String, message: String, vm: CompanionViewModel) {
  var draft by remember(state.pendingQuiz?.taskId, state.pendingQuiz?.reason) { mutableStateOf("") }
  SectionCard("题目接管") {
    Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
    Text(message, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
    OutlinedTextField(
      value = draft,
      onValueChange = { draft = it },
      modifier = Modifier.fillMaxWidth(),
      minLines = 3,
      maxLines = 8,
      label = { Text("答案 JSON") },
      placeholder = { Text("{\"answers\":{\"choice-1\":\"B\",\"blank-1\":\"word\"}}") },
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
      Button(onClick = { vm.submitManualAnswer(draft) }) { Text("填入并提交") }
      OutlinedButton(onClick = vm::skipPendingQuiz) { Text("跳过此题") }
    }
    val snapshot = state.pendingQuiz?.snapshotJson.orEmpty()
    if (snapshot.isNotBlank()) {
      SelectionContainer {
        Text(
          snapshot.take(1200),
          style = MaterialTheme.typography.labelSmall,
          fontFamily = FontFamily.Monospace,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
    }
  }
}

@Composable
private fun AiCard(state: CompanionState, vm: CompanionViewModel) {
  val clipboard = LocalClipboardManager.current
  SectionCard("AI 辅助作答") {
    Text(
      "把题目文本（含选项）粘贴到下面，AI 按统一格式返回答案 JSON，可复制后自行填入。",
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    OutlinedTextField(
      value = state.questionDraft,
      onValueChange = vm::updateQuestionDraft,
      modifier = Modifier.fillMaxWidth(),
      minLines = 3,
      maxLines = 8,
      label = { Text("题目内容") },
      placeholder = { Text("例如：Choose the best answer. 1. He ___ to school yesterday. A. goes B. went ...") },
    )
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
      Button(onClick = vm::askAi, enabled = !state.answering) { Text(if (state.answering) "作答中…" else "问 AI") }
      if (state.answering) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
      if (state.answerJson.isNotBlank()) {
        OutlinedButton(onClick = { clipboard.setText(AnnotatedString(state.answerJson)) }) { Text("复制答案") }
      }
    }
    if (state.answerError.isNotBlank()) {
      Text(state.answerError, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
    }
    if (state.answerJson.isNotBlank()) {
      SelectionContainer {
        Text(state.answerJson, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
      }
    }
    if (!state.aiConfig.configured) {
      Spacer(Modifier.height(2.dp))
      Text(
        "当前未配置 Provider，自动学习遇到练习会暂停等待手动接管。可到「设置」页填写 Base URL / API Key / 模型。",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.error,
      )
    }
  }
}

@Composable
private fun ScopeCard() {
  SectionCard("本版范围") {
    Text(
      "已实现：登录、课程/进度读取、必修队列、视频播放监护（末尾随机快进）、阅读驻留、词汇卡翻页、" +
        "词汇学练（移动端接口直连完成）、练习 AI 作答与手动接管、提交与进度刷新、刷课时（驻留+拟人活动）。\n" +
        "未实现：关机。",
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
  }
}
