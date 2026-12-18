package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk

@Immutable
data class LineStop(
    val kind: LearnKind,
    val state: State = State.Later,
) {
    constructor(kind: LearnKind, done: Boolean) : this(kind, if (done) State.Done else State.Later)

    /** [Finish] is the flag at a plan's end; [Onto] the stop a finished line runs on to. */
    enum class State { Done, Known, Skipped, Later, Finish, Onto }

    internal val isOver: Boolean get() = state != State.Later && state != State.Onto
}

enum class NextStopState { Ready, Waiting, Failed, Locked, Later }

/**
 * A path as a line of stops, the one at [next] large. [large] draws the finished ones as the screen's own subject, where they
 * fit. A path that [goesOn] fades out past its last stop; one that runs [through] comes in from the stage's edge and runs out
 * to the other. [fromEdge] starts the first stop on the line's edge, for a line drawn in a column of text. Without a
 * [label], TalkBack skips it.
 */
@Composable
fun StopsLine(
    stops: List<LineStop>,
    next: Int,
    label: String?,
    modifier: Modifier = Modifier,
    state: NextStopState = NextStopState.Ready,
    large: Boolean = false,
    goesOn: Boolean = false,
    through: Boolean = false,
    fromEdge: Boolean = false,
) {
    val arrives = celebrates()
    val fill = remember { Animatable(if (arrives) 0f else 1f) }
    LaunchedEffect(arrives) {
        if (arrives) fill.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, delayMillis = ZoonkMotion.BEAT_MILLIS, easing = ZoonkMotion.EaseOut))
    }

    BoxWithConstraints(modifier.fillMaxWidth().clearAndSetSemantics { label?.let { contentDescription = it } }) {
        val narrow = maxWidth < STOPS_NARROW
        val room = maxWidth - if (goesOn) LINE_TAIL else 0.dp
        val count = stops.size.coerceAtLeast(1)
        // From the edge, the half span before the first stop moves past the last one.
        val span = if (fromEdge) (room - SMALL_STOP / 2) / (count - 0.5f) else room / count
        val over = stops.count { it.isOver }
        val fits = { size: Dp -> size + TRACK_MIN <= span }
        val size =
            when {
                large && fits(LARGE_STOP) -> LARGE_STOP
                large && fits(SMALL_STOP) -> SMALL_STOP
                large || !fits(SMALL_STOP) || narrow || stops.size > STOPS_MOST_MARKS -> DOT_STOP
                else -> SMALL_STOP
            }
        val widths =
            stops.mapIndexed { index, stop ->
                when {
                    index == next -> minOf(if (narrow) 48.dp else 80.dp, span - STOP_HALO * 2).coerceAtLeast(DOT_STOP)
                    stop.isOver || stop.state == LineStop.State.Onto || size == DOT_STOP -> minOf(size, span)
                    else -> SMALL_STOP
                }
            }
        val success = MaterialTheme.colorScheme.tertiary
        val trackColor = MaterialTheme.colorScheme.surfaceContainerHighest
        Row(
            Modifier.fillMaxWidth().then(if (through) Modifier.drawBehind { pathThrough(success, trackColor) } else Modifier),
            horizontalArrangement = if (fromEdge) Arrangement.Start else Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            stops.forEachIndexed { index, stop ->
                if (index > 0) {
                    val done = stops[index - 1].isOver
                    Track(
                        done = done,
                        fades = done && !stop.isOver && (index != next || stops[index - 1].state == LineStop.State.Finish),
                        onto = done && stop.state == LineStop.State.Onto,
                        share = if (index == next || index == over) fill.value else 1f,
                        modifier =
                            Modifier.width(
                                (
                                    span - (widths[index - 1] + widths[index]) / 2 -
                                        if (index == next || index - 1 == next) STOP_HALO else 0.dp
                                ).coerceAtLeast(0.dp),
                            ),
                    )
                }
                when {
                    index == next -> {
                        NextStopMark(stop.kind, state, widths[index])
                    }

                    stop.state == LineStop.State.Onto -> {
                        OntoStop(stop.kind, widths[index])
                    }

                    stop.isOver -> {
                        OverStop(
                            stop,
                            widths[index],
                            delayMillis =
                                if (large &&
                                    arrives
                                ) {
                                    index * ZoonkMotion.STAGGER_MILLIS
                                } else {
                                    null
                                },
                        )
                    }

                    else -> {
                        LaterStop(stop.kind, widths[index])
                    }
                }
            }
            if (goesOn) LineTail()
        }
    }
}

