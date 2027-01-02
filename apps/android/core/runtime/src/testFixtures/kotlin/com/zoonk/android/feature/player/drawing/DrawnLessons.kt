package com.zoonk.android.feature.player.drawing

import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.toLessonLoad
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryLessonResponse
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.io.File

/** Core's drawn lessons, as the API sends them. The module's test task names their folder in `zoonk.drawnLessons`. */
object DrawnLessons {
    /** Its four endings, and a drawing that's tapped. */
    const val GEARS = "marchas-da-bicicleta"

    fun json(name: String): JsonElement =
        ApiJson.parseToJsonElement(File(checkNotNull(System.getProperty("zoonk.drawnLessons")), "$name.json").readText())

    fun lesson(name: String): PlayableLesson = lesson(json(name))

    fun lesson(written: JsonElement): PlayableLesson {
        val answer =
            buildJsonObject {
                put("goalConnection", JsonNull)
                put("lesson", JsonObject(WITHOUT_SCRIPTS + written.jsonObject))
                put("status", "ready")
                put("tutorSuggestions", buildJsonArray {})
            }
        val load = ApiJson.decodeFromJsonElement(PlayableLibraryLessonResponse.serializer(), answer).toLessonLoad()
        return (load as LessonLoad.Ready).lesson
    }

    private val WITHOUT_SCRIPTS = mapOf("readingScript" to JsonNull, "scriptChoices" to JsonArray(emptyList()))
}
