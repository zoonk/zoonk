package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private val DAY =
    ApiJson.decodeFromString<OpenMyDayOutput>(
        """{"catchUp":null,"due":[],"goal":null,"isInClass":true,"languages":["en"],"next":[],"replies":[],"tests":[],
            "today":"2026-03-02","top":null}""",
    )

private class OwnDays : TodayApi {
    var isOffline = false

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput {
        if (isOffline) throw ApiException(ApiError.Network)
        return DAY
    }

    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput = error("Not asked")

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> = error("Not asked")

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> = error("Not asked")

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class KeptOwnDayTest {
    private val files = MemoryFiles()
    private val people = MemoryPeople()
    private val api = OwnDays()

    /** Opens the app, on the same phone each time. */
    private fun app(use: suspend TestScope.(SchoolSessions, TodayStore, KeptOwnDay) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            lateinit var cache: AppCache
            val kept = KeptThings(files)
            val students = mutableMapOf("ana" to who("student", "Ana", "a"), "ben" to who("student", "Ben", "a"))
            val sessions =
                SchoolSessions(
                    FakeSessionApi(students),
                    people,
                    backgroundScope,
                    onChange = { cache.followSession() },
                    onLeft = {},
                    onSignedOut = { backgroundScope.launch { kept.forgetAllOf(it.accountId) } },
                )
            cache = AppCache(sessions, backgroundScope)
            val today = TodayStore(api, cache)
            val own = KeptOwnDay(kept, sessions, today)
            backgroundScope.launch { own.follow() }
            sessions.restore()
            own.restore()
            use(sessions, today, own)
        }

    @Test
    fun `a day opens with no signal after the app was closed, and never for the next child`() {
        app { sessions, today, _ ->
            sessions.open(NewSession("ana", SessionKind.School))
            today.student.load()
            assertEquals(DAY, today.student.state.value.value)
        }
        api.isOffline = true
        app { sessions, today, own ->
            assertEquals(DAY, today.student.state.value.value)

            sessions.open(NewSession("ben", SessionKind.School))
            own.restore()
            assertNull(today.student.state.value.value)
        }
    }
}
