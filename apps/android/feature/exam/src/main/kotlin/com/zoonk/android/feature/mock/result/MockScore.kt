package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.ui.components.BandScale
import com.zoonk.android.ui.components.DisclosureRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockResult
import com.zoonk.api.models.MockScoreNotes
import com.zoonk.api.models.WrittenPartPoints
import kotlin.math.roundToInt

/**
 * Main's score step: how it went in one number and one sentence, the day's moment, then what supports
 * the number ([summary], where no aside holds it) and the questions to review.
 */
@Composable
internal fun ScoreStep(
    view: MockExam,
    result: MockResult,
    summary: (@Composable () -> Unit)?,
    review: (@Composable () -> Unit)?,
) {
    val verdict = verdict(view, result)

    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        ScoreHeader(view, result)
        verdict?.let { Text(it, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium) }
        val points = result.points
        if (!points?.written.isNullOrEmpty()) {
            Column {
                if (view.scoreNotes.total != null && view.scoreNotes.counts == MockScoreNotes.Counts.RAW_POINTS) {
                    SectionHeader(stringResource(R.string.mock_result_raw_points))
                }
                val rows =
                    testRows(points).filter {
                        (result.irt == null && view.scoreNotes.total != null) ||
                            (it.name != null && it.met == false)
                    }
                val written = points.written.orEmpty()
                val first = written.firstOrNull { it.standing == WrittenPartPoints.Standing.BELOW }
                first?.let { WrittenRowItem(it) }
                rows.forEachIndexed { index, row ->
                    if (index > 0 || first != null) HorizontalDivider()
                    TestRowItem(row, points.parts.isEmpty(), meter = true)
                }
                written.filterNot { it === first }.forEachIndexed { index, part ->
                    if (index > 0 || rows.isNotEmpty() || first != null) HorizontalDivider()
                    WrittenRowItem(part)
                }
            }
        }
    }
    summary?.invoke()
    review?.invoke()
}

/** Main's `MockResultDetails`: every table and caveat behind the score, for the learner who asks. */
@Composable
internal fun ScoreDetails(
    view: MockExam,
    result: MockResult,
    about: List<String>,
) {
    Column(verticalArrangement = Arrangement.spacedBy(32.dp)) {
        result.points?.takeIf { hasTestRows(it) }?.let { PointsByTest(it, view.scoreNotes) }
        PassMarks(view)
        if (hasInsights(result)) Insights(result)
        if (about.isNotEmpty() || view.sizeSource.pastEdition != null) {
            ResultSection(stringResource(R.string.mock_result_about_title)) { MockAbout(view, about) }
        }
    }
}

internal fun hasDetails(
    view: MockExam,
    result: MockResult,
    about: List<String>,
): Boolean =
    hasTestRows(result.points) ||
        view.passMarks != null || view.scoreNotes.scale?.passScore != null ||
        hasInsights(result) ||
        about.isNotEmpty() ||
        view.sizeSource.pastEdition != null

/** One sentence on what the number means for the learner's next days, or nothing: the subjects core names. */
@Composable
private fun verdict(
    view: MockExam,
    result: MockResult,
): String? {
    result.points?.let { points ->
        testRows(points).firstOrNull { it.met == false }?.let {
            val objective = if (points.parts.isEmpty()) R.string.plan_written_objective else R.string.mock_result_tests_together
            return stringResource(R.string.mock_result_below_minimum, it.name ?: stringResource(objective))
        }
        if (points.written.orEmpty().any { it.standing == WrittenPartPoints.Standing.BELOW }) return null
    }
    if (reachedEveryMinimum(result.points)) return stringResource(R.string.mock_result_every_minimum)
    val best = view.verdict?.strongest
    val worst = view.verdict?.weakest
    return when {
        best != null && worst != null -> stringResource(R.string.mock_result_strongest, best, worst)
        best != null -> stringResource(R.string.mock_result_strongest_only, best)
        worst != null -> stringResource(R.string.mock_result_work_on, worst)
        else -> null
    }
}

/** A [range] reads as one number with "estimated" as its unit; [minimum] only beside a score in the points it's set in. */
private data class Score(
    val label: String?,
    val value: String,
    val range: Boolean = false,
    val minimum: String? = null,
)

@Composable
private fun score(
    view: MockExam,
    result: MockResult,
): Score {
    val locale = currentLocale()
    val points = result.points
    val irt = result.irt
    val net = result.net

    return when {
        irt != null -> {
            Score(null, stringResource(R.string.mock_result_range_estimated, scoreRange(irt.low, irt.high)), range = true)
        }

        points != null && view.scoreNotes.counts != MockScoreNotes.Counts.RIGHT_ANSWERS -> {
            Score(
                stringResource(
                    if (view.scoreNotes.counts ==
                        MockScoreNotes.Counts.RAW_POINTS
                    ) {
                        R.string.mock_result_raw_points
                    } else {
                        R.string.mock_result_points
                    },
                ),
                stringResource(R.string.mock_result_points_of, formatNumber(points.earned, locale), formatNumber(points.asked, locale)),
                minimum = points.minimum?.let { minimumLine(it) },
            )
        }

        net != null -> {
            Score(stringResource(R.string.mock_result_net_score, net.max.toInt()), formatNumber(net.net, locale))
        }

        else -> {
            Score(
                stringResource(R.string.mock_result_right_answers),
                rightOf(result.correct, result.total),
            )
        }
    }
}

