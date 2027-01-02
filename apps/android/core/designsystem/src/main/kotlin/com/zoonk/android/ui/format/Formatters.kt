package com.zoonk.android.ui.format

import android.icu.math.BigDecimal
import android.icu.text.DateFormat
import android.icu.text.DecimalFormatSymbols
import android.icu.text.ListFormatter
import android.icu.text.LocaleDisplayNames
import android.icu.text.MeasureFormat
import android.icu.text.NumberFormat
import android.icu.util.Measure
import android.icu.util.MeasureUnit
import android.icu.util.TimeZone
import android.icu.util.ULocale
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.platform.LocalConfiguration
import com.zoonk.android.feature.stages.isInAnotherYear
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToLong
import kotlin.time.toJavaInstant

/*
 * These write what main's `@zoonk/utils` and `@zoonk/learn` formatters write, so a value reads the
 * same on every platform; ICU rounds half-even unless told to round half up as `Intl` does.
 */

@Composable
@ReadOnlyComposable
fun currentLocale(): Locale = LocalConfiguration.current.locales[0]

/** A language as main's `Intl.DisplayNames` names it, variety included: "Chinese (Taiwan)", "Latin American Spanish". */
fun languageName(
    tag: String,
    locale: Locale,
): String =
    LocaleDisplayNames
        .getInstance(ULocale.forLocale(locale), LocaleDisplayNames.DialectHandling.DIALECT_NAMES)
        .localeDisplayName(ULocale.forLanguageTag(tag))

/**
 * As main's `getVarietyNameInSentence`: "Spanish (Argentina)" with the country the learner chose, the
 * language's own name without one, in the case a sentence needs ("espanhol (Argentina)" in Portuguese).
 * Never named from a flag, which shows the taught country when none was chosen.
 */
fun varietyNameInSentence(
    language: String,
    region: String?,
    locale: Locale,
): String =
    if (region == null) {
        languageName(language, locale)
    } else {
        LocaleDisplayNames
            .getInstance(ULocale.forLocale(locale), LocaleDisplayNames.DialectHandling.STANDARD_NAMES)
            .localeDisplayName(ULocale.forLanguageTag("$language-$region"))
    }

/** As main's `getVarietyName`, for a label or a title. */
fun varietyName(
    language: String,
    region: String?,
    locale: Locale,
): String = varietyNameInSentence(language, region, locale).replaceFirstChar { it.titlecase(locale) }

/** Zoonk writes Spanish the Mexican way (1,234.56), as main does. */
fun formattingLocale(language: String): Locale = Locale.forLanguageTag(if (language == "es") "es-MX" else language)

/** "a, b and c", as main's `format.list` writes a conjunction. */
fun formatList(
    items: List<String>,
    locale: Locale,
): String = ListFormatter.getInstance(locale).format(items)

/** Turn `grouping` off for numbers like years, which read wrong as "1,960". */
fun formatNumber(
    value: Double,
    locale: Locale,
    maximumFractionDigits: Int = 2,
    signed: Boolean = false,
    grouping: Boolean = true,
    minimumFractionDigits: Int = 0,
): String {
    val format =
        NumberFormat.getInstance(ULocale.forLocale(locale)).apply {
            this.maximumFractionDigits = maximumFractionDigits.coerceIn(0, MAX_FRACTION_DIGITS)
            this.minimumFractionDigits = minimumFractionDigits.coerceIn(0, this.maximumFractionDigits)
            isGroupingUsed = grouping
            roundingMode = BigDecimal.ROUND_HALF_UP
        }
    return withSign(format.format(abs(value)), value, locale, signed)
}

/**
 * Signs [text], the unsigned [value], as main's `signDisplay` does: a number that reads as zero,
 * like -0.0001 at two decimals, takes no sign.
 */
internal fun withSign(
    text: String,
    value: Double,
    locale: Locale,
    signed: Boolean = false,
): String =
    when {
        value.isFinite() && text.codePoints().noneMatch { Character.getNumericValue(it) in 1..9 } -> text
        value < 0 -> MINUS_SIGN + text
        signed && value > 0 -> DecimalFormatSymbols.getInstance(ULocale.forLocale(locale)).plusSign + text
        else -> text
    }

/** A tenth of a point (`maximumFractionDigits = 1`) is main's `formatMetricPercent`, for averages and scores. */
fun formatPercent(
    share: Double,
    locale: Locale,
    maximumFractionDigits: Int = 0,
    minimumFractionDigits: Int = 0,
    signed: Boolean = false,
): String {
    val format =
        NumberFormat.getPercentInstance(ULocale.forLocale(locale)).apply {
            this.maximumFractionDigits = maximumFractionDigits
            this.minimumFractionDigits = minimumFractionDigits
            roundingMode = BigDecimal.ROUND_HALF_UP
        }
    return withSign(format.format(abs(share)), share, locale, signed)
}

