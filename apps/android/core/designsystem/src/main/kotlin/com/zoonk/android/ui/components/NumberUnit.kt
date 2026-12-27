package com.zoonk.android.ui.components

import com.zoonk.android.ui.format.formatMoney
import com.zoonk.android.ui.format.isCurrency
import java.util.Locale

/** Whether the learner's [locale] writes [unit] before the number, as money's sign in "R$80"; any other unit follows it. */
fun unitBeforeNumber(
    unit: String,
    locale: Locale,
): Boolean =
    isCurrency(unit) &&
        formatMoney(1.0, unit, locale).takeWhile { !it.isDigit() }.any { it.category != CharCategory.FORMAT && !it.isWhitespace() }
