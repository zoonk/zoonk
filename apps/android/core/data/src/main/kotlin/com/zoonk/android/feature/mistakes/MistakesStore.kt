package com.zoonk.android.feature.mistakes

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.perform
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.isRecordingProblem
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Drill
import com.zoonk.android.feature.questions.requireAskable
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.MistakeDrill
import com.zoonk.api.models.MistakeIdeasInput
import com.zoonk.api.models.MistakePlaceInput
import com.zoonk.api.models.MistakePractice
import com.zoonk.api.models.MistakePracticeAnswerInput
import com.zoonk.api.models.MistakePracticeCompletion
import com.zoonk.api.models.MistakePracticeFeedback
import com.zoonk.api.models.MistakePracticeFinishInput
import com.zoonk.api.models.PracticeDraft
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.util.UUID

/** A run's scope: the goal's notebook, narrowed to a skill or a day's block; or a finished mock alone, with no goal. */
data class PracticeKey(
    val goalId: UUID?,
    val skillId: UUID? = null,
    val blockId: UUID? = null,
    val mockId: UUID? = null,
)

interface MistakesApi {
    suspend fun place(
        session: AuthenticatedSession,
        input: MistakePlaceInput,
    )

    suspend fun practice(
        session: AuthenticatedSession,
        key: PracticeKey,
        timeZone: String,
    ): MistakePractice

    suspend fun acknowledgeIdeas(
        session: AuthenticatedSession,
        input: MistakeIdeasInput,
    )

    suspend fun answer(
        session: AuthenticatedSession,
        mistakeId: UUID,
        input: MistakePracticeAnswerInput,
    ): MistakePracticeFeedback

    suspend fun speak(
        session: AuthenticatedSession,
        mistakeId: UUID,
        stepId: UUID,
        recording: VoiceRecording,
        attemptId: UUID,
        key: PracticeKey,
        roundId: UUID,
        answerIds: List<UUID>,
        timeZone: String,
        practiceDurationMs: Long,
        usedHelp: Boolean?,
    ): SpokenAnswerGrade

    suspend fun finish(
        session: AuthenticatedSession,
        input: MistakePracticeFinishInput,
    ): MistakePracticeCompletion
}

class LiveMistakesApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : MistakesApi {
    override suspend fun place(
        session: AuthenticatedSession,
        input: MistakePlaceInput,
    ) = perform { api.clients(session).mistakes.updateMistakePracticePlace(input) }

    override suspend fun practice(
        session: AuthenticatedSession,
        key: PracticeKey,
        timeZone: String,
    ) = perform {
        api
            .clients(
                session,
            ).mistakes
            .getCurrentUserMistakePractice(
                blockId = key.blockId,
                goalId = key.goalId,
                mockId = key.mockId,
                skillId = key.skillId,
                timeZone = timeZone,
                resumePractice = com.zoonk.api.apis.MistakesApi.ResumePracticeGetCurrentUserMistakePractice.TRUE,
                includeAllFormats =
                    com.zoonk.api.apis.MistakesApi.IncludeAllFormatsGetCurrentUserMistakePractice.TRUE,
            )
    }.let { maps.prepareFor(it) }

    override suspend fun acknowledgeIdeas(
        session: AuthenticatedSession,
        input: MistakeIdeasInput,
    ) = perform { api.clients(session).mistakes.acknowledgeMistakeIdeas(input) }

    override suspend fun answer(
        session: AuthenticatedSession,
        mistakeId: UUID,
        input: MistakePracticeAnswerInput,
    ) = perform { api.streamingClients(session).mistakes.createMistakePracticeAnswer(mistakeId, input) }

