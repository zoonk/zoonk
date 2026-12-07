package com.zoonk.android.ui.format

import org.junit.Assert.assertEquals
import org.junit.Test

/** Expected values are what main's `roundToTotal` returns for the same rows. */
class RoundToTotalTest {
    @Test
    fun rowsAddUpToTheRoundedTotal() {
        assertEquals(listOf(13, 9, 7, 6), roundToTotal(listOf(12.5, 9.0, 7.5, 6.0)))
        assertEquals(listOf(2, 6), roundToTotal(listOf(1.68, 6.72)))
        assertEquals(listOf(0, 0), roundToTotal(listOf(0.0, 0.0)))
        assertEquals(emptyList<Int>(), roundToTotal(emptyList()))
    }
}
