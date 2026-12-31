package com.zoonk.android.feature.activities.sorting

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.content.consume
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.CanvasAsks
import com.zoonk.android.feature.activities.LIFTED_ELEVATION
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.activities.timelineAnswer
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt
import androidx.compose.runtime.key as keyed
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheck
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentTimelineValue as TimelineContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentTimelineFields as TimelineFields

val timelineRenderer =
    ActivityRenderer(
        practice = PracticeTool(saysMiss = true),
        canvas = { TimelineActivity(it) },
        asksFirst = { (it as TimelineContent).value.check is ChoiceCheck },
        explain = ActivityExplain({ !it.isCorrect }) { TimelineExplain(it) },
    )

private data class Dated(
    val label: String,
    val year: Long,
)

/** An event on the line, at the year it shows: its own once it's placed, until then the learner's. */
private data class TrackEvent(
    val id: String,
    val label: String,
    val year: Long,
    val isPlaced: Boolean,
    val result: AnswerResult?,
)

private class TrackAxis(
    val start: Long,
    val end: Long,
    val height: Dp,
    /** Half a card's room, so a card at either end of the line sits level with its dot. */
    val inset: Dp,
) {
    fun yOf(
        year: Long,
        density: Float,
    ): Float {
        val share = yearsBetween(start, year).toFloat() / yearsBetween(start, end).coerceAtLeast(1)
        return (inset.value + share * (height - inset * 2).value) * density
    }

    fun yearAt(
        y: Float,
        density: Float,
    ): Long {
        val share = (y / density - inset.value) / (height - inset * 2).value
        return snapYear(yearIndex(start) + share.toDouble() * yearsBetween(start, end), start, end)
    }
}

@Composable
private fun TimelineActivity(props: ActivityProps) {
    if (props.isExploring) ExploredTimeline((props.content as TimelineContent).value.fields) else TimelineQuestion(props)
}

@Composable
private fun ExploredTimeline(fields: TimelineFields) {
    val formatYear = rememberYearFormat(fields.start)
    val dated = (fields.anchors.map { Dated(it.label, it.year) } + fields.events.map { Dated(it.label, it.year) }).sortedBy { it.year }

    ActivityCanvas {
        TimelineTrack(fields, anchors = dated, events = emptyList(), movable = false, formatYear = formatYear)
        TimelineGaps(dated, formatYear)
    }
}

private enum class Way { Earlier, Later }

/**
 * Events to place on a line, one at a time. One close enough goes to its real date and stays there; another says which way to move.
 */
@Composable
private fun TimelineQuestion(props: ActivityProps) {
    val content = (props.content as TimelineContent).value
    val fields = content.fields
    val events = fields.events
    val isAnswering = props.phase == ActivityPhase.Answering
    val formatYear = rememberYearFormat(fields.start)
    val middle = remember(fields) { snapYear((yearIndex(fields.start) + yearIndex(fields.end)) / 2.0, fields.start, fields.end) }
    var placed by rememberWork("placed", valid = { it in 0..events.size }) { mutableIntStateOf(0) }
    var guess by rememberWork("guess") { mutableStateOf<Long?>(null) }
    var way by rememberSaveable { mutableStateOf<Way?>(null) }
    val done = if (isAnswering) placed else events.size
    val active = events.getOrNull(done)
    val missSound = rememberMissSound()
    PracticeProgress(done, way != null)
    CanvasAsks(active != null)

    fun place() {
        val event = active ?: return
        if (props.isLocked) return
        val year = guess ?: middle
        val others = fields.anchors.map { it.year } + events.filter { it.id != event.id }.map { it.year }
        if (!isCloseTo(event.year, year, others, fields.start, fields.end)) {
            way = if (year < event.year) Way.Later else Way.Earlier
            missSound()
            return
        }
        way = null
        guess = null
        placed = done + 1
        if (placed == events.size && content.check !is ChoiceCheck) props.onComplete(timelineAnswer(events.map { it.id to it.year }))
    }

    ActivityCanvas {
        TimelineTrack(
            fields = fields,
            anchors = fields.anchors.map { Dated(it.label, it.year) },
            events =
                events.take(done + 1).mapIndexed { index, event ->
                    TrackEvent(
                        id = event.id,
                        label = event.label,
                        year = if (index < done) event.year else guess ?: middle,
                        isPlaced = index < done,
                        result =
                            when {
                                index < done -> AnswerResult.Right
                                way != null -> AnswerResult.Wrong
                                else -> null
                            },
                    )
                },
            movable = isAnswering && !props.isLocked,
            showsHand = LocalShowsHand.current && active != null,
            formatYear = formatYear,
            onMove = {
                guess = it
                way = null
            },
        )
    }
    if (isAnswering && active != null) {
        BarAction(stringResource(R.string.activities_sorting_put_it_here), onPress = { place() }, enabled = !props.isLocked)
        way?.let {
            val word = if (it == Way.Later) R.string.activities_sorting_happened_later else R.string.activities_sorting_happened_earlier
            BarResult(ToolResult(stringResource(word)))
        }
    }
}

