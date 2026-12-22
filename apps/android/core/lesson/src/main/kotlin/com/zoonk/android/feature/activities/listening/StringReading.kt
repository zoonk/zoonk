package com.zoonk.android.feature.activities.listening

import kotlin.math.abs
import kotlin.math.roundToInt

data class StringReading(
    /** Below zero is flat, above is sharp. */
    val cents: Int,
    val stringIndex: Int,
) {
    val isInTune: Boolean get() = abs(cents) <= IN_TUNE_CENTS
}

/** Which string a steady pitch belongs to, and how far off it is. */
fun readString(
    midi: Double,
    strings: List<Int>,
): StringReading? {
    val nearest = strings.indices.minByOrNull { abs(midi - strings[it]) } ?: return null
    return StringReading(cents = ((midi - strings[nearest]) * CENTS).roundToInt(), stringIndex = nearest)
}
