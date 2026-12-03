package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.theme.withTabularFigures

/** Core's daily [times], with the ones shown among them. */
fun pickerTimes(
    times: List<Long>,
    vararg shown: Int?,
): List<Int> = (times.map(Long::toInt) + shown.filterNotNull()).distinct().sorted()

/** The daily times' menu, opened at the time [shown]. */
@Composable
fun TimeMenu(
    expanded: Boolean,
    onDismissRequest: () -> Unit,
    times: List<Int>,
    shown: Int?,
    onPick: (Int) -> Unit,
    label: @Composable (Int) -> String = { formatMinutes(it, currentLocale()) },
) {
    val itemHeight = with(LocalDensity.current) { MENU_ITEM_HEIGHT.roundToPx() }
    val scroll = remember(expanded, shown) { ScrollState(times.indexOf(shown).coerceAtLeast(0) * itemHeight) }

    DropdownMenu(expanded = expanded, onDismissRequest = onDismissRequest, scrollState = scroll) {
        times.forEach { time ->
            DropdownMenuItem(
                text = { Text(label(time)) },
                onClick = {
                    onDismissRequest()
                    onPick(time)
                },
            )
        }
    }
}

/**
 * Main's daily time picker: the big time a day, picked from core's [times]; its menu marks the time the plan
 * [suggested]. As a [stepper], "45 min a day" sits between a minus and a plus, each a step through the times there
 * are, and the time itself still opens the whole list.
 */
@Composable
fun DailyTimePicker(
    times: List<Long>,
    minutes: Int?,
    label: String,
    onChange: (Int) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    suggested: Int? = null,
    stale: Boolean = false,
    stepper: Boolean = false,
) {
    if (minutes != null && stepper) {
        val steps = pickerTimes(times, minutes, suggested)
        val at = steps.indexOf(minutes)
        val less = steps.getOrNull(at - 1)
        val more = steps.getOrNull(at + 1)

        Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            TimeStep(R.drawable.ic_remove, stringResource(R.string.daily_time_less), less?.takeIf { enabled }, onChange)
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                TimeReadout(times, minutes, label, onChange, Modifier, enabled, suggested, stale, perDay = true)
            }
            TimeStep(R.drawable.ic_add, stringResource(R.string.daily_time_more), more?.takeIf { enabled }, onChange)
        }
        return
    }
    TimeReadout(times, minutes, label, onChange, modifier, enabled, suggested, stale, perDay = false)
}

/** A round step to the [next] time; with none (the list's end, or a time saving) it waits, dimmed but focusable. */
@Composable
private fun TimeStep(
    @DrawableRes icon: Int,
    label: String,
    next: Int?,
    onChange: (Int) -> Unit,
) {
    OutlinedIconButton(
        onClick = { next?.let(onChange) },
        modifier = Modifier.semantics { contentDescription = label },
        enabled = next != null,
        size = ButtonSize.Large,
        shape = CircleShape,
    ) {
        Icon(painterResource(icon), contentDescription = null)
    }
}

@Composable
private fun TimeReadout(
    times: List<Long>,
    minutes: Int?,
    label: String,
    onChange: (Int) -> Unit,
    modifier: Modifier,
    enabled: Boolean,
    suggested: Int?,
    stale: Boolean,
    perDay: Boolean,
) {
    if (minutes == null) {
        Box(
            modifier
                .size(width = 160.dp, height = 48.dp)
                .background(MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.shapes.small),
        )
        return
    }

    var open by rememberSaveable { mutableStateOf(false) }
    val locale = currentLocale()
    val shown = formatMinutes(minutes, locale)

    Box(modifier) {
        Row(
            modifier =
                Modifier
                    // The time's ink starts the column; its 4dp of touch room reaches past it.
                    .bleed(TIME_TOUCH_ROOM)
                    .clip(MaterialTheme.shapes.small)
                    // Disabled, it stays focusable, as main's is: focus waits on it while a time saves.
                    .clickable(role = Role.DropdownList) { if (enabled) open = true }
                    .semantics(mergeDescendants = true) {
                        contentDescription = "$label, $shown"
                        if (!enabled) disabled()
                    }.alpha(if (stale || !enabled) STALE_ALPHA else 1f)
                    .padding(horizontal = TIME_TOUCH_ROOM),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (perDay) {
                Readout(stringResource(R.string.plan_time_per_day, shown), style = MaterialTheme.typography.displaySmall)
            } else {
                // Main's `BigQuantity`: the units at 0.45 of the number, so a long time stays on one line.
                Readout(shown, style = MaterialTheme.typography.displaySmall)
                Icon(
                    painterResource(R.drawable.ic_expand_more),
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        TimeMenu(
            expanded = open,
            onDismissRequest = { open = false },
            times = pickerTimes(times, minutes, suggested),
            shown = minutes,
            onPick = onChange,
            label = { time ->
                val shownTime = formatMinutes(time, locale)
                if (time == suggested) stringResource(R.string.daily_time_suggested, shownTime) else shownTime
            },
        )
    }
}

/** Main's time select: the time a day [label] names, picked from every daily time. */
@Composable
fun TimeSelect(
    label: String,
    times: List<Long>,
    value: Int?,
    onPick: (Int) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val locale = currentLocale()

    MenuSelect(
        label = label,
        options = pickerTimes(times, value),
        value = value,
        optionLabel = { formatMinutes(it, locale) },
        onPick = onPick,
        modifier = modifier,
        enabled = enabled,
    )
}

private val MENU_ITEM_HEIGHT = 48.dp

private const val STALE_ALPHA = 0.6f

private val TIME_TOUCH_ROOM = 4.dp
