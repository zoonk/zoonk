package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.Situation
import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class SituationRunTest {
    @Test
    fun matchesEverySharedTrace() {
        val folder = File(requireNotNull(System.getProperty("zoonk.situations")))
        val scenes =
            folder
                .listFiles()
                .orEmpty()
                .filter {
                    it.extension == "json" && it.name != "traces.json"
                }.map { ApiJson.decodeFromString<Situation>(it.readText()) }
                .associateBy { it.id }
        val cases =
            ApiJson
                .parseToJsonElement(folder.resolve("traces.json").readText())
                .jsonObject
                .getValue("cases")
                .jsonArray
        for (row in cases) {
            val item = row.jsonObject

            fun field(key: String) = item.getValue(key).jsonPrimitive.content
            val scene = scenes.getValue(field("situation"))
            val actual =
                scene.runSituation(
                    ApiJson.decodeFromJsonElement(item.getValue("choices")),
                    ApiJson.decodeFromJsonElement(item.getValue("context")),
                )
            val expected = item.getValue("expected").jsonObject
            val result =
                when (expected.getValue("status").jsonPrimitive.content) {
                    "invalid" -> SituationRun.Invalid
                    "awaiting" -> SituationRun.Awaiting(scene.beats.first { it.id == expected.getValue("beat").jsonPrimitive.content })
                    "ended" -> ApiJson.decodeFromJsonElement<SituationRun.Ended>(JsonObject(expected - "status"))
                    else -> error(field("name"))
                }
            assertEquals(field("name"), result, actual)
        }
    }
}
