package com.zoonk.android.feature.activities

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.LinearScale
import com.zoonk.android.ui.components.TICK_LABEL_GAP
import com.zoonk.android.ui.components.fittingTicks
import com.zoonk.android.ui.components.niceTicks
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import kotlin.math.max

/** Where a template draws in an [ActivityPlot], in data units. */
class Plot internal constructor(
    private val scope: DrawScope,
    val x: LinearScale,
    val y: LinearScale,
    private val top: Float,
    private val bottom: Float,
    private val measurer: TextMeasurer,
    private val style: TextStyle,
) {
    fun at(
        x: Double,
        y: Double,
    ) = Offset(this.x.toPixel(x), this.y.toPixel(y))

    /** A line through [points], dashed in [dash]-long pieces [gap] apart when given. */
    fun line(
        points: List<Pair<Double, Double>>,
        color: Color,
        width: Dp = 3.dp,
        dash: Dp? = null,
        gap: Dp? = null,
    ) = with(scope) {
        if (points.isEmpty()) return@with
        val effect = dash?.let { PathEffect.dashPathEffect(floatArrayOf(it.toPx(), (gap ?: it).toPx())) }
        drawPath(path(points), color, style = Stroke(width.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round, pathEffect = effect))
    }

    /** The area under [points]' line, down to the plot's bottom. */
    fun area(
        points: List<Pair<Double, Double>>,
        color: Color,
    ) = with(scope) {
        if (points.isEmpty()) return@with
        val shape =
            path(points).apply {
                lineTo(at(points.last().first, 0.0).x, bottom)
                lineTo(at(points.first().first, 0.0).x, bottom)
                close()
            }
        drawPath(shape, color)
    }

    /** Dashed lines from the x axis up to a point and across to the y axis, to read both its values. */
    fun guide(
        x: Double,
        y: Double,
        color: Color,
    ) = with(scope) {
        val point = at(x, y)
        val corner =
            Path().apply {
                moveTo(point.x, bottom)
                lineTo(point.x, point.y)
                lineTo(this@Plot.x.range.first, point.y)
            }
        val dash = GUIDE_DASH.toPx()
        drawPath(corner, color, style = Stroke(GUIDE_WIDTH.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash))))
    }

    private fun path(points: List<Pair<Double, Double>>) =
        Path().apply {
            points.forEachIndexed { index, (px, py) ->
                val point = at(px, py)
                if (index == 0) moveTo(point.x, point.y) else lineTo(point.x, point.y)
            }
        }

    /** A dot ringed with [ring] so it stands out on the line under it. */
    fun dot(
        x: Double,
        y: Double,
        color: Color,
        ring: Color,
        radius: Dp = 6.dp,
    ) = with(scope) {
        val center = at(x, y)
        drawCircle(ring, radius.toPx() + DOT_RING.toPx(), center)
        drawCircle(color, radius.toPx(), center)
    }

    /** A full-height band between two x values. */
    fun band(
        from: Double,
        to: Double,
        color: Color,
    ) = with(scope) {
        val left = x.toPixel(minOf(from, to))
        val right = x.toPixel(maxOf(from, to))
        drawRect(color, Offset(left, top), Size(right - left, bottom - top))
    }

    private var previousLabel: Rect? = null

    /** Text centered on a point, or ending at it when [end], lifted by [lift] and kept inside the plot; a [halo] keeps it clear of the lines under it. */
    fun label(
        text: String,
        x: Double,
        y: Double,
        color: Color,
        lift: Dp = 12.dp,
        end: Boolean = false,
        halo: Color? = null,
        avoid: List<List<Pair<Double, Double>>> = emptyList(),
    ) = with(scope) {
        val measured = measurer.measure(text, style.copy(color = color, fontWeight = FontWeight.SemiBold))
        val point = at(x, y)
        val width = measured.size.width.toFloat()
        val height = measured.size.height.toFloat()
        val start = if (end) point.x - width else point.x - width / 2
        val bounds = if (avoid.isEmpty()) 0f to size.width else this@Plot.x.range
        var left = start.coerceIn(bounds.first, max(bounds.first, bounds.second - width))
        val gap = if (avoid.isEmpty()) MARK_GAP.toPx() else CURVE_GAP.toPx()
        var top = point.y - max(lift.toPx(), height / 2 + gap) - height / 2
        if (avoid.isNotEmpty()) {
            val segments =
                avoid.flatMap { curve ->
                    curve.map { (px, py) -> at(px, py) }.zipWithNext(::LabelSegment)
                }
            val previous = previousLabel?.inflate(4.dp.toPx())
            while (top > 0 && height > 0) {
                val box = Rect(left, top, left + width, top + height)
                if (previous?.overlaps(box) != true && segments.none { box.touches(it, gap) }) break
                top -= height / 2
            }
            top = max(0f, top)
            if (previous != null && previous.overlaps(Rect(left, top, left + width, top + height))) {
                left = if (previous.center.x < (bounds.first + bounds.second) / 2) previous.right else previous.left - width
            }
            previousLabel = Rect(left, top, left + width, top + height)
        }
        val topLeft = Offset(left, top.coerceIn(0f, max(0f, size.height - height)))
        halo?.let { drawText(measured, color = it, topLeft = topLeft, drawStyle = Stroke(HALO_WIDTH.toPx(), join = StrokeJoin.Round)) }
        drawText(measured, topLeft = topLeft, drawStyle = Fill)
    }

    /** Text that ends just before a point, beside the line that climbs to it. */
    fun labelBefore(
        text: String,
        x: Double,
        y: Double,
        color: Color,
        halo: Color,
    ) = with(scope) {
        val measured = measurer.measure(text, style.copy(color = color, fontWeight = FontWeight.SemiBold))
        val point = at(x, y)
        val left = max(0f, point.x - BESIDE.toPx() - measured.size.width)
        val top = (point.y - BESIDE.toPx() / 2 - measured.size.height * ASCENT).coerceIn(0f, max(0f, size.height - measured.size.height))
        drawText(measured, halo, Offset(left, top), drawStyle = Stroke(HALO_WIDTH.toPx(), join = StrokeJoin.Round))
        drawText(measured, topLeft = Offset(left, top), drawStyle = Fill)
    }

    /** The value to reach, as a dashed line across the plot with its [text] over the line's start. */
    fun goal(
        text: String,
        y: Double,
        color: Color,
        textColor: Color,
        halo: Color,
    ) = with(scope) {
        val (left, right) = this@Plot.x.range
        val at = this@Plot.y.toPixel(y)
        val dash = PathEffect.dashPathEffect(floatArrayOf(GOAL_DASH.toPx(), GOAL_GAP.toPx()))
        drawLine(color, Offset(left, at), Offset(right, at), GOAL_WIDTH.toPx(), pathEffect = dash)
        val measured = measurer.measure(text, style.copy(color = textColor, fontWeight = FontWeight.SemiBold))
        val topLeft = Offset(left + MARK_GAP.toPx(), max(0f, at - MARK_GAP.toPx() - measured.size.height))
        drawText(measured, halo, topLeft, drawStyle = Stroke(HALO_WIDTH.toPx(), join = StrokeJoin.Round))
        drawText(measured, topLeft = topLeft, drawStyle = Fill)
    }

    /** A bar from the plot's bottom up to [y], [width] pixels wide and centered on [x]. */
    fun bar(
        x: Double,
        y: Double,
        width: Float,
        color: Color,
    ) = with(scope) {
        val top = this@Plot.y.toPixel(y)
        drawRoundRect(
            color,
            Offset(this@Plot.x.toPixel(x) - width / 2, top),
            Size(width, bottom - top),
            CornerRadius(minOf(width * BAR_ROUNDING, MAX_BAR_RADIUS.toPx())),
        )
    }
}

