package com.ucampus.companion.ui

import androidx.lifecycle.ViewModel
import com.ucampus.companion.Container
import com.ucampus.companion.automation.HumanPacing
import com.ucampus.companion.core.AiConfig
import com.ucampus.companion.core.CompanionState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** 只做转发：业务全部在 CompanionService，界面不持有状态机。 */
class CompanionViewModel : ViewModel() {
  val state: StateFlow<CompanionState> = Container.uiState

  private val _tab = MutableStateFlow("Overview")
  val tab: StateFlow<String> = _tab

  fun selectTab(name: String) {
    _tab.value = name
  }

  fun openStatusScreen() {
    _tab.value = "Status"
  }

  /** 「打开登录窗口」= 切到学习页并在其中打开 U校园（不再另开窗口）。 */
  fun openLogin() {
    _tab.value = "Learn"
    Container.service.openLearnPage()
  }

  fun checkLogin() = Container.service.checkLogin()
  fun refreshCourses() = Container.service.refreshCourses()
  fun selectCourse(courseId: String) = Container.service.selectCourse(courseId)
  fun openCourseManagement() = Container.service.openCourseManagement()
  fun refreshTasks() = Container.service.refreshTasks()
  fun openTask(taskId: String) {
    _tab.value = "Learn"
    Container.service.openTask(taskId)
  }

  fun startAuto(rate: Double? = null, maxMinutes: Int? = null) = Container.service.startAuto(rate, maxMinutes)
  fun stopAuto() = Container.service.stopAuto()
  fun startHours(minutes: Int? = null) = Container.service.startHours(minutes)
  fun stopHours() = Container.service.stopHours()
  fun submitManualAnswer(text: String) = Container.service.submitManualAnswer(text)
  fun skipPendingQuiz() = Container.service.skipPendingQuiz()

  fun saveAiConfig(config: AiConfig) = Container.service.saveAiConfig(config)
  fun importAiConfig(text: String) = Container.service.importAiConfig(text)
  fun exportAiConfig(): String = Container.service.exportAiConfig()
  fun askAi() = Container.service.askAi()
  fun updateQuestionDraft(text: String) = Container.service.updateQuestionDraft(text)
  fun clearLogs() = Container.service.clearLogs()
  fun checkUpdate() = Container.service.checkUpdate(manual = true)

  fun setFastMode(enabled: Boolean) {
    Container.configStore.saveFast(enabled)
    HumanPacing.fast = enabled || runCatching { System.getProperty("ucampus.fast") == "1" }.getOrDefault(false)
  }

  fun fastMode(): Boolean = HumanPacing.fast

  fun hasSeenGuide(): Boolean = Container.configStore.hasSeenGuide()
  fun markGuideSeen() = Container.configStore.markGuideSeen()
}