    override suspend fun speak(
        session: AuthenticatedSession,
        mistakeId: UUID,
        stepId: UUID,
        recording: VoiceRecording,
        attemptId: UUID,
        key: PracticeKey,
        roundId: UUID,
        answerIds: List<UUID>,
        timeZone: String,
        practiceDurationMs: Long,
        usedHelp: Boolean?,
    ) = perform {
        api.streamingClients(session).language.createSpokenAnswer(
            stepId = stepId,
            durationMs = recording.durationMs,
            audio = recording.part(),
            micStartupMs = recording.micStartupMs,
            timeZone = timeZone,
            practiceDurationMs = practiceDurationMs.coerceAtMost(3_600_000),
            mistakeId = mistakeId,
            attemptId = attemptId,
            blockId = key.blockId,
            goalId = key.goalId,
            mockId = key.mockId,
            roundId = roundId,
            skillId = key.skillId,
            answerIds =
                ApiJson.encodeToString(
                    kotlinx.serialization.builtins.ListSerializer(kotlinx.serialization.serializer<String>()),
                    answerIds.map(UUID::toString),
                ),
            usedHelp = usedHelp?.toString(),
        )
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        input: MistakePracticeFinishInput,
    ) = perform { api.clients(session).mistakes.createMistakePracticeCompletion(input) }
}

