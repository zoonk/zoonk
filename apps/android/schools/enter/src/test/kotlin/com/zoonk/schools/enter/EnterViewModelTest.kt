package com.zoonk.schools.enter

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.StudentAnswer
import com.zoonk.schools.data.StudentEmail
import com.zoonk.schools.data.StudentsSchool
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
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** A card is held until the test lets it through, and a family's code asked for is written down. */
private class HeldCards : WaysIn {
    val sent = mutableListOf<String>()
    val asked = mutableListOf<FamilyProof>()
    var gate = CompletableDeferred(Unit)

    /** Each family's code that was tried: the code, whose account it went with, and whether the children join it. */
    val families = mutableListOf<Triple<String, String?, Boolean>>()
    val refusals = ArrayDeque<JsonElement>()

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

    /** Each student's code that was tried, with what it went along with. */
    val students = mutableListOf<String>()
    val studentCodes = mutableListOf<StudentEmail>()
    var schools = emptyList<StudentsSchool>()

    override suspend fun studentCode(email: StudentEmail) {
        studentCodes += email
    }

    override suspend fun student(
        email: StudentEmail,
        code: String,
        isShared: Boolean?,
        schoolId: String?,
    ): StudentAnswer {
        students += "$code $schoolId $isShared"
        refusals.removeFirstOrNull()?.let { throw ApiException(ApiError.Unavailable, "REFUSED", 409, it) }
        if (schoolId == null && schools.isNotEmpty()) return StudentAnswer.PickSchool(schools)
        if (isShared == null) throw ApiException(ApiError.Unavailable, "REFUSED", 409, refusal("askDevice", ""))
        return StudentAnswer.In(NewSession("ava", SessionKind.School))
    }

    override suspend fun takesPhones() = false

    override suspend fun familyCode(proof: FamilyProof): String? {
        asked += proof
        return null
    }

    override suspend fun family(
        proof: FamilyProof,
        code: String,
        session: AuthenticatedSession?,
        joinsAccount: Boolean,
    ): NewSession? {
        families += Triple(code, session?.bearerToken, joinsAccount)
        if (session != null) throw ApiException(ApiError.Unavailable, "REFUSED", 409, refusals.removeFirst())
        return NewSession("mara", SessionKind.School)
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class EnterViewModelTest {
    private val cards = HeldCards()
    private val api =
        FakeSessionApi(
            mutableMapOf(
                "ava" to who("student", "Ava", "a"),
                "mara" to who("family", "Mara", "a"),
                "grace" to who("adult", "Grace", "a"),
            ),
        )

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private suspend fun TestScope.sessions() =
        SchoolSessions(api, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }

    private fun enter(sessions: SchoolSessions) = EnterViewModel(cards, sessions, EnterStep.Card("ava"), SavedStateHandle())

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

    @Test
    fun `a family's new code opens the page the first one was for, and another address starts again`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = EnterViewModel(cards, sessions(), start = null, SavedStateHandle())
            model.address.setTextAndPlaceCursorAtEnd(" rosa@example.com ")
            model.sendCodeToAddress()
            model.sendFamilyCode()

            val first = cards.asked.first()
            assertEquals("rosa@example.com", (first as FamilyProof.Address).address)
            assertEquals(listOf(first, first), cards.asked)
            assertEquals(EnterStep.Family(first, sentTo = "rosa@example.com"), model.step)

            model.go(model.backTo!!)
            assertEquals(EnterStep.FamilyAddress, model.step)
            model.sendCodeToAddress()
            assertNotEquals(first, cards.asked.last())
        }

    @Test
    fun `a student's one code goes with the school they pick and then with whose device it is`() =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = sessions()
            val model = EnterViewModel(cards, sessions, EnterStep.StudentAddress, SavedStateHandle())
            cards.schools = listOf(StudentsSchool("one", "One", null, null), StudentsSchool("two", "Two", null, null))
            model.studentEmail.setTextAndPlaceCursorAtEnd(" ava@uni.example ")
            model.sendStudentCode()
            model.checkStudentCode("246810")
            model.pickSchool("two")
            assertEquals(EnterStep.Device, model.step)

            model.sayDevice(isShared = false)
            assertEquals(listOf("246810 null null", "246810 two null", "246810 two false"), cards.students)
            assertEquals("ava", sessions.current?.bearerToken)
        }

    @Test
    fun `a student's code that ended while they were asked is sent again to the same email`() =
        runTest(UnconfinedTestDispatcher()) {
            val model = EnterViewModel(cards, sessions(), EnterStep.StudentAddress, SavedStateHandle())
            model.studentEmail.setTextAndPlaceCursorAtEnd("ava@uni.example")
            model.sendStudentCode()
            model.checkStudentCode("246810")
            cards.refusals += refusal("gone", "")
            model.sayDevice(isShared = false)

            assertEquals(EnterStep.StudentCode(cards.studentCodes.single()), model.step)
            assertEquals(EnterProblem.Gone, model.problem)
            model.sendStudentCodeAgain()
            assertEquals(1, cards.studentCodes.toSet().size)
            assertNull(model.problem)
        }

    @Test
    fun `an account the school has as somebody else leaves before the same code opens the family's page`() =
        runTest(UnconfinedTestDispatcher()) {
            val sessions = SchoolSessions(api, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("grace", SessionKind.Account))
            val model = EnterViewModel(cards, sessions, EnterStep.Family(FamilyProof.Link("link"), sentTo = "m•••"), SavedStateHandle())
            cards.refusals += refusal("adultSignedIn", "Grace")
            cards.refusals += refusal("otherPerson", "Grace Lin")

            model.checkFamilyCode("246810")
            assertEquals("Grace" to false, model.accountHere?.let { it.name to it.isOther })
            model.joinAccount()
            assertEquals("Grace Lin" to true, model.accountHere?.let { it.name to it.isOther })
            assertEquals("grace", sessions.current?.bearerToken)

            model.openWithoutAccount()
            assertEquals(
                listOf(Triple("246810", "grace", false), Triple("246810", "grace", true), Triple("246810", null, false)),
                cards.families,
            )
            assertEquals("mara", sessions.current?.bearerToken)
            assertEquals(listOf("grace"), api.left)
            assertTrue(model.isIn)
        }
}

private fun refusal(
    reason: String,
    name: String,
) = JsonObject(mapOf("reason" to JsonPrimitive(reason), "name" to JsonPrimitive(name)))
