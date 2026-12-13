package com.zoonk.android.ui.components

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.CacheDrawScope
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlin.math.min

/**
 * Main's `scroll-fade-x`: scrolls sideways and fades the start or end only while there's more to
 * scroll that way, each fade growing over the first stretch of scroll toward it. The left fade
 * begins [leftInset] pixels in, past a column that stays put while the rest scrolls under it, such
 * as a program's line numbers.
 */
fun Modifier.fadingHorizontalScroll(
    state: ScrollState,
    leftInset: () -> Float = { 0f },
): Modifier =
    horizontalFade(leftInset) { width ->
        val fade = min(width * FADE_SHARE, FADE_WIDTH.toPx())
        val reveal = REVEAL.toPx()
        fade * min(1f, state.value / reveal) to fade * min(1f, (state.maxValue - state.value) / reveal)
    }.layoutScrollSign()
        .horizontalScroll(state)

/** Main's `scroll-fade-b`: scrolls down and fades the bottom only while there's more below, growing over the last stretch of scroll. */
fun Modifier.fadingVerticalScroll(state: ScrollState): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            val height = size.height
            val fade = min(height * FADE_SHARE, FADE_WIDTH.toPx()) * min(1f, (state.maxValue - state.value) / REVEAL.toPx())
            if (height <= 0f || fade <= 0f) return@drawWithContent
            drawRect(
                Brush.verticalGradient(0f to Color.Black, (height - fade) / height to Color.Black, 1f to Color.Transparent),
                blendMode = BlendMode.DstIn,
            )
        }.layoutScrollSign()
        .verticalScroll(state)

private const val FADE_SHARE = 0.12f
private val FADE_WIDTH = 40.dp

/** Main's `--scroll-fade-reveal`: a fade is whole within the last 16 dp of scroll toward its edge. */
private val REVEAL = 16.dp

internal fun Modifier.horizontalFade(
    leftInset: () -> Float = { 0f },
    edges: CacheDrawScope.(Float) -> Pair<Float, Float>,
): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithCache {
            val width = size.width
            val (start, end) = edges(width)
            if (width <= 0f || (start <= 0f && end <= 0f)) return@drawWithCache onDrawWithContent { drawContent() }
            val (left, right) = if (layoutDirection == LayoutDirection.Rtl) end to start else start to end
            val inset = leftInset().coerceIn(0f, width) / width
            val mask =
                Brush.horizontalGradient(
                    0f to Color.Black,
                    inset to Color.Black,
                    inset to Color.Transparent,
                    inset + left / width to Color.Black,
                    (width - right) / width to Color.Black,
                    1f to Color.Transparent,
                )
            onDrawWithContent {
                drawContent()
                drawRect(mask, blendMode = BlendMode.DstIn)
            }
        }
