package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.BandScale
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.MockResult
import com.zoonk.api.models.MockResultAreasInner
import com.zoonk.api.models.MockResultTopicsInner
import com.zoonk.api.models.NetCalibration
import kotlin.math.roundToInt

internal fun hasBreakdown(result: MockResult): Boolean = result.areas.size > 1 || result.topics.size > 1

/**
 * Main's `MockResultBreakdown`: each area with its topics folded under it, or the topics of a one-area
 * mock, worst first. What's [opened] is kept above it, since an open book moves it to another page.
 */
@Composable
internal fun Breakdown(
    result: MockResult,
    inPoints: Boolean,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    if (result.areas.size <= 1) {
        ResultSection(stringResource(R.string.mock_result_by_topic), rows = true) {
            TopicRows(result.topics, inPoints, more = MORE_TOPICS in opened) { onToggle(MORE_TOPICS) }
        }
        return
    }

    ResultSection(stringResource(R.string.mock_result_by_area), rows = true) {
        Column {
            result.areas.sortedWith(widestFirst).forEachIndexed { index, area ->
                if (index > 0) HorizontalDivider()
                AreaRow(area, result.topics.filter { it.area == area.name }, inPoints, opened, onToggle)
            }
        }
    }
}

@Composable
internal fun ResultSection(
    title: String,
    rows: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(if (rows) 0.dp else 8.dp)) {
        SectionHeader(title)
        content()
    }
}

@Composable
private fun AreaRow(
    area: MockResultAreasInner,
    topics: List<MockResultTopicsInner>,
    inPoints: Boolean,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    val score =
        area.score?.let { scoreRange(it.low, it.high) }
            ?: tallyOf(area.correct, area.total, area.points?.earned, area.points?.asked, inPoints)
    val key = "$AREA${area.name}"
    val open = key in opened
    val folds = topics.isNotEmpty()

    Column {
        ListRow(
            headline = { Text(area.name, fontWeight = FontWeight.Medium) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = if (folds) ({ onToggle(key) }) else null,
            expanded = open.takeIf { folds },
            meta = {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    area.score?.let { BandScale(it.low, it.high, it.scale.min, it.scale.max, Modifier.width(AREA_BAND_WIDTH)) }
                    Text(score, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.zoonkType.data)
                }
            },
        )
        if (open) {
            Column(Modifier.padding(start = 16.dp, bottom = 8.dp)) {
                TopicRows(topics, inPoints, more = "$MORE_TOPICS${area.name}" in opened) { onToggle("$MORE_TOPICS${area.name}") }
            }
        }
    }
}

/** A subject's or a topic's tally in the headline's unit, so the rows add up to it. */
@Composable
private fun tallyOf(
    correct: Double,
    total: Long,
    earned: Double?,
    asked: Double?,
    inPoints: Boolean,
): String {
    val locale = currentLocale()
    return if (inPoints && earned != null && asked != null) {
        stringResource(R.string.mock_result_points_of, formatNumber(earned, locale), formatNumber(asked, locale))
    } else {
        rightOf(correct, total)
    }
}

/** The widest range first: the subject the estimate is least sure of. */
private val widestFirst = compareByDescending<MockResultAreasInner> { area -> area.score?.let { it.high - it.low } ?: 0.0 }

private val worstFirst =
    compareBy<MockResultTopicsInner> { it.correct.toDouble() / it.total }.thenByDescending { it.total }

@Composable
private fun TopicRows(
    topics: List<MockResultTopicsInner>,
    inPoints: Boolean,
    more: Boolean,
    onMore: () -> Unit,
) {
    val sorted = topics.sortedWith(worstFirst)
    val rest = sorted.drop(TOPICS_SHOWN)

    TopicList(sorted.take(TOPICS_SHOWN), inPoints)
    if (rest.isNotEmpty()) {
        val state = stringResource(if (more) R.string.disclosure_expanded else R.string.disclosure_collapsed)
        TextButton(onClick = onMore, modifier = Modifier.semantics { stateDescription = state }) {
            Text(pluralStringResource(R.plurals.mock_result_more_topics, rest.size, rest.size))
            Icon(
                painterResource(R.drawable.ic_expand_more),
                contentDescription = null,
                modifier = Modifier.padding(start = 4.dp).then(if (more) Modifier.rotate(HALF_TURN) else Modifier),
            )
        }
        if (more) TopicList(rest, inPoints)
    }
}

@Composable
private fun TopicList(
    topics: List<MockResultTopicsInner>,
    inPoints: Boolean,
) {
    Column {
        topics.forEachIndexed { index, topic ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 40.dp)
                    .padding(vertical = 8.dp)
                    .semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    topic.name,
                    Modifier.weight(1f),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text(
                    tallyOf(topic.correct.toDouble(), topic.total, topic.points?.earned, topic.points?.asked, inPoints),
                    style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                )
            }
        }
    }
}

