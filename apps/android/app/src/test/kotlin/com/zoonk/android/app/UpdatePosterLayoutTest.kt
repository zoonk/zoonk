package com.zoonk.android.app

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import org.junit.Assert.assertTrue
import org.junit.Test

/** Updating is the only way on, so its button has to be whole in any window, at any text size. */
class UpdatePosterLayoutTest {
    private val titles =
        listOf("Update Zoonk, <em>keep learning.</em>", "Zoonk aktualisieren, <em>weiterlernen.</em>", "<em>学習を続けるために</em>Zoonkを更新")

    @Test
    fun theButtonIsWholeAndNothingOverlapsInAnyWindow() {
        for (width in 220..1400 step 40) {
            for (height in 220..1400 step 40) {
                for (textScale in listOf(1f, 1.3f, 2f, 3.2f)) {
                    for (title in titles) check(width.toFloat(), height.toFloat(), textScale, UpdatePosterTitle(title))
                }
            }
        }
    }

    @Test
    fun aWindowsFirstEmptyFrameStillHasRoomForText() {
        for (window in listOf(Size.Zero, Size(40f, 1032f), Size(1376f, 0f))) {
            val layout =
                UpdatePosterLayout(window, Rect.Zero, null, UpdatePosterTitle(titles[0]), 1f, Size(59f, 98f), { it.length * 0.58f }, 7.5f)
            assertTrue("$window: ${layout.titleSize}, ${layout.buttonTextSize}", layout.titleSize > 0 && layout.buttonTextSize > 0)
        }
    }

    private fun check(
        width: Float,
        height: Float,
        textScale: Float,
        title: UpdatePosterTitle,
    ) {
        val advance = { text: String -> text.sumOf { if (it.code > 0x3000) 1.0 else 0.58 }.toFloat() }
        val layout =
            UpdatePosterLayout(Size(width, height), Rect(0f, 24f, 0f, 24f), null, title, textScale, Size(59f, 98f), advance, 7.5f)
        val window = "$width x $height at $textScale: ${title.spoken}"
        val lines = title.lines(layout.title.width / layout.titleSize, advance)

        assertTrue("$window: button ${layout.button}", layout.button.run { left >= 0 && top >= 0 && right <= width && bottom <= height })
        assertTrue("$window: title ${layout.title}", layout.title.run { top >= 0 && bottom <= height && right <= width })
        assertTrue("$window: a word is cut", lines.all { advance(it.text) * layout.titleSize <= layout.title.width + 0.5f })
        assertTrue("$window: the title and the button overlap", !layout.title.overlaps(layout.button))
    }
}
