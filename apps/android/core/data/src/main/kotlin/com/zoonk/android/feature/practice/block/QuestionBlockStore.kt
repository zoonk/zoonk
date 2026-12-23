package com.zoonk.android.feature.practice.block

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.perform
import com.zoonk.android.data.recode
import com.zoonk.android.feature.activities.play.toPlaySet
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.isRecordingProblem
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.requireAskable
import com.zoonk.api.models.CheckpointQuestionsInnerAnswered
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.PlayedSet
import com.zoonk.api.models.QuestionAnswer
import com.zoonk.api.models.SayItListeningInput
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockCompletionInput
import com.zoonk.api.models.StudyBlockDetail
import com.zoonk.api.models.StudyBlockSayItAnswered
import java.util.UUID

data class BlockKey(
    val sessionId: UUID,
    val blockId: UUID,
)

interface QuestionBlockApi {
    suspend fun block(
        session: AuthenticatedSession,
        key: BlockKey,
    ): StudyBlockDetail

    suspend fun answer(
        session: AuthenticatedSession,
        key: BlockKey,
        input: StudyAnswerInput,
    ): StudyAnswerFeedback

    suspend fun finish(
        session: AuthenticatedSession,
        key: BlockKey,
        input: StudyBlockCompletionInput,
    ): StudyBlockCompletion

    /** The block's say-it said out loud: graded once for the block, so a repeat gets the saved grade. */
    suspend fun speakSayIt(
        session: AuthenticatedSession,
        key: BlockKey,
        stepId: UUID,
        recording: VoiceRecording,
        attemptId: UUID,
        timeZone: String,
    ): SpokenAnswerGrade

    /** The block's say-it answered on its listening screen, which uses no help. */
    suspend fun listenSayIt(
        session: AuthenticatedSession,
        key: BlockKey,
        input: SayItListeningInput,
    ): LessonStepCheckResult
}

class LiveQuestionBlockApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : QuestionBlockApi {
    override suspend fun block(
        session: AuthenticatedSession,
        key: BlockKey,
    ) = maps.prepareFor(perform { api.clients(session).studySessions.getStudyBlock(key.sessionId, key.blockId) })

    override suspend fun answer(
        session: AuthenticatedSession,
        key: BlockKey,
        input: StudyAnswerInput,
    ) = perform { api.streamingClients(session).studySessions.createStudyAnswer(key.sessionId, key.blockId, input) }

    override suspend fun finish(
        session: AuthenticatedSession,
        key: BlockKey,
        input: StudyBlockCompletionInput,
    ) = perform { api.streamingClients(session).studySessions.createStudyBlockCompletion(key.sessionId, key.blockId, input) }

    override suspend fun speakSayIt(
        session: AuthenticatedSession,
        key: BlockKey,
        stepId: UUID,
        recording: VoiceRecording,
        attemptId: UUID,
        timeZone: String,
    ) = perform {
        api.streamingClients(session).language.createSpokenAnswer(
            stepId = stepId,
            durationMs = recording.durationMs,
            audio = recording.part(),
            micStartupMs = recording.micStartupMs,
            attemptId = attemptId,
            blockId = key.blockId,
            studySessionId = key.sessionId,
            timeZone = timeZone,
        )
    }

    override suspend fun listenSayIt(
        session: AuthenticatedSession,
        key: BlockKey,
        input: SayItListeningInput,
    ) = perform { api.streamingClients(session).studySessions.createStudySayItAnswer(key.sessionId, key.blockId, input) }
}

const val ALREADY_ANSWERED = "ALREADY_ANSWERED"

const val BLOCK_NOT_ACTIVE = "BLOCK_NOT_ACTIVE"

/** Answered on another device, or the block isn't the open one: the screen reads it again. */
val MutationResult.Failed.isStaleBlock: Boolean get() = code == ALREADY_ANSWERED || code == BLOCK_NOT_ACTIVE

