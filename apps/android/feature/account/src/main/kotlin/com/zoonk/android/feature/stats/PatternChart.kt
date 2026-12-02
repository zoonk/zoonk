package com.zoonk.android.feature.stats

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ChartInspector
import com.zoonk.android.ui.components.ChartTooltip
import com.zoonk.android.ui.components.ChartTooltipArea
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/** A group with too few answers to count draws no result: a dash on the bars, a dashed circle with its icon among the rings. */
internal enum class PatternState { Best, Counted, Empty }

/**
 * [value] and [note] are the tooltip's lines; [label] is the name under the column, [name] in full, with its [hours] beside it.
 * [number] is what a ring holds.
 */
internal data class PatternColumn(
    val name: String,
    val label: String,
    val state: PatternState,
    val share: Float,
    val value: String,
    val note: String?,
    val number: String = "",
    val hours: String? = null,
    @param:DrawableRes val icon: Int? = null,
)

/** How a [PatternChart] draws each column's result above its name. */
internal sealed interface PatternDrawing {
    /** Main's `PatternChart`: bars rising from one baseline on a 0–100% scale, their value on top, the best one under a crown. */
    data class Bars(
        val fullBar: Dp,
    ) : PatternDrawing

    /** Main's `TimeRings`: one ring a group, filled to its share right, its number inside. */
    data object Rings : PatternDrawing
}

/**
 * Groups compared side by side under [title] and its [detail]. A tapped column shows its detail in a tooltip above it.
 * TalkBack reads each column as one: [bestLabel] for the best, its name, hours, value and note.
 */
@Composable
internal fun PatternChart(
    title: String,
    bestLabel: String,
    columns: List<PatternColumn>,
    drawing: PatternDrawing,
    inspector: ChartInspector,
    modifier: Modifier = Modifier,
    detail: String? = null,
) {
    if (columns.isEmpty()) return

    val chart = remember { Any() }
    val active = inspector.indexIn(chart)?.takeIf { it in columns.indices }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(title, detail = detail)

        ChartTooltipArea(
            tooltip =
                active?.let {
                    val column = columns[it]
                    { ChartTooltip(factsLine(column.name, column.hours), column.value, note = column.note) }
                },
            anchor = { area ->
                active?.let {
                    val width = area.width / columns.size
                    IntRect(left = it * width, top = 0, right = (it + 1) * width, bottom = area.height)
                }
            },
            inspector = inspector,
        ) {
            Row(Modifier.fillMaxWidth()) {
                columns.forEachIndexed { index, column ->
                    PatternColumnView(
                        column = column,
                        bestLabel = bestLabel,
                        drawing = drawing,
                        active = index == active,
                        onInspect = { inspector.inspect(chart, index) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }
    }
}

@Composable
private fun PatternColumnView(
    column: PatternColumn,
    bestLabel: String,
    drawing: PatternDrawing,
    active: Boolean,
    onInspect: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val best = column.state == PatternState.Best
    val spoken = listOfNotNull(bestLabel.takeIf { best }, column.name, column.hours, column.value, column.note).joinToString()

    Column(
        modifier
            .clip(RoundedCornerShape(ZoonkRadius.lg))
            .background(if (active) scheme.surfaceContainerHigh else Color.Transparent)
            .selectable(selected = active, onClick = onInspect)
            .clearAndSetSemantics { contentDescription = spoken }
            .padding(top = 4.dp, bottom = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        when (drawing) {
            is PatternDrawing.Bars -> PatternPlot(column, drawing.fullBar)
            PatternDrawing.Rings -> TimeRing(column)
        }

        Text(
            column.label,
            modifier = Modifier.padding(horizontal = 2.dp),
            color = if (best) scheme.onSurface else scheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall.copy(hyphens = Hyphens.Auto),
            fontWeight = if (best) FontWeight.Medium else null,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** The room above a full bar holds its value and the best column's crown, at any font size. */
@Composable
private fun PatternPlot(
    column: PatternColumn,
    fullBar: Dp,
) {
    val scheme = MaterialTheme.colorScheme
    val best = column.state == PatternState.Best
    val empty = column.state == PatternState.Empty
    val valueStyle = MaterialTheme.zoonkType.data
    val headroom = CROWN + VALUE_GAP * 2 + with(LocalDensity.current) { valueStyle.lineHeight.toDp() }
    val baseline = scheme.outlineVariant

    Column(
        Modifier
            .fillMaxWidth()
            .height(fullBar + headroom + BASELINE)
            .drawBehind {
                val y = size.height - BASELINE.toPx() / 2
                drawLine(baseline, Offset(0f, y), Offset(size.width, y), strokeWidth = BASELINE.toPx())
            }.padding(bottom = BASELINE),
        verticalArrangement = Arrangement.spacedBy(VALUE_GAP, Alignment.Bottom),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (best) {
            Box(Modifier.size(CROWN).background(scheme.tertiary, CircleShape), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(R.drawable.ic_crown),
                    contentDescription = null,
                    modifier = Modifier.size(CROWN_ICON),
                    tint = scheme.background,
                )
            }
        }

        Text(
            if (empty) PATTERN_DASH else column.value,
            modifier = Modifier.wrapContentWidth(unbounded = true),
            color = if (empty) scheme.onSurfaceVariant else scheme.onSurface,
            style = valueStyle,
            fontWeight = if (best) FontWeight.SemiBold else null,
            maxLines = 1,
            softWrap = false,
        )

        if (!empty) {
            Box(
                Modifier
                    .height((fullBar * column.share).coerceAtLeast(MIN_BAR))
                    .widthIn(max = BAR_WIDTH)
                    .fillMaxWidth()
                    .background(
                        if (best) scheme.tertiary else scheme.tertiary.copy(alpha = COUNTED_ALPHA),
                        RoundedCornerShape(topStart = BAR_CORNER, topEnd = BAR_CORNER),
                    ),
            )
        }
    }
}

/** A counted group as a ring with its number; one without enough answers as a dashed circle with its icon. */
@Composable
private fun TimeRing(column: PatternColumn) {
    if (column.state != PatternState.Empty) {
        GoalRing(column.share, size = RING) {
            Text(column.number, style = MaterialTheme.zoonkType.data, fontWeight = FontWeight.Medium)
        }
        return
    }

    val outline = MaterialTheme.zoonk.faint
    Box(
        Modifier.size(RING).drawBehind {
            val line = RING_DASHED_LINE.toPx()
            drawRoundRect(
                outline,
                topLeft = Offset(line / 2, line / 2),
                size = size.copy(width = size.width - line, height = size.height - line),
                cornerRadius = CornerRadius(size.minDimension / 2),
                style = Stroke(line, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))),
            )
        },
        contentAlignment = Alignment.Center,
    ) {
        column.icon?.let {
            Icon(painterResource(it), null, Modifier.size(RING_ICON), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

internal const val PATTERN_DASH = "–"
private const val COUNTED_ALPHA = 0.45f
private val CROWN = 24.dp
private val CROWN_ICON = 14.dp
private val VALUE_GAP = 4.dp
private val BASELINE = 1.dp
private val BAR_WIDTH = 32.dp
private val BAR_CORNER = 3.dp
private val MIN_BAR = 2.dp
private val RING = 48.dp
private val RING_ICON = 16.dp
private val RING_DASHED_LINE = 1.5.dp
