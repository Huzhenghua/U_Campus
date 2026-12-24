package com.ucampus.companion.automation

import com.ucampus.companion.core.TaskItem
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VocabPracticeTest {
  @Test
  fun parseUnipusJsonKeepsLongIds() {
    val items = VocabPractice.parseUnipusJson(
      """[{"id":1234567890123456789,"content":"{}"}]""",
    )
    assertEquals("1234567890123456789", items.getJSONObject(0).optString("id"))
  }

  @Test
  fun buildsVocabularyAndChoicePayload() {
    val content = VocabPractice.parseUnipusJson(
      """[
        {"id":1234567890123456789,"content":"{\"type\":\"vocabulary\",\"replyType\":\"vocabulary\",\"category\":0}"},
        {"id":222,"content":"{\"type\":\"single-choice\",\"replyType\":\"single-choice\",\"category\":1}"}
      ]""",
    )
    val answers = VocabPractice.parseUnipusJson(
      """[
        {"id":1234567890123456789,"answer":"{\"children\":[{\"answers\":[\"\"]}]}"},
        {"id":222,"answer":"{\"children\":[{\"answers\":[\"B\"]}]}"}
      ]""",
    )
    val payload = VocabPractice.buildPayload(content, answers, "instance-1", "group-2", "sso-3", 12)
    val quesDatas = payload.getJSONArray("quesDatas")
    assertEquals(2, quesDatas.length())
    assertEquals("1234567890123456789", quesDatas.getJSONObject(0).getString("instanceId"))
    assertEquals(2, quesDatas.getJSONObject(0).getInt("answerVersion"))
    val completed = payload.getJSONArray("isCompleted")
    assertEquals(1, completed.length())
    assertEquals(1, payload.getInt("submitType"))
    val judges = JSONArray(payload.getString("thirdPartyJudges"))
    assertEquals("B", judges.getJSONObject(0).getString("value"))
    assertEquals("single-choice", judges.getJSONObject(0).getString("reply_type"))
    assertEquals(12, judges.getJSONObject(0).getJSONObject("versions").getInt("course"))
    assertEquals("instance-1", payload.getString("courseId"))
    assertEquals("group-2", payload.getString("groupId"))
    assertEquals("sso-3", payload.getString("openId"))
  }

  @Test
  fun buildsDictationRecordsWithRepeatedChars() {
    val content = VocabPractice.parseUnipusJson(
      """[{"id":1,"content":"{\"type\":\"word-dictation\",\"replyType\":\"word-dictation\",\"children\":[{\"options\":[{\"value\":\"applepp\"}]}]}"}]""",
    )
    val answers = VocabPractice.parseUnipusJson(
      """[{"id":1,"answer":"{\"children\":[{\"answers\":[\"apple\"]}]}"}]""",
    )
    val payload = VocabPractice.buildPayload(content, answers, "c", "g", "o", 1)
    val answer = JSONObject(payload.getJSONArray("quesDatas").getJSONObject(0).getString("answer"))
    val child = answer.getJSONArray("children").getJSONObject(0)
    val records = child.getJSONObject("extra").getJSONArray("records")
    assertEquals(5, records.length())
    assertEquals(5, payload.getJSONArray("quesDatas").getJSONObject(0).getInt("answerVersion"))
    assertEquals("apple", child.getJSONArray("value").getString(0))
  }

  @Test
  fun pickRandomHoursTaskSkipsVocabPracticeAndPrefersReading() {
    fun task(id: String, kind: String, tab: String = "quiz") = TaskItem(
      id = id, unit = "u", unitLabel = "Unit 1", title = "t", name = id, base = "", tab = tab,
      kind = kind, path = "p/$id", complete = false, graded = true,
    )
    val picked = HoursLoop.pickRandomHoursTask(
      listOf(task("vp", "vocab-practice", "vocab"), task("quiz", "quiz"), task("read", "reading", "text")),
    ) { 0.99 }
    assertEquals("read", picked?.id)
    assertTrue(
      HoursLoop.pickRandomHoursTask(
        listOf(task("quiz", "quiz"), task("read", "reading", "text"), task("media", "media", "video")),
      ) { 0.0 }?.kind in setOf("reading", "media"),
    )
    assertNull(HoursLoop.pickRandomHoursTask(listOf(task("vp", "vocab-practice", "vocab"))))
  }

  @Test
  fun pickRandomHoursTaskPrefersUnderCapAndExcludesCurrent() {
    fun task(id: String, duration: Int, kind: String = "reading", tab: String = "text") = TaskItem(
      id = id, unit = "u", unitLabel = "Unit 1", title = "t", name = id, base = "", tab = tab,
      kind = kind, path = "p/$id", complete = true, graded = true, duration = duration,
    )
    val tasks = listOf(
      task("capped", duration = HoursLoop.STUDY_CAP_SECONDS),
      task("over", duration = HoursLoop.STUDY_CAP_SECONDS + 500),
      task("under", duration = 100),
    )
    // 上限已满的小节不再刷，优先挑未达标的
    assertEquals("under", HoursLoop.pickRandomHoursTask(tasks) { 0.0 }?.id)
    // 当前正在挂的小节被排除，只剩已达标的兜底
    val switched = HoursLoop.pickRandomHoursTask(tasks, excludeId = "under") { 0.0 }
    assertTrue(switched != null && switched.id != "under")
    // 全部未达标且只剩一个时仍可返回它（不去重到空）
    assertEquals("under", HoursLoop.pickRandomHoursTask(listOf(task("under", 0)), excludeId = "under") { 0.0 }?.id)
  }
}
