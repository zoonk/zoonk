package com.zoonk.schools.today

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListChildrenOutputInnerComingInner
import com.zoonk.schools.api.models.ListChildrenOutputInnerToday
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.FamilyDay
import com.zoonk.schools.ui.AllDone
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showSchoolTime
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.toJavaLocalDate
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

/** What a family's day opens and answers, which its own module draws. */
class FamilyOnToday(
    val question: @Composable (ListQuestionsOutputInner) -> Unit,
    val meetings: @Composable (List<ListMeetingsTogetherOutputInner>) -> Unit,
    val onOpenChild: (childId: String) -> Unit,
)

/**
 * What needs an answer, then each child, from every school they go to. Someone who also works at a school finds it under their
 * own day.
 */
@Composable
internal fun FamilyDay(
    day: FamilyDay,
    schools: List<WhoAmIOutputSchoolsInner>,
    on: FamilyOnToday,
    isOnly: Boolean,
) {
    day.asked.forEach { question -> key(question.deliveryId) { on.question(question) } }
    day.together
        .groupBy { it.schoolId }
        .values
        .forEach { picks -> on.meetings(picks) }
    if (isOnly && day.asked.isEmpty() && day.together.isEmpty()) AllDone(stringResource(R.string.school_today_family_nothing))
    day.children.forEach { child ->
        key(child.id) { ChildSection(child, schools.firstOrNull { it.id == child.schoolId }) { on.onOpenChild(child.id) } }
    }
}

@Composable
private fun ChildSection(
    child: ListChildrenOutputInner,
    school: WhoAmIOutputSchoolsInner?,
    onOpen: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val row =
            Modifier
                .bleed(8.dp)
                .clip(RoundedCornerShape(ZoonkRadius.xl))
                .clickable(role = Role.Button, onClick = onOpen)
                .padding(8.dp)
        Row(row.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            Face(child.initials, size = 48.dp * glyphScale())
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Text(child.name, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    school?.let { SchoolCrest(ShownSchool(it.name, it.color, it.crestUrl), size = 18.dp, isNamed = true) }
                    child.className?.let {
                        Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
            TodayMark(child.today, school?.timeZone ?: "UTC")
        }
        DayRows(child.coming) { ComingRow(it, child) }
    }
}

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
private fun TodayMark(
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