class MistakesStore(
    private val api: MistakesApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val practices =
        cache.keyed<PracticeKey, MistakePractice>(
            Audience.SignedIn,
            setOf(DataDomain.LearnerModel),
            needs = { read ->
                requireAskable(read.practice.flatMap { it.questions }, read.trueFalseLabels)
                read.practice.forEach { it.drill.recode<MistakeDrill, Drill>() }
            },
        ) { session, key -> session?.let { api.practice(it, key, timeZone()) } }

    suspend fun place(
        key: PracticeKey,
        roundId: UUID,
        mistakeId: String,
        draft: PracticeDraft?,
    ) = cache.mutate(invalidating = setOf(DataDomain.LearnerModel), shows = null) { session ->
        api.place(
            session,
            MistakePlaceInput(
                UUID.fromString(mistakeId),
                roundId,
                draft,
                blockId = key.blockId,
                goalId = key.goalId,
                mockId = key.mockId,
                skillId = key.skillId,
                timeZone = timeZone(),
            ),
        )
    }

    suspend fun acknowledgeIdeas(
        key: PracticeKey,
        roundId: UUID,
        mistakeId: String,
    ) = cache.mutate(invalidating = setOf(DataDomain.LearnerModel), shows = null) { session ->
        api.acknowledgeIdeas(
            session,
            MistakeIdeasInput(
                mistakeId = UUID.fromString(mistakeId),
                roundId = roundId,
                blockId = key.blockId,
                goalId = key.goalId,
                mockId = key.mockId,
                skillId = key.skillId,
                timeZone = timeZone(),
            ),
        )
    }

    /**
     * [attemptId] stays the same when an answer is sent again, so the server records it once.
     * [showing] is the order the question's entry showed, so the answer is graded in it.
     */
    suspend fun answer(
        key: PracticeKey,
        roundId: UUID,
        mistakeId: String,
        itemId: String,
        showing: String,
        answer: Answer,
        durationMs: Long,
        attemptId: UUID,
        runAnswerIds: List<UUID>,
    ): MutationResult<MistakePracticeFeedback> =
        cache.mutate(invalidating = PRACTICED, shows = ShownFailure.AnswersNotSent) { session ->
            api.answer(
                session,
                UUID.fromString(mistakeId),
                answerInput(
                    key,
                    roundId,
                    "itemId",
                    itemId,
                    ApiJson.encodeToJsonElement(answer),
                    durationMs,
                    attemptId,
                    runAnswerIds,
                    showing,
                ),
            )
        }

    suspend fun answerLesson(
        key: PracticeKey,
        roundId: UUID,
        mistakeId: String,
        stepId: String,
        answer: LessonStepAnswer?,
        usedHelp: Boolean = false,
        practiceRetry: Boolean = false,
        durationMs: Long,
        attemptId: UUID,
        runAnswerIds: List<UUID>,
    ): MutationResult<MistakePracticeFeedback> =
        cache.mutate(invalidating = PRACTICED, shows = ShownFailure.AnswersNotSent) { session ->
            api.answer(
                session,
                UUID.fromString(mistakeId),
                answerInput(
                    key,
                    roundId,
                    "stepId",
                    stepId,
                    answer?.let { ApiJson.encodeToJsonElement(it) } ?: buildJsonObject { put("dontKnow", true) },
                    durationMs,
                    attemptId,
                    runAnswerIds,
                    usedHelp = usedHelp,
                    practiceRetry = practiceRetry,
                ),
            )
        }

    /** [usedHelp]: whether a line to say from memory was shown first; null for any other. */
    suspend fun speak(
        key: PracticeKey,
        roundId: UUID,
        mistakeId: String,
        stepId: String,
        recording: VoiceRecording,
        attemptId: UUID,
        answerIds: List<UUID>,
        practiceDurationMs: Long,
        usedHelp: Boolean?,
    ): MutationResult<SpokenAnswerGrade> =
        cache.mutate(invalidating = PRACTICED, shows = ShownFailure.AnswersNotSent, explained = { it.isRecordingProblem }) { session ->
            api.speak(
                session,
                UUID.fromString(mistakeId),
                UUID.fromString(stepId),
                recording,
                attemptId,
                key,
                roundId,
                answerIds,
                timeZone(),
                practiceDurationMs,
                usedHelp,
            )
        }

    private fun answerInput(
        key: PracticeKey,
        roundId: UUID,
        idName: String,
        id: String,
        answer: kotlinx.serialization.json.JsonElement,
        durationMs: Long,
        attemptId: UUID,
        runAnswerIds: List<UUID>,
        showing: String? = null,
        usedHelp: Boolean = false,
        practiceRetry: Boolean = false,
    ): MistakePracticeAnswerInput =
        ApiJson.decodeFromJsonElement(
            buildJsonObject {
                put(idName, id)
                if (usedHelp) put("usedHelp", true)
                if (practiceRetry) put("practiceRetry", true)
                showing?.let { put("showing", it) }
                put("answer", answer)
                put("durationMs", durationMs.coerceAtMost(3_600_000))
                put("attemptId", attemptId.toString())
                put("timeZone", timeZone())
                put(
                    "run",
                    buildJsonObject {
                        putJsonArray("answerIds") { runAnswerIds.forEach { add(it.toString()) } }
                        key.blockId?.let { put("blockId", it.toString()) }
                        key.goalId?.let { put("goalId", it.toString()) }
                        key.mockId?.let { put("mockId", it.toString()) }
                        put("roundId", roundId.toString())
                        key.skillId?.let { put("skillId", it.toString()) }
                    },
                )
            },
        )

    /**
     * Each answer was counted as it came, so this adds only what's new and marks the end; a day's block completes with it, answered or
     * not. [unplayableMistakeIds] are the block's mistakes this app left out because it can't show them, which the block counts as
     * served so it can finish; they stay open.
     */
    suspend fun finish(
        key: PracticeKey,
        roundId: UUID,
        answerIds: List<UUID>,
        unplayableMistakeIds: List<UUID> = emptyList(),
    ): MutationResult<MistakePracticeCompletion> =
        cache.mutate(invalidating = PRACTICED) { session ->
            api.finish(
                session,
                MistakePracticeFinishInput(
                    answerIds,
                    blockId = key.blockId,
                    ended = true,
                    goalId = key.goalId,
                    // As the practice read asks, so "Practice again" learns what's left in the same scope.
                    includeAllFormats = true,
                    mockId = key.mockId,
                    roundId = roundId,
                    skillId = key.skillId,
                    timeZone = timeZone(),
                    unplayableMistakeIds = unplayableMistakeIds.takeIf { key.blockId != null && it.isNotEmpty() },
                ),
            )
        }

    private companion object {
        val PRACTICED = setOf(DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
    }
}
