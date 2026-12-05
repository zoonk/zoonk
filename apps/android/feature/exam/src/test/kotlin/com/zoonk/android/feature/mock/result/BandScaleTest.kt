package com.zoonk.android.feature.mock.result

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
    }

    @Test
    fun neverRunsPastTheScale() {
        val (start, width) = band(low = 990.0, high = 1100.0, min = 0.0, max = 1000.0)
        assertEquals(0.99f, start, DELTA)
        assertEquals(0.01f, width, DELTA)
    }

    @Test
    fun fillsAScaleWithNoSpan() {
        assertEquals(0f to 1f, band(low = 5.0, high = 5.0, min = 5.0, max = 5.0))
    }

    private companion object {
        const val DELTA = 0.0001f
    }
}
