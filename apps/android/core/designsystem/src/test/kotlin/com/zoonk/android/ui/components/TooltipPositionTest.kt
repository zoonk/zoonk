package com.zoonk.android.ui.components

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.window.PopupPositionProvider
import org.junit.Assert.assertEquals
import org.junit.Test

class TooltipPositionTest {
    private val fold = Rect(1038f, 0f, 1038f, 2152f)

    @Test
    fun longSourceStaysBesideItsChipInBothDirections() {
        for (direction in LayoutDirection.entries) {
            assertEquals(IntOffset(1038, 170), place(986, 1097, direction))
            assertEquals(IntOffset(258, 170), place(310, 700, direction))
            assertEquals(IntOffset(59, 170), place(59, 58, direction))
        }
    }

    @Test
    fun aWideHingeLeavesOnlyTheAnchorsPageForTheTooltip() {
        val hinge = Rect(800f, 0f, 840f, 2152f)
        assertEquals(IntOffset(840, 170), place(750, 852, LayoutDirection.Rtl, hinge))
        assertEquals(IntOffset(20, 170), place(100, 440, LayoutDirection.Ltr, hinge))
        assertEquals(IntOffset(100, 170), place(100, 440, LayoutDirection.Ltr, Rect(2100f, 0f, 2100f, 2152f)))
    }

    private fun place(
        x: Int,
        left: Int,
        direction: LayoutDirection,
        hinge: Rect = fold,
    ): IntOffset {
        val delegate =
            object : PopupPositionProvider {
                override fun calculatePosition(
                    anchorBounds: IntRect,
                    windowSize: IntSize,
                    layoutDirection: LayoutDirection,
                    popupContentSize: IntSize,
                ) = IntOffset(x, 170)
            }
        return BookTooltipPosition(delegate, listOf(hinge), 2076).calculatePosition(
            IntRect(left, 560, left + 278, 620),
            IntSize(2076, 2152),
            direction,
            IntSize(780, 380),
        )
    }
}
