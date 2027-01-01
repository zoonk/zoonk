package com.zoonk.schools.today

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

/** The web's `pickNow` on the same days (`apps/schools/src/components/today/pick-now.ts`). */
class DayNowTest {
    private fun meeting(
        name: String,
        from: String?,
        to: String?,
        taken: Boolean? = false,
    ): ListTodayOutputMeetingsInner {
        val at = { time: String? -> time?.let { "\"2026-12-24T$it:00.000Z\"" } }
        val count = if (taken == true) """{"here":20,"of":26}""" else null
        return ApiJson.decodeFromString(
            """{"classId":"$name","className":"$name","classSubjectId":null,"day":"2026-12-24","ends":null,"endsAt":${at(
                to,
            )},"languages":["en"],
            "plans":[],"schoolId":"s","sessionSlot":1,"starts":null,"startsAt":${at(from)},"subjectKey":null,"subjectName":null,
            "roll":${if (taken == null) null else """{"slot":1,"taken":$count}"""},"state":"planned"}""",
        )
    }

    private fun pick(
        time: String,
        vararg meetings: ListTodayOutputMeetingsInner,
    ): List<List<String>> =
        pickNow(meetings.toList(), Instant.parse("2026-12-24T$time:00Z")).run {
            listOf(current, later, untaken).map { group -> group.map { it.className } }
        }

    private val first = meeting("6A", "08:00", "09:00")
    private val second = meeting("7B", "09:00", "10:00")

    @Test
    fun `attendance stays first until taken then the next class gets its ten minutes`() {
        assertEquals(listOf(listOf("6A"), listOf("7B"), emptyList()), pick("08:55", first, second))
        val taken = meeting("6A", "08:00", "09:00", taken = true)
        assertEquals(listOf(listOf("6A"), listOf("7B"), emptyList()), pick("08:49", taken, second))
        assertEquals(listOf(listOf("7B"), listOf("6A"), emptyList()), pick("08:50", taken, second))
        assertEquals(listOf(listOf("7B"), emptyList(), listOf("6A")), pick("09:00", first, second))
    }

    @Test
    fun `two schools at the same hour are both on`() {
        assertEquals(listOf(listOf("6A", "9C"), listOf("7B"), emptyList()), pick("08:10", first, meeting("9C", "08:30", "09:00"), second))
    }

    @Test
    fun `a day that ended asks only for the attendance nobody took`() {
        val done = meeting("7B", "09:00", "10:00", taken = true)
        assertEquals(
            listOf(emptyList(), emptyList(), listOf("6A")),
            pick("11:00", first, done, meeting("8A", "10:00", "10:30", taken = null)),
        )
    }

    @Test
    fun `a class with no time waits after the ones that have one`() {
        val untimed = meeting("5D", null, null)
        assertEquals(listOf(listOf("6A"), listOf("5D"), emptyList()), pick("07:00", untimed, first))
        assertEquals(listOf(listOf("5D"), emptyList(), listOf("6A")), pick("11:00", untimed, first))
    }
}
