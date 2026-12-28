package com.zoonk.android.ui.components

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.CacheDrawScope
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.layout
import androidx.compose.ui.node.ModifierNodeElement
import androidx.compose.ui.node.requireDensity
import androidx.compose.ui.node.requireLayoutCoordinates
import androidx.compose.ui.platform.InspectorInfo
import androidx.compose.ui.relocation.BringIntoViewModifierNode
import androidx.compose.ui.relocation.bringIntoView
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import com.zoonk.android.designsystem.BuildConfig
import kotlin.math.max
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
        val fade = horizontalFadeWidth(width)
        val reveal = REVEAL.toPx()
        fade * min(1f, state.value / reveal) to fade * min(1f, (state.maxValue - state.value) / reveal)
    }.layoutScrollSign()
        .horizontalScroll(state)
        .then(ClearOfFadeElement(state))

private fun Density.horizontalFadeWidth(width: Float): Float = min(width * FADE_SHARE, FADE_WIDTH.toPx())

private data class ClearOfFadeElement(
    val state: ScrollState,
) : ModifierNodeElement<ClearOfFadeNode>() {
    override fun create() = ClearOfFadeNode(state)

    override fun update(node: ClearOfFadeNode) {
        node.state = state
    }

    override fun InspectorInfo.inspectableProperties() {
        name = "clearOfFade"
    }
}

/** Compose brings what the keyboard focused only to the scroller's edge, under the fade, so its bounds ask for the fade's room too. */
private class ClearOfFadeNode(
    var state: ScrollState,
) : Modifier.Node(),
    BringIntoViewModifierNode {
    override suspend fun bringIntoView(
        childCoordinates: LayoutCoordinates,
        boundsProvider: () -> Rect?,
    ) {
        bringIntoView {
            boundsProvider()?.let { bounds ->
                val content = requireLayoutCoordinates()
                val target = bounds.translate(content.localPositionOf(childCoordinates, Offset.Zero))
                val room = state.viewportSize.toFloat()
                val margin = min(requireDensity().horizontalFadeWidth(room), max(0f, (room - target.width) / 2))
                Rect(
                    left = max(0f, target.left - margin),
                    top = target.top,
                    right = min(content.size.width.toFloat(), target.right + margin),
                    bottom = target.bottom,
                )
            }
        }
    }
}

val EditorScrollKey = SemanticsPropertyKey<() -> Int>("ZoonkEditorScroll")
val FoldedPassageKey = SemanticsPropertyKey<Boolean>("ZoonkFoldedPassage")

internal fun Modifier.editorScrollSign(scroll: ScrollState): Modifier =
    if (BuildConfig.DEBUG) semantics { this[EditorScrollKey] = { scroll.maxValue } } else this

/** Fade only the editable words. The outline, placeholder, count and controls stay solid. */
@Composable
internal fun EditorViewport(
    scroll: ScrollState,
    lineHeight: TextUnit,
    words: @Composable () -> Unit,
) {
    Box(Modifier.wholeLines(lineHeight).verticalFade(scroll, bothEdges = true), propagateMinConstraints = true) { words() }
}

private fun Modifier.wholeLines(lineHeight: TextUnit): Modifier =
    layout { measurable, constraints ->
        val line = if (lineHeight.isSp) lineHeight.roundToPx() else 0
        val limit = constraints.maxHeight
        val height = if (constraints.hasBoundedHeight && line in 1..limit) limit - limit % line else limit
        val field = measurable.measure(constraints.copy(minHeight = min(constraints.minHeight, height), maxHeight = height))
        layout(field.width, maxOf(field.height, constraints.minHeight)) { field.place(0, 0) }
    }

fun Modifier.foldedPassage(): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            drawRect(Brush.verticalGradient(0.4f to Color.Black, 1f to Color.Transparent), blendMode = BlendMode.DstIn)
        }.then(if (BuildConfig.DEBUG) Modifier.semantics { this[FoldedPassageKey] = true } else Modifier)

/** Main's `scroll-fade-b`: scrolls down and fades the bottom only while there's more below, growing over the last stretch of scroll. */
fun Modifier.fadingVerticalScroll(state: ScrollState): Modifier =
    verticalFade(state, bothEdges = false).layoutScrollSign().verticalScroll(state)

private fun Modifier.verticalFade(
    state: ScrollState,
    bothEdges: Boolean,
): Modifier =
    graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
        .drawWithContent {
            drawContent()
            val height = size.height
            if (height <= 0f || state.maxValue == 0 || state.maxValue == Int.MAX_VALUE) return@drawWithContent
            val fade = min(if (bothEdges) height / 3 else height * FADE_SHARE, FADE_WIDTH.toPx())
            val top = if (bothEdges) fade * min(1f, state.value / REVEAL.toPx()) else 0f
            val bottom = fade * min(1f, (state.maxValue - state.value) / REVEAL.toPx())
            if (top <= 0f && bottom <= 0f) return@drawWithContent
            drawRect(
                Brush.verticalGradient(
                    0f to Color.Transparent,
                    top / height to Color.Black,
                    (height - bottom) / height to Color.Black,
                    1f to Color.Transparent,
                ),
                blendMode = BlendMode.DstIn,
            )
        }

private const val FADE_SHARE = 0.12f
val FADE_WIDTH = 40.dp

/** Main's `--scroll-fade-reveal`: a fade is whole within the last 16 dp of scroll toward its edge. */
private val REVEAL = 16.dp

/** Fades the edges of a lazy [row] past which it goes on. What must stay readable is scrolled [fade] clear of them. */
fun Modifier.fadeCutEdges(
    row: LazyListState,
    fade: Dp = FADE_WIDTH,
): Modifier =
    horizontalFade {
        val start = if (row.canScrollBackward) fade.toPx() else 0f
        val end = if (row.canScrollForward) fade.toPx() else 0f
        start to end
    }.layoutScrollSign()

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
