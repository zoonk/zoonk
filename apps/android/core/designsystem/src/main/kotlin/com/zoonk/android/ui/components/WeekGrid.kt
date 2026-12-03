package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.roundToIntRect
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.time.LocalDate

/** A day on a [WeekGrid]: its level's [fill], and what its tooltip says, its [label] over its [value]. */
@Immutable
data class WeekGridDay(
    val date: LocalDate,
    val fill: Color,
    val label: String,
    val value: String,
)

/** [Page] is the grid a page leads with (a month); [Row] keeps more weeks on one screen. */
enum class WeekGridSize(
    internal val gap: Dp,
) {
    Page(6.dp),
    Row(4.dp),
}

/**
 * Main's `WeekGrid`: days as a row a week, a column a weekday, the weekdays' letters over them and
 * each week's first date at its row's start, [today] outlined. [days] start on a week's first day,
 * as the API sends them. No wider than a phone, so a day stays about square. A tapped day shows
 * its label and value in a tooltip; TalkBack reads [summary], then each day.
 */
@Composable
fun WeekGrid(
    days: List<WeekGridDay>,
    weekLabel: (LocalDate) -> String,
    summary: String,
    inspector: ChartInspector,
    modifier: Modifier = Modifier,
    size: WeekGridSize = WeekGridSize.Row,
    today: Int = days.lastIndex,
) {
    if (days.isEmpty()) return

    val locale = currentLocale()
    val letters = weekdayNames(locale).narrow
    val weeks = days.chunked(DAYS_PER_WEEK)
    val chart = remember { Any() }
    val active = inspector.indexIn(chart)?.takeIf { it in days.indices }
    val gap = size.gap
    val faint = MaterialTheme.zoonk.faint
    val labelStyle = MaterialTheme.zoonkType.data.copy(fontSize = MaterialTheme.typography.labelSmall.fontSize)
    val cells = remember(days.size) { arrayOfNulls<LayoutCoordinates>(days.size) }
    val labels = weeks.map { weekLabel(it.first().date) }
    // As the year calendar's weekday names: the column is as wide as its widest date, so large text never cuts one.
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val labelWidth =
        remember(labels, labelStyle, density) {
            val widest = labels.maxOfOrNull { measurer.measure(it, labelStyle, maxLines = 1, softWrap = false).size.width } ?: 0
            maxOf(LABEL_WIDTH, with(density) { widest.toDp() })
        }
    var area by remember { mutableStateOf<LayoutCoordinates?>(null) }

    Column(modifier.widthIn(max = MAX_WIDTH).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(gap)) {
        Row(Modifier.fillMaxWidth().clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(gap)) {
            WeekLabel("", labelStyle, faint, Modifier.width(labelWidth))
            weeks.first().forEach { day ->
                Text(
                    letters[day.date.dayOfWeek].orEmpty(),
                    modifier = Modifier.weight(1f),
                    color = faint,
                    style = labelStyle,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                )
            }
            repeat(DAYS_PER_WEEK - weeks.first().size) { Box(Modifier.weight(1f)) }
        }

        ChartTooltipArea(
            tooltip = active?.let { { ChartTooltip(days[it].label, days[it].value) } },
            anchor = {
                val grid = area
                val cell = active?.let { cells[it] }
                if (grid == null || cell == null || !grid.isAttached ||
                    !cell.isAttached
                ) {
                    null
                } else {
                    grid.localBoundingBoxOf(cell).roundToIntRect()
                }
            },
            inspector = inspector,
        ) {
            Column(
                Modifier.onPlaced { area = it }.semantics { contentDescription = summary },
                verticalArrangement = Arrangement.spacedBy(gap),
            ) {
                weeks.forEachIndexed { weekIndex, week ->
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(gap),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        WeekLabel(labels[weekIndex], labelStyle, faint, Modifier.width(labelWidth))
                        week.forEachIndexed { dayIndex, day ->
                            val index = weekIndex * DAYS_PER_WEEK + dayIndex
                            WeekDay(
                                day = day,
                                today = index == today,
                                active = index == active,
                                modifier = Modifier.weight(1f).onPlaced { cells[index] = it },
                            ) { inspector.inspect(chart, index) }
                        }
                        repeat(DAYS_PER_WEEK - week.size) { Box(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun WeekLabel(
    text: String,
    style: androidx.compose.ui.text.TextStyle,
    color: Color,
    modifier: Modifier,
) {
    Text(text, modifier.clearAndSetSemantics {}, color = color, style = style, maxLines = 1, softWrap = false)
}

/** Today's outline sits just outside its square; the inspected day's ring inside it, readable on every shade. */
@Composable
private fun WeekDay(
    day: WeekGridDay,
    today: Boolean,
    active: Boolean,
    modifier: Modifier,
    onInspect: () -> Unit,
) {
    val shape = RoundedCornerShape(CELL_CORNER)
    val ink = MaterialTheme.colorScheme.onSurface

    Box(
        modifier
            .aspectRatio(1f)
            .then(if (today) Modifier.drawBehind { todayRing(ink) } else Modifier)
            .selectable(selected = active, onClick = onInspect)
            .semantics { contentDescription = listOf(day.label, day.value).joinToString() }
            .background(day.fill, shape)
            .then(
                if (active) {
                    Modifier
                        .border(RING, MaterialTheme.colorScheme.onSurface.copy(alpha = RING_ALPHA), shape)
                } else {
                    Modifier
                },
            ),
    )
}

/** Main's `outline-2 outline-offset-1`: drawn outside the square, so today stays as big as its days. */
private fun DrawScope.todayRing(ink: Color) {
    val width = TODAY_RING.toPx()
    val inset = -(TODAY_OFFSET.toPx() + width / 2)
    val radius = CELL_CORNER.toPx() - inset
    drawRoundRect(
        ink,
        topLeft = Offset(inset, inset),
        size = Size(size.width - inset * 2, size.height - inset * 2),
        cornerRadius = CornerRadius(radius),
        style = Stroke(width),
    )
}

private const val DAYS_PER_WEEK = 7
private val MAX_WIDTH = 448.dp
private val LABEL_WIDTH = 44.dp
private val CELL_CORNER = 6.dp
private val TODAY_RING = 2.dp
private val TODAY_OFFSET = 1.dp
private val RING = 2.dp
private const val RING_ALPHA = 0.5f
