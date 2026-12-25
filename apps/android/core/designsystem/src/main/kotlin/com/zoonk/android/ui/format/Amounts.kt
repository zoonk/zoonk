package com.zoonk.android.ui.format

import android.icu.math.BigDecimal
import android.icu.text.CompactDecimalFormat
import android.icu.text.DecimalFormat
import android.icu.text.DecimalFormatSymbols
import android.icu.text.NumberFormat
import android.icu.text.PluralRules
import android.icu.util.Currency
import android.icu.util.ULocale
import java.math.MathContext
import java.math.RoundingMode
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import java.math.BigDecimal as JvmDecimal

fun currencyUnit(unit: String?): String? = unit?.takeIf { moneyUnit(it) != null }

/**
 * A value with the unit content gives it, as main's `useFormatNumber` writes it: money in the
 * currency's own format ("R$ 2.000", "$3.50"), any other unit after the number ("12%", "3 km").
 */
fun formatAmount(
    value: Double,
    locale: Locale,
    unit: String? = null,
    compact: Boolean = false,
    maximumFractionDigits: Int? = null,
    signed: Boolean = false,
    grouping: Boolean = true,
    minimumFractionDigits: Int? = null,
): String {
    val money = moneyUnit(unit)
    if (money != null) {
        val amount = formatMoney(value, money.currency, locale, compact, maximumFractionDigits, signed, minimumFractionDigits)
        return if (money.rest.isEmpty()) amount else "$amount ${money.rest}"
    }

    val digits = maximumFractionDigits ?: fractionDigitsFor(value)
    val number = if (compact) formatCompact(value, locale, digits) else formatNumber(value, locale, digits, signed, grouping)
    return withUnit(number, unit)
}

fun displayDigits(
    value: Double,
    unit: String? = null,
): Int = if (moneyUnit(unit) != null) moneyFractionDigits(value) else fractionDigitsFor(value)

internal fun formatVisualValue(
    value: Double,
    locale: Locale,
    unit: String? = null,
    grouping: Boolean = true,
): String =
    formatAmount(
        value,
        locale,
        unit,
        maximumFractionDigits = max(2, fractionDigitsFor(value)),
        grouping = grouping,
        minimumFractionDigits = 0,
    )

/** ICU rounds a double's shortest decimal half up, as [JvmDecimal.valueOf] reads it, so this is the number [formatAmount] writes. */
fun roundForDisplay(
    value: Double,
    unit: String? = null,
    digits: Int = displayDigits(value, unit),
): Double = JvmDecimal.valueOf(value).setScale(digits, RoundingMode.HALF_UP).toDouble()

/** Cents show only when there are some and the amount is small ($3.50, $200, $103,449). */
fun moneyFractionDigits(value: Double): Int =
    if (abs(value) >= WHOLE_MONEY_FROM || isWhole(value, MONEY_FRACTION_DIGITS)) 0 else MONEY_FRACTION_DIGITS

/** [currency] is an ISO code, or a sign from [CURRENCY_SYMBOLS]. */
fun formatMoney(
    value: Double,
    currency: String,
    locale: Locale,
    compact: Boolean = false,
    maximumFractionDigits: Int? = null,
    signed: Boolean = false,
    minimumFractionDigits: Int? = null,
): String {
    val digits = maximumFractionDigits ?: moneyFractionDigits(value)
    val minimum = minimumFractionDigits ?: if (isWhole(value, digits)) 0 else min(digits, MONEY_FRACTION_DIGITS)
    val format = currencyFormat(currency, locale, minimum, max(digits, minimum))
    val text =
        if (compact) {
            // The currency's own place and spacing, around the short number.
            val one = currencyFormat(currency, locale, 0, 0).format(1)
            one.replaceFirst(
                NumberFormat.getInstance(ULocale.forLocale(locale)).format(1),
                formatCompact(abs(value), locale, max(digits, minimum), minimum),
            )
        } else {
            format.format(abs(value))
        }

    return withSign(text, value, locale, signed)
}

