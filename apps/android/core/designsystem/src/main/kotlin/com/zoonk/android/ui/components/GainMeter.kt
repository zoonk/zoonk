package com.zoonk.android.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.ZoonkMotion

/**
 * Main's `GainMeter` in a column (`size="line"`): what there was [before] plus what was just
 * [gained], each a share of the whole, 0 to 1. The gain is the lighter part at the meter's own
 * height, so it reads as the new piece without a word.
 */
@Composable
fun GainMeter(
    before: Float,
    gained: Float,
    modifier: Modifier = Modifier,
    contentDescription: String? = null,
) {
    val had = before.coerceIn(0f, 1f)
    val gain = gained.coerceIn(0f, 1f - had)
    val rest = 1f - had - gain
    val success = MaterialTheme.colorScheme.tertiary

    MeterParts(
        listOfNotNull(
            MeterPart(MeterPart.Fill.Solid(success), had).takeIf { had > 0f },
            MeterPart(MeterPart.Fill.Solid(success.copy(alpha = GAIN_ALPHA)), gain).takeIf { gain > 0f },
            MeterPart(MeterPart.Fill.Track, rest).takeIf { rest > 0f },
        ),
        modifier,
        contentDescription = contentDescription,
    )
}

@Composable
fun StageGainMeter(
    before: Float,
    gained: Float,
    arrives: Boolean,
    modifier: Modifier = Modifier,
) {
    val had = before.coerceIn(0f, 1f)
    val gain = gained.coerceIn(0f, 1f - had)
    val rest = 1f - had - gain
    val success = MaterialTheme.colorScheme.tertiary
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val start = if (LocalLayoutDirection.current == LayoutDirection.Rtl) 1f else 0f
    val fill = remember { Animatable(if (arrives) 0f else 1f) }
    LaunchedEffect(arrives) {
        if (arrives) fill.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, delayMillis = ZoonkMotion.BEAT_MILLIS, easing = ZoonkMotion.EaseOut))
    }

    BoxWithConstraints(modifier.fillMaxWidth().height(STAGE_GAIN_HEIGHT).clearAndSetSemantics {}) {
        val gaps = listOf(had, gain, rest).count { it > 0f } - 1
        val gainWidth = ((maxWidth - STAGE_GAP * gaps) * gain).coerceAtLeast(6.dp)
        Row(
            Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.spacedBy(STAGE_GAP),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (had > 0f) Box(Modifier.weight(had).height(STAGE_BAR_HEIGHT).background(success, CircleShape))
            if (gain > 0f) {
                Box(
                    Modifier
                        .width(gainWidth)
                        .height(STAGE_GAIN_HEIGHT)
                        .graphicsLayer {
                            scaleX = fill.value
                            transformOrigin = TransformOrigin(start, 0.5f)
                        }.drawBehind {
                            val halo = 4.dp.toPx()
                            drawRoundRect(
                                success.copy(alpha = HALO_ALPHA),
                                topLeft = Offset(-halo, -halo),
                                size = Size(size.width + halo * 2, size.height + halo * 2),
                                cornerRadius = CornerRadius(size.height / 2 + halo),
                            )
                        }.background(success, CircleShape),
                )
            }
            if (rest > 0f) Box(Modifier.weight(rest).height(STAGE_BAR_HEIGHT).background(track, CircleShape))
        }
    }
}

private val STAGE_GAP = 3.dp
private const val GAIN_ALPHA = 0.45f
private const val HALO_ALPHA = 0.2f
private val STAGE_BAR_HEIGHT = 12.dp
private val STAGE_GAIN_HEIGHT = 20.dp
