package com.zoonk.android.feature.activities.geometry

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPlaceHandle
import com.zoonk.android.feature.activities.ActivityPlaceTrack
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.PlaceOrientation
import com.zoonk.android.feature.activities.axisTitle
import com.zoonk.android.feature.activities.drawPlotAxes
import com.zoonk.android.feature.activities.fittedPlotTicks
import com.zoonk.android.feature.activities.numericAnswer
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.components.LinearScale
import com.zoonk.android.ui.components.TICK_LABEL_GAP
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LessonStepAnswerActivityAnswerCurveShift
import com.zoonk.api.models.PlayableLibraryStepActivityContentLineCrossingFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentLineCrossingFieldsLinesInner
import com.zoonk.api.models.PlayableLibraryStepActivityContentLineCrossingFieldsShift.Direction
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerCurveShiftValue as CurveShiftAnswerValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentLineCrossingValue as LineCrossingContent

val lineCrossingRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_geometry_badge_move_curve, R.drawable.ic_swap_horiz) },
        canvas = { LineCrossingActivity(it) },
        showsData = { true },
        explain = ActivityExplain({ !it.isCorrect }) { LineCrossingExplain(it) },
    )

private typealias LineCrossingFields = PlayableLibraryStepActivityContentLineCrossingFields
private typealias FieldLine = PlayableLibraryStepActivityContentLineCrossingFieldsLinesInner

private fun curveShiftAnswer(
    curve: String,
    offset: Double,
    axis: PlaceOrientation,
): ActivityAnswer? {
    if (offset == 0.0) return null
    val direction = LessonStepAnswerActivityAnswerCurveShift.Direction.valueOf(LineCrossingModel.direction(offset, axis).name)
    return CurveShiftAnswerValue(
        LessonStepAnswerActivityAnswerCurveShift(curve, direction, LessonStepAnswerActivityAnswerCurveShift.Kind.CURVE_SHIFT),
    )
}

private val ActivityAnswer?.curveShift get() = (this as? CurveShiftAnswerValue)?.value

private fun FieldLine.line() = Line(intercept, slope)

