package com.zoonk.schools.enter

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.WaysIn
import com.zoonk.schools.data.who
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

/** Only a card is used here, held until the test lets it through. */
private class HeldCards : WaysIn {
    val sent = mutableListOf<String>()
    var gate = CompletableDeferred(Unit)

    override suspend fun card(
        link: String,
        isShared: Boolean?,
    ): NewSession {
        sent += link
        gate.await()
        return NewSession(link, SessionKind.School)
    }

    override suspend fun emailCode(email: String) = error("Not asked")

    override suspend fun account(
        email: String,
        code: String,
    ): NewSession = error("Not asked")

    override suspend fun findClass(code: String): FindClassOutput = error("Not asked")

    override suspend fun number(
        classCode: String,
        number: Long,
        given: String,
        isShared: Boolean?,
    ): NewSession = error("Not asked")

    override suspend fun familyCode(link: String): String = error("Not asked")

    override suspend fun family(
        link: String,
        code: String,
        session: AuthenticatedSession?,
        joinsAccount: Boolean,
    ): NewSession? = error("Not asked")

    override suspend fun secondStepCode(session: AuthenticatedSession): String = error("Not asked")

    override suspend fun proveSecondStep(
        session: AuthenticatedSession,
        code: String,
    ) = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class EnterViewModelTest {
    private val cards = HeldCards()
    private val api =
        FakeSessionApi(mutableMapOf("ava" to who("student", "Ava", "a"), "mara" to who("family", "Mara", "a")))

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private suspend fun TestScope.sessions() =
        SchoolSessions(api, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}, onSignedOut = {}).apply { restore() }

    private fun enter(sessions: SchoolSessions) = EnterViewModel(cards, sessions, SchoolLink.Card("ava"), SavedStateHandle())

    @Test
    fun `a card's address never takes a phone from whoever is on it`() =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = sessions()
            sessions.open(NewSession("mara", SessionKind.School))
            val model = enter(sessions)

            assertEquals(listOf("Mara"), model.peopleHere)
            assertEquals(emptyList<String>(), cards.sent)
            assertEquals("mara", sessions.current?.bearerToken)

            model.endEveryone()
            assertEquals("ava", sessions.current?.bearerToken)
        }

    @Test
    fun `a child who went back before the answer isn't signed in for the next one`() =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = sessions()
            cards.gate = CompletableDeferred()
            val model = enter(sessions)
            model.go(model.studentStart)
            cards.gate.complete(Unit)

            assertNull(sessions.current)
            assertFalse(model.isIn)
            assertFalse(model.isBusy)
        }

    @Test
    fun `a session nobody waited for is given back`() =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = sessions()
            api.gate = CompletableDeferred()
            val model = enter(sessions)
            model.go(model.studentStart)

            assertNull(sessions.current)
            assertEquals(listOf("ava"), api.left)
        }
}
