package com.zoonk.android.ui.components

import org.junit.Assert.assertEquals
import org.junit.Test

class BandScaleTest {
    @Test
    fun placesTheRangeOnItsScale() {
        val (start, width) = band(low = 610.0, high = 680.0, min = 0.0, max = 1000.0)
        assertEquals(0.61f, start, DELTA)
        assertEquals(0.07f, width, DELTA)
    }

    @Test
    fun keepsASliverForAnExactEstimate() {
        assertEquals(0.02f, band(low = 500.0, high = 500.0, min = 0.0, max = 1000.0).second, DELTA)
        val (start, width) = band(low = 6.0, high = 6.0, min = 1.0, max = 6.0)
        assertEquals(0.02f, width, DELTA)
        assertEquals(1f, start + width, DELTA)
    }

    @Test
    fun neverRunsPastTheScale() {
        val (start, width) = band(low = 990.0, high = 1100.0, min = 0.0, max = 1000.0)
        assertEquals(1f, start + width, DELTA)
        assertEquals(0.02f, width, DELTA)
    }

    private companion object {
        const val DELTA = 0.0001f
    }
}