/** A curve shift doesn't say how far the line moved, so a given one starts at the real shift's size. */
@Composable
private fun LineCrossingActivity(props: ActivityProps) {
    val content = (props.content as LineCrossingContent).value
    val fields = content.fields
    val (first, second) = fields.lines.takeIf { it.size == 2 } ?: return
    val axis = LineCrossingModel.axis(fields.shift.direction)
    val realOffset = LineCrossingModel.offset(fields.shift.direction, fields.shift.amount)
    val realOffsetOf = { line: FieldLine -> if (line.id == fields.shift.line) realOffset else 0.0 }
    val chart = LineCrossingModel.slides(fields.shift.amount, axis, fields.lines.map { it.line() }, fields.lines.map(realOffsetOf))
    val given = props.answer.curveShift
    var movedId by rememberSaveable { mutableStateOf(given?.curve) }
    var movedBy by rememberSaveable {
        mutableDoubleStateOf(
            given?.let { answer ->
                chart.slides.getOrNull(fields.lines.indexOfFirst { it.id == answer.curve })?.let {
                    LineCrossingModel.restoredOffset(fields.shift.amount, Direction.valueOf(answer.direction.name), it.range)
                }
            } ?: 0.0,
        )
    }
    val offsetOf = { line: FieldLine -> if (line.id == movedId) movedBy else 0.0 }
    val crossingWith = { offset: (FieldLine) -> Double ->
        LineCrossingModel.crossing(
            LineCrossingModel.moved(first.line(), offset(first), axis),
            LineCrossingModel.moved(second.line(), offset(second), axis),
        )
    }
    val before = crossingWith { 0.0 }
    val after = crossingWith(offsetOf)
    val moved = movedBy != 0.0
    val yChange = LineCrossingModel.change(before.y, after.y)
    val xChange = LineCrossingModel.change(before.x, after.x)
    val shifted = fields.lines.firstOrNull { it.id == fields.shift.line }
    val showsAnswer = props.isChecked && fields.lines.any { offsetOf(it) != realOffsetOf(it) }
    val numeric = content.check as? NumericCheckValue
    val readsX = numeric?.value?.output == "x"
    // Each change is a label and a value, not a sentence, so TalkBack pauses between them on a line of its own.
    val changes = listOf(changeText(fields.yLabel, yChange), changeText(fields.xLabel, xChange)).joinToString("\n")
    val locale = currentLocale()

    fun move(
        line: FieldLine,
        offset: Double,
    ) {
        movedId = line.id
        movedBy = offset
        when (content.check) {
            is InteractionCheckValue -> {
                props.onAnswerChange(curveShiftAnswer(line.id, offset, axis))
            }

            is NumericCheckValue -> {
                val point = crossingWith { if (it.id == line.id) offset else 0.0 }
                props.onAnswerChange(numericAnswer(if (readsX) point.x else point.y))
            }

            else -> {}
        }
    }

    val description =
        listOfNotNull(
            stringResource(R.string.activities_geometry_line_description, first.label, second.label, fields.yLabel, fields.xLabel),
            if (moved) {
                joinSentences(movedText(first, offsetOf(first), axis), movedText(second, offsetOf(second), axis), changes)
            } else {
                stringResource(R.string.activities_geometry_line_unmoved)
            },
            props.expected.numericValue?.takeIf { props.isChecked && numeric != null }?.let {
                stringResource(R.string.activities_geometry_line_new_crossing, formatAmount(it, locale))
            },
        ).joinSentences()

    ActivityCanvas(description = description) {
        RichText(fields.change, style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))

        LineCrossingChart(
            fields = fields,
            axis = axis,
            chart = chart,
            offsetOf = offsetOf,
            answerLine = shifted?.takeIf { showsAnswer }?.let { LineCrossingModel.moved(it.line(), realOffset, axis) },
            enabled = !props.isLocked,
            valueText = { line -> joinSentences(movedText(line, offsetOf(line), axis), changes) },
            onMove = ::move,
        )

        if (moved) {
            FlowRow(
                Modifier.clearAndSetSemantics {},
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ChangeRow(fields.yLabel, yChange)
                ChangeRow(fields.xLabel, xChange)
            }
        } else {
            // Checked, the drag hint keeps its room; the chart draws what happened beside the learner's line.
            ActivityCanvasLabel(
                stringResource(
                    if (axis == PlaceOrientation.Horizontal) {
                        R.string.activities_geometry_line_hint_sideways
                    } else {
                        R.string.activities_geometry_line_hint_up_down
                    },
                ),
                if (props.isChecked) Modifier.reservesRoom() else Modifier,
            )
        }
    }
}

/** Which line really moved and which way, with what the learner's own move got wrong. */
@Composable
private fun LineCrossingExplain(checked: ActivityChecked) {
    val fields = (checked.content as LineCrossingContent).value.fields
    val shifted = fields.lines.firstOrNull { it.id == fields.shift.line } ?: return
    val axis = LineCrossingModel.axis(fields.shift.direction)
    val realOffset = LineCrossingModel.offset(fields.shift.direction, fields.shift.amount)
    val answer = checked.answer.curveShift
    val feedback =
        when {
            answer == null -> null
            answer.curve != fields.shift.line -> fields.feedback.wrongLine
            answer.direction.name != fields.shift.direction.name -> fields.feedback.wrongDirection
            else -> null
        }

    ExplainLines {
        val note: (@Composable () -> Unit)? = feedback?.let { text -> @Composable { RichText(text) } }
        ExplainLine(note = note) { Text(movedText(shifted, realOffset, axis)) }
    }
}

private class ChartColors(
    val ink: Color,
    val muted: Color,
    val halo: Color,
    val right: Color,
    val rightText: Color,
    val tones: List<Color>,
)

