package com.zoonk.android.feature.stats

import org.junit.Assert.assertEquals
import org.junit.Test

class BeltColumnsTest {
    @Test fun everyNameFitsOnOneWideRow() {
        assertEquals(10, beltColumns(width = 1000, widest = 40, gap = 8, count = 10))
    }

    @Test fun aPhoneKeepsAllTenNamesInTwoEqualRows() {
        assertEquals(5, beltColumns(width = 328, widest = 38, gap = 8, count = 10))
    }

    @Test fun enlargedNamesHaveTheirOwnRoomEvenWhenOnlyOneFits() {
        assertEquals(4, beltColumns(width = 328, widest = 70, gap = 8, count = 10))
        assertEquals(1, beltColumns(width = 160, widest = 160, gap = 8, count = 10))
    }
}
