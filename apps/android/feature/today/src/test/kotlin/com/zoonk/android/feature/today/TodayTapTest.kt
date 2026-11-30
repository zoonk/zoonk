package com.zoonk.android.feature.today

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.FakeStudyApi
import com.zoonk.android.feature.session.SESSION
import com.zoonk.android.feature.session.StudyOpener
import com.zoonk.android.feature.session.blockId
import com.zoonk.android.feature.session.day
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.opening
import com.zoonk.android.feature.session.step
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockOpeningTarget
import com.zoonk.api.models.SuggestedGoal
import com.zoonk.api.models.Today
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.UUID

private val COURSE: UUID = UUID.fromString("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c09")

@OptIn(ExperimentalCoroutinesApi::class)
class TodayTapTest {
    private val dispatcher = StandardTestDispatcher()
    private val api = FakeStudyApi()
    private val offline = ApiException(ApiError.Network)

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private val todayApi = FakeTodayApi(emptyList())

    private fun today(): TodayViewModel {
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), CoroutineScope(SupervisorJob() + dispatcher))
        val store = TodayStore(todayApi, cache, CoroutineScope(SupervisorJob() + dispatcher), timeZone = { "UTC" })
        return TodayViewModel(
            StudyOpener(api, api::writeLesson, cache, timeZone = {
                "UTC"
            }),
            store,
            PlanStore(FakePlanApi(), cache),
            unusedFocusTests(cache),
        )
    }

    private val read = TodayRead.Day(decodeFixture<Today>("today"), day())

    private fun opensALesson() {
        api.openings =
            listOf(
                opening(
                    "lesson",
                    "blockId" to blockId(1).toString(),
                    "lessonId" to step(1).lessonId.toString(),
                    "sessionId" to SESSION.toString(),
                ),
            )
    }

    /** The route Today owes the visit, which its screen opens and then acknowledges. */
    private fun owed(viewModel: TodayViewModel): List<TodayRoute> = listOfNotNull(viewModel.route.value)

    /** Main shows a mission row's wait and failure on that row, not on the queue row of the same block. */
    @Test
    fun aMissionTapThatFailsSaysSoOnTheMissionNotTheQueueRow() =
        runTest(dispatcher) {
            val viewModel = today()
            api.failures += offline

            viewModel.openMission(read, read.day.steps[1])
            advanceUntilIdle()

            assertNull(viewModel.pending)
            assertEquals(TodayTap.Mission(1), viewModel.failed)
        }

    @Test
    fun aMissionOnADayNotSavedYetStillFailsAsAMissionTap() =
        runTest(dispatcher) {
            val viewModel = today()
            val unsaved = TodayRead.Day(read.today, day(listOf(step(0, saved = false)), saved = false))
            api.failures += offline

            viewModel.openMission(unsaved, unsaved.day.steps[0])
            advanceUntilIdle()

            assertEquals(1, api.opened.size)
            assertEquals(TodayTap.Mission(0), viewModel.failed)
        }

    /** Switching goals or a new day ends the visit, so another goal's row at the same position never shows this one's failure. */
    @Test
    fun aFailureShownOnARowIsGoneOnceTheVisitEnds() =
        runTest(dispatcher) {
            val viewModel = today()
            api.failures += offline

            viewModel.open(read, read.day.steps[1], next = false)
            advanceUntilIdle()
            assertEquals(TodayTap.Step(1), viewModel.failed)

            viewModel.endVisit()

            assertNull(viewModel.failed)
        }

    @Test
    fun aTapThatFailsAfterTheLearnerLeftTodaySaysNothing() =
        runTest(dispatcher) {
            val viewModel = today()
            api.failures += offline

            viewModel.open(read, read.day.steps[1], next = false)
            viewModel.endVisit()
            advanceUntilIdle()

            assertNull(viewModel.pending)
            assertNull(viewModel.failed)
        }

    /** A suggested goal's Start, its save held until the returned call completes, then failing when it [fails]. */
    private fun heldSuggestion(fails: Boolean = false): Pair<SuggestedGoal, CompletableDeferred<Unit>> {
        val held = CompletableDeferred<Unit>()
        val suggestion = SuggestedGoal(courseId = COURSE, id = UUID.randomUUID(), status = SuggestedGoal.Status.PENDING, title = "Spanish")
        todayApi.suggestedGoalAnswer = { _, _ ->
            held.await()
            if (fails) throw offline
            suggestion.copy(status = SuggestedGoal.Status.ACCEPTED)
        }
        return suggestion to held
    }

    @Test
    fun aSuggestedGoalsStartThatLandsWhileTodayIsRecreatedOpensItsCourseOnce() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion()

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            runCurrent()
            // A recreation: the screen goes before acting and another comes; the visit goes on.
            held.complete(Unit)
            advanceUntilIdle()
            runCurrent()

            assertEquals(listOf(AppRoute.CourseStart(COURSE.toString())), owed(viewModel).map { it.route })
        }

    @Test
    fun aSuggestedGoalsStartThatLandsAfterTheLearnerLeftTodayOpensNothingOnReturn() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion()

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            runCurrent()
            viewModel.endVisit()
            held.complete(Unit)
            advanceUntilIdle()
            advanceUntilIdle()
            runCurrent()

            assertEquals(emptyList<TodayRoute>(), owed(viewModel))
            assertEquals(false, viewModel.isAnswering)
        }

    @Test
    fun aRouteOwedToAVisitThatEndedBeforeTodayCollectedItOpensNothingOnReturn() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion()

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            held.complete(Unit)
            advanceUntilIdle()
            viewModel.endVisit()
            advanceUntilIdle()
            runCurrent()

            assertEquals(emptyList<TodayRoute>(), owed(viewModel))
        }

    @Test
    fun aSuggestedGoalsStartThatFailsWhileTodayIsRecreatedSaysSo() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion(fails = true)

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            runCurrent()
            held.complete(Unit)
            advanceUntilIdle()

            assertEquals(true, viewModel.answerFailed)
        }

    @Test
    fun aSuggestedGoalsStartThatFailsAfterTheLearnerLeftTodaySaysNothingOnReturn() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion(fails = true)

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            runCurrent()
            viewModel.endVisit()
            held.complete(Unit)
            advanceUntilIdle()

            assertEquals(false, viewModel.answerFailed)
        }

    @Test
    fun aSuggestedGoalsFailureShownBeforeTheLearnerLeftTodayIsGoneOnReturn() =
        runTest(dispatcher) {
            val viewModel = today()
            val (suggestion, held) = heldSuggestion(fails = true)

            viewModel.answer(suggestion, accepted = true, hasGoal = true)
            held.complete(Unit)
            advanceUntilIdle()
            viewModel.endVisit()

            assertEquals(false, viewModel.answerFailed)
        }

    @Test
    fun aTapOpensItsStepWhileTodayStays() =
        runTest(dispatcher) {
            val viewModel = today()
            opensALesson()

            viewModel.open(read, read.day.steps[1], next = false)
            advanceUntilIdle()

            assertEquals(1, owed(viewModel).size)
        }

    /** Opening a block starts it, so the intro's reading time would count as study and coming back would skip the intro. */
    @Test
    fun aReviewThatHasntStartedWaitsOnItsIntroWithoutOpeningAndOneUnderWayGoesOn() =
        runTest(dispatcher) {
            val viewModel = today()
            val review = { status: StudyBlock.Status ->
                step(0, status, StudyBlock.Kind.REVIEW, StudyBlock.Screen.SESSION, lessonId = null)
            }
            val pending = TodayRead.Day(read.today, day(listOf(review(StudyBlock.Status.PENDING), step(1))))
            val active = TodayRead.Day(read.today, day(listOf(review(StudyBlock.Status.ACTIVE), step(1))))

            viewModel.open(pending, pending.day.steps[0], next = true)
            advanceUntilIdle()
            runCurrent()

            assertEquals(emptyList<StudyBlockOpeningTarget>(), api.targets)
            assertEquals(AppRoute.Session(blockId = blockId(0).toString(), sessionId = SESSION.toString()), owed(viewModel).single().route)

            viewModel.open(active, active.day.steps[0], next = true)
            advanceUntilIdle()

            assertEquals(1, api.targets.size)
        }

    @Test
    fun pendingSavedMissionWaitsForStartWithoutOpening() =
        runTest(dispatcher) {
            val viewModel = today()
            val review = step(0, StudyBlock.Status.PENDING, StudyBlock.Kind.REVIEW, StudyBlock.Screen.SESSION, lessonId = null)
            val pending = TodayRead.Day(read.today, day(listOf(review, step(1))))

            viewModel.openMission(pending, pending.day.steps[0])
            advanceUntilIdle()
            runCurrent()

            assertEquals(emptyList<StudyBlockOpeningTarget>(), api.targets)
            assertEquals(AppRoute.Session(blockId = blockId(0).toString(), sessionId = SESSION.toString()), owed(viewModel).single().route)
        }

    @Test
    fun aTapAnsweredAfterTheLearnerLeftTodayOpensNothingWhenTheyComeBack() =
        runTest(dispatcher) {
            val viewModel = today()
            opensALesson()

            viewModel.open(read, read.day.steps[1], next = false)
            viewModel.endVisit()
            advanceUntilIdle()

            assertEquals(emptyList<TodayRoute>(), owed(viewModel))
        }
}
