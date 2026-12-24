package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.SeeRollOutput
import com.zoonk.schools.api.models.TakeAttendanceInput
import com.zoonk.schools.api.models.TakeAttendanceInputSeen
import com.zoonk.schools.api.models.TakeAttendanceOutput
import com.zoonk.schools.api.models.TakeAttendanceOutputUnseenInner
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

private const val CLASS = "00000000-0000-4000-8000-00000000000a"
private const val TEACHER = "00000000-0000-4000-8000-00000000000b"
private const val ANA = "00000000-0000-4000-8000-000000000001"
private const val BO = "00000000-0000-4000-8000-000000000002"
private const val CY = "00000000-0000-4000-8000-000000000003"

private fun roll(
    revision: Int,
    vararg away: String,
): SeeRollOutput =
    ApiJson.decodeFromString(
        """{"canChange":true,"classId":"$CLASS","className":"3A","codes":[],"day":"2026-12-24","every":"day","hasCards":false,"isOpen":true,
        "languages":["en"],"revision":$revision,"schoolId":"s","seenBy":"$TEACHER","slot":{"classSubjectId":null,"isTaken":${revision > 0},
        "slot":1,"starts":null,"subjectName":null},"slots":[],"takenBy":"Dana Cole","today":"2026-12-24","yearStarts":"2026-08-01",
        "students":[${listOf("Ana" to ANA, "Bo" to BO).joinToString { (name, id) ->
            """{"alerts":[],"code":${if (id in away) "\"away\"" else null},"enrollmentId":"$id","found":null,"number":1,"personId":"p$name",
            "told":null,"name":{"full":"$name","initials":"A","kept":"$name","short":"$name"}}"""
        }}]}""",
    )

private class FakeAttendance : AttendanceApi {
    val sent = mutableListOf<Pair<String, TakeAttendanceInput>>()
    var refusal: ApiException? = null
    var unseen = emptyList<TakeAttendanceOutputUnseenInner>()

    override suspend fun roll(
        session: AuthenticatedSession,
        place: RollPlace,
    ) = roll(revision = 0)

    override suspend fun take(
        session: AuthenticatedSession,
        key: String,
        input: TakeAttendanceInput,
    ): TakeAttendanceOutput {
        sent += key to input
        refusal?.let { throw it }
        return TakeAttendanceOutput(here = 1, isRinging = false, marks = input.marks, of = 2, revision = 1, unseen = unseen)
    }
}

internal object NoDay : TodayApi {
    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput = error("Not asked")

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput = error("Not asked")

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> = error("Not asked")

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> = error("Not asked")

    override suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    ) = error("Not asked for")

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class AttendanceStoreTest {
    private val api = FakeAttendance()

    private class Phone(
        val store: AttendanceStore,
        val waiting: WaitingChanges,
    ) {
        @Suppress("UNCHECKED_CAST")
        val onPhone get() = waiting.listOwn().singleOrNull() as Waiting<RollOnPhone>?

        fun take(
            drawn: SeeRollOutput,
            vararg away: String,
        ) = store.take(
            drawn,
            TakeAttendanceInputSeen(drawn.marks, drawn.revision, drawn.students.map { UUID.fromString(it.enrollmentId) }),
            away.associateWith { "away" },
            here = 1,
        )
    }

    private fun signedIn(use: suspend TestScope.(Phone) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            lateinit var store: AttendanceStore
            val sessions =
                SchoolSessions(
                    FakeSessionApi(mutableMapOf("grace" to who("adult", "Grace", "a"))),
                    MemoryPeople(),
                    backgroundScope,
                    onChange = {},
                    onLeft = {},
                    onSignedOut = {},
                )
            val cache = AppCache(sessions, backgroundScope)
            val kind = RollKind(api) { input, saved -> store.settle(input, saved) }
            val waiting = WaitingChanges(listOf(kind), KeptThings(MemoryFiles()), sessions, backgroundScope, onWaiting = {})
            store = AttendanceStore(api, cache, TodayStore(NoDay, cache), waiting, kind, keptRolls = { emptyList() })
            sessions.restore()
            waiting.load()
            sessions.open(NewSession("grace", SessionKind.Account))
            use(Phone(store, waiting))
        }

    @Test
    fun `one said again after a lost answer names the one before it`() =
        signedIn {
            api.refusal = ApiException(ApiError.Network)
            it.take(roll(0), ANA)
            val first = it.onPhone!!.key
            it.take(roll(0), ANA, BO)
            api.refusal = null
            it.waiting.sendAll()

            val (_, input) = api.sent.last()
            assertEquals(listOf(first), input.earlier?.map(UUID::toString))
            assertEquals(listOf(ANA, BO), input.marks.map { mark -> mark.enrollmentId.toString() })
            assertNull(it.onPhone)
        }

    @Test
    fun `a colleague's word on the same student waits for the teacher to choose`() =
        signedIn {
            val now = ApiJson.encodeToJsonElement(SeeRollOutput.serializer(), roll(3, BO))
            val details = JsonObject(mapOf("now" to now, "reason" to JsonPrimitive("changed")))
            api.refusal = ApiException(ApiError.Unavailable, "REFUSED", 409, details)
            it.take(roll(0), ANA)
            val asked = it.onPhone!!
            assertEquals("Dana Cole" to 3L, asked.content.theirs?.takenBy to asked.content.theirs?.revision)
            it.waiting.sendAll()
            assertEquals(1, api.sent.size)

            api.refusal = null
            it.store.answer(asked, mapOf(ANA to "away", BO to "away"))
            val (key, input) = api.sent.last()
            assertEquals(false, key == asked.key)
            assertEquals(3L to listOf(BO), input.seen.revision to input.seen.marks.map { mark -> mark.enrollmentId.toString() })
            assertNull(it.onPhone)
        }

    @Test
    fun `who joined the class meanwhile is asked about by name`() =
        signedIn {
            api.unseen = listOf(TakeAttendanceOutputUnseenInner(CY, "Cy"))
            it.take(roll(0), ANA)
            val asked = it.onPhone!!
            assertEquals(listOf("Cy"), asked.content.unseen.map { one -> one.name })

            api.unseen = emptyList()
            it.store.answer(asked, mapOf(ANA to "away", CY to "away"))
            val (_, input) = api.sent.last()
            assertEquals(listOf(ANA, BO, CY), input.seen.students.map(UUID::toString))
            assertEquals(1L, input.seen.revision)
            assertNull(it.onPhone)
        }
}
