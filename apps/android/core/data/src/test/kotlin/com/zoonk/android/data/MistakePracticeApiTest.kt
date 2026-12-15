package com.zoonk.android.data

import com.zoonk.android.feature.maps.UnreachableBaseMaps
import com.zoonk.android.feature.mistakes.LiveMistakesApi
import com.zoonk.android.feature.mistakes.PracticeKey
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.concurrent.TimeUnit

class MistakePracticeApiTest {
    @Test
    fun practiceOptsIntoEveryOriginalQuestionFormatOnTheWire() =
        runTest {
            MockWebServer().use { server ->
                server.startOnLoopback()
                server.enqueue(
                    MockResponse
                        .Builder()
                        .addHeader("Content-Type", "application/json")
                        .body(
                            """{"progress":[],"roundId":"7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","practice":[],"trueFalseLabels":"trueFalse"}""",
                        ).build(),
                )
                val api = LiveMistakesApi(ApiClients(server.url("/v1/"), apiHttpClient()), UnreachableBaseMaps)
                api.practice(AuthenticatedSession("ana", "token", "local"), PracticeKey(null, null), "UTC")
                val request = requireNotNull(server.takeRequest(5, TimeUnit.SECONDS))
                assertEquals("true", request.url.queryParameter("includeAllFormats"))
            }
        }
}
