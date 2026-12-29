package com.zoonk.android.feature.exam

import android.text.format.DateFormat
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.MarkedLine
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.api.models.ExamDay
import com.zoonk.api.models.ExamMoment
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalTime

@Composable
fun examMomentTitle(moment: ExamMoment): String =
    when (moment.stage) {
        ExamMoment.Stage.UNKNOWN_DEFAULT_OPEN_API -> moment.examName
        ExamMoment.Stage.DAY_BEFORE -> stringResource(R.string.exam_tomorrow, moment.examName)
        ExamMoment.Stage.EXAM_DAY -> stringResource(R.string.exam_today, moment.examName)
        ExamMoment.Stage.AFTER_EXAM -> stringResource(R.string.exam_how_did_it_go)
    }

@get:DrawableRes
val ExamMoment.Stage.icon: Int
    get() =
        when (this) {
            ExamMoment.Stage.UNKNOWN_DEFAULT_OPEN_API -> R.drawable.ic_flag
            ExamMoment.Stage.DAY_BEFORE -> R.drawable.ic_bedtime
            ExamMoment.Stage.EXAM_DAY -> R.drawable.ic_event_upcoming
            ExamMoment.Stage.AFTER_EXAM -> R.drawable.ic_contact_support
        }

/** The year always shows: the learner may prepare for an edition years ahead. */
@Composable
fun examDayText(day: ExamDay): String {
    val locale = currentLocale()
    val date = formatDate(day.date.toJavaLocalDate(), locale, DateStyle.WeekdayDayYear)
    val start = day.startTime ?: return date
    val time = formatTimeOfDay(LocalTime.parse(start), locale, DateFormat.is24HourFormat(LocalContext.current))
    return stringResource(R.string.exam_day_time, date, time)
}

/** What's ticked of [items], kept above the panes where unfolding moves the checklist to another one. */
@Composable
fun rememberExamChecklist(items: List<ExamMoment.Checklist>): MutableState<Set<ExamMoment.Checklist>> =
    key(items.map { it.value }) { rememberSaveable { mutableStateOf(emptySet()) } }

/** Nothing is saved: it's a calm reminder, never a test. */
@Composable
fun ExamChecklist(
    items: List<ExamMoment.Checklist>,
    tools: List<String>,
    ticked: MutableState<Set<ExamMoment.Checklist>> = rememberExamChecklist(items),
) {
    val supported = items.filterNot { it == ExamMoment.Checklist.UNKNOWN_DEFAULT_OPEN_API }
    if (supported.isEmpty()) return
    var done by ticked

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(
            stringResource(R.string.exam_checklist_title),
            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            detail = stringResource(R.string.exam_checklist_count, done.size, supported.size),
        )

        Column {
            supported.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                val checked = item in done
                MarkedLine(
                    firstLine = MaterialTheme.typography.bodyMedium,
                    mark = { StatusMark(if (checked) MarkStatus.Done else MarkStatus.Open) },
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .toggleable(checked, role = Role.Checkbox) { done = if (it) done + item else done - item }
                            .heightIn(min = 48.dp)
                            .padding(vertical = 12.dp),
                ) {
                    Text(
                        text = checklistLabel(item),
                        color = if (checked) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }

        if (tools.isNotEmpty()) {
            Column(Modifier.padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.exam_tools_title), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                tools.forEach {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
private fun checklistLabel(item: ExamMoment.Checklist): String {
    return stringResource(
        when (item) {
            ExamMoment.Checklist.UNKNOWN_DEFAULT_OPEN_API -> return ""
            ExamMoment.Checklist.DOCUMENTS -> R.string.exam_checklist_documents
            ExamMoment.Checklist.BLACK_PEN -> R.string.exam_checklist_black_pen
            ExamMoment.Checklist.ROUTE -> R.string.exam_checklist_route
            ExamMoment.Checklist.EXAM_TIME -> R.string.exam_checklist_exam_time
            ExamMoment.Checklist.SLEEP -> R.string.exam_checklist_sleep
            ExamMoment.Checklist.MATERIALS -> R.string.exam_checklist_materials
        },
    )
}
