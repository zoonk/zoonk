package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class StopSkipViewModelTest {
    @After
    fun resetMain() = Dispatchers.resetMain()

    private fun test(body: suspend TestScope.(HeldStopSkip) -> Unit) =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            body(HeldStopSkip(backgroundScope))
        }

    @Test
    fun aFailedSkipShowsOnItsVisitAndClearsOnTheNextRequest() =
        test { ask ->
            ask.submit()
            ask.fail()
            advanceUntilIdle()
            assertEquals(Unit, ask.model.failed.value)
            assertNull(ask.model.skipped.value)
            assertFalse(ask.model.busy)

            ask.submit()
            assertNull(ask.model.failed.value)
        }

    @Test
    fun aFailureAfterTheLearnerLeftOrSignedOutSaysNothing() =
        test { ask ->
            ask.submit()
            runCurrent()
            ask.model.visit.end()
            ask.fail()
            advanceUntilIdle()
            assertNull(ask.model.failed.value)

            ask.held = CompletableDeferred<Unit>().also { ask.api.gate = it }
            ask.submit()
            runCurrent()
            ask.sessions.session = AuthenticatedSession("another", "token", "other")
            ask.fail()
            advanceUntilIdle()
            assertNull(ask.model.failed.value)
            assertFalse(ask.model.busy)
        }

    @Test
    fun aTaskThatDidntSaveSkipsNothing() =
        test { ask ->
            val model = StopSkipViewModel(ask.stops, EventTracker {}, prepare = { false })
            model.skip(HeldStopSkip.STOP, StopKind.Lesson, StopSkipSurface.Task)
            advanceUntilIdle()
            assertEquals(0, ask.api.skips.size)
            assertFalse(model.busy)
        }

    @Test
    fun aSkipThatEndsTheSetLeadsToItsStoryAndAnyOtherToWhatsNext() =
        test { ask ->
            ask.held.complete(Unit)
            ask.submit()
            advanceUntilIdle()
            assertEquals(SkippedStop(onSet("review-next"), story = null), ask.model.skipped.value)

            val stories = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.completionStories").orEmpty()).readText()).jsonObject
            val story =
                stories
                    .getValue("set-done")
                    .jsonObject
                    .getValue("story")
                    .jsonObject
            ask.api.skip = { FakeGoalStopApi.skipped(goalNextJson("mock-next"), story) }
            ask.model.visit.end()
            ask.submit()
            advanceUntilIdle()

            val route =
                ask.model.skipped.value
                    ?.story as AppRoute.Session
            val told = ApiJson.decodeFromJsonElement<StudyBlockCompletion>(stories.getValue("set-done")).story
            assertEquals(told, route.storyId?.let(ask.stops::story))
        }
}

/** A skip whose answer waits for the test. */
internal class HeldStopSkip(
    scope: CoroutineScope,
) {
    val sessions = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
    var held = CompletableDeferred<Unit>()
    val api = FakeGoalStopApi().apply { gate = held }
    private val cache = AppCache(sessions, scope)
    val stops = GoalStopStore(api, cache, TodayStore(FakeTodayApi(emptyList()), cache, scope, { "UTC" })) { "UTC" }
    val model = StopSkipViewModel(stops, EventTracker {})

    fun submit() = model.skip(STOP, StopKind.Lesson, StopSkipSurface.Today)

    fun fail() {
        api.skip = { throw ApiException(ApiError.Network) }
        held.complete(Unit)
    }

    companion object {
        val STOP = StopRef(TODAY_GOAL, UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5002"), "practice")
    }
}