/**
 * Main's `ActivityPlot`: a dashed grid with its values on the left, the x values under it, and
 * what [draw] adds in an [area] as tall as main's. Its labels grow with the font size, so the
 * margins measure them and the plot grows with them. [yTitle] names the values over the plot's
 * start and [xTitle] names the axis under its end, as main's axis titles do.
 */
@Composable
fun ActivityPlot(
    xDomain: ClosedFloatingPointRange<Double>,
    yDomain: ClosedFloatingPointRange<Double>,
    yTicks: List<Double>,
    formatY: (Double) -> String,
    formatX: (Double) -> String,
    modifier: Modifier = Modifier,
    xTicks: List<Double>? = null,
    xFallbackTicks: List<List<Double>>? = null,
    area: Dp = 148.dp,
    xTitle: String? = null,
    yTitle: String? = null,
    draw: Plot.() -> Unit,
) {
    val measurer = rememberTextMeasurer()
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val gridColor = MaterialTheme.zoonk.vizGrid
    val labelHeight =
        with(LocalDensity.current) {
            measurer
                .measure("0", style)
                .size.height
                .toDp()
        }
    val start = if (yTicks.isEmpty()) PLOT_RIGHT else plotStart(yTicks.map(formatY))
    // Under a title, the plot starts as close as main's: room for half the top value's label.
    val topRoom =
        when {
            yTicks.isEmpty() -> TOP
            yTitle != null -> maxOf(TOP, labelHeight / 2)
            else -> labelHeight + MARK_GAP
        }
    val height = topRoom + area + maxOf(MIN_BOTTOM, labelHeight + LABEL_GAP)

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(TITLE_GAP)) {
        yTitle?.let { ActivityCanvasLabel(it, Modifier.padding(start = start, end = PLOT_RIGHT)) }
        Canvas(Modifier.fillMaxWidth().height(height).clearAndSetSemantics {}) {
            val yLabels = yTicks.map { measurer.measure(formatY(it), style.copy(color = muted)) }
            val gap = LABEL_GAP.toPx()
            val left = start.toPx()
            val right = size.width - PLOT_RIGHT.toPx()
            val top = topRoom.toPx()
            val bottom = size.height - max(MIN_BOTTOM.toPx(), labelHeight.toPx() + gap)
            val x = LinearScale(xDomain, left to right)
            val y = LinearScale(yDomain, bottom to top)
            val xStyle = style.copy(color = muted)
            val bounds = 0f to size.width
            val xLabels =
                xTicks?.let { ticks ->
                    val labels = mutableMapOf<Double, TextLayoutResult>()
                    val label = { tick: Double -> labels.getOrPut(tick) { measurer.measure(formatX(tick), xStyle) } }
                    x.fittedTicks(ticks, xFallbackTicks, TICK_LABEL_GAP.toPx(), bounds) { label(it).size.width }.map { it to label(it) }
                } ?: measurer.fittedPlotTicks(x, xStyle, TICK_LABEL_GAP.toPx(), formatX)
            drawPlotAxes(x, y, xLabels, yTicks.zip(yLabels), gridColor, bounds)
            Plot(this, x, y, top, bottom, measurer, style).draw()
        }
        xTitle?.let {
            ActivityCanvasLabel(it, Modifier.fillMaxWidth().padding(start = start, end = PLOT_RIGHT), textAlign = TextAlign.End)
        }
    }
}

