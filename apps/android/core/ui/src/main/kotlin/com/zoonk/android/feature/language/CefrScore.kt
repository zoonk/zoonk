package com.zoonk.android.feature.language

import com.zoonk.android.feature.plan.CEFR_LEVELS

/** "B1" is 2 and "B1+" 2.5, from A1 (0) to C2 (5); null for anything else. */
fun parseCefrScore(label: String): Double? {
    val level = label.trim().uppercase()
    val band = CEFR_LEVELS.indexOf(level.removeSuffix("+"))
    if (band < 0) return null
    return minOf(MAX_CEFR_SCORE, band + if (level.endsWith("+")) HALF_STEP else 0.0)
}

private const val MAX_CEFR_SCORE = 5.0
private const val HALF_STEP = 0.5