/** Where the axis and the cards start: after the widest year on the axis, so its era always shows. */
private class TrackGutter(
    val tickRight: Dp,
) {
    val axisX = tickRight + TICK_GAP
    val cardLeft = axisX + CARD_GAP
}

@Composable
private fun rememberTrackGutter(
    start: Long,
    end: Long,
    formatYear: (Long) -> String,
): TrackGutter {
    val measurer = rememberTextMeasurer()
    val style = MaterialTheme.typography.labelSmall.withTabularFigures()
    val density = LocalDensity.current
    val widest = yearTicks(start, end).maxOfOrNull { measurer.measure(formatYear(it), style).size.width } ?: 0
    return TrackGutter(maxOf(TICK_RIGHT, with(density) { widest.toDp() }))
}

/** Main's estimate of a card's height from its longest label, so cards spread far enough apart. */
private fun cardGap(
    labels: List<String>,
    width: Dp,
    fontScale: Float,
    gutter: TrackGutter,
): Dp {
    val longest = labels.maxOfOrNull { it.length } ?: 1
    val chrome = gutter.cardLeft.value + CARD_PADDING
    val lines = ceil(longest * CHARACTER_WIDTH * fontScale / max(width.value - chrome, 1f)).toInt()
    return ((CARD_BASE + LINE_HEIGHT * max(lines, 1)) * fontScale).dp
}

@Composable
private fun rememberYearFormat(start: Long): (Long) -> String {
    val locale = currentLocale()
    val bce = stringResource(R.string.activities_sorting_year_bce)
    val ce = stringResource(R.string.activities_sorting_year_ce)
    return timelineYearFormat(start, locale, bce, ce)
}

fun timelineYearFormat(
    start: Long,
    locale: Locale,
    bce: String,
    ce: String,
): (Long) -> String =
    { year ->
        val (value, era) = yearLabel(year, start)
        val number = formatNumber(value.toDouble(), locale, grouping = false)
        when (era) {
            Era.Bce -> bce.format(number)
            Era.Ce -> ce.format(number)
            null -> number
        }
    }

