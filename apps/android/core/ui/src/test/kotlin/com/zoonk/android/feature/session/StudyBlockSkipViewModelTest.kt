package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockSkipInput
import com.zoonk.api.models.StudyBlockSkipResult
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class StudyBlockSkipViewModelTest {
    @After
    fun resetMain() = Dispatchers.resetMain()

    @Test
    fun aFailedSkipShowsOnItsVisitAndClearsOnTheNextRequest() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val ask = HeldBlockSkip(backgroundScope)
            ask.submit()
            runCurrent()
            val request = ask.requests.single()
            assertEquals(true, request.skipped)

            ask.fail()
            advanceUntilIdle()
            assertEquals(Unit, ask.model.failed.value)
            assertNull(ask.model.completed.value)
            assertFalse(ask.model.busy)

            ask.submit()
            assertNull(ask.model.failed.value)
            advanceUntilIdle()
            assertEquals(listOf(request, request), ask.requests)
        }

    @Test
    fun aFailedPutBackSaysNothingOnALaterVisit() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val ask = HeldBlockSkip(backgroundScope, putBack = true)
            ask.submit()
            runCurrent()
            assertEquals(false, ask.requests.single().skipped)

            ask.model.visit.end()
            ask.fail()
            advanceUntilIdle()

            assertNull(ask.model.failed.value)
            assertFalse(ask.model.busy)
        }

    @Test
    fun aFailureFromAnObsoleteSessionSaysNothing() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val ask = HeldBlockSkip(backgroundScope)
            ask.submit()
            runCurrent()

            ask.sessions.session = AuthenticatedSession("another", "token", "other")
            ask.fail()
            advanceUntilIdle()

            assertNull(ask.model.failed.value)
            assertFalse(ask.model.busy)
        }

    @Test
    fun stopForTodaySavesTheTaskFirstAndOpensTheStoppedDaysSummary() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val order = mutableListOf<String>()
            val summary = AppRoute.Session(sessionId = SESSION.toString(), stopped = true)
            val model = stopping(backgroundScope, order, saved = true, answer = MutationResult.Done(summary))

            model.stop(SESSION)
            advanceUntilIdle()

            assertEquals(listOf("save", "stop"), order)
            assertEquals(summary, model.stopped.value)
            assertFalse(model.busy)
        }

    @Test
    fun stopForTodayLeavesTheDayAloneWhenTheTaskDidntSave() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val order = mutableListOf<String>()
            val model = stopping(backgroundScope, order, saved = false, answer = MutationResult.Done(AppRoute.Today))

            model.stop(SESSION)
            advanceUntilIdle()

            assertEquals(listOf("save"), order)
            assertNull(model.stopped.value)
        }

    @Test
    fun aStopThatFailsSaysSoOnItsVisit() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            val model = stopping(backgroundScope, mutableListOf(), saved = true, answer = MutationResult.Failed(ApiError.Network))

            model.stop(SESSION)
            advanceUntilIdle()

            assertEquals(Unit, model.failed.value)
            assertNull(model.stopped.value)
        }

    private fun stopping(
        scope: CoroutineScope,
        order: MutableList<String>,
        saved: Boolean,
        answer: MutationResult<AppRoute>,
    ): StudyBlockSkipViewModel {
        val sessions = FakeSession(AuthenticatedSession("ana", "token", "local"))
        val cache = AppCache(sessions, scope)
        return StudyBlockSkipViewModel(
            sessions,
            StudySessionStore(FakeStudyApi(), cache) { "UTC" },
            cache.resource(Audience.SignedIn) { error("A stop does not read Today") },
            EventTracker { error("A stop reports nothing") },
            prepare = {
                order += "save"
                saved
            },
            steps =
                object : SessionSteps {
                    override suspend fun continueSession(sessionId: UUID) = error("A stop does not continue")

                    override suspend fun stop(sessionId: UUID): MutationResult<AppRoute> {
                        order += "stop"
                        return answer
                    }
                },
        )
    }

    private companion object {
        val SESSION: UUID = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d91")
    }
}

internal class HeldBlockSkip(
    scope: CoroutineScope,
    putBack: Boolean = false,
) {
    val sessions = FakeSession(AuthenticatedSession("ana", "token", "local"))
    val requests = mutableListOf<StudyBlockSkipInput>()
    private val held = CompletableDeferred<Unit>()
    private val revision = UUID.fromString("5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d90")
    private val block =
        if (putBack) {
            step(0, status = StudyBlock.Status.SKIPPED).copy(skip = StudyBlock.Skip.PUT_BACK, skipRevision = revision)
        } else {
            step(0).copy(skip = StudyBlock.Skip.OFFER, skipRevision = revision)
        }
    private val day = day(steps = listOf(block))
    private val cache = AppCache(sessions, scope)
    private val api =
        object : StudyApi by FakeStudyApi() {
            override suspend fun setBlockSkipped(
                session: AuthenticatedSession,
                goalId: UUID,
                body: StudyBlockSkipInput,
            ): StudyBlockSkipResult {
                requests += body
                held.await()
                throw ApiException(ApiError.Network)
            }
        }

    val model =
        StudyBlockSkipViewModel(
            sessions,
            StudySessionStore(api, cache) { "UTC" },
            cache.resource(Audience.SignedIn) { error("A failed skip does not refresh Today") },
            EventTracker { error("A failed skip does not report success") },
        )

    fun submit() = model.change(GOAL, day, block, BlockSkipSurface.Today)

    fun fail() {
        held.complete(Unit)
    }
}
