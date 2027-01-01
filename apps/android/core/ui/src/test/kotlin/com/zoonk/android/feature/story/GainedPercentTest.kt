package com.zoonk.android.feature.story

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class GainedPercentTest {
    @Test
    fun smallGainsStayVisibleWithoutCallingAnUnfinishedGoalDone() {
        assertNull(gainedPercent(0.0, 0.0003))
        assertEquals(GainedPercent(38, 38, 100, 0), gainedPercent(0.3824, 0.3824))
        assertEquals(GainedPercent(38, 38, 100, 0), gainedPercent(0.3824, 0.382401))
        assertEquals(GainedPercent(0, 1, 100, 0), gainedPercent(0.0, 0.01))
        assertEquals(GainedPercent(38, 41, 100, 0), gainedPercent(0.38, 0.41))
        assertEquals(GainedPercent(142, 144, 1000, 1), gainedPercent(0.142, 0.144))
        assertEquals(GainedPercent(9995, 9999, 10000, 2), gainedPercent(0.9995, 0.99999))
        assertEquals(GainedPercent(99, 100, 100, 0), gainedPercent(0.99999, 1.0))
    }
}
