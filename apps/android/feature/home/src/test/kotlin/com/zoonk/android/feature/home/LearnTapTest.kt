package com.zoonk.android.feature.home

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.data.value
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.LEARN_GOAL
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.StopSkipSurface
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.learnRead
import com.zoonk.android.feature.session.learnResponse
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.android.navigation.AppRoute
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class LearnTapTest {
    private val dispatcher = StandardTestDispatcher()
    private val api = FakeGoalStopApi()
    private val offline = ApiException(ApiError.Network)

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private val learnApi = FakeLearnApi(listOf(learnResponse("mid-stage")))
    private val plans = FakePlanApi()

    private fun learn(): LearnViewModel {
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), CoroutineScope(SupervisorJob() + dispatcher))
        return learnViewModel(cache, LearnStore(learnApi, cache, CoroutineScope(SupervisorJob() + dispatcher), { "UTC" }), plans, api)
    }

    private val model = LearnModel(learnRead("mid-stage", "lessonStatus" to JsonObject(emptyMap())))
    private val lesson = model.read.next.next!!

    /** The route Learn owes the visit, which its screen opens and then acknowledges. */
    private fun owed(viewModel: LearnViewModel): List<LearnRoute> = listOfNotNull(viewModel.route.value)

    @Test
    fun aSkippedCoverCannotStartAgainUntilLearnReadsItsReplacement() =
        runTest(dispatcher) {
            val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), backgroundScope)
            val store = LearnStore(learnApi, cache, backgroundScope, { "UTC" })
            val skips = StopSkipViewModel(GoalStopStore(api, cache, store) { "UTC" }, EventTracker {})
            val day = learnRead("mock-next")
            val mock = requireNotNull(day.next.next)
            store.learn.replace(day)

            skips.skip(mock.ref(day.learn.goal.id), mock.kind, StopSkipSurface.Learn(store.learn))
            runCurrent()
            assertTrue(skips.busy)
            learnApi.offline = true
            store.learn.refresh()
            runCurrent()
            assertEquals(mock.key, (store.learn.state.value.value as LearnRead.Day).learn.next?.key)
            assertTrue(skips.busy)

            learnApi.offline = false
            store.learn.refresh()
            runCurrent()
            assertFalse(skips.busy)
        }

    @Test
    fun firstTapOpensTheWrittenLessonBeforeTheStopAnswers() =
        runTest(dispatcher) {
            val firstDay = LearnModel(learnRead("first-visit"))
            val next = requireNotNull(firstDay.read.next.next)
            val viewModel = learn()
            assertEquals(firstDay.read.learn.lessonStatus.keys, firstDay.writtenLessons.toSet())
            val capped = LearnModel(learnRead("lesson-held"))
            assertTrue(capped.writtenLessons.isEmpty())

            viewModel.start(firstDay, next, LearnTap.Next(next.key))
            runCurrent()

            val route = viewModel.route.value?.route as AppRoute.Lesson
            assertEquals(next.lessonId.toString(), route.lessonId)
            assertEquals(next.key, route.stop?.key)
            assertEquals(emptyList<Any>(), api.starts)
        }

    /** Switching goals or a new day ends the visit, so another goal's row never shows this one's failure. */
    @Test
    fun aFailureShownOnARowIsGoneOnceTheVisitEnds() =
        runTest(dispatcher) {
            val viewModel = learn()
            api.start = { throw offline }

            viewModel.start(model, lesson, LearnTap.Stop(lesson.key))
            advanceUntilIdle()
            assertEquals(LearnTap.Stop(lesson.key), viewModel.failed)

            viewModel.endVisit()

            assertNull(viewModel.failed)
        }

    @Test
    fun aTapThatFailsAfterTheLearnerLeftLearnSaysNothing() =
        runTest(dispatcher) {
            val viewModel = learn()
            api.start = { throw offline }

            viewModel.start(model, lesson, LearnTap.Stop(lesson.key))
            viewModel.endVisit()
            advanceUntilIdle()

            assertNull(viewModel.pending)
            assertNull(viewModel.failed)
        }

    @Test
    fun openingAnUnstartedPaperGoesToItsIntroWithoutSendingStart() =
        runTest(dispatcher) {
            run {
                val viewModel = learn()
                val exam = LearnModel(learnRead("mock-next"))
                val paper = requireNotNull(exam.read.next.next)

                viewModel.start(exam, paper, LearnTap.Stop(paper.key))
                advanceUntilIdle()

                assertEquals(AppRoute.Session(goalId = exam.goalId.toString(), stopKey = paper.key), owed(viewModel).single().route)
                assertEquals(0, api.starts.size)
            }
        }

    /** Starting it would only be refused or told to wait, which Up next says before any tap. */
    @Test
    fun aLessonPastTheCapOrStillWrittenOpensUpNextWithoutStarting() =
        runTest(dispatcher) {
            val viewModel = learn()

            viewModel.start(model, lesson.copy(writing = true), LearnTap.Next(lesson.key))
            runCurrent()

            assertEquals(emptyList<Any>(), api.starts)
            assertEquals(AppRoute.Session(goalId = LEARN_GOAL.toString(), stopKey = lesson.key), owed(viewModel).single().route)
        }

    @Test
    fun aMissionOnAHeldLessonShowsTheLimitWithoutAStart() =
        runTest(dispatcher) {
            val viewModel = learn()
            val held = LearnModel(learnRead("lesson-held"))
            val next = held.read.next
            val stop = next.rows.first { it.hold != null }

            viewModel.openMission(held, stop.ref(held.goalId))
            advanceUntilIdle()

            assertEquals(emptyList<Any>(), api.starts)
            assertEquals(AppRoute.Session(goalId = held.goalId.toString(), stopKey = stop.key), owed(viewModel).single().route)
        }

    @Test
    fun aMissionStartsItsStopAndWaitsOnItsOwnRow() =
        runTest(dispatcher) {
            val viewModel = learn()
            val stop =
                (
                    model.read.missions
                        .first()
                        .opens as MissionOpens.Stop
                ).stop

            viewModel.openMission(model, stop)
            assertEquals(LearnTap.Mission(stop.key), viewModel.pending)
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
            val viewModel = learn()
            val read = learnRead("finished-next-level")
            val offer = NextLevel.Aim(LEARN_GOAL, "B1", "B2")
            plans.changeFailure = offline

            viewModel.keepGoing(read, offer)
            assertEquals(LearnTap.KeepGoing, viewModel.pending)
            advanceUntilIdle()
            assertEquals(LearnTap.KeepGoing, viewModel.failed)

            plans.changeFailure = null
            viewModel.keepGoing(read, offer)
            advanceUntilIdle()
            assertEquals(listOf(listOf<PlanOp>(PlanOp.Aim("B2"))), plans.changes)
        }

    @Test
    fun aTapAnsweredAfterTheLearnerLeftLearnOpensNothingWhenTheyComeBack() =
        runTest(dispatcher) {
            val viewModel = learn()

            viewModel.start(model, lesson, LearnTap.Stop(lesson.key))
            viewModel.endVisit()
            advanceUntilIdle()

            assertEquals(emptyList<LearnRoute>(), owed(viewModel))
        }
}
