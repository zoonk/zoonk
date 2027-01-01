package com.zoonk.android.feature.stats

import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CalendarSizeTest {
    @Test fun aWideColumnShowsTheWholeYear() {
        val size = Density(1f).calendarSize(1100.dp, weeks = 53)
        assertEquals(53, size.weeks)
        assertFalse(size.recent)
    }

    @Test fun aPhoneShowsItsLast26WeeksAcrossTheColumn() {
        val density = Density(2.625f)
        val size = density.calendarSize(322.dp, weeks = 53)
        assertEquals(26, size.weeks)
        assertTrue(size.recent)
        with(density) {
            assertEquals(322.dp.roundToPx(), size.weekWidths.sumOf { it.roundToPx() } + 2.dp.roundToPx() * 25)
            assertTrue(size.weekWidths.all { it.roundToPx() - size.cell.roundToPx() in 0..1 })
        }
    }

    /** Weeks spread apart on a tablet's narrower column would leave wider gaps between weeks than between days. */
    @Test fun aTabletsRecentWeeksFillItsColumnWithOneGap() {
        val size = Density(1f).calendarSize(650.dp, weeks = 53)
        assertEquals(26, size.weeks)
        assertEquals(650f, size.weekWidths.sumOf { it.value.toInt() } + 2f * 25)
    }
}
