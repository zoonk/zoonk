package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListChildrenOutputInnerComingInner
import com.zoonk.schools.api.models.ListChildrenOutputInnerToday
import kotlinx.datetime.toJavaLocalDate
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

/** What's coming in the next days: a test, work to hand in, a day without classes. */
@Composable
fun ComingDays(child: ListChildrenOutputInner) = DayRows(child.coming) { ComingRow(it, child) }

@Composable
private fun ComingRow(
    coming: ListChildrenOutputInnerComingInner,
    child: ListChildrenOutputInner,
) {
    val locale = currentLocale()
    val name = coming.title ?: coming.name?.readName(locale.language, child.languages) ?: return
    val day = coming.day.toJavaLocalDate()
    val today = child.today.day.toJavaLocalDate()
    val kind =
        when (coming.kind) {
            ListChildrenOutputInnerComingInner.Kind.EVENT -> PictureKind.Plan
            ListChildrenOutputInnerComingInner.Kind.TEST -> PictureKind.Test
            ListChildrenOutputInnerComingInner.Kind.WORK -> PictureKind.GiveWork
            else -> PictureKind.Home
        }
    ListRow(
        headline = { Text(name) },
        leading = { KindPicture(kind, 48.dp, picture = coming.picture) },
        supporting = { Text(showTestDays(day, coming.opensOn?.toJavaLocalDate(), today)) },
    )
}

/** Whether they're there, as a mark and the time the class said so. */
@Composable
fun TodayMark(
    today: ListChildrenOutputInnerToday,
    timeZone: String,
) {
    val time = today.at?.let { showSchoolTime(it.toJavaInstant(), timeZone) }
    val words =
        when (today.state) {
            ListChildrenOutputInnerToday.State.HERE, ListChildrenOutputInnerToday.State.LATE -> {
                when {
                    today.isOver -> stringResource(R.string.school_child_was_here)
                    time == null -> return
                    today.state == ListChildrenOutputInnerToday.State.LATE -> stringResource(R.string.school_child_late_at, time)
                    else -> stringResource(R.string.school_child_here_at, time)
                }
            }

            ListChildrenOutputInnerToday.State.AWAY -> {
                when {
                    today.isOver -> stringResource(R.string.school_child_was_away)
                    time == null -> return
                    else -> stringResource(R.string.school_child_away_at, time)
                }
            }

            ListChildrenOutputInnerToday.State.NOT_TAKEN -> {
                stringResource(R.string.school_student_no_days)
            }

            ListChildrenOutputInnerToday.State.NO_CLASSES -> {
                stringResource(R.string.school_child_no_classes)
            }

            else -> {
                return
            }
        }
    Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        val icon =
            when (today.state) {
                ListChildrenOutputInnerToday.State.AWAY -> ZoonkR.drawable.ic_home
                ListChildrenOutputInnerToday.State.LATE -> ZoonkR.drawable.ic_schedule.takeUnless { today.isOver }
                ListChildrenOutputInnerToday.State.NOT_TAKEN -> ZoonkR.drawable.ic_circle_dashed
                ListChildrenOutputInnerToday.State.NO_CLASSES -> ZoonkR.drawable.ic_calendar_month
                else -> null
            }
        if (icon == null) {
            DoneMark(Modifier.size(20.dp))
        } else {
            MarkIcon(icon, size = 20.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(words, style = MaterialTheme.typography.bodyLarge)
    }
}
