package com.ucampus.companion.core

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 课程列表解析的纯逻辑单测：不依赖 WebView / 设备，`gradle test` 即可跑。
 * 数据取自 getCourseListByStudent 的真实结构（value.courseList[].courseResourceList[]）。
 */
class CourseParserTest {

  @Test
  fun `同一教程挂在多个教学班下只保留一次`() {
    val payload = JSONObject(
      """
      {"value":{"courseList":[
        {"id":"offering-1","name":"大学英语","courseResourceList":[
          {"instanceId":"i-1","resourceId":"r-1","name":"新视野读写 1","finishPointNum":3,"totalPointNum":10}
        ]},
        {"id":"offering-2","name":"大学英语","courseResourceList":[
          {"instanceId":"i-1","resourceId":"r-1","name":"新视野读写 1","finishPointNum":3,"totalPointNum":10}
        ]}
      ]}}
      """.trimIndent(),
    )
    val courses = CourseParser.parse(payload)
    assertEquals(1, courses.size)
    assertEquals("i-1", courses[0].id)
    assertEquals(3, courses[0].finished)
    assertEquals(10, courses[0].total)
    assertEquals("offering-1", courses[0].offeringId)
  }

  @Test
  fun `archived 课程被跳过`() {
    val payload = JSONObject(
      """
      {"value":{"courseList":[
        {"id":"offering-old","name":"旧课","archived":true,"courseResourceList":[
          {"instanceId":"i-old","name":"旧教程","finishPointNum":1,"totalPointNum":2}
        ]},
        {"id":"offering-new","name":"新课","courseResourceList":[
          {"instanceId":"i-new","name":"新教程","finishPointNum":0,"totalPointNum":5}
        ]}
      ]}}
      """.trimIndent(),
    )
    val courses = CourseParser.parse(payload)
    assertEquals(1, courses.size)
    assertEquals("i-new", courses[0].id)
  }

  @Test
  fun `id 回退顺序为 instanceId 再到 resourceId`() {
    val payload = JSONObject(
      """
      {"value":{"courseList":[
        {"id":"offering-1","name":"课程","courseResourceList":[
          {"resourceId":"r-only","name":"只有 resourceId","finishPointNum":0,"totalPointNum":1},
          {"instanceId":"i-1","resourceId":"r-1","name":"两者都有","finishPointNum":1,"totalPointNum":1}
        ]}
      ]}}
      """.trimIndent(),
    )
    val ids = CourseParser.parse(payload).map { it.id }
    assertEquals(listOf("r-only", "i-1"), ids)
  }

  @Test
  fun `缺少 courseList 时返回空列表`() {
    assertTrue(CourseParser.parse(JSONObject("""{"value":{}}""")).isEmpty())
  }
}
