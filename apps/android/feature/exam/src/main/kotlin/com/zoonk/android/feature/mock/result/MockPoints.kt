package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.writing.MarkedLine
import com.zoonk.android.feature.writing.MinimumLegend
import com.zoonk.android.feature.writing.RangeMeter
import com.zoonk.android.feature.writing.WrittenStandingLine
import com.zoonk.android.feature.writing.minimumPoints
import com.zoonk.android.feature.writing.minimumShare
import com.zoonk.android.feature.writing.pointsRange
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.format.pluralQuantity
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.MockPoints
import com.zoonk.api.models.MockPointsUnjudgedInner
import com.zoonk.api.models.MockScoreNotes
import com.zoonk.api.models.PointsMinimum
import com.zoonk.api.models.WrittenPartPoints
import com.zoonk.api.models.WrittenPartPointsMinimum
import kotlin.math.roundToLong

/** A test of the exam, or its objective tests together when [name] is null. */
internal data class TestRow(
    val name: String?,
    val asked: Double,
    val earned: Double,
    val max: Double?,
    val met: Boolean?,
    val minimum: PointsMinimum?,
    val projected: Double?,
    val short: Double?,
    val qualifying: Boolean,
)

/** The exam's tests in its order; the total joins them when it has a minimum of its own. */
internal fun testRows(points: MockPoints): List<TestRow> {
    val parts =
        points.parts.map {
            TestRow(it.name, it.asked, it.earned, it.max, it.met, it.minimum, it.projected, it.short, it.qualifying)
        }
    val only = parts.singleOrNull()
    if (only != null && !only.qualifying && only.asked == points.asked && only.minimum == points.minimum) return parts
    val showObjective = parts.isEmpty() && points.asked > 0 && writtenRows(points).isNotEmpty()
    val together =
        TestRow(
            null,
            points.asked,
            points.earned,
            points.max,
            points.met,
            points.minimum,
            points.projected,
            points.short,
            qualifying = false,
        ).takeIf { points.minimum != null || showObjective }
    return parts + listOfNotNull(together)
}

internal fun writtenRows(points: MockPoints): List<WrittenPartPoints> =
    points.written.orEmpty().filter {
        it.range != null ||
            it.minimum != null
    }

internal fun hasTestRows(points: MockPoints?): Boolean =
    points != null && (testRows(points).isNotEmpty() || points.unjudged.isNotEmpty() || writtenRows(points).isNotEmpty())

/**
 * True when the mock exam checked at least one minimum and every one was reached. A written part's minimum is at
 * best likely reached, so a mock with one never says every minimum was.
 */
internal fun reachedEveryMinimum(points: MockPoints?): Boolean {
    val rows = points?.let(::testRows).orEmpty()
    return rows.any { it.met == true } && rows.none { it.met == false } && points?.written.orEmpty().none { it.minimum != null }
}

/** Main's `MockResultPoints`: each test against its minimum, the whole exam's projection and the minimums it couldn't check. */
@Composable
internal fun PointsByTest(
    points: MockPoints,
    notes: MockScoreNotes,
) {
    val rows = testRows(points)
    val written = writtenRows(points)
    if (rows.isEmpty() && written.isEmpty() && points.unjudged.isEmpty()) return

    val hasRows = rows.isNotEmpty() || written.isNotEmpty()
    ResultSection(stringResource(R.string.mock_result_by_test), rows = hasRows) {
        if (hasRows) {
            Column {
                rows.forEachIndexed { index, row ->
                    if (index > 0) HorizontalDivider()
                    TestRowItem(row, points.parts.isEmpty(), meter = written.isNotEmpty())
                }
                written.forEachIndexed { index, part ->
                    if (rows.isNotEmpty() || index > 0) HorizontalDivider()
                    WrittenRowItem(part)
                }
                notes.total?.let {
                    HorizontalDivider()
                    val range = if (it.low == it.high) points(it.low) else scoreRange(it.low, it.high)
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(vertical = 12.dp).semantics(mergeDescendants = true) {
                        },
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            stringResource(
                                if (notes.counts ==
                                    MockScoreNotes.Counts.RAW_POINTS
                                ) {
                                    R.string.mock_result_raw_points
                                } else {
                                    R.string.mock_chooser_full_exam
                                },
                            ),
                            modifier = Modifier.weight(1f),
                            style = MaterialTheme.typography.bodyLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            stringResource(R.string.mock_result_points_of, range, points(it.max)),
                            style = MaterialTheme.typography.labelLarge.withTabularFigures(),
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }
        NoteLines(listOfNotNull(projectedLine(points)) + points.unjudged.map { unjudgedLine(it) })
    }
}

@Composable
internal fun ObjectiveMeter(
    earned: Double,
    max: Double,
    minimum: PointsMinimum?,
) {
    if (earned < 0 || max <= 0) return
    RangeMeter(earned, earned, max, minimumShare = minimum?.let { minimumShare(it.unit == PointsMinimum.Unit.PERCENT, it.value, max) })
}

@Composable
internal fun TestRowItem(
    row: TestRow,
    single: Boolean,
    meter: Boolean,
) {
    val lines =
        listOfNotNull(
            row.minimum?.let { minimumLine(it) },
            stringResource(R.string.mock_result_qualifying).takeIf { row.qualifying },
        )

    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .padding(vertical = 12.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    row.name ?: stringResource(if (single) R.string.plan_written_objective else R.string.mock_result_tests_together),
                    style = MaterialTheme.typography.bodyLarge,
                    fontWeight = FontWeight.Medium,
                )
                if (lines.isNotEmpty()) {
                    MarkedLine(
                        text = lines.factsLine(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        icon = R.drawable.ic_check.takeIf { row.met == true },
                    )
                }
            }
            val total = points(row.max ?: row.asked)
            Text(
                row.projected?.let { stringResource(R.string.mock_result_about_points, points(it.roundToLong().toDouble()), total) }
                    ?: stringResource(R.string.mock_result_points_of, points(row.earned), total),
                style = MaterialTheme.typography.labelLarge.withTabularFigures(),
            )
        }
        if (meter) ObjectiveMeter(row.projected ?: row.earned, row.max ?: row.asked, row.minimum)
    }
}

