package com.zoonk.schools.data

import com.zoonk.schools.api.models.MarkCellValue
import com.zoonk.schools.api.models.MarkScale
import com.zoonk.schools.api.models.MarkScaleLevels
import com.zoonk.schools.api.models.MarkScaleNumber
import java.math.BigDecimal
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs

/** A mark as its place writes it: "7,5", "86" with its letter "B", or a level's own words. The same as the web's `showMark`. */
data class ShownMark(
    val number: String?,
    val label: String?,
) {
    val text: String get() = listOfNotNull(number, label).joinToString(" ")
}

private fun MarkScaleLevels.closest(value: Double) = levels.minByOrNull { abs(it.value - value) }

/** False on a scale that only takes a comment. */
val MarkScale?.isMarked get() = this is MarkScale.MarkScaleNumberValue || this is MarkScale.MarkScaleLevelsValue

/** What the place asks to pass, on a scale that says. */
val MarkScale.passMark: Double?
    get() =
        when (this) {
            is MarkScale.MarkScaleNumberValue -> value.pass
            is MarkScale.MarkScaleLevelsValue -> value.levels.firstOrNull { it.key == value.pass }?.value
            is MarkScale.MarkScaleCommentValue, is MarkScale.MarkScaleUnknownValue -> null
        }

/** Null on a scale that only takes a comment, or one newer than this build. */
fun MarkScale.show(
    value: Double,
    locale: Locale,
): ShownMark? =
    when (this) {
        is MarkScale.MarkScaleNumberValue -> {
            this.value.show(value, locale)
        }

        is MarkScale.MarkScaleLevelsValue -> {
            this.value.closest(value)?.label?.let { label ->
                ShownMark(number = null, label = label[locale.language] ?: label.values.firstOrNull())
            }
        }

        is MarkScale.MarkScaleCommentValue, is MarkScale.MarkScaleUnknownValue -> {
            null
        }
    }

/** One mark a teacher gave: a number, or a level by its key. */
fun MarkScale.show(
    given: MarkCellValue,
    locale: Locale,
): ShownMark? =
    when (given) {
        is MarkCellValue.DoubleValue -> {
            show(given.value, locale)
        }

        is MarkCellValue.StringValue -> {
            (this as? MarkScale.MarkScaleLevelsValue)
                ?.value
                ?.levels
                ?.firstOrNull { it.key == given.value }
                ?.let { show(it.value, locale) }
        }
    }

private fun MarkScaleNumber.show(
    value: Double,
    locale: Locale,
): ShownMark {
    val finest = minOf(resultStep ?: step, step)
    val digits =
        BigDecimal
            .valueOf(finest)
            .stripTrailingZeros()
            .scale()
            .coerceAtLeast(0)
    val isLowerBetter = better == MarkScaleNumber.Better.LOWER
    val band = bands?.firstOrNull { if (isLowerBetter) value <= it.from else value >= it.from }
    val number =
        NumberFormat.getNumberInstance(locale).apply {
            minimumFractionDigits = digits
            maximumFractionDigits = digits
            roundingMode = java.math.RoundingMode.HALF_UP
        }
    return ShownMark(number.format(value), band?.label)
}

/** How far up the scale a value sits, from the worst mark (0) to the best (1). Null where nothing is measured. */
fun MarkScale.share(value: Double): Float? =
    when (this) {
        is MarkScale.MarkScaleNumberValue -> {
            val (worst, best) = this.value.run { if (better == MarkScaleNumber.Better.LOWER) max to min else min to max }
            ((value - worst) / (best - worst)).toFloat()
        }

        is MarkScale.MarkScaleLevelsValue -> {
            val values = this.value.levels.map { it.value }
            val worst = values.minOrNull()
            val best = values.maxOrNull()
            if (worst == null || best == null || worst == best) null else ((value - worst) / (best - worst)).toFloat()
        }

        is MarkScale.MarkScaleCommentValue, is MarkScale.MarkScaleUnknownValue -> {
            null
        }
    }