@Composable
private fun LineCrossingChart(
    fields: LineCrossingFields,
    axis: PlaceOrientation,
    chart: ChartSlides,
    offsetOf: (FieldLine) -> Double,
    answerLine: Line?,
    enabled: Boolean,
    valueText: @Composable (FieldLine) -> String,
    onMove: (FieldLine, Double) -> Unit,
) {
    val density = LocalDensity.current
    val locale = currentLocale()
    val measurer = rememberTextMeasurer()
    val gridColor = MaterialTheme.zoonk.vizGrid
    val axisStyle = MaterialTheme.typography.labelMedium
    val lineStyle = axisStyle.copy(fontWeight = FontWeight.SemiBold)
    val colors =
        ChartColors(
            ink = MaterialTheme.colorScheme.onSurface,
            muted = MaterialTheme.colorScheme.onSurfaceVariant,
            halo = MaterialTheme.colorScheme.surface,
            right = MaterialTheme.colorScheme.tertiary,
            rightText = MaterialTheme.colorScheme.onTertiaryContainer,
            tones = listOf(MaterialTheme.zoonk.vizHighlight, MaterialTheme.zoonk.vizSecondary),
        )
    val beforeLabel = stringResource(R.string.activities_geometry_line_before)
    val whatHappened = stringResource(R.string.activities_geometry_line_what_happened)
    val lines = fields.lines.map { it.line() }
    val realOffset = LineCrossingModel.offset(fields.shift.direction, fields.shift.amount)
    val real = fields.lines.map { if (it.id == fields.shift.line) realOffset else 0.0 }
    val domain = chart.domain
    val xTicks = chart.xTicks
    val yTicks = chart.yTicks
    val yLabels = yTicks.map { it to measurer.measure(formatAmount(it, locale), axisStyle.copy(color = colors.muted)) }
    val shown = fields.lines.map { LineCrossingModel.moved(it.line(), offsetOf(it), axis) }
    val movedLines = fields.lines.filter { offsetOf(it) != 0.0 }.map { it.line() }
    val before = LineCrossingModel.crossing(lines[0], lines[1])
    val after = LineCrossingModel.crossing(shown[0], shown[1])
    val band =
        with(density) {
            measurer
                .measure("0", axisStyle)
                .size.height
                .toDp()
        } + AXIS_LABEL_GAP

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val left =
            maxOf(
                with(density) { PADDING_LEFT.toPx() },
                yLabels.maxOf { it.second.size.width } + with(density) { AXIS_LABEL_GAP.toPx() },
            )
        val right = constraints.maxWidth - with(density) { PADDING_RIGHT.toPx() }
        val yTitle = measurer.axisTitle(fields.yLabel, axisStyle.copy(color = colors.muted), right - left)
        val xTitle = measurer.axisTitle(fields.xLabel, axisStyle.copy(color = colors.muted), right - left)
        val top = yTitle.size.height + with(density) { AXIS_LABEL_GAP.toPx() }
        val bottom = top + with(density) { (PLOT_AREA * density.fontScale.coerceIn(1f, MAX_PLOT_GROWTH)).toPx() }
        val height =
            with(density) {
                val pixels = bottom + band.toPx() + xTitle.size.height + AXIS_LABEL_GAP.toPx() * 2
                pixels.toDp()
            }
        Box(Modifier.fillMaxWidth().height(height)) {
            val x = LinearScale(domain.min.x..domain.max.x, left to right)
            val y = LinearScale(domain.min.y..domain.max.y, bottom to top)
            val tickGap = with(density) { TICK_LABEL_GAP.toPx() }
            val xLabels = measurer.fittedPlotTicks(x, axisStyle.copy(color = colors.muted), tickGap) { formatAmount(it, locale) }
            val pixel = { point: Vec -> Offset(x.toPixel(point.x), y.toPixel(point.y)) }
            val segment = { line: Line ->
                val (from, to) = LineCrossingModel.segment(line, domain)
                LabelSegment(pixel(from), pixel(to))
            }
            val knob = with(density) { (KNOB_RADIUS + KNOB_STROKE / 2).toPx() }
            val fitted =
                LineCrossingModel.slides(
                    fields.shift.amount,
                    axis,
                    lines,
                    real,
                    Vec(((right - left) / density.density).toDouble(), ((bottom - top) / density.density).toDouble()),
                )
            val handles =
                fields.lines.zip(fitted.slides) { line, slide -> PlacedHandle(line, slide, pixel(slide.at(offsetOf(line)))) }
            val shownNames =
                fields.lines.mapIndexed { index, line -> LineName(line.label, colors.tones[index], shown[index], isUpper = true) } +
                    movedLines.map { LineName(beforeLabel, colors.muted, it, isUpper = false, isOptional = true) }
            val revealedNames = listOfNotNull(answerLine?.let { LineName(whatHappened, colors.rightText, it, isUpper = false) })
            val names = shownNames + revealedNames
            val texts =
                shownNames.map { measurer.measure(it.text, lineStyle) } +
                    revealedNames.map {
                        measurer.measure(
                            it.text,
                            lineStyle,
                            constraints = Constraints(maxWidth = ((right - left) / 2).toInt().coerceAtLeast(1)),
                        )
                    }
            val labels =
                names.zip(texts) { name, text ->
                    LineLabel(
                        name.isUpper,
                        segment(name.line),
                        Size(text.size.width.toFloat(), text.size.height.toFloat()),
                        name.isOptional,
                    )
                }
            val unit = density.density
            val arrows = if (movedLines.isEmpty()) emptyList() else changeArrowSegments(pixel(before), pixel(after), left, bottom, unit)
            val arrowReach = (ARROW_HEAD.value * ARROW_SPREAD + ARROW_STROKE.value / 2) * unit
            val dots = listOfNotNull(pixel(after), pixel(before).takeIf { movedLines.isNotEmpty() })
            val boxes =
                placeChartLabels(
                    area = Rect(left, top, right, bottom),
                    shown = labels.take(shownNames.size),
                    revealed = labels.drop(shownNames.size),
                    marks =
                        LabelMarks(
                            arrows =
                                arrows.map { (from, to) ->
                                    Rect(
                                        minOf(from.x, to.x),
                                        minOf(from.y, to.y),
                                        maxOf(from.x, to.x),
                                        maxOf(from.y, to.y),
                                    ).inflate(arrowReach)
                                },
                            circles =
                                handles.map { LabelCircle(it.center, knob) } +
                                    dots.map { LabelCircle(it, (DOT_RADIUS + DOT_STROKE / 2).value * unit) },
                            lines = dots.flatMap { crossingGuides(it, left, bottom) },
                        ),
                    unit = unit,
                )

            Canvas(Modifier.matchParentSize().clearAndSetSemantics {}) {
                drawPlotAxes(x, y, xLabels, yLabels, gridColor)
                drawAxes(left, right, top, bottom, colors.ink)
                drawText(yTitle, topLeft = Offset(left, 0f))
                drawText(xTitle, topLeft = Offset(right - xTitle.size.width, bottom + band.toPx() + AXIS_LABEL_GAP.toPx()))

                clipRect(left, top, right, bottom) {
                    movedLines.forEach { drawSegment(segment(it), colors.muted, dashed = true) }
                    answerLine?.let { drawSegment(segment(it), colors.right, dashed = true) }
                    shown.forEachIndexed { index, line -> drawSegment(segment(line), colors.tones[index], dashed = false) }
                }
                names.forEachIndexed { index, name ->
                    boxes[index]?.let { drawLabel(texts[index], Offset(it.left, it.center.y), name.color, colors.halo, LabelAnchor.Start) }
                }
                if (movedLines.isNotEmpty()) {
                    crossingGuide(pixel(before), left, bottom, isBefore = true, colors)
                    arrows.forEach { arrow(it.from, it.to, colors.ink) }
                }
                crossingGuide(pixel(after), left, bottom, isBefore = false, colors)
            }

            val reach = with(density) { TRACK_WIDTH.toPx() / 2 }
            val along = if (axis == PlaceOrientation.Horizontal) x else y
            val nearestOffset = { slide: LineSlide, point: Offset -> slide.offsets.minBy { (pixel(slide.at(it)) - point).getDistance() } }
            handles.forEach { (line, slide) ->
                val home = pixel(slide.at(0.0))
                val spots = slide.offsets.map { pixel(slide.at(it)) }
                val track =
                    if (axis == PlaceOrientation.Horizontal) {
                        Rect(spots.minOf { it.x }, home.y - reach, spots.maxOf { it.x }, home.y + reach)
                    } else {
                        Rect(home.x - reach, spots.minOf { it.y }, home.x + reach, spots.maxOf { it.y })
                    }
                ActivityPlaceTrack(
                    track,
                    along,
                    slide.range,
                    onChange = { onMove(line, it) },
                    orientation = axis,
                    disabled = !enabled,
                    valueAt = { nearestOffset(slide, it) },
                )
            }
            handles.forEachIndexed { index, (line, slide, center) ->
                ActivityPlaceHandle(
                    center = center,
                    scale = along,
                    range = slide.range,
                    value = offsetOf(line),
                    label = stringResource(R.string.activities_geometry_line_move, line.label),
                    valueText = valueText(line),
                    onChange = { onMove(line, it) },
                    orientation = axis,
                    disabled = !enabled,
                    valueAt = { nearestOffset(slide, it) },
                ) { LineKnob(axis, colors.tones[index], colors.halo) }
            }

            // The crossings are the answer, so they show over a handle resting on them.
            Canvas(Modifier.matchParentSize().clearAndSetSemantics {}) {
                if (movedLines.isNotEmpty()) crossingDot(pixel(before), isBefore = true, colors)
                crossingDot(pixel(after), isBefore = false, colors)
            }
        }
    }
}

