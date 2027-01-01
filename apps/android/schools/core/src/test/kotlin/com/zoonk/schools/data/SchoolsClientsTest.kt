package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.startOnLoopback
import com.zoonk.api.ApiJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import java.util.UUID

/** What the door reads and answers, over the wire: a child's token in the wrong header is nobody's. */
class SchoolsClientsTest {
    private val server = MockWebServer()
    private lateinit var api: SchoolsClients

    @Before
    fun start() {
        server.startOnLoopback()
        api = SchoolsClients(server.url("/v1/"), apiHttpClient())
    }

    @After
    fun stop() = server.close()

    private fun answer(
        code: Int,
        body: String,
    ) = server.enqueue(
        MockResponse
            .Builder()
            .code(code)
            .addHeader("Content-Type", "application/json")
            .body(body)
            .build(),
    )

    @Test
    fun `an account and a school's session each go in their own header, and never both`() =
        runBlocking {
            for ((kind, account, school) in listOf(
                Triple(SessionKind.Account, "Bearer token", null),
                Triple(SessionKind.School, null, "token"),
            )) {
                answer(200, """{"data":[]}""")
                LiveTodayApi(api).children(AuthenticatedSession("", "token", kind.name, kind))
                val sent = server.takeRequest()
                assertEquals(account, sent.headers["Authorization"])
                assertEquals(school, sent.headers["x-zoonk-school-session"])
                assertEquals("/v1/schools/listChildren" to "{}", sent.url.encodedPath to sent.body?.utf8())
            }
        }

    @Test
    fun `a message's link goes alone, whoever has the app, and says when it's over`() =
        runBlocking {
            val scope = CoroutineScope(Dispatchers.Unconfined)
            val linked = LinkedMessage("held", LiveFamilyMessagesApi(api), scope)
            answer(200, """{"data":{"stopped":true}}""")
            assertEquals(true, linked.stop(true, UUID.randomUUID()))
            val stopped = server.takeRequest()
            assertEquals("held", stopped.headers["x-zoonk-message-link"])
            assertNull(stopped.headers["Authorization"])
            assertNull(stopped.headers["x-zoonk-school-session"])
            assertEquals(false, linked.hasEnded)

            answer(409, """{"error":{"code":"REFUSED","details":{"reason":"linkEnded"},"message":"No"}}""")
            linked.message.load()
            assertEquals(true, linked.hasEnded)
            assertEquals(false, "held" in linked.current.toString())
        }

    @Test
    fun `words no link of ours has open nothing, and the app stays`() =
        runBlocking {
            for (made in listOf("ação", "a b\nx-zoonk-school-session: c", "a".repeat(5000))) {
                answer(404, """{"error":{"code":"NOT_FOUND","message":"No"}}""")
                val linked = LinkedMessage(made, LiveFamilyMessagesApi(api), CoroutineScope(Dispatchers.Unconfined))
                linked.message.load()
                assertEquals(LoadState.Failed(ApiError.NotFound), linked.message.state.value)
                assertEquals("", server.takeRequest().headers["x-zoonk-message-link"])
            }
        }

    @Test
    fun `a school's own names are read from its day`() =
        runBlocking {
            answer(
                200,
                """{"data":[{"classDays":[],"fullName":"Ava Moss","className":"6A","coming":[{"day":"2026-12-25","kind":"closed","lessonId":null,"name":{"en":"Christmas","pt":"Natal"},
                "opensOn":null,"picture":null,"title":null}],"id":"p","initials":"AM","languages":["en"],"name":"Ava","nextClassDay":"2026-12-28","saidAway":[],
                "schoolId":"s",
                "today":{"at":"2026-12-24T11:04:00.000Z","day":"2026-12-24","isOver":false,"state":"here"}}]}""",
            )
            val child = LiveTodayApi(api).children(AuthenticatedSession("", "token", "a", SessionKind.School)).single()
            assertEquals(
                "Natal",
                child.coming
                    .single()
                    .name
                    ?.get("pt"),
            )
        }

    @Test
    fun `what the office was left to decide isn't read as an answer`() {
        answer(202, """{"held":true}""")
        val held = assertThrows(ApiException::class.java) { runBlocking { LiveWaysIn(api).familyCode(FamilyProof.Link("link")) } }
        assertEquals(true, held.isHeld)
    }

    @Test
    fun `a refusal says its one word`() {
        answer(409, """{"error":{"code":"REFUSED","details":{"reason":"askDevice"},"message":"No"}}""")
        val refused = assertThrows(ApiException::class.java) { runBlocking { LiveWaysIn(api).card("link", isShared = null) } }
        assertEquals("askDevice", refused.reason)

        answer(429, """{"error":{"code":"TOO_MANY_TRIES","message":"No"}}""")
        val stopped = assertThrows(ApiException::class.java) { runBlocking { LiveWaysIn(api).familyCode(FamilyProof.Link("link")) } }
        assertNull(stopped.reason)
        assertEquals(true, stopped.isTooManyTries)
    }

    @Test
    fun `each box a student wrote in goes with its question's id, in one request that's the same however often it's sent`() {
        val (key, id) = "11111111-1111-4111-8111-111111111111" to "22222222-2222-4222-8222-222222222222"
        val input = """{"answers":[],"assignmentId":"$id","at":"2026-12-24T11:04:00Z","by":"$id","enrollmentId":"$id","sheet":7}"""
        val sheet = SheetOnPhone(ApiJson.decodeFromString(input), pictures = mapOf("first" to "AQI=", "second" to "AwQ="))
        answer(200, """{"data":{"isNew":true}}""")
        runBlocking {
            SheetKind(api, onSaved = {
            }).send(AuthenticatedSession("", "token", "a", SessionKind.Account), Waiting(key, "sheet", "", "a", "6A", 0, sheet))
        }
        val sent = server.takeRequest()
        val parts =
            sent.body
                ?.utf8()
                .orEmpty()
                .lines()
                .filter { it.startsWith("Content-Disposition") }
        assertEquals("/v1/schools/sendTestSheet" to key, sent.url.encodedPath to sent.headers["Idempotency-Key"])
        assertEquals(
            listOf("name=\"file\"; filename=\"first\"", "name=\"file\"; filename=\"second\"", "name=\"input\""),
            parts.map { it.substringAfter("form-data; ").trim() },
        )
    }
}