/**
 * A number answer with its unit, as main's `formatMathAnswer` writes it: money in its currency. A [typed] number keeps every
 * digit; a calculated one, such as a fraction's value, shows a rounded answer when it's long.
 */
fun formatMathAnswer(
    value: Double,
    locale: Locale,
    unit: String? = null,
    typed: Boolean = true,
): String {
    val amount = if (typed) value else mathValue(value)
    moneyUnit(unit)?.let { money ->
        val cents = if (amount == floor(amount)) 0 else MONEY_FRACTION_DIGITS
        val written =
            formatMoney(amount, money.currency, locale, maximumFractionDigits = MAX_FRACTION_DIGITS, minimumFractionDigits = cents)
        return if (money.rest.isEmpty()) written else "$written ${money.rest}"
    }

    val format =
        (NumberFormat.getInstance(ULocale.forLocale(locale)) as DecimalFormat).apply {
            setSignificantDigitsUsed(true)
            minimumSignificantDigits = 1
            maximumSignificantDigits = ROUND_TRIP_DIGITS
        }
    return withUnit(withSign(format.format(abs(amount)), amount, locale), unit)
}

/** Utils' `mathValue`: a short number stays as it is; a longer calculation shows a rounded answer the learner could enter. */
private fun mathValue(value: Double): Double {
    if (value == floor(value)) return value
    val leadingZeros = max(0, -floor(log10(abs(value))).toInt() - 1)
    if (decimalPlaces(value) <= leadingZeros + EXACT_DECIMALS) return value
    val places = min(MAX_FRACTION_DIGITS, leadingZeros + MONEY_FRACTION_DIGITS)
    val rounded = JvmDecimal(value).setScale(places, RoundingMode.HALF_UP).toDouble()
    return if (isRoundedAnswer(value, rounded)) rounded else JvmDecimal(value).round(MathContext(DRAW_PRECISION)).toDouble()
}

/** Utils' `isRoundedAnswer`: a number rounded no further than half its last place from [expected], and not so far it loses the value. */
fun isRoundedAnswer(
    expected: Double,
    value: Double,
): Boolean {
    if (JvmDecimal.valueOf(value).stripTrailingZeros().precision() < MIN_SIGNIFICANT_DIGITS) return false
    val halfPlace = HALF_A_PLACE * TEN.pow(-decimalPlaces(value))
    return abs(value - expected) <= halfPlace * (1 + FLOAT_SLACK)
}

private fun decimalPlaces(value: Double): Int =
    JvmDecimal
        .valueOf(abs(value))
        .stripTrailingZeros()
        .scale()
        .coerceAtLeast(0)

/** Whether a unit is money's sign or code: "R$", "€", "USD". */
fun isCurrency(unit: String): Boolean = unit in CURRENCY_SYMBOLS || ISO_CODE.matches(unit)

/** A sign written against the digits, with no space: "45%", "90°". */
fun isAttachedUnit(unit: String?): Boolean = unit in ATTACHED_UNITS

fun withUnit(
    formatted: String,
    unit: String?,
): String =
    when {
        unit.isNullOrEmpty() -> formatted
        isAttachedUnit(unit) -> "$formatted$unit"
        else -> "$formatted$NO_BREAK_SPACE$unit"
    }

/** Enough decimals to tell small values apart: two up to ten, none from a thousand. */
fun fractionDigitsFor(value: Double): Int {
    val size = abs(value)
    return when {
        size >= THOUSAND -> 0
        size >= TEN -> 1
        size >= 1 -> DEFAULT_FRACTION_DIGITS
        size == 0.0 -> DEFAULT_FRACTION_DIGITS + 1
        else -> min(MAX_FRACTION_DIGITS, max(0, -floor(log10(size)).toInt() - 1) + SMALL_SIGNIFICANT_DIGITS)
    }
}

internal data class MoneyUnit(
    val currency: String,
    val rest: String,
)

/**
 * "R$" is money, and so is "R$ per month", whose words stay after the amount. The currency is the
 * sign or code as the unit writes it, which [formatMoney] keeps.
 */