@Composable
private fun LineKnob(
    axis: PlaceOrientation,
    tone: Color,
    fill: Color,
) {
    Canvas(Modifier.size(KNOB_RADIUS * 2)) {
        drawCircle(fill)
        drawCircle(tone, radius = KNOB_RADIUS.toPx() - KNOB_STROKE.toPx() / 2, style = Stroke(KNOB_STROKE.toPx()))
        val chevron = CHEVRON.toPx()
        val gap = CHEVRON_GAP.toPx()
        val (cx, cy) = center
        val path =
            Path().apply {
                if (axis == PlaceOrientation.Horizontal) {
                    moveTo(cx - gap, cy - chevron)
                    relativeLineTo(-chevron, chevron)
                    relativeLineTo(chevron, chevron)
                    moveTo(cx + gap, cy - chevron)
                    relativeLineTo(chevron, chevron)
                    relativeLineTo(-chevron, chevron)
                } else {
                    moveTo(cx - chevron, cy - gap)
                    relativeLineTo(chevron, -chevron)
                    relativeLineTo(chevron, chevron)
                    moveTo(cx - chevron, cy + gap)
                    relativeLineTo(chevron, chevron)
                    relativeLineTo(chevron, -chevron)
                }
            }
        drawPath(path, tone, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

/** Main's change: an axis's value went up or down, as its arrow and its label. */
@Composable
private fun ChangeRow(
    axisLabel: String,
    change: Change,
) {
    val icon =
        when (change) {
            Change.Same -> R.drawable.ic_remove
            Change.Up -> R.drawable.ic_arrow_upward
            Change.Down -> R.drawable.ic_arrow_downward
        }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp))
        Text(changeText(axisLabel, change), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
    }
}

@Composable
private fun changeText(
    axisLabel: String,
    change: Change,
): String =
    stringResource(
        when (change) {
            Change.Down -> R.string.activities_geometry_line_axis_down
            Change.Same -> R.string.activities_geometry_line_axis_same
            Change.Up -> R.string.activities_geometry_line_axis_up
        },
        axisLabel,
    )

@Composable
private fun movedText(
    line: FieldLine,
    offset: Double,
    axis: PlaceOrientation,
): String =
    stringResource(
        if (offset == 0.0) {
            R.string.activities_geometry_line_unmoved_line
        } else {
            when (LineCrossingModel.direction(offset, axis)) {
                Direction.UNKNOWN_DEFAULT_OPEN_API -> R.string.activities_geometry_line_unmoved_line
                Direction.RIGHT -> R.string.activities_geometry_line_moved_right
                Direction.LEFT -> R.string.activities_geometry_line_moved_left
                Direction.UP -> R.string.activities_geometry_line_moved_up
                Direction.DOWN -> R.string.activities_geometry_line_moved_down
            }
        },
        line.label,
    )

private fun DrawScope.drawAxes(
    left: Float,
    right: Float,
    top: Float,
    bottom: Float,
    ink: Color,
) {
    val path =
        Path().apply {
            moveTo(left, top)
            lineTo(left, bottom)
            lineTo(right, bottom)
        }
    drawPath(path, ink.copy(alpha = AXIS_ALPHA), style = Stroke(1.5.dp.toPx()))
}

private fun DrawScope.drawSegment(
    ends: LabelSegment,
    color: Color,
    dashed: Boolean,
) {
    val dash = LINE_DASH.toPx()
    drawLine(
        color,
        ends.from,
        ends.to,
        (if (dashed) 2.dp else 3.dp).toPx(),
        StrokeCap.Round,
        pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(dash, dash)) else null,
    )
}

