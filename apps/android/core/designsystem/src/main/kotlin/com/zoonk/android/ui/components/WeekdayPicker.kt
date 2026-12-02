package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.theme.disabledEmphasis
import java.time.DayOfWeek

/**
 * Main's `WeekdayToggle` row: the week's seven days, Monday to Sunday as the plan's week runs in every language,
 * each a round toggle under its first letter. A study day is filled, a day off a dashed ring, so the week reads at a
 * glance; TalkBack says each day's name in full. A weekday is 0 for Sunday to 6 for Saturday, as the plan counts them.
 */
@Composable
fun WeekdayPicker(
    isOn: (weekday: Int) -> Boolean,
    onToggle: (weekday: Int, on: Boolean) -> Unit,
    modifier: Modifier = Modifier,
    isEnabled: (weekday: Int) -> Boolean = { true },
) {
    BoxWithConstraints(modifier.widthIn(max = WEEK_WIDTH).fillMaxWidth()) {
        // Each circle grows with the text, as marks do, but never past a seventh of the row.
        val size = min(DAY_SIZE * glyphScale(), (maxWidth - DAY_GAP * (DAYS_PER_WEEK - 1)) / DAYS_PER_WEEK)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MONDAY_TO_SUNDAY.forEach { weekday ->
                DayToggle(weekday, isOn(weekday), isEnabled(weekday), { onToggle(weekday, it) }, size)
            }
        }
    }
}

/**
 * Main's `StudyDayMarks`: the same seven days as marks to read, not toggles, a study day filled and a
 * day off dashed. The row as a whole is what a screen makes tappable and names for TalkBack.
 */
@Composable
fun WeekdayMarks(
    isOn: (weekday: Int) -> Boolean,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier.widthIn(max = WEEK_WIDTH).fillMaxWidth().clearAndSetSemantics {}) {
        val size = min(DAY_SIZE * glyphScale(), (maxWidth - DAY_GAP * (DAYS_PER_WEEK - 1)) / DAYS_PER_WEEK)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MONDAY_TO_SUNDAY.forEach { weekday -> DayCircle(weekday, isOn(weekday), enabled = true, size) }
        }
    }
}

@Composable
private fun DayToggle(
    weekday: Int,
    on: Boolean,
    enabled: Boolean,
    onToggle: (Boolean) -> Unit,
    size: androidx.compose.ui.unit.Dp,
) {
    val names = weekdayNames(currentLocale())
    val day = DayOfWeek.of(if (weekday == 0) DAYS_PER_WEEK else weekday)

    // The tap reaches past a small circle to the 48dp a finger needs.
    Box(
        Modifier
            .sizeIn(minWidth = size, minHeight = 48.dp)
            .toggleable(value = on, enabled = enabled, role = Role.Checkbox, onValueChange = onToggle)
            .semantics { contentDescription = names.full.getValue(day) },
        contentAlignment = Alignment.Center,
    ) {
        DayCircle(weekday, on, enabled, size)
    }
}

@Composable
private fun DayCircle(
    weekday: Int,
    on: Boolean,
    enabled: Boolean,
    size: androidx.compose.ui.unit.Dp,
) {
    val names = weekdayNames(currentLocale())
    val day = DayOfWeek.of(if (weekday == 0) DAYS_PER_WEEK else weekday)
    val colors = MaterialTheme.colorScheme
    val ink = if (on) colors.surface else colors.onSurfaceVariant
    val fill = colors.onSurface
    val ring = colors.outline

    Box(
        Modifier
            .size(size)
            .clip(CircleShape)
            .drawBehind {
                if (on) {
                    drawCircle(fill)
                } else {
                    val stroke = 1.dp.toPx()
                    drawCircle(
                        ring,
                        radius = (this.size.minDimension - stroke) / 2,
                        style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(DASH.toPx(), DASH.toPx()))),
                    )
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = names.narrow.getValue(day),
            modifier = Modifier.clearAndSetSemantics {},
            color = if (enabled) ink else ink.disabledEmphasis(),
            style = MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Clip,
        )
    }
}

private const val DAYS_PER_WEEK = 7
private val MONDAY_TO_SUNDAY = listOf(1, 2, 3, 4, 5, 6, 0)

/** Main's `max-w-sm`. */
private val WEEK_WIDTH = 384.dp
private val DAY_SIZE = 40.dp
private val DAY_GAP = 4.dp
private val DASH = 3.dp
