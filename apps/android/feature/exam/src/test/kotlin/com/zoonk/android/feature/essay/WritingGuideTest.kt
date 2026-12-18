package com.zoonk.android.feature.essay

import com.zoonk.api.ApiJson
import com.zoonk.api.models.WritingResultOutput
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class WritingGuideTest {
    @Test
    fun deliveredGradesKeepEveryStepAndOpeningComment() {
        val cases = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.writingGuides").orEmpty()).readText()).jsonObject
        for ((name, case) in cases) {
            val json = case.jsonObject.getValue("grade")
            val grade = requireNotNull(ApiJson.decodeFromJsonElement<WritingResultOutput>(json).toGrade()) { name }
            val steps =
                json.jsonObject
                    .getValue("guide")
                    .jsonObject
                    .getValue("steps")
                    .jsonArray
            val kinds =
                steps.map {
                    it.jsonObject
                        .getValue("kind")
                        .jsonPrimitive.content
                }
            val expected = if (kinds.lastOrNull() in listOf("zero", "short")) kinds else kinds + "everything"
            assertEquals(name, json.jsonObject.getValue("progress"), ApiJson.encodeToJsonElement(grade.progress))
            assertEquals(name, kinds.any { it != "score" }, grade.canRewrite(unsent = false))
            assertEquals(name, true, grade.canRewrite(unsent = true))
            assertEquals(name, expected, grade.screens.map { it.name.lowercase() })
            assertEquals(name, steps.firstOrNull()?.jsonObject?.get("comment") ?: JsonNull, ApiJson.encodeToJsonElement(grade.opening))
        }
    }
}
