package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/**
 * Main's `PlanDate`: when the plan ends, as a row that moves with the time and the days; it opens the date to set it
 * instead. Its sheet stays open when turning the phone swaps the editor's frame.
 */
@Composable
internal fun PlanDateRow(
    page: PlanEditorState,
    edits: PlanEdits,
    drafts: EditorDrafts,
    modifier: Modifier = Modifier,
) {
    val asked = edits.asked(PlanPart.Date).filterIsInstance<PlanOp.TargetDate>().firstOrNull()

    ListRow(
        headline = { Text(stringResource(if (page.isExam) R.string.plan_exam_date else R.string.plan_finish_row)) },
        modifier = modifier,
        onClick = { drafts.datePicking = true },
        busy = asked != null,
        leading = { MarkIcon(R.drawable.ic_flag) },
        meta = finishValue(page, asked?.date)?.let { { Text(it, color = MaterialTheme.colorScheme.onSurface) } },
    )

    if (drafts.datePicking) {
        TitledSheet(
            stringResource(if (page.isExam) R.string.plan_exam_date else R.string.plan_finish_by),
            onDismiss = { drafts.datePicking = false },
        ) {
            DateForm(page) { date ->
                drafts.datePicking = false
                edits.change(PlanPart.Date, listOf(PlanOp.TargetDate(date)), null)
            }
        }
    }
}

/**
 * The row's value: the day the learner or the exam set, "~" when it's the exam's likely day. An exam without one never
 * shows the month its plan finishes, which isn't the exam's date.
 */
@Composable
private fun finishValue(
    page: PlanEditorState,
    asked: LocalDate?,
): String? {
    val locale = currentLocale()
    val schedule = page.plan.schedule
    val target = asked ?: schedule.targetDate?.toJavaLocalDate()

    if (target != null) {
        val month = schedule.targetDateNamedMonth && asked == null
        val date = formatDate(target, locale, if (month) DateStyle.MonthShort else DateStyle.Short)
        val estimated = schedule.targetDateEstimated && !month && asked == null
        return if (estimated) stringResource(R.string.plan_date_estimate, date) else date
    }

    if (page.isExam) return stringResource(R.string.plan_row_to_be_confirmed)
    val finish = shownFinish(page) as? PlanForecast.On ?: return null
    return formatDate(finish.date, locale, DateStyle.MonthShort)
}

/**
 * The day itself, picked on the calendar and saved. A month the learner named stays a month until they pick its day,
 * so nothing is picked at first instead of a day they never chose; the exam's official day is one tap away.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DateForm(
    page: PlanEditorState,
    onPick: (LocalDate) -> Unit,
) {
    val schedule = page.plan.schedule
    val target = schedule.targetDate?.toJavaLocalDate()
    val namedMonth = schedule.targetDateNamedMonth && target != null
    val locale = currentLocale()
    val bounds = page.today.plusDays(1)..page.today.plusDays(MAX_PLAN_DAYS)
    val state =
        rememberDatePickerState(
            initialSelectedDateMillis = target?.takeIf { it in bounds && !namedMonth }?.utcMillis,
            initialDisplayedMonthMillis = (target ?: bounds.start).utcMillis,
            yearRange = bounds.start.year..bounds.endInclusive.year,
            selectableDates =
                object : SelectableDates {
                    override fun isSelectableDate(utcTimeMillis: Long) = utcDate(utcTimeMillis) in bounds

                    override fun isSelectableYear(year: Int) = year in bounds.start.year..bounds.endInclusive.year
                },
        )
    // A month's first day is a day of its own once the learner picks it.
    val chosen = state.selectedDateMillis?.let(::utcDate)?.takeIf { it in bounds && (namedMonth || it != target) }
    val note =
        when {
            namedMonth -> stringResource(R.string.plan_named_month_note, formatDate(target, locale, DateStyle.Month))
            target == null && !page.isExam -> stringResource(R.string.plan_no_deadline_note)
            else -> null
        }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        note?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        schedule.noticeDay?.let { day ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.Start) {
                Text(
                    noticeDayText(day.date.toJavaLocalDate(), day.estimated),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                OutlinedButton(onClick = { onPick(day.date.toJavaLocalDate()) }) { Text(stringResource(R.string.plan_use_this_date)) }
            }
        }
        DatePicker(
            state,
            title = null,
            headline = null,
            showModeToggle = false,
            colors = DatePickerDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        )
        Button(onClick = { chosen?.let(onPick) }, modifier = Modifier.fillMaxWidth(), enabled = chosen != null) {
            Text(stringResource(R.string.plan_save))
        }
    }
}

/** The date picker counts days as UTC midnights. */
private val LocalDate.utcMillis: Long get() = atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

private fun utcDate(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
