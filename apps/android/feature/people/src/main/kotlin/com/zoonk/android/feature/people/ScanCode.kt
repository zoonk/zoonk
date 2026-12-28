package com.zoonk.android.feature.people

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import coil3.Image
import kotlin.math.ceil

/**
 * Main's `ScanCode`: an address to scan, in rounded squares with room in the middle for a face. Ink on white in dark mode too,
 * or a camera doesn't read it. [rows] is a `1` for each dark square and a `0` for a light one.
 */
@Composable
internal fun ScanCode(
    rows: List<String>,
    label: String,
    modifier: Modifier = Modifier,
    middle: @Composable (size: Dp) -> Unit,
) = BoxWithConstraints(
    modifier.aspectRatio(1f).background(Color.White).semantics {
        contentDescription = label
        role = Role.Image
    },
    contentAlignment = Alignment.Center,
) {
    val squares = remember(rows) { drawnSquares(rows) }
    Canvas(Modifier.fillMaxSize()) {
        val unit = size.minDimension / (rows.size + BORDER * 2)
        translate(BORDER * unit, BORDER * unit) {
            squares.forEach { (x, y) ->
                drawRoundRect(
                    Color.Black,
                    Offset((x + SQUARE_INSET) * unit, (y + SQUARE_INSET) * unit),
                    Size(SQUARE_WIDTH * unit, SQUARE_WIDTH * unit),
                    CornerRadius(SQUARE_CORNER * unit),
                )
            }
            corners(rows.size).forEach { (x, y) -> finder(x, y, unit) }
        }
    }
    middle(maxWidth * MIDDLE_PHOTO)
}

/** A finder is a ring one square thick around a filled middle. */
private fun DrawScope.finder(
    x: Int,
    y: Int,
    unit: Float,
) {
    drawRoundRect(
        Color.Black,
        Offset((x + RING_INSET) * unit, (y + RING_INSET) * unit),
        Size((FINDER - 1) * unit, (FINDER - 1) * unit),
        CornerRadius(RING_CORNER * unit),
        style = Stroke(unit),
    )
    drawRoundRect(
        Color.Black,
        Offset((x + EYE_INSET) * unit, (y + EYE_INSET) * unit),
        Size(EYE_WIDTH * unit, EYE_WIDTH * unit),
        CornerRadius(EYE_CORNER * unit),
    )
}

private fun corners(size: Int) = listOf(0 to 0, size - FINDER to 0, 0 to size - FINDER)

/** Every dark square but the finders' and the empty middle's, an odd number across as every code's side is. */
internal fun drawnSquares(rows: List<String>): List<Pair<Int, Int>> {
    val size = rows.size
    val across = ceil(size * MIDDLE_SHARE).toInt().let { if (it % 2 == 0) it + 1 else it }
    val middle = (size - across) / 2
    val kept = corners(size).map { Triple(it.first, it.second, FINDER) } + Triple(middle, middle, across)
    return rows.flatMapIndexed { y, row ->
        row.mapIndexedNotNull { x, square ->
            (x to y).takeIf {
                square == '1' &&
                    kept.none { (left, top, width) -> x in left until left + width && y in top until top + width }
            }
        }
    }
}

private const val FINDER = 7

/** How much of the code's side the empty middle takes. The code's correction makes up for it. */
private const val MIDDLE_SHARE = 0.2
private const val MIDDLE_PHOTO = 0.17f

/** The quiet zone a phone's camera needs. */
private const val BORDER = 2
private const val SQUARE_INSET = 0.05f
private const val SQUARE_WIDTH = 0.9f
private const val SQUARE_CORNER = 0.3f
private const val RING_INSET = 0.5f
private const val RING_CORNER = 1.7f
private const val EYE_INSET = 2f
private const val EYE_WIDTH = 3f
private const val EYE_CORNER = 0.9f