@Composable
internal fun scoreRange(
    low: Double,
    high: Double,
): String {
    val locale = currentLocale()
    if (low == high) return formatNumber(low, locale)
    return stringResource(R.string.mock_result_range, formatNumber(low, locale), formatNumber(high, locale))
}

/** A score in a readout's numbers, its words and dash as large as they are ("16 of 28", "610–680"), as main's headline draws it. */
@Composable
internal fun ScoreNumber(text: String) {
    Text(
        text,
        style =
            MaterialTheme.typography.displayMedium
                .withTabularFigures()
                .copy(fontWeight = FontWeight.SemiBold),
    )
}

/** "41.5 of 60": partial credit reads to the hundredth. */
@Composable
internal fun rightOf(
    correct: Double,
    total: Long,
): String = stringResource(R.string.mock_result_of, formatNumber(correct, currentLocale()), total.toInt())

@Composable
private fun ScoreHeader(
    view: MockExam,
    result: MockResult,
) {
    val score = score(view, result)
    val title = mockTitle(view.number)
    val points = result.points
    val mixed = !points?.written.isNullOrEmpty()
    val scale = view.scoreNotes.scale
    val converted = scale?.score
    val total = view.scoreNotes.total
    val combined = mixed && result.irt == null && total != null
    val shown =
        when {
            !combined -> {
                score.value
            }

            converted != null -> {
                val value = scale.range?.let { scoreRange(it.low, it.high) } ?: formatNumber(converted, currentLocale())
                stringResource(R.string.mock_result_points_of, value, formatNumber(scale.max, currentLocale()))
            }

            else -> {
                stringResource(R.string.mock_result_points_of, scoreRange(total.low, total.high), formatNumber(total.max, currentLocale()))
            }
        }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // The mock's name is the top bar's, so TalkBack reads it with the number the heading shows.
        Column(
            Modifier
                .clearAndSetSemantics {
                    heading()
                    contentDescription = "$title, $shown"
                }.stepHeading(),
        ) {
            when {
                score.range -> {
                    Readout(score.value, style = MaterialTheme.typography.displayMedium)
                }

                else -> {
                    ScoreNumber(shown)
                }
            }
        }
        result.irt?.let { irt ->
            val previous = result.previous?.takeIf { result.points == null && result.net == null && (irt.score - it).roundToInt() > 0 }
            BandScale(
                irt.low,
                irt.high,
                irt.scale.min,
                irt.scale.max,
                Modifier.fillMaxWidth().padding(top = 8.dp),
                page = true,
                previous = previous,
            )
            if (previous != null) {
                val last = stringResource(R.string.mock_chooser_last_mock)
                val locale = currentLocale()
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(2.dp, 12.dp).background(MaterialTheme.colorScheme.onSurface))
                    Text(
                        "$last ${formatNumber(previous, locale)}",
                        Modifier.weight(1f, fill = false),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text(
                        "+${formatNumber((irt.score - previous).roundToInt().toDouble(), locale)}",
                        color = MaterialTheme.colorScheme.tertiary,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            var expanded by rememberSaveable { mutableStateOf(false) }
            DisclosureRow(
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                title = listOfNotNull(view.examName, stringResource(R.string.exam_scoring_title)).factsLine(),
                expanded = expanded,
                onExpandedChange = { expanded = it },
                leading = null,
            ) {
                Text(stringResource(R.string.mock_result_range_help), style = MaterialTheme.typography.bodyMedium)
            }
        }
        val objective =
            result.points?.takeIf { !it.written.isNullOrEmpty() }?.let {
                stringResource(if (it.parts.size > 1) R.string.mock_result_tests_together else R.string.plan_written_objective)
            }
        if (!combined && objective != null && score.minimum != null && points != null) {
            ObjectiveMeter(points.earned, points.asked, points.minimum)
        }
        val facts =
            if (combined) {
                listOfNotNull(
                    stringResource(R.string.mock_chooser_full_exam),
                    stringResource(R.string.plan_estimated_score),
                    score.label.takeIf { converted == null && view.scoreNotes.counts == MockScoreNotes.Counts.RAW_POINTS },
                )
            } else {
                listOfNotNull(objective, score.label, score.minimum)
            }
        facts.takeIf { it.isNotEmpty() }?.let {
            Text(it.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        scale?.takeUnless { combined }?.let { scale ->
            scale.score?.let { converted ->
                val locale = currentLocale()
                val shown = scale.range?.let { scoreRange(it.low, it.high) } ?: formatNumber(converted, locale)
                FlowRow(
                    horizontalArrangement =
                        Arrangement.spacedBy(
                            12.dp,
                        ),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    modifier =
                        Modifier.semantics(mergeDescendants = true) {
                        },
                ) {
                    Text(
                        stringResource(R.string.plan_estimated_score),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.alignByBaseline(),
                    )
                    Text(
                        stringResource(R.string.mock_result_points_of, shown, formatNumber(scale.max, locale)),
                        style = MaterialTheme.typography.titleLarge.withTabularFigures(),
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.alignByBaseline(),
                    )
                }
            }
        }
        Delta(result)
    }
}

/**
 * What the learner gained since the last mock, for scores on the exam's scale or net of penalties: the header's
 * quietest line; a lower score says nothing. `previous` measures net answers, never points, so a points headline has none.
 */
@Composable
private fun Delta(result: MockResult) {
    if (result.points != null) return
    val current = result.net?.net ?: return
    val previous = result.previous ?: return
    val change = (current - previous).roundToInt()
    if (change <= 0) return
    val number = formatNumber(change.toDouble(), currentLocale())
    val style = MaterialTheme.typography.bodySmall.withTabularFigures()

    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(
            painterResource(R.drawable.ic_trending_up),
            contentDescription = null,
            modifier = Modifier.size(with(LocalDensity.current) { style.lineHeight.toDp() }),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            stringResource(R.string.mock_result_up, number),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = style,
        )
    }
}

private data class AnswerCounts(
    val right: Double,
    val wrong: Double,
    val partial: Long,
    val blank: Long,
)

/** Net scores count each kind of answer; an estimated score shows them too, since blanks count as wrong there. */
private fun answerCounts(result: MockResult): AnswerCounts? {
    result.net?.let { return AnswerCounts(it.right.toDouble(), it.wrong.toDouble(), it.partial, it.blank) }
    if (result.irt == null) return null
    return AnswerCounts(result.correct, result.total - result.correct - result.blank, 0, result.blank)
}

internal fun hasAnswerCounts(result: MockResult): Boolean = answerCounts(result) != null || (result.net == null && result.blank > 0)

/** Main's `MockResultAnswers`: how the answers went as one meter, each part named with its count under it. */
@Composable
internal fun AnswerMeter(result: MockResult) {
    val counts = answerCounts(result)
    val locale = currentLocale()
    val right = MaterialTheme.colorScheme.tertiary
    val wrong = MaterialTheme.colorScheme.error
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        counts?.let {
            val parts =
                listOfNotNull(
                    AnswerPart(R.string.mock_result_count_right, it.right, right),
                    AnswerPart(R.string.mock_result_count_wrong, it.wrong, wrong),
                    AnswerPart(R.string.mock_result_count_partly_right, it.partial.toDouble(), quiet).takeIf { part -> part.count > 0 },
                    AnswerPart(R.string.mock_result_count_blank, it.blank.toDouble(), null).takeIf { part -> part.count > 0 },
                )
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                MeterParts(
                    parts.filter { part -> part.count > 0 }.map { part ->
                        MeterPart(part.color?.let { color -> MeterPart.Fill.Solid(color) } ?: MeterPart.Fill.Track, part.count.toFloat())
                    },
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    parts.forEach { part -> AnswerLegendItem(part, formatNumber(part.count, locale), quiet) }
                }
            }
        }
        if (result.net == null && result.blank > 0) NoteLines(listOf(stringResource(R.string.mock_result_blank_wrong)))
    }
}

