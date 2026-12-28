package com.zoonk.schools.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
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
    DayRow(
        name,
        when (coming.kind) {
            ListChildrenOutputInnerComingInner.Kind.EVENT -> ZoonkR.drawable.ic_calendar_month
            ListChildrenOutputInnerComingInner.Kind.TEST -> ZoonkR.drawable.ic_checklist
            ListChildrenOutputInnerComingInner.Kind.WORK -> ZoonkR.drawable.ic_menu_book
            else -> R.drawable.ic_event_busy
        },
        showTestDays(showNearDay(day, today), day, coming.opensOn?.toJavaLocalDate(), today),
    )
}

/** Whether they're there, as a mark and the time the class said so. */
@Composable
fun TodayMark(
    today: ListChildrenOutputInnerToday,
    timeZone: String,
) {
    val time = today.at?.let { showSchoolTime(it.toJavaInstant(), timeZone) }
    when (today.state) {
        ListChildrenOutputInnerToday.State.HERE -> {
            val here = stringResource(R.string.school_child_here)
            Row(
                Modifier.semantics(mergeDescendants = true) { contentDescription = listOfNotNull(here, time).joinToString(" ") },
                Arrangement.spacedBy(8.dp),
                Alignment.CenterVertically,
            ) {
                DoneMark(Modifier.size(20.dp))
                time?.let { Text(it, style = MaterialTheme.typography.titleSmall) }
            }
        }

        ListChildrenOutputInnerToday.State.AWAY -> {
            WordedMark(ZoonkR.drawable.ic_home, stringResource(R.string.school_child_away))
        }

        ListChildrenOutputInnerToday.State.LATE -> {
            WordedMark(ZoonkR.drawable.ic_schedule, stringResource(R.string.school_child_late))
        }

        ListChildrenOutputInnerToday.State.NO_CLASSES -> {
            WordedMark(R.drawable.ic_event_busy, stringResource(R.string.school_child_no_classes))
        }

        else -> {
            Icon(
                painterResource(ZoonkR.drawable.ic_circle_dashed),
                contentDescription = stringResource(R.string.school_child_unknown),
                Modifier.size(20.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun WordedMark(
    @DrawableRes icon: Int,
    words: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), contentDescription = null, Modifier.size(20.dp))
        Text(words, style = MaterialTheme.typography.titleSmall)
    }
}