private fun crossingGuides(
    at: Offset,
    left: Float,
    bottom: Float,
) = listOf(LabelSegment(Offset(left, at.y), at), LabelSegment(at, Offset(at.x, bottom)))

private fun DrawScope.crossingGuide(
    at: Offset,
    left: Float,
    bottom: Float,
    isBefore: Boolean,
    colors: ChartColors,
) {
    val guide = if (isBefore) colors.muted.copy(alpha = BEFORE_GUIDE_ALPHA) else colors.ink.copy(alpha = AFTER_GUIDE_ALPHA)
    val path =
        Path().apply {
            val (horizontal, vertical) = crossingGuides(at, left, bottom)
            moveTo(horizontal.from.x, horizontal.from.y)
            lineTo(horizontal.to.x, horizontal.to.y)
            lineTo(vertical.to.x, vertical.to.y)
        }
    val dash = GUIDE_DASH.toPx()
    drawPath(path, guide, style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash))))
}

private fun DrawScope.crossingDot(
    at: Offset,
    isBefore: Boolean,
    colors: ChartColors,
) {
    val radius = DOT_RADIUS.toPx()
    if (isBefore) {
        drawCircle(colors.halo, radius, at)
        drawCircle(colors.muted, radius, at, style = Stroke(DOT_STROKE.toPx()))
    } else {
        drawCircle(colors.halo, radius + DOT_STROKE.toPx() / 2, at)
        drawCircle(colors.ink, radius - DOT_STROKE.toPx() / 2, at)
    }
}

