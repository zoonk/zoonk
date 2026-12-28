package com.zoonk.android.feature.player.drawing

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.zoonk.api.models.DrawingArea

/**
 * How a place ended, at a glance: only its [part], as large as fits in [box], without what a finger sets or words too small to read
 * there. The words beside it say the same.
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
    val scale = minOf(box.width.value / area.width, box.height.value / area.height)
    val shapes = remember(drawing, place, area, dark) { drawing.picture(drawing.ending(place), dark).filter { it.showsIn(area, scale) } }

    Box(modifier.width(box.width), contentAlignment = Alignment.Center) {
        Canvas(
            Modifier
                .sizeIn(maxWidth = (area.width * scale).dp, maxHeight = (area.height * scale).dp)
                .aspectRatio(area.width / area.height)
                .clipToBounds(),
        ) {
            inDrawing(area) { pixels -> shapes.forEach { with(ink) { draw(it, pixels, thicker = (HALF / scale).coerceIn(1f, 2f)) } } }
        }
    }
}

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

private const val HALF = 0.5f
private const val LEAST_WORDS = 10f
private const val CAPITALS = 0.75f
