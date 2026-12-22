package com.zoonk.android.feature.activities.play

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayScore
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.io.File

/** Core's `play-sets.json`, by the name each set has there. */
internal object PlaySets {
    private val steps =
        ApiJson
            .parseToJsonElement(File(System.getProperty("zoonk.playSets")!!).readText())
            .jsonObject
            .getValue("steps")
            .jsonObject

    val names: Set<String> get() = steps.keys

    fun named(name: String): PlaySet =
        requireNotNull(ApiJson.decodeFromJsonElement<PlayScore>(steps.getValue(name).jsonObject.getValue("score")).toPlaySet())
}
