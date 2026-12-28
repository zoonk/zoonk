package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.lineHeight
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.SeeSchoolDayOutputClassesInner
import com.zoonk.schools.api.models.SeeSchoolDayOutputClassesInnerUntakenInner
import com.zoonk.schools.api.models.StudentsHere
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.rememberNow
import kotlinx.datetime.toJavaLocalDate
import kotlin.time.toJavaInstant

/**
 * A school's day by class, as the web's: who's away and who hasn't said. On a day without classes it's the last one there was, so
 * whoever leads a school never opens a blank page.
 */
@Composable
internal fun ClassesToday(
    read: SeeSchoolDayOutput,
    /** Whether they may also take a class's attendance, or put it right. */
    mayTake: Boolean,
    navigator: SchoolNavigator,
) {
    val day = read.day ?: return
    val now by rememberNow()
    val locale = currentLocale()
    val date = formatDate(day.toJavaLocalDate(), locale, DateStyle.WeekdayDay, read.today.toJavaLocalDate()).labelCased(locale)
    // Before every class says, how many came is of a part nobody can see from the number.
    val came = read.came?.takeIf { read.classes.all { one -> one.came != null } }

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (came == null) SectionHeader(date) else HereToday(StudentsHere(came.here, came.of), date)
        DayList(
            read.classes,
            nameOf = { one -> (listOf(one.name) + one.missing.map { it.name }).joinToString(" ") },
            hasNeed = { one -> one.untaken.any { it.lateAt.toJavaInstant() <= now } },
            words =
                DayListWords(
                    title = stringResource(R.string.school_place_classes),
                    all = stringResource(R.string.school_place_classes),
                    find = stringResource(R.string.school_today_find_class),
                    needs = stringResource(R.string.school_town_attendance_missing),
                    nothing = stringResource(R.string.school_today_nobody_found),
                ),
        ) { one ->
            val late = one.untaken.filter { it.lateAt.toJavaInstant() <= now }
            ClassRow(
                one,
                late,
                onOpen = {
                    val slot = (late.firstOrNull() ?: one.untaken.firstOrNull())?.slot
                    navigator.open(if (mayTake) AttendancePage(one.id, day.toString(), slot) else ClassPage(one.id, one.name))
                },
                onOpenStudent = { id, name -> navigator.open(StudentPage(id, name)) },
            )
        }
    }
}

@Composable
private fun ClassRow(
    one: SeeSchoolDayOutputClassesInner,
    /** Its times nobody took and that are late already. */
    late: List<SeeSchoolDayOutputClassesInnerUntakenInner>,
    onOpen: () -> Unit,
    onOpenStudent: (id: String, name: String) -> Unit,
) {
    val teachers = late.mapNotNull { it.teacher }.distinct()
    ListRow(
        headline = { Text(one.name) },
        onClick = onOpen,
        footer =
            if (one.missing.isEmpty() && late.isEmpty()) {
                null
            } else {
                {
                    if (one.missing.isNotEmpty()) Missing(one, onOpenStudent)
                    if (late.isNotEmpty()) {
                        NeedLine(factsLine(stringResource(R.string.school_town_attendance_missing), *teachers.toTypedArray()))
                    }
                }
            },
        meta = one.came?.let { { CameToday(StudentsHere(it.here, it.of)) } },
    )
}

/** Who's away, by name, each a way to their own page. */
@Composable
private fun Missing(
    one: SeeSchoolDayOutputClassesInner,
    onOpenStudent: (id: String, name: String) -> Unit,
) {
    val notHere = stringResource(R.string.school_today_not_here)
    val style = MaterialTheme.typography.bodyMedium
    val height = lineHeight(style) + NAME_REACH * 2
    Row(Modifier.tuckedIn(NAME_REACH), Arrangement.spacedBy(8.dp)) {
        Box(Modifier.heightIn(min = height), Alignment.Center) {
            MarkIcon(R.drawable.ic_person_cancel, Modifier.semantics { contentDescription = notHere }, size = 18.dp)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            one.missing.forEach { student ->
                Box(
                    Modifier
                        .clip(MaterialTheme.shapes.small)
                        .clickable(role = Role.Button) { onOpenStudent(student.id, student.name) }
                        .heightIn(min = height),
                    Alignment.CenterStart,
                ) {
                    Text(student.name, color = MaterialTheme.colorScheme.onSurface, style = style)
                }
            }
        }
    }
}

/** Takes [reach] less room above and below than it has, so what's only there to be tapped goes over the row's own space. */
private fun Modifier.tuckedIn(reach: Dp) =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, placeable.height - 2 * reach.roundToPx()) { placeable.place(0, -reach.roundToPx()) }
    }

/** What a name's tap has over and under its line. A finger reaches past that too, to whichever name is nearest. */
private val NAME_REACH = 8.dp
