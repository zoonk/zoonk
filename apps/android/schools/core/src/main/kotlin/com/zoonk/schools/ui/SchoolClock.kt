package com.zoonk.schools.ui

import android.icu.text.RelativeDateTimeFormatter
import android.icu.text.RelativeDateTimeFormatter.AbsoluteUnit
import android.icu.text.RelativeDateTimeFormatter.Direction
import android.text.format.DateFormat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale
import kotlin.time.Duration.Companion.seconds

private const val DAYS_A_NAME_IS_ENOUGH = 6L
private const val HALF_A_DAY = 12
private const val LAST_HOUR = 11
private val DAYTIME = 7..18

/** "Monday". A day further than a week away says its date too. */
fun showComingDay(
    day: LocalDate,
    today: LocalDate,
    locale: Locale,
): String {
    val isSoon = day <= today.plusDays(DAYS_A_NAME_IS_ENOUGH)
    return formatDate(day, locale, if (isSoon) DateStyle.Weekday else DateStyle.WeekdayDayNoYear, today)
}

/** The same, with "today" and "tomorrow" said as people say them. Written for the middle of a line. */
fun showNearDay(
    day: LocalDate,
    today: LocalDate,
    locale: Locale,
): String =
    when (day) {
        today -> showRelativeDay(Direction.THIS, locale)
        today.plusDays(1) -> showRelativeDay(Direction.NEXT, locale)
        else -> showComingDay(day, today, locale)
    }

@Composable
fun showNearDay(
    day: LocalDate,
    today: LocalDate,
): String = showNearDay(day, today, currentLocale())

private fun showRelativeDay(
    direction: Direction,
    locale: Locale,
) = RelativeDateTimeFormatter.getInstance(locale).format(direction, AbsoluteUnit.DAY)

/** "Tuesday" for the last few days, and with its date before that. */
fun showPastDay(
    day: LocalDate,
    today: LocalDate,
    locale: Locale,
): String {
    val isRecent = day >= today.minusDays(DAYS_A_NAME_IS_ENOUGH)
    return formatDate(day, locale, if (isRecent) DateStyle.Weekday else DateStyle.WeekdayDayNoYear, today)
}

/**
 * When a test is: its [day], or its first and last before it opens, and how long there still is once it did. As the web's
 * `useTestDays`.
 */
@Composable
fun showTestDays(
    day: LocalDate,
    /** The day it opens, for one that stays open until [day]. */
    opensOn: LocalDate?,
    today: LocalDate,
): String {
    val last = showNearDay(day, today)
    return when {
        opensOn == null || day <= today -> last.labelCased(currentLocale())
        opensOn > today -> "${showNearDay(opensOn, today)} – $last".labelCased(currentLocale())
        else -> stringResource(R.string.school_until, last)
    }
}

/** A school's `HH:mm`, as the web writes it. */
@Composable
fun showClockTime(time: String): String =
    formatClockTime(LocalTime.parse(time), currentLocale(), DateFormat.is24HourFormat(LocalContext.current))

/**
 * From 7:00 to 18:59 no two hours of a 12-hour clock look alike, so a timetable drops AM and PM there; an
 * evening class keeps them.
 */
internal fun formatClockTime(
    time: LocalTime,
    locale: Locale,
    is24Hour: Boolean,
): String =
    if (is24Hour || time.hour !in DAYTIME) {
        formatTimeOfDay(time, locale, is24Hour)
    } else {
        formatTimeOfDay(time.withHour((time.hour + LAST_HOUR) % HALF_A_DAY + 1), locale, is24Hour = true)
    }

/** A moment on the school's own clock, never the reader's. */
@Composable
fun showSchoolTime(
    at: Instant,
    timeZone: String,
): String {
    val time = at.atZone(ZoneId.of(timeZone)).toLocalTime()
    return formatTimeOfDay(time, currentLocale(), DateFormat.is24HourFormat(LocalContext.current))
}

/** A day on the school's own calendar. */
@Composable
fun showSchoolDay(
    at: Instant,
    timeZone: String,
    style: DateStyle = DateStyle.Day,
): String {
    val zone = ZoneId.of(timeZone)
    return formatDate(at.atZone(zone).toLocalDate(), currentLocale(), style, LocalDate.now(zone))
}

/** A day and a time on the school's own clock: "Dec 3, 2:15 PM". */
@Composable
fun showSchoolMoment(
    at: Instant,
    timeZone: String,
): String = "${showSchoolDay(at, timeZone)}, ${showSchoolTime(at, timeZone)}"

/** The moment, so the class on now changes by itself while the page is open. */
@Composable
fun rememberNow(): State<Instant> {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    return produceState(Instant.now(), lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                value = Instant.now()
                delay(20.seconds)
            }
        }
    }
}
