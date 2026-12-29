package com.zoonk.android.feature.brands

import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale

@RunWith(AndroidJUnit4::class)
class JobPayTest {
    @Test
    fun aRangeSaysItsCurrencyOnceWhereTheLanguageWritesIt() {
        assertEquals("€58,000–72,000", pay(58_000.0, 72_000.0, "EUR", "en"))
        assertEquals("58.000–72.000 €", pay(58_000.0, 72_000.0, "EUR", "de"))
        assertEquals("R$ 4.500–6.000", pay(4_500.0, 6_000.0, "BRL", "pt"))
        assertEquals("$31.50–44.00", pay(31.5, 44.0, "USD", "en"))
        assertEquals("$44", pay(44.0, 44.0, "USD", "en"))
    }

    private fun pay(
        min: Double,
        max: Double,
        currency: String,
        language: String,
    ) = formatAmounts(min, max, currency, Locale.forLanguageTag(language)).replace('\u00a0', ' ').replace('\u202f', ' ')
}
