package com.zoonk.android.feature.rating

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.util.concurrent.TimeUnit

/** A learner asked too often for a rating is nagged; one never asked leaves the app unrated. */
class RatingAskTest {
    private val start = 1_800_000_000_000L
    private val day = TimeUnit.DAYS.toMillis(1)
    private val first = LocalDate.parse("2026-12-20")

    private fun RatingAsk.dueAfter(
        on: LocalDate,
        at: Long,
        version: String,
    ) = lessonFinished(on, at, version).second

    @Test
    fun asksAfterALessonOnASecondDayOnly() {
        val (afterFirst, firstDue) = RatingAsk().lessonFinished(first, start, "1.0")

        assertEquals(false, firstDue)
        assertEquals(false, afterFirst.dueAfter(first, start, "1.0"))
        assertEquals(true, afterFirst.dueAfter(first.plusDays(1), start + day, "1.0"))
    }

    @Test
    fun asksAgainOnlyForANewVersionAfterTheQuietDays() {
        val asked = RatingAsk(firstLessonDay = first.toString()).asked(start, "1.0")
        val quiet = day * RatingAsk.QUIET_DAYS

        assertEquals(false, asked.dueAfter(first.plusDays(2), start + day, "1.0"))
        assertEquals(false, asked.dueAfter(first.plusDays(160), start + quiet, "1.0"))
        assertEquals(false, asked.dueAfter(first.plusDays(10), start + day * 10, "1.1"))
        assertEquals(true, asked.dueAfter(first.plusDays(160), start + quiet, "1.1"))
    }
}
