package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayRead
import com.zoonk.android.feature.today.TodayStore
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
    private lateinit var today: TodayStore
    private val shown = onSet("mid-set-review-later")
    private val lesson = shown.next!!.let { shown.ref(TODAY_GOAL, it) }

    private fun test(body: suspend TestScope.(GoalStopStore) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val cache = AppCache(signedIn, backgroundScope)
            today = TodayStore(FakeTodayApi(listOf(todayResponse("mid-set"))), cache, backgroundScope, { "UTC" })
            today.today.refresh()
            body(GoalStopStore(api, cache, today) { "UTC" })
        }

    private fun shownNext() = (today.today.state.value.value as TodayRead.Day).next

    @Test
    fun aStartNamesTheSetTheScreenReadAndOpensItsScreen() =
        test { stops ->
            val result = stops.start(lesson)

            assertEquals(TODAY_GOAL to GoalStopStartInput(shown.set.id, lesson.key, "UTC"), api.starts.single())
            val route = AppRoute.QuestionBlock(SESSION.toString(), FakeGoalStopApi.BLOCK.toString())
            assertEquals(MutationResult.Done(StopStart.Open(route)), result)
        }

    @Test
    fun aStopThatsGoneShowsWhatCameBackOnTodayAtOnce() =
        test { stops ->
            api.start = { FakeGoalStopApi.startChanged(goalNextJson("review-next")) }

            assertEquals(MutationResult.Done(StopStart.Changed(onSet("review-next"))), stops.start(lesson))
            assertEquals(onSet("review-next"), shownNext())
        }

    @Test
    fun aStopStillWrittenWaitsOnUpNextWithItsRun() =
        test { stops ->
            api.start = {
                throw StopWritingAnswer(GoalStopWriting("run-1", GoalStopWriting.Kind.QUESTIONS, GoalStopWriting.Status.PREPARING))
            }
            val waiting = AppRoute.Session(TODAY_GOAL.toString(), lesson.key, writing = "questions", generationId = "run-1")
            assertEquals(MutationResult.Done(StopStart.Open(waiting)), stops.start(lesson))

            stops.start(lesson, afterWriting = true)
            assertEquals(listOf(null, true), api.starts.map { it.second.afterWriting })
        }

    @Test
    fun aRefusedLessonOpensUpNextWithWhyUntilAStartGoesThrough() =
        test { stops ->
            val start = api.start
            api.start = { throw ApiException(ApiError.Unavailable, "LESSON_SET_ASIDE", 409) }
            val held = AppRoute.Session(TODAY_GOAL.toString(), lesson.key)
            assertEquals(MutationResult.Done(StopStart.Open(held)), stops.start(lesson))
            assertEquals(LessonWriting.SetAside, stops.refusal(TODAY_GOAL, lesson.key))

            api.start = start
            stops.start(lesson)
            assertNull(stops.refusal(TODAY_GOAL, lesson.key))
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
    fun aSkipShowsWhatComesNextAndHandsOverTheStoryOfTheSetItEnded() =
        test { stops ->
            val story = """{"beats":[],"completionId":"${shown.set.id}","version":1}"""
            api.skip =
                {
                    FakeGoalStopApi.skipped(
                        goalNextJson("mock-next"),
                        ApiJson.parseToJsonElement(story) as kotlinx.serialization.json.JsonObject,
                    )
                }

            val skipped = (stops.skip(lesson) as MutationResult.Done).value
            assertEquals(TODAY_GOAL to GoalStopSkipInput(shown.set.id, lesson.key, "UTC"), api.skips.single())
            assertEquals(onSet("mock-next"), shownNext())

            val told: StudyCompletionStory = skipped.story!!
            val route = stops.tell(TODAY_GOAL, told) as AppRoute.Session
            assertEquals(told, stops.story(route.storyId!!))

            signedIn.session = AuthenticatedSession("bia", "token-b", "local-b")
            assertNull(stops.story(route.storyId!!))
        }

    @Test
    fun askingForWhatsNextShowsItBeingWritten() =
        test { stops ->
            stops.prepare(TODAY_GOAL)
            assertEquals(listOf(TODAY_GOAL), api.prepared)
            assertEquals(GoalNextView.Preparing(writing = true), shownNext())
        }

    @Test
    fun aClosingStopOpensOnceItsLessonsAreOver() {
        val practice = { next: GoalNextView.OnSet -> next.set.stops.last() }
        assertEquals(false, shown.canStart(practice(shown)))
        assertEquals(false, shown.canStart(shown.review!!))

        val over =
            shown.copy(
                set =
                    shown.set.copy(
                        stops =
                            shown.set.stops.map {
                                if (it.kind ==
                                    StopKind.Lesson
                                ) {
                                    it.copy(status = StopStatus.Skipped)
                                } else {
                                    it
                                }
                            },
                    ),
            )
        assertEquals(true, over.canStart(practice(over)))
        assertNotNull(onSet("review-next").let { next -> next.review?.takeIf(next::canStart) })
    }
}
