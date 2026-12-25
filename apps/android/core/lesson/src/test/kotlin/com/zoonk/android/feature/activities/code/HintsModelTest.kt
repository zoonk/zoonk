package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.MutationResult
import com.zoonk.api.models.ActivityHint
import com.zoonk.api.models.ActivityHintFocus
import com.zoonk.api.models.ActivityHintRequest
import com.zoonk.api.models.ActivityHintRequestWork
import com.zoonk.api.models.ActivityHintRequestWorkSql
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.time.Clock
import kotlin.time.Duration.Companion.seconds

/** Main's `useSandboxHints` and `run-progress` tests: the hint ladder and the stuck offer. */
@OptIn(ExperimentalCoroutinesApi::class)
class HintsModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val requests = mutableListOf<ActivityHintRequest>()
    private val answers = ArrayDeque<CompletableDeferred<MutationResult<ActivityHint>>>()
    private val events = mutableListOf<AnalyticsEvent>()
    private val model =
        HintsModel(
            ActivityHints { _, request ->
                requests += request
                CompletableDeferred<MutationResult<ActivityHint>>().also(answers::addLast).await()
            },
            stepId = "step",
            lessonId = "lesson",
            template = ExerciseTemplate.CodeRunner,
            tracker = EventTracker(events::add),
            clock = Clock.systemUTC(),
        )

    private val work =
        ActivityHintRequestWork.ActivityHintRequestWorkSqlValue(
            ActivityHintRequestWorkSql(ActivityHintRequestWorkSql.Kind.SQL, "", null),
        )

    @Before
    fun start() {
        Dispatchers.setMain(dispatcher)
    }

    @After
    fun stop() {
        Dispatchers.resetMain()
    }

    private fun hint(
        text: String,
        line: Long? = null,
    ) = MutationResult.Done(ActivityHint(line?.let { ActivityHintFocus(it, ActivityHintFocus.Kind.LINE) }, text))

    private suspend fun answer(result: MutationResult<ActivityHint>) {
        answers.removeFirst().complete(result)
        dispatcher.scheduler.runCurrent()
    }

    @Test
    fun twoHintsThenTheSolutionEachTapANewRequestTheSecondSendingTheFirst() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            assertTrue(model.loading)
            answer(hint("Read the input.", line = 1))
            assertEquals("Read the input.", model.previous)
            assertEquals(HintFocus(HintTarget.Line, 1), model.focus)
            assertFalse(model.solution)

            model.ask(work)
            runCurrent()
            answer(hint("Use input()."))
            assertEquals("Use input().", model.previous)
            assertNull(model.focus)
            assertTrue(model.solution)

            assertEquals(listOf(null, "Read the input."), requests.map(ActivityHintRequest::previousHint))
            assertEquals(2, requests.map(ActivityHintRequest::requestId).toSet().size)
            assertEquals(
                listOf(1, 1, 2, 2),
                events.map { (it as? AnalyticsEvent.ActivityHintAsked)?.hintNumber ?: (it as AnalyticsEvent.ActivityHintShown).hintNumber },
            )
        }

    @Test
    fun aHintThatCouldntComeKeepsTheSeatOnHintUntilItFailsTwiceInARow() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            answer(MutationResult.Failed(ApiError.Unavailable, status = 409))
            assertNull(model.problem)
            assertFalse(model.solution)

            model.ask(work)
            runCurrent()
            answer(MutationResult.Failed(ApiError.Unavailable, status = 503))
            assertEquals(HintProblem.Failed, model.problem)
            assertFalse(model.solution)

            model.ask(work)
            runCurrent()
            answer(hint("Read the input."))
            model.ask(work)
            runCurrent()
            answer(MutationResult.Failed(ApiError.Network))
            assertFalse(model.solution)

            model.ask(work)
            runCurrent()
            answer(MutationResult.Failed(ApiError.Network))
            assertNull(model.problem)
            assertTrue(model.solution)
        }

    @Test
    fun aShownHintLeavesOnceTheWorkChangesAndStillGoesWithTheNextRequest() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            answer(hint("The value is written into the code."))
            assertEquals("The value is written into the code.", model.hint?.text)

            model.change(null, edited = false)
            assertEquals("The value is written into the code.", model.hint?.text)

            model.change(HintTarget.Line, 1)
            assertNull(model.hint)

            model.ask(work)
            runCurrent()
            assertEquals("The value is written into the code.", requests.last().previousHint)
        }

    @Test
    fun aRefusalShowsItsLimitAndOffersTheSolution() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            answer(MutationResult.Failed(ApiError.Unavailable, code = "SIGN_UP_REQUIRED", status = 403))
            assertTrue(model.problem is HintProblem.Refused)
            assertTrue(model.solution)
        }

    @Test
    fun aHintThatLandsAfterTheWorkChangedCountsButIsntShown() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            model.change(HintTarget.Line, 2)
            answer(hint("Look at line 2.", line = 2))
            assertNull(model.previous)
            assertNull(model.focus)

            model.ask(work)
            runCurrent()
            answer(hint("Now line 1.", line = 1))
            assertTrue(model.solution)
            assertEquals(HintFocus(HintTarget.Line, 1), model.focus)

            model.change(HintTarget.Line, 2)
            assertEquals(HintFocus(HintTarget.Line, 1), model.focus)
            model.change(HintTarget.Line, 1)
            assertNull(model.focus)
        }

    @Test
    fun leavingTheScreenStartsTheNextVisitWithBothHints() =
        runTest(dispatcher) {
            model.ask(work)
            runCurrent()
            answer(hint("One."))
            model.ask(work)
            runCurrent()
            model.visit.end()
            answer(hint("Two."))

            assertNull(model.previous)
            assertFalse(model.solution)
            assertFalse(model.loading)
            assertFalse(model.asked)
        }

    @Test
    fun theDotComesAfterRunsWithoutProgressAndANewMatchGivesTheTimeBack() {
        model.finish(error = false, matches = setOf(1))
        model.waited(80.seconds)
        model.finish(error = false, matches = setOf(2))
        assertEquals(HintOffer.WAIT, model.waitLeft)

        model.finish(error = false, matches = setOf(2))
        assertFalse(model.offered)
        model.finish(error = true, matches = emptySet())
        assertTrue(model.offered)
    }

    @Test
    fun theDotComesAfterTheWaitWithoutProgress() {
        model.waited(HintOffer.WAIT - 1.seconds)
        assertFalse(model.offered)
        model.waited(1.seconds)
        assertTrue(model.offered)
    }

    @Test
    fun progressIsANewMatchingRowOrAFixedError() {
        val first = RunProgress().next(error = false, matches = setOf(1))
        val repeated = first.next(error = false, matches = setOf(1))
        val lost = repeated.next(error = true, matches = emptySet())
        val fixed = lost.next(error = false, matches = emptySet())
        val swapped = repeated.next(error = false, matches = setOf(2))

        assertEquals(listOf(0, 1, 2, 0, 0), listOf(first, repeated, lost, fixed, swapped).map(RunProgress::stalled))
    }

    @Test
    fun theOfferWaitsAsLongAsMains() {
        val source = File(requireNotNull(System.getProperty("zoonk.runProgress"))).readText()
        val (runs, seconds) = checkNotNull(Regex("""HINT_OFFER = \{ runs: (\d+), seconds: (\d+) \}""").find(source)).destructured

        assertEquals(runs.toInt(), HintOffer.RUNS)
        assertEquals(seconds.toLong().seconds, HintOffer.WAIT)
    }
}
