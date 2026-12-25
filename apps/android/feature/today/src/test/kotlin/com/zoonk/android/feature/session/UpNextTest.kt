package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotFocused
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.StopWritingAnswer
import com.zoonk.api.models.Generation
import com.zoonk.api.models.GoalMockDeferralInput
import com.zoonk.api.models.GoalStopWriting
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.MockWriting
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.flow
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.IOException
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class UpNextTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    /** Answered in order, then [settled]. */
    private val answers = mutableListOf<() -> LessonReadiness.Status>()
    private var settled = LessonReadiness.Status.READY
    private var setAside = false
    private var reads = 0

    private val harness =
        UpNextHarness(readiness = {
            reads++
            UpNextHarness.readiness(answers.removeFirstOrNull()?.invoke() ?: settled, setAside)
        })
    private val writing = UpNextHarness.shown("lesson-being-written")

    private fun answer(vararg statuses: LessonReadiness.Status) {
        statuses.forEach { status -> answers += { status } }
    }

    private fun show(
        shown: ShownStop = writing,
        on: UpNextHarness = harness,
    ) {
        rule.setContent { ZoonkTheme { on.Screen(shown) } }
        rule.waitForIdle()
    }

    private fun after(millis: Long) {
        rule.mainClock.advanceTimeBy(millis)
        rule.waitForIdle()
    }

    @Test
    fun aLessonWrittenWhileTheLearnerWaitedIsOfferedNotOpened() {
        answer(LessonReadiness.Status.GENERATING)
        show()
        rule.onNodeWithContentDescription(appString(GenerationKind.Lesson.label)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertIsNotEnabled()

        after(6_000)

        assertEquals(0, harness.api.starts.size)
        rule.onNodeWithText(appString(R.string.session_next_lesson_ready)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertIsNotFocused()
    }

    /** Readiness names a run from its start, so none means the lesson was never written, as a restored screen's old run. */
    @Test
    fun aLessonAskedForThatNothingWritesOffersAnotherTryInsteadOfWaiting() {
        settled = LessonReadiness.Status.NOT_STARTED
        val next = studyNext("first-block")
        show(ShownStop(TODAY_GOAL, next, next.next!!, asked = true, generationId = "run-1"))

        rule.onNodeWithText(appString(R.string.session_next_lesson_failed)).assertExists()
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).assertIsEnabled()

        after(60_000)
        assertEquals(1, reads)
    }

    @Test
    fun aLessonWhoseWriterStoppedIsReadAgainOnlyOnComingBackWhichFollowsAnotherDevicesRetry() {
        answer(LessonReadiness.Status.FAILED, LessonReadiness.Status.GENERATING)
        show()
        rule.onNodeWithText(appString(R.string.session_next_lesson_failed)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertDoesNotExist()

        after(60_000)
        assertEquals(1, reads)

        rule.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        rule.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        after(100)
        rule.onNodeWithContentDescription(appString(GenerationKind.Lesson.label)).assertExists()

        after(5_000)
        rule.onNodeWithText(appString(R.string.session_next_lesson_ready)).assertExists()
    }

    @Test
    fun retryingAnUnfinishedLessonStartsOnlyThatLesson() {
        settled = LessonReadiness.Status.FAILED
        show()
        assertEquals(0, harness.api.starts.size)

        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.waitForIdle()

        val (goalId, start) = harness.api.starts.single()
        assertEquals(writing.goalId, goalId)
        assertEquals(writing.stop.key, start.stopKey)
    }

    @Test
    fun aLessonItsChecksSetAsideSaysSoAndStopsAsking() {
        settled = LessonReadiness.Status.FAILED
        setAside = true
        show()

        rule.onNodeWithText(appString(R.string.player_set_aside_title)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_lesson_failed)).assertDoesNotExist()
        after(10_000)
        assertEquals(1, reads)
    }

    @Test
    fun aSlowRunStillWritingAfterTenMinutesKeepsItsWait() {
        settled = LessonReadiness.Status.GENERATING
        show()
        after(601_000)

        rule.onNodeWithContentDescription(appString(GenerationKind.Lesson.label)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_lesson_failed)).assertDoesNotExist()
    }

    @Test
    fun anExpiredSignInEndsTheWait() {
        answer(LessonReadiness.Status.GENERATING)
        answers += { throw ApiException(ApiError.Unauthorized) }
        show()
        after(16_000)

        assertEquals(listOf(harness.ana), harness.signIn.expired)
        assertEquals(2, reads)
    }

    @Test
    fun theCapOffersTheFreeReviewWithoutAskingForItsLesson() {
        val next = studyNext("review-next").let { it.copy(nextKey = it.block.stops[2].key) }
        val limit = Limit.Reached(LimitTier.Free, LimitPeriod.Day)
        show(ShownStop(TODAY_GOAL, next, next.next!!, limit = limit))

        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertDoesNotExist()
        assertEquals(0, reads)

        rule.onNodeWithText(appString(R.string.session_block_review)).performClick()
        rule.waitForIdle()
        assertEquals(
            next.review?.key,
            harness.api.starts
                .single()
                .second.stopKey,
        )
    }

    private val reviewLater =
        studyNext("mid-block-review-later").let {
            it.copy(
                nextKey =
                    it.block.stops
                        .last()
                        .key,
            )
        }

    /** As on main: a run that stopped says so, and Try again starts with what there is, asking for more when that's too little. */
    @Test
    fun questionsWhoseWritingStoppedSaySoAndTryAgainWithWhatThereIs() {
        val stopped = CompletableDeferred<Unit>()
        val harness =
            UpNextHarness(
                generations =
                    object : GenerationSource {
                        override fun events(id: String) =
                            flow<GenerationEvent> {
                                stopped.await()
                            }

                        override suspend fun status(id: String) =
                            if (stopped.isCompleted) Generation.Status.FAILED else Generation.Status.RUNNING
                    },
            )
        show(ShownStop(TODAY_GOAL, reviewLater, reviewLater.next!!, wait = StopWait.Questions, generationId = "run-1"), harness)
        rule.onNodeWithText(appString(R.string.session_next_start)).assertIsNotEnabled()

        stopped.complete(Unit)
        after(60_000)
        rule.onNodeWithText(appString(R.string.session_next_stop_failed)).assertExists()
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.waitForIdle()

        assertEquals(
            true,
            harness.api.starts
                .single()
                .second.afterWriting,
        )
    }

    /** As on main: lost updates keep the wait, since the run may still be writing, and Reconnect follows it again. */
    @Test
    fun questionsWhoseUpdatesWereLostKeepTheWaitUntilReconnected() {
        var connections = 0
        val harness =
            UpNextHarness(
                generations =
                    object : GenerationSource {
                        override fun events(id: String) =
                            flow {
                                if (++connections == 1) throw IOException("offline")
                                emit(GenerationEvent(status = "completed", step = "challengeQuestionsReady"))
                            }

                        override suspend fun status(id: String) = Generation.Status.RUNNING
                    },
            )
        show(ShownStop(TODAY_GOAL, reviewLater, reviewLater.next!!, wait = StopWait.Questions, generationId = "run-1"), harness)

        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertExists()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertIsNotEnabled()

        rule.onNodeWithText(appString(R.string.generation_reconnect)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.session_next_start)).performClick()
        rule.waitForIdle()

        assertEquals(2, connections)
        assertEquals(
            true,
            harness.api.starts
                .single()
                .second.afterWriting,
        )
    }

    /** A paper's Try again answers with another wait that names no run, as every mock's does: it's followed afresh. */
    @Test
    fun aPapersTryAgainFollowsTheNextWaitThoughItNamesNoRun() {
        var reads = 0
        var connections = 0
        val harness =
            UpNextHarness(
                generations =
                    object : GenerationSource {
                        override fun events(id: String) =
                            flow {
                                val status = if (++connections == 1) "error" else "completed"
                                emit(GenerationEvent(status = status, step = "mockPaperReady"))
                            }

                        override suspend fun status(id: String) = Generation.Status.FAILED
                    },
                mockWriting = {
                    reads++
                    MockWriting(generationId = "paper-$reads", namespace = "mock-paper:goal:paper", status = MockWriting.Status.WRITING)
                },
            )
        harness.api.start = {
            throw StopWritingAnswer(GoalStopWriting(null, GoalStopWriting.Kind.MOCK, GoalStopWriting.Status.PREPARING))
        }
        show(ShownStop(TODAY_GOAL, reviewLater, reviewLater.next!!, wait = StopWait.Mock), harness)
        after(5_000)

        rule.onNodeWithText(appString(R.string.session_next_stop_failed)).assertExists()
        rule.onNodeWithText(appString(R.string.load_failed_try_again)).performClick()
        rule.waitForIdle()
        after(5_000)

        assertEquals(2, reads)
        rule.onNodeWithText(appString(R.string.session_next_stop_failed)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.session_next_start)).assertIsEnabled()
    }

    @Test
    fun laterMovesOnlyTheDatedPaperAndShowsWhatFollows() {
        val shown = UpNextHarness.shown("dated-mock-preparing")
        show(shown)
        rule.onNodeWithText(appString(R.string.session_defer_dated_mock)).performClick()
        rule.waitForIdle()

        val expected = GoalMockDeferralInput(stopKey = shown.stop.key, day = 1, timeZone = "UTC")
        assertEquals(TODAY_GOAL to expected, harness.api.deferrals.single())
        assertEquals(studyNext("first-block"), harness.viewModel.came)
    }

    @Test
    fun aStopThatsGoneDrawsWhatCameBackAndNothingLeftGoesToToday() {
        harness.api.start = { FakeGoalStopApi.startChanged(goalNextJson("mock-next")) }
        val next = studyNext("first-block")
        harness.viewModel.start(next.next!!.ref(TODAY_GOAL))
        rule.waitForIdle()
        assertEquals(studyNext("mock-next"), harness.viewModel.came)

        harness.viewModel.show(GoalNextView.Preparing(writing = false))
        assertEquals(AppRoute.Today, harness.viewModel.route.value)
    }

    @Test
    fun aStartThatFailsSaysSoOnlyOnTheVisitThatAsked() {
        harness.api.start = { throw ApiException(ApiError.Network) }
        var visible by mutableStateOf(true)
        rule.setContent { ZoonkTheme { if (visible) harness.Screen(UpNextHarness.shown("first-block")) } }
        rule.onNodeWithText(appString(R.string.session_next_start)).performClick()
        rule.onNodeWithText(appString(R.string.today_open_failed)).assertExists()

        visible = false
        rule.waitForIdle()
        visible = true
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.today_open_failed)).assertDoesNotExist()

        val gate = CompletableDeferred<Unit>()
        harness.api.gate = gate
        rule.onNodeWithText(appString(R.string.session_next_start)).performClick()
        visible = false
        rule.waitForIdle()
        gate.complete(Unit)
        visible = true
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.today_open_failed)).assertDoesNotExist()
    }
}
