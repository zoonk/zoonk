package com.zoonk.android.feature.goalcontent

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.api.models.PointsMinimum
import com.zoonk.api.models.QualifyingPart

@Composable
fun subjectScore(
    share: Double?,
    qualifyingParts: List<QualifyingPart>?,
    group: String? = null,
): List<String> {
    if (!qualifyingParts.isNullOrEmpty()) {
        val parts =
            qualifyingParts.map { part ->
                val minimum = part.minimum
                val line =
                    when (minimum?.unit) {
                        PointsMinimum.Unit.PERCENT -> minimumLine(minimum.value, true, part.max)
                        PointsMinimum.Unit.POINTS -> minimumLine(minimum.value, false, part.max)
                        else -> stringResource(R.string.goalcontent_pass_required)
                    }
                factsLine(part.name.takeUnless { it == group }, line)
            }
        return parts + stringResource(R.string.mock_result_qualifying)
    }
    if (share == null || share <= 0) return emptyList()
    return listOf(stringResource(R.string.goalcontent_score_share, formatPercent(share, currentLocale(), 2)))
}

@Composable
internal fun minimumLine(
    value: Double,
    percent: Boolean,
    max: Double?,
): String {
    val locale = currentLocale()
    return when {
        percent -> stringResource(R.string.goalcontent_written_minimum_share, formatPercent(value / PERCENT, locale, 3))
        max != null -> stringResource(R.string.goalcontent_written_minimum_of, formatPoints(value, locale), formatPoints(max, locale))
        else -> stringResource(R.string.goalcontent_written_minimum, formatPoints(value, locale))
    }
}

private const val PERCENT = 100.0
