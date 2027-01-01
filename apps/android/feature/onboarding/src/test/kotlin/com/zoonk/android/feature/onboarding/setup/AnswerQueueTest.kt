package com.zoonk.android.feature.onboarding.setup

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.ANSWER_DEADLINE
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.setupView
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingStep
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import kotlin.time.Duration.Companion.seconds

/** The setup's answers on their way, through its view model and store against a fake API whose answers are held. */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class AnswerQueueTest {
    private fun check(
        steps: List<String>,
        decidesWhatFollows: List<String> = emptyList(),
        body: suspend TestScope.(GoalSetupViewModel, FakeOnboardingApi) -> Unit,
    ) = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val models = ViewModelStore()
        try {
            val api = FakeOnboardingApi()
            val view = setupView(steps, decidesWhatFollows = decidesWhatFollows)
            api.setup = { view }
            val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
            val store = OnboardingStore(api, AppCache(session, backgroundScope), session) { SignInResult.SignedIn }
            store.onboardings[GOAL_ID].refresh()
            val vm = GoalSetupViewModel(store, null, SavedStateHandle(), GOAL_ID)
            models.put("setup", vm)
            vm.begin(view)
            body(vm, api)
        } finally {
            models.clear()
            Dispatchers.resetMain()
        }
    }

    @Test
    fun theNextQuestionShowsWhileTheAnswerIsOnItsWayAndAnswersGoOutOneAtATimeInOrder() =
        check(listOf("level", "buddy", "tools", "plan")) { vm, api ->
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            api.reply = { _, input -> setupView(if (input == LEVEL) listOf("buddy", "tools", "plan") else listOf("tools", "plan")) }

            assertTrue(vm.answer(LEVEL))
            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
            assertFalse(vm.answer(LEVEL))
            assertTrue(vm.answer(BUDDY))
            assertEquals(PathOnboardingStep.TOOLS, vm.flow.current)
            runCurrent()

            assertEquals(listOf(LEVEL), api.answers.map { it.second })
            held.complete(Unit)
            runCurrent()

            assertEquals(listOf(LEVEL, BUDDY), api.answers.map { it.second })
            assertEquals(PathOnboardingStep.TOOLS, vm.flow.current)
            assertTrue(
                vm.flow.queue.answers
                    .isEmpty(),
            )
        }

    @Test
    fun aSaveThatDidNotGoThroughKeepsTheLearnerWhereTheyAreUntilTryAgain() =
        check(listOf("level", "buddy", "plan")) { vm, api ->
            api.refusal = ApiException(ApiError.Network)
            vm.answer(LEVEL)
            runCurrent()

            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
            assertTrue(vm.flow.queue.failed)
            assertEquals(1, api.answers.size)

            api.refusal = null
            api.reply = { _, _ -> setupView(listOf("buddy", "plan")) }
            vm.retry()
            runCurrent()

            assertEquals(2, api.answers.size)
            assertFalse(vm.flow.queue.failed)
            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
        }

    @Test
    fun anAnswerThatHangsPastItsDeadlineSaysItDidNotGoThrough() =
        check(listOf("level", "buddy", "plan")) { vm, api ->
            api.answerGate = CompletableDeferred()
            vm.answer(LEVEL)
            runCurrent()
            assertFalse(vm.flow.queue.failed)

            advanceTimeBy(ANSWER_DEADLINE + 1.seconds)
            runCurrent()

            assertTrue(vm.flow.queue.failed)
            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
        }

    @Test
    fun anAnswerTheServerCanNotTakeIsRefusedNotRetried() =
        check(listOf("buddy", "tools", "plan")) { vm, api ->
            api.refusal = ApiException(ApiError.Unavailable, code = "CONSENT_REQUIRED", status = 422)
            vm.answer(BUDDY)
            runCurrent()

            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
            assertFalse(vm.flow.queue.failed)
            assertEquals(
                PathOnboardingStep.BUDDY,
                vm.flow.queue.refusedAnswer
                    ?.step,
            )
        }

    @Test
    fun anAnswerALimitRefusedKeepsTheLimitForItsNotice() =
        check(listOf("buddy", "plan")) { vm, api ->
            val details = """{"limit":{"period":"day","resource":"aiSpend","tier":"free"}}"""
            api.refusal =
                ApiException(
                    ApiError.Unavailable,
                    code = "USAGE_LIMIT_REACHED",
                    status = 402,
                    details = ApiJson.parseToJsonElement(details),
                )
            vm.answer(BUDDY)
            runCurrent()

            assertEquals(Limit.Reached(LimitTier.Free, LimitPeriod.Day), vm.flow.queue.refusedLimit)
        }

    @Test
    fun aScreenThatReadsTheServerWaitsForTheAnswersBeforeItThenGoesWhereTheStepsSay() =
        check(listOf("level", "placement", "tools", "plan")) { vm, api ->
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            api.reply = { _, _ -> setupView(listOf("tools", "plan")) }

            vm.answer(input("""{"question":"level","level":"none"}"""))
            assertEquals(PathOnboardingStep.PLACEMENT, vm.flow.current)
            assertTrue(vm.flow.waitsForAnswers)
            held.complete(Unit)
            runCurrent()

            assertEquals(PathOnboardingStep.TOOLS, vm.flow.current)
            assertFalse(vm.flow.waitsForAnswers)
        }

    @Test
    fun anAnswerThatDecidesWhatFollowsKeepsItsScreenAndBackUntilItIsSaved() =
        check(listOf("level", "reason", "tools", "plan"), decidesWhatFollows = listOf("reason")) { vm, api ->
            api.reply = { _, _ -> setupView(listOf("reason", "tools", "plan"), decidesWhatFollows = listOf("reason")) }
            vm.answer(LEVEL)
            runCurrent()
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            api.reply = { _, _ -> setupView(listOf("tools", "plan")) }

            vm.answer(input("""{"question":"reason","reason":"travel"}"""))
            assertEquals(PathOnboardingStep.REASON, vm.flow.current)
            assertTrue(vm.answerPending)
            vm.back()
            assertEquals(PathOnboardingStep.REASON, vm.flow.current)

            held.complete(Unit)
            runCurrent()

            assertEquals(PathOnboardingStep.TOOLS, vm.flow.current)
            assertFalse(vm.answerPending)
        }

    @Test
    fun backWhileAnAnswerIsOutOpensItsQuestionAndANewAnswerGoesOutBehindIt() =
        check(listOf("level", "buddy", "plan")) { vm, api ->
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            api.reply = { _, _ -> setupView(listOf("buddy", "plan")) }
            vm.answer(LEVEL)
            runCurrent()

            vm.back()
            assertEquals(PathOnboardingStep.LEVEL, vm.flow.current)
            val advanced = input("""{"question":"level","level":"advanced"}""")
            vm.answer(advanced)
            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
            held.complete(Unit)
            runCurrent()

            assertEquals(listOf(LEVEL, advanced), api.answers.map { it.second })
        }

    @Test
    fun leavingAfterASaveFailedGoesNowAndDropsWhatDidNotSave() =
        check(listOf("level", "buddy", "plan")) { vm, api ->
            api.refusal = ApiException(ApiError.Network)
            vm.answer(LEVEL)
            runCurrent()
            assertTrue(vm.flow.queue.failed)

            vm.requestExit(SetupExit.FinishLater)
            runCurrent()

            assertEquals(SetupExit.FinishLater, vm.readyToLeave.value)
            assertTrue(
                vm.flow.queue.answers
                    .isEmpty(),
            )
            assertEquals(1, api.answers.size)
        }

    @Test
    fun aLeaveWaitingOnASaveThatFailsStaysAndTryAgainDoesNotCloseSetup() =
        check(listOf("level", "buddy", "plan")) { vm, api ->
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            api.refusal = ApiException(ApiError.Network)
            vm.answer(LEVEL)
            runCurrent()
            vm.requestExit(SetupExit.FinishLater)
            held.complete(Unit)
            runCurrent()

            assertTrue(vm.flow.queue.failed)
            assertNull(vm.leaving)
            assertNull(vm.readyToLeave.value)

            api.answerGate = null
            api.refusal = null
            api.reply = { _, _ -> setupView(listOf("buddy", "plan")) }
            vm.retry()
            runCurrent()

            assertNull(vm.readyToLeave.value)
            assertEquals(PathOnboardingStep.BUDDY, vm.flow.current)
        }

    @Test
    fun aCorrectedWaitingAnswerIsTheOneTryAgainSends() =
        check(listOf("reason", "tools", "plan"), decidesWhatFollows = listOf("reason")) { vm, api ->
            api.refusal = ApiException(ApiError.Network)
            vm.answer(CERTIFICATE)
            runCurrent()
            assertTrue(vm.flow.queue.failed)

            api.refusal = null
            api.reply = { _, _ -> setupView(listOf("tools", "plan")) }
            assertTrue(vm.answer(TRAVEL))
            runCurrent()

            assertEquals(listOf(CERTIFICATE, TRAVEL), api.answers.map { it.second })
            assertEquals(PathOnboardingStep.TOOLS, vm.flow.current)
        }

    @Test
    fun startOverDropsTheAnswersNotSentAndIgnoresTheReplyOut() =
        check(listOf("level", "buddy", "tools", "plan")) { vm, api ->
            val held = CompletableDeferred<Unit>()
            api.answerGate = held
            vm.answer(LEVEL)
            vm.answer(BUDDY)
            runCurrent()

            vm.startOver(listOf(GOAL_ID))
            held.complete(Unit)
            runCurrent()

            assertEquals(listOf(LEVEL), api.answers.map { it.second })
            assertTrue(
                vm.flow.queue.answers
                    .isEmpty(),
            )
        }

    private companion object {
        val LEVEL = input("""{"question":"level","level":"basic"}""")
        val BUDDY = input("""{"question":"buddy","buddy":null}""")
        val CERTIFICATE = input("""{"question":"reason","reason":"certificate","words":"DELE"}""")
        val TRAVEL = input("""{"question":"reason","reason":"travel"}""")

        fun input(json: String): PathOnboardingAnswerInput = ApiJson.decodeFromString(PathOnboardingAnswerInput.serializer(), json)
    }
}
