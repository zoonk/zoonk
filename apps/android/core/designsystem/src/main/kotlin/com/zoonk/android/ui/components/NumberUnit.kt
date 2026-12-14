package com.zoonk.android.ui.components

import com.zoonk.android.ui.format.currencyFor
import com.zoonk.android.ui.format.formatMoney
import java.util.Locale

/** Whether the learner's [locale] writes [unit] before the number, as money's sign in "R$80"; any other unit follows it. */
fun unitBeforeNumber(
    unit: String,
    locale: Locale,
): Boolean =
    currencyFor(unit)?.let { currency ->
        formatMoney(1.0, currency, locale).takeWhile { !it.isDigit() }.any { it.category != CharCategory.FORMAT && !it.isWhitespace() }
    } == true
