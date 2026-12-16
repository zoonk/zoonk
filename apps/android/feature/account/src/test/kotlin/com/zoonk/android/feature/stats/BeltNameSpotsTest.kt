package com.zoonk.android.feature.stats

import org.junit.Assert.assertEquals
import org.junit.Test

class BeltNameSpotsTest {
    @Test fun everyNameShowsCenteredUnderItsBeltWhenAllFit() {
        val spots = beltNameSpots(width = 1000, names = List(10) { 40 }, gap = 8)

        assertEquals((0 until 10).map { it to it * 100 + 30 }, spots)
    }

    @Test fun noNameShowsWhenTwoWouldTouch() {
        val spots = beltNameSpots(width = 328, names = listOf(30, 35, 38, 30, 25, 34, 34, 20, 25, 30), gap = 8)

        assertEquals(emptyList<Pair<Int, Int>>(), spots)
    }
}