@Composable
private fun TimelineTrack(
    fields: TimelineFields,
    anchors: List<Dated>,
    events: List<TrackEvent>,
    movable: Boolean,
    formatYear: (Long) -> String,
    showsHand: Boolean = false,
    onMove: (Long) -> Unit = {},
) = BoxWithConstraints(Modifier.fillMaxWidth()) {
    val gutter = rememberTrackGutter(fields.start, fields.end, formatYear)
    val labels = fields.anchors.map { it.label } + fields.events.map { it.label }
    val cardGap = cardGap(labels, maxWidth, LocalDensity.current.fontScale, gutter)
    val axis =
        TrackAxis(fields.start, fields.end, max(MIN_HEIGHT.value, cardGap.value * (labels.size + 1)).dp, inset = cardGap / 2)
    val width = maxWidth
    val density = LocalDensity.current.density
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val cardYs =
        spreadLabels(
            (anchors.map { it.year } + events.map { it.year }).map { axis.yOf(it, density) },
            gap = cardGap.value * density,
            top = axis.inset.value * density,
            bottom = (axis.height - axis.inset).value * density,
        )
    val move by rememberUpdatedState(onMove)
    val colors = trackColors()
    val description = stringResource(R.string.activities_sorting_timeline_from, formatYear(axis.start), formatYear(axis.end))
    val active = events.lastOrNull { !it.isPlaced }

    Box(
        Modifier
            .fillMaxWidth()
            .height(axis.height)
            .semantics { contentDescription = description }
            .drawBehind { drawTrack(axis, gutter, anchors, events, cardYs, colors, rtl) },
    ) {
        yearTicks(axis.start, axis.end).forEach { tick ->
            Text(
                formatYear(tick),
                Modifier
                    .width(gutter.tickRight)
                    .centeredAt(axis.yOf(tick, density))
                    .clearAndSetSemantics {},
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall.withTabularFigures(),
                maxLines = 1,
            )
        }
        if (movable && active != null) {
            Box(
                Modifier.width(gutter.cardLeft).height(axis.height).pointerInput(axis.start, axis.end, axis.height, axis.inset) {
                    detectTapGestures { point -> move(axis.yearAt(point.y, density)) }
                },
            )
        }
        anchors.forEachIndexed { index, anchor ->
            AnchorCard(
                anchor,
                formatYear,
                Modifier.padding(start = gutter.cardLeft).width(width - gutter.cardLeft).centeredAt(cardYs[index]),
            )
        }
        events.forEachIndexed { index, event ->
            keyed(event.id) {
                EventCard(
                    event = event,
                    axis = axis,
                    y = cardYs[anchors.size + index],
                    movable = movable && !event.isPlaced,
                    formatYear = formatYear,
                    onMove = onMove,
                    modifier = Modifier.padding(start = gutter.cardLeft).width(width - gutter.cardLeft),
                )
            }
        }
        if (showsHand && active != null) {
            ToolHand(
                Modifier.align(Alignment.TopEnd).offset(x = -HAND_FROM_END, y = (axis.yOf(active.year, density) / density).dp),
                HAND_WAY,
            )
        }
    }
}

private fun Modifier.centeredAt(y: Float) = centeredAt { y }

private fun Modifier.centeredAt(y: () -> Float) =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height) { placeable.place(0, (y() - placeable.height / 2f).roundToInt()) }
    }

private data class TrackColors(
    val axis: Color,
    val ink: Color,
    val background: Color,
    val accent: Color,
    val highlight: Color,
    val secondary: Color,
)

@Composable
private fun trackColors() =
    TrackColors(
        axis = MaterialTheme.zoonk.vizGrid,
        ink = MaterialTheme.colorScheme.onSurface,
        background = MaterialTheme.colorScheme.surface,
        accent = MaterialTheme.zoonk.vizAccent,
        highlight = MaterialTheme.zoonk.vizHighlight,
        secondary = MaterialTheme.zoonk.vizSecondary,
    )

private fun DrawScope.drawTrack(
    axis: TrackAxis,
    gutter: TrackGutter,
    anchors: List<Dated>,
    events: List<TrackEvent>,
    cardYs: List<Float>,
    colors: TrackColors,
    rtl: Boolean,
) {
    val x = { dp: Dp -> if (rtl) size.width - dp.toPx() else dp.toPx() }
    val y = { year: Long -> axis.yOf(year, density) }
    val axisX = x(gutter.axisX)
    drawLine(colors.axis, Offset(axisX, y(axis.start)), Offset(axisX, y(axis.end)), strokeWidth = 2.dp.toPx())

    val known = (anchors.map { it.year } + events.filter { it.isPlaced }.map { it.year }).sorted()
    known.zipWithNext().forEachIndexed { index, (from, to) ->
        drawLine(
            if (index % 2 == 0) colors.highlight else colors.secondary,
            Offset(axisX, y(from)),
            Offset(axisX, y(to)),
            strokeWidth = 4.dp.toPx(),
            cap = StrokeCap.Round,
        )
    }

    val items = anchors.map { it.year to false } + events.map { it.year to !it.isPlaced }
    val dot = DOT_RADIUS.toPx()
    val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))
    items.forEachIndexed { index, (year, guessing) ->
        val dotY = y(year)
        drawLine(
            if (guessing) colors.accent else colors.axis,
            Offset(axisX + if (rtl) -dot else dot, dotY),
            Offset(x(gutter.cardLeft), cardYs[index]),
            1.5.dp.toPx(),
            pathEffect = if (guessing) dash else null,
        )
        drawCircle(colors.background, dot + 1.5.dp.toPx(), Offset(axisX, dotY))
        drawCircle(if (guessing) colors.accent else colors.ink, dot, Offset(axisX, dotY))
    }
}

