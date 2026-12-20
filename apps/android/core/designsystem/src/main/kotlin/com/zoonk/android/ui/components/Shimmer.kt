package com.zoonk.android.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/**
 * Main's `shimmer`: a light passing over a wait's words while it waits, so a line that names the work
 * moves with it. The light is drawn over the words alone, each frame in the draw phase only. With
 * animations off it rests past the words' end, so they read still.
 */
@Composable
fun ShimmerText(
    text: String,
    color: Color,
    style: TextStyle,
    modifier: Modifier = Modifier,
    active: Boolean = true,
) {
    if (!active) {
        Text(text, modifier, color = color, style = style)
        return
    }

    val phase =
        rememberInfiniteTransition(label = "shimmer").animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(SHIMMER_MS, easing = LinearEasing)),
            label = "shimmer phase",
        )
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    // Lighter than the words on a light page and brighter on a dark one, as main's highlight is.
    val dark = MaterialTheme.colorScheme.background.luminance() < HALF
    val highlight =
        if (dark) {
            MaterialTheme.colorScheme.onSurface.copy(alpha = DARK_HIGHLIGHT_ALPHA)
        } else {
            MaterialTheme.colorScheme.background.copy(alpha = LIGHT_HIGHLIGHT_ALPHA)
        }

    Text(
        text,
        modifier
            .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
            .drawWithContent {
                drawContent()
                val band = SHIMMER_BAND.toPx()
                val travel = if (rtl) 1f - phase.value else phase.value
                val center = -band + (size.width + band * 2) * travel
                drawRect(
                    Brush.linearGradient(
                        listOf(Color.Transparent, highlight, Color.Transparent),
                        Offset(center - band, 0f),
                        Offset(center + band, 0f),
                    ),
                    blendMode = BlendMode.SrcAtop,
                )
            },
        color = color,
        style = style,
    )
}

private const val SHIMMER_MS = 2000
private const val HALF = 0.5f
private const val LIGHT_HIGHLIGHT_ALPHA = 0.75f
private const val DARK_HIGHLIGHT_ALPHA = 0.8f
private val SHIMMER_BAND = 48.dp
