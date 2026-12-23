package com.zoonk.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.withTabularFigures
import kotlin.math.roundToInt

/**
 * Material's end dot stays off: a blue dot is the learner's place. Hidden from TalkBack, since
 * the words beside a meter say its number, unless `contentDescription` names it.
 */
@Composable
fun Meter(
    share: Float,
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.tertiary,
    height: Dp = METER_HEIGHT,
    contentDescription: String? = null,
) {
    LinearProgressIndicator(
        // A share that reads as 0% draws nothing: Material's round cap would paint a whole dot for it.
        progress = { share.coerceIn(0f, 1f).takeIf { it >= HALF_PERCENT } ?: 0f },
        modifier =
            modifier
                .fillMaxWidth()
                .height(height)
                .meterSemantics(contentDescription),
        color = color,
        trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
        // Main's meter is one track with its fill in it, no gap between them as Material draws.
        gapSize = 0.dp,
        drawStopIndicator = {},
    )
}

/** One line of [MeasureRows]: what's measured, its [share] on the meter and its [value] in words. */
@Immutable
data class Measure(
    val name: String,
    val share: Float,
    val value: String,
)

/**
 * A list of measures (an essay's criteria, an exam's areas): each name, its share on a meter and its value at the
 * row's end, on hairlines. Every value takes the widest one's room and every meter one width, so the bars share
 * their edges whatever each value reads.
 */
@Composable
fun MeasureRows(
    measures: List<Measure>,
    modifier: Modifier = Modifier,
) {
    val valueStyle = MaterialTheme.typography.labelMedium.withTabularFigures()
    val measurer = rememberTextMeasurer()
    val valueWidth =
        with(LocalDensity.current) {
            measures.maxOfOrNull { measurer.measure(it.value, valueStyle, softWrap = false).size.width }?.toDp()
                ?: 0.dp
        }

    Column(modifier) {
        measures.forEachIndexed { index, measure ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(measure.name, Modifier.weight(1f).padding(vertical = 12.dp), style = MaterialTheme.typography.bodyMedium)
                Meter(measure.share, Modifier.width(MEASURE_METER_WIDTH))
                Text(measure.value, Modifier.width(valueWidth), style = valueStyle, textAlign = layoutEnd(), softWrap = false)
            }
        }
    }
}

private val MEASURE_METER_WIDTH = 72.dp

@Immutable
data class MeterPart(
    val fill: Fill,
    val weight: Float = 1f,
    /** A part the learner can't start, such as a lesson past the free ones: hatched on the track. */
    val hatched: Boolean = false,
) {
    sealed interface Fill {
        data object Track : Fill

        /** Nothing drawn: only the part's room. */
        data object Space : Fill

        data class Outline(
            val color: Color,
        ) : Fill

        /** [share] (0 to 1) of it is done: the session's current block. */
        data class Place(
            val share: Float = 0f,
        ) : Fill

        /** [share] (0 to 1) of it filled, from the start. */
        data class Solid(
            val color: Color,
            val share: Float = 1f,
        ) : Fill
    }
}

/** A meter's place while its value is still being measured: a [Skeleton] the meter's height, across its width. */
@Composable
fun MeterSkeleton(modifier: Modifier = Modifier) {
    Skeleton(modifier.fillMaxWidth().height(METER_HEIGHT), CircleShape)
}

/**
 * Main's `MeterParts`, hidden from TalkBack like `Meter`. [part] lays each part's own control over
 * it, as wide as the part and centered on the bar, so it can stand taller than the bar to be tapped.
 */
@Composable
fun MeterParts(
    parts: List<MeterPart>,
    modifier: Modifier = Modifier,
    height: Dp = METER_HEIGHT,
    gap: Dp = GAP,
    minimumWidth: Dp = MINIMUM,
    radius: Dp = height / 2,
    contentDescription: String? = null,
    part: (@Composable (index: Int) -> Unit)? = null,
) {
    val bar = modifier.fillMaxWidth().height(height)

    if (part == null) {
        PartsCanvas(parts, gap, minimumWidth, radius, bar.meterSemantics(contentDescription))
        return
    }

    Box(bar.semantics { contentDescription?.let { this.contentDescription = it } }) {
        PartsCanvas(parts, gap, minimumWidth, radius, Modifier.matchParentSize())
        Layout(content = { parts.indices.forEach { part(it) } }, modifier = Modifier.matchParentSize()) { measurables, constraints ->
            val spans = partSpans(parts, constraints.maxWidth.toFloat(), gap.toPx(), minimumWidth.toPx())
            val placeables =
                measurables.mapIndexed {
                    index,
                    measurable,
                    ->
                    measurable.measure(Constraints.fixedWidth(spans[index].width.roundToInt()))
                }

            layout(constraints.maxWidth, constraints.maxHeight) {
                placeables.forEachIndexed { index, placeable ->
                    placeable.placeRelative(spans[index].start.roundToInt(), (constraints.maxHeight - placeable.height) / 2)
                }
            }
        }
    }
}

