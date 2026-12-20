package com.zoonk.android.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/**
 * Main's `shimmer`: a light passing over a wait's words while it waits, so a line that names the work
 * moves with it. With animations off the light rests past the words' end, so they read still.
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

    var width by remember { mutableIntStateOf(0) }
    val phase by rememberInfiniteTransition(label = "shimmer").animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(SHIMMER_MS, easing = LinearEasing)),
        label = "shimmer phase",
    )
    val band = with(LocalDensity.current) { SHIMMER_BAND.toPx() }
    val travel = if (LocalLayoutDirection.current == LayoutDirection.Rtl) 1f - phase else phase
    val center = -band + (width + band * 2) * travel
    // Lighter than the words on a light page and brighter on a dark one, as main's highlight is.
    val dark = MaterialTheme.colorScheme.background.luminance() < HALF
    val highlight = if (dark) MaterialTheme.colorScheme.onSurface else color.copy(alpha = LIGHT_HIGHLIGHT_ALPHA)
    val brush = Brush.linearGradient(listOf(color, highlight, color), Offset(center - band, 0f), Offset(center + band, 0f))

    Text(text, modifier.onSizeChanged { width = it.width }, style = style.copy(brush = brush))
}

private const val SHIMMER_MS = 2000
private const val HALF = 0.5f
private const val LIGHT_HIGHLIGHT_ALPHA = 0.2f
private val SHIMMER_BAND = 48.dp
