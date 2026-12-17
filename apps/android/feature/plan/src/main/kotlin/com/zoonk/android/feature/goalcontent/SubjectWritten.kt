package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.writing.MinimumLegend
import com.zoonk.android.feature.writing.PointsReadout
import com.zoonk.android.feature.writing.PointsValue
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.WrittenStandingLine
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.feature.writing.minimumLine
import com.zoonk.android.feature.writing.minimumPoints
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.pointsRange
import com.zoonk.android.feature.writing.readableMinimum
import com.zoonk.android.feature.writing.toName
import com.zoonk.android.feature.writing.writingTaskName
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.WrittenPartPoints
import com.zoonk.api.models.WrittenPartPointsMinimum
import com.zoonk.api.models.WrittenPractice
import com.zoonk.api.models.WrittenPracticeSubjectsInner
import com.zoonk.api.models.WrittenPracticeSubjectsInnerAnswersInner
import kotlinx.datetime.toJavaLocalDate
import java.util.UUID

internal fun writtenSubject(
    practice: WrittenPractice?,
    subject: PathSyllabusSubject,
): WrittenPracticeSubjectsInner? =
    practice?.subjects?.firstOrNull { it.points.name == subject.writtenPart }
        ?: practice?.subjects?.firstOrNull { it.points.name in subject.areas }

/** A written part's page: where the learner stands in points, how the answers move, and each answer. */
internal fun LazyListScope.subjectWritten(
    written: WrittenPracticeSubjectsInner,
    openAnswer: (UUID) -> Unit,
    /** Where the learner stands leads the list, unless the aside beside it shows it. */
    standing: Boolean = true,
) {
    if (standing) item(key = "written-points", contentType = "written-points") { WrittenStanding(written) }

    if (written.trend.isNotEmpty()) {
        sectionTitle(key = "written-trend-title", title = { stringResource(R.string.goalcontent_written_progress) })
        item(key = "written-trend", contentType = "written-trend") { WrittenTrend(written) }
    }

    if (written.answers.isNotEmpty()) {
        sectionTitle(
            key = "written-answers-title",
            title = { stringResource(R.string.goalcontent_written_answers) },
            detail = { written.answers.size.toString() },
        )
        item(key = "written-answers", contentType = "written-answers") {
            val locale = currentLocale()
            Column {
                written.answers.forEachIndexed { index, answer ->
                    if (index > 0) HorizontalDivider(Modifier.padding(horizontal = PAGE_PADDING))
                    ListRow(
                        headline = { Text(answer.title) },
                        onClick = { openAnswer(answer.attemptId) },
                        supporting = {
                            Text(
                                factsLine(
                                    stringResource(R.string.essay_short_exercise).takeIf {
                                        answer.unit == WrittenPracticeSubjectsInnerAnswersInner.Unit.DRILL
                                    },
                                    formatDate(answer.date.toJavaLocalDate(), locale),
                                ),
                            )
                        },
                        meta = { AnswerResult(answer) },
                    )
                }
            }
        }
    }
}

/** "16–19 of 30" or "2 of 3 criteria", and its latest rewrite's when both were graded alike. */
@Composable
private fun AnswerResult(answer: WrittenPracticeSubjectsInnerAnswersInner) {
    val rewrite = answer.latestRewrite
    val range = answer.range
    val max = answer.max
    val criteria = answer.criteria

    when {
        range != null && max != null -> {
            val of = @Composable { points: String ->
                stringResource(R.string.essay_points_of, points, formatPoints(max, currentLocale()))
            }
            VersionScores(
                first = pointsRange(range.low, range.high, answer.decimals?.toInt() ?: 0, headline = true),
                after =
                    rewrite?.range?.let { after ->
                        pointsRange(after.low, after.high, rewrite.decimals?.toInt() ?: 0, headline = true)
                    },
                shown = of,
                said = of,
            )
        }

        criteria != null -> {
            val total = criteria.total.toInt()
            VersionScores(
                first = criteria.complete.toString(),
                after = rewrite?.criteria?.complete?.toString(),
                shown = { pluralStringResource(R.plurals.essay_criteria_of, total, it, total) },
                said = { pluralStringResource(R.plurals.essay_criteria_complete, total, it, total) },
            )
        }
    }
}

/** "2 → 21 of 30": the first draft, then its latest rewrite. TalkBack hears which is which. */
@Composable
private fun VersionScores(
    first: String,
    after: String?,
    shown: @Composable (String) -> String,
    said: @Composable (String) -> String,
) {
    val style = MaterialTheme.zoonkType.data

    if (after == null) {
        val spoken = said(first)
        Text(shown(first), Modifier.semantics { contentDescription = spoken }, style = style)
        return
    }

    val spoken =
        "${stringResource(R.string.essay_first_draft)}: ${said(first)}. " +
            "${stringResource(R.string.essay_after_feedback)}: ${said(after)}"
    Text(shown("$first → $after"), Modifier.semantics { contentDescription = spoken }, style = style)
}

/**
 * Whether the part can be estimated in points. A server from before `scale` says so by having
 * measured something in points; otherwise answers are graded by level.
 */
