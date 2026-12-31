package com.zoonk.android.feature.home

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.feature.session.learnResponse
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.api.models.Learn
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.util.UUID

/**
 * After the exam's date, Learn's bar answers as the Plan's does: keep studying applies at once, archiving saves the status.
 * A saved answer keeps its button busy until Learn's next read, which shows what it did.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class LearnExamOverTest {
    private val dispatcher = StandardTestDispatcher()
    private val plans = FakePlanApi()
    private val goalId = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00")

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private val cache =
        AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), CoroutineScope(SupervisorJob() + dispatcher))
    private val reads = LearnReads()
    private val store = LearnStore(reads, cache, CoroutineScope(SupervisorJob() + dispatcher), timeZone = { "UTC" })

    /** Learn's server: the exam-over day until an answer saves, then the day it leads to; a read can fail or wait. */
    private class LearnReads(
        private val api: FakeLearnApi = FakeLearnApi(listOf(EXAM_OVER)),
    ) : LearnApi by api {
        var answer: Learn = EXAM_OVER
        var failure: ApiException? = null
        var gate: CompletableDeferred<Unit>? = null

        override suspend fun learn(
            session: AuthenticatedSession,
            timeZone: String,
        ): Learn {
            val read = answer
            gate?.await()
            failure?.let { throw it }
            return read
        }
    }

    private fun learn(): LearnViewModel = learnViewModel(cache, store, plans)

    /** Learn's exam-over read on screen, as the learner answers it. */
    private suspend fun TestScope.examOverShown(): LearnViewModel {
        val viewModel = learn()
        store.learn.load()
        advanceUntilIdle()
        return viewModel
    }

    @Test
    fun keepStudyingStudiesEverythingAndStaysBusyUntilLearnShowsTheNewDay() =
        runTest(dispatcher) {
            val viewModel = learn()

            viewModel.keepStudying(goalId)
            advanceUntilIdle()

            assertEquals(listOf(listOf<PlanOp>(PlanOp.FullCourse(true))), plans.changes)
            assertEquals(goalId, viewModel.examOverAnswer)
            assertNull(viewModel.examOverFailure.value)
        }

    @Test
    fun keepStudyingWorksAgainOnceLearnHasReadTheSavedAnswer() =
        runTest(dispatcher) {
            val viewModel = examOverShown()

            viewModel.keepStudying(goalId)
            advanceUntilIdle()
            reads.answer = AFTER_ANSWER
            store.learn.refresh()
            advanceUntilIdle()

            assertNull(viewModel.examOverAnswer)

            // Studying past the exam turned off again in the Plan: Learn is back on the exam-over day.
            reads.answer = EXAM_OVER
            store.learn.refresh()
            advanceUntilIdle()
            viewModel.keepStudying(goalId)
            advanceUntilIdle()

            assertTrue(plans.changes.isNotEmpty())
        }

    @Test
    fun aReadThatFailsAfterTheSaveKeepsTheAnswerSoTheOldNoticeSendsNothing() =
        runTest(dispatcher) {
            val viewModel = examOverShown()

            viewModel.keepStudying(goalId)
            advanceUntilIdle()
            reads.failure = ApiException(ApiError.Network)
            store.learn.refresh()
            advanceUntilIdle()
            viewModel.keepStudying(goalId)
            advanceUntilIdle()

            assertEquals(goalId, viewModel.examOverAnswer)
            assertEquals(1, plans.changes.size)

            reads.failure = null
            reads.answer = AFTER_ANSWER
            store.learn.refresh()
            advanceUntilIdle()

            assertNull(viewModel.examOverAnswer)
        }

    @Test
    fun aReadStartedBeforeTheSaveKeepsTheAnswerWhenItFinishesAfter() =
        runTest(dispatcher) {
            val viewModel = examOverShown()
            val before = CompletableDeferred<Unit>()
            reads.gate = before
            launch { store.learn.refresh() }
            runCurrent()

            viewModel.keepStudying(goalId)
            // The read the save starts waits, so only the one that started before it can finish.
            reads.gate = CompletableDeferred()
            runCurrent()
            before.complete(Unit)
            advanceUntilIdle()

            assertEquals(goalId, viewModel.examOverAnswer)

            reads.gate?.complete(Unit)
            advanceUntilIdle()

            assertNull(viewModel.examOverAnswer)
        }

    @Test
    fun aResumedGoalCanBeResumedAgainOnceLearnHasReadTheResume() =
        runTest(dispatcher) {
            val viewModel = examOverShown()

            viewModel.resume(goalId)
            advanceUntilIdle()
            reads.answer = AFTER_ANSWER
            store.learn.refresh()
            advanceUntilIdle()

            assertNull(viewModel.resuming)
        }

    @Test
    fun aReadThatFailsAfterAResumeKeepsItBusy() =
        runTest(dispatcher) {
            val viewModel = examOverShown()

            viewModel.resume(goalId)
            advanceUntilIdle()
            reads.failure = ApiException(ApiError.Network)
            store.learn.refresh()
            advanceUntilIdle()

            assertEquals(goalId, viewModel.resuming)
        }

    /** A recreation: no screen acts while the change saves; the next one says it failed, once. */
    @Test
    fun aFailedChangeSaysSoOnceAndCanBeAskedAgain() =
        runTest(dispatcher) {
            val viewModel = learn()
            plans.changeFailure = ApiException(ApiError.Network)

            viewModel.keepStudying(goalId)
            advanceUntilIdle()

            val failed = viewModel.examOverFailure.value
            assertEquals(goalId, failed)
            assertNull(viewModel.examOverAnswer)
            viewModel.examOverFailure.acted(failed!!)

            plans.changeFailure = null
            viewModel.keepStudying(goalId)
            advanceUntilIdle()

            assertNull(viewModel.examOverFailure.value)
            assertTrue(plans.changes.isNotEmpty())
        }

    @Test
    fun aFailedChangeThatLandsAfterTheLearnerLeftLearnSaysNothingOnReturn() =
        runTest(dispatcher) {
            val viewModel = learn()
            plans.changeFailure = ApiException(ApiError.Network)

            viewModel.keepStudying(goalId)
            viewModel.endVisit()
            advanceUntilIdle()

            assertNull(viewModel.examOverFailure.value)
        }

    private companion object {
        val EXAM_OVER: Learn = learnResponse("exam-over")

        /** Learn after an answer saved: the plan goes on. */
        val AFTER_ANSWER: Learn = learnResponse("mid-stage")
    }
}