@Composable
private fun Track(
    done: Boolean,
    fades: Boolean,
    share: Float,
    modifier: Modifier,
    onto: Boolean = false,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val success = MaterialTheme.colorScheme.tertiary
    Box(
        modifier
            .height(LINE_HEIGHT)
            .drawBehind {
                drawRect(track)
                if (done) {
                    val width = size.width * share
                    val start = if (layoutDirection == LayoutDirection.Rtl) size.width - width else 0f
                    drawRect(
                        when {
                            onto -> startToEnd(success, success.copy(alpha = ONTO_TRACK_ALPHA))
                            fades -> startToEnd(success, track)
                            else -> SolidColor(success)
                        },
                        topLeft = Offset(start, 0f),
                        size = size.copy(width = width),
                    )
                }
            },
    )
}

/** Main's `PathThrough`: the line in from the stage's edge to the middle, done, and on out to the other edge, ahead. */
private fun DrawScope.pathThrough(
    done: Color,
    ahead: Color,
) {
    val edge = THROUGH_EDGE.toPx()
    val middle = size.width / 2
    val y = size.height / 2
    val stroke = LINE_HEIGHT.toPx()
    val rtl = layoutDirection == LayoutDirection.Rtl
    drawLine(done, Offset(if (rtl) size.width + edge else -edge, y), Offset(middle, y), stroke)
    drawLine(ahead, Offset(middle, y), Offset(if (rtl) -edge else size.width + edge, y), stroke)
}

