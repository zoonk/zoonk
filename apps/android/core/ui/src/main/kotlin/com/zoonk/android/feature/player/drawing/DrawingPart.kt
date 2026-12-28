package com.zoonk.android.feature.player.drawing

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.inset
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.zoonk.api.models.DrawingArea

/** Beside its words a picture this wide would be a sliver, so it gets a row of its own. */
fun List<DrawingArea>.areLong(): Boolean = isNotEmpty() && all { it.width / it.height >= LONG }

/**
 * How a place ended, at a glance: only its [part], as large as fits, without what a finger sets or words too small to read in [box],
 * about the room it gets. The words beside it say the same.
 */
@Composable
fun DrawingPart(
    drawing: Drawing,
    place: Int,
    part: DrawingArea,
    box: DpSize,
    modifier: Modifier = Modifier,
) {
    val dark = isDark()
    val ink = rememberDrawingInk(drawing)
    val area = remember(part) { part.toRect() }
    val shapes =
        remember(drawing, place, area, box, dark) {
            drawing.picture(drawing.ending(place), dark, isTouched = false).filter { it.showsIn(area, box.scaleOf(area)) }
        }

    Canvas(modifier) {
        val scale = minOf(size.width / area.width, size.height / area.height)
        inset((size.width - area.width * scale) / 2, (size.height - area.height * scale) / 2) {
            clipRect { inDrawing(area) { shapes.forEach { with(ink) { draw(it, scale, thicker = lineScale(scale / density)) } } } }
        }
    }
}

/** As large as [part] gets in [box]. */
internal fun Modifier.sizedTo(
    part: DrawingArea,
    box: DpSize,
): Modifier {
    val area = part.toRect()
    val scale = box.scaleOf(area)
    return sizeIn(maxWidth = (area.width * scale).dp, maxHeight = (area.height * scale).dp).aspectRatio(area.width / area.height)
}

private fun DpSize.scaleOf(area: Rect): Float = minOf(width.value / area.width, height.value / area.height)

/** Lines keep the drawing's own thickness when it's enlarged, and stay visible when it's small. */
private fun lineScale(scale: Float): Float = if (scale > 1) 1 / scale else (LEAST_LINE / scale).coerceIn(1f, MOST_THICKENED)

/** Words come whole and big enough to be read, or not at all, and a picture that's mostly out of [part] stays out. */
internal fun DrawnShape.showsIn(
    part: Rect,
    scale: Float,
): Boolean =
    when {
        detail -> {
            false
        }

        this is DrawnShape.Words -> {
            size * scale >= LEAST_WORDS && left >= part.left - 1 && left + width <= part.right + 1 &&
                baseline <= part.bottom && baseline - size * CAPITALS >= part.top - 1
        }

        this is DrawnShape.Image -> {
            part.contains(area.center)
        }

        else -> {
            true
        }
    }

private const val LONG = 2.6
private const val LEAST_LINE = 0.5f
private const val MOST_THICKENED = 2f
private const val LEAST_WORDS = 10f
private const val CAPITALS = 0.75f