private fun changeArrowSegments(
    before: Offset,
    after: Offset,
    left: Float,
    bottom: Float,
    unit: Float,
): List<LabelSegment> {
    val inset = ARROW_OFFSET.value * unit
    val dot = DOT_RADIUS.value * unit
    return listOf(
        LabelSegment(Offset(left + inset, before.y), Offset(left + inset, after.y)),
        LabelSegment(Offset(before.x, bottom - inset), Offset(after.x, bottom - inset)),
    ).filter { (it.to - it.from).getDistance() > dot }
}

private fun DrawScope.arrow(
    from: Offset,
    to: Offset,
    ink: Color,
) {
    val width = ARROW_STROKE.toPx()
    drawLine(ink, from, to, width)
    val length = (to - from).getDistance()
    val direction = (to - from) / length
    val back = to - direction * ARROW_HEAD.toPx()
    val side = Offset(-direction.y, direction.x) * (ARROW_HEAD.toPx() * ARROW_SPREAD)
    val head =
        Path().apply {
            moveTo((back + side).x, (back + side).y)
            lineTo(to.x, to.y)
            lineTo((back - side).x, (back - side).y)
        }
    drawPath(head, ink, style = Stroke(width, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private data class PlacedHandle(
    val line: FieldLine,
    val slide: LineSlide,
    val center: Offset,
)

private class LineName(
    val text: String,
    val color: Color,
    val line: Line,
    val isUpper: Boolean,
    val isOptional: Boolean = false,
)

private val PLOT_AREA = 192.dp
private val AXIS_LABEL_GAP = 8.dp
private val PADDING_LEFT = 22.dp
private val PADDING_RIGHT = 18.dp
private val TRACK_WIDTH = 48.dp
private val KNOB_RADIUS = LineCrossingModel.HANDLE_RADIUS.dp
private val KNOB_STROKE = LineCrossingModel.HANDLE_STROKE.dp
private val CHEVRON = 4.dp
private val CHEVRON_GAP = 2.dp
private val LINE_DASH = 5.dp
private val GUIDE_DASH = 3.dp
private val DOT_RADIUS = 6.dp
private val DOT_STROKE = 2.dp
private val ARROW_OFFSET = 10.dp
private val ARROW_HEAD = 6.dp
private val ARROW_STROKE = 2.dp
private const val ARROW_SPREAD = 0.6f
private const val MAX_PLOT_GROWTH = 1.5f
private const val AXIS_ALPHA = 0.4f
private const val BEFORE_GUIDE_ALPHA = 0.5f
private const val AFTER_GUIDE_ALPHA = 0.6f
