package com.zoonk.schools.ui

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import java.time.LocalDate
import java.time.LocalTime
import java.util.Locale

@RunWith(AndroidJUnit4::class)
class SchoolClockTest {
    @Test
    fun aComingDayFitsBesideATitleAndNeverSaysItsYear() {
        val today = LocalDate.parse("2026-12-25")

        // A date never breaks across lines, so its spaces are the ones that can't.
        fun shown(days: Long) = showComingDay(today.plusDays(days), today, Locale.US).replace('\u00A0', ' ')

        assertEquals("Sunday", shown(2))
        assertEquals("Sun, Jan 3", shown(9))
    }

    @Test
    fun aMorningAndAnEveningClassNeverShowTheSameHour() {
        fun shown(time: String) =
            formatClockTime(LocalTime.parse(time), Locale.US, is24Hour = false).replace(Regex("\\p{Z}"), " ")

        assertEquals("7:30", shown("07:30"))
        assertEquals("12:00", shown("12:00"))
        assertEquals("1:30", shown("13:30"))
        assertEquals("7:30 PM", shown("19:30"))
        assertEquals("19:30", formatClockTime(LocalTime.parse("19:30"), Locale.US, is24Hour = true))
    }
}
