package com.zoonk.schools.today

import androidx.compose.runtime.Composable
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate

/** The days classes can still take one on. */
@Composable
internal fun showRoundDays(
    firstDay: LocalDate,
    lastDay: LocalDate,
    today: LocalDate,
): String {
    val now = today.toJavaLocalDate()
    val last = lastDay.toJavaLocalDate()
    return showTestDays(last, firstDay.toJavaLocalDate(), now)
}
