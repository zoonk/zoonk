package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.SeeTalkOutput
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
        """{"day":{"catchUp":null,"due":[],"isInClass":true,"next":[],"replies":[],"speaking":[],"tests":[],"top":null},
            "events":[],"goal":null,"languages":["en"],"today":"2026-03-02"}""",
    )

private val TALK =
    ApiJson.decodeFromString<SeeTalkOutput>(
        """{"asked":{"coming":null,"comingId":null,"known":["Rita"],"knownIds":["r"]},
            "helpers":[{"personId":"r","initials":"RA","name":"Rita Alvarez","place":null,"shortName":"Rita"}],"isAnybodyThere":true,"helper":{"initials":"RA","name":"Rita Alvarez","place":null,
            "shortName":"Rita"},"lines":[{"allDay":true,"name":"188","phone":"188"}]}""",
    )

private class OwnDays : TodayApi by NoDay {
    var isOffline = false

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput {
        if (isOffline) throw ApiException(ApiError.Network)
        return DAY
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class KeptOwnDayTest {
    private val files = MemoryFiles()
    private val people = MemoryPeople()
    private val api = OwnDays()

    /** Opens the app, on the same phone each time. */
    private fun app(use: suspend TestScope.(SchoolSessions, TodayStore, Resource<SeeTalkOutput>, KeptOwnDay) -> Unit) =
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
                    onLeft = { backgroundScope.launch { kept.forgetCopiesOf(it.accountId) } },
                )
            cache = AppCache(sessions, backgroundScope)
            val today = TodayStore(api, cache)
            val talk = cache.resource(Audience.SignedIn) { if (api.isOffline) throw ApiException(ApiError.Network) else TALK }
            val own = KeptOwnDay(kept, sessions, today, talk)
            backgroundScope.launch { own.follow() }
            sessions.restore()
            own.restore()
            use(sessions, today, talk, own)
        }

    @Test
    fun `a day opens with no signal after the app was closed, and never for the next child`() {
        app { sessions, today, _, _ ->
            sessions.open(NewSession("ana", SessionKind.School))
            today.student.load()
            assertEquals(DAY, today.student.state.value.value)
        }
        api.isOffline = true
        app { sessions, today, talk, own ->
            assertEquals(DAY, today.student.state.value.value)
            // Nobody opened that page, and somebody with no signal still finds who to call.
            assertEquals(TALK.copy(asked = null, helper = null, helpers = emptyList(), isAnybodyThere = false), talk.state.value.value)

            sessions.open(NewSession("ben", SessionKind.School))
            own.restore()
            assertNull(today.student.state.value.value)
            assertNull(talk.state.value.value)
        }
    }
}