@Composable
private fun AnchorCard(
    anchor: Dated,
    formatYear: (Long) -> String,
    modifier: Modifier,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        modifier
            .heightIn(min = 48.dp)
            .background(MaterialTheme.colorScheme.surface, shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .semantics(mergeDescendants = true) {}
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            formatYear(anchor.year),
            style =
                MaterialTheme.typography.labelMedium
                    .withTabularFigures()
                    .copy(fontWeight = FontWeight.SemiBold),
        )
        Text(anchor.label, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Main's event card, a slider along the axis: dragged, moved by the arrow keys, or set by TalkBack. */
@Composable
private fun EventCard(
    event: TrackEvent,
    axis: TrackAxis,
    y: Float,
    movable: Boolean,
    formatYear: (Long) -> String,
    onMove: (Long) -> Unit,
    modifier: Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val accent = MaterialTheme.zoonk.vizAccent
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val tone = answerTone(picked = false, result = event.result)
    val density = LocalDensity.current.density
    val step = yearStep(axis.start, axis.end)
    var liftedFrom by remember { mutableStateOf<Long?>(null) }
    var focused by remember { mutableStateOf(false) }
    val glides = !animationsOff() && liftedFrom == null
    val shownY by animateFloatAsState(
        y,
        if (glides) tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut) else snap(),
        label = "date",
    )
    val verdict =
        when (event.result) {
            AnswerResult.Right -> stringResource(R.string.player_language_correct)
            AnswerResult.Wrong -> stringResource(R.string.player_language_incorrect)
            else -> null
        }
    val value = formatYear(event.year)
    val border =
        when {
            liftedFrom != null || focused -> BorderStroke(2.dp, colors.primary)
            event.result != null -> tone.border
            else -> BorderStroke(1.dp, if (movable) accent else colors.outlineVariant)
        }
    val moveTo = { year: Long -> if (movable) onMove(year.coerceIn(axis.start, axis.end)) }
    val current by rememberUpdatedState(event)
    val move by rememberUpdatedState(moveTo)

    Row(
        modifier
            .centeredAt { shownY }
            // With large text the line is taller than the screen, and what's to place starts in its middle.
            .then(if (movable) Modifier.revealWhenShown() else Modifier)
            .heightIn(min = 48.dp)
            .graphicsLayer {
                shadowElevation = if (liftedFrom != null) LIFTED_ELEVATION.toPx() else 0f
                this.shape = shape
            }.clip(shape)
            .background(colors.surface)
            .background(if (event.result == null) Color.Transparent else tone.container)
            .border(border, shape)
            .semantics(mergeDescendants = true) {
                contentDescription = event.label
                stateDescription = verdict?.let { "$value. $it" } ?: value
                progressBarRangeInfo =
                    ProgressBarRangeInfo(
                        yearIndex(event.year).toFloat(),
                        yearIndex(axis.start).toFloat()..yearIndex(axis.end).toFloat(),
                        steps = (yearsBetween(axis.start, axis.end) / step - 1).toInt().coerceAtLeast(0),
                    )
                if (movable) {
                    setProgress { target -> true.also { moveTo(snapYear(target.toDouble(), axis.start, axis.end)) } }
                } else {
                    disabled()
                }
            }.then(
                if (movable) {
                    Modifier
                        .onKeyEvent { key ->
                            if (key.type != KeyEventType.KeyDown) return@onKeyEvent false
                            val next =
                                when (key.key) {
                                    Key.MoveHome -> {
                                        axis.start
                                    }

                                    Key.MoveEnd -> {
                                        axis.end
                                    }

                                    else -> {
                                        KEY_STEPS[key.key]?.let {
                                            yearAtIndex(yearIndex(event.year) + it * (if (key.isShiftPressed) 1L else step))
                                        }
                                    }
                                } ?: return@onKeyEvent false
                            moveTo(next)
                            true
                        }.onFocusChanged { focused = it.isFocused }
                        .focusable()
                        .pointerInput(axis.height, axis.inset) {
                            val trackHeight = (axis.height - axis.inset * 2).value * density
                            var dragged = 0f
                            detectVerticalDragGestures(
                                onDragStart = {
                                    dragged = 0f
                                    liftedFrom = current.year
                                },
                                onDragEnd = { liftedFrom = null },
                                onDragCancel = {
                                    liftedFrom?.let(move)
                                    liftedFrom = null
                                },
                            ) { change, amount ->
                                change.consume()
                                dragged += amount
                                val years = (dragged / trackHeight).toDouble() * yearsBetween(axis.start, axis.end)
                                val by = kotlin.math.floor(years / step + 0.5).toLong() * step
                                liftedFrom?.let { move(yearAtIndex(yearIndex(it) + by)) }
                            }
                        }
                } else {
                    Modifier
                },
            ).padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                value,
                color = if (event.isPlaced) colors.onSurface else accent,
                style =
                    MaterialTheme.typography.labelMedium
                        .withTabularFigures()
                        .copy(fontWeight = FontWeight.SemiBold),
            )
            Text(event.label, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
        }
        when {
            movable -> TrackIcon(R.drawable.ic_drag_indicator, colors.onSurfaceVariant)
            event.result == AnswerResult.Right -> TrackIcon(R.drawable.ic_check, colors.tertiary)
        }
    }
}