/** The stop a finished line runs on to: its kind's mark in a ring, with a faint halo. */
@Composable
private fun OntoStop(
    kind: LearnKind,
    size: Dp,
) {
    val success = MaterialTheme.colorScheme.tertiary
    val stop = if (size == LARGE_STOP) ONTO_STOP else size
    Box(
        Modifier
            .size(stop)
            .drawBehind { drawCircle(success.copy(alpha = ONTO_HALO_ALPHA), radius = this.size.minDimension / 2 + ONTO_HALO.toPx()) }
            .background(MaterialTheme.colorScheme.background, CircleShape)
            .border(2.dp, success, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        if (size != DOT_STOP) Icon(painterResource(kind.icon), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun LineTail() {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    Box(Modifier.width(LINE_TAIL).height(LINE_HEIGHT).drawBehind { drawRect(startToEnd(track, track.copy(alpha = 0f))) })
}

private fun DrawScope.startToEnd(
    from: Color,
    to: Color,
): Brush = Brush.horizontalGradient(if (layoutDirection == LayoutDirection.Rtl) listOf(to, from) else listOf(from, to))

/** A finished stop settles in after [delayMillis]; null shows it still. */
@Composable
private fun OverStop(
    stop: LineStop,
    size: Dp,
    delayMillis: Int?,
) {
    val settle = remember { Animatable(if (delayMillis == null) 1f else SETTLE_FROM) }
    LaunchedEffect(Unit) {
        if (delayMillis != null) settle.animateTo(1f, tween(SETTLE_MILLIS, delayMillis, ZoonkMotion.EaseSpring))
    }
    if (stop.state == LineStop.State.Skipped) {
        Box(
            Modifier
                .size(size)
                .scale(settle.value)
                .border(1.5.dp, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = SKIPPED_ALPHA), CircleShape),
        )
        return
    }
    val known = stop.state == LineStop.State.Known
    val fill = MaterialTheme.colorScheme.tertiary.copy(alpha = if (known) KNOWN_ALPHA else 1f)
    val ink = if (known) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.background
    val icon = if (stop.state == LineStop.State.Finish) R.drawable.ic_flag else R.drawable.ic_check
    Box(Modifier.size(size).scale(settle.value).background(fill, CircleShape), contentAlignment = Alignment.Center) {
        if (size != DOT_STOP) Icon(painterResource(icon), null, Modifier.size(if (size == LARGE_STOP) 24.dp else 14.dp), tint = ink)
    }
}

@Composable
private fun LaterStop(
    kind: LearnKind,
    size: Dp,
) {
    Box(Modifier.size(size).border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape), contentAlignment = Alignment.Center) {
        if (size != DOT_STOP) {
            Icon(painterResource(kind.icon), null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun NextStopMark(
    kind: LearnKind,
    state: NextStopState,
    size: Dp,
) {
    val tone =
        when (state) {
            NextStopState.Ready, NextStopState.Waiting -> MaterialTheme.colorScheme.tertiary
            NextStopState.Failed -> MaterialTheme.zoonk.warning
            NextStopState.Locked, NextStopState.Later -> MaterialTheme.colorScheme.outline
        }
    val ink =
        when (state) {
            NextStopState.Ready, NextStopState.Waiting -> MaterialTheme.colorScheme.onTertiaryContainer
            NextStopState.Failed -> MaterialTheme.zoonk.warningText
            NextStopState.Locked, NextStopState.Later -> MaterialTheme.colorScheme.onSurface
        }
    val neutral = state == NextStopState.Locked || state == NextStopState.Later
    val fill = if (neutral) MaterialTheme.colorScheme.surfaceContainerHigh else tone.copy(alpha = STOP_FILL_ALPHA)
    val halo = if (neutral) MaterialTheme.colorScheme.onSurface.copy(alpha = STOP_NEUTRAL_HALO) else tone.copy(alpha = STOP_HALO_ALPHA)
    val icon = size * STOP_ICON_SHARE

    Box(
        Modifier
            .size(size + STOP_HALO * 2)
            .drawBehind { drawCircle(halo) },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier
                .size(size)
                .background(MaterialTheme.colorScheme.background, CircleShape)
                .background(fill, CircleShape)
                .border(2.dp, if (neutral) MaterialTheme.colorScheme.outlineVariant else tone, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            when (state) {
                NextStopState.Ready, NextStopState.Later -> Icon(painterResource(kind.icon), null, Modifier.size(icon), tint = ink)
                NextStopState.Waiting -> Spinner(icon, ink)
                NextStopState.Failed -> Icon(painterResource(R.drawable.ic_warning), null, Modifier.size(icon), tint = ink)
                NextStopState.Locked -> Icon(painterResource(R.drawable.ic_lock), null, Modifier.size(icon), tint = ink)
            }
        }
    }
}

@Composable
private fun Spinner(
    size: Dp,
    ink: Color,
) {
    CircularProgressIndicator(Modifier.size(size), color = ink, strokeWidth = 2.dp)
}

private val STOPS_NARROW = 320.dp
private val LARGE_STOP = 48.dp
private val SMALL_STOP = 28.dp
private val DOT_STOP = 10.dp
private val TRACK_MIN = 8.dp
private val LINE_HEIGHT = 2.dp
private val LINE_TAIL = 24.dp
private val STOP_HALO = 8.dp
private const val STOPS_MOST_MARKS = 7
private const val STOP_ICON_SHARE = 0.4f
private const val STOP_FILL_ALPHA = 0.1f
private const val STOP_HALO_ALPHA = 0.15f
private const val STOP_NEUTRAL_HALO = 0.05f
private const val SKIPPED_ALPHA = 0.5f
private const val KNOWN_ALPHA = 0.15f
private const val SETTLE_FROM = 0.6f
private const val SETTLE_MILLIS = 650
private val ONTO_STOP = 44.dp
private val ONTO_HALO = 4.dp
private const val ONTO_HALO_ALPHA = 0.2f
private const val ONTO_TRACK_ALPHA = 0.3f
private val THROUGH_EDGE = 24.dp
