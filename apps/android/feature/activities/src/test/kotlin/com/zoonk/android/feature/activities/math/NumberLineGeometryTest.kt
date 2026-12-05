package com.zoonk.android.feature.activities.math

import org.junit.Assert.assertEquals
import org.junit.Test

/** Expected values are what main's `number-line-geometry.ts` returns for the same input. */
class NumberLineGeometryTest {
    @Test
    fun listsTheStartAndWhereEachJumpLands() {
        assertEquals(listOf(-3.0, 0.0, 5.0), jumpStops(-3.0, listOf(3.0, 5.0)))
        assertEquals(listOf(4.0, -2.0), jumpStops(4.0, listOf(-6.0)))
    }
}
