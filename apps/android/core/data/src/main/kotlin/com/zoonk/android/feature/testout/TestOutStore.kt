package com.zoonk.android.feature.testout

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.perform
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.requireAskable
import com.zoonk.android.feature.questions.tap
import com.zoonk.api.models.StartTestOut200Response
import com.zoonk.api.models.TestOut
import com.zoonk.api.models.TestOutAnswerInput
import com.zoonk.api.models.TestOutScope
import com.zoonk.api.models.TestOutScopeChapterId
import com.zoonk.api.models.TestOutScopeLevel
import java.util.UUID

data class TestOutKey(
    val goalId: UUID,
    val testOutId: UUID,
)

/** What a test-out covers: a chapter's topics, or a language level's. */
sealed interface TestOutSubject {
    data class Chapter(
        val chapterId: UUID,
    ) : TestOutSubject

    data class Level(
        val level: TestOutScopeLevel.Level,
    ) : TestOutSubject
}

interface TestOutApi {
    suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        subject: TestOutSubject,
    ): StartTestOut200Response

    suspend fun testOut(
        session: AuthenticatedSession,
        key: TestOutKey,
    ): TestOut

    suspend fun answer(
        session: AuthenticatedSession,
        key: TestOutKey,
        input: TestOutAnswerInput,
    ): TestOut

    suspend fun finish(
        session: AuthenticatedSession,
        key: TestOutKey,
    ): TestOut
}

class LiveTestOutApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : TestOutApi {
    override suspend fun start(
        session: AuthenticatedSession,
        goalId: UUID,
        subject: TestOutSubject,
    ): StartTestOut200Response {
        val scope =
            when (subject) {
                is TestOutSubject.Chapter -> TestOutScope.TestOutScopeChapterIdValue(TestOutScopeChapterId(subject.chapterId))
                is TestOutSubject.Level -> TestOutScope.TestOutScopeLevelValue(TestOutScopeLevel(subject.level))
            }
        return maps.prepareFor(perform { api.clients(session).learner.startTestOut(goalId, scope) })
    }

    override suspend fun testOut(
        session: AuthenticatedSession,
        key: TestOutKey,
    ) = maps.prepareFor(perform { api.clients(session).learner.getTestOut(key.goalId, key.testOutId) })

    override suspend fun answer(
        session: AuthenticatedSession,
        key: TestOutKey,
        input: TestOutAnswerInput,
    ) = perform { api.clients(session).learner.answerTestOut(key.goalId, key.testOutId, input) }

    override suspend fun finish(
        session: AuthenticatedSession,
        key: TestOutKey,
    ) = perform { api.clients(session).learner.finishTestOut(key.goalId, key.testOutId) }
}

/** A test-out of a chapter or a language level: its sitting, each answer as it's given, and its finish. */
class TestOutStore(
    private val api: TestOutApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val testOuts =
        cache.keyed<TestOutKey, TestOut>(
            Audience.SignedIn,
            READ_DOMAINS,
            needs = { requireAskable(it.questions, it.trueFalseLabels) },
        ) { session, key -> session?.let { api.testOut(it, key) } }

    /** From the learner's tap only: a chapter's start counts as AI help, and either may write questions. */
    suspend fun start(
        goalId: UUID,
        subject: TestOutSubject,
    ): MutationResult<StartTestOut200Response> = cache.request(invalidating = STARTED) { session -> api.start(session, goalId, subject) }

    /** The same answer sent again changes nothing. */
    suspend fun answer(
        key: TestOutKey,
        itemId: String,
        answer: Answer,
        durationMs: Long,
    ): MutationResult<TestOut> =
        cache.mutate(invalidating = ANSWERED, shows = ShownFailure.AnswersNotSent) { session ->
            val input =
                TestOutAnswerInput(checkNotNull(answer.tap()), durationMs.coerceAtMost(HOUR_MS), UUID.fromString(itemId), timeZone())
            api.answer(session, key, input)
        }

    /** Finishing again returns the same result without counting it twice. */
    suspend fun finish(key: TestOutKey): MutationResult<TestOut> =
        cache.mutate(
            invalidating = FINISHED,
            replacing = { listOf(testOuts[key].replacing(it)) },
            shows = ShownFailure.AnswersNotSent,
        ) { session -> api.finish(session, key) }

    private companion object {
        val READ_DOMAINS = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSubscription)
        val ANSWERED = setOf(DataDomain.LearnerModel)

        /** As on iOS: an offer the start finds out of date (nothing to skip) goes from the screen that showed it. */
        val STARTED = setOf(DataDomain.LearnerModel, DataDomain.UserProgress)
        val FINISHED = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress)
        const val HOUR_MS = 3_600_000L
    }
}
