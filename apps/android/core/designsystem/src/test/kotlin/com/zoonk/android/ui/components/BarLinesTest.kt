package com.zoonk.android.ui.components

import org.junit.Assert.assertEquals
import org.junit.Test

class BarLinesTest {
    @Test
    fun twoLabelsThatFitShareTheLineAndTheMainActionTakesTheRest() {
        val lines = barLines(listOf(BarSlot(170), BarSlot(90, main = true)), width = 328, gap = 8, roomy = false)

        assertEquals(listOf(listOf(0 to 170, 1 to 150)), lines)
    }

    @Test
    fun labelsThatDontFitTakeALineEachAtTheBarsWidthTheMainOneLast() {
        val lines = barLines(listOf(BarSlot(200), BarSlot(150, main = true)), width = 328, gap = 8, roomy = false)

        assertEquals(listOf(listOf(0 to 328), listOf(1 to 328)), lines)
    }

    @Test
    fun theBuddyStaysBesideTheMainActionEvenWhenAllThreeWouldFit() {
        val slots = listOf(BarSlot(135), BarSlot(90, main = true), BarSlot(44, glyph = true))

        assertEquals(listOf(listOf(0 to 358), listOf(1 to 306, 2 to 44)), barLines(slots, width = 358, gap = 8, roomy = false))
    }

    @Test
    fun aShortSecondActionStaysBesideTheMainOneUntilTheyDontFit() {
        val slots = listOf(BarSlot(90, beside = true), BarSlot(92, main = true), BarSlot(44, glyph = true))

        assertEquals(listOf(listOf(0 to 90, 1 to 208, 2 to 44)), barLines(slots, width = 358, gap = 8, roomy = false))
        assertEquals(listOf(listOf(0 to 220), listOf(1 to 168, 2 to 44)), barLines(slots, width = 220, gap = 8, roomy = false))
    }

    @Test
    fun theWayBackKeepsItsSizeBesideTheMainAction() {
        val lines = barLines(listOf(BarSlot(44, glyph = true, start = true), BarSlot(90, main = true)), width = 328, gap = 8, roomy = false)

        assertEquals(listOf(listOf(0 to 44, 1 to 276)), lines)
    }

    @Test
    fun aQuizOptionStaysAboveTheMainActionEvenWithoutIcons() {
        val slots = listOf(BarSlot(110, ownLine = true), BarSlot(100, main = true))

        assertEquals(listOf(listOf(0 to 328), listOf(1 to 328)), barLines(slots, width = 328, gap = 8, roomy = false))
    }

    @Test
    fun secondaryLabelsTakeFullLinesInOrderAboveTheMainActionAndIcons() {
        val slots = listOf(BarSlot(48, glyph = true), BarSlot(150), BarSlot(100), BarSlot(48, glyph = true), BarSlot(120, main = true))

        assertEquals(listOf(listOf(1 to 411), listOf(2 to 411), listOf(0 to 48, 3 to 48, 4 to 299)), barLines(slots, 411, 8, false))
    }

    @Test
    fun aLongMainLabelWrapsBesideTheWayBack() {
        val slots = listOf(BarSlot(48, glyph = true), BarSlot(272, main = true))

        assertEquals(listOf(listOf(0 to 48, 1 to 216)), barLines(slots, width = 272, gap = 8, roomy = false))
    }

    @Test
    fun backReplayAndAskShareALineWhenContinueNeedsTheWidth() {
        val icon = BarSlot(48, glyph = true)
        val slots = listOf(icon.copy(start = true), icon, BarSlot(160, main = true), icon.copy(ask = true))

        assertEquals(listOf(listOf(0 to 48, 1 to 48, 3 to 48), listOf(2 to 288)), barLines(slots, 288, 8, false))
        assertEquals(listOf(listOf(0 to 48, 1 to 48, 2 to 160, 3 to 48)), barLines(slots, 328, 8, false))
    }

    @Test
    fun aRoomyBarKeepsEachButtonAtItsOwnWidthOnOneLine() {
        val slots = listOf(BarSlot(110), BarSlot(160, main = true, ownLine = true))

        assertEquals(listOf(listOf(0 to 110, 1 to 160)), barLines(slots, width = 600, gap = 8, roomy = true))
    }
}
