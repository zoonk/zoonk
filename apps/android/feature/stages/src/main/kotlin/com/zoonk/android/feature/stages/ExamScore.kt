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

private data class ScorePart(
    val name: String,
    val range: WritingRangeOutput?,
    val max: Double? = null,
    val decimals: Int = 0,
    val scale: EstimatedScore.Scale? = null,
    /** The exam's written test, which has its own minimum. */
    val written: WrittenPartPoints? = null,
    /** The subject whose page the part is practiced on. */
    val subjectKey: String? = null,
) {
    /** Where the scale ends, which a percent has without the exam giving one. */
    val scaleEnd: Double? get() = max ?: PERCENT.takeIf { scale == EstimatedScore.Scale.PERCENT }
}

/**
 * What the learner would likely score (main's `ExamScore`): one big range, never 0 for a part nobody measured, and the
 * parts it leaves out as rows under it.
 */
@Composable
internal fun ExamScore(
    preparation: GoalPreparation,
    subjects: List<PathSyllabusSubject>,
    onOpenSubject: (key: String) -> Unit,
) {
    val projection = preparation.writtenProjection
    val parts = projection?.let { scoreParts(it, preparation.estimatesScore != false, subjects) }.orEmpty()
    val combined = projection?.combined
    val max = projection?.max
    val score = preparation.estimatedScore
    val estimated = stringResource(R.string.plan_estimated_score)
    val lead =
        when {
            combined != null && max != null -> ScorePart(estimated, combined, max)
            projection != null -> parts.firstOrNull { it.range != null }
            score != null -> ScorePart(estimated, WritingRangeOutput(high = score.high, low = score.low), scale = score.scale)
            else -> null
        } ?: return
    val rest = parts.filter { it !== lead }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        LeadScore(lead)
        if (rest.isNotEmpty()) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                rest.forEachIndexed { index, part ->
                    if (index > 0) ListDivider()
                    PartRow(part, part.subjectKey?.let { key -> { onOpenSubject(key) } })
                }
            }
        }
    }
}

/** A written part goes by its subject's name, as the exam's page lists it. */
@Composable
private fun scoreParts(
    projection: WrittenProjection,
    estimatesScore: Boolean,
    subjects: List<PathSyllabusSubject>,
): List<ScorePart> {
    val objective =
        ScorePart(
            stringResource(R.string.plan_written_objective),
            projection.objective,
            projection.objectiveMax,
            scale =
                when (projection.objectiveScale) {
                    WrittenProjection.ObjectiveScale.PERCENT -> EstimatedScore.Scale.PERCENT
                    WrittenProjection.ObjectiveScale.TOEFL -> EstimatedScore.Scale.TOEFL
                    else -> null
                },
        ).takeIf { estimatesScore || projection.objective != null }
    val written =
        projection.parts.map { part ->
            val subject = subjects.firstOrNull { it.writtenPart == part.name }
            ScorePart(
                subject?.shortName ?: part.name,
                part.range,
                part.max,
                part.decimals?.toInt() ?: 0,
                written = part,
                subjectKey = subject?.key,
            )
        }
    return listOfNotNull(objective) + written
}

@Composable
private fun LeadScore(part: ScorePart) {
    val range = part.range ?: return
    val max = part.max
    Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(part.name, style = MaterialTheme.typography.titleSmall)
        if (max == null) {
            Readout(scoreRange(range.low, range.high, part.scale))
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
private fun PartRow(
    part: ScorePart,
    onOpen: (() -> Unit)?,
) {
    ListRow(
        headline = { Text(part.name) },
        onClick = onOpen,
        supporting = part.written?.takeIf { it.range != null && it.readableMinimum() != null }?.let { { WrittenStandingLine(it) } },
        meta = { PartValue(part) },
    )
}

@Composable
private fun PartValue(part: ScorePart) {
    val range = part.range
    val max = part.max
    if (range == null) {
        val unmeasured = stringResource(R.string.essay_not_measured)
        Text(UNMEASURED, Modifier.semantics { contentDescription = unmeasured })
    } else {
        Text(
            if (max == null) {
                scoreRange(range.low, range.high, part.scale)
            } else {
                stringResource(
                    R.string.essay_points_of,
                    pointsRange(range.low, range.high, part.decimals, headline = part.written != null),
                    formatPoints(max, currentLocale()),
                )
            },
        )
    }
}

private const val PERCENT = 100.0
private const val UNMEASURED = "–"
