package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionKind
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenKeptDayOutput
import com.zoonk.schools.api.models.SeeRollOutput
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

private const val CLASS = "00000000-0000-4000-8000-00000000000a"
private const val WEDNESDAY = "2026-12-23"
private const val THURSDAY = "2026-12-24"

private const val WEDNESDAY_EVENING = "2026-12-23T21:00:00Z"

/** Thursday already by the server's clock, and still 11 PM on Wednesday at the school. */
private const val WEDNESDAY_NIGHT = "2026-12-24T02:00:00Z"
private const val THURSDAY_MORNING = "2026-12-24T10:00:00Z"
private const val FRIDAY_MORNING = "2026-12-25T10:00:00Z"

private fun today(vararg days: String): ListTodayOutput =
    ApiJson.decodeFromString(
        """{"asOf":"$WEDNESDAY_EVENING","classes":[],"fixedTests":[],"hasClasses":true,"newcomers":[],"next":null,"roundTests":[],"toCheck":[],"untaken":[],
        "schools":[{"color":null,"crestUrl":null,"hasLessons":true,"id":"s","letsStudentsIn":true,"name":"Riverbend","timeZone":"America/Sao_Paulo"}],
        "meetings":[${days.joinToString { day ->
            """{"classId":"$CLASS","className":"3A","classSubjectId":null,"day":"$day","ends":null,"endsAt":null,"languages":["en"],
            "note":null,"plans":[],"roll":{"slot":1,"taken":null},"schoolId":"s","sessionSlot":1,"starts":null,"startsAt":null,"state":"planned",
            "subjectKey":null,"subjectName":null}"""
        }}]}""",
    )

private fun roll(day: String): SeeRollOutput =
    ApiJson.decodeFromString(
        """{"canChange":true,"classId":"$CLASS","className":"3A","codes":[],"day":"$day","every":"day","hasCards":false,"isOpen":true,
        "languages":["en"],"revision":0,"schoolId":"s","seenBy":"00000000-0000-4000-8000-00000000000b","slot":null,"slots":[],
        "students":[],"takenBy":null,"today":"$day","yearStarts":"2026-08-01"}""",
    )

@OptIn(ExperimentalCoroutinesApi::class)
class KeptDayTest {
    private var now = WEDNESDAY_EVENING

    @Test
    fun `a phone with no signal the next morning has that day's classes, and never the day before's`() =
        runTest(UnconfinedTestDispatcher()) {
            val api = FakeSessionApi(mutableMapOf("grace" to who("adult", "Grace", "s")))
            val sessions = SchoolSessions(api, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("grace", SessionKind.Account))
            val account = sessions.current!!.accountId
            val clock = { Instant.parse(now).toEpochMilli() }
            val things = KeptThings(MemoryFiles(), clock)
            val both =
                OpenKeptDayOutput(personIds = emptyList(), rolls = listOf(WEDNESDAY, THURSDAY).map(::roll), today(WEDNESDAY, THURSDAY))
            things.keep("day:$account", account, OpenKeptDayOutput.serializer(), both)
            val today = TodayStore(NoDay, AppCache(sessions, backgroundScope))
            val kept = KeptDay({ error("No signal") }, things, sessions, today, onRenewed = {}, clock)

            kept.restore()
            for ((moment, days) in listOf(
                WEDNESDAY_EVENING to listOf(WEDNESDAY),
                WEDNESDAY_NIGHT to listOf(WEDNESDAY),
                THURSDAY_MORNING to listOf(THURSDAY),
                FRIDAY_MORNING to emptyList(),
            )) {
                now = moment
                val shown = (today.teacher.state.value as LoadState.Loaded).value.at(Instant.parse(moment))
                assertEquals(moment, days, shown.meetings.map { it.day.toString() })
                assertEquals(moment, days, kept.rolls.map { it.day.toString() })
            }
            now = THURSDAY_MORNING
            assertEquals(LocalDate.parse(THURSDAY), kept.dayOf(CLASS))
        }
}
