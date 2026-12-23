package com.zoonk.android.feature.activities.play.drawing

import com.zoonk.android.feature.activities.play.OpenString

/**
 * How thick to draw each string, wide enough apart to tell from across a table. A lower string is a thicker one, wherever it
 * lies: a ukulele's thickest is its third.
 */
internal fun stringWidths(strings: List<OpenString>): List<Float> {
    val highest = strings.maxOf { it.midi }
    val span = (highest - strings.minOf { it.midi }).coerceAtLeast(1)
    return strings.map { THINNEST + (highest - it.midi) / span.toFloat() * (THICKEST - THINNEST) }
}

private const val THINNEST = 2f
private const val THICKEST = 12f
