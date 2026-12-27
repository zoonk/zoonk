package com.zoonk.android.feature.player.drawing

import androidx.compose.animation.core.InfiniteRepeatableSpec
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.lerp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.animationsOff
import kotlin.math.roundToInt

/** Where the hand starts, and the two places it goes through before it's back. */
internal data class HandWay(
    val first: Offset,
    val second: Offset,
    val last: Offset,
) {
    /** Where it is, from 0 to 1 of the whole way. */
    fun at(share: Float): Offset =
        when {
            share < BACK -> between(first, second, GOES, THERE, share)
            share < AWAY -> between(second, last, BACK, AWAY, share)
            else -> between(last, first, LEAVES, HOME, share)
        }

    private fun between(
        from: Offset,
        to: Offset,
        starts: Float,
        ends: Float,
        share: Float,
    ) = lerp(from, to, smooth(((share - starts) / (ends - starts)).coerceIn(0f, 1f)))

    private companion object {
        const val GOES = 0.08f
        const val THERE = 0.28f
        const val BACK = 0.38f
        const val AWAY = 0.58f
        const val LEAVES = 0.68f
        const val HOME = 0.88f
    }
}

/** A drag both ways from [handle], where it can go both ways from how far [at] it is along [stops], so neither is the answer. */
internal fun dragHand(
    stops: List<Offset>,
    at: Float,
    handle: Offset,
): HandWay {
    val stop = at.roundToInt()
    val here = stops.getOrElse(stop) { handle }
    val towards = { to: Offset? ->
        val way = if (to == null) Offset.Zero else to - here
        val length = way.getDistance()
        handle + if (length > MOST_DRAG) way * (MOST_DRAG / length) else way
    }
    return HandWay(handle, towards(stops.getOrNull(stop + 1)), towards(stops.getOrNull(stop - 1)))
}

/**
 * Over each thing that can be tapped, or over three of them, so none stands out as the answer. None when it's [still], since standing
 * over one of several would point at it.
 */
internal fun tapHand(
    things: List<Offset>,
    still: Boolean,
): HandWay? = if (things.isEmpty() || (still && things.size > 1)) null else HandWay(things.first(), things[things.size / 2], things.last())

/** Shows once, wordlessly, that a drawing [drawing] wide and high is touched, and how: it goes when somebody does it. */
@Composable
internal fun DrawingHand(
    way: HandWay,
    drawing: Size,
    still: Boolean,
) {
    val paper = MaterialTheme.colorScheme.background
    val ink = MaterialTheme.colorScheme.onBackground
    val share = if (still) null else rememberShare()

    Canvas(Modifier.fillMaxSize()) {
        inDrawing(Rect(Offset.Zero, drawing)) {
            drawHand(way.at(share?.value ?: 0f), LARGER, paper, ink)
        }
    }
}

/**
 * The same hand over a tool built of controls, its fingertip at this place's top start corner, moving [through] two places
 * measured from there. Over things to tap ([isChoice]) one of which is the answer, it isn't shown while still, since it would
 * point at one.
 */
@Composable
fun ToolHand(
    modifier: Modifier = Modifier,
    through: Pair<DpOffset, DpOffset> = DpOffset.Zero to DpOffset.Zero,
    isChoice: Boolean = false,
) {
    val still = animationsOff()
    if (still && isChoice) return
    val paper = MaterialTheme.colorScheme.background
    val ink = MaterialTheme.colorScheme.onBackground
    val share = if (still) null else rememberShare()

    Canvas(modifier.size(0.dp)) {
        fun DpOffset.px() = Offset(x.toPx(), y.toPx())
        val way = HandWay(Offset.Zero, through.first.px(), through.second.px())
        drawHand(way.at(share?.value ?: 0f), LARGER * density, paper, ink)
    }
}

private fun DrawScope.drawHand(
    at: Offset,
    scale: Float,
    paper: Color,
    ink: Color,
) {
    val finger = at + BESIDE * (scale / LARGER)
    withTransform({
        translate(finger.x, finger.y)
        scale(scale, scale, Offset.Zero)
    }) {
        drawPath(Hand.shape, paper)
        drawPath(Hand.shape, ink, style = Hand.line)
        drawPath(Hand.fingers, ink, style = Hand.line)
    }
}

/** How much of its way the hand has gone, over and over. */
@Composable
private fun rememberShare(): State<Float> =
    rememberInfiniteTransition(label = "hand").animateFloat(
        0f,
        1f,
        InfiniteRepeatableSpec(tween(HAND_MILLIS, easing = LinearEasing), initialStartOffset = StartOffset(HAND_WAITS)),
        label = "hand",
    )

/** Main's hand, its fingertip at the origin: Material's symbols are too heavy at this size and hide what's under them. */
private object Hand {
    val shape =
        pathOf(
            "M0 0a2 2 0 0 0-2 2v11l-1.8-1.7a2 2 0 0 0-2.8 2.8l3.6 3.6c1.5 1.5 3.2 2.3 6 2.3h3a8 8 0 0 0 8-8V9a2 2 0 0 0-4 0V8" +
                "a2 2 0 0 0-4 0V7a2 2 0 0 0-4 0V2a2 2 0 0 0-2-2Z",
        )
    val fingers = pathOf("M2 8V7M6 9V7M10 9.5V8")
    val line = Stroke(1.3f, cap = StrokeCap.Round, join = StrokeJoin.Round)

    private fun pathOf(data: String) = PathParser().parsePathString(data).toPath()
}

private const val LARGER = 1.35f

/** From the middle of what it touches, so that stays in sight. */
private val BESIDE = Offset(3f, 5f)

/** Far enough to read as a drag, and too short to say where to stop. */
private const val MOST_DRAG = 26f
private const val HAND_MILLIS = 3_600
private const val HAND_WAITS = 600
