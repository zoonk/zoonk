package com.zoonk.android.feature.activities.play

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.withInfiniteAnimationFrameNanos
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.activities.music.MusicClock
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.animationsOff
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** Where the beat each step starts on sits, in pixels from the strip's start, and the last one's end. */
internal class TrackLayout(
    val beats: List<Double>,
    val xs: List<Float>,
) {
    val width: Float get() = xs.last()

    /** Before the first step the count comes in at the same pace. */
    fun placeOf(
        beat: Double,
        lead: Float,
    ): Float {
        val step = beats.indexOfLast { it <= beat }.coerceIn(0, beats.size - 2)
        val from = beats[step]
        if (beat < from) return xs[step] + ((beat - from) * lead).toFloat()
        return xs[step] + ((beat - from) / (beats[step + 1] - from)).toFloat() * (xs[step + 1] - xs[step])
    }

    /** Where the strip sits while a step waits. */
    fun restingOffset(
        step: Int,
        room: Float,
    ): Float = if (width <= room) (room - width) / 2 else min(0f, max(room - width, room * WAITING_SHARE - xs[step]))

    /** The steps in sight with the strip at [offset]. */
    fun visible(
        offset: Float,
        room: Float,
    ): IntRange {
        val first = xs.indexOfFirst { it + offset > 0 }.coerceAtLeast(1) - 1
        val last = xs.indexOfLast { it + offset < room }.coerceAtMost(xs.size - 2)
        return first..last
    }

    companion object {
        /** Each step as wide as it lasts, at [unit] pixels a beat. */
        fun even(
            part: PlayPart,
            unit: Float,
        ) = TrackLayout(part.beats, part.beats.map { (it * unit).toFloat() })

        /** Waiting, the strip moves only once its step nears the middle, so a staff keeps its clef at first. */
        private const val WAITING_SHARE = 0.42f
    }
}

/** What a strip draws with: where it is now, read while drawing so a slow phone still moves it evenly. */
@Stable
internal class TrackScope(
    val layout: TrackLayout,
    val room: Float,
    private val at: () -> Float,
) {
    val offset: Float get() = at()

    val visible: IntRange by derivedStateOf { layout.visible(offset, room) }
}

/** Where the line that marks now stands: room for what just passed, more for what comes. */
internal fun lineAt(room: Float): Float = room * LINE_SHARE

/**
 * What's played and what comes next, in order, left to right in every language as music is. It waits under the learner's
 * hands, or runs under a line that marks now when the part keeps time.
 */
@Composable
internal fun Track(
    snapshot: PlaySnapshot,
    layoutOf: (room: Float) -> TrackLayout,
    modifier: Modifier = Modifier,
    /** Counts in over written music, whose clef sits where the count would run. */
    countsOver: Boolean = false,
    /** Drawn under the strip, which moves over it. */
    ground: DrawScope.() -> Unit = {},
    content: @Composable TrackScope.() -> Unit,
) {
    val ink = MaterialTheme.colorScheme.onSurface

    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        BoxWithConstraints(
            modifier
                .fillMaxWidth()
                .clipToBounds()
                .drawBehind(ground)
                .clearAndSetSemantics {},
        ) {
            val room = constraints.maxWidth.toFloat()
            val layout = remember(layoutOf, room) { layoutOf(room) }
            val timeline = snapshot.timeline
            val lead = with(LocalDensity.current) { LEAD.toPx() }
            val resting by animateFloatAsState(
                layout.restingOffset(snapshot.step.coerceAtMost(layout.xs.size - 2), room),
                tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut),
                label = "strip",
            )
            val beat = timeline?.let { rememberBeat(it, layout) }
            val scope =
                remember(layout, room, beat, lead) {
                    TrackScope(layout, room) { if (beat == null) resting else lineAt(room) - layout.placeOf(beat(), lead) }
                }

            if (timeline != null && beat != null) {
                val still = animationsOff()
                Box(
                    Modifier.fillMaxSize().drawBehind {
                        nowLine(ink, lineAt(room), pulse = if (still) 0.0 else 1 - (beat() - floor(beat())))
                        countIn(ink, scope, timeline, lead, if (countsOver) COUNT_TOP.toPx() else size.height / 2)
                    },
                )
            }
            Box(Modifier.fillMaxSize().alpha(if (snapshot.stage == PlayStage.Paused) PAUSED_ALPHA else 1f)) { scope.content() }
        }
    }
}

/** The beat being played now, moving a whole beat at a time when the learner's animations are off. */
@Composable
private fun rememberBeat(
    timeline: PlayTimeline,
    layout: TrackLayout,
): () -> Double {
    var now by remember(timeline) { mutableDoubleStateOf(MusicClock.now() * MS) }
    val still = animationsOff()

    LaunchedEffect(timeline) {
        while (true) withInfiniteAnimationFrameNanos { now = it / NANOS_PER_MS }
    }

    return remember(timeline, layout, still) {
        {
            val played = (now - timeline.firstAt) / timeline.beatMs
            layout.beats[timeline.from] + if (still) floor(played) else played
        }
    }
}

private fun DrawScope.nowLine(
    ink: Color,
    x: Float,
    pulse: Double,
) {
    val width = LINE_WIDTH.toPx() * (1 + PULSE * pulse.toFloat())
    drawRoundRect(ink, Offset(x - width / 2, 0f), Size(width, size.height), CornerRadius(width / 2))
}

private fun DrawScope.countIn(
    ink: Color,
    scope: TrackScope,
    timeline: PlayTimeline,
    lead: Float,
    y: Float,
) {
    val start = scope.layout.xs[timeline.from]
    timeline.clicks.forEach { click ->
        val x = start + ((click - timeline.firstAt) / timeline.beatMs * lead).toFloat() + scope.offset
        if (x > -lead && x < size.width + lead) drawCircle(ink, COUNT_RADIUS.toPx(), Offset(x, y))
    }
}

private const val LINE_SHARE = 0.28f
private const val PAUSED_ALPHA = 0.5f
private const val PULSE = 0.6f
private const val MS = 1000.0
private const val NANOS_PER_MS = 1e6
private val LEAD = 64.dp
private val LINE_WIDTH = 4.dp
private val COUNT_RADIUS = 8.dp
private val COUNT_TOP = 12.dp
