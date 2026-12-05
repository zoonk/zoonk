package com.zoonk.android.feature.pronunciation

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.feature.audio.VoiceRecording
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.concurrent.TimeUnit

class PronunciationApiTest {
    private val server = MockWebServer()
    private lateinit var api: LivePronunciationApi
    private val ana = AuthenticatedSession("ana", "token-a", "local-a")
    private val reviewId = "00000000-0000-4000-8000-000000000001"
    private val id = "00000000-0000-4000-8000-000000000047"

    @Before
    fun start() {
        server.startOnLoopback()
        api = LivePronunciationApi(ApiClients(server.url("/v1/"), apiHttpClient()))
    }

    @After
    fun stop() = server.close()

    @Test
    fun aTakeSendsHowLongTheMicrophoneTookToStart() =
        runTest {
            val body = sent(VoiceRecording(byteArrayOf(1), 800, micStartupMs = 900))

            assertTrue(body, body.contains("name=\"micStartupMs\"") && body.contains("\r\n\r\n900\r\n"))
        }

    @Test
    fun aTakeSendsItsAttemptId() =
        runTest {
            val take = VoiceRecording(byteArrayOf(1), 800)
            val body = sent(take)

            assertTrue(body, body.contains("name=\"attemptId\"") && body.contains("\r\n\r\n${take.attemptId}\r\n"))
        }

    @Test
    fun aTakeGradedAsHeardSendsNoStartup() =
        runTest {
            assertFalse(sent(VoiceRecording(byteArrayOf(1), 800)).contains("micStartupMs"))
        }

    private suspend fun sent(recording: VoiceRecording): String {
        server.enqueue(MockResponse.Builder().code(500).build())
        val _ = runCatching { api.answer(ana, reviewId, id, id, recording, "UTC") }
        val request = server.takeRequest(5, TimeUnit.SECONDS)!!
        assertEquals("/v1/pronunciation-reviews/$reviewId/answers", request.url.encodedPath)
        return request.body!!.utf8()
    }
}