@Composable
internal fun WrittenRowItem(part: WrittenPartPoints) {
    val range = part.range
    val max = part.max
    val decimals = part.decimals?.toInt() ?: 0

    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .padding(vertical = 12.dp)
            .semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(part.name, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
            if (range != null && max != null) {
                Text(
                    stringResource(
                        R.string.mock_result_points_of,
                        pointsRange(range.low, range.high, decimals, headline = true),
                        points(max),
                    ),
                    style = MaterialTheme.typography.labelLarge.withTabularFigures(),
                )
            } else {
                val label = if (part.pending == true) R.string.mock_result_awaiting_grade else R.string.mock_result_written_no_estimate
                val status = listOfNotNull(stringResource(label), part.minimum?.let { minimumLine(it.toPointsMinimum()) })
                Text(status.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
        if (range != null && max != null) {
            RangeMeter(
                range.low,
                range.high,
                max,
                minimumShare = part.minimum?.let { minimumShare(it.unit == WrittenPartPointsMinimum.Unit.PERCENT, it.value, max) },
            )
            val minimum = part.minimumPoints()
            if (part.standing == WrittenPartPoints.Standing.BELOW && minimum != null) {
                MinimumLegend(stringResource(R.string.mock_result_below_points, points(minimum)))
            } else {
                WrittenStandingLine(part)
            }
        }
    }
}

private fun WrittenPartPointsMinimum.toPointsMinimum(): PointsMinimum =
    PointsMinimum(
        unit = if (unit == WrittenPartPointsMinimum.Unit.PERCENT) PointsMinimum.Unit.PERCENT else PointsMinimum.Unit.POINTS,
        value = value,
    )

/** Main's `useMinimumLine`: the least a test asks for, said the same way whether or not the mock exam reached it. */
@Composable
internal fun minimumLine(minimum: PointsMinimum): String = stringResource(R.string.mock_result_minimum, minimumText(minimum))

@Composable
private fun projectedLine(points: MockPoints): String? {
    if (!points.written.isNullOrEmpty()) return null
    val projected = points.projected ?: return null
    val max = points.max ?: return null
    return stringResource(R.string.mock_result_projected_total, points(projected.roundToLong().toDouble()), points(max))
}

@Composable
private fun unjudgedLine(entry: MockPointsUnjudgedInner): String {
    val minimum = entry.minimum
    val needed = minimumText(minimum)
    val inPercent = minimum.unit == PointsMinimum.Unit.PERCENT
    val name = entry.name

    return when {
        name == null && inPercent -> {
            stringResource(R.string.mock_result_unjudged_together_percent, needed)
        }

        name == null -> {
            pluralPoints(
                R.plurals.mock_result_unjudged_together_points,
                R.string.mock_result_unjudged_together_points_decimal,
                minimum.value,
            )
        }

        inPercent -> {
            stringResource(R.string.mock_result_unjudged_percent, name, needed)
        }

        else -> {
            pointsText(
                R.plurals.mock_result_unjudged_points,
                R.string.mock_result_unjudged_points_decimal,
                minimum.value,
                name,
                points(minimum.value),
            )
        }
    }
}

@Composable
private fun pluralPoints(
    plural: Int,
    decimal: Int,
    value: Double,
    vararg rest: String,
): String = pointsText(plural, decimal, value, points(value), *rest)

/** Polish gives decimals a form no whole number takes ("1,5 punktu"), which Android plurals can't pick. */
@Composable
internal fun pointsText(
    plural: Int,
    decimal: Int,
    value: Double,
    vararg arguments: String,
): String {
    val quantity =
        pluralQuantity((value * HUNDREDTHS).roundToLong() / HUNDREDTHS, currentLocale())
            ?: return stringResource(decimal, *arguments)
    return pluralStringResource(plural, quantity, *arguments)
}

@Composable
private fun points(value: Double): String = formatNumber(value, currentLocale())

@Composable
private fun percent(value: Double): String = formatPercent(value / WHOLE, currentLocale(), maximumFractionDigits = 1)

@Composable
private fun minimumText(minimum: PointsMinimum): String =
    if (minimum.unit == PointsMinimum.Unit.PERCENT) percent(minimum.value) else points(minimum.value)

private fun scorePercent(row: TestRow): Double = if (row.asked > 0) row.earned / row.asked * WHOLE else 0.0

private const val HUNDREDTHS = 100.0
private const val WHOLE = 100.0
