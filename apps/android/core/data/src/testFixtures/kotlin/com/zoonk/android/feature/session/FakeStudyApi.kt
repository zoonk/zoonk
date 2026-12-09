package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.OpenStudyDayRequest
import com.zoonk.api.models.OpenedStudyDay
import com.zoonk.api.models.StudyBlockOpening
import com.zoonk.api.models.StudyBlockOpeningTarget
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID

fun opening(
    kind: String,
    vararg fields: Pair<String, Any?>,
): JsonObject = JsonObject(mapOf("kind" to JsonPrimitive(kind)) + fields.associate { (key, value) -> key to value.toJson() })

class FakeStudyApi : StudyApi {
    val opened = mutableListOf<OpenStudyDayRequest>()
    val targets = mutableListOf<StudyBlockOpeningTarget>()
    val written = mutableListOf<String>()
    var target: JsonObject? = null
    var targetStatus = "resolved"
    var dayOpening: JsonObject? = null

    /** What opening a written block's start leaves for its route; the blocks it started, in order. */
    var writingStart: String? = null
    val writingStarts = mutableListOf<UUID>()

    /** The answer to each block opening, in order; the last one answers the rest. */
    var openings = listOf(opening("session", "blockId" to null, "sessionId" to SESSION.toString()))

    /** Thrown by the next requests, one each, before they answer. */
    val failures = ArrayDeque<ApiException>()
    var writeError: ApiException? = null
    var generation = LessonGeneration(generationId = "run-1", status = LessonGeneration.Status.GENERATING)

    override suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ): AppRoute.Essay {
        writingStarts += blockId
        return AppRoute.Essay(blockId.toString(), writingStart)
    }

    override suspend fun openDay(
        session: AuthenticatedSession,
        goalId: UUID,
        body: OpenStudyDayRequest,
    ): OpenedStudyDay {
        opened += body
        failures.removeFirstOrNull()?.let { throw it }
        return decodeFixture(
            "opened-study-day",
            "target" to target,
            "targetStatus" to targetStatus,
            "opening" to dayOpening,
        )
    }

    override suspend fun openBlock(
        session: AuthenticatedSession,
        target: StudyBlockOpeningTarget,
        timeZone: String,
    ): StudyBlockOpening {
        targets += target
        failures.removeFirstOrNull()?.let { throw it }
        return ApiJson.decodeFromJsonElement(StudyBlockOpening.serializer(), openings[minOf(targets.size, openings.size) - 1])
    }

    suspend fun writeLesson(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonGeneration {
        written += lessonId
        writeError?.let { throw it }
        return generation
    }
}