internal fun moneyUnit(unit: String?): MoneyUnit? {
    val words = unit?.split(" ").orEmpty()
    val currency = words.firstOrNull()?.takeIf(::isCurrency) ?: return null
    return MoneyUnit(currency, words.drop(1).joinToString(" "))
}

private fun formatCompact(
    value: Double,
    locale: Locale,
    maximumFractionDigits: Int,
    minimumFractionDigits: Int = 0,
): String {
    val format =
        CompactDecimalFormat.getInstance(ULocale.forLocale(locale), CompactDecimalFormat.CompactStyle.SHORT).apply {
            setSignificantDigitsUsed(false)
            this.maximumFractionDigits = maximumFractionDigits.coerceIn(0, MAX_FRACTION_DIGITS)
            this.minimumFractionDigits = minimumFractionDigits
            roundingMode = BigDecimal.ROUND_HALF_UP
        }
    return withSign(format.format(abs(value)), value, locale)
}

/** A sign stays as written: by its code alone, "$" would read "USD" in Spanish and "₺" "TRY" in English. */
private fun currencyFormat(
    currency: String,
    locale: Locale,
    minimumFractionDigits: Int,
    maximumFractionDigits: Int,
): NumberFormat {
    val icuLocale = ULocale.forLocale(locale)
    val code = Currency.getInstance(CURRENCY_SYMBOLS[currency] ?: currency)

    return (NumberFormat.getCurrencyInstance(icuLocale) as DecimalFormat).apply {
        this.currency = code
        if (currency in CURRENCY_SYMBOLS) {
            decimalFormatSymbols =
                DecimalFormatSymbols.getInstance(icuLocale).apply {
                    this.currency = code
                    currencySymbol = currency
                }
        }
        this.minimumFractionDigits = minimumFractionDigits
        this.maximumFractionDigits = maximumFractionDigits
        roundingMode = BigDecimal.ROUND_HALF_UP
    }
}

private fun isWhole(
    value: Double,
    digits: Int,
): Boolean {
    val scale = TEN.pow(digits)
    return Math.round(value * scale) % scale.toLong() == 0L
}

/**
 * Android's plurals take a whole number, so a shown [value] with decimals gives a whole number its
 * language words the same way by ICU's rules, as main's messages do: "1.5 points", "1,5 point".
 * Null when no whole number takes a decimal's form, as Polish "1,5 punktu".
 */
fun pluralQuantity(
    value: Double,
    locale: Locale,
): Int? {
    if (value == floor(value)) return value.toInt()
    val rules = PluralRules.forLocale(locale)
    val category = rules.select(value)
    return (0..PLURAL_SEARCH).firstOrNull { rules.select(it.toDouble()) == category }
}

/** Main's `CURRENCY_MARKS`. */
internal val CURRENCY_SYMBOLS =
    mapOf(
        "$" to "USD",
        "A$" to "AUD",
        "C$" to "CAD",
        "R$" to "BRL",
        "US$" to "USD",
        "zł" to "PLN",
        "£" to "GBP",
        "¥" to "JPY",
        "￥" to "JPY",
        "₩" to "KRW",
        "€" to "EUR",
        "₹" to "INR",
        "₺" to "TRY",
    )

private val ISO_CODE = Regex("^[A-Z]{3}$")
private val ATTACHED_UNITS = setOf("%", "°", "‰")

private const val DEFAULT_FRACTION_DIGITS = 2
private const val EXACT_DECIMALS = 6
private const val DRAW_PRECISION = 12
private const val ROUND_TRIP_DIGITS = 17
private const val MIN_SIGNIFICANT_DIGITS = 2
private const val HALF_A_PLACE = 0.5
private const val FLOAT_SLACK = 1e-9
private const val SMALL_SIGNIFICANT_DIGITS = 3
private const val MONEY_FRACTION_DIGITS = 2
private const val WHOLE_MONEY_FROM = 1_000.0
private const val THOUSAND = 1_000.0
private const val TEN = 10.0
private const val PLURAL_SEARCH = 100