@Composable
internal fun plotStart(
    labels: List<String>,
    style: TextStyle = MaterialTheme.typography.labelSmall.withTabularFigures(),
): Dp {
    val measurer = rememberTextMeasurer()
    return with(LocalDensity.current) { maxOf(PLOT_TICK_ROOM, labels.maxOf { measurer.measure(it, style).size.width }.toDp() + LABEL_GAP) }
}

internal val PLOT_TICK_ROOM = 44.dp
internal val PLOT_RIGHT = 12.dp
private val TOP = 12.dp
private val TITLE_GAP = 4.dp
private val MARK_GAP = 8.dp
private val CURVE_GAP = 11.dp
private val MIN_BOTTOM = 24.dp
private val LABEL_GAP = 12.dp
private val DASH = 3.dp
private val DASH_GAP = 4.dp
private val DOT_RING = 2.5.dp
private val HALO_WIDTH = 3.dp
private val GUIDE_DASH = 3.dp
private val GUIDE_WIDTH = 1.5.dp
private val MAX_BAR_RADIUS = 3.dp
private const val BAR_ROUNDING = 0.25f
private const val ROUND_FALLBACK_TICKS = 3

internal fun DrawScope.drawPlotAxes(
    x: LinearScale,
    y: LinearScale,
    xLabels: List<Pair<Double, TextLayoutResult>>,
    yLabels: List<Pair<Double, TextLayoutResult>>,
    gridColor: Color,
    bounds: Pair<Float, Float> = x.range,
) {
    val gap = LABEL_GAP.toPx()
    val left = x.range.first
    val right = x.range.second
    val bottom = y.range.first
    val baseline = yLabels.minOfOrNull { it.first }
    val dashes = PathEffect.dashPathEffect(floatArrayOf(DASH.toPx(), DASH_GAP.toPx()))
    yLabels.forEach { (tick, label) ->
        val py = y.toPixel(tick)
        val effect = if (tick == baseline) null else dashes
        drawLine(gridColor, Offset(left, py), Offset(right, py), strokeWidth = 1.dp.toPx(), pathEffect = effect)
        drawText(label, topLeft = Offset(left - gap - label.size.width, py - label.size.height / 2))
    }
    xLabels.forEach { (tick, label) ->
        val start = x.labelSpan(tick, label.size.width, bounds).first
        drawLine(gridColor, Offset(x.toPixel(tick), bottom), Offset(x.toPixel(tick), bottom + 4.dp.toPx()), 1.dp.toPx())
        drawText(label, topLeft = Offset(start, bottom + gap))
    }
}

