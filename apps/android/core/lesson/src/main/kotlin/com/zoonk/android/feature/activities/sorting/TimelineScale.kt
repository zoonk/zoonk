package com.zoonk.android.feature.activities.sorting

import com.zoonk.android.ui.components.niceTicks
import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.roundToLong

internal enum class Era { Bce, Ce }

/** A year as written: BCE for negative years, and CE only on an axis that reaches BCE. */
internal fun yearLabel(
    year: Long,
    start: Long,
): Pair<Long, Era?> = if (year < 0) -year to Era.Bce else year to Era.Ce.takeIf { start < 0 }

/** Round years for the axis; there is no year 0. */
internal fun yearTicks(
    start: Long,
    end: Long,
): List<Long> =
    niceTicks(start.toDouble()..end.toDouble(), TICK_COUNT)
        .filter { it % 1.0 == 0.0 }
        .map { if (it == 0.0) 1L else it.toLong() }
        .distinct()
        .filter { it in start..end }

internal fun yearIndex(year: Long): Long = if (year > 0) year - 1 else year

internal fun yearAtIndex(index: Long): Long = if (index >= 0) index + 1 else index

/** About a hundredth of the axis, in a round number of years. */
internal fun yearStep(
    start: Long,
    end: Long,
): Long {
    val rough = yearsBetween(start, end).toDouble() / POSITIONS
    return STEPS.firstOrNull { it >= rough } ?: kotlin.math.ceil(rough).toLong()
}

internal fun snapYear(
    position: Double,
    start: Long,
    end: Long,
): Long {
    val step = yearStep(start, end)
    if (position >= yearIndex(end)) return end
    val by = ((position - yearIndex(start)) / step).roundHalfUp() * step
    return yearAtIndex(yearIndex(start) + by).coerceIn(start, end)
}

/** JavaScript's `Math.round`, which rounds halves up, also below zero. */
private fun Double.roundHalfUp(): Long = kotlin.math.floor(this + 0.5).toLong()

internal fun roundedGap(gap: Long): Long {
    val size = abs(gap)
    return if (size < ROUND_FROM) size else twoSignificant(size.toDouble()).roundToLong()
}

/** Years between two dates; going from BCE to CE skips the missing year 0. */
internal fun yearsBetween(
    first: Long,
    second: Long,
): Long = abs(yearIndex(first) - yearIndex(second))

/**
 * Whether a [guess] is as good as the date: a finger on a phone can't hit a year, so close is right as long as no [others] come
 * between.
 */
internal fun isCloseTo(
    year: Long,
    guess: Long,
    others: List<Long>,
    start: Long,
    end: Long,
): Boolean {
    val room = maxOf(yearsBetween(start, end) * CLOSE_SHARE, yearStep(start, end).toDouble())
    val between = (minOf(guess, year) + 1) until maxOf(guess, year)
    return yearsBetween(guess, year) <= room && others.none { it in between }
}

/** Moves labels apart until each is [gap] from the next, keeping them between [top] and [bottom]. */
internal fun spreadLabels(
    positions: List<Float>,
    gap: Float,
    top: Float,
    bottom: Float,
): List<Float> {
    val order = positions.indices.sortedBy { positions[it] }
    val downward = mutableListOf<Float>()
    order.forEach { index -> downward += maxOf(positions[index], top, downward.lastOrNull()?.plus(gap) ?: top) }
    val upward = downward.toMutableList()
    for (index in upward.indices.reversed()) {
        upward[index] = minOf(upward[index], bottom, upward.getOrNull(index + 1)?.minus(gap) ?: bottom)
    }
    val byIndex = order.withIndex().associate { (sorted, index) -> index to upward[sorted] }
    return positions.indices.map { byIndex.getValue(it) }
}

private fun twoSignificant(value: Double): Double = BigDecimal(value).round(TWO_DIGITS).toDouble()

private val TWO_DIGITS = MathContext(2, RoundingMode.HALF_UP)
private const val POSITIONS = 100
private const val TICK_COUNT = 5
private const val ROUND_FROM = 100

/** How far from its date an event may be put, as a part of the whole line. */
private const val CLOSE_SHARE = 0.05
private val STEPS = listOf(1L, 2L, 5L, 10L, 20L, 25L, 50L, 100L, 200L, 250L, 500L, 1000L)
