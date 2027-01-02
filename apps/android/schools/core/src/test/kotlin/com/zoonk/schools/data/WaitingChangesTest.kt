package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import kotlin.time.Duration.Companion.days

private val GRACE = NewSession("grace", SessionKind.Account)
private val HENRY = NewSession("henry", SessionKind.Account)
private val MARA = NewSession("mara", SessionKind.School)

@Serializable
data class Marks(
    val away: List<String>,
    val theirs: List<String>? = null,
)

/** The school, which saves one key once and may be out of reach. */
private class School : WaitingKind<Marks>("marks", Marks.serializer(), refusedWords = 0) {
    val saved = mutableMapOf<String, Marks>()
    var refusal: ApiException? = null
    val refusals = mutableMapOf<String, ApiException>()
    var gate: CompletableDeferred<Unit>? = null
    var tries = 0

    override fun isReady(content: Marks) = content.theirs == null

    override suspend fun send(
        session: AuthenticatedSession,
        waiting: Waiting<Marks>,
    ): Sent<Marks> {
        tries++
        gate?.await()
        (refusal ?: refusals[waiting.place])?.let {
            if (it.reason != "changed") throw it
            return Sent.Asks(waiting.content.copy(theirs = listOf("Bo")))
        }
        saved[waiting.key] = waiting.content
        return Sent.Saved
    }
}

private val OFFLINE = ApiException(ApiError.Network)

@OptIn(ExperimentalCoroutinesApi::class)
class WaitingChangesTest {
    private val school = School()
    private val files = MemoryFiles()
    private val people = MemoryPeople()
    private val api =
        FakeSessionApi(
            mutableMapOf(
                "grace" to who("adult", "Grace", "a"),
                "henry" to who("adult", "Henry", "a"),
                "mara" to who("family", "Mara", "a"),
            ),
        )
    private var now = 0L

    private class Phone(
        val sessions: SchoolSessions,
        val waiting: WaitingChanges,
    ) {
        val places get() = waiting.listOwn().map { it.place }
    }

    /** Opens the app, on the same phone each time. */
    private fun app(use: suspend TestScope.(Phone) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val kept = KeptThings(files) { now }
            val sessions =
                SchoolSessions(
                    api,
                    people,
                    backgroundScope,
                    onChange = {},
                    onLeft = { backgroundScope.launch { kept.forgetCopiesOf(it.accountId) } },
                    now = { now },
                )
            val waiting = WaitingChanges(listOf(school), kept, sessions, backgroundScope, onWaiting = {}, now = { now })
            sessions.restore()
            waiting.load()
            use(Phone(sessions, waiting))
        }

    private fun Phone.take(
        place: String,
        vararg away: String,
    ) = waiting.put(school, sessions.current!!, place, label = place) { Marks(away.toList()) }