/**
 * A decimal under 10%, so every stage of a long plan moves it. Begun never reads "0%" beside a bar that
 * shows it begun, nor nearly done "100%".
 */
fun formatProgressShare(
    share: Double,
    locale: Locale,
): String =
    when {
        share > 0 && share < LEAST_SHARE / 2 -> "<" + formatPercent(LEAST_SHARE, locale, 1)
        share < 1 && share >= 1 - WHOLE_PERCENT / 2 -> ">" + formatPercent(1 - WHOLE_PERCENT, locale)
        else -> formatPercent(share, locale, if (share < WHOLE_FROM) 1 else 0)
    }

/** Each number keeps its unit on its line; a line may break only between hours and minutes. */
fun formatDuration(
    totalSeconds: Long,
    locale: Locale,
): String {
    val seconds = totalSeconds.coerceAtLeast(0)
    val format = MeasureFormat.getInstance(ULocale.forLocale(locale), MeasureFormat.FormatWidth.SHORT)
    // CLDR spaces Japanese units ("1 時間 30 分"), but Japanese writes them together ("1時間30分").
    val unspaced = locale.language == "ja"
    val unitSpace = if (unspaced) "" else NO_BREAK_SPACE.toString()

    fun unit(
        value: Long,
        unit: MeasureUnit,
    ) = format.format(Measure(value, unit)).replace(" ", unitSpace)

    if (seconds == 0L) return unit(0, MeasureUnit.MINUTE)
    if (seconds < SECONDS_PER_MINUTE) return unit(seconds, MeasureUnit.SECOND)

    val totalMinutes = (seconds.toDouble() / SECONDS_PER_MINUTE).roundToLong()

    if (totalMinutes < MINUTES_PER_HOUR) return unit(totalMinutes, MeasureUnit.MINUTE)

    val hours = unit(totalMinutes / MINUTES_PER_HOUR, MeasureUnit.HOUR)
    val minutes = totalMinutes % MINUTES_PER_HOUR

    val separator = if (unspaced) "" else " "

    return if (minutes == 0L) hours else "$hours$separator${unit(minutes, MeasureUnit.MINUTE)}"
}

/** Main's `getTotalDurationLabel`: minutes under an hour, rounded hours ("~3 hr") after. */
fun formatTotalDuration(
    minutes: Long,
    locale: Locale,
): String {
    if (minutes < MINUTES_PER_HOUR) return formatMinutes(minutes.toInt(), locale)

    val hours = (minutes.toDouble() / MINUTES_PER_HOUR).roundToLong()
    return "~" + formatDuration(hours * MINUTES_PER_HOUR * SECONDS_PER_MINUTE, locale)
}

/** Minutes however many, as a test's time is given: "90 min". */
fun formatWholeMinutes(
    minutes: Int,
    locale: Locale,
): String =
    MeasureFormat
        .getInstance(ULocale.forLocale(locale), MeasureFormat.FormatWidth.SHORT)
        .format(Measure(minutes, MeasureUnit.MINUTE))
        // As [formatDuration] spaces them.
        .replace(" ", if (locale.language == "ja") "" else NO_BREAK_SPACE.toString())

fun formatMinutes(
    minutes: Int,
    locale: Locale,
): String = formatDuration(minutes * SECONDS_PER_MINUTE, locale)

fun formatMinutes(
    minutes: Double,
    locale: Locale,
): String = formatDuration((minutes * SECONDS_PER_MINUTE).roundToLong(), locale)

/** Pass the device's clock setting, `android.text.format.DateFormat.is24HourFormat`. */
fun formatTimeOfDay(
    time: LocalTime,
    locale: Locale,
    is24Hour: Boolean,
): String {
    val shown = formatUtc(Date(time.toSecondOfDay() * MILLIS_PER_SECOND), if (is24Hour) "Hm" else "hm", locale)
    return if (shown.getOrNull(1)?.isDigit() == true) shown.removePrefix("0") else shown
}

/**
 * Whole hours from [startHour] to [endHour] as main's `getScoreTimePeriodRange` writes them: "06–12" on a 24-hour clock,
 * and on a 12-hour one each end as the language writes an hour ("6 AM–12 PM", "오전 6시–오후 12시"), kept whole so a
 * narrow column wraps the range after its dash.
 */
