package com.zoonk.android.ui.format

import org.junit.Assert.assertEquals
import org.junit.Test

class RoundPartsTest {
    @Test
    fun roundedPartsAddUpToTheRoundedTotal() {
        assertEquals(listOf(33.0, 33.0, 34.0, 60.0), roundParts(listOf(33.3, 33.3, 33.4, 59.96), 0))
        assertEquals(listOf(72.0, 45.0, 63.0), roundParts(listOf(71.565, 45.0, 63.435), 0))
        assertEquals(listOf(13.0, 9.0, 7.0, 6.0), roundParts(listOf(12.5, 9.0, 7.5, 6.0), 0))
    }
}
