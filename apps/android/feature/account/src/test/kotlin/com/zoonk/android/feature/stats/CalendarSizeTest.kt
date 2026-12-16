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
            val grid = size.cell.roundToPx() * 26 + 2.dp.roundToPx() * 25
            assertEquals(grid, size.width.roundToPx())
            assertTrue(grid <= 322.dp.roundToPx() && grid > 322.dp.roundToPx() - 26)
        }
    }

    /** Weeks spread apart on a tablet's narrower column would leave wider gaps between weeks than between days. */
    @Test fun aTabletsRecentWeeksFillItsColumnWithOneGap() {
        val size = Density(1f).calendarSize(650.dp, weeks = 53)
        assertEquals(26, size.weeks)
        val grid = size.cell * 26 + 2.dp * 25
        assertTrue(grid <= 650.dp && grid > 650.dp - 26.dp)
    }
}
