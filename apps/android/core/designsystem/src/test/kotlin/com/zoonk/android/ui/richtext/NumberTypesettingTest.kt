package com.zoonk.android.ui.richtext

import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale

private const val NBSP = "\u00A0"

class NumberTypesettingTest {
    private val english = Locale.ENGLISH
    private val portuguese = Locale.forLanguageTag("pt")

    @Test
    fun keepsDigitGroupsTogetherWithoutJoiningSeparateNumbers() {
        assertEquals(
            "1${NBSP}200${NBSP}litros, 12${NBSP}345${NBSP}678, 1 20, 2025 300",
            typesetNumbers(portuguese, "1 200 litros, 12 345 678, 1 20, 2025 300", group = false),
        )
    }

    @Test
    fun breaksAShortCalculationOnlyBeforeItsEqualsSign() {
        assertEquals(
            "2~×~2 =~4, log₂~4 =~−2, (R$~80~−~R$~20) =~R$~60".replace("~", NBSP),
            typesetNumbers(portuguese, "2 × 2 = 4, log₂ 4 = −2, (R$ 80 − R$ 20) = R$ 60"),
        )
        assertEquals("14 + 18 + 12 + 16 + 20 =${NBSP}80", typesetNumbers(english, "14 + 18 + 12 + 16 + 20 = 80"))
    }

    @Test
    fun groupsLongNumbersTheLearnersWay() {
        assertEquals(
            "Um quilo de gordura guarda 350.000${NBSP}kcal.",
            typesetNumbers(portuguese, "Um quilo de gordura guarda 350000 kcal."),
        )
        assertEquals("About 12,000${NBSP}people, in 2026.", typesetNumbers(english, "About 12000 people, in 2026."))
    }

    @Test
    fun leavesAPostalCodeAloneAfterItsLabelOrAStatesCode() {
        val text = "Write to San Francisco, CA 94103, ZIP code 94103, PLZ 10115 or code postal 75001."
        assertEquals(text.replace("10115 or", "10115${NBSP}or"), typesetNumbers(english, text))
        assertEquals("CA has 39,000${NBSP}schools.", typesetNumbers(english, "CA has 39000 schools."))
        assertEquals("The UK 12,000${NBSP}and NO 50,000${NBSP}counts.", typesetNumbers(english, "The UK 12000 and NO 50000 counts."))
    }

    @Test
    fun aQuestionsMoneyIsSetWhileItsCodesAndCountsKeepTheirDigits() {
        assertEquals("ZIP 94103, ID 123456789: R$80", typesetMoney(english, "ZIP 94103, ID 123456789: R$${NBSP}80"))
        assertEquals("94103", typesetMoney(english, "94103"))
        assertEquals("R$${NBSP}80", typesetMoney(portuguese, "R$ 80"))
        assertEquals("₺80", typesetMoney(Locale.forLanguageTag("tr"), "₺ 80"))
    }

    @Test
    fun keepsSpacedFrenchMarksOnTheirLineAndAddsNoSpace() {
        assertEquals(
            "En haut$NBSP: «${NBSP}les gâteaux$NBSP». Oui$NBSP?",
            keepSpacedMarks("En haut : « les gâteaux ». Oui ?"),
        )
        val text = "Canada: oui! À 14:00, https://zoonk.com/?q=1 ou :root. Er sagte »Hallo« und ging."
        assertEquals(text, keepSpacedMarks(text))
    }

    @Test
    fun leavesDecimalsCodesYearsAndNumbersBeforeLongerWordsAlone() {
        val text = "1,5 mais 12345,67 no CEP 01310-100 em 2026 com 5 pessoas e ID 123456789a"
        assertEquals(
            "1,5${NBSP}mais 12345,67${NBSP}no CEP 01310-100${NBSP}em 2026${NBSP}com 5${NBSP}pessoas e ID 123456789a",
            typesetNumbers(portuguese, text),
        )
    }
}
