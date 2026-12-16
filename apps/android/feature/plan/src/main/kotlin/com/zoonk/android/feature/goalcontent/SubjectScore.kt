package com.zoonk.android.feature.goalcontent

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.writing.minimumLine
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
