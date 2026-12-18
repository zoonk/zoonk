package com.zoonk.android.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.LocalMoreContrast

enum class GoalRingTrack { Default, Week, Today, Reminder }

@Composable
fun studyTrackColor() = MaterialTheme.colorScheme.onSurface.copy(alpha = if (LocalMoreContrast.current) 0.5f else 0.2f)

/**
 * A day's share of its goal as a ring (main's `GoalRing`), filled in the progress color from the
 * top. Decorative: the row it sits in says the day's status. A [key] ring is a mark in a row: a heavier line.
 * A [quiet] ring stands beside a stronger one, as a chart's bars beside its best. A [moving] ring turns a quarter arc instead
 * of filling, for a wait past its usual time (main's `ProgressRing moving`): a full ring means done.
 */
@Composable
fun GoalRing(
    share: Float,
    modifier: Modifier = Modifier,
    track: GoalRingTrack = GoalRingTrack.Default,
    size: Dp = 30.dp,
    key: Boolean = false,
    quiet: Boolean = false,
    moving: Boolean = false,
    content: @Composable BoxScope.() -> Unit = {},
) {
    val turn = if (moving) rememberTurn() else null
    val onSurface = MaterialTheme.colorScheme.onSurface
    val progress = MaterialTheme.colorScheme.tertiary.let { if (quiet) it.copy(alpha = QUIET_ALPHA) else it }
    val trackColor =
        when (track) {
            GoalRingTrack.Default -> onSurface.copy(alpha = 0.1f)
            GoalRingTrack.Week -> studyTrackColor()
            GoalRingTrack.Today -> onSurface.copy(alpha = if (LocalMoreContrast.current) 0.65f else 0.35f)
            GoalRingTrack.Reminder -> MaterialTheme.colorScheme.tertiary.copy(alpha = if (LocalMoreContrast.current) 0.8f else 0.5f)
        }

    Box(modifier.size(size).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Canvas(Modifier.matchParentSize()) {
            val stroke = this.size.minDimension / if (key) KEY_STROKE_SHARE else RING_STROKE_SHARE
            val inset = stroke / 2
            val arcSize =
                androidx.compose.ui.geometry
                    .Size(this.size.width - stroke, this.size.height - stroke)
            val topLeft =
                androidx.compose.ui.geometry
                    .Offset(inset, inset)

            drawArc(
                trackColor,
                startAngle = 0f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = stroke),
            )
            val shown = if (moving) MOVING_SHARE else share.coerceIn(0f, 1f)
            if (shown > 0f) {
                drawArc(
                    color = progress,
                    startAngle = -90f + (turn?.value ?: 0f),
                    sweepAngle = 360f * shown,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = stroke, cap = StrokeCap.Round),
                )
            }
        }
        content()
    }
}

/** Main draws a 3-wide stroke on a 36 box. */
private const val RING_STROKE_SHARE = 12f

private const val KEY_STROKE_SHARE = 36f / 5.5f

/** Main's `stroke-success/45`. */
private const val QUIET_ALPHA = 0.45f

/** One turn every two seconds, as main's `animate-spin` at `2s`; Android's animator scale stops it where motion is off. */
@Composable
private fun rememberTurn(): State<Float> =
    rememberInfiniteTransition(label = "ring turn").animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(TURN_MILLIS, easing = LinearEasing)),
        label = "ring angle",
    )

private const val MOVING_SHARE = 0.25f
private const val TURN_MILLIS = 2_000
