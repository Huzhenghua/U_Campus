package com.ucampus.companion.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

/** 应用更新检查结果（Android 客户端独立状态）。 */
data class UpdateInfo(
  val currentVersion: String = "",
  val latestTag: String = "",
  val latestVersion: String = "",
  val releaseUrl: String = "",
  val apkUrl: String = "",
  val checkedAt: Long = 0L,
  val error: String = "",
  val checking: Boolean = false,
) {
  val checked: Boolean get() = checkedAt > 0L
  val hasUpdate: Boolean get() = latestVersion.isNotBlank() && UpdateChecker.isNewer(latestVersion, currentVersion)
  val hasRelease: Boolean get() = latestTag.isNotBlank()
}

/**
 * Android 客户端更新检查，与 DSH 插件（unipus-study-companion）的更新通道完全分开：
 * 只识别本仓库 tag 前缀为 android-v* 的 Release（如 android-v1.3.0），
 * 忽略插件发布的 v2.x 版本，也不会去碰插件 zip。
 */
object UpdateChecker {
  const val REPO = "Huzhenghua/U_Campus"
  const val REPO_URL = "https://github.com/$REPO"
  const val RELEASES_PAGE = "$REPO_URL/releases"
  const val RELEASES_API = "https://api.github.com/repos/$REPO/releases?per_page=30"
  const val TAG_PREFIX = "android-v"

  private val HTML_TAG = Regex("""android-v\d+(?:\.\d+)*""", RegexOption.IGNORE_CASE)

  fun parseVersion(tag: String): String {
    val trimmed = tag.trim()
    return when {
      trimmed.startsWith(TAG_PREFIX, ignoreCase = true) -> trimmed.substring(TAG_PREFIX.length).trim()
      trimmed.startsWith("v", ignoreCase = true) -> trimmed.substring(1).trim()
      else -> trimmed
    }
  }

  fun compare(a: String, b: String): Int {
    val x = numbers(a)
    val y = numbers(b)
    val length = maxOf(x.size, y.size)
    for (index in 0 until length) {
      val diff = x.getOrElse(index) { 0 } - y.getOrElse(index) { 0 }
      if (diff != 0) return if (diff > 0) 1 else -1
    }
    return 0
  }

  fun isNewer(candidate: String, current: String): Boolean = compare(candidate, current) > 0

  private fun numbers(raw: String): List<Int> =
    parseVersion(raw)
      .substringBefore('-')
      .substringBefore('+')
      .split('.')
      .mapNotNull { it.trim().toIntOrNull() }

  /** 从 GitHub Releases API 的 JSON 里挑出 Android 客户端最新版本（忽略插件 v2.x）。 */
  fun latestFromApi(json: String): UpdateInfo? {
    val array = runCatching { JSONArray(json) }.getOrNull() ?: return null
    var best: UpdateInfo? = null
    for (index in 0 until array.length()) {
      val release = array.optJSONObject(index) ?: continue
      val tag = release.optString("tag_name", "")
      if (!tag.startsWith(TAG_PREFIX, ignoreCase = true)) continue
      val version = parseVersion(tag)
      if (best != null && compare(version, best.latestVersion) <= 0) continue
      var apkUrl = ""
      val assets = release.optJSONArray("assets")
      if (assets != null) {
        for (assetIndex in 0 until assets.length()) {
          val asset = assets.optJSONObject(assetIndex) ?: continue
          val name = asset.optString("name", "")
          if (name.endsWith(".apk", ignoreCase = true)) {
            apkUrl = asset.optString("browser_download_url", "")
            break
          }
        }
      }
      best = UpdateInfo(
        latestTag = tag,
        latestVersion = version,
        releaseUrl = release.optString("html_url", "$REPO_URL/releases/tag/$tag"),
        apkUrl = apkUrl,
      )
    }
    return best
  }

  /** API 不可达时回退解析 releases 页面里的 android-v* tag。 */
  fun latestFromHtml(html: String): UpdateInfo? {
    val tags = HTML_TAG.findAll(html).map { it.value }.toList()
    if (tags.isEmpty()) return null
    val tag = tags.maxWithOrNull { a, b -> compare(parseVersion(a), parseVersion(b)) } ?: return null
    return UpdateInfo(
      latestTag = tag,
      latestVersion = parseVersion(tag),
      releaseUrl = "$REPO_URL/releases/tag/$tag",
    )
  }

  /** 执行一次更新检查：先 GitHub API，失败时回退 releases 页面。 */
  suspend fun check(currentVersion: String): UpdateInfo = withContext(Dispatchers.IO) {
    val apiError: String
    try {
      val body = httpGet(RELEASES_API, currentVersion)
      val latest = latestFromApi(body)
      return@withContext if (latest != null) {
        latest.copy(currentVersion = currentVersion, checkedAt = System.currentTimeMillis())
      } else {
        // API 正常但没有 android-v* 发布：不把插件的 v2.x 当成客户端更新
        UpdateInfo(currentVersion = currentVersion, checkedAt = System.currentTimeMillis())
      }
    } catch (error: Exception) {
      apiError = error.message ?: error.javaClass.simpleName
    }
    try {
      val html = httpGet(RELEASES_PAGE, currentVersion)
      val latest = latestFromHtml(html)
      if (latest != null) {
        latest.copy(currentVersion = currentVersion, checkedAt = System.currentTimeMillis())
      } else {
        UpdateInfo(
          currentVersion = currentVersion,
          error = "未找到 Android 客户端 Release（$apiError）",
        )
      }
    } catch (error: Exception) {
      UpdateInfo(
        currentVersion = currentVersion,
        error = (error.message ?: apiError).take(120),
      )
    }
  }

  private fun httpGet(url: String, currentVersion: String): String {
    val connection = URL(url).openConnection() as HttpURLConnection
    return try {
      connection.connectTimeout = 8000
      connection.readTimeout = 8000
      connection.requestMethod = "GET"
      connection.setRequestProperty("User-Agent", "UcampusCompanion-Android/$currentVersion")
      connection.setRequestProperty("Accept", "application/vnd.github+json")
      connection.instanceFollowRedirects = true
      val code = connection.responseCode
      if (code !in 200..299) throw IllegalStateException("HTTP $code")
      connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
    } finally {
      connection.disconnect()
    }
  }
}
