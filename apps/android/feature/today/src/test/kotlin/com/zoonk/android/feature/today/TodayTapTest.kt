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
import com.zoonk.android.feature.session.goalNextJson
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.todayRead
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.Today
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
import kotlinx.serialization.json.JsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.UUID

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

    private val model = TodayModel(todayRead("mid-set", "lessonStatus" to JsonObject(emptyMap())))
    private val lesson = model.set!!.next!!

    /** The route Today owes the visit, which its screen opens and then acknowledges. */
    private fun owed(viewModel: TodayViewModel): List<TodayRoute> = listOfNotNull(viewModel.route.value)

    @Test
    fun firstTapOpensTheWrittenLessonBeforeTheStopAnswers() =
        runTest(dispatcher) {
            val firstDay = TodayModel(todayRead("first-day"))
            val next = requireNotNull(firstDay.set?.next)
            val viewModel = today()
            assertEquals(firstDay.today.lessonStatus.keys, firstDay.writtenLessons.toSet())
            val capped = TodayModel(todayRead("first-day", "next" to goalNextJson("lesson-held")))
            assertEquals(listOf(next.lessonId.toString()), capped.writtenLessons)

            viewModel.start(firstDay, next, TodayTap.Next)
            runCurrent()

            val route = viewModel.route.value?.route as AppRoute.Lesson
            assertEquals(next.lessonId.toString(), route.lessonId)
            assertEquals(next.key, route.stop?.key)
            assertEquals(
                firstDay.set.set.id
                    .toString(),
                route.stop?.setId,
            )
            assertEquals(emptyList<Any>(), api.starts)
        }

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

    @Test
    fun openingAnUnstartedPaperGoesToItsIntroWithoutSendingStart() =
        runTest(dispatcher) {
            for (name in listOf("mock-next", "dated-mock", "dated-mock-preparing", "dated-mock-finished")) {
                val viewModel = today()
                val exam = TodayModel(todayRead("mock-next", "next" to goalNextJson(name)))
                val paper = (exam.action as TodayMainAction.Start).stop

                viewModel.start(exam, paper, TodayTap.Stop(paper.key))
                advanceUntilIdle()

                assertEquals(AppRoute.Session(goalId = exam.goalId.toString(), stopKey = paper.key), owed(viewModel).single().route)
                assertEquals(0, api.starts.size)
            }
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
    fun aMissionOnAHeldLessonShowsTheLimitWithoutAStart() =
        runTest(dispatcher) {
            val viewModel = today()
            val held = TodayModel(todayRead("mid-set", "next" to goalNextJson("lesson-held")))
            val next = checkNotNull(held.set)
            val stop = next.rows.first { it.hold != null }

            viewModel.openMission(held, next.ref(held.goalId, stop))
            advanceUntilIdle()

            assertEquals(emptyList<Any>(), api.starts)
            assertEquals(AppRoute.Session(goalId = held.goalId.toString(), stopKey = stop.key), owed(viewModel).single().route)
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

            viewModel.openMission(model, stop)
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
