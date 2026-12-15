package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TooltipScope
import androidx.compose.material3.TooltipState
import androidx.compose.material3.adaptive.allVerticalHingeBounds
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.window.PopupPositionProvider
import com.zoonk.android.ui.scaffold.HoldUntilFoldsRead
import com.zoonk.android.ui.scaffold.windowAdaptiveInfo
import kotlin.math.ceil

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TooltipBox(
    positionProvider: PopupPositionProvider,
    tooltip: @Composable TooltipScope.() -> Unit,
    state: TooltipState,
    enableUserInput: Boolean = true,
    content: @Composable () -> Unit,
) {
    val folds = windowAdaptiveInfo().windowPosture.allVerticalHingeBounds
    val width = LocalWindowInfo.current.containerSize.width
    val placement =
        remember(positionProvider, folds, width) {
            if (folds.isEmpty()) positionProvider else BookTooltipPosition(positionProvider, folds, width)
        }
    androidx.compose.material3.TooltipBox(
        positionProvider = placement,
        tooltip = {
            HoldUntilFoldsRead()
            if (placement is BookTooltipPosition) {
                Box(
                    Modifier.layout { measurable, constraints ->
                        val anchor = obtainAnchorBounds()?.takeIf { it.isAttached }
                        val page = placement.page(anchor?.let { it.positionInWindow().x + it.size.width / 2 } ?: 0f)
                        val maxWidth = constraints.constrainWidth(page.last - page.first)
                        val tip = measurable.measure(constraints.copy(maxWidth = maxWidth))
                        layout(tip.width, tip.height) { tip.place(0, 0) }
                    },
                ) { tooltip() }
            } else {
                tooltip()
            }
        },
        state = state,
        enableUserInput = enableUserInput,
        content = content,
    )
}

internal class BookTooltipPosition(
    private val delegate: PopupPositionProvider,
    private val folds: List<Rect>,
    private val width: Int,
) : PopupPositionProvider {
    fun page(center: Float): IntRange {
        var left = 0
        var right = width
        for (fold in folds) {
            if (fold.left <= 0 || fold.right >= width) continue
            if (center < fold.center.x) {
                right = minOf(right, fold.left.toInt())
            } else {
                left = maxOf(left, ceil(fold.right).toInt())
            }
        }
        return left..right
    }

    override fun calculatePosition(
        anchorBounds: IntRect,
        windowSize: IntSize,
        layoutDirection: LayoutDirection,
        popupContentSize: IntSize,
    ): IntOffset {
        val placed = delegate.calculatePosition(anchorBounds, windowSize, layoutDirection, popupContentSize)
        val page = page(anchorBounds.center.x.toFloat())
        return placed.copy(x = placed.x.coerceIn(page.first, maxOf(page.first, page.last - popupContentSize.width)))
    }
}