/** A session's question blocks: each block's questions by [BlockKey], and the writes that play them. */
class QuestionBlockStore(
    private val api: QuestionBlockApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val blocks =
        cache.keyed<BlockKey, StudyBlockDetail>(
            Audience.SignedIn,
            setOf(DataDomain.UserSession),
            needs = {
                requireAskable(it.questions, it.trueFalseLabels)
                it.play?.run { toPlaySet() ?: throw ApiException(ApiError.UpdateNeeded) }
            },
        ) { session, key -> session?.let { api.block(it, key) } }

    suspend fun answer(
        key: BlockKey,
        itemId: String,
        answer: Answer,
        durationMs: Long,
    ): MutationResult<StudyAnswerFeedback> =
        cache.mutate(
            invalidating = ANSWERED,
            shows = ShownFailure.AnswersNotSent,
            explained = { it.isStaleBlock },
            // The block keeps its own read, marked answered, so reopening it resumes past this question.
            replacing = { feedback ->
                val block = blocks[key]
                listOfNotNull((block.state.value as? LoadState.Loaded)?.value?.let { block.replacing(it.answered(itemId, feedback)) })
            },
        ) { session ->
            api.answer(
                session,
                key,
                StudyAnswerInput(answer.recode<Answer, QuestionAnswer>(), durationMs, UUID.fromString(itemId), timeZone()),
            )
        }

    suspend fun speakSayIt(
        key: BlockKey,
        stepId: String,
        recording: VoiceRecording,
        attemptId: UUID,
    ): MutationResult<SpokenAnswerGrade> =
        cache.mutate(
            invalidating = ANSWERED,
            replacing = { listOfNotNull(sayItAnswered(key, it.isCorrect)) },
            shows = ShownFailure.AnswersNotSent,
            explained = { it.isStaleBlock || it.isRecordingProblem },
        ) { session ->
            api.speakSayIt(session, key, UUID.fromString(stepId), recording, attemptId, timeZone())
        }

    /** [reason] is why the learner listened instead of speaking: `cantTalk`, `noMicrophone` or `helpRefused`. */
    suspend fun listenSayIt(
        key: BlockKey,
        stepId: String,
        answer: LessonStepAnswer,
        attemptId: UUID,
        durationMs: Long,
        reason: SayItListeningInput.Reason,
    ): MutationResult<LessonStepCheckResult> =
        cache.mutate(
            invalidating = ANSWERED,
            replacing = { listOfNotNull(sayItAnswered(key, it.isCorrect)) },
            shows = ShownFailure.AnswersNotSent,
            explained = { it.isStaleBlock },
        ) { session ->
            api.listenSayIt(
                session,
                key,
                SayItListeningInput(
                    answer,
                    attemptId,
                    durationMs.coerceAtMost(MAX_DURATION_MS),
                    reason,
                    UUID.fromString(stepId),
                    timeZone(),
                ),
            )
        }

    /** The block keeps its own read with the say-it answered, so reopening it resumes past it. */
    private fun sayItAnswered(
        key: BlockKey,
        isCorrect: Boolean,
    ) = blocks[key].let { block ->
        (block.state.value as? LoadState.Loaded)?.value?.let { detail ->
            detail.sayIt?.let { block.replacing(detail.copy(sayIt = it.copy(answered = StudyBlockSayItAnswered(isCorrect)))) }
        }
    }

    /** [place] is what the device kept of a set on an instrument while it was open, and [played] what it heard. */
    suspend fun finish(
        key: BlockKey,
        place: DraftHandle<*>? = null,
        played: PlayedSet? = null,
    ): MutationResult<StudyBlockCompletion> =
        cache.save {
            val input = StudyBlockCompletionInput(played = played, timeZone = timeZone())
            val result = cache.mutate(invalidating = FINISHED) { session -> api.finish(session, key, input) }
            if (result is MutationResult.Done) place?.remove()
            result
        }

    private companion object {
        val ANSWERED = setOf(DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
        const val MAX_DURATION_MS = 3_600_000L
        val FINISHED = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
    }
}

private fun StudyBlockDetail.answered(
    itemId: String,
    feedback: StudyAnswerFeedback,
) = copy(
    questions =
        questions.map { question ->
            if (question.itemId.toString() ==
                itemId
            ) {
                question.copy(answered = CheckpointQuestionsInnerAnswered(feedback.blank, feedback.isCorrect))
            } else {
                question
            }
        },
)
