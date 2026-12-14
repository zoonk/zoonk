package com.zoonk.android.feature.activities

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.niceDomain
import com.zoonk.android.ui.components.niceTicks
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.displayDigits
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.fractionDigitsFor
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentChartReaderFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentChartReaderFields.Statistic
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentChartReaderValue as ChartReaderContent

private typealias ChartFields = PlayableLibraryStepActivityContentChartReaderFields

val chartReaderRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { ChartReaderActivity(it) },
        showsData = { true },
    )

/**
 * Measuring a span marks it and its two readings; the learner works out the change, so the measure
 * itself waits for the check, whether the question is typed or chosen. Checked, only the asked span
 * is measured; exploring, every span the learner picks is.
 */
@Composable
private fun ChartReaderActivity(props: ActivityProps) {
    val content = (props.content as ChartReaderContent).value
    val fields = content.fields
    val locale = currentLocale()
    var selected by rememberSaveable { mutableStateOf(emptyList<String>()) }
    val numeric = content.check as? NumericCheckValue
    val targetId =
        when (val check = content.check) {
            is NumericCheckValue -> {
                check.value.output ?: fields.spans.firstOrNull()?.id
            }

            is ChoiceCheckValue -> {
                check.value.output
                    ?: fields.spans
                        .firstOrNull()
                        ?.id
                        .takeIf { check.value.options.any { it.`value` != null } }
            }

            else -> {
                null
            }
        }
    val xs = fields.points.map { it.x }
    val xDomain = xs.min()..xs.max()
    val yDomain = niceDomain(fields.points.map { it.y }, includeZero = false)
    val plainX = xs.all { it == floor(it) && abs(it) < PLAIN_NUMBER_LIMIT }
    val clock = if (fields.xIsHour == true) DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(locale, "j"), locale) else null
    val hours = clock?.let { niceTicks(xDomain).filter { it == floor(it) } }
    val formatX = { value: Double ->
        if (clock !=
            null
        ) {
            LocalTime.of(value.toInt().mod(24), 0).format(clock).lowercase(locale)
        } else {
            formatNumber(value, locale, fractionDigitsFor(value), grouping = !plainX)
        }
    }
    val shown = fields.spans.filter { it.id in selected || (props.isChecked && it.id == targetId) }
    val rateUnit = numeric?.value?.unit
    val measures =
        shown
            .takeUnless { hidesAskedTotal(content.check, props.phase) }
            .orEmpty()
            .filter { !props.isChecked || targetId == null || it.id == targetId }
            .mapNotNull { span ->
                measureSpan(fields, span.id)?.let { span to formatMeasure(fields, it, locale, rateUnit) }
            }
    val accent = MaterialTheme.zoonk.vizSecondary
    val bandColor = MaterialTheme.zoonk.vizSecondarySoft
    val description =
        listOf(
            stringResource(
                R.string.activities_chart_description,
                fields.yLabel,
                fields.xLabel,
                formatAmount(pointAt(fields, xDomain.start), locale, fields.yUnit),
                formatX(xDomain.start),
                formatAmount(pointAt(fields, xDomain.endInclusive), locale, fields.yUnit),
                formatX(xDomain.endInclusive),
            ),
        ) + measures.map { (span, measure) -> stringResource(R.string.activities_chart_span, span.label, measure) }

    ActivityCanvas(description = description.joinSentences()) {
        val ink = MaterialTheme.colorScheme.onSurface
        val ring = MaterialTheme.colorScheme.surface
        val background = activityCanvasColor()
        ActivityPlot(
            xDomain = xDomain,
            yDomain = yDomain,
            yTicks = niceTicks(yDomain, AXIS_TICKS),
            formatY = { formatAmount(it, locale, compact = true) },
            formatX = formatX,
            xTicks = hours,
            xFallbackTicks = hours?.let { ticks -> listOf(ticks.filterIndexed { index, _ -> index % 2 == 0 }, ticks.take(1)) },
            xTitle = fields.xLabel,
            yTitle = fields.yLabel,
        ) {
            shown.forEach { band(it.from, it.to, bandColor) }
            line(fields.points.map { it.x to it.y }, ink, width = LINE_WIDTH)
            shown.forEach { span ->
                dot(span.from, pointAt(fields, span.from), accent, ring, radius = ENDPOINT_RADIUS)
                dot(span.to, pointAt(fields, span.to), accent, ring, radius = ENDPOINT_RADIUS)
            }
            measures.forEach { (span, measure) ->
                label(
                    measure,
                    (span.from + span.to) / 2,
                    maxOf(pointAt(fields, span.from), pointAt(fields, span.to)),
                    accent,
                    halo = background,
                )
            }
        }
        ActivitySelectGrid(fields.spans, label = stringResource(R.string.activities_chart_spans)) { span ->
            ActivityTile(
                picked = span.id in selected,
                result = null,
                enabled = !props.isLocked,
                onClick = { selected = if (span.id in selected) selected - span.id else selected + span.id },
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(span.label, textAlign = TextAlign.Center)
                    Text(
                        reading(pointAt(fields, span.from), locale, fields.yUnit) + " → " +
                            reading(pointAt(fields, span.to), locale, fields.yUnit),
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

/** A reading with the decimals it was written with, so 10.01 → 10.04 doesn't read 10 → 10. */
private fun reading(
    value: Double,
    locale: Locale,
    unit: String?,
): String {
    val own = (0..MAX_READING_DIGITS).firstOrNull { "%.${it}f".format(Locale.ROOT, value).toDouble() == value } ?: MAX_READING_DIGITS
    return formatAmount(value, locale, unit, maximumFractionDigits = maxOf(own, displayDigits(value, unit)))
}

private fun pointAt(
    fields: ChartFields,
    x: Double,
): Double = fields.points.find { it.x == x }?.y ?: 0.0

/** Core's `measureSpan`: a span's change, percent change or change per x unit. */
internal fun measureSpan(
    fields: ChartFields,
    spanId: String,
): Double? {
    val span = fields.spans.find { it.id == spanId } ?: return null
    val start = fields.points.find { it.x == span.from }?.y ?: return null
    val end = fields.points.find { it.x == span.to }?.y ?: return null
    return when (fields.statistic) {
        Statistic.UNKNOWN_DEFAULT_OPEN_API -> null
        Statistic.CHANGE -> end - start
        Statistic.RATE_PER_UNIT -> (end - start) / (span.to - span.from)
        Statistic.PERCENT_CHANGE -> if (start == 0.0) null else (end - start) / start * PERCENT
    }
}

/** A rate's unit is the numeric question's own ("clicks/second"); the chart doesn't name x's unit. */
private fun formatMeasure(
    fields: ChartFields,
    value: Double,
    locale: Locale,
    rateUnit: String?,
): String {
    val signed = { unit: String? -> formatAmount(value, locale, unit, signed = true) }
    return when (fields.statistic) {
        Statistic.PERCENT_CHANGE -> signed("%")
        Statistic.UNKNOWN_DEFAULT_OPEN_API -> ""
        Statistic.CHANGE -> signed(fields.yUnit)
        Statistic.RATE_PER_UNIT -> formatAmount(value, locale, rateUnit)
    }
}

private const val AXIS_TICKS = 3
private const val MAX_READING_DIGITS = 6
private const val PERCENT = 100
private const val PLAIN_NUMBER_LIMIT = 10_000
private val LINE_WIDTH = 2.dp
private val ENDPOINT_RADIUS = 4.5.dp
