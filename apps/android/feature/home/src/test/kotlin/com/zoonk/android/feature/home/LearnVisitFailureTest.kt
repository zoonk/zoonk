package com.zoonk.android.feature.home

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.session.learnRead
import com.zoonk.android.feature.session.learnResponse
import com.zoonk.api.models.TodayFocusTest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import java.util.UUID

/**
 * A write Learn asked for says how it went only on the visit that asked: one that fails after the learner left says
 * nothing on return, and one already shown is gone once they leave and come back.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class LearnVisitFailureTest {
    private val dispatcher = StandardTestDispatcher()
    private val learnApi = FakeLearnApi(listOf(learnResponse("mid-stage")))
    private val read = learnRead("mid-stage")
    private val failure = ApiException(ApiError.Network)
    private val held = CompletableDeferred<Unit>()
    private var focusTestFails = false

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private fun TestScope.learn(): LearnViewModel {
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), CoroutineScope(SupervisorJob() + dispatcher))
        val focusTests =
            FocusTestStore(
                api = { _, _, _ ->
                    held.await()
                    if (focusTestFails) throw failure
                    error("Not used")
                },
                cache = cache,
            )
        return learnViewModel(cache, LearnStore(learnApi, cache, backgroundScope, { "UTC" }), focusTests = focusTests)
    }

    /** [ask] once with its write held; the learner leaves before it fails ([leaveFirst]) or after it shows, then comes back. */
    private fun visit(
        leaveFirst: Boolean,
        ask: LearnViewModel.() -> Unit,
        shown: LearnViewModel.() -> Any?,
    ) = runTest(dispatcher) {
        val viewModel = learn()
        viewModel.ask()
        runCurrent()
        if (leaveFirst) {
            viewModel.endVisit()
            held.complete(Unit)
            advanceUntilIdle()
        } else {
            held.complete(Unit)
            advanceUntilIdle()
            assertNotNull("the failure shows on the visit that asked", viewModel.shown())
            viewModel.endVisit()
        }
        assertNull(viewModel.shown())
    }

    private fun resume(leaveFirst: Boolean) {
        learnApi.resumeGate = held
        learnApi.resumeFailure = failure
        visit(leaveFirst, { resume(GOAL) }) { resumeFailure(GOAL) }
    }

    private fun focusTest(leaveFirst: Boolean) {
        focusTestFails = true
        visit(leaveFirst, { dismissFocusTest(read, TodayFocusTest(minutes = 10)) }) { focusTestFailedOn }
    }

    @Test
    fun aResumeThatFailsAfterTheLearnerLeftSaysNothingOnReturn() = resume(leaveFirst = true)

    @Test
    fun aResumeFailureShownBeforeTheLearnerLeftIsGoneOnReturn() = resume(leaveFirst = false)

    @Test
    fun aLateResumeRefusalStaysGoneAfterSwitchingAwayAndBack() =
        runTest(dispatcher) {
            learnApi.resumeGate = held
            learnApi.resumeFailure = ApiException(ApiError.Unavailable, "GOAL_LIMIT_REACHED")
            val viewModel = learn()
            viewModel.resume(GOAL)
            runCurrent()
            viewModel.keepResumeFor(UUID.randomUUID())
            viewModel.keepResumeFor(GOAL)
            held.complete(Unit)
            advanceUntilIdle()
            assertNull(viewModel.resuming)
            assertNull(viewModel.resumeFailure(GOAL))
        }

    @Test
    fun aFocusTestNotNowThatFailsAfterTheLearnerLeftSaysNothingOnReturn() = focusTest(leaveFirst = true)

    @Test
    fun aFocusTestNotNowFailureShownBeforeTheLearnerLeftIsGoneOnReturn() = focusTest(leaveFirst = false)

    private companion object {
        val GOAL: UUID = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d00")
    }
}
