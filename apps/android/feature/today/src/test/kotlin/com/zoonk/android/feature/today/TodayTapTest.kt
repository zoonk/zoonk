package com.zoonk.android.feature.today

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanOp
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.TODAY_GOAL
import com.zoonk.android.feature.session.day
import com.zoonk.android.feature.session.todayRead
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.navigation.AppRoute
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
    private val api = FakeGoalStopApi()
    private val offline = ApiException(ApiError.Network)

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private val todayApi = FakeTodayApi(listOf(todayResponse("mid-set")))
    private val plans = FakePlanApi()

    private fun today(): TodayViewModel {
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), CoroutineScope(SupervisorJob() + dispatcher))
        return todayViewModel(cache, TodayStore(todayApi, cache, CoroutineScope(SupervisorJob() + dispatcher), { "UTC" }), plans, api)
    }

    private val model = TodayModel(todayRead("mid-set"))
    private val lesson = model.set!!.next!!

    /** The route Today owes the visit, which its screen opens and then acknowledges. */
    private fun owed(viewModel: TodayViewModel): List<TodayRoute> = listOfNotNull(viewModel.route.value)

    /** Switching goals or a new day ends the visit, so another goal's row never shows this one's failure. */
    @Test
    fun aFailureShownOnARowIsGoneOnceTheVisitEnds() =
        runTest(dispatcher) {
            val viewModel = today()
            api.start = { throw offline }

            viewModel.start(model, lesson, TodayTap.Stop(lesson.key))
            advanceUntilIdle()
            assertEquals(TodayTap.Stop(lesson.key), viewModel.failed)

            viewModel.endVisit()

            assertNull(viewModel.failed)
        }

    @Test
    fun aTapThatFailsAfterTheLearnerLeftTodaySaysNothing() =
        runTest(dispatcher) {
            val viewModel = today()
            api.start = { throw offline }

            viewModel.start(model, lesson, TodayTap.Stop(lesson.key))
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
    fun aTapOpensItsStopWhileTodayStays() =
        runTest(dispatcher) {
            val viewModel = today()

            viewModel.start(model, lesson, TodayTap.Stop(lesson.key))
            advanceUntilIdle()

            assertEquals(1, owed(viewModel).size)
        }

    /** Starting it would only be refused or told to wait, which Up next says before any tap. */
    @Test
    fun aLessonPastTheCapOrStillWrittenOpensUpNextWithoutStarting() =
        runTest(dispatcher) {
            val viewModel = today()

            viewModel.start(model, lesson.copy(writing = true), TodayTap.Next)
            runCurrent()

            assertEquals(emptyList<Any>(), api.starts)
            assertEquals(AppRoute.Session(goalId = TODAY_GOAL.toString(), stopKey = lesson.key), owed(viewModel).single().route)
        }

    @Test
    fun aMissionStartsItsStopAndWaitsOnItsOwnRow() =
        runTest(dispatcher) {
            val viewModel = today()
            val stop =
                (
                    model.read.missions
                        .first()
                        .opens as MissionOpens.Stop
                ).stop

            viewModel.openMission(model.read, stop)
            assertEquals(TodayTap.Mission(stop.key), viewModel.pending)
            advanceUntilIdle()

            assertEquals(
                lesson.key,
                api.starts
                    .single()
                    .second.stopKey,
            )
            assertEquals(1, owed(viewModel).size)
        }

    @Test
    fun aNextLevelThatDoesntStartSaysSoAndCanBeAskedAgain() =
        runTest(dispatcher) {
            val viewModel = today()
            val read = todayRead("finished")
            val offer = NextLevel.Aim(TODAY_GOAL, "B1", "B2")
            plans.changeFailure = offline

            viewModel.keepGoing(read, offer)
            assertEquals(TodayTap.KeepGoing, viewModel.pending)
            advanceUntilIdle()
            assertEquals(TodayTap.KeepGoing, viewModel.failed)

            plans.changeFailure = null
            viewModel.keepGoing(read, offer)
            advanceUntilIdle()
            assertEquals(listOf(listOf<PlanOp>(PlanOp.Aim("B2"))), plans.changes)
        }

    @Test
    fun aTapAnsweredAfterTheLearnerLeftTodayOpensNothingWhenTheyComeBack() =
        runTest(dispatcher) {
            val viewModel = today()

            viewModel.start(model, lesson, TodayTap.Stop(lesson.key))
            viewModel.endVisit()
            advanceUntilIdle()

            assertEquals(emptyList<TodayRoute>(), owed(viewModel))
        }
}
