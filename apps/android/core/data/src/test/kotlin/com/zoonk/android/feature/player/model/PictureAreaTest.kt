package com.zoonk.android.feature.player.model

import org.junit.Assert.assertEquals
import org.junit.Test

/** A ring that sits off its button sends whoever follows the lesson to the wrong place, as main's `picture-place.test.ts` checks. */
class PictureAreaTest {
    @Test
    fun aRingStaysOnItsButtonWhateverPartOfThePictureShows() {
        val ring = PictureArea(x = 0.6f, y = 0.6f, width = 0.1f, height = 0.1f)

        assertArea(ring, ring.within(PictureArea.Whole))
        assertArea(PictureArea(0.2f, 0.2f, 0.2f, 0.2f), ring.within(PictureArea(0.5f, 0.5f, 0.5f, 0.5f)))
    }

    @Test
    fun aCardKeepsATallPartsTopAndAWidePartsMiddle() {
        val pictureRatio = 0.5f

        assertArea(PictureArea(0f, 0.25f, 1f, 0.25f), PictureArea(0f, 0.25f, 1f, 0.5f).croppedTo(ratio = 2f, pictureRatio))
        assertArea(PictureArea(0.25f, 0f, 0.5f, 0.125f), PictureArea(0f, 0f, 1f, 0.125f).croppedTo(ratio = 2f, pictureRatio))
    }

    private fun assertArea(
        expected: PictureArea,
        area: PictureArea,
    ) = listOf(PictureArea::x, PictureArea::y, PictureArea::width, PictureArea::height).forEach {
        assertEquals(it.name, it(expected), it(area), 0.0001f)
    }
}
