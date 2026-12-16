package com.zoonk.android.feature.stats

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ChartInspector
import com.zoonk.android.ui.components.ChartTooltip
import com.zoonk.android.ui.components.ChartTooltipArea
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.wrappedAs
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/** A group with too few answers to count draws no result: a dash for its value, and among the rings a dashed circle. */
internal enum class PatternState { Best, Counted, Empty }

/** [value] and [note] are the tooltip's lines; [label] is the name under the column, [name] in full, with its [hours] beside it. */
internal data class PatternColumn(
    val name: String,
    val label: String,
    val state: PatternState,
    val share: Float,
    val value: String,
    val note: String?,
    val hours: String? = null,
    @param:DrawableRes val icon: Int? = null,
)

internal sealed interface PatternDrawing {
    data class Bars(
        val fullBar: Dp,
    ) : PatternDrawing

    data object Rings : PatternDrawing
}

@Composable
internal fun PatternChart(
    title: String,
    bestLabel: String,
    columns: List<PatternColumn>,
    drawing: PatternDrawing,
    inspector: ChartInspector,
    modifier: Modifier = Modifier,
    detail: String? = null,
    legend: String? = null,
) {
    if (columns.isEmpty()) return

    val chart = remember { Any() }
    val active = inspector.indexIn(chart)?.takeIf { it in columns.indices }
    val perRow = if (drawing == PatternDrawing.Rings && isLargeText()) RINGS_PER_ROW else columns.size
    val rows = columns.chunked(perRow)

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
                    val width = area.width / perRow
                    val height = area.height / rows.size
                    val left = it % perRow * width
                    val top = it / perRow * height
                    IntRect(left = left, top = top, right = left + width, bottom = top + height)
                }
            },
            inspector = inspector,
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                rows.forEachIndexed { rowIndex, row ->
                    Row(Modifier.fillMaxWidth()) {
                        row.forEachIndexed { place, column ->
                            val index = rowIndex * perRow + place
                            PatternColumnView(
                                column = column,
                                bestLabel = bestLabel,
                                drawing = drawing,
                                active = index == active,
                                onInspect = { inspector.inspect(chart, index) },
                                modifier = Modifier.weight(1f),
                            )
                        }
                        repeat(perRow - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }

        legend?.let { PatternLegend(it) }
    }
}

@Composable
internal fun PatternLegend(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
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

    val shape =
        modifier
            .clip(RoundedCornerShape(ZoonkRadius.lg))
            .background(if (active) scheme.surfaceContainerHigh else Color.Transparent)
            .selectable(selected = active, onClick = onInspect)
            .clearAndSetSemantics { contentDescription = spoken }
    val name: @Composable () -> Unit = {
        val style = MaterialTheme.typography.bodySmall.wrappedAs(MaterialTheme.typography.labelSmall)
        Text(
            column.label,
            modifier = Modifier.padding(horizontal = 2.dp),
            color = if (best) scheme.onSurface else scheme.onSurfaceVariant,
            style = style,
            autoSize = if (drawing is PatternDrawing.Bars) fitLabel(style.fontSize) else null,
            fontWeight = if (best) FontWeight.Medium else null,
            textAlign = TextAlign.Center,
            maxLines = if (drawing is PatternDrawing.Bars) 1 else 2,
            overflow = TextOverflow.Ellipsis,
        )
    }

    when (drawing) {
        is PatternDrawing.Bars -> {
            Column(
                shape.padding(top = 4.dp, bottom = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                PatternPlot(column, drawing.fullBar)
                name()
            }
        }

        PatternDrawing.Rings -> {
            Column(shape.padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                TimeRing(column)
                Spacer(Modifier.height(12.dp))
                if (column.state == PatternState.Empty) {
                    Text(PATTERN_DASH, color = scheme.onSurfaceVariant, style = MaterialTheme.typography.headlineSmall)
                } else {
                    Readout(column.value, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
                }
                Spacer(Modifier.height(4.dp))
                name()
                column.hours?.let {
                    Text(
                        it,
                        color = MaterialTheme.zoonk.faint,
                        style = MaterialTheme.zoonkType.data,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                    )
                }
            }
        }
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
            autoSize = fitLabel(valueStyle.fontSize),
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

@Composable
private fun TimeRing(column: PatternColumn) {
    val scheme = MaterialTheme.colorScheme
    val best = column.state == PatternState.Best
    val icon: @Composable () -> Unit = {
        column.icon?.let {
            Icon(painterResource(it), null, Modifier.size(RING_ICON), tint = if (best) scheme.onSurface else scheme.onSurfaceVariant)
        }
    }

    if (column.state != PatternState.Empty) {
        GoalRing(column.share, size = RING, quiet = !best) { icon() }
        return
    }

    Box(
        Modifier.size(RING).dashedBorder(RING_DASHED_LINE, MaterialTheme.zoonk.faint, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        icon()
    }
}

internal const val PATTERN_DASH = "–"
private const val RINGS_PER_ROW = 2
private const val COUNTED_ALPHA = 0.45f
private val CROWN = 24.dp
private val CROWN_ICON = 14.dp
private val VALUE_GAP = 4.dp
private val BASELINE = 1.dp
private val BAR_WIDTH = 32.dp
private val BAR_CORNER = 3.dp
private val MIN_BAR = 2.dp
private val RING = 56.dp
private val RING_ICON = 20.dp
private val RING_DASHED_LINE = 1.5.dp

@Composable
private fun fitLabel(size: TextUnit): TextAutoSize? {
    val minimum = with(LocalDensity.current) { size.value.dp.toSp() }
    return if (minimum < size) TextAutoSize.StepBased(minFontSize = minimum, maxFontSize = size) else null
}