private fun WrittenPracticeSubjectsInner.inPoints(): Boolean =
    when (scale) {
        WrittenPracticeSubjectsInner.Scale.POINTS -> true

        WrittenPracticeSubjectsInner.Scale.LEVELS -> false

        // A server from before `scale`, or a scale this version doesn't know.
        else -> points.range != null || answers.any { it.range != null }
    }

/** "Minimum to pass: 50 of 100", or its share of the points. */
@Composable
private fun minimumLine(points: WrittenPartPoints): String? {
    val minimum = points.readableMinimum() ?: return null
    return minimumLine(minimum.value, minimum.unit == WrittenPartPointsMinimum.Unit.PERCENT, points.max)
}

/**
 * Where the learner stands on the written part: its estimated points, its own minimum and each
 * question's share of them; or, while no points estimate exists for it, how its answers are graded.
 */
@Composable
internal fun WrittenStanding(written: WrittenPracticeSubjectsInner) {
    val points = written.points
    val minimumLine = minimumLine(points)

    if (!written.inPoints()) {
        Column(
            Modifier.padding(horizontal = PAGE_PADDING).padding(top = 20.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                stringResource(R.string.goalcontent_written_levels),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            minimumLine?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        }
        return
    }

    val max = points.max
    val range = points.range
    val decimals = (points.decimals ?: written.decimals)?.toInt() ?: 0
    val share = points.readableMinimum()?.let { minimumShare(it.unit == WrittenPartPointsMinimum.Unit.PERCENT, it.value, max) }

    Column(
        Modifier.padding(horizontal = PAGE_PADDING).padding(top = 20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                stringResource(R.string.goalcontent_written_estimated),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            if (range != null) {
                PointsReadout(range.low, range.high, max, decimals = decimals)
            } else {
                Text(stringResource(R.string.essay_not_measured), style = MaterialTheme.typography.titleLarge)
            }
            max?.let { RangeMeter(range?.low, range?.high, it, minimumShare = share) }
            val hasVerdict = points.standing == WrittenPartPoints.Standing.MET || points.standing == WrittenPartPoints.Standing.UNMEASURED
            when {
                range != null && hasVerdict && points.minimumPoints() != null -> {
                    WrittenStandingLine(points)
                }

                minimumLine != null && range != null -> {
                    MinimumLegend(minimumLine)
                }

                minimumLine != null -> {
                    Text(
                        minimumLine,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }
        // One question is the part itself, and with none measured the headline already says so.
        if (points.tasks.size > 1 && points.tasks.any { it.range != null }) {
            Column {
                points.tasks.forEachIndexed { index, task ->
                    if (index > 0) HorizontalDivider()
                    Row(
                        Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {},
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            writingTaskName(task.writingTask?.toName(), task.name),
                            Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        PointsValue(task.range?.low, task.range?.high, task.max, decimals = decimals)
                    }
                }
            }
        }
    }
}

/** A measure's latest answers that assessed it, so a question without it leaves no gap or blank. */
private class TrendMeasure(
    val label: String,
    values: List<Double?>,
    val last: @Composable (Double) -> String,
) {
    val values = values.filterNotNull().takeLast(TREND_SAMPLES)
}

@Composable
private fun WrittenTrend(written: WrittenPracticeSubjectsInner) {
    val locale = currentLocale()
    val percent: @Composable (Double) -> String = { formatPercent(it, locale) }
    val measures =
        listOf(
            TrendMeasure(stringResource(R.string.essay_content), written.trend.map { it.contentShare }, percent),
            TrendMeasure(stringResource(R.string.goalcontent_written_presentation), written.trend.map { it.presentationShare }, percent),
            TrendMeasure(stringResource(R.string.essay_language_errors), written.trend.map { it.errors.toDouble() }) {
                pluralStringResource(R.plurals.essay_errors, it.toInt(), it.toInt())
            },
        ).filter { it.values.isNotEmpty() }

    Column(Modifier.padding(horizontal = PAGE_PADDING)) {
        measures.forEachIndexed { index, measure ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(measure.label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                TrendBars(measure.values)
                Text(
                    measure.last(measure.values.last()),
                    Modifier.sizeIn(minWidth = 64.dp),
                    textAlign = TextAlign.End,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
    }
}

/** One small bar per answer, oldest first, the latest in full color, each against the highest. */
@Composable
private fun TrendBars(values: List<Double>) {
    val shares = writtenTrendBarShares(values)
    if (shares.isEmpty()) return
    val green = MaterialTheme.colorScheme.tertiary

    Row(Modifier.height(BAR_HEIGHT), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
        shares.forEachIndexed { index, share ->
            Box(
                Modifier
                    .width(6.dp)
                    .height(BAR_HEIGHT * share)
                    .clip(RoundedCornerShape(2.dp))
                    .background(if (index == shares.lastIndex) green else green.copy(alpha = OLDER_ALPHA)),
            )
        }
    }
}

internal fun writtenTrendBarShares(values: List<Double>): List<Float> {
    if (values.size < 2) return emptyList()

    val peak = maxOf(1.0, values.max())
    return values.map { maxOf(MIN_BAR_SHARE, (it / peak).toFloat()) }
}

private const val TREND_SAMPLES = 4
private const val MIN_BAR_SHARE = 0.2f
private const val OLDER_ALPHA = 0.4f
private val BAR_HEIGHT = 20.dp