@Composable
private fun TrackIcon(
    icon: Int,
    tint: Color,
) {
    Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp), tint = tint)
}

@Composable
private fun TimelineExplain(checked: ActivityChecked) {
    val fields = (checked.content as TimelineContent).value.fields
    TimelineGaps(
        fields.anchors.map { Dated(it.label, it.year) } + fields.events.map { Dated(it.label, it.year) },
        rememberYearFormat(fields.start),
    )
}

@Composable
private fun TimelineGaps(
    dates: List<Dated>,
    formatYear: (Long) -> String,
) {
    val locale = currentLocale()
    val sorted = dates.sortedBy { it.year }
    val label = stringResource(R.string.activities_sorting_time_between)
    val highlight = MaterialTheme.zoonk.vizHighlight
    val secondary = MaterialTheme.zoonk.vizSecondary

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        // A description on the column would be all TalkBack announces of it, so the list's name is its own node.
        Box(Modifier.size(1.dp).semantics { contentDescription = label })
        sorted.zipWithNext().forEachIndexed { index, (earlier, later) ->
            val years = yearsBetween(earlier.year, later.year)
            val rounded = roundedGap(years)
            val count = formatNumber(rounded.toDouble(), locale)
            val gap =
                if (rounded == years) {
                    pluralStringResource(R.plurals.activities_sorting_years, rounded.toInt(), count)
                } else {
                    pluralStringResource(R.plurals.activities_sorting_about_years, rounded.toInt(), count)
                }
            Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    Modifier
                        .padding(top = 6.dp)
                        .size(10.dp)
                        .background(if (index % 2 == 0) highlight else secondary, CircleShape),
                )
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(gap) }
                        append(" ")
                        withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant)) {
                            append(
                                stringResource(
                                    R.string.activities_sorting_gap_between,
                                    earlier.label,
                                    formatYear(earlier.year),
                                    later.label,
                                    formatYear(later.year),
                                ),
                            )
                        }
                    },
                    style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                )
            }
        }
    }
}

private val KEY_STEPS =
    mapOf(
        Key.DirectionDown to 1,
        Key.DirectionRight to 1,
        Key.DirectionUp to -1,
        Key.DirectionLeft to -1,
        Key.PageDown to 10,
        Key.PageUp to -10,
    )

private val HAND_FROM_END = 32.dp

/** The event waits in the middle of the line, and the hand moves it both ways. */
private val HAND_WAY = DpOffset(0.dp, (-36).dp) to DpOffset(0.dp, 36.dp)
private val TICK_RIGHT = 68.dp
private val TICK_GAP = 12.dp
private val CARD_GAP = 20.dp
private val DOT_RADIUS = 6.dp
private val MIN_HEIGHT = 320.dp
private const val CHARACTER_WIDTH = 7.2f
private const val CARD_PADDING = 54f
private const val LINE_HEIGHT = 20f
private const val CARD_BASE = 74f
