package com.zoonk.android.feature.brands

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FUTURE_VALUE
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AcademyCoursePlanInput
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestInput
import com.zoonk.api.models.Generation
import com.zoonk.api.models.OpeningPlanInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import java.util.UUID

private const val REQUEST = "00000000-0000-4000-8000-0000000000d1"

@OptIn(ExperimentalCoroutinesApi::class)
class AskViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @Before
    fun useTestMain() = Dispatchers.setMain(dispatcher)

    @After
    fun resetMain() = Dispatchers.resetMain()

    @Test
    fun aReadingThatStoppedCanBeReadAgainAndShowsItsAnswer() =
        runTest(dispatcher) {
            val api = OneRequestApi()
            val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token", "local")), CoroutineScope(SupervisorJob() + dispatcher))
            val store = BrandRequestsStore(api, cache) { null }
            val ask = AskViewModel(REQUEST, store, OneStops(stopped = "run-1"), SavedStateHandle())
            store.requests[REQUEST].load()
            val shown = {
                checkNotNull(
                    store.requests[REQUEST]
                        .state.value.value,
                )
            }

            ask.follow(shown())
            advanceUntilIdle()
            assertEquals(BrandRequest.Status.FAILED, ask.status(shown(), ask.run.value))

            ask.readAgain()
            advanceUntilIdle()
            assertEquals(BrandRequest.Status.HELPS, ask.status(shown(), ask.run.value))
        }

    @Test
    fun anAnswerThisBuildDoesNotKnowEndsTheWaitWithoutReadingAsOneThatFailed() =
        runTest(dispatcher) {
            val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token", "local")), CoroutineScope(SupervisorJob() + dispatcher))
            val store = BrandRequestsStore(OneRequestApi(answer = FUTURE_VALUE), cache) { null }
            val ask = AskViewModel(REQUEST, store, OneStops(stopped = "run-1"), SavedStateHandle())
            store.requests[REQUEST].load()

            ask.readAgain()
            advanceUntilIdle()

            val shown =
                checkNotNull(
                    store.requests[REQUEST]
                        .state.value.value,
                )
            assertEquals(BrandRequest.Status.UNKNOWN_DEFAULT_OPEN_API, ask.status(shown, ask.run.value))
        }
}

/** The run named [stopped] fails; any other finishes. */
private class OneStops(
    private val stopped: String,
) : GenerationSource {
    override fun events(id: String) =
        flowOf(
            if (id ==
                stopped
            ) {
                GenerationEvent(status = "error", step = "readGoal")
            } else {
                GenerationEvent(status = "completed", step = "understandingReady")
            },
        )

    override suspend fun status(id: String) = if (id == stopped) Generation.Status.FAILED else Generation.Status.COMPLETED
}

/** A request read by `run-1`, and once it's read again by `run-2`, which answers it with the status [answer]. */
private class OneRequestApi(
    private val answer: String = "helps",
) : BrandRequestsApi {
    private var restarted = false

    override suspend fun read(
        session: AuthenticatedSession,
        id: String,
    ) = if (restarted) request(answer, "run-2") else request("reading", "run-1")

    override suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ): BrandRequest {
        restarted = true
        return request("reading", "run-2")
    }

    override suspend fun send(
        session: AuthenticatedSession,
        brandSlug: String,
        input: BrandRequestInput,
    ): BrandRequest = error("Not asked for here")

    override suspend fun start(
        session: AuthenticatedSession,
        id: String,
        agreed: Boolean,
    ): Unit = error("Not asked for here")

    override suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    ): Unit = error("Not asked for here")

    override suspend fun startCourse(
        session: AuthenticatedSession,
        brandSlug: String,
        courseId: UUID,
        input: AcademyCoursePlanInput,
    ): Unit = error("Not asked for here")

    private fun request(
        status: String,
        run: String,
    ): BrandRequest =
        ApiJson.decodeFromString(
            """{"answer":null,"company":{"color":null,"logo":null,"name":"Halden Bikes","slug":"halden-bikes"},"fileLine":null,"files":[],
            "generationId":"$run","goalId":null,"id":"$REQUEST","language":"en","need":null,"products":[],"status":"$status","words":"stop my chain slipping"}""",
        )
}
