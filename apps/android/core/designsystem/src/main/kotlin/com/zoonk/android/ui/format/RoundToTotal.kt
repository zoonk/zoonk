package com.zoonk.android.ui.format

import kotlin.math.floor

/**
 * Main's `roundToTotal`: rows of exact amounts, each rounded so the rows add up to the rounded total
 * a screen writes over them. A total of "12 min" never sits over rows that add up to 11.
 */
fun roundToTotal(parts: List<Double>): List<Int> {
    if (parts.isEmpty()) return emptyList()
    val sum = parts.sum()
    // JavaScript's `Math.round`, as main rounds the total: halves go up.
    val total = floor(sum + HALF).toInt()
    val exact = parts.map { if (sum > 0) total * it / sum else total.toDouble() / parts.size }
    val whole = exact.map { floor(it).toInt() }
    // Largest remainder, ties to the earlier row, as main's `apportion`.
    val extra =
        exact.indices
            .sortedWith(compareByDescending<Int> { exact[it] - whole[it] }.thenBy { it })
            .take(total - whole.sum())
            .toSet()
    return whole.mapIndexed { index, count -> count + if (index in extra) 1 else 0 }
}

private const val HALF = 0.5