    @Test
    fun `a day with no signal is saved once after the phone restarts`() {
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("3A", "Ana")
            it.take("4B")
        }
        app {
            assertEquals(listOf("3A", "4B"), it.places)
            school.refusal = null
            it.waiting.sendAll()
            it.waiting.sendAll()
            assertEquals(listOf(Marks(listOf("Ana")), Marks(emptyList())), school.saved.values.toList())
        }
        assertEquals(emptySet<String>(), files.files.keys)
    }

    @Test
    fun `an answer to what was said before changes nothing of what's said now`() =
        app {
            it.sessions.open(GRACE)
            val gate = CompletableDeferred<Unit>().also { gate -> school.gate = gate }
            it.take("3A", "Ana")
            val first = it.waiting.listOwn().single()
            it.take("3A", "Ana", "Bo")
            assertNotEquals(
                first.key,
                it.waiting
                    .listOwn()
                    .single()
                    .key,
            )

            gate.complete(Unit)
            it.waiting.sendAll()
            assertEquals(Marks(listOf("Ana", "Bo")), school.saved.values.last())
            assertEquals(emptyList<String>(), it.places)
        }

    @Test
    fun `it's nobody's but whose it is, and waits for them however they left`() =
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("3A", "Ana")

            // The school ends their session, and another teacher signs in on the same phone.
            it.sessions.expire(it.sessions.current!!)
            it.sessions.open(HENRY)
            school.refusal = null
            it.waiting.sendAll()
            assertEquals(emptyList<String>() to 0, it.places to school.saved.size)

            it.sessions.open(GRACE)
            assertEquals(listOf("3A"), it.places)
            it.waiting.sendAll()
            assertEquals(1, school.saved.size)
        }

    @Test
    fun `a teacher who logged out with no signal finds it again after somebody else, and it's sent once`() {
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("6A", "Ana")
            it.sessions.signOut()
            it.sessions.open(HENRY)
            school.refusal = null
            it.waiting.sendAll()
            assertEquals(emptyList<String>() to 0, it.places to school.saved.size)
        }
        app {
            it.sessions.open(GRACE)
            assertEquals(listOf("6A"), it.places)
            it.waiting.sendAll()
            it.waiting.sendAll()
            assertEquals(listOf(Marks(listOf("Ana"))), school.saved.values.toList())
            assertEquals(emptySet<String>(), files.files.keys)
        }
    }

    @Test
    fun `two people on one phone each see only their own, and both are sent`() =
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("3A")
            val grace =
                it.sessions.state.value
                    .let { state -> (state as SchoolSessionState.SignedIn).person }
            it.sessions.open(MARA)
            assertEquals(emptyList<String>(), it.places)

            school.refusal = null
            it.waiting.sendAll()
            assertEquals(1, school.saved.size)
            it.sessions.switchTo(grace, "a")
            assertEquals(emptyList<String>(), it.places)
        }

    @Test
    fun `one the school turns down is said, and one it can't answer never holds the rest`() =
        app {
            it.sessions.open(GRACE)
            school.refusals["3A"] = ApiException(ApiError.Unavailable, status = 503)
            school.refusals["4B"] = ApiException(ApiError.NotFound, status = 404)
            it.take("3A")
            it.take("4B")
            it.take("5C")

            assertEquals(listOf("3A"), it.places)
            assertEquals(1, school.saved.size)
            val refused =
                it.waiting.refused
                    .first()
                    .single()
            assertEquals("4B", refused.label)
            it.waiting.acknowledge(refused)
            assertEquals(emptyList<RefusedChange>(), it.waiting.refused.first())
        }

    @Test
    fun `what the school turns down is said to whoever did it, and never to another person on the same phone`() =
        app {
            it.sessions.open(GRACE)
            val grace =
                it.sessions.state.value
                    .let { state -> (state as SchoolSessionState.SignedIn).person }
            school.refusal = OFFLINE
            it.take("6A")
            it.sessions.open(MARA)
            school.refusal = ApiException(ApiError.NotFound, status = 404)
            it.waiting.sendAll()
            assertEquals(emptyList<RefusedChange>(), it.waiting.refused.first())

            it.sessions.switchTo(grace, "a")
            assertEquals(
                listOf("6A"),
                it.waiting.refused
                    .first()
                    .map { one -> one.label },
            )
        }

    @Test
    fun `what the school turned down with the app closed is said at the next opening, and once`() {
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("6A")
        }
        app {
            // The phone sends it by itself, and nobody is looking.
            school.refusal = ApiException(ApiError.NotFound, status = 404)
            it.waiting.sendAll()
        }
        app {
            val refused =
                it.waiting.refused
                    .first()
                    .single()
            assertEquals("6A", refused.label)
            it.waiting.acknowledge(refused)
        }
        app { assertEquals(emptyList<RefusedChange>(), it.waiting.refused.first()) }
        assertEquals(emptySet<String>(), files.files.keys)
    }

    @Test
    fun `with the line down only one is tried`() =
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("3A")
            it.take("4B")
            school.tries = 0
            it.waiting.sendAll()
            assertEquals(1, school.tries)
        }

    @Test
    fun `one that asks its person something stays until they say it`() =
        app {
            it.sessions.open(GRACE)
            school.refusals["3A"] =
                ApiException(
                    ApiError.Unavailable,
                    status = 409,
                    details = JsonObject(mapOf("reason" to JsonPrimitive("changed"))),
                )
            it.take("3A", "Ana")
            it.waiting.sendAll()
            assertEquals(1, school.tries)

            school.refusals.clear()
            it.waiting.put(school, it.sessions.current!!, "3A", "3A") { before ->
                Marks(before!!.content.away + before.content.theirs!!)
            }
            assertEquals(Marks(listOf("Ana", "Bo")), school.saved.values.single())
        }

    @Test
    fun `after two days the phone keeps nothing`() {
        app {
            it.sessions.open(GRACE)
            school.refusal = OFFLINE
            it.take("3A")
        }
        now = 2.days.inWholeMilliseconds
        app { assertEquals(emptyList<String>(), it.places) }
        assertEquals(emptySet<String>(), files.files.keys)
    }
}
