package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionKind
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

private val AVA = NewSession("ava", SessionKind.School, endsAtMillis = 1_000, sharedByClass = "K7M2QP")
private val BEN = NewSession("ben", SessionKind.School, endsAtMillis = 1_000, sharedByClass = "K7M2QP")
private val GRACE = NewSession("grace", SessionKind.Account)
private val MARA = NewSession("mara", SessionKind.School)
private val MARA_THERE = NewSession("mara-there", SessionKind.School)

@OptIn(ExperimentalCoroutinesApi::class)
class SchoolSessionsTest {
    private val file = MemoryPeople()
    private val api =
        FakeSessionApi(
            mutableMapOf(
                "ava" to who("student", "Ava", "a"),
                "ben" to who("student", "Ben", "a"),
                "grace" to who("adult", "Grace", "a", "b"),
                "mara" to who("family", "Mara", "a"),
                "mara-there" to who("family", "Mara", "c"),
            ),
        )
    private val left = mutableListOf<String>()
    private var now = 0L

    private fun TestScope.sessions(): SchoolSessions {
        lateinit var cache: AppCache
        lateinit var sessions: SchoolSessions
        sessions =
            SchoolSessions(
                api,
                file,
                backgroundScope,
                onChange = { cache.followSession() },
                onLeft = { left += it.bearerToken },
                now = { now },
            )
        cache = AppCache(sessions, backgroundScope)
        this@SchoolSessionsTest.cache = cache
        return sessions
    }

    private lateinit var cache: AppCache

    private fun test(block: suspend TestScope.(SchoolSessions) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = sessions()
            sessions.restore()
            block(sessions)
        }

    private val SchoolSessions.person get() = (state.value as? SchoolSessionState.SignedIn)?.person?.who?.name

    @Test
    fun `the next child on a phone finds nothing of the first`() =
        test { sessions ->
            sessions.open(AVA)
            val day = cache.resource(Audience.SignedIn) { "the day of ${it?.bearerToken}" }
            day.load()

            sessions.signOut()
            assertEquals(SchoolSessionState.SignedOut(listOf("K7M2QP")), sessions.state.value)
            assertEquals(LoadState.Idle, day.state.value)
            assertEquals(emptyList<PersonHere>(), file.kept.people)

            sessions.open(BEN)
            day.load()
            assertEquals(LoadState.Loaded("the day of ben"), day.state.value)
            assertEquals(listOf("ava"), left)
        }

    @Test
    fun `a child ends every other session on the phone`() =
        test { sessions ->
            sessions.open(GRACE)
            sessions.open(MARA)
            sessions.open(AVA)

            assertEquals("Ava", sessions.person)
            assertEquals(listOf("grace", "mara"), left)
            assertEquals("the school hears each one ended", listOf("grace", "mara"), api.left)
            assertEquals(listOf("ava"), file.kept.people.map { it.session.bearerToken })
        }

    @Test
    fun `a phone holds a family at two schools and goes from one to the other`() =
        test { sessions ->
            sessions.open(MARA)
            val here = file.kept.people.single()
            sessions.open(MARA_THERE)
            assertEquals("c", file.kept.school?.id)

            sessions.switchTo(here, "a")
            assertEquals("mara", sessions.current?.bearerToken)
            assertEquals(emptyList<String>(), left)

            // The one that ends gives way to the one that's left.
            api.end("mara")
            sessions.askAgain()
            assertEquals("mara-there", sessions.current?.bearerToken)
        }

    @Test
    fun `the school ending a session closes the app at the next return, and a lost signal doesn't`() =
        test { sessions ->
            sessions.open(GRACE)

            api.isOffline = true
            sessions.askAgain()
            assertEquals("Grace", sessions.person)

            api.isOffline = false
            api.end("grace")
            sessions.askAgain()
            assertEquals(SchoolSessionState.SignedOut(emptyList()), sessions.state.value)
            assertEquals(emptyList<PersonHere>(), file.kept.people)
        }

    @Test
    fun `a child's last minute passes while the phone is off`() {
        test { it.open(AVA) }
        now = 1_000
        test { assertNull(it.person) }
    }

    @Test
    fun `a tablet whose clock is ahead keeps the child who just came in`() {
        now = 5_000
        test { sessions ->
            sessions.open(AVA)
            sessions.askAgain()
            assertEquals("Ava", sessions.person)
        }
    }

    @Test
    fun `whoever was here opens with no signal`() {
        test { it.open(GRACE) }
        api.isOffline = true
        test { assertEquals("Grace", it.person) }
    }

    @Test
    fun `someone who left offline is gone from the phone`() =
        test { sessions ->
            sessions.open(AVA)
            api.isOffline = true
            sessions.signOut()

            assertNull(sessions.current)
            assertEquals(emptyList<PersonHere>(), file.kept.people)
        }

    @Test
    fun `someone who left a phone with no room to write it down isn't there at the next opening`() {
        test { sessions ->
            sessions.open(AVA)
            file.isFull = true
            sessions.signOut()
        }
        api.isOffline = true
        test { assertNull(it.person) }
    }

    @Test
    fun `whoever is in a file that couldn't be read isn't there after somebody else came in`() {
        test { it.open(GRACE) }
        file.isUnreadable = true
        test { sessions ->
            file.isFull = true
            sessions.open(AVA)
        }
        file.isUnreadable = false
        test { assertNull(it.person) }
    }

    @Test
    fun `a phone with no room keeps who was there when nobody left`() {
        test { sessions ->
            sessions.open(MARA)
            file.isFull = true
            sessions.open(MARA_THERE)
        }
        test { assertEquals("mara", it.current?.bearerToken) }
    }

    @Test
    fun `an answer about someone who left meanwhile doesn't bring them back`() =
        test { sessions ->
            sessions.open(GRACE)
            val gate = CompletableDeferred<Unit>().also { api.gate = it }
            sessions.askAgain()
            sessions.signOut()
            gate.complete(Unit)

            assertNull(sessions.current)
            assertEquals(emptyList<PersonHere>(), file.kept.people)
        }

    @Test
    fun `a way in the school refuses leaves whoever was here`() =
        test { sessions ->
            sessions.open(GRACE)
            assertThrows(ApiException::class.java) {
                kotlinx.coroutines.runBlocking { sessions.open(NewSession("nobody", SessionKind.School)) }
            }
            assertEquals("Grace", sessions.person)
        }

    @Test
    fun `logging out everywhere ends nothing here until the school hears it`() =
        test { sessions ->
            sessions.open(GRACE)
            val session = sessions.current!!
            api.isOffline = true
            assertThrows(ApiException::class.java) { kotlinx.coroutines.runBlocking { sessions.signOutEverywhere(session) } }
            assertEquals("Grace", sessions.person)

            api.isOffline = false
            sessions.signOutEverywhere(session)
            assertNull(sessions.current)
            assertEquals(emptyList<PersonHere>(), file.kept.people)
        }
}
