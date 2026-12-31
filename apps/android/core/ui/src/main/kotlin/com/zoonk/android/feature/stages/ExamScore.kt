package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.writing.PointsReadout
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.WrittenStandingLine
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.pointsRange
import com.zoonk.android.feature.writing.readableMinimum
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.EstimatedScore
import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.WritingRangeOutput
import com.zoonk.api.models.WrittenPartPoints
import com.zoonk.api.models.WrittenPartPointsMinimum
import com.zoonk.api.models.WrittenProjection

/** A part of the exam with a likely score, or the whole of it. */
data class ScorePart(
    val name: String,
    val range: WritingRangeOutput,
    val max: Double? = null,
    val decimals: Int = 0,
    val scale: EstimatedScore.Scale? = null,
    /** The exam's written test, which has its own minimum. */
    val written: WrittenPartPoints? = null,
) {
    /** Where the scale ends, which a percent has without the exam giving one. */
    val scaleEnd: Double? get() = max ?: PERCENT.takeIf { scale == EstimatedScore.Scale.PERCENT }
}

/** The objective test's likely score, which the sheet's details list when the total leads. */
@Composable
internal fun objectiveScore(preparation: GoalPreparation): ScorePart? {
    val projection = preparation.writtenProjection ?: return null
    return ScorePart(
        stringResource(R.string.plan_written_objective),
        projection.objective ?: return null,
        projection.objectiveMax,
        scale =
            when (projection.objectiveScale) {
                WrittenProjection.ObjectiveScale.PERCENT -> EstimatedScore.Scale.PERCENT
                WrittenProjection.ObjectiveScale.TOEFL -> EstimatedScore.Scale.TOEFL
                else -> null
            },
    )
}

/**
 * What the learner would likely score (main's `useLeadScore`): the total once every part has points, else the first
 * part that does. Null until one does.
 */
@Composable
fun leadScore(
    preparation: GoalPreparation,
    subjects: List<PathSyllabusSubject>,
): ScorePart? {
    val estimated = stringResource(R.string.plan_estimated_score)
    val projection =
        preparation.writtenProjection
            ?: return preparation.estimatedScore?.let {
                ScorePart(
                    estimated,
                    WritingRangeOutput(high = it.high, low = it.low),
                    scale = it.scale,
                )
            }
    val combined = projection.combined
    val max = projection.max
    if (combined != null && max != null) return ScorePart(estimated, combined, max)
    return objectiveScore(preparation)
        ?: projection.parts.firstNotNullOfOrNull { part ->
            part.range?.let { ScorePart(partName(part, subjects), it, part.max, part.decimals?.toInt() ?: 0, written = part) }
        }
}

/** "21–37 of 90", always a range so it never reads as a promise. */
@Composable
fun scoreText(part: ScorePart): String {
    val max = part.max ?: return scoreRange(part.range.low, part.range.high, part.scale)
    return stringResource(
        R.string.essay_points_of,
        pointsRange(part.range.low, part.range.high, part.decimals, headline = true),
        formatPoints(max, currentLocale()),
    )
}

private fun subjectOf(
    part: WrittenPartPoints,
    subjects: List<PathSyllabusSubject>,
) = subjects.firstOrNull { it.writtenPart == part.name }

/** A written part goes by its subject's name, as the exam's page lists it. */
private fun partName(
    part: WrittenPartPoints,
    subjects: List<PathSyllabusSubject>,
) = subjectOf(part, subjects)?.shortName ?: part.name

/** The likely score, and under it the written tests that aren't the big number itself (main's `ExamScore`). */
@Composable
internal fun ExamScore(
    lead: ScorePart,
    projection: WrittenProjection?,
    subjects: List<PathSyllabusSubject>,
    onOpenSubject: (key: String) -> Unit,
) {
    val written = projection?.parts.orEmpty().filter { it !== lead.written }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        LeadScore(lead)
        if (written.isNotEmpty()) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                written.forEachIndexed { index, part ->
                    if (index > 0) ListDivider()
                    WrittenRow(part, partName(part, subjects), subjectOf(part, subjects)?.let { { onOpenSubject(it.key) } })
                }
            }
        }
    }
}

@Composable
private fun LeadScore(part: ScorePart) {
    val range = part.range
    val max = part.max
    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(part.name, style = MaterialTheme.typography.titleSmall)
        if (max == null) {
            Readout(scoreText(part))
        } else {
            PointsReadout(range.low, range.high, max, part.decimals)
        }
        part.scaleEnd?.let { end ->
            RangeMeter(
                range.low,
                range.high,
                end,
                minimumShare =
                    part.written?.readableMinimum()?.let {
                        minimumShare(it.unit == WrittenPartPointsMinimum.Unit.PERCENT, it.value, end)
                    },
            )
        }
        part.written?.let { WrittenStandingLine(it) }
    }
}

@Composable
private fun WrittenRow(
    part: WrittenPartPoints,
    name: String,
    onOpen: (() -> Unit)?,
) {
    val range = part.range
    ListRow(
        headline = { Text(name) },
        onClick = onOpen,
        supporting = part.takeIf { range != null && it.readableMinimum() != null }?.let { { WrittenStandingLine(it) } },
        meta = {
            if (range == null) {
                val unmeasured = stringResource(R.string.essay_not_measured)
                Text(UNMEASURED, Modifier.semantics { contentDescription = unmeasured })
            } else {
                Text(scoreText(ScorePart(name, range, part.max, part.decimals?.toInt() ?: 0)))
            }
        },
    )
}

private const val PERCENT = 100.0
private const val UNMEASURED = "–"
