package com.ucampus.companion.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import com.ucampus.companion.core.AiConfig
import com.ucampus.companion.core.CompanionState

@Composable
fun SettingsScreen(state: CompanionState, vm: CompanionViewModel) {
  val clipboard = LocalClipboardManager.current
  var baseUrl by remember(state.aiConfig) { mutableStateOf(state.aiConfig.baseUrl) }
  var apiKey by remember(state.aiConfig) { mutableStateOf(state.aiConfig.apiKey) }
  var model by remember(state.aiConfig) { mutableStateOf(state.aiConfig.model) }
  var temperature by remember(state.aiConfig) { mutableStateOf(state.aiConfig.temperature.toString()) }
  var showImport by remember { mutableStateOf(false) }
  var showExport by remember { mutableStateOf(false) }
  var fastMode by remember { mutableStateOf(vm.fastMode()) }

  LazyColumn(
    modifier = Modifier.fillMaxWidth(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item {
      Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text("AI Provider", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
          OutlinedTextField(
            value = baseUrl,
            onValueChange = { baseUrl = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Base URL") },
            placeholder = { Text("https://api.example.com/v1") },
            singleLine = true,
          )
          OutlinedTextField(
            value = apiKey,
            onValueChange = { apiKey = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("API Key") },
            placeholder = { Text("sk-...") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
          )
          OutlinedTextField(
            value = model,
            onValueChange = { model = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("模型") },
            placeholder = { Text("gpt-4o-mini / deepseek-chat ...") },
            singleLine = true,
          )
          OutlinedTextField(
            value = temperature,
            onValueChange = { temperature = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Temperature") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
          )
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
              val config = AiConfig(
                baseUrl = baseUrl.trim(),
                apiKey = apiKey.trim(),
                model = model.trim(),
                temperature = temperature.toDoubleOrNull() ?: 0.1,
              )
              vm.saveAiConfig(config)
            }) { Text("保存配置") }
            OutlinedButton(onClick = { showImport = true }) { Text("导入 ai.json") }
            OutlinedButton(onClick = { showExport = true }) { Text("导出") }
          }
          OutlinedButton(onClick = {
            val free = AiConfig.defaultFree
            baseUrl = free.baseUrl
            apiKey = free.apiKey
            model = free.model
            temperature = free.temperature.toString()
            vm.saveAiConfig(free)
          }) { Text("套用默认免费模型") }
          Text(
            "默认使用匿名免费模型 ${AiConfig.FREE_MODEL}（${AiConfig.FREE_BASE_URL}，无需 API Key），" +
              "失败时自动回退到 ${AiConfig.FREE_BASE_URL_FALLBACK}。配置保存在本机，格式与 Windows 端 data/ai.json 一致。",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      }
    }
    item {
      Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("当前状态", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
          Text(
            if (state.aiConfig.configured) {
              "Provider：openai 兼容 · 模型 ${state.aiConfig.model} · 端点 ${state.aiConfig.baseUrlOrigin}" +
                if (state.aiConfig.apiKey.isNotBlank()) " · 已设 API Key" else " · 匿名免费（无需 API Key）"
            } else {
              "尚未配置（未配置时「问 AI」不可用，其它功能不受影响）"
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      }
    }
    item {
      Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
          Text("关于移动端驱动", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
          Text(
            "自动化通过 WebView 驱动（页面内 evaluateJavascript + fetch）实现，与 Windows 端\n" +
              "CdpAutomationDriver 同构。点击/滑动通过 dispatchTouchEvent 注入原生 MotionEvent，\n" +
              "页面收到 isTrusted=true 的可信触摸事件，配合拟人节奏与路径巡检降低风控。",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
          ) {
            Column(Modifier.weight(1f)) {
              Text("快速模式（跳过拟人等待）", style = MaterialTheme.typography.bodyMedium)
              Text(
                "仅用于调试，日常请关闭",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
            Switch(
              checked = fastMode,
              onCheckedChange = {
                fastMode = it
                vm.setFastMode(it)
              },
            )
          }
        }
      }
    }
  }

  if (showImport) {
    var text by remember { mutableStateOf("") }
    AlertDialog(
      onDismissRequest = { showImport = false },
      title = { Text("导入 ai.json") },
      text = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
          Text("粘贴 Windows 端 data/ai.json 的内容：", style = MaterialTheme.typography.bodySmall)
          OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            modifier = Modifier.fillMaxWidth().height(160.dp),
            placeholder = { Text("{\n  \"baseUrl\": \"https://...\",\n  \"apiKey\": \"sk-...\",\n  \"model\": \"gpt-4o-mini\"\n}") },
          )
        }
      },
      confirmButton = {
        TextButton(onClick = {
          vm.importAiConfig(text)
          showImport = false
        }) { Text("导入") }
      },
      dismissButton = { TextButton(onClick = { showImport = false }) { Text("取消") } },
    )
  }

  if (showExport) {
    val json = remember(state.aiConfig) { vm.exportAiConfig() }
    AlertDialog(
      onDismissRequest = { showExport = false },
      title = { Text("导出配置") },
      text = {
        SelectionContainer {
          Text(json, style = MaterialTheme.typography.bodySmall, fontFamily = FontFamily.Monospace)
        }
      },
      confirmButton = {
        TextButton(onClick = {
          clipboard.setText(AnnotatedString(json))
          showExport = false
        }) { Text("复制") }
      },
      dismissButton = { TextButton(onClick = { showExport = false }) { Text("关闭") } },
    )
  }
}
