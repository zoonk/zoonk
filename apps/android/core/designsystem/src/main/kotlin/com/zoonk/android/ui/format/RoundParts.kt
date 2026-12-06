package com.zoonk.android.ui.format

import kotlin.math.floor
import kotlin.math.pow

/**
 * Main's `roundToTotal`: [values] rounded to [digits] so the parts on screen add up to the rounded
 * total written over them (largest remainder, ties to the earlier part), never a "12 min" over rows
 * that add to 13.
 */
fun roundParts(
    values: List<Double>,
    digits: Int,
): List<Double> {
    val scale = 10.0.pow(digits)
    val scaled = values.map { it * scale }
    val floors = scaled.map { floor(it) }
    val sum = scaled.sum()
    // JavaScript's `Math.round`, as main rounds the total: halves go up.
    val total = floor(sum).let { if (sum - it >= HALF) it + 1 else it }
    val missing = total - floors.sum()
    val bumped =
        scaled.indices
            .sortedByDescending { scaled[it] - floors[it] }
            .take(maxOf(missing, 0.0).toInt())
            .toSet()
    return floors.mapIndexed { index, floor -> (floor + if (index in bumped) 1 else 0) / scale }
}

private const val HALF = 0.5