@Composable
private fun PartsCanvas(
    parts: List<MeterPart>,
    gap: Dp,
    minimumWidth: Dp,
    radius: Dp,
    modifier: Modifier,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val place = MaterialTheme.colorScheme.tertiary
    val hatch = MaterialTheme.colorScheme.onSurface.copy(alpha = HATCH_ALPHA)
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl

    Canvas(modifier) {
        val ring = 1.5.dp.toPx()
        val corner = CornerRadius(radius.toPx())
        val spans = partSpans(parts, size.width, gap.toPx(), minimumWidth.toPx())

        parts.forEachIndexed { index, part ->
            val (start, width) = spans[index]
            val left = if (rtl) size.width - start - width else start
            val partSize = Size(width, size.height)

            when (val fill = part.fill) {
                MeterPart.Fill.Track -> {
                    drawRoundRect(track, Offset(left, 0f), partSize, corner)
                }

                MeterPart.Fill.Space -> {}

                is MeterPart.Fill.Outline -> {
                    val line = 2.dp.toPx()
                    drawRoundRect(
                        color = fill.color,
                        topLeft = Offset(left + line / 2, line / 2),
                        size = Size(width - line, size.height - line),
                        cornerRadius = corner,
                        style = Stroke(line),
                    )
                }

                is MeterPart.Fill.Place -> {
                    val done = width * fill.share.coerceIn(0f, 1f)
                    if (done > 0f) {
                        val doneLeft = if (rtl) left + width - done else left
                        drawRoundRect(place, Offset(doneLeft, 0f), Size(done, size.height), corner)
                    }
                    drawRoundRect(
                        color = place,
                        topLeft = Offset(left + ring / 2, ring / 2),
                        size = Size(width - ring, size.height - ring),
                        cornerRadius = corner,
                        style = Stroke(ring),
                    )
                }

                is MeterPart.Fill.Solid -> {
                    val filled = width * fill.share.coerceIn(0f, 1f)
                    if (filled < width) drawRoundRect(track, Offset(left, 0f), partSize, corner)
                    if (filled > 0f) {
                        val filledLeft = if (rtl) left + width - filled else left
                        drawRoundRect(fill.color, Offset(filledLeft, 0f), Size(filled, size.height), corner)
                    }
                }
            }

            if (part.hatched) {
                val shape = Path().apply { addRoundRect(RoundRect(Rect(Offset(left, 0f), partSize), corner)) }
                val line = 1.5.dp.toPx()
                val step = 4.dp.toPx()
                clipPath(shape) {
                    var x = left - size.height
                    while (x < left + width) {
                        drawLine(hatch, Offset(x, size.height), Offset(x + size.height, 0f), line)
                        x += step
                    }
                }
            }
        }
    }
}

private const val HATCH_ALPHA = 0.22f

private data class PartSpan(
    val start: Float,
    val width: Float,
)

/** Each part's span from the bar's start, by weight. One that would be under [minimum] gets it, and the wider ones make room. */
private fun partSpans(
    parts: List<MeterPart>,
    barWidth: Float,
    gap: Float,
    minimum: Float,
): List<PartSpan> {
    val count = parts.size.coerceAtLeast(1)
    val partGap = minOf(gap, barWidth / (count * 2))
    val available = barWidth - (count - 1) * partGap
    val partMinimum = minOf(minimum, available / count)
    val weights = parts.map { it.weight.coerceAtLeast(0f) }
    var wide = weights
    var unit = 0f

    do {
        val before = wide.size
        unit = (available - (count - before) * partMinimum) / wide.sum()
        wide = wide.filter { it * unit >= partMinimum }
    } while (wide.isNotEmpty() && wide.size < before)

    var start = 0f
    return weights.map { weight ->
        val width = if (wide.isEmpty()) partMinimum else maxOf(partMinimum, weight * unit)
        PartSpan(start, width).also { start += width + partGap }
    }
}

private val METER_HEIGHT = 6.dp
private val GAP = 2.dp
private val MINIMUM = 4.dp

private fun Modifier.meterSemantics(contentDescription: String?): Modifier =
    if (contentDescription == null) {
        layoutNoWords().clearAndSetSemantics {}
    } else {
        semantics { this.contentDescription = contentDescription }
    }

private const val HALF_PERCENT = 0.005f

/**
 * Main's `MeterTick`: a notch across a bar at [share] (0 to 1) of its width, standing [TICK_OVERHANG] past it on
 * each side. Lay it over the bar at the bar's size.
 */
@Composable
fun MeterTick(
    share: Float,
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.onSurface,
) {
    Canvas(modifier) {
        val width = TICK_WIDTH.toPx()
        val overhang = TICK_OVERHANG.toPx()
        val along = size.width * share.coerceIn(0f, 1f)
        val x = if (layoutDirection == LayoutDirection.Rtl) size.width - along else along
        drawRoundRect(
            color = color,
            topLeft = Offset(x - width / 2, -overhang),
            size = Size(width, size.height + 2 * overhang),
            cornerRadius = CornerRadius(width / 2),
        )
    }
}

private val TICK_WIDTH = 2.dp
private val TICK_OVERHANG = 4.dp
