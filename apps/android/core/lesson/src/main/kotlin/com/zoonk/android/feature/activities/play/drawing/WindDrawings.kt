package com.zoonk.android.feature.activities.play.drawing

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import com.zoonk.android.feature.activities.play.Position
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.PlayDrawingHolesHolesInner
import kotlin.math.abs
import kotlin.math.max

/** How high the lips buzz: the same valves or slide give another note one rung up. */
private fun InstrumentScope.lipLadder(
    partial: Int,
    top: Float,
) {
    LADDER_RUNGS.forEachIndexed { index, rung ->
        val isPlayed = rung == partial
        val width = if (isPlayed) LADDER_WIDE else LADDER_SHORT
        drawRoundRect(
            if (isPlayed) colors.ink else colors.ink.copy(alpha = 0.15f),
            Offset(DRAWING_WIDTH - LADDER_WIDE / 2 - width / 2, top + index * LADDER_GAP),
            Size(width, LADDER_HEIGHT),
            CornerRadius(LADDER_HEIGHT / 2),
        )
    }
}

@Composable
internal fun ValvesDrawing(
    count: Int,
    position: Position.Valves,
    modifier: Modifier = Modifier,
) {
    InstrumentCanvas(DRAWING_WIDTH, VALVES_HEIGHT, modifier) {
        val gap = (DRAWING_WIDTH - LADDER_ROOM) / count
        val quiet = colors.ink.copy(alpha = 0.25f)

        repeat(count) { index ->
            val x = index * gap + gap / 2
            val isDown = index + 1 in position.pressed
            val top = if (isDown) CAP_DOWN else CAP_UP
            val cap = Offset(x - CAP_WIDTH / 2, top + 1.5f)
            val capSize = Size(CAP_WIDTH, CAP_HEIGHT - 3)

            drawRoundRect(quiet, Offset(x - BODY_WIDTH / 2, BODY_TOP), Size(BODY_WIDTH, BODY_HEIGHT), CornerRadius(10f), style = Stroke(3f))

            if (isDown) {
                drawRoundRect(colors.ink, cap, capSize, CornerRadius(12f))
            } else {
                drawLine(quiet, Offset(x, top + CAP_HEIGHT), Offset(x, BODY_TOP), 8f)
                drawRoundRect(colors.ink.copy(alpha = 0.4f), cap, capSize, CornerRadius(12f), style = Stroke(3f))
            }

            label("${index + 1}", Offset(x, top + CAP_HEIGHT / 2), 24f, if (isDown) colors.ground else colors.quiet, FontWeight.SemiBold)
        }

        lipLadder(position.partial, top = 22f)
    }
}

@Composable
internal fun SlideDrawing(
    positions: Int,
    position: Position.Slide,
    modifier: Modifier = Modifier,
) {
    val xOf = { place: Float -> SLIDE_START + (place - 1) / (positions - 1) * (SLIDE_END - SLIDE_START) }
    val place by animateFloatAsState(
        position.place.toFloat(),
        tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut),
        label = "slide",
    )

    InstrumentCanvas(DRAWING_WIDTH, SLIDE_HEIGHT, modifier) {
        listOf(SLIDE_TOP, SLIDE_BOTTOM).forEach { y -> drawLine(colors.ink.copy(alpha = 0.25f), Offset(0f, y), Offset(MOUTH, y), 16f) }

        val bend = (SLIDE_BOTTOM - SLIDE_TOP) / 2
        val straight = xOf(place) - bend
        val slide =
            Path().apply {
                moveTo(20f, SLIDE_TOP)
                lineTo(straight, SLIDE_TOP)
                arcTo(Rect(Offset(straight, SLIDE_TOP + bend), bend), -90f, 180f, false)
                lineTo(20f, SLIDE_BOTTOM)
            }
        drawPath(slide, colors.ink, style = Stroke(8f, cap = StrokeCap.Round))

        repeat(positions) { index ->
            val center = Offset(xOf(index + 1f), TICKS_Y)
            if (index + 1 == position.place) {
                finger(index + 1, center)
            } else {
                label("${index + 1}", center, 16f, colors.quiet)
            }
        }

        lipLadder(position.partial, top = 16f)
    }
}

