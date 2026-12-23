package com.ucampus.companion.core

import org.json.JSONObject

/**
 * getCourseListByStudent 的纯解析器（与 Windows 端 normalizeCourses 规则一致）：
 * 同一个教程挂在多个教学班下时只保留一次，archived 的课程跳过。
 * 抽成独立对象是为了能在 JVM 单测里直接验证，不依赖 WebView/设备。
 */
object CourseParser {
  fun parse(payload: JSONObject): List<CourseItem> {
    val value = payload.optJSONObject("value") ?: payload
    val list = value.optJSONArray("courseList") ?: return emptyList()
    val seen = LinkedHashMap<String, CourseItem>()
    for (index in 0 until list.length()) {
      val course = list.optJSONObject(index) ?: continue
      if (course.optBoolean("archived", false)) continue
      val offeringId = course.optString("id", "")
      val resources = course.optJSONArray("courseResourceList") ?: continue
      for (r in 0 until resources.length()) {
        val resource = resources.optJSONObject(r) ?: continue
        val id = resource.optString("instanceId", "")
          .ifBlank { resource.optString("resourceId", "") }
          .ifBlank { resource.optString("id", "") }
        if (id.isBlank() || seen.containsKey(id)) continue
        seen[id] = CourseItem(
          id = id,
          name = resource.optString("name", "").ifBlank { course.optString("name", "") },
          finished = resource.optInt("finishPointNum", 0),
          total = resource.optInt("totalPointNum", 0),
          offeringId = offeringId,
          // 播放器 URL 需要：cid=classId、aitutorialId=schCourseId、courseResourceId=resource.id
          classId = course.optString("classId", ""),
          schCourseId = course.optString("schCourseId", ""),
          resourcePk = resource.optString("id", ""),
        )
      }
    }
    return seen.values.toList()
  }
}
