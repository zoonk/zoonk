package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeStudentDaysOutput
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner
import com.zoonk.schools.api.models.SeeStudentDaysOutputDaysInner.State
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

private const val SHOWN = 5

/** The days of this term a student didn't come or came late, each by its date, under what's said of the next ones. */
@Composable
fun DaysAtSchool(
    /** Null until it's read. */
    read: SeeStudentDaysOutput?,
    standalone: Boolean = false,
    /** What can be said of the days ahead. */
    ahead: (@Composable ColumnScope.() -> Unit)? = null,
) {
    val isTaken = read != null && read.days.any { it.state != State.AHEAD && it.state != State.NOT_TAKEN }
    val missed = read?.days.orEmpty().filter { it.state == State.AWAY || it.state == State.LATE }
    val term = read?.term?.takeIf { isTaken }?.readName(currentLocale().language, read.languages)
    if (standalone && read != null) {
        when {
            !isTaken -> {
                SchoolCover(stringResource(R.string.school_student_no_days), PictureKind.ClassRecord, ground = CoverGround.Unwritten)
            }

            missed.isEmpty() -> {
                SchoolCover(stringResource(R.string.school_student_here_every_day), PictureKind.Nothing, line = term)
            }

            else -> {
                term?.let { SectionHeader(it) }
                DaysMissed(missed)
            }
        }
        return
    }
    if (ahead == null && !isTaken) return
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            SectionHeader(stringResource(R.string.school_student_days), Modifier.weight(1f))
            term?.let { DayDetail(it) }
        }
        ahead?.invoke(this)
        if (isTaken) DaysMissed(missed)
    }
}

/** The newest first. Somebody who missed many has the rest one press away. */
@Composable
private fun DaysMissed(days: List<SeeStudentDaysOutputDaysInner>) {
    if (days.isEmpty()) return AllDone(stringResource(R.string.school_student_here_every_day))
    var showsAll by rememberSaveable { mutableStateOf(false) }
    val newest = days.sortedByDescending { it.date }
    val today = LocalDate.now()
    DayRows(if (showsAll) newest else newest.take(SHOWN)) { day ->
        ListRow(
            headline = { Text(formatDate(day.date.toJavaLocalDate(), currentLocale(), DateStyle.WeekdayDayShort, today)) },
            meta = {
                Text(
                    stringResource(if (day.state == State.AWAY) R.string.school_student_was_away else R.string.school_child_late),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
        )
    }
    if (!showsAll && newest.size > SHOWN) {
        TextButton(onClick = { showsAll = true }, edge = ButtonEdge.Start) {
            Text(stringResource(R.string.school_student_all_days, newest.size))
        }
    }
}
