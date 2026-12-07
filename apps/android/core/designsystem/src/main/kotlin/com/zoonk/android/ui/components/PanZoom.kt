package com.zoonk.android.ui.components

import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.toSize
import kotlin.math.exp
import kotlin.math.min

/** Main's `pan-zoom.ts`: [x] and [y] are pixels from the frame's middle, the picture fitted at scale 1. */
data class PanZoom(
    val scale: Float = 1f,
    val x: Float = 0f,
    val y: Float = 0f,
) {
    val isFitted: Boolean get() = this == FIT

    fun zoomedIn(frame: Size) = zoomAt(frame, Offset.Zero, scale * ZOOM_STEP)

    fun zoomedOut(frame: Size) = zoomAt(frame, Offset.Zero, scale / ZOOM_STEP)

    companion object {
        val FIT = PanZoom()

        /** Small print reads at about four times the fitted size; further only blurs. */
        const val MAX_SCALE = 5f
        const val ZOOM_STEP = 1.6f
        const val DOUBLE_TAP_SCALE = 2.5f

        val Saver: Saver<PanZoom, Any> =
            listSaver(
                save = { listOf(it.scale, it.x, it.y) },
                restore = { PanZoom(it[0], it[1], it[2]) },
            )
    }
}

/** The side of the square a picture fits in, inside [frame]. */
fun fitSide(frame: Size): Float = min(frame.width, frame.height).coerceAtLeast(0f)

fun PanZoom.clamped(frame: Size): PanZoom {
    val scale = scale.coerceIn(1f, PanZoom.MAX_SCALE)
    val side = fitSide(frame) * scale
    val maxX = ((side - frame.width) / 2).coerceAtLeast(0f)
    val maxY = ((side - frame.height) / 2).coerceAtLeast(0f)
    return PanZoom(scale, x.coerceIn(-maxX, maxX), y.coerceIn(-maxY, maxY))
}

/** Keeps the spot under [point] (from the frame's middle) where it is. */
fun PanZoom.zoomAt(
    frame: Size,
    point: Offset,
    scale: Float,
): PanZoom {
    val next = scale.coerceIn(1f, PanZoom.MAX_SCALE)
    val ratio = next / this.scale
    return PanZoom(next, point.x - (point.x - x) * ratio, point.y - (point.y - y) * ratio).clamped(frame)
}

fun PanZoom.panBy(
    frame: Size,
    delta: Offset,
): PanZoom = copy(x = x + delta.x, y = y + delta.y).clamped(frame)

/**
 * A frame whose picture pinches, drags, scrolls and double-taps to zoom and pan, and answers +, −, 0
 * and the arrows once focused, as main's `usePanZoom`. [onTap] gets a single tap's spot in the frame.
 */
fun Modifier.panZoom(
    view: () -> PanZoom,
    onView: (PanZoom) -> Unit,
    frame: () -> Size,
    onFrame: (Size) -> Unit,
    onTap: ((Offset) -> Unit)? = null,
): Modifier =
    clipToBounds()
        .onSizeChanged {
            onFrame(it.toSize())
            onView(view().clamped(it.toSize()))
        }.pointerInput(Unit) {
            detectTransformGestures { centroid, pan, zoom, _ ->
                val point = centroid - Offset(size.width / 2f, size.height / 2f)
                val current = view()
                onView(current.zoomAt(frame(), point, current.scale * zoom).panBy(frame(), pan))
            }
        }.pointerInput(onTap) {
            detectTapGestures(
                onTap = onTap,
                onDoubleTap = { tap ->
                    val current = view()
                    val point = tap - Offset(size.width / 2f, size.height / 2f)
                    onView(if (current.scale > 1f) PanZoom.FIT else current.zoomAt(frame(), point, PanZoom.DOUBLE_TAP_SCALE))
                },
            )
        }.pointerInput(Unit) {
            awaitPointerEventScope {
                while (true) {
                    val event = awaitPointerEvent()
                    if (event.type != PointerEventType.Scroll) continue
                    val change = event.changes.first()
                    val point = change.position - Offset(size.width / 2f, size.height / 2f)
                    val current = view()
                    onView(current.zoomAt(frame(), point, current.scale * exp(-change.scrollDelta.y * WHEEL_ZOOM)))
                    change.consume()
                }
            }
        }.onKeyEvent { event ->
            if (event.type != KeyEventType.KeyDown) return@onKeyEvent false
            val current = view()
            val bounds = frame()
            val next =
                when (event.key) {
                    Key.Plus, Key.Equals, Key.NumPadAdd -> current.zoomedIn(bounds)
                    Key.Minus, Key.NumPadSubtract -> current.zoomedOut(bounds)
                    Key.Zero, Key.NumPad0 -> PanZoom.FIT
                    Key.DirectionUp -> current.panBy(bounds, Offset(0f, ARROW_STEP))
                    Key.DirectionDown -> current.panBy(bounds, Offset(0f, -ARROW_STEP))
                    Key.DirectionLeft -> current.panBy(bounds, Offset(ARROW_STEP, 0f))
                    Key.DirectionRight -> current.panBy(bounds, Offset(-ARROW_STEP, 0f))
                    else -> null
                }
            next?.let(onView)
            next != null
        }.focusable()

/** A wheel notch zooms by about a fifth, as on main. */
private const val WHEEL_ZOOM = 0.2f
private const val ARROW_STEP = 80f
