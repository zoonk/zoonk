package com.zoonk.android.feature.livecall

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import java.util.UUID
import java.util.concurrent.TimeUnit

class LiveConversationCallsTest {
    private val server = MockWebServer()
    private val conversation = UUID.fromString("00000000-0000-4000-8000-0000000000c1")
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val bia = AuthenticatedSession("bia", "token-b", "local-b")
    private val session = FakeSession(ana)

    @Before
    fun start() = server.startOnLoopback()

    @After
    fun stop() = server.close()

    @Test
    fun aReservationThatComesBackAfterAnotherSignInIsEndedUnderItsOwnLearner() =
        runBlocking {
            server.dispatcher =
                object : Dispatcher() {
                    override fun dispatch(request: RecordedRequest): MockResponse {
                        if (request.url.encodedPath.endsWith("/calls")) {
                            session.session = bia
                            return MockResponse
                                .Builder()
                                .code(201)
                                .body(SETUP)
                                .build()
                        }
                        return MockResponse.Builder().code(204).build()
                    }
                }
            val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined))
            val calls = LiveConversationCalls(conversation, ApiClients(server.url("/v1/"), apiHttpClient()), cache)

            assertEquals(CallReservation.Failed, calls.connect())

            server.takeRequest(1, TimeUnit.SECONDS)
            val end = server.takeRequest(1, TimeUnit.SECONDS)
            assertEquals("/v1/language-conversations/$conversation/calls/$CONNECTION/end", end?.url?.encodedPath)
            assertEquals("Bearer token-a", end?.headers?.get("Authorization"))
        }

    @Test
    fun theOfferCarriesTheCallSoFarOnlyWhenThereIsOne() =
        runBlocking {
            server.dispatcher =
                object : Dispatcher() {
                    override fun dispatch(request: RecordedRequest) =
                        MockResponse
                            .Builder()
                            .code(201)
                            .body("""{"protocol":"gpt-live","sdp":"answer"}""")
                            .build()
                }
            val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined))
            val calls = LiveConversationCalls(conversation, ApiClients(server.url("/v1/"), apiHttpClient()), cache)

            calls.redeem(CONNECTION, "offer", listOf(LanguageConversationTurn(Speaker.CHARACTER, "¿Qué desea?")))
            calls.redeem(CONNECTION, "offer", emptyList())

            val continued = server.takeRequest(1, TimeUnit.SECONDS)?.body?.utf8()
            assertEquals(
                """{"sdp":"offer","turns":[{"speaker":"character","text":"¿Qué desea?"}]}""",
                continued,
            )
            assertEquals("""{"sdp":"offer"}""", server.takeRequest(1, TimeUnit.SECONDS)?.body?.utf8())
        }

    @Test
    fun refusalsReadAsMainReadsThem() {
        fun refused(
            code: String,
            details: String? = null,
        ) = CallReservation.refused(
            code,
            details?.let(Json::parseToJsonElement),
            receivedAt = java.time.Instant.parse("2026-11-15T12:00:00Z"),
        )

        assertEquals(CallReservation.CallsPaused, refused("CALLS_PAUSED"))
        assertEquals(CallReservation.CallInProgress, refused("CALL_IN_PROGRESS"))
        assertEquals(CallReservation.PreviousConnectionClosing, refused("PREVIOUS_CONNECTION_CLOSING"))
        assertEquals(CallReservation.PlusRequired, refused("PLUS_REQUIRED"))
        assertEquals(CallReservation.Ended, refused("CONVERSATION_ENDED"))
        assertEquals(
            CallReservation.Limited(
                Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, java.time.Instant.parse("2026-12-20T12:00:00Z")),
            ),
            refused("CONVERSATION_LIMIT_REACHED", """{"availableAt":"2026-12-20T12:00:00.000Z","period":"rolling30Days","tier":"free"}"""),
        )
        assertEquals(
            CallReservation.Limited(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days)),
            refused("CONVERSATION_LIMIT_REACHED", """{"availableAt":"2026-11-15T11:59:59.000Z","period":"rolling30Days","tier":"free"}"""),
        )
        assertEquals(CallReservation.Failed, refused("CONVERSATION_LIMIT_REACHED", """{"period":"week","tier":"free"}"""))
        assertEquals(CallReservation.Ended, refused("CONNECTION_LIMIT_REACHED", """{"period":"conversation"}"""))
        assertEquals(
            CallReservation.Limited(Limit.Reached(LimitTier.Plus, LimitPeriod.Day)),
            refused("CONNECTION_LIMIT_REACHED", """{"period":"day"}"""),
        )
        assertEquals(CallReservation.Limited(Limit.Reached(LimitTier.Guest, LimitPeriod.Total)), refused("SIGN_UP_REQUIRED"))
        assertEquals(CallReservation.Failed, refused("SOMETHING_ELSE"))
    }

    private companion object {
        val SETUP = ApiJson.encodeToString(setup())
    }
}
