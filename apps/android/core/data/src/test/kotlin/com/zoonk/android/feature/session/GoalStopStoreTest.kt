package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.value
import com.zoonk.android.feature.home.FakeLearnApi
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.home.LearnStore
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.StopWritingAnswer
import com.zoonk.api.models.GoalStopSkipInput
import com.zoonk.api.models.GoalStopStartInput
import com.zoonk.api.models.GoalStopWriting
import com.zoonk.api.models.StudyCompletionStory
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class GoalStopStoreTest {
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val signedIn = FakeSession(ana)
    private val api = FakeGoalStopApi()
    private lateinit var home: LearnStore
    private val shown = studyNext("mid-block-review-later")
    private val lesson = shown.next!!.let { it.ref(LEARN_GOAL) }

    private fun test(body: suspend TestScope.(GoalStopStore) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val cache = AppCache(signedIn, backgroundScope)
            home = LearnStore(FakeLearnApi(listOf(learnResponse("mid-stage"))), cache, backgroundScope, { "UTC" })
            home.learn.refresh()
            body(GoalStopStore(api, cache, home) { "UTC" })
        }

    private fun shownNext() = (home.learn.state.value.value as LearnRead.Day).next

    @Test
    fun aStartNamesItsStopAndOpensItsScreen() =
        test { stops ->
            val result = stops.start(lesson)

            assertEquals(LEARN_GOAL to GoalStopStartInput(stopKey = lesson.key, timeZone = "UTC"), api.starts.single())
            val route = AppRoute.QuestionBlock(SESSION.toString(), FakeGoalStopApi.BLOCK.toString())
            assertEquals(MutationResult.Done(StopStart.Open(route)), result)
        }

    @Test
    fun aStopThatsGoneShowsWhatCameBackOnTodayAtOnce() =
        test { stops ->
            api.start = { FakeGoalStopApi.startChanged(goalNextJson("review-next")) }

            assertEquals(MutationResult.Done(StopStart.Changed(studyNext("review-next"))), stops.start(lesson))
            assertEquals(studyNext("review-next"), shownNext())
        }

    @Test
    fun aStopStillWrittenWaitsOnUpNextWithItsRun() =
        test { stops ->
            api.start = {
                throw StopWritingAnswer(GoalStopWriting("run-1", GoalStopWriting.Kind.QUESTIONS, GoalStopWriting.Status.PREPARING))
            }
            val waiting = AppRoute.Session(LEARN_GOAL.toString(), lesson.key, writing = "questions", generationId = "run-1")
            assertEquals(MutationResult.Done(StopStart.Open(waiting)), stops.start(lesson))

            stops.start(lesson, afterWriting = true)
            assertEquals(listOf(null, true), api.starts.map { it.second.afterWriting })
        }

    /** As on main: a run that wrote too little leaves nothing to start with, so the same press asks for another. */
    @Test
    fun aRunThatWroteTooLittleAsksForAnotherOnTheSamePress() =
        test { stops ->
            api.start = {
                if (api.starts
                        .last()
                        .second.afterWriting == true
                ) {
                    throw ApiException(ApiError.Unavailable, "QUESTIONS_NEEDED", 409)
                }
                throw StopWritingAnswer(GoalStopWriting("run-2", GoalStopWriting.Kind.QUESTIONS, GoalStopWriting.Status.PREPARING))
            }

            val shown = mutableListOf<Any>()
            ShownFailures.reporter = { shown += it }
            try {
                val waiting = AppRoute.Session(LEARN_GOAL.toString(), lesson.key, writing = "questions", generationId = "run-2")
                assertEquals(MutationResult.Done(StopStart.Open(waiting)), stops.start(lesson, afterWriting = true))
                assertEquals(listOf(true, null), api.starts.map { it.second.afterWriting })
                assertEquals(emptyList<Any>(), shown)
            } finally {
                ShownFailures.reporter = null
            }
        }

    @Test
    fun aRefusedLessonOpensUpNextWithWhyUntilAStartGoesThrough() =
        test { stops ->
            val start = api.start
            api.start = { throw ApiException(ApiError.Unavailable, "LESSON_SET_ASIDE", 409) }
            val held = AppRoute.Session(LEARN_GOAL.toString(), lesson.key)
            assertEquals(MutationResult.Done(StopStart.Open(held)), stops.start(lesson))
            assertEquals(LessonWriting.SetAside, stops.refusal(LEARN_GOAL, lesson.key))

            api.start = start
            stops.start(lesson)
            assertNull(stops.refusal(LEARN_GOAL, lesson.key))
        }

    @Test
    fun aRefusalTheLearnerCanLiftOpensWhereTheyLiftItAndAnyOtherFails() =
        test { stops ->
            api.start = { throw ApiException(ApiError.Unavailable, "PLUS_REQUIRED", 402) }
            assertEquals(MutationResult.Done(StopStart.Open(AppRoute.Subscription)), stops.start(lesson))

            api.start = { throw ApiException(ApiError.Unavailable, "EXAM_CHOICE_REQUIRED", 409) }
            assertEquals(MutationResult.Done(StopStart.Open(AppRoute.MockChooser)), stops.start(lesson))

            api.start = { throw ApiException(ApiError.Unavailable) }
            assertEquals(ApiError.Unavailable, (stops.start(lesson) as MutationResult.Failed).error)
        }

    @Test
    fun aSkipShowsWhatComesNextAndHandsOverTheStoryOfTheBlockItEnded() =
        test { stops ->
            val story = """{"beats":[],"completionId":"$LEARN_GOAL","version":1}"""
            api.skip =
                {
                    FakeGoalStopApi.skipped(
                        goalNextJson("mock-next"),
                        ApiJson.parseToJsonElement(story) as kotlinx.serialization.json.JsonObject,
                    )
                }

            val skipped = (stops.skip(lesson) as MutationResult.Done).value
            assertEquals(LEARN_GOAL to GoalStopSkipInput(stopKey = lesson.key, timeZone = "UTC"), api.skips.single())
            assertEquals(studyNext("mock-next"), shownNext())

            val told: StudyCompletionStory = skipped.story!!
            val route = stops.tell(LEARN_GOAL, told) as AppRoute.Session
            assertEquals(told, stops.story(route.storyId!!))

            signedIn.session = AuthenticatedSession("bia", "token-b", "local-b")
            assertNull(stops.story(route.storyId!!))
        }

    @Test
    fun askingForWhatsNextShowsItBeingWritten() =
        test { stops ->
            stops.prepare(LEARN_GOAL)
            assertEquals(listOf(LEARN_GOAL), api.prepared)
            assertEquals(true, (shownNext() as? GoalNextView.Preparing)?.writing)
        }

    @Test
    fun everyStopOfABlockIsFreeToStartAndTheDaysReviewWaitsForItsLesson() {
        val open = shown.block.stops.filter { it.status != StopStatus.Done }
        assertEquals(true, open.all { it.canStart })
        assertEquals(false, shown.review!!.canStart)
        assertNotNull(studyNext("review-next").review?.takeIf { it.canStart })
    }
}