/** A blank answer has no [color]: its part is the meter's track and its dot a ring. */
private class AnswerPart(
    val label: Int,
    val count: Double,
    val color: Color?,
)

@Composable
private fun AnswerLegendItem(
    part: AnswerPart,
    value: String,
    ring: Color,
) {
    Row(
        Modifier.semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(8.dp).then(
                part.color?.let { Modifier.background(it, CircleShape) } ?: Modifier.border(1.dp, ring, CircleShape),
            ),
        )
        Text(value, style = MaterialTheme.zoonkType.data)
        Text(stringResource(part.label), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun PassMarks(view: MockExam) {
    val marks = view.passMarks
    val scale = view.scoreNotes.scale
    if (marks == null && scale?.passScore == null) return

    ResultSection(stringResource(R.string.mock_result_to_pass)) {
        scale?.passScore?.let {
            val locale = currentLocale()
            Text(
                stringResource(R.string.mock_result_points_of, formatNumber(it, locale), formatNumber(scale.max, locale)),
                style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                fontWeight = FontWeight.Medium,
            )
        }
        marks?.texts?.forEach {
            Text(
                AnnotatedString(it, SpanStyle(localeList = LocaleList(marks.language))),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
internal fun NoteLines(lines: List<String>) {
    if (lines.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        lines.forEach { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
    }
}