fun formatHourRange(
    startHour: Int,
    endHour: Int,
    locale: Locale,
    is24Hour: Boolean,
): String {
    if (is24Hour) return "%02d–%02d".format(Locale.ROOT, startHour, endHour)

    return listOf(startHour, endHour).joinToString("–") { formatUtc(Date(it * MILLIS_PER_HOUR), "h", locale) }
}

enum class DateStyle(
    internal val skeleton: String,
    /** Names the year once the day isn't in this year, so a date in 2028 never reads as this year's. */
    internal val yearWhenAnotherYear: Boolean = false,
) {
    Day("MMMd", yearWhenAnotherYear = true),

    /** "3/28", "28/03": a chart's axis, in figures so it fits under a column; the chart sets the year on its own line. */
    Axis("Md"),

    /** "Nov 8": a row's day never with a year, for a list whose last day carries it ("Nov 8 and Nov 15, 2026"). */
    DayNoYear("MMMd"),

    /** Never with a year: for lists whose year is stated beside them, and a cap's opening day, never more than a month away. */
    DayMonth("MMMMd"),

    Long("MMMMd", yearWhenAnotherYear = true),

    LongYear("yMMMMd"),

    Month("yMMMM"),

    /** "November", and "November 2025" once it isn't this year's: a month that heads a list of its days. */
    MonthName("LLLL", yearWhenAnotherYear = true),

    /** "Nov", and "Nov 2025" once it isn't this year's. */
    MonthShortName("LLL", yearWhenAnotherYear = true),

    MonthShort("yMMM"),

    /** "Nov": under a month's bar, among others of the same year. */
    MonthNameShort("LLL"),

    Short("yMMMd"),

    Weekday("EEEE"),

    WeekdayDay("MMMMEEEEd", yearWhenAnotherYear = true),

    /** "Sunday, November 14, 2027": an exam's day, whose edition may be years ahead. */
    WeekdayDayYear("yMMMMEEEEd"),

    /** "Wed, Oct 28": Today's date line. */
    WeekdayDayShort("MMMEEEd", yearWhenAnotherYear = true),

    /** "Sun, Jan 3": the same for a day that's always soon, so its year says nothing. */
    WeekdayDayNoYear("MMMEEEd"),
}

fun formatDate(
    date: LocalDate,
    locale: Locale,
    style: DateStyle = DateStyle.Day,
    today: LocalDate = LocalDate.now(),
): String {
    val skeleton = if (style.yearWhenAnotherYear && isInAnotherYear(date, today)) "y${style.skeleton}" else style.skeleton
    return formatUtc(Date(date.toEpochDay() * MILLIS_PER_DAY), skeleton, locale)
}

/** A time zone by Android's localized name for it, such as "Brasilia Time", or null for an id it doesn't know. */
fun formatTimeZoneName(
    zone: String,
    locale: Locale,
): String? =
    runCatching { ZoneId.of(zone).getDisplayName(java.time.format.TextStyle.FULL, locale) }
        .getOrNull()

/** A month's short name on its own, as a calendar heads its weeks ("Oct", "out."). */
fun formatMonthName(
    date: LocalDate,
    locale: Locale,
): String = formatUtc(Date(date.toEpochDay() * MILLIS_PER_DAY), "LLL", locale)

/** Main's `useFormatMomentDay`: the day a moment happened, in the device's time zone ("Nov 8", "Nov 8, 2025"). */
fun formatMomentDay(
    moment: kotlin.time.Instant,
    locale: Locale,
    zone: ZoneId = ZoneId.systemDefault(),
    today: LocalDate = LocalDate.now(zone),
    style: DateStyle = DateStyle.Day,
): String = formatDate(moment.toJavaInstant().atZone(zone).toLocalDate(), locale, style, today)

/** Calendar days and times of day carry no time zone, so they're formatted as UTC instants in UTC. */
private fun formatUtc(
    date: Date,
    skeleton: String,
    locale: Locale,
): String =
    DateFormat
        .getInstanceForSkeleton(skeleton, ULocale.forLocale(locale))
        .apply { timeZone = TimeZone.GMT_ZONE }
        .format(date)
        .replace(' ', NO_BREAK_SPACE)

internal const val MAX_FRACTION_DIGITS = 20
internal const val MINUS_SIGN = "−"
internal const val NO_BREAK_SPACE = ' '
private const val SECONDS_PER_MINUTE = 60L
private const val MINUTES_PER_HOUR = 60L
private const val MILLIS_PER_SECOND = 1_000L
private const val MILLIS_PER_HOUR = 3_600_000L
private const val MILLIS_PER_DAY = 86_400_000L

private const val LEAST_SHARE = 0.001
private const val WHOLE_PERCENT = 0.01
private const val WHOLE_FROM = 0.1
