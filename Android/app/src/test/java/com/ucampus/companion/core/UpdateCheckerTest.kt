package com.ucampus.companion.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateCheckerTest {
  @Test
  fun compareHandlesPrefixAndSemver() {
    assertTrue(UpdateChecker.isNewer("1.3.0", "1.2.7"))
    assertTrue(UpdateChecker.isNewer("android-v1.10.0", "1.9.9"))
    assertFalse(UpdateChecker.isNewer("1.2.7", "1.2.7"))
    assertFalse(UpdateChecker.isNewer("1.2.6", "1.2.7"))
    assertEquals("1.3.0", UpdateChecker.parseVersion("android-v1.3.0"))
  }

  @Test
  fun apiParsingIgnoresPluginReleases() {
    val json = """
      [
        {"tag_name":"v2.30.0","html_url":"https://github.com/Huzhenghua/U_Campus/releases/tag/v2.30.0","assets":[{"name":"unipus-study-companion-2.30.0.zip","browser_download_url":"https://example.com/plugin.zip"}]},
        {"tag_name":"android-v1.2.7","html_url":"https://github.com/Huzhenghua/U_Campus/releases/tag/android-v1.2.7","assets":[]},
        {"tag_name":"android-v1.3.0","html_url":"https://github.com/Huzhenghua/U_Campus/releases/tag/android-v1.3.0","assets":[{"name":"UcampusCompanion-1.3.0.apk","browser_download_url":"https://example.com/app.apk"}]}
      ]
    """.trimIndent()
    val latest = UpdateChecker.latestFromApi(json)
    assertEquals("android-v1.3.0", latest?.latestTag)
    assertEquals("1.3.0", latest?.latestVersion)
    assertEquals("https://example.com/app.apk", latest?.apkUrl)
  }

  @Test
  fun apiParsingReturnsNullWhenOnlyPluginReleases() {
    val json = """[{"tag_name":"v2.30.0","assets":[{"name":"plugin.zip","browser_download_url":"https://example.com/plugin.zip"}]}]"""
    assertNull(UpdateChecker.latestFromApi(json))
  }

  @Test
  fun htmlFallbackPicksHighestAndroidTag() {
    val html = """
      <a href="/Huzhenghua/U_Campus/releases/tag/v2.30.0">v2.30.0</a>
      <a href="/Huzhenghua/U_Campus/releases/tag/android-v1.2.6">1.2.6</a>
      <a href="/Huzhenghua/U_Campus/releases/tag/android-v1.3.0">1.3.0</a>
    """.trimIndent()
    val latest = UpdateChecker.latestFromHtml(html)
    assertEquals("android-v1.3.0", latest?.latestTag)
    assertNull(UpdateChecker.latestFromHtml("<a>v2.30.0</a>"))
  }
}
