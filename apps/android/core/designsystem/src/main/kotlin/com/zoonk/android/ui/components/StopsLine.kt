package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk

data class LineStop(
    val kind: LearnKind,
    val done: Boolean,
)

/**
 * How the next stop stands: ready to start, still being written, failed to open, closed by a limit, or [Later], a stop of
 * another day, drawn in neutral.
 */
enum class NextStopState { Ready, Waiting, Failed, Locked, Later }

/**
 * Main's `StopsLine`: the day as a line of stops. Done ones are checks in progress's blue, the [next] one is large with its kind's mark (a
 * spinner while it's written, a warning once it failed, a lock under a limit), and later ones are small outlines. [label]
 * says the same to TalkBack ("2 of 5 done today"). Where the screen celebrates, the stop just finished gets its check and the
 * track fills to the next one, once. With more stops than a phone holds as marks, or a narrow window, the small ones are dots.
 */
@Composable
fun StopsLine(
    stops: List<LineStop>,
    next: Int,
    label: String,
    modifier: Modifier = Modifier,
    state: NextStopState = NextStopState.Ready,
) {
    val arrives = celebrates()
    val fill = remember { Animatable(if (arrives) 0f else 1f) }
    LaunchedEffect(arrives) {
        if (arrives) fill.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, delayMillis = ZoonkMotion.BEAT_MILLIS, easing = ZoonkMotion.EaseOut))
    }

    BoxWithConstraints(modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = label }) {
        val narrow = maxWidth < STOPS_NARROW
        val dense = stops.size > STOPS_MOST_MARKS || narrow
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            stops.forEachIndexed { index, stop ->
                if (index > 0) {
                    val done = stops[index - 1].done
                    Track(done = done, share = if (index == next) fill.value else 1f, dense = dense)
                }
                if (index == next) {
                    NextStopMark(stop.kind, state, if (narrow) 48.dp else 80.dp)
                } else {
                    SmallStop(stop, dense)
                }
            }
        }
    }
}

@Composable
private fun RowScope.Track(
    done: Boolean,
    share: Float,
    dense: Boolean,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val success = MaterialTheme.colorScheme.tertiary
    Box(
        Modifier
            .weight(1f)
            .widthIn(min = if (dense) 4.dp else 8.dp)
            .height(2.dp)
            .drawBehind {
                drawRect(track)
                if (done) drawRect(success, size = size.copy(width = size.width * share))
            },
    )
}

@Composable
private fun SmallStop(
    stop: LineStop,
    dense: Boolean,
) {
    val success = MaterialTheme.colorScheme.tertiary
    val ring = MaterialTheme.colorScheme.outlineVariant
    if (dense) {
        Box(
            Modifier
                .size(10.dp)
                .then(if (stop.done) Modifier.background(success, CircleShape) else Modifier.border(1.dp, ring, CircleShape)),
        )
        return
    }
    if (stop.done) {
        Box(Modifier.size(28.dp).background(success, CircleShape), contentAlignment = Alignment.Center) {
            Icon(painterResource(R.drawable.ic_check), null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.background)
        }
    } else {
        Box(Modifier.size(28.dp).border(1.dp, ring, CircleShape), contentAlignment = Alignment.Center) {
            Icon(painterResource(stop.kind.icon), null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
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
private val STOP_HALO = 8.dp
private const val STOPS_MOST_MARKS = 7
private const val STOP_ICON_SHARE = 0.4f
private const val STOP_FILL_ALPHA = 0.1f
private const val STOP_HALO_ALPHA = 0.15f
private const val STOP_NEUTRAL_HALO = 0.05f
