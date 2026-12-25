package com.zoonk.schools.ui

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalTime

class SchoolClockTest {
    @Test
    fun noonAndMidnightAreTwelveOnATwelveHourClock() {
        fun shown(time: String) = LocalTime.parse(time).onTwelveHours().toString()

        assertEquals("09:30", shown("09:30"))
        assertEquals("12:00", shown("12:00"))
        assertEquals("01:30", shown("13:30"))
        assertEquals("12:05", shown("00:05"))
    }
}
