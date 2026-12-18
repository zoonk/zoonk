package com.zoonk.android.data

import com.zoonk.api.models.Generation
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.SerializationException
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.IOException
import kotlin.time.Duration.Companion.seconds

@OptIn(ExperimentalCoroutinesApi::class)
class ShownFailuresTest {
    private val sent = mutableListOf<ShownFailureReport>()

    @Before
    fun record() {
        ShownFailures.reporter = { sent += it }
        ShownFailures.screen = "plan"
    }

    @After
    fun stopRecording() {
        ShownFailures.reporter = null
        ShownFailures.screen = "today"
    }

    private val ana = AuthenticatedSession("ana", "token-a", "local-a")

    private fun TestScope.cache() = AppCache(FakeSession(ana), CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)))

    @Test
    fun aWriteTheApiRefusedUnexpectedlyIsReportedOnceAsTheScreenShowsIt() =
        runTest {
            cache().mutate { throw ApiException(ApiError.Unavailable, "VALIDATION_ERROR", 400) }

            assertEquals(listOf(ShownFailureReport("a change that didn't save", "plan", 400, "VALIDATION_ERROR")), sent)
        }

    @Test
    fun anAnswerThisAppCouldNotReadIsReportedAsWhatTheLearnerSaw() =
        runTest {
            cache().mutate(shows = ShownFailure.AnswersNotSent) {
                throw SerializationException("Expected a number, but had 'Ana' instead at path: $.score")
            }

            assertEquals(
                listOf(
                    ShownFailureReport(
                        "answers that didn't go through",
                        "plan",
                        cause = "SerializationException",
                        reason = "at path: $.score",
                    ),
                ),
                sent,
            )
        }

    @Test
    fun anAnswerMissingAFieldTheAppRequiresNamesTheRequestTheFieldAndNoneOfTheAnswer() =
        runTest {
            MockWebServer().use { server ->
                server.startOnLoopback()
                server.enqueue(
                    MockResponse
                        .Builder()
                        .addHeader("Content-Type", "application/json")
                        .body("""{"summary":{"name":"Ana's private note"}}""")
                        .build(),
                )
                val api = ApiClients(server.url("/v1/"), apiHttpClient())

                cache().mutate { perform { api.clients(it).account.getCurrentUserSummary(timeZone = "UTC") } }

                val report = sent.single()
                assertEquals("GET /v1/me/summary", report.operation)
                assertEquals("MissingFieldException", report.cause)
                assertTrue(report.reason, report.reason.orEmpty().contains("are required for type"))
                assertTrue(report.reason, "Ana" !in report.reason.orEmpty())
            }
        }

    @Test
    fun expectedFailuresSendNothing() =
        runTest {
            val cache = cache()
            cache.mutate { throw IOException("offline") }
            cache.mutate { throw ApiException(ApiError.NotFound, status = 404) }
            cache.mutate { throw ApiException(ApiError.Unavailable, "USAGE_LIMIT_REACHED", 403) }
            cache.mutate(explained = { it.code == "CONFLICT" }) { throw ApiException(ApiError.Unavailable, "CONFLICT", 409) }
            cache.mutate(shows = null) { throw ApiException(ApiError.Unavailable, status = 500) }
            cache.mutate { throw ApiException(ApiError.Unauthorized, status = 401) }

            assertEquals(emptyList<ShownFailureReport>(), sent)
        }

    @Test
    fun aReadThatLeavesAShownScreenEmptyIsReportedButNotOneOfflineOrUnshown() =
        runTest {
            val dispatcher = UnconfinedTestDispatcher(testScheduler)
            val cache = AppCache(FakeSession(ana), CoroutineScope(SupervisorJob() + dispatcher))
            var failure: Exception = IOException("offline")
            val read = cache.resource<String>(Audience.SignedIn) { throw failure }
            val shown = backgroundScope.launch(dispatcher) { read.shown.collect {} }
            advanceUntilIdle()
            assertEquals(emptyList<ShownFailureReport>(), sent)

            failure = ApiException(ApiError.Unavailable, status = 422)
            read.refresh()
            shown.cancel()
            read.refresh()

            assertEquals(listOf(ShownFailureReport("content that didn't load", "plan", 422)), sent)
        }

    @Test
    fun aRunThatFailedIsReportedButALostConnectionOrACancelledRunIsNot() =
        runTest {
            val scope = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
            val source =
                object : GenerationSource {
                    override fun events(id: String): Flow<GenerationEvent> =
                        when (id) {
                            "failed" -> flow { emit(GenerationEvent(status = "error", step = "workflowError")) }
                            "cancelled" -> flow {}
                            else -> flow { throw ApiException(ApiError.Network) }
                        }

                    override suspend fun status(id: String) = Generation.Status.CANCELLED
                }

            listOf("lost", "cancelled", "failed").forEach { id ->
                GenerationFollower(GenerationKind.Understanding, scope, source).follow(id)
                runCurrent()
            }
            GenerationFollower(GenerationKind.Understanding, scope, source, readGenerationId = { null }).follow(null)
            advanceTimeBy(46.seconds)

            assertEquals(
                listOf(
                    ShownFailureReport("something being prepared that failed", "plan"),
                    ShownFailureReport("something being prepared that never started", "plan"),
                ),
                sent,
            )
        }
}
