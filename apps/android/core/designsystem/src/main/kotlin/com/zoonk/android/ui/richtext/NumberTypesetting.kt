package com.zoonk.android.ui.richtext

import com.zoonk.android.ui.format.CURRENCY_SYMBOLS
import com.zoonk.android.ui.format.isCurrency
import java.text.DecimalFormat
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

private const val NBSP = "\u00A0"
private const val WORD_JOINER = "\u2060"

/**
 * A whole number of five digits or more written without grouping ("350000"), not part of a
 * decimal, a code, a date or a word, and not starting with 0 (a postal code or an ID).
 */
private val LONG_NUMBER = Regex("(?<![0-9.,\\p{L}/-])[1-9][0-9]{4,}(?![0-9\\p{L}/-]|[.,][0-9])")

/** A postal code's label right before it ("ZIP 94103", "PLZ 10115"), or a city's state code ("San Francisco, CA 94103"). */
private val POSTAL_LABEL =
    Regex("\\b(?:zip(?: code)?|postal code|postcode|plz|postleitzahl|cep|cp|code postal|código postal):?\\s$", RegexOption.IGNORE_CASE)

private val STATE_CODE = Regex(",\\s\\p{Lu}{2},?\\s$")

private fun isPostalCode(before: String) = POSTAL_LABEL.containsMatchIn(before) || STATE_CODE.containsMatchIn(before)

private val DIGIT_GROUPS = Regex("\\b[1-9][0-9]{0,2}(?: [0-9]{3})+\\b")
private val NUMBER_THEN_WORD = Regex("(?<=[0-9])[ \t]+(?=[\\p{L}\\p{Sc}%°])")

/** "log₂ 8" and "= −50" read as one thing each. A line may break before the "=", never after it. */
private val SHORT_MATH_GAP =
    Regex("(?<=[₀-₉])[ \t]+(?=[0-9(−-])|(?<=[=≈])[ \t]+(?=[−-]?(?:\\p{Lu}{0,2}\\p{Sc}[ \\u00A0]?)?[0-9])")

/** "200", "25 %", "20 €", "50円" or "5x". */
private const val NUMBER = "[0-9][0-9\\p{No}⁻.,/%]*(?:\\p{L}(?!\\p{L})\\p{No}*)?(?:\\u00A0[%\\p{Sc}])?\\)*"

/** Numbers and the operations between them: "150 − 200", "80 × R$ 20", "20 € − 5 €", "(3 + 4) ÷ 2". */
private val CALCULATION =
    Regex("$NUMBER(?:[ \\u00A0][−–+×÷·:/-] [(−%-]*(?:\\p{Lu}{0,2}\\p{Sc}[ \\u00A0]?)?$NUMBER)*")

/** A line can break after a hyphen or an en dash even before a no-break space. */
private val DASH_BEFORE_GAP = Regex("[–-](?=\\u00A0)")

/** A longer calculation breaks at its operations: whole, large text could make it wider than a phone. */
private const val LONGEST_WHOLE_CALCULATION = 20

private fun keepCalculationWhole(calculation: String) =
    if (calculation.length > LONGEST_WHOLE_CALCULATION) {
        calculation
    } else {
        calculation.replace(" ", NBSP).replace(DASH_BEFORE_GAP) { it.value + WORD_JOINER }
    }

/** A sign and its amount, apart by a space or by the no-break space a question's text already keeps them with. */
private val CURRENCY_THEN_NUMBER = Regex("(\\p{Lu}{0,2}\\p{Sc})[ \\u00A0](?=[0-9])")

/**
 * The gap the learner's money format puts after the sign: nothing in English ("R$80"), a no-break
 * space in Portuguese ("R$ 80"). Null for a language that writes money after the amount ("80 €").
 */
internal fun moneySignGap(
    locale: Locale,
    sign: String,
): String? {
    if (!isCurrency(sign)) return null
    val format =
        (NumberFormat.getCurrencyInstance(locale) as DecimalFormat).apply {
            currency = Currency.getInstance(CURRENCY_SYMBOLS[sign] ?: sign)
            decimalFormatSymbols = decimalFormatSymbols.apply { currencySymbol = sign }
        }
    val formatted = format.formatToCharacterIterator(1)
    val text = format.format(1)

    var symbolEnd = -1
    var integerStart = -1
    var index = formatted.beginIndex

    while (index < formatted.endIndex) {
        formatted.index = index
        val attributes = formatted.attributes.keys

        if (NumberFormat.Field.CURRENCY in attributes && symbolEnd == -1) symbolEnd = formatted.runLimit
        if (NumberFormat.Field.INTEGER in attributes && integerStart == -1) integerStart = index

        index = formatted.runLimit
    }

    return if (symbolEnd == -1 || integerStart == -1 || symbolEnd > integerStart) null else text.substring(symbolEnd, integerStart)
}

/**
 * "»" right before a word opens a German quote, a mark right before one is code (" ?q"), and "«" right after a word
 * closes a German quote.
 */
private val SPACE_BEFORE_MARK = Regex("[ \t]+(?=[:;?!»]+(?![\\p{L}\\p{N}:;?!»]))")
private val OPENING_QUOTE_THEN_SPACE = Regex("(^|[^\\p{L}\\p{N}.,!?…])«[ \t]+")

/**
 * Main's `keepSpacedMarks`: French writes a space before ":", ";", "?", "!" and "»" and after "«", and a plain one can
 * leave the mark on another line than its words. This keeps the spaces a text has on the mark's line and adds none.
 * A line's spaced Japanese or Chinese words stay whole too.
 */
internal fun keepSpacedMarks(text: String): String =
    keepWordsWhole(text.replace(SPACE_BEFORE_MARK, NBSP).replace(OPENING_QUOTE_THEN_SPACE) { "${it.groupValues[1]}«$NBSP" })

/**
 * AI-written numbers set the way the learner's language prints them, so they match the readouts
 * and answers beside them, and a number never wraps away from the word, unit or currency beside it.
 */
internal fun typesetNumbers(
    locale: Locale,
    text: String,
    group: Boolean = true,
): String {
    val grouped = text.replace(DIGIT_GROUPS) { it.value.replace(" ", NBSP) }
    val together =
        grouped
            .replace(NUMBER_THEN_WORD, NBSP)
            .replace(SHORT_MATH_GAP, NBSP)
            .replace(CALCULATION) { keepCalculationWhole(it.value) }
    if (!group) return typesetMoney(locale, together)

    val grouping = NumberFormat.getIntegerInstance(locale).apply { isGroupingUsed = true }

    return typesetMoney(
        locale,
        together
            .replace(LONG_NUMBER) { number ->
                if (isPostalCode(together.substring(0, number.range.first))) number.value else grouping.format(number.value.toBigInteger())
            },
    )
}

/**
 * Only money set the way the learner's money format writes it, for a question's own text, whose other digits
 * (a code in a table, an ID, a count it asks about) stay as written.
 */
fun typesetMoney(
    locale: Locale,
    text: String,
): String =
    text.replace(CURRENCY_THEN_NUMBER) { match ->
        val sign = match.groupValues[1]
        sign + (moneySignGap(locale, sign) ?: NBSP)
    }
