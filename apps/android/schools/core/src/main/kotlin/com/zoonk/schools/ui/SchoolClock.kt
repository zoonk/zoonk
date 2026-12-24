package com.zoonk.schools.ui

import android.text.format.DateFormat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale
import kotlin.time.Duration.Companion.seconds

private const val DAYS_A_NAME_IS_ENOUGH = 6L

/** "Monday". A day further than a week away says its date too. */
fun showComingDay(
    day: LocalDate,
    today: LocalDate,
    locale: Locale,
): String = formatDate(day, locale, if (day <= today.plusDays(DAYS_A_NAME_IS_ENOUGH)) DateStyle.Weekday else DateStyle.WeekdayDay, today)

/** A time of day as its reader writes one, from the school's `HH:mm`. */
@Composable
fun showClockTime(time: String): String =
    formatTimeOfDay(LocalTime.parse(time), currentLocale(), DateFormat.is24HourFormat(LocalContext.current))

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
