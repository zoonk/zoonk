package com.zoonk.android.feature.profile

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.android.data.value
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class SayingsStoreTest {
    @Test
    fun editingAndRemovingAGoalRequestKeepsTheSentenceForEveryGoal() =
        runTest {
            val goal = UUID.randomUUID()
            val request = UUID.randomUUID()
            val global = UUID.randomUUID()
            val created = "2026-10-28T12:00:00Z"
            val buddy = """{"id":"$request","text":"Use tables","goalId":"$goal","source":"buddy","createdAt":"$created"}"""
            val setting = """{"id":"$global","text":"Short answers","goalId":null,"source":"settings","createdAt":"$created"}"""
            MockWebServer().use { server ->
                server.startOnLoopback()
                val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
                val store = SayingsStore(ApiClients(server.url("/v1/"), apiHttpClient()), AppCache(session, backgroundScope))

                fun reply(body: String) {
                    server.enqueue(
                        MockResponse
                            .Builder()
                            .addHeader("Content-Type", "application/json")
                            .body(body)
                            .build(),
                    )
                }
                reply("""{"sayings":[$buddy]}""")
                store.sayings.load()
                assertEquals("/v1/me/how-you-learn", server.takeRequest().url.encodedPath)
                reply("""{"saying":$setting}""")
                assertTrue(store.save(null, "Short answers") is MutationResult.Done)
                val added = server.takeRequest()
                assertEquals("POST", added.method)
                val body = Json.parseToJsonElement(added.body!!.utf8()).jsonObject
                assertTrue(body["goalId"] == null || body["goalId"].toString() == "null")

                reply("""{"saying":${buddy.replace("Use tables", "Use charts")}}""")
                assertTrue(store.save(request, "Use charts") is MutationResult.Done)
                val edited = server.takeRequest()
                assertEquals("PATCH", edited.method)
                assertEquals("/v1/me/sayings/$request", edited.url.encodedPath)
                assertEquals(Json.parseToJsonElement("""{"text":"Use charts"}"""), Json.parseToJsonElement(edited.body!!.utf8()))
                val saved = requireNotNull(store.sayings.state.value.value).sayings.single { it.goalId == goal }
                assertEquals("Use charts", saved.text)

                server.enqueue(MockResponse.Builder().code(204).build())
                assertTrue(store.remove(request) is MutationResult.Done)
                val deleted = server.takeRequest()
                assertEquals("DELETE", deleted.method)
                assertEquals(edited.url, deleted.url)
                assertEquals(global, requireNotNull(store.sayings.state.value.value).sayings.single().id)
            }
        }
}
