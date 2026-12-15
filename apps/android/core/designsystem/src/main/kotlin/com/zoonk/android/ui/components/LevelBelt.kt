package com.zoonk.android.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.clearAndSetSemantics
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's `LevelBelt`: the belt tied and stitched, with one white stripe on its rank bar per level
 * reached. [marked] rings the newest stripe where the screen is about it, and [share] fills the
 * next stripe by how close it is.
 * Decorative: the words beside it say the belt and level.
 */
@Composable
fun LevelBelt(
    belt: Belt,
    level: Int,
    modifier: Modifier = Modifier,
    marked: Boolean = false,
    share: Float? = null,
) {
    val dark = MaterialTheme.colorScheme.background.luminance() < HALF
    val ink = MaterialTheme.colorScheme.onSurface
    val brain = MaterialTheme.zoonk.brain
    val color = if (belt == Belt.Black) Color.Black else belt.color
    val edge =
        when {
            belt == Belt.White -> ink.copy(alpha = WHITE_EDGE)
            belt == Belt.Black && dark -> Color.White.copy(alpha = BLACK_EDGE)
            else -> null
        }
    val knotEdge = edge ?: Color.Black.copy(alpha = KNOT_EDGE)
    val stitch = if (belt in LIGHT_BELTS) Color.Black.copy(alpha = LIGHT_STITCH) else Color.White.copy(alpha = DARK_STITCH)
    val rank = belt.rankBar
    val rankEdge = if (dark) Color.White.copy(alpha = RANK_EDGE) else null

    Canvas(modifier.aspectRatio(WIDTH / HEIGHT).clearAndSetSemantics {}) {
        scale(size.width / WIDTH, pivot = Offset.Zero) {
            TAILS.forEach { tail ->
                drawPath(tail, color)
                edge?.let { drawPath(tail, it, style = Stroke(EDGE_WIDTH)) }
                drawPath(tail, Color.Black.copy(alpha = TAIL_SHADE))
            }

            drawRoundRect(color, Offset(0f, STRAP_TOP), Size(WIDTH, STRAP_HEIGHT), CornerRadius(STRAP_RADIUS))
            edge?.let {
                drawRoundRect(it, Offset(0f, STRAP_TOP), Size(WIDTH, STRAP_HEIGHT), CornerRadius(STRAP_RADIUS), style = Stroke(EDGE_WIDTH))
            }

            stitches(stitch, 10f, 124f)
            stitches(stitch, 176f, 290f)

            drawRect(rank, Offset(RANK_LEFT, STRAP_TOP), Size(RANK_WIDTH, STRAP_HEIGHT))
            rankEdge?.let { drawRect(it, Offset(RANK_LEFT, STRAP_TOP), Size(RANK_WIDTH, STRAP_HEIGHT), style = Stroke(1f)) }

            repeat(LEVELS_PER_BELT) { index ->
                stripe(index, level, marked, share, brain)
            }

            drawRoundRect(color, Offset(KNOT_LEFT, KNOT_TOP), Size(KNOT_WIDTH, KNOT_HEIGHT), CornerRadius(KNOT_RADIUS))
            drawRoundRect(
                knotEdge,
                Offset(KNOT_LEFT, KNOT_TOP),
                Size(KNOT_WIDTH, KNOT_HEIGHT),
                CornerRadius(KNOT_RADIUS),
                style = Stroke(EDGE_WIDTH),
            )
        }
    }
}

private fun DrawScope.stitches(
    color: Color,
    from: Float,
    to: Float,
) {
    val dash = PathEffect.dashPathEffect(floatArrayOf(5f, 4f))
    listOf(STRAP_TOP + STITCH_INSET, STRAP_TOP + STRAP_HEIGHT - STITCH_INSET).forEach { y ->
        drawLine(color, Offset(from, y), Offset(to, y), STITCH_WIDTH, pathEffect = dash)
    }
}

private fun DrawScope.stripe(
    index: Int,
    level: Int,
    marked: Boolean,
    share: Float?,
    brain: Color,
) {
    val x = STRIPES_LEFT + index * STRIPE_PITCH
    val radius = CornerRadius(1f)
    val stripeSize = Size(STRIPE_WIDTH, STRIPE_HEIGHT)

    if (index >= level) {
        drawRoundRect(Color.White.copy(alpha = AHEAD), Offset(x, STRIPE_TOP), stripeSize, radius)
        val filled = if (index == level && share != null) STRIPE_HEIGHT * share.coerceIn(0f, 1f) else 0f
        if (filled > 0f) drawRoundRect(brain, Offset(x, STRIPE_TOP + STRIPE_HEIGHT - filled), Size(STRIPE_WIDTH, filled), radius)
        return
    }

    val newest = index == level - 1
    if (newest && marked) {
        drawRoundRect(
            Color.White.copy(alpha = HALO_ALPHA),
            Offset(x - HALO, STRIPE_TOP - HALO),
            Size(STRIPE_WIDTH + HALO * 2, STRIPE_HEIGHT + HALO * 2),
            CornerRadius(HALO),
        )
    }
    drawRoundRect(Color.White, Offset(x, STRIPE_TOP), stripeSize, radius)
}

private fun polygon(vararg points: Float) =
    Path().apply {
        moveTo(points[0], points[1])
        for (i in 2 until points.size step 2) lineTo(points[i], points[i + 1])
        close()
    }

private val TAILS =
    listOf(
        polygon(134f, 58f, 160f, 58f, 122f, 132f, 92f, 132f),
        polygon(140f, 58f, 166f, 58f, 208f, 132f, 178f, 132f),
    )

private const val WIDTH = 300f
private const val HEIGHT = 136f
private const val STRAP_TOP = 18f
private const val STRAP_HEIGHT = 44f
private const val STRAP_RADIUS = 7f
private const val RANK_LEFT = 186f
private const val RANK_WIDTH = 96f
private const val STRIPE_TOP = 23f
private const val STRIPE_HEIGHT = 34f
private const val STRIPE_WIDTH = 4.5f
private const val STRIPE_PITCH = 9f
private const val STRIPES_LEFT = RANK_LEFT + (RANK_WIDTH - STRIPE_PITCH * LEVELS_PER_BELT + STRIPE_WIDTH) / 2
private const val STITCH_INSET = 12f
private const val STITCH_WIDTH = 1.25f
private const val HALO = 3f
private const val HALO_ALPHA = 0.75f
private const val AHEAD = 0.15f
private const val KNOT_LEFT = 128f
private const val KNOT_TOP = 8f
private const val KNOT_WIDTH = 44f
private const val KNOT_HEIGHT = 64f
private const val KNOT_RADIUS = 11f
private const val EDGE_WIDTH = 1.5f
private const val TAIL_SHADE = 0.12f
private const val WHITE_EDGE = 0.4f
private const val BLACK_EDGE = 0.35f
private const val KNOT_EDGE = 0.15f
private const val LIGHT_STITCH = 0.15f
private const val DARK_STITCH = 0.25f
private const val RANK_EDGE = 0.25f
private const val HALF = 0.5f
private val LIGHT_BELTS = setOf(Belt.White, Belt.Yellow, Belt.Orange, Belt.Green)