/** Drawn as it's held, mouthpiece up. */
@Composable
internal fun HolesDrawing(
    holes: List<PlayDrawingHolesHolesInner>,
    position: Position.Holes,
    modifier: Modifier = Modifier,
) {
    val side = max(holes.maxOf { abs(it.x) }.toFloat(), TUBE) + HOLE_ROOM
    val top = holes.minOf { it.y }.toFloat() - HOLE_ROOM
    val height = holes.maxOf { it.y }.toFloat() + HOLE_ROOM - top

    InstrumentCanvas(side * 2 * UNIT, height * UNIT, modifier) {
        drawRoundRect(
            colors.ink.copy(alpha = 0.05f),
            Offset((side - TUBE) * UNIT, 0f),
            Size(TUBE * 2 * UNIT, height * UNIT),
            CornerRadius(TUBE * UNIT),
        )

        val (half, whole) = holes.partition { it.shape == PlayDrawingHolesHolesInner.Shape.HALF }
        whole.forEach { hole ->
            val center = Offset((hole.x.toFloat() + side) * UNIT, (hole.y.toFloat() - top) * UNIT)
            hole(center, isKey = hole.shape == PlayDrawingHolesHolesInner.Shape.KEY, isClosed = hole.id in position.closed)
        }

        // The finger rolls down and leaves the hole half open.
        half.filter { it.id in position.closed }.forEach { hole ->
            val center = Offset((hole.x.toFloat() + side) * UNIT, (hole.y.toFloat() - top) * UNIT)
            drawArc(colors.ink, 0f, 180f, true, center - Offset(HOLE_RADIUS, HOLE_RADIUS), Size(HOLE_RADIUS * 2, HOLE_RADIUS * 2))
        }
    }
}

private fun InstrumentScope.hole(
    center: Offset,
    isKey: Boolean,
    isClosed: Boolean,
) {
    val fill = if (isClosed) colors.ink else colors.ground
    val edge = if (isClosed) colors.ink else colors.ink.copy(alpha = 0.35f)

    if (isKey) {
        val topLeft = center - Offset(KEY_SIZE.width / 2, KEY_SIZE.height / 2)
        val corner = CornerRadius(KEY_SIZE.height / 2)
        drawRoundRect(fill, topLeft, KEY_SIZE, corner)
        drawRoundRect(edge, topLeft, KEY_SIZE, corner, style = Stroke(3f))
    } else {
        drawCircle(fill, HOLE_RADIUS, center)
        drawCircle(edge, HOLE_RADIUS, center, style = Stroke(3f))
    }
}

private const val LADDER_GAP = 30f
private const val LADDER_HEIGHT = 10f
private const val LADDER_ROOM = 60f
private const val LADDER_SHORT = 22f
private const val LADDER_WIDE = 46f

/** Lips skip the seventh, which no instrument plays in tune. */
private val LADDER_RUNGS = listOf(8, 6, 5, 4, 3, 2)

private const val VALVES_HEIGHT = 204f
private const val BODY_TOP = 96f
private const val BODY_WIDTH = 60f
private const val BODY_HEIGHT = 104f
private const val CAP_WIDTH = 76f
private const val CAP_HEIGHT = 44f
private const val CAP_UP = 4f
private const val CAP_DOWN = 52f

private const val SLIDE_HEIGHT = 200f
private const val SLIDE_TOP = 48f
private const val SLIDE_BOTTOM = 116f
private const val SLIDE_START = 98f
private const val SLIDE_END = 276f
private const val MOUTH = 50f
private const val TICKS_Y = 172f

private const val UNIT = 40f
private const val HOLE_RADIUS = 0.42f * UNIT
private const val HOLE_ROOM = 0.8f
private const val TUBE = 0.72f
private val KEY_SIZE = Size(0.86f * UNIT, 0.52f * UNIT)
