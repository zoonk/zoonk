package com.zoonk.android.feature.plan

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MonthReadout
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SettingValue
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMonthName
import com.zoonk.api.models.PathExamDate
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/**
 * Main's `ExamDateReadout`: the exam's day beside the goal's measure, a flag, the day and month, the year small. A date
 * that isn't confirmed is the same readout in gray behind a "~". It opens the date's sheet.
 */
@Composable
internal fun ExamDateReadout(
    examDate: PathExamDate,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val date = examDate.date?.toJavaLocalDate() ?: return
    val locale = currentLocale()
    val style = MaterialTheme.typography.headlineSmall
    val written = formatDate(date, locale, if (examDate.namedMonth) DateStyle.Month else DateStyle.LongYear)
    val spoken =
        stringResource(if (examDate.estimated) R.string.plan_exam_day_about else R.string.plan_exam_day_on, written)
    val color = if (examDate.estimated) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface

    Row(
        modifier
            .clip(MaterialTheme.shapes.small)
            .clickable(role = Role.Button, onClick = onOpen)
            .heightIn(min = 48.dp)
            .clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(R.drawable.ic_flag),
            contentDescription = null,
            modifier = Modifier.size(flagSize()),
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        ExamDayText(date, examDate.namedMonth, examDate.estimated, style.copy(color = color))
    }
}

/** "Nov 14" big and "2027" small in the language's order; a named month is said as its month. */
@Composable
private fun ExamDayText(
    date: LocalDate,
    namedMonth: Boolean,
    estimated: Boolean,
    style: TextStyle,
) {
    val locale = currentLocale()
    val mark = if (estimated) "~" else ""
    val year = formatDay(date, "y", locale)
    if (namedMonth) {
        val text = formatDate(date, locale, DateStyle.MonthShort)
        MonthReadout(mark + text, year, formatMonthName(date, locale), style = style)
        return
    }
    val day = formatDate(date, locale, DateStyle.DayNoYear)
    val full = formatDate(date, locale, DateStyle.Short)
    val text = if (full.trimStart().startsWith(year)) "$year $day" else "$day $year"
    MonthReadout(mark + text, year, mark + day, style = style)
}

/** The exam's day while nobody knows it yet: the same place says how to add it. */
@Composable
internal fun AddExamDateButton(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    OutlinedButton(
        onClick = onOpen,
        modifier = modifier,
        size = ButtonSize.Small,
        leadingIcon = { ButtonIcon(R.drawable.ic_flag) },
    ) { Text(stringResource(R.string.plan_add_exam_date)) }
}

/**
 * Adjust plan's row for the exam's day: "Nov 14, 2027", "~Nov 14, 2027" while it isn't confirmed, "Not set" while
 * nobody knows it. It opens the date's sheet.
 */
@Composable
internal fun ExamDateRow(
    examDate: PathExamDate,
    busy: Boolean,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(R.string.plan_exam_date)) },
        modifier = modifier,
        onClick = onOpen,
        busy = busy,
        leading = { MarkIcon(R.drawable.ic_flag) },
        meta = { SettingValue(examDateValue(examDate)) },
    )
}

@Composable
private fun examDateValue(examDate: PathExamDate): String {
    val date = examDate.date?.toJavaLocalDate() ?: return stringResource(R.string.plan_exam_date_not_set)
    val written = formatDate(date, currentLocale(), if (examDate.namedMonth) DateStyle.MonthShort else DateStyle.Short)
    return if (examDate.estimated) stringResource(R.string.plan_date_estimate, written) else written
}

/**
 * The exam's day, picked on the calendar and saved. A month the learner named stays a month until they pick its day,
 * so nothing is picked at first instead of a day they never chose; the exam's official day is one tap away. The Plan's
 * top and Adjust plan each open their own, so it always lands over what opened it.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ExamDateSheet(
    examDate: PathExamDate,
    onPick: (LocalDate) -> Unit,
    onDismiss: () -> Unit,
) {
    val today = LocalDate.now(LocalClock.current)
    val target = examDate.date?.toJavaLocalDate()
    val namedMonth = examDate.namedMonth && target != null
    val locale = currentLocale()
    val bounds = today.plusDays(1)..today.plusDays(MAX_PLAN_DAYS)
    val state =
        rememberDatePickerState(
            initialSelectedDateMillis = target?.takeIf { it in bounds && !namedMonth }?.utcMillis,
            initialDisplayedMonthMillis = (target?.takeIf { it in bounds } ?: bounds.start).utcMillis,
            yearRange = bounds.start.year..bounds.endInclusive.year,
            selectableDates =
                object : SelectableDates {
                    override fun isSelectableDate(utcTimeMillis: Long) = utcDate(utcTimeMillis) in bounds

                    override fun isSelectableYear(year: Int) = year in bounds.start.year..bounds.endInclusive.year
                },
        )
    // A month's first day is a day of its own once the learner picks it.
    val chosen = state.selectedDateMillis?.let(::utcDate)?.takeIf { it in bounds && (namedMonth || it != target) }

    TitledSheet(stringResource(R.string.plan_exam_date), onDismiss = onDismiss) {
        if (namedMonth) {
            Text(
                stringResource(R.string.plan_named_month_note, formatDate(target, locale, DateStyle.Month)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        examDate.noticeDay?.let { day ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.Start) {
                Text(
                    noticeDayText(day.date.toJavaLocalDate(), day.estimated, day.dayNumber?.toInt()),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                OutlinedButton(onClick = { onPick(day.date.toJavaLocalDate()) }, size = ButtonSize.Large) {
                    Text(
                        if (day.dayNumber == null) {
                            stringResource(R.string.plan_use_this_date)
                        } else {
                            stringResource(R.string.exam_use_date, longDate(day.date.toJavaLocalDate()))
                        },
                    )
                }
            }
        }
        DatePicker(
            state,
            title = null,
            headline = null,
            showModeToggle = false,
            colors = DatePickerDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        )
        Button(
            onClick = { chosen?.let(onPick) },
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            enabled = chosen != null,
            size = ButtonSize.Large,
        ) { Text(stringResource(R.string.plan_save)) }
    }
}

/** The flag beside a date grows with the date's text, so it stays readable at a large font. */
@Composable
internal fun flagSize(): Dp = with(LocalDensity.current) { 14.sp.toDp() }

/** The date picker counts days as UTC midnights. */
private val LocalDate.utcMillis: Long get() = atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

private fun utcDate(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