private fun LinearScale.labelSpan(
    tick: Double,
    width: Int,
    bounds: Pair<Float, Float> = range,
): Pair<Float, Float> {
    val start = (toPixel(tick) - width / 2f).coerceIn(bounds.first, max(bounds.first, bounds.second - width))
    return start to start + width
}

/**
 * A chart's own [ticks] when their labels ([width] each) fit where the axis draws them, otherwise the first of [fallback]
 * (sparser ones, densest first) that fits, round ticks unless the chart names its own, as main's `ActivityPlotAxisX`.
 */
internal fun LinearScale.fittedTicks(
    ticks: List<Double>,
    fallback: List<List<Double>>?,
    gap: Float,
    bounds: Pair<Float, Float> = range,
    width: (Double) -> Int,
): List<Double> {
    val choices = listOf(ticks) + (fallback ?: (ROUND_FALLBACK_TICKS downTo 1).map { niceTicks(domain, it) })
    return fittingTicks(
        domain,
        frame = { labelSpan(it, width(it), bounds) },
        values = { choices[choices.size - it].distinct().sorted() },
        count = choices.size,
        gap = gap,
    )
}

internal fun TextMeasurer.fittedPlotTicks(
    scale: LinearScale,
    style: TextStyle,
    gap: Float,
    format: (Double) -> String,
): List<Pair<Double, TextLayoutResult>> {
    val measured = mutableMapOf<Double, TextLayoutResult>()
    val selected =
        fittingTicks(scale.domain, frame = { value ->
            scale.labelSpan(value, measured.getOrPut(value) { measure(format(value), style) }.size.width)
        }, gap = gap)
    return selected.map { it to measured.getValue(it) }
}

private val BESIDE = 10.dp
private const val ASCENT = 0.8f
private val GOAL_DASH = 6.dp
private val GOAL_GAP = 4.dp
private val GOAL_WIDTH = 2.dp
