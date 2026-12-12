package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.goalcontent.WriteNow
import com.zoonk.android.feature.writing.PointsReadout
import com.zoonk.android.feature.writing.PointsValue
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.WrittenStandingLine
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.readableMinimum
import com.zoonk.android.feature.writing.toName
import com.zoonk.android.feature.writing.writingTaskName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.format.factsLine
import com.zoonk.api.models.EstimatedScore
import com.zoonk.api.models.WritingRangeOutput
import com.zoonk.api.models.WrittenPartPoints
import com.zoonk.api.models.WrittenPartPointsMinimum
import com.zoonk.api.models.WrittenProjection

/**
 * The exam's projected score with its written part: a total once every part is measured, the part
 * still missing otherwise, then what a part under its own minimum needs. Never 0, never the objective's percent copied.
 */
@Composable
internal fun WrittenProjectionScore(
    projection: WrittenProjection,
    mocks: Int?,
    source: String?,
    writeNow: WriteNow?,
) {
    val combined = projection.combined
    val max = projection.max

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                stringResource(R.string.plan_estimated_score),
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (combined != null && max != null) {
                PointsReadout(combined.low, combined.high, max, decimals = 0)
            }
        }

        Column {
            val objective = projection.objective
            val scale =
                when (projection.objectiveScale) {
                    WrittenProjection.ObjectiveScale.PERCENT -> EstimatedScore.Scale.PERCENT
                    WrittenProjection.ObjectiveScale.TOEFL -> EstimatedScore.Scale.TOEFL
                    else -> null
                }
            ScoreRow(
                stringResource(R.string.plan_written_objective),
                objective,
                projection.objectiveMax,
                primary = combined == null,
                score =
                    if (objective != null &&
                        projection.objectiveMax == null
                    ) {
                        scoreRange(objective.low, objective.high, scale)
                    } else {
                        null
                    },
            ) {
                if (objective != null) {
                    when (projection.objectiveSource) {
                        WrittenProjection.ObjectiveSource.SHORT -> {
                            val evidence =
                                if (mocks ==
                                    null
                                ) {
                                    stringResource(R.string.plan_short_mocks)
                                } else {
                                    pluralStringResource(R.plurals.plan_short_mocks_count, mocks, mocks)
                                }
                            MetaLine(
                                listOfNotNull(
                                    evidence,
                                    if (max !=
                                        null
                                    ) {
                                        stringResource(R.string.plan_short_mocks_combined)
                                    } else {
                                        null
                                    },
                                ).factsLine(),
                            )
                        }

                        WrittenProjection.ObjectiveSource.FULL -> {
                            MetaLine(stringResource(R.string.plan_full_mocks))
                        }

                        else -> {
                            source?.let { MetaLine(it) }
                        }
                    }
                }
            }
            projection.parts.forEach { part ->
                HorizontalDivider()
                ScoreRow(
                    part.name,
                    part.range,
                    part.max,
                    minimumShare =
                        part.readableMinimum()?.let {
                            minimumShare(
                                it.unit == WrittenPartPointsMinimum.Unit.PERCENT,
                                it.value,
                                part.max,
                            )
                        },
                    decimals = part.decimals?.toInt() ?: 0,
                    levels = !part.inPoints(),
                    written = true,
                    primary = combined == null && objective == null && projection.parts.size == 1,
                ) {
                    TaskRows(part)
                    WrittenStandingLine(part)
                }
            }
        }

        // Writing is the way on while any part has no points yet, graded by level too, or sits below its minimum.
        if (projection.parts.any { it.range == null || it.standing == WrittenPartPoints.Standing.BELOW } && writeNow != null) {
            Button(onClick = { writeNow.write(null) }, modifier = Modifier.fillMaxWidth(), busy = writeNow.busy) {
                Text(stringResource(R.string.essay_write))
            }
        }
    }
}

/** A server from before `scale`, or a scale this version doesn't know, says a part is in points by having measured it. */
private fun WrittenPartPoints.inPoints(): Boolean =
    when (scale) {
        WrittenPartPoints.Scale.POINTS -> true
        WrittenPartPoints.Scale.LEVELS -> false
        else -> range != null
    }

@Composable
private fun ScoreRow(
    name: String,
    range: WritingRangeOutput?,
    max: Double?,
    minimumShare: Double? = null,
    decimals: Int = 0,
    /** Graded by level: no points to wait for. */
    levels: Boolean = false,
    written: Boolean = false,
    primary: Boolean = false,
    score: String? = null,
    below: @Composable () -> Unit = {},
) {
    Column(Modifier.padding(vertical = 12.dp).semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (primary && range != null && max != null) {
            Text(name, style = MaterialTheme.typography.bodyMedium)
            PointsReadout(range.low, range.high, max, decimals)
        } else {
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(name, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                if (score != null) {
                    Text(score, style = MaterialTheme.typography.headlineMedium)
                } else {
                    PointsValue(range?.low, range?.high, max, decimals = decimals, levels = levels, headline = written)
                }
            }
        }
        max?.let { RangeMeter(range?.low, range?.high, it, minimumShare = minimumShare) }
        below()
    }
}

@Composable
private fun TaskRows(part: WrittenPartPoints) {
    if (!part.inPoints() || part.tasks.size < 2) return

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        part.tasks.forEach { task ->
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    writingTaskName(task.writingTask?.toName(), task.name),
                    Modifier.weight(1f),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                PointsValue(task.range?.low, task.range?.high, task.max, decimals = part.decimals?.toInt() ?: 0)
            }
        }
    }
}
