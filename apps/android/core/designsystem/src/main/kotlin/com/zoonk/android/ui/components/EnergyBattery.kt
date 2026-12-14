package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk

/** [Mark] is the battery small enough for a row, one fill; [Object] is a screen's object, five cells. */
enum class BatterySize(
    internal val cells: Int,
    internal val gap: Float,
    internal val pad: Float,
    internal val radius: Float,
    internal val shell: Float,
    internal val stroke: Float,
) {
    Mark(cells = 1, gap = 0f, pad = 13f, radius = 3f, shell = 12f, stroke = 7f),
    Object(cells = 5, gap = 3.5f, pad = 9f, radius = 3.5f, shell = 11f, stroke = 4f),
}

/**
 * Main's `EnergyBattery`: Energy as a battery on its side that fills in amber, as wide as [modifier]
 * makes it. [share] and [from] run 0 to 1: with [from], the charge it gained fills in once, cell by
 * cell, where the screen celebrates. Decorative unless it has a [label].
 */
@Composable
fun EnergyBattery(
    share: Float,
    modifier: Modifier = Modifier,
    size: BatterySize = BatterySize.Mark,
    from: Float? = null,
    label: String? = null,
) {
    val full = share.coerceIn(0f, 1f)
    val before = from?.coerceIn(0f, full) ?: full
    val animates = before < full && celebrates()
    val gained = remember { Animatable(if (animates) 0f else 1f) }
    LaunchedEffect(animates) {
        if (animates) gained.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS + size.cells * STAGGER_MILLIS, easing = ZoonkMotion.EaseOut))
    }

    val ink = MaterialTheme.colorScheme.onSurface.let { if (size == BatterySize.Mark) it.copy(alpha = MARK_INK) else it }
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val energy = MaterialTheme.zoonk.energy
    val look = size

    Canvas(
        modifier
            .aspectRatio(BOX_WIDTH / BOX_HEIGHT)
            .then(if (label == null) Modifier.clearAndSetSemantics {} else Modifier.semantics { contentDescription = label }),
    ) {
        val fit = this.size.width / BOX_WIDTH
        val rtl = layoutDirection == LayoutDirection.Rtl
        withTransform({
            if (rtl) translate(this.size.width, 0f)
            scale(if (rtl) -fit else fit, fit, pivot = Offset.Zero)
        }) {
            val body = BOX_WIDTH - CAP_WIDTH - CAP_GAP
            drawRoundRect(
                ink,
                topLeft = Offset(look.stroke / 2, look.stroke / 2),
                size = Size(body - look.stroke, BOX_HEIGHT - look.stroke),
                cornerRadius = CornerRadius(look.shell),
                style = Stroke(look.stroke),
            )
            drawRoundRect(
                ink,
                topLeft = Offset(BOX_WIDTH - CAP_WIDTH - 1f, (BOX_HEIGHT - CAP_HEIGHT) / 2),
                size = Size(CAP_WIDTH, CAP_HEIGHT),
                cornerRadius = CornerRadius(CAP_RADIUS),
            )

            val room = body - look.pad * 2
            val cell = (room - look.gap * (look.cells - 1)) / look.cells
            val height = BOX_HEIGHT - look.pad * 2
            val reached = before + (full - before) * gained.value

            repeat(look.cells) { index ->
                val x = look.pad + index * (cell + look.gap)
                val cellSize = Size(cell, height)
                val shape = Path().apply { addRoundRect(RoundRect(x, look.pad, x + cell, look.pad + height, CornerRadius(look.radius))) }
                drawPath(shape, track)
                val filled = (reached * look.cells - index).coerceIn(0f, 1f)
                if (filled > 0f) {
                    clipPath(shape) { drawRect(energy, Offset(x, look.pad), cellSize.copy(width = cell * filled)) }
                }
            }
        }
    }
}

private const val BOX_WIDTH = 100f
private const val BOX_HEIGHT = 52f
private const val CAP_WIDTH = 7f
private const val CAP_HEIGHT = 18f
private const val CAP_RADIUS = 3f
private const val CAP_GAP = 3f
private const val MARK_INK = 0.55f
private const val STAGGER_MILLIS = 90
