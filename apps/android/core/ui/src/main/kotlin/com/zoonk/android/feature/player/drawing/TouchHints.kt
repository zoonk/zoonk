package com.zoonk.android.feature.player.drawing

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import com.zoonk.api.models.DrawingMove
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.sin

/** What says a thing can be touched: a ring around it, or a nod of the thing itself where rings would crowd each other. */
internal class TapHints(
    val rings: List<Spot>,
    val nodding: Set<String>,
) {
    /** A ring never hides a word: what's written where it passes is written over it. */
    fun crosses(shape: DrawnShape): Boolean =
        shape is DrawnShape.Words &&
            rings.any { ring ->
                val around = ring.area.inflate(RING_REACH)
                shape.left < around.right && shape.left + shape.width > around.left &&
                    shape.baseline - shape.size < around.bottom && shape.baseline + shape.size * BELOW_BASELINE > around.top
            }

    companion object {
        val None = TapHints(emptyList(), emptySet())
    }
}

internal fun tapHints(
    taps: List<DrawingMove>,
    spots: Map<String, Spot>,
    shapes: List<DrawnShape>,
): TapHints {
    val shown = taps.mapNotNull { move -> spots[move.id]?.let { move.id to it } }
    val crowded =
        shown.indices.any { first ->
            (first + 1 until shown.size).any {
                shown[first]
                    .second.area
                    .inflate(RING_REACH)
                    .overlaps(shown[it].second.area)
            }
        }
    if (taps.size > MOST_RINGS || crowded) return TapHints(emptyList(), taps.mapTo(HashSet()) { it.id })
    return TapHints(shown.map { (id, spot) -> spot.shapedAs(id, shapes) }, emptySet())
}

/** The spot in the corners of the box that's touched, also when the id is on what's around the box. */
private fun Spot.shapedAs(
    id: String,
    shapes: List<DrawnShape>,
): Spot {
    val box =
        shapes.firstOrNull {
            it is DrawnShape.Box && it.owner == id && abs(it.area.width - area.width) < SAME_SIZE &&
                abs(it.area.height - area.height) < SAME_SIZE
        } as? DrawnShape.Box
    return if (box == null) this else copy(round = box.corners.first().coerceAtLeast(1f))
}

/** [breath] goes from 0 to 1 and back as the ring breathes. */
internal fun DrawScope.drawRing(
    spot: Spot,
    color: Color,
    panel: Color,
    breath: Float,
) {
    val area = spot.area
    val isRound =
        abs(area.width - area.height) < NEARLY_SQUARE && (spot.round == 0f || spot.round >= area.width / 2 - 1) && area.width < SMALL
    scale(1 + RING_GROWS * breath, area.center) {
        listOf(panel to PANEL_WIDTH, color to RING_WIDTH).forEach { (tone, width) ->
            val shown = tone.copy(alpha = tone.alpha * (1 - RING_FADES * breath))
            if (isRound) {
                drawCircle(shown, area.maxDimension / 2 + RING_GAP, area.center, style = Stroke(width))
            } else {
                val around = area.inflate(RING_GAP)
                val corner = CornerRadius((if (spot.round > 0) spot.round else DEFAULT_ROUND) + RING_GAP)
                drawRoundRect(shown, around.topLeft, around.size, corner, Stroke(width))
            }
        }
    }
}

/** Where a dragged thing is on its way, and what holds it: a knob, when it has one, else the thing itself. */
internal class DragHint(
    middle: Offset,
    private val thing: Size,
    private val back: Float?,
    private val on: Float?,
    private val knob: Knob?,
    private val held: Boolean,
) {
    /** Where a finger holds it. */
    val grip = middle + (knob?.offset ?: Offset.Zero)

    fun DrawScope.draw(
        accent: Color,
        panel: Color,
        arrow: Color,
        nudge: Float,
    ) {
        val ways = listOfNotNull(back?.let { it to 0f }, on?.let { it to nudge })
        val isHandle = knob != null || ways.firstOrNull()?.let { (turn) -> thing.reach(turn) < THIN } == true
        if (isHandle) {
            val radius = (if (knob == null) HANDLE else KNOB) + if (held) HELD_GROWS else 0f
            drawCircle(knob?.color ?: accent, radius, grip)
            drawCircle(panel, radius, grip, style = Stroke(OUTLINE))
            ways.forEach { (turn, ahead) -> arrow(grip, turn, ahead) { drawPath(it.small, arrow) } }
        } else {
            val alpha = if (held) HELD_ALPHA else 1f
            ways.forEach { (turn, ahead) ->
                arrow(grip, turn, thing.reach(turn) + ahead) {
                    drawPath(it.large, panel, alpha, Stroke(OUTLINE, join = StrokeJoin.Round))
                    drawPath(it.large, accent, alpha)
                }
            }
        }
    }

    private inline fun DrawScope.arrow(
        center: Offset,
        turn: Float,
        ahead: Float,
        crossinline draw: DrawScope.(Arrows) -> Unit,
    ) = withTransform({
        translate(center.x, center.y)
        rotate(turn * DEGREES, Offset.Zero)
        translate(ahead, 0f)
    }) { draw(Arrows) }

    private object Arrows {
        val small = triangle(3.5f, 10.5f, 5.5f)
        val large = triangle(4f, 15f, 9f)

        private fun triangle(
            near: Float,
            tip: Float,
            half: Float,
        ) = Path().apply {
            moveTo(near, -half)
            lineTo(tip, 0f)
            lineTo(near, half)
            close()
        }
    }
}

