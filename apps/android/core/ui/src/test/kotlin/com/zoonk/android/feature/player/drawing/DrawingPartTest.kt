package com.zoonk.android.feature.player.drawing

import com.zoonk.api.models.DrawingArea
import org.junit.Assert.assertEquals
import org.junit.Test

class DrawingPartTest {
    private fun part(width: Double) = DrawingArea(height = 10.0, width = width, x = 0.0, y = 0.0)

    @Test
    fun picturesGetARowOfTheirOwnOnlyWhenEachIsLong() {
        assertEquals(true, listOf(part(26.0), part(60.0)).areLong())
        assertEquals(false, listOf(part(60.0), part(25.9)).areLong())
        assertEquals(false, emptyList<DrawingArea>().areLong())
    }
}
