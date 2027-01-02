package com.zoonk.schools.ui

import android.icu.text.DateIntervalFormat
import android.icu.util.DateInterval
import android.icu.util.TimeZone
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.formatDate
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale

/** One day with its weekday ("Thu, Dec 24"), or several as one stretch ("Dec 24 – 26"), as the web says them. */
fun showDays(
    starts: LocalDate,
    ends: LocalDate,
    today: LocalDate,
    locale: Locale,
): String {
    if (starts == ends) return formatDate(starts, locale, DateStyle.WeekdayDayShort, today)
    val skeleton = if (starts.year == today.year && ends.year == today.year) "MMMd" else "yMMMd"
    val format = DateIntervalFormat.getInstance(skeleton, locale).apply { timeZone = TimeZone.GMT_ZONE }
    return format.format(DateInterval(starts.toUtcMillis(), ends.toUtcMillis()))
}

private fun LocalDate.toUtcMillis() = atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