private fun Size.reach(turn: Float) = (abs(cos(turn)) * width + abs(sin(turn)) * height) / 2

/** [at] is how far along [stops] it is; each arrow points where the next stop is from there, so on a curve they follow it. */
internal fun dragHint(
    stops: List<Offset>,
    at: Float,
    thing: Rect?,
    knob: Knob?,
    held: Boolean,
): DragHint {
    val here = pointAlong(stops, at)
    val on = if (at < stops.size - 1 - NEARLY_THERE) stops[(at + NEARLY_THERE).toInt() + 1] else null
    val back = if (at > NEARLY_THERE) stops[(ceil(at - NEARLY_THERE).toInt() - 1).coerceAtLeast(0)] else null
    val turnTo = { to: Offset -> atan2(to.y - here.y, to.x - here.x) }
    return DragHint(here, thing?.size ?: Size(TOUCH, TOUCH), back?.let(turnTo), on?.let(turnTo), knob, held)
}

/** The round knob of something on a track: how far it is from the middle of all that moves with it, and the color that tells it apart. */
internal class Knob(
    val offset: Offset,
    val color: Color?,
)

internal fun knobOf(
    shapes: List<DrawnShape>,
    id: String,
    spot: Spot?,
): Knob? {
    val mine = shapes.filter { it.owner == id }
    if (spot == null || mine.any { it is DrawnShape.Image }) return null
    val knob =
        mine.filterIsInstance<DrawnShape.Box>().firstOrNull { box ->
            val (width, height) = box.area.size
            abs(width - height) < NEARLY_ROUND && width in KNOB_SIZES && box.corners.all { it >= width / 2 - 1 }
        } ?: return null
    return Knob(knob.area.center - spot.area.center, listOfNotNull(knob.fill, knob.line?.color).firstOrNull { it.isColorful })
}

private val Color.isColorful get() = alpha > 0.5f && maxOf(red, green, blue) - minOf(red, green, blue) > COLORFUL

/** Where a finger that has gone [by] since it took hold at [from] has brought the thing: a short way is stretched, so every stop is felt. */
internal fun dragged(
    stops: List<Offset>,
    from: Float,
    by: Offset,
): Float {
    val way = (stops.last() - stops.first()).getDistance()
    val slower = if (way > 1) way / maxOf(way, LEAST_REACH) else 1f
    return placeAlong(stops, pointAlong(stops, from) + by * slower)
}

private const val DEGREES = (180 / PI).toFloat()
private const val MOST_RINGS = 2
private const val RING_REACH = 14f
private const val BELOW_BASELINE = 0.3f
private const val SAME_SIZE = 4f
private const val NEARLY_SQUARE = 8f
private const val SMALL = 64f
private const val PANEL_WIDTH = 7f
private const val RING_WIDTH = 3f
private const val RING_GAP = 5f
private const val RING_GROWS = 0.06f
private const val RING_FADES = 0.55f
private const val DEFAULT_ROUND = 8f
private const val THIN = 10f
private const val KNOB = 14f
private const val HANDLE = 15f
private const val HELD_GROWS = 2f
private const val HELD_ALPHA = 0.6f
private const val OUTLINE = 3f
private const val NEARLY_THERE = 0.05f
private const val TOUCH = 44f
private const val NEARLY_ROUND = 2f
private val KNOB_SIZES = 14f..34f
private const val COLORFUL = 60 / 255f
private const val LEAST_REACH = 96f
