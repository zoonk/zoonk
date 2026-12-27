package com.zoonk.android.feature.player.drawing

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PictureBlendTest {
    private fun box(
        id: String,
        left: Float = 0f,
        fill: Color? = Color.Red,
    ) = DrawnShape.Box(id, area = Rect(left, 0f, left + 10, 10f), corners = listOf(0f, 0f, 0f, 0f), fill = fill)

    private fun words(
        id: String,
        text: String,
    ) = DrawnShape.Words(id, text = text, left = 0f, baseline = 10f, width = 40f, size = 14f, weight = 400, color = Color.Black)

    private fun outline(
        id: String,
        path: String,
    ) = DrawnShape.Outline(id, steps = OutlineSteps.read(path), fill = Color.Red)

    @Test
    fun theSameThingMovesWhileTheRestFades() {
        val halfway = PictureBlend(listOf(box("old"), box("ball")), listOf(box("ball", left = 100f), box("new"))).at(0.25f)

        assertEquals(listOf("old", "ball", "new"), halfway.map { it.id })
        assertEquals(25f, (halfway[1] as DrawnShape.Box).area.left, 0.01f)
        assertEquals(listOf(0.5f, 1f, 0.25f), halfway.map { it.frame.opacity })
    }

    @Test
    fun wordsNeverSitOnTheWordsTheyReplace() {
        val blend = PictureBlend(listOf(words("sign", "open")), listOf(words("sign", "closed for lunch")))

        (1..99).forEach { at -> assertTrue("$at%", blend.at(at / 100f).size <= 1) }
    }

    @Test
    fun anAmountCountsOnInPlace() {
        val blend = PictureBlend(listOf(words("price", "R$ 1.200")), listOf(words("price", "R$ 900")))

        assertEquals(listOf("R$ 1.200"), blend.at(0.4f).map { (it as DrawnShape.Words).text })
        assertEquals(listOf("R$ 900"), blend.at(0.6f).map { (it as DrawnShape.Words).text })
        assertEquals(
            1f,
            blend
                .at(0.4f)
                .single()
                .frame.opacity,
        )
    }

    @Test
    fun pathsWithTheSameStepsBendIntoEachOther() {
        val bent = PictureBlend(listOf(outline("hill", "M0 0L10 -4.5Z")), listOf(outline("hill", "M0 0L20 4.5Z"))).at(0.5f)

        assertEquals(listOf(0f, 0f, 15f, 0f), (bent.single() as DrawnShape.Outline).steps.numbers.toList())
    }

    @Test
    fun aColorComingFromNothingFadesInAsItself() {
        val fill = (PictureBlend(listOf(box("a", fill = null)), listOf(box("a"))).at(0.5f).single() as DrawnShape.Box).fill!!

        assertEquals(Color.Red.copy(alpha = 0.5f), fill)
    }

    @Test
    fun aFingerIsReadAlongACurveOfStops() {
        val stops = listOf(Offset(0f, 0f), Offset(10f, 0f), Offset(10f, 10f))

        assertEquals(0.5f, placeAlong(stops, Offset(5f, -3f)), 0.001f)
        assertEquals(1.4f, placeAlong(stops, Offset(12f, 4f)), 0.001f)
        assertEquals(2f, placeAlong(stops, Offset(10f, 40f)), 0.001f)
        assertEquals(4f, pointAlong(stops, 1.4f).y, 0.001f)
    }

    @Test
    fun aShortWayIsStretchedSoEveryStopIsFelt() {
        val stops = listOf(Offset(0f, 0f), Offset(12f, 0f), Offset(24f, 0f))

        assertEquals(1f, dragged(stops, from = 0f, by = Offset(48f, 0f)), 0.001f)
    }

    @Test
    fun widerWordsAreSqueezedIntoTheirRoomAndNarrowerOnesKeepTheirPlace() {
        val run = words("a", "words").copy(left = 20f, width = 40f, size = 16f)
        val wide = fitWords(drawn = 200f, run)
        val narrow = fitWords(drawn = 120f, run.copy(anchor = 0.5f))

        assertEquals(20f, wide.left, 0.001f)
        assertEquals(40f, 200f * wide.across, 0.001f)
        assertEquals(25f, narrow.left, 0.001f)
        assertEquals(narrow.down, narrow.across, 0.001f)
    }

    @Test
    fun aSmallDrawingLeavesOutWhatCantBeReadThere() {
        val part = Rect(0f, 0f, 100f, 50f)
        val run = words("a", "words").copy(left = 10f, baseline = 20f)

        assertTrue(run.showsIn(part, scale = 1f))
        assertEquals(false, run.showsIn(part, scale = 0.75f))
        assertEquals(false, run.copy(left = 70f).showsIn(part, scale = 1f))
        assertEquals(false, run.copy(detail = true).showsIn(part, scale = 1f))
    }

    @Test
    fun aRingBreathesTwiceAndRests() {
        assertEquals(listOf(0f, 1f, 0f, 1f, 0f), listOf(0f, 450f, 900f, 1350f, 1800f).map { pulseAt(it, 900f) })
    }
}
