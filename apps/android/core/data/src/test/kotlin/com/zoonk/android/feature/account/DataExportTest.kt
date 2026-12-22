package com.zoonk.android.feature.account

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.data.unknownValuesInside
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** The file holds everything Zoonk keeps about the learner, whatever this build knows of it. */
class DataExportTest {
    private val server = MockWebServer()

    @Before
    fun start() = server.startOnLoopback()

    @After
    fun stop() = server.close()

    @Test
    fun aValueNewerThanTheBuildIsSavedAsTheApiWroteIt() =
        runTest {
            val api = LiveAccountApi(ApiClients(server.url("/v1/"), apiHttpClient()))
            val ana = AuthenticatedSession("ana", "token-a", "local-a")

            for (data in unknownValuesInside("AccountDataExport").map { it.unknown } + unknownAnswer("MemoryExport.insights.kind")) {
                server.enqueue(
                    MockResponse
                        .Builder()
                        .addHeader("Content-Type", "application/json")
                        .body(data.toString())
                        .build(),
                )
                assertEquals(data, api.exportData(ana))
            }
        }
}
