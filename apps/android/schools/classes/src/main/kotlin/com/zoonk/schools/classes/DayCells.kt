package com.zoonk.schools.classes

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.DrawStyle
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.coerceAtMost
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State
import kotlinx.datetime.toJavaLocalDate
import java.time.temporal.ChronoUnit
import java.time.temporal.WeekFields

private class DayCell(
    val week: Int,
    val row: Int,
    val state: State,
)

/** Days as squares, a week to a column and a weekday to a row, with only the weekdays there are. The page says them in words. */
@Composable
internal fun DayCells(days: List<SeeStudentDaysOutputDaysInner>) {
    val locale = currentLocale()
    val cells =
        remember(days, locale) {
            val first = WeekFields.of(locale).firstDayOfWeek
            val placed =
                days.map { day ->
                    val date = day.date.toJavaLocalDate()
                    Triple(date, (date.dayOfWeek.value - first.value + DAYS) % DAYS, day.state)
                }
            val rows = placed.map { it.second }.distinct().sorted()
            val start = placed.minOf { (date, place) -> date.minusDays(place.toLong()) }
            placed.map { (date, place, state) ->
                DayCell((ChronoUnit.DAYS.between(start, date) / DAYS).toInt(), rows.indexOf(place), state)
            }
        }
    val weeks = cells.maxOf { it.week } + 1
    val rows = cells.maxOf { it.row } + 1
    val colors = MaterialTheme.colorScheme
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val side = ((maxWidth - GAP * (weeks - 1)) / weeks).coerceAtMost(LARGEST)
        Canvas(Modifier.size(side * weeks + GAP * (weeks - 1), side * rows + GAP * (rows - 1))) {
            val step = (side + GAP).toPx()
            for (cell in cells) {
                val style: DrawStyle =
                    when (cell.state) {
                        State.LATE -> Stroke(1.5.dp.toPx())
                        State.NOT_TAKEN -> Stroke(1.dp.toPx())
                        else -> Fill
                    }
                val color =
                    when (cell.state) {
                        State.AWAY, State.LATE -> colors.onSurface
                        State.HERE -> colors.tertiary.copy(alpha = 0.3f)
                        State.NOT_TAKEN -> colors.outlineVariant
                        else -> colors.surfaceContainerHighest
                    }
                val inset = if (style is Stroke) style.width / 2 else 0f
                val week = if (isRtl) weeks - 1 - cell.week else cell.week
                drawRoundRect(
                    color,
                    Offset(week * step + inset, cell.row * step + inset),
                    Size(side.toPx() - inset * 2, side.toPx() - inset * 2),
                    CornerRadius(2.dp.toPx()),
                    style,
                )
            }
        }
    }
}

private const val DAYS = 7
private val GAP = 3.dp
private val LARGEST = 14.dp
