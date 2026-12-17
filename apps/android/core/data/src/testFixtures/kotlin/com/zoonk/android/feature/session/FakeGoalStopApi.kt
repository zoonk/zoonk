package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalMockDeferralInput
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalStopSkip
import com.zoonk.api.models.GoalStopSkipInput
import com.zoonk.api.models.GoalStopStart
import com.zoonk.api.models.GoalStopStartInput
import com.zoonk.api.models.StudyCompletionStory
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import java.util.UUID

/** Each request waits for [gate], then answers; the answers are set by the test. */
class FakeGoalStopApi : GoalStopApi {
    val starts = mutableListOf<Pair<UUID, GoalStopStartInput>>()
    val deferrals = mutableListOf<Pair<UUID, GoalMockDeferralInput>>()
    val skips = mutableListOf<Pair<UUID, GoalStopSkipInput>>()
    val prepared = mutableListOf<UUID>()
    val written = mutableListOf<UUID>()
    var gate: CompletableDeferred<Unit>? = null
    var start: () -> GoalStopStart = { started(opening("session", "blockId" to BLOCK.toString(), "sessionId" to SESSION.toString())) }
    var skip: () -> GoalStopSkip = { skipped(goalNextJson("review-next")) }
    var prepare: () -> GoalNext = { goalNext("preparing-writing") }
    var next: () -> GoalNext = { goalNext("first-set") }
    var story: () -> StudyCompletionStory = { throw ApiException(ApiError.NotFound) }

    override suspend fun next(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ) = next()

    override suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopStartInput,
    ): GoalStopStart {
        starts += goalId to body
        gate?.await()
        return start()
    }

    override suspend fun deferMock(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalMockDeferralInput,
    ): GoalNext {
        deferrals += goalId to body
        return next()
    }

    override suspend fun skip(
        session: AuthenticatedSession,
        goalId: UUID,
        body: GoalStopSkipInput,
    ): GoalStopSkip {
        skips += goalId to body
        gate?.await()
        return skip()
    }

    override suspend fun prepare(
        session: AuthenticatedSession,
        goalId: UUID,
        timeZone: String,
    ): GoalNext {
        prepared += goalId
        gate?.await()
        return prepare()
    }

    override suspend fun blockStory(
        session: AuthenticatedSession,
        block: CompletedStudyBlock,
        timeZone: String,
    ) = story()

    override suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ): AppRoute.Essay {
        written += blockId
        return AppRoute.Essay(blockId.toString())
    }

    companion object {
        val BLOCK: UUID = blockId(1)

        fun started(
            opening: JsonObject,
            next: JsonObject = goalNextJson("lesson-under-way"),
        ): GoalStopStart =
            ApiJson.decodeFromJsonElement(
                JsonObject(
                    mapOf(
                        "status" to JsonPrimitive("started"),
                        "opening" to opening,
                        "next" to next,
                        "stop" to
                            (
                                next.getValue(
                                    "set",
                                ) as JsonObject
                            ).getValue("stops").let { (it as kotlinx.serialization.json.JsonArray).first() },
                    ),
                ),
            )

        fun startChanged(next: JsonObject): GoalStopStart =
            ApiJson.decodeFromJsonElement(JsonObject(mapOf("status" to JsonPrimitive("changed"), "next" to next)))

        fun skipped(
            next: JsonObject,
            story: JsonObject? = null,
        ): GoalStopSkip =
            ApiJson.decodeFromJsonElement(
                JsonObject(
                    mapOf(
                        "status" to JsonPrimitive("skipped"),
                        "next" to next,
                        "story" to (story ?: JsonNull),
                    ),
                ),
            )
    }
}
