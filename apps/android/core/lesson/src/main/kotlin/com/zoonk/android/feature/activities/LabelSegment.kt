package com.zoonk.android.feature.activities

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import kotlin.math.max
import kotlin.math.min

/** One straight piece of a drawn line, for a label to keep clear of. */
internal data class LabelSegment(
    val from: Offset,
    val to: Offset,
)

internal fun Rect.touches(
    segment: LabelSegment,
    clearance: Float,
): Boolean {
    val (from, to) = segment
    val low = max(top - clearance, min(from.y, to.y))
    val high = min(bottom + clearance, max(from.y, to.y))
    if (low > high) return false
    val xAt = { y: Float -> from.x + (y - from.y) / (to.y - from.y) * (to.x - from.x) }
    val xs = if (from.y == to.y) listOf(from.x, to.x) else listOf(xAt(low), xAt(high))
    return xs.max() >= left - clearance && xs.min() <= right + clearance
}
