package com.ucampus.companion.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.LibraryBooks
import androidx.compose.material.icons.outlined.Login
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

private data class GuideStep(
  val icon: ImageVector,
  val title: String,
  val body: String,
)

private val GUIDE_STEPS = listOf(
  GuideStep(
    Icons.Outlined.School,
    "欢迎使用 U校园学习助手",
    "本应用只读取和处理课程中的必修内容，支持自动播放视频/音频、阅读驻留、词汇浏览与练习作答。\n\n" +
      "登录与验证码需由本人完成，不绕过平台权限校验，请遵守课程与学校规定使用。",
  ),
  GuideStep(
    Icons.Outlined.Login,
    "第一步 · 登录账号",
    "点底部「学习」页或总览的「打开登录窗口」，在内置浏览器中用本人账号完成 SSO 登录。\n\n" +
      "登录成功后回到「总览」，点「我已登录，检查状态」，应用会自动读取课程与必修进度。",
  ),
  GuideStep(
    Icons.Outlined.AutoAwesome,
    "第二步 · 开始自动学习",
    "选择课程后点「开始自动学习」，会按必修队列逐项处理：视频末尾随机快进、阅读驻留、练习交由 AI 作答。\n\n" +
      "未配置 AI 时遇到练习会弹出手动接管，可在「设置」页填写 OpenAI 兼容的 Base URL / API Key / 模型。",
  ),
  GuideStep(
    Icons.Outlined.Shield,
    "第三步 · 学习页与防风控",
    "「学习」页可直接手动浏览课程：目录已适配为可折叠抽屉，点贴边「目录」按钮展开章节。\n\n" +
      "自动化点击使用原生可信触摸 + 拟人节奏，并会巡检页面跳转。如需调试，可在「设置」页开启快速模式跳过等待。",
  ),
)

/** 首次进入应用时的使用指导弹窗，分 4 步，看完后记录到 ConfigStore 不再重复弹出。 */
@Composable
fun GuideDialog(onDismiss: () -> Unit) {
  var step by remember { mutableIntStateOf(0) }
  val current = GUIDE_STEPS[step]
  val isLast = step == GUIDE_STEPS.lastIndex

  Dialog(
    onDismissRequest = onDismiss,
    properties = DialogProperties(dismissOnBackPress = true, dismissOnClickOutside = false),
  ) {
    Surface(
      shape = AppShapes.Card,
      color = MaterialTheme.colorScheme.surface,
      border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
    ) {
      Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
          Modifier
            .size(64.dp)
            .background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
          contentAlignment = Alignment.Center,
        ) {
          Icon(
            current.icon,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(32.dp),
          )
        }
        Spacer(Modifier.height(16.dp))
        Text(
          current.title,
          style = MaterialTheme.typography.titleLarge,
          color = MaterialTheme.colorScheme.onSurface,
          fontWeight = FontWeight.Bold,
          textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(12.dp))
        Text(
          current.body,
          style = MaterialTheme.typography.bodyMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          lineHeight = MaterialTheme.typography.bodyMedium.lineHeight,
        )
        Spacer(Modifier.height(20.dp))
        // 步骤圆点
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          GUIDE_STEPS.indices.forEach { index ->
            val active = index == step
            Box(
              Modifier
                .size(if (active) 10.dp else 8.dp)
                .background(
                  if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                  CircleShape,
                ),
            )
          }
        }
        Spacer(Modifier.height(20.dp))
        Row(
          Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          TextButton(onClick = onDismiss) { Text("跳过", color = MaterialTheme.colorScheme.onSurfaceVariant) }
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (step > 0) {
              OutlinedButton(onClick = { step -= 1 }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 14.dp)) {
                Text("上一步")
              }
            }
            Button(onClick = {
              if (isLast) onDismiss() else step += 1
            }) {
              Text(if (isLast) "开始使用" else "下一步")
            }
          }
        }
      }
    }
  }
}