private fun slowestArea(result: MockResult): Pair<MockResultAreasInner, Double>? =
    result.areas
        .mapNotNull { area -> area.targetSecondsPerQuestion?.let { area to area.secondsPerQuestion - it } }
        .maxByOrNull { it.second }
        ?.takeIf { it.second > 0 }

private enum class InsightKind { Timing, Consistency, Calibration }

internal fun hasInsights(result: MockResult): Boolean =
    slowestArea(result) != null ||
        result.unansweredAtTimeout > 0 ||
        result.coherence?.isCoherent == false ||
        (result.calibration?.unsure?.answered ?: 0) > 0

@Composable
internal fun Insights(result: MockResult) {
    ResultSection(stringResource(R.string.mock_result_insights), rows = true) {
        Column {
            val insights =
                listOfNotNull(
                    InsightKind.Timing.takeIf { slowestArea(result) != null || result.unansweredAtTimeout > 0 },
                    InsightKind.Consistency.takeIf { result.coherence?.isCoherent == false },
                    InsightKind.Calibration.takeIf { (result.calibration?.unsure?.answered ?: 0) > 0 },
                )
            insights.forEachIndexed { index, insight ->
                if (index > 0) HorizontalDivider()
                when (insight) {
                    InsightKind.Timing -> TimingInsight(result)
                    InsightKind.Consistency -> ConsistencyInsight(result)
                    InsightKind.Calibration -> CalibrationInsight(result)
                }
            }
        }
    }
}

@Composable
private fun Insight(
    icon: Int,
    title: String,
    lines: List<String>,
) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        val titleStyle = MaterialTheme.typography.titleSmall
        Icon(
            painterResource(icon),
            contentDescription = null,
            modifier = Modifier.size(with(LocalDensity.current) { titleStyle.lineHeight.toDp() }),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, Modifier.semantics { heading() }, style = titleStyle)
            lines.forEach {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun TimingInsight(result: MockResult) {
    val locale = currentLocale()
    val slowest = slowestArea(result)?.first
    val left = result.unansweredAtTimeout.toInt()

    Insight(
        R.drawable.ic_timer,
        stringResource(R.string.mock_result_timing),
        listOfNotNull(
            slowest?.let {
                val seconds = it.secondsPerQuestion.roundToInt()
                pluralStringResource(
                    R.plurals.mock_result_timing_area,
                    seconds,
                    seconds,
                    it.name,
                    formatNumber((it.targetSecondsPerQuestion ?: 0.0).roundToInt().toDouble(), locale),
                )
            },
            left.takeIf { it > 0 }?.let { pluralStringResource(R.plurals.mock_result_left_at_timeout, it, it) },
        ),
    )
}

@Composable
private fun ConsistencyInsight(result: MockResult) {
    val coherence = result.coherence ?: return
    val easy = coherence.easyWrong.toInt()

    Insight(
        R.drawable.ic_balance,
        stringResource(R.string.mock_result_easy_questions),
        listOf(pluralStringResource(R.plurals.mock_result_easy_missed, easy, easy)),
    )
}

@Composable
private fun CalibrationInsight(result: MockResult) {
    val calibration = result.calibration ?: return
    val sure = calibration.sure
    val unsure = calibration.unsure
    val gain = calibration.blankingGain

    Insight(
        R.drawable.ic_bookmark,
        stringResource(R.string.mock_result_unsure_answers),
        listOfNotNull(
            stringResource(
                R.string.mock_result_calibration_detail,
                pluralStringResource(R.plurals.mock_result_right_of, sure.right.toInt(), sure.right.toInt(), sure.answered.toInt()),
                pluralStringResource(R.plurals.mock_result_right_of, unsure.right.toInt(), unsure.right.toInt(), unsure.answered.toInt()),
            ),
            when (calibration.advice) {
                NetCalibration.Advice.UNKNOWN_DEFAULT_OPEN_API -> {
                    null
                }

                NetCalibration.Advice.BLANK_UNSURE -> {
                    pointsText(
                        R.plurals.mock_result_blank_gain,
                        R.string.mock_result_blank_gain_decimal,
                        gain,
                        formatNumber(gain, currentLocale()),
                    )
                }

                NetCalibration.Advice.KEEP_ANSWERING -> {
                    stringResource(R.string.mock_result_keep_answering)
                }

                null -> {
                    null
                }
            },
        ),
    )
}

private const val TOPICS_SHOWN = 5
private const val HALF_TURN = 180f

private const val AREA = "area:"
private const val MORE_TOPICS = "more:"

private val AREA_BAND_WIDTH = 80.dp
