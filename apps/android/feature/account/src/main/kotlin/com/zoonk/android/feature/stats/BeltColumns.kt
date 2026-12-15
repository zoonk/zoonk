package com.zoonk.android.feature.stats

/** Balance all ten belts across as few rows as fit the longest name. */
internal fun beltColumns(
    width: Int,
    widest: Int,
    gap: Int,
    count: Int,
): Int {
    val capacity = (width / (widest + gap)).coerceAtLeast(1)
    return (minOf(count, capacity) downTo 1).first { count % it == 0 }
}
