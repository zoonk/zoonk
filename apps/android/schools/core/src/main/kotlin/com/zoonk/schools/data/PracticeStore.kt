package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.recode
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.AnsweredMark
import com.zoonk.android.feature.questions.Question
import com.zoonk.schools.api.models.AnswerPracticeInput
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.api.models.FinishPracticeInput
import com.zoonk.schools.api.models.PracticeFeedback
import com.zoonk.schools.api.models.PracticeQuestion
import com.zoonk.schools.api.models.QuestionAnswer
import com.zoonk.schools.api.models.SeePracticeInput
import com.zoonk.schools.api.models.SignedQuestions
import com.zoonk.schools.api.models.StartPracticeInput
import java.util.UUID

/** What a teacher gave to practice, with what this student already answered. */
data class Practice(
    val title: String,
    val questions: List<Question>,
    /** Null until they start. */
    val workId: String?,
    /** The ones that may be signed: a teacher's own words may name somebody. */
    val signed: SignedQuestions? = null,
)

/** One answer to one question. Said again after a lost reply it's the same one, saved once. */
data class PracticeAnswer(
    val workId: String,
    val questionId: String,
    val answer: Answer,
    val durationMs: Long,
    val submissionId: UUID,
)

interface PracticeApi {
    /** Null for one that isn't there, or isn't theirs. */
    suspend fun practice(
        session: AuthenticatedSession,
        assignmentId: String,
    ): Practice?

    suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ): String

    /** Null when this question was already answered. */
    suspend fun answer(
        session: AuthenticatedSession,
        given: PracticeAnswer,
    ): AnswerFeedback?

    /** Null while an answer of theirs never arrived. */
    suspend fun finish(
        session: AuthenticatedSession,
        workId: String,
    ): FinishLessonOutputFinished?
}

class LivePracticeApi(
    private val api: SchoolsClients,
    private val maps: BaseMaps,
) : PracticeApi {
    override suspend fun practice(
        session: AuthenticatedSession,
        assignmentId: String,
    ): Practice? {
        val sent = SeePracticeInput(UUID.fromString(assignmentId))
        val shown = maps.prepareFor(api.ask(session) { learning.seePractice(sent) }.data ?: return null)
        // All of them: practice is only picked from what code can grade by itself.
        val graded = shown.questions.filter { it.format != PracticeQuestion.Format.ESSAY && it.format != PracticeQuestion.Format.SPOKEN }
        return Practice(shown.title, graded.map(PracticeQuestion::asQuestion), shown.workId?.toString(), shown.signed)
    }

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ): String {
        val sent = StartPracticeInput(UUID.fromString(assignmentId))
        return api
            .ask(session) { learning.startPractice(sent, UUID.randomUUID()) }
            .data.workId
            .toString()
    }

    override suspend fun answer(
        session: AuthenticatedSession,
        given: PracticeAnswer,
    ): AnswerFeedback? {
        val sent =
            AnswerPracticeInput(
                answer = given.answer.recode<Answer, QuestionAnswer>(),
                durationMs = given.durationMs,
                questionId = UUID.fromString(given.questionId),
                submissionId = given.submissionId,
                workId = UUID.fromString(given.workId),
            )
        val saved = api.ask(session) { learning.answerPractice(sent, UUID.randomUUID()) }.data
        return saved.feedback?.recode<PracticeFeedback, AnswerFeedback>()
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        workId: String,
    ) = api.ask(session) { learning.finishPractice(FinishPracticeInput(UUID.fromString(workId)), UUID.randomUUID()) }.data.finished
}

class PracticeStore(
    private val api: PracticeApi,
    private val cache: AppCache,
) {
    private val practices =
        cache.keyed<String, Practice>(Audience.SignedIn, setOf(SchoolDomain.OwnWork)) { session, assignmentId ->
            api.practice(session!!, assignmentId) ?: notThere()
        }

    fun practice(assignmentId: String): Resource<Practice> = practices[assignmentId]

    /** Opening one starts nothing: the first answer does. */
    suspend fun start(assignmentId: String): MutationResult<String> =
        cache.mutate(replacing = { workId -> kept(assignmentId) { it.copy(workId = workId) } }) { api.start(it, assignmentId) }

    /** The practice stays as it was read, with this question answered, so opening it again goes on after it. */
    suspend fun answer(
        assignmentId: String,
        given: PracticeAnswer,
    ): MutationResult<PracticeVerdict> =
        cache.mutate(replacing = { verdict -> kept(assignmentId) { it.answered(given.questionId, verdict.feedback) } }) { session ->
            PracticeVerdict(api.answer(session, given))
        }

    /** Its value is null while an answer never arrived. */
    suspend fun finish(workId: String): MutationResult<PracticeEnd> =
        cache.mutate(setOf(SchoolDomain.OwnWork)) { session -> PracticeEnd(api.finish(session, workId)) }

    private fun kept(
        assignmentId: String,
        change: (Practice) -> Practice,
    ) = practices[assignmentId].let { shown ->
        listOfNotNull((shown.state.value as? LoadState.Loaded)?.value?.let { shown.replacing(change(it)) })
    }

    private fun Practice.answered(
        questionId: String,
        feedback: AnswerFeedback?,
    ) = copy(
        questions =
            questions.map {
                if (feedback == null || it.itemId != questionId) it else it.copy(answered = AnsweredMark(feedback.isCorrect))
            },
    )
}

/** [feedback] is null for a question they had already answered somewhere else. */
data class PracticeVerdict(
    val feedback: AnswerFeedback?,
)

/** [finished] is null while an answer never arrived. */
data class PracticeEnd(
    val finished: FinishLessonOutputFinished?,
)
