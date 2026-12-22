package com.zoonk.android.feature.activities.play

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.toLessonStep
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File

/** Core's `play-sets.json`, by the name each set has there. */
object PlaySets {
    private val steps: JsonObject =
        ApiJson
            .parseToJsonElement(File(System.getProperty("zoonk.playSets")!!).readText())
            .jsonObject
            .getValue("steps")
            .jsonObject

    val names: Set<String> get() = steps.keys

    fun named(name: String): PlaySet = requireNotNull(step(name).playSet)

    /** The lesson's screen that plays it. */
    fun step(name: String): LessonStep = ApiJson.decodeFromJsonElement<PlayableLibraryStep>(steps.getValue(name)).toLessonStep()
}
