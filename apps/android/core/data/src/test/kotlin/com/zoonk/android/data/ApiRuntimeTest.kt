package com.zoonk.android.data

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.Request
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import java.util.Locale
import kotlin.coroutines.cancellation.CancellationException

class ApiRuntimeTest {
    private val server = MockWebServer()
    private lateinit var api: ApiClients
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val bia = AuthenticatedSession("bia", "token-b", "local-b")

    @Before
    fun start() {
        server.startOnLoopback()
        api = ApiClients(server.url("/v1/"), apiHttpClient())
    }

    @After
    fun stop() {
        server.close()
    }

    @Test
    fun appleExchangeSendsTheWebClientRawNonceAndOnlyTheStartingGuestBearer() =
        runTest {
            val request =
                com.zoonk.api.models.AppleSessionRequest(
                    authorizationCode = "code",
                    idToken = "id-token",
                    nonce = "raw-nonce",
                    client = com.zoonk.api.models.AppleSessionRequest.Client.WEB,
                )
            for (guest in listOf(ana, null)) {
                server.enqueue(json("""{"token":"new-token"}"""))
                assertEquals("new-token", LiveSessionApi(api, integrity = null).apple(request, guest))
                val sent = server.takeRequest()
                assertEquals("POST", sent.method)
                assertEquals("/v1/sessions/apple", sent.url.encodedPath)
                assertEquals(guest?.let { "Bearer ${it.bearerToken}" }, sent.headers["Authorization"])
                val body =
                    com.zoonk.api.ApiJson
                        .decodeFromString<com.zoonk.api.models.AppleSessionRequest>(sent.body!!.utf8())
                assertEquals(request, body)
            }
        }

    @Test
    fun eachRequestCarriesTheTokenOfTheSessionItWasMadeFor() =
        runTest {
            repeat(3) { server.enqueue(MockResponse.Builder().code(204).build()) }
            perform { api.clients(ana).sessions.deleteCurrentSession() }
            perform { api.clients(bia).sessions.deleteCurrentSession() }
            perform { api.clients(null).sessions.deleteCurrentSession() }
            assertEquals("Bearer token-a", server.takeRequest().headers["Authorization"])
            assertEquals("Bearer token-b", server.takeRequest().headers["Authorization"])
            assertNull(server.takeRequest().headers["Authorization"])
        }

    @Test
    fun onlyAPreLaunchRobotTellsTheApiItIsOne() =
        runTest {
            val robot = ApiClients(server.url("/v1/"), apiHttpClient(automatedTest = true))
            repeat(2) { server.enqueue(MockResponse.Builder().code(204).build()) }
            perform { robot.clients(ana).sessions.deleteCurrentSession() }
            perform { api.clients(ana).sessions.deleteCurrentSession() }
            assertEquals("firebase-test-lab", server.takeRequest().headers["Zoonk-Automated-Test"])
            assertNull(server.takeRequest().headers["Zoonk-Automated-Test"])
        }

    @Test
    fun everyV1RequestNamesTheBuildAndEveryAnswerSaysWhetherItIsTooOld() =
        runTest {
            val told = mutableListOf<Boolean>()
            val named = ApiClients(server.url("/v1/"), named("android/2.14.0", told))
            // Whatever its status, and an answer the app can't read too.
            server.enqueue(tooOld(401))
            server.enqueue(tooOld(500, body = "<html>"))
            server.enqueue(MockResponse.Builder().code(204).build())
            repeat(3) { val _ = runCatching { perform { named.clients(ana).sessions.deleteCurrentSession() } } }

            repeat(3) { assertEquals("android/2.14.0", server.takeRequest().headers["Zoonk-Client"]) }
            assertEquals(listOf(true, true, false), told)
        }

    @Test
    fun storageNeitherLearnsTheBuildNorAnswersForTheApi() {
        val told = mutableListOf<Boolean>()
        val http = named("android/2.14.0", told)
        server.enqueue(tooOld(302, "Location" to "/storage/picture.png"))
        server.enqueue(MockResponse.Builder().body("picture").build())

        http.newCall(Request.Builder().url(server.url("/v1/files/picture")).build()).execute().close()

        assertEquals("android/2.14.0", server.takeRequest().headers["Zoonk-Client"])
        assertNull(server.takeRequest().headers["Zoonk-Client"])
        assertEquals(listOf(true), told)
    }

    @Test
    fun aDebugBuildDoesNotNameItself() {
        server.enqueue(MockResponse.Builder().code(204).build())

        named(client = null, mutableListOf()).newCall(Request.Builder().url(server.url("/v1/me")).build()).execute().close()

        assertNull(server.takeRequest().headers["Zoonk-Client"])
    }

    private fun named(
        client: String?,
        told: MutableList<Boolean>,
    ) = apiHttpClient { addNetworkInterceptor(ClientVersion(server.url("/v1/"), client, told::add)) }

    private fun tooOld(
        code: Int,
        vararg headers: Pair<String, String>,
        body: String = "",
    ) = MockResponse
        .Builder()
        .code(code)
        .addHeader("Zoonk-Update", "required")
        .apply { headers.forEach { (name, value) -> addHeader(name, value) } }
        .body(body)
        .build()

    @Test
    fun requestsAskForTheLanguageTheAppShows() =
        runTest {
            val device = Locale.getDefault()
            try {
                // The API would answer Catalan in Spanish, while the app shows English.
                for ((locale, shown) in listOf("pt-BR" to "pt-BR", "ca-ES" to "en-ES", "pt" to "pt")) {
                    Locale.setDefault(Locale.forLanguageTag(locale))
                    server.enqueue(MockResponse.Builder().code(204).build())
                    perform { api.clients(null).sessions.deleteCurrentSession() }
                    assertEquals(shown, server.takeRequest().headers["Accept-Language"])
                }
            } finally {
                Locale.setDefault(device)
            }
        }

    @Test
    fun failuresMapToWhatScreensRecoverFrom() =
        runTest {
            server.enqueue(MockResponse.Builder().code(401).build())
            server.enqueue(MockResponse.Builder().code(404).build())
            server.enqueue(
                MockResponse
                    .Builder()
                    .code(429)
                    .body("""{"error":{"code":"SLOW_DOWN","message":"Slow down","details":{"retryAfterSeconds":30}}}""")
                    .build(),
            )
            server.enqueue(json("""{"profile":"not an object"}"""))
            val update = buildJsonObject { put("soundsEnabled", true) }

            suspend fun fail() =
                runCatching { perform { api.clients(ana).account.updateCurrentUserLearningProfile(update) } }
                    .exceptionOrNull() as ApiException

            assertEquals(ApiError.Unauthorized, fail().error)
            assertEquals(ApiError.NotFound, fail().error)
            val limited = fail()
            assertEquals(ApiError.Unavailable, limited.error)
            assertEquals("SLOW_DOWN", limited.code)
            assertEquals(429, limited.status)
            assertEquals(
                "30",
                limited.details
                    ?.jsonObject
                    ?.get("retryAfterSeconds")
                    ?.jsonPrimitive
                    ?.content,
            )
            assertEquals(ApiError.Unavailable, fail().error)

            server.close()
            assertEquals(ApiError.Network, fail().error)
        }

    @Test
    fun cancellationIsNeverAFailure() {
        assertThrows(CancellationException::class.java) {
            kotlinx.coroutines.runBlocking { perform<Unit> { throw CancellationException("left the screen") } }
        }
    }

    private fun json(body: String) =
        MockResponse
            .Builder()
            .addHeader("Content-Type", "application/json")
            .body(body)
            .build()
}
