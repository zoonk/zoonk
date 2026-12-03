package com.zoonk.android.ui.components

import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.unit.sp
import org.junit.Assert.assertEquals
import org.junit.Test

class ReadoutTest {
    private val unit = SpanStyle(fontSize = 15.sp)

    private fun smallParts(text: String) = readout(text, unit).spanStyles.map { text.substring(it.start, it.end) }

    @Test
    fun wordsAfterTheNumberAreItsUnit() {
        assertEquals(listOf(" min left"), smallParts("43 min left"))
        assertEquals(listOf(" min / ", " hr"), smallParts("54 min / 5 hr"))
    }

    @Test
    fun aPercentSignIsPartOfTheNumber() {
        assertEquals(emptyList<String>(), smallParts("70%"))
        assertEquals(emptyList<String>(), smallParts("70\u202F%"))
        assertEquals(listOf(" left"), smallParts("16% left"))
    }

    @Test
    fun aPlusAfterTheNumberIsPartOfIt() {
        assertEquals(listOf(" years"), smallParts("10+ years"))
        assertEquals(listOf("over "), smallParts("over 10+"))
    }

    @Test
    fun aRangeIsOneNumber() {
        assertEquals(listOf(" estimated"), smallParts("450–570 estimated"))
    }

    @Test
    fun anApproximationMarkIsPartOfTheNumber() {
        assertEquals(listOf(" days left"), smallParts("~24 days left"))
        assertEquals(listOf(" minutes"), smallParts("≈٥ minutes"))
    }

    @Test
    fun aMonthsYearIsSmallWithItsOwnUnitTheGapBesideItAndAWordJoiningThem() {
        fun small(
            text: String,
            year: String,
            month: String,
        ) = monthReadout(text, year, month, unit).spanStyles.map { text.substring(it.start, it.end) }

        assertEquals(listOf(" 2026"), small("Dec 2026", "2026", "Dec"))
        assertEquals(listOf(" de 2026"), small("dez. de 2026", "2026", "dez."))
        assertEquals(listOf("2026년 "), small("2026년 12월", "2026년", "12월"))
        assertEquals(listOf("2026年"), small("2026年12月", "2026年", "12月"))
    }
}
