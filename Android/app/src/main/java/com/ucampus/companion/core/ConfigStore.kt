package com.ucampus.companion.core

import android.content.Context
import org.json.JSONObject

/**
 * 配置存储。ai.json 的内容与 Windows 端 data/ai.json 完全一致：
 * { "baseUrl": "...", "apiKey": "...", "model": "...", "temperature": 0.1 }
 * 读取时兼容 base_url / api_key 下划线别名，方便直接粘贴 PC 端配置。
 */
class ConfigStore(context: Context) {
  private val prefs = context.getSharedPreferences("companion", Context.MODE_PRIVATE)

  fun loadAi(): AiConfig {
    // 首次使用/配置损坏时回退到内置匿名免费模型，开箱即可「问 AI」。
    val raw = prefs.getString(KEY_AI, null) ?: return AiConfig.defaultFree
    return parseAi(raw) ?: AiConfig.defaultFree
  }

  fun saveAi(config: AiConfig) {
    prefs.edit().putString(KEY_AI, toJson(config).toString()).apply()
  }

  fun exportAiJson(): String = toJson(loadAi()).toString(2)

  /** 导入失败（非法 JSON）返回 null，由调用方提示。 */
  fun importAiJson(text: String): AiConfig? {
    val parsed = parseAi(text) ?: return null
    saveAi(parsed)
    return parsed
  }

  private fun toJson(config: AiConfig): JSONObject = JSONObject()
    .put("baseUrl", config.baseUrl.trim())
    .put("apiKey", config.apiKey.trim())
    .put("model", config.model.trim())
    .put("temperature", config.temperature)

  private fun parseAi(text: String): AiConfig? = runCatching {
    val json = JSONObject(text)
    AiConfig(
      baseUrl = pick(json, "baseUrl", "base_url"),
      apiKey = pick(json, "apiKey", "api_key"),
      model = json.optString("model", ""),
      temperature = if (json.has("temperature")) json.optDouble("temperature", 0.1) else 0.1,
    )
  }.getOrNull()

  private fun pick(json: JSONObject, vararg keys: String): String {
    for (key in keys) {
      val value = json.optString(key, "")
      if (value.isNotBlank()) return value
    }
    return ""
  }

  /** 快速模式：跳过拟人等待（仅用于调试，默认关闭）。 */
  fun loadFast(): Boolean = prefs.getBoolean(KEY_FAST, false)

  fun saveFast(enabled: Boolean) {
    prefs.edit().putBoolean(KEY_FAST, enabled).apply()
  }

  /** 是否已在首次进入时展示过使用指导。 */
  fun hasSeenGuide(): Boolean = prefs.getBoolean(KEY_GUIDE_SEEN, false)

  fun markGuideSeen() {
    prefs.edit().putBoolean(KEY_GUIDE_SEEN, true).apply()
  }

  private companion object {
    const val KEY_AI = "ai_json"
    const val KEY_FAST = "fast_mode"
    const val KEY_GUIDE_SEEN = "guide_seen"
  }
}
