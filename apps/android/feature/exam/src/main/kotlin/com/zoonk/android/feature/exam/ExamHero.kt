package com.zoonk.android.feature.exam

import android.text.format.DateFormat
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.DateLeafSize
import com.zoonk.android.ui.components.Facts
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatTimeOfDay
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamView
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.LocalTime

/**
 * Main's `ExamHero`: the exam's name, then the exam's days drawn as date leaves, a fact about the exam and never a
 * deadline; the days left show beside them only in the last 30 days, as on Today. The day before and on the day, the
 * coming day leads instead.
 */
@Composable
internal fun ExamHero(exam: ExamView) {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Text(exam.examName, Modifier.pageTitle(), style = MaterialTheme.typography.headlineLarge)
        ExamDays(exam)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ExamDays(exam: ExamView) {
    when {
        exam.namedMonth -> {
            val locale = currentLocale()
            val months =
                exam.days.map { day ->
                    formatDate(day.date.toJavaLocalDate(), locale, DateStyle.Month).replaceFirstChar { it.titlecase(locale) }
                }
            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                if (months.isNotEmpty()) Facts(months)
                Countdown(exam)
                ExamDateTag(exam)
            }
        }

        (exam.stage == ExamView.Stage.DAY_BEFORE || exam.stage == ExamView.Stage.EXAM_DAY) && !exam.daysEstimated -> {
            ComingDay(exam)
        }

        exam.days.isNotEmpty() -> {
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.Start),
                verticalArrangement = Arrangement.spacedBy(24.dp),
                itemVerticalAlignment = Alignment.Top,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    DayLeaves(exam)
                    ExamDateTag(exam)
                }
                Countdown(exam, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Countdown(
    exam: ExamView,
    modifier: Modifier = Modifier,
) {
    val days = exam.daysLeft?.toInt()?.takeIf { it in 1..COUNTED_DAYS } ?: return
    val shown =
        pluralStringResource(if (exam.daysEstimated) R.plurals.plan_days_left_estimate else R.plurals.plan_days_left, days, days)
    val spoken =
        if (exam.daysEstimated) pluralStringResource(R.plurals.plan_days_left_estimate_spoken, days, days) else shown

    Readout(
        shown,
        modifier.clearAndSetSemantics { contentDescription = spoken },
        style = MaterialTheme.typography.displayLarge,
    )
}

@Composable
private fun DayLeaves(exam: ExamView) {
    val today = LocalDate.now()
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        exam.days.forEachIndexed { index, day ->
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                DateLeaf(day.date.toJavaLocalDate(), today = today)
                dayName(exam, index)?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}

@Composable
private fun ComingDay(exam: ExamView) {
    val today = LocalDate.now()
    val index = exam.days.indexOfFirst { !it.date.toJavaLocalDate().isBefore(today) }.takeIf { it >= 0 } ?: return
    val day = exam.days[index]
    val locale = currentLocale()
    val is24Hour = DateFormat.is24HourFormat(LocalContext.current)
    val time = day.startTime?.let { formatTimeOfDay(LocalTime.parse(it), locale, is24Hour) }
    val facts = listOfNotNull(time, dayName(exam, index))
    val tomorrow = exam.stage == ExamView.Stage.DAY_BEFORE

    Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
        DateLeaf(day.date.toJavaLocalDate(), size = DateLeafSize.Page, soon = true, today = today)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                stringResource(if (tomorrow) R.string.exam_coming_tomorrow else R.string.exam_coming_today),
                style = MaterialTheme.typography.displaySmall,
                fontWeight = FontWeight.SemiBold,
            )
            if (facts.isNotEmpty()) {
                Text(facts.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
            }
        }
    }
}

@Composable
private fun dayName(
    exam: ExamView,
    index: Int,
): String? = if (exam.days.size > 1) stringResource(R.string.exam_format_day, index + 1) else null

/** Only the last 30 days count down, as Today's line does. */
private const val COUNTED_DAYS = 30
