package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.OpenStudyDayRequest
import com.zoonk.api.models.OpenedStudyDay
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockOpening
import com.zoonk.api.models.StudyBlockOpeningTarget
import com.zoonk.api.models.StudyBlockSkipInput
import com.zoonk.api.models.StudyBlockSkipResult
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.StudySessionSummaryVisitInput
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.UUID

fun opening(
    kind: String,
    vararg fields: Pair<String, Any?>,
): JsonObject = JsonObject(mapOf("kind" to JsonPrimitive(kind)) + fields.associate { (key, value) -> key to value.toJson() })

class FakeStudyApi : StudyApi {
    val opened = mutableListOf<OpenStudyDayRequest>()
    val skips = mutableListOf<Pair<UUID, StudyBlockSkipInput>>()
    var skipResult: StudyBlockSkipResult? = null
    val targets = mutableListOf<StudyBlockOpeningTarget>()
    val added = mutableListOf<UUID>()
    val written = mutableListOf<String>()
    val summaryVisits = mutableListOf<UUID>()
    val summaryVisitKinds = mutableListOf<StudySessionSummaryVisitInput.Kind>()
    var sessionReads = 0
    val storyReads = mutableListOf<CompletedStudyBlock>()
    var story: StudyCompletionStory? = null
    var summaryReads = 0
    var firstSummaryVisit = true
    var summaryVisitGate: CompletableDeferred<Unit>? = null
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
    var session: StudySession = decodeFixture("study-session")
    var studySummary: StudySessionSummary = decodeFixture("study-session-summary")

    override suspend fun setBlockSkipped(
        session: AuthenticatedSession,
        goalId: UUID,
        body: StudyBlockSkipInput,
    ): StudyBlockSkipResult {
        skips += goalId to body
        return requireNotNull(skipResult)
    }

    override suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ): AppRoute.Essay {
        writingStarts += blockId
        return AppRoute.Essay(blockId.toString(), writingStart)
    }

    override suspend fun blockStory(
        session: AuthenticatedSession,
        sessionId: UUID,
        blockId: UUID,
    ): StudyCompletionStory {
        storyReads += CompletedStudyBlock(sessionId, blockId)
        failures.removeFirstOrNull()?.let { throw it }
        return requireNotNull(story)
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

    override suspend fun session(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudySession {
        sessionReads++
        return this.session
    }

    override suspend fun stop(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ) = Unit

    override suspend fun summary(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudySessionSummary {
        summaryReads++
        return studySummary
    }

    override suspend fun recordSummaryVisit(
        session: AuthenticatedSession,
        sessionId: UUID,
        visitId: UUID,
        kind: StudySessionSummaryVisitInput.Kind,
    ): Boolean {
        summaryVisits += visitId
        summaryVisitKinds += kind
        summaryVisitGate?.await()
        failures.removeFirstOrNull()?.let { throw it }
        return firstSummaryVisit
    }

    override suspend fun addExtraBlock(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudyBlock? {
        added += sessionId
        return decodeFixture("study-block", "id" to EXTRA_BLOCK.toString(), "extra" to true)
    }

    /** What a catch-up throws once [catchUpGate] opens. */
    var catchUpFailure: ApiException? = null
    var catchUpGate: CompletableDeferred<Unit>? = null

    override suspend fun catchUp(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ) {
        catchUpGate?.await()
        catchUpFailure?.let { throw it }
    }

    suspend fun writeLesson(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonGeneration {
        written += lessonId
        writeError?.let { throw it }
        return generation
    }

    companion object {
        val EXTRA_BLOCK: UUID = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2eff")
    }
}
