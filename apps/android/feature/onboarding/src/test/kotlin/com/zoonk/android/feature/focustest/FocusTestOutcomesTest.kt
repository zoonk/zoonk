package com.zoonk.android.feature.focustest

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.actTwice
import com.zoonk.android.feature.onboarding.focusSittingOf
import com.zoonk.android.feature.onboarding.focusTestOf
import com.zoonk.android.feature.onboarding.leaveWhile
import com.zoonk.android.feature.onboarding.placementOf
import com.zoonk.android.feature.onboarding.recreateWhile
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAnswerInput
import com.zoonk.api.models.PlacementAnswerResult
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlacementLength
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Leaving the test, and a save that fails, belong to the visit that asked: a recreation lands the
 * request while no frame acts, and the next frame acts on it once; leaving ends the visit before it
 * lands, and nothing is owed on return. The host's save still runs: the learner finished the test.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class FocusTestOutcomesTest {
    private val gate = CompletableDeferred<Unit>()
    private var saves = 0
    private var sent: PlacementAnswerInput? = null

    /** Starting, answering and closing wait for [gate], then fail when [fails]; the host's save waits for [hostGate]. */
    private fun check(
        fails: Boolean = false,
        hostGate: CompletableDeferred<Unit>? = null,
        body: suspend TestScope.(FocusTestViewModel) -> Unit,
    ) = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val models = ViewModelStore()
        try {
            val fake =
                FakeOnboardingApi().apply {
                    placement = placementOf(focusTest = focusTestOf(sitting = focusSittingOf(questions = 2)))
                }
            val api =
                object : OnboardingApi by fake {
                    override suspend fun startPlacementSitting(
                        session: AuthenticatedSession,
                        goalId: String,
                        length: PlacementLength?,
                    ): Placement {
                        gate.await()
                        if (fails) throw ApiException(ApiError.Network)
                        return fake.startPlacementSitting(session, goalId, length)
                    }

                    override suspend fun answerPlacement(
                        session: AuthenticatedSession,
                        goalId: String,
                        input: PlacementAnswerInput,
                    ): PlacementAnswerResult {
                        sent = input
                        gate.await()
                        if (fails) throw ApiException(ApiError.Network)
                        return fake.answerPlacement(session, goalId, input)
                    }

                    override suspend fun finishPlacement(
                        session: AuthenticatedSession,
                        goalId: String,
                        fromScratch: Boolean,
                        attemptId: java.util.UUID?,
                        answered: Long?,
                    ): PlacementCompletion {
                        gate.await()
                        if (fails) throw ApiException(ApiError.Network)
                        return fake.finishPlacement(session, goalId, fromScratch, attemptId, answered)
                    }
                }
            val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
            val cache = AppCache(session, backgroundScope)
            val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
            val vm =
                FocusTestViewModel(GOAL_ID, store, PlanStore(FakePlanApi(), cache), SavedStateHandle()) {
                    hostGate?.await()
                    saves++
                    WriteOutcome.Done(Unit)
                }
            models.put("focus-test", vm)
            body(vm)
        } finally {
            models.clear()
            Dispatchers.resetMain()
        }
    }

    /** A question of an open sitting, as the screen shows it. */
    private fun FocusTestViewModel.question(): FocusTestPhase.Question =
        phase(
            LoadState.Loaded(placementOf(focusTest = focusTestOf(sitting = focusSittingOf(questions = 2)))),
        ) as FocusTestPhase.Question

    private val picked = Answer.Choice(0)

    @Test
    fun aResultSeenAfterThePlanTestWasLeftGoesNowhereOnReturn() =
        check { vm ->
            leaveWhile(vm.visit, gate) { vm.finish(vm.question().sitting) }

            assertNull(vm.left.value)
            assertEquals("the host still saves the test it finished", 1, saves)
        }

    @Test
    fun aResultSeenWhileTheTestIsRecreatedGoesOnOnce() =
        check { vm ->
            recreateWhile(gate) { vm.finish(vm.question().sitting) }

            assertEquals(1, vm.left.actTwice().size)
        }

    @Test
    fun aSkipThatSavesAfterTheTestWasLeftOpensNothing() {
        val host = CompletableDeferred<Unit>()
        check(hostGate = host) { vm ->
            leaveWhile(vm.visit, host) { vm.leave(closes = false) }

            assertNull(vm.left.value)
        }
    }

    @Test
    fun aSkipThatClosesWhileTheTestIsRecreatedGoesOnOnce() =
        check { vm ->
            recreateWhile(gate) { vm.leave(closes = true) }

            assertEquals(1, vm.left.actTwice().size)
        }

    @Test
    fun aDoneThatSavesWhileTheTestIsRecreatedGoesOnOnce() {
        val host = CompletableDeferred<Unit>()
        check(hostGate = host) { vm ->
            recreateWhile(host) { vm.done() }

            assertEquals(1, vm.left.actTwice().size)
        }
    }

    @Test
    fun aStartThatFailsAfterTheTestWasLeftSaysNothingOnReturn() =
        check(fails = true) { vm ->
            leaveWhile(vm.visit, gate) { vm.start() }

            assertFalse(vm.failed)
        }

    @Test
    fun aStartThatFailsWhileTheTestIsRecreatedSaysSo() =
        check(fails = true) { vm ->
            recreateWhile(gate) { vm.start() }

            assertTrue(vm.failed)
        }

    @Test
    fun anAnswerThatFailsAfterTheTestWasLeftSaysNothingOnReturn() =
        check(fails = true) { vm ->
            val question = vm.question()
            leaveWhile(vm.visit, gate) { vm.answer(question, picked, durationMs = 1_000) }

            assertEquals(0, vm.saveFailures)
        }

    @Test
    fun anAnswerThatFailsWhileTheTestIsRecreatedSaysSoOnItsQuestion() =
        check(fails = true) { vm ->
            val question = vm.question()
            recreateWhile(gate) { vm.answer(question, picked, durationMs = 1_000) }

            assertEquals(1, vm.saveFailures)
            assertEquals(picked, vm.held(question)?.answer)
            assertEquals(1_000L, vm.held(question)?.durationMs)
            assertEquals(null, vm.held(question.copy(sitting = question.sitting.copy(id = "next"))))
        }

    @Test
    fun aLostReplyDoesNotLeaveARetryOnTheSameItemInANewSitting() =
        check(fails = true) { vm ->
            val current = vm.question()
            val previous = current.sitting.copy(id = "0198a6c4-2f6e-7c1a-9b1e-3f2d4c5b6a78")
            recreateWhile(gate) { vm.answer(current.copy(sitting = previous), picked, durationMs = 1_000) }

            assertEquals(previous.id, sent?.attemptId.toString())
            assertEquals(1_000L, sent?.durationMs)
            assertEquals(0, vm.saveFailures)
        }

    @Test
    fun aStopThatFailsAfterTheTestWasLeftSaysNothingOnReturn() =
        check(fails = true) { vm ->
            leaveWhile(vm.visit, gate) { vm.stop(vm.question()) }

            assertEquals(0, vm.saveFailures)
        }

    @Test
    fun aStopThatFailsWhileTheTestIsRecreatedSaysSoOnItsQuestion() =
        check(fails = true) { vm ->
            recreateWhile(gate) { vm.stop(vm.question()) }

            assertEquals(1, vm.saveFailures)
        }
}
