package com.zoonk.schools.writing

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime

class MeetingWeekTest {
    @Test
    fun `a family can book across adjacent hours but never across a gap or a new day`() {
        val first = LocalDateTime.of(2027, 1, 11, 15, 0)
        val picked = listOf(1L, 8L, 0L, 9L, 3L).map(first::plusHours)
        assertEquals(
            listOf(
                "2027-01-11 15:00–17:00",
                "2027-01-11 18:00–19:00",
                "2027-01-11 23:00–23:59",
                "2027-01-12 00:00–01:00",
            ),
            evenings(picked).map { "${it.day} ${it.starts}–${it.ends}" },
        )
    }
}
