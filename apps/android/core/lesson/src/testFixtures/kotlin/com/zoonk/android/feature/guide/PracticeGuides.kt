package com.zoonk.android.feature.guide

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import java.io.File

/** Core's practices as the API sends them, with what each press leaves the turn on. */
object PracticeGuides {
    val all: Map<String, JsonObject> by lazy {
        ApiJson
            .parseToJsonElement(File(System.getProperty("zoonk.practiceGuides")!!).readText())
            .jsonObject
            .mapValues { it.value.jsonObject }
    }

    fun step(name: String): LessonStep =
        ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), all.getValue(name).getValue("step")).toLessonStep()
}
