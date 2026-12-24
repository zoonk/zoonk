package com.zoonk.android.feature.guide

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GuideAmounts
import com.zoonk.api.models.GuidePartState
import kotlin.math.abs

/** Each amount as a bar, against the one they're all compared with. */
@Composable
internal fun AmountsBlock(block: GuideAmounts) {
    val locale = currentLocale()
    val limit = block.limit
    val top = maxOf(block.bars.maxOf { it.value }, limit?.value ?: 0.0) * HEADROOM
    val share = { amount: Double -> if (top <= 0) 0f else (amount.coerceAtLeast(0.0) / top).toFloat() }
    val money = { amount: Double -> formatAmount(amount, locale, block.unit) }
    val growth = LocalDensity.current.fontScale.coerceIn(1f, MAX_GROWTH)
    val limitRoom = if (limit == null) 0.dp else LIMIT_ROOM * growth
    val height = (windowHeight() * PLOT_SHARE).coerceIn(PLOT_LEAST, PLOT_MOST)

    Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
        BoxWithConstraints(Modifier.fillMaxWidth().height(height).ground()) {
            Bars(block, share, Modifier.matchParentSize().padding(end = limitRoom))
            if (limit != null) {
                val ink = MaterialTheme.colorScheme.onSurface
                Canvas(Modifier.matchParentSize()) {
                    val y = size.height * (1 - share(limit.value))
                    val dash = LIMIT_DASH.toPx()
                    drawLine(
                        ink,
                        Offset(0f, y),
                        Offset(size.width, y),
                        strokeWidth = LINE.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash)),
                    )
                }
                Column(
                    Modifier
                        .align(Alignment.TopEnd)
                        .offset(y = height * (1 - share(limit.value)) + LABEL_GAP)
                        .width(limitRoom - BAR_GAP / 2),
                    horizontalAlignment = Alignment.End,
                ) {
                    RichInlineText(
                        limit.label,
                        style =
                            MaterialTheme.typography.labelMedium.copy(
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.End,
                            ),
                    )
                    Text(
                        money(limit.value),
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
                        textAlign = TextAlign.End,
                    )
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(top = 10.dp, end = limitRoom),
            horizontalArrangement = Arrangement.spacedBy(BAR_GAP),
        ) {
            block.bars.forEach { bar ->
                Column(Modifier.weight(1f).litPart(bar.state), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        money(bar.value),
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
                        textAlign = TextAlign.Center,
                    )
                    RichInlineText(
                        bar.label,
                        style =
                            MaterialTheme.typography.bodyMedium.copy(
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                            ),
                    )
                }
            }
        }
    }
}

/** What the bars stand on, clear enough to read their height from. */
@Composable
private fun Modifier.ground(): Modifier {
    val ink = MaterialTheme.colorScheme.onSurface.copy(alpha = GROUND_ALPHA)
    return drawBehind { drawLine(ink, Offset(0f, size.height), Offset(size.width, size.height), strokeWidth = 1.dp.toPx()) }
}

@Composable
private fun Bars(
    block: GuideAmounts,
    share: (Double) -> Float,
    modifier: Modifier,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val gap = MaterialTheme.zoonk.vizHighlight
    val gapFill = highlighterColor()
    val limit = block.limit?.value

    Box(modifier) {
        Canvas(Modifier.matchParentSize()) {
            val column = (size.width - BAR_GAP.toPx() * (block.bars.size - 1)) / block.bars.size
            val width = minOf(column, BAR_WIDEST.toPx())
            val corner = CornerRadius(ZoonkRadius.md.toPx())
            block.bars.forEachIndexed { index, bar ->
                val place = if (layoutDirection == LayoutDirection.Rtl) block.bars.lastIndex - index else index
                val left = place * (column + BAR_GAP.toPx()) + (column - width) / 2

                fun piece(
                    from: Float,
                    to: Float,
                    inset: Float = 0f,
                    top: CornerRadius = corner,
                ) = Path().apply {
                    val box =
                        Rect(
                            Offset(left + inset, size.height * (1 - to) + inset),
                            Size(
                                width - inset * 2,
                                size.height * (to - from) - inset * 2,
                            ),
                        )
                    addRoundRect(RoundRect(box, topLeft = top, topRight = top))
                }

                // A bar past the line is solid up to it, so what's too much stands apart.
                val isApart = limit != null && bar.state == GuidePartState.NOW && abs(bar.value - limit) > 0
                val isOver = isApart && bar.value > limit
                drawPath(piece(0f, share(if (isOver) limit else bar.value), top = if (isOver) CornerRadius.Zero else corner), accent)
                if (isApart) {
                    val from = share(minOf(bar.value, limit))
                    val to = share(maxOf(bar.value, limit))
                    drawPath(piece(from, to), gapFill)
                    drawPath(
                        piece(from, to, inset = LINE.toPx() / 2),
                        gap,
                        style = Stroke(LINE.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(GAP_DASH.toPx(), GAP_DASH.toPx()))),
                    )
                }
            }
        }
    }
}

/** Room over the tallest bar, so the line's own words never sit on it. */
private const val HEADROOM = 1.12
private const val GROUND_ALPHA = 0.3f
private const val PLOT_SHARE = 0.3f
private val PLOT_LEAST = 136.dp
private val PLOT_MOST = 240.dp
private const val MAX_GROWTH = 1.6f
private val LIMIT_ROOM = 80.dp
private val BAR_GAP = 16.dp
private val BAR_WIDEST = 96.dp
private val LINE = 2.dp
private val LIMIT_DASH = 5.dp
private val GAP_DASH = 4.dp
private val LABEL_GAP = 6.dp
