package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.StudentsHere
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.FacesPicture
import com.zoonk.schools.ui.LocalHasAlarm
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.circleAt
import com.zoonk.schools.ui.nameSome
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.schools.api.models.SeeSchoolDayOutputClassesInner as ClassDay

/** Past so many, they're smaller, so a school of sixty is still one look. */
private const val MANY = 24

/**
 * A school's day for whoever runs it: the children nobody explained, else the classes that owe their attendance, then every class as its
 * circle. On a day without classes it's the last one there was, so whoever leads a school never opens a blank page.
 */
@Composable
internal fun ClassesToday(
    read: SeeSchoolDayOutput,
    schoolId: String,
    /** Whether they may also take a class's attendance, or put it right. */
    mayTake: Boolean,
    showCover: Boolean,
    navigator: SchoolNavigator,
) {
    val day = read.day ?: return
    val now by rememberNow()
    val locale = currentLocale()
    val isToday = day == read.today
    val came = read.came?.takeIf { isToday }
    val stateOf = { one: ClassDay -> if (isToday) one.circleAt(now) else CircleState.Plain }
    val open = { one: ClassDay ->
        navigator.open(
            if (mayTake && stateOf(one) == CircleState.Untaken) {
                AttendancePage(one.id, day.toString(), one.untaken.firstOrNull()?.slot)
            } else {
                ClassPage(one.id, one.name)
            },
        )
    }
    if (showCover) {
        val away = read.classes.filter { isToday && it.unexplained > 0 }
        val untaken = read.classes.filter { stateOf(it) == CircleState.Untaken }
        when {
            away.isNotEmpty() -> AwayCover(away, schoolId)

            // With a child missing since another day nobody is told that all is well: the bar over the page is what there is to say.
            LocalHasAlarm.current -> Unit

            untaken.isNotEmpty() -> UntakenCover(untaken, schoolId, open)

            else -> CalmCover(read, came)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        HereHeading(
            stringResource(R.string.school_place_classes),
            came?.let { StudentsHere(it.here, it.of) },
            formatDate(day.toJavaLocalDate(), locale, DateStyle.WeekdayDay, read.today.toJavaLocalDate())
                .labelCased(locale)
                .takeUnless { isToday },
            partial = read.classes.any { it.came == null },
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            for (one in read.classes) {
                ClassCircle(
                    one.name,
                    Modifier.clickable(role = Role.Button) { open(one) },
                    state = stateOf(one),
                    needed = if (isToday) one.unexplained.toInt() else 0,
                    size = if (read.classes.size > MANY) 48.dp else 60.dp,
                )
            }
        }
    }
}

@Composable
private fun AwayCover(
    classes: List<ClassDay>,
    schoolId: String,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    val count = classes.sumOf { it.unexplained }.toInt()
    val missing = classes.flatMap { it.missing }.map { SchoolPerson(it.id, it.name) }
    val faces: @Composable (Dp) -> Unit = { FacesPicture(missing, it, onCover = true) }
    SchoolCover(
        stringResource(R.string.school_today_unexplained, count),
        PictureKind.Call,
        line = nameSome(classes.map { it.name }),
        ground = CoverGround.Needed,
        // Their faces, where everybody away in those classes is one of them.
        art = faces.takeIf { missing.size == count },
    ) {
        CoverButton(stringResource(R.string.school_today_see_who), inBrowser = true) { openSchoolPage("absences?school=$schoolId") }
    }
}

@Composable
private fun UntakenCover(
    classes: List<ClassDay>,
    schoolId: String,
    open: (ClassDay) -> Unit,
) {
    val openSchoolPage = rememberOpenSchoolPage()
    val only = classes.singleOrNull()
    SchoolCover(
        stringResource(R.string.school_student_no_days),
        PictureKind.ClassRecord,
        line = nameSome(classes.map { it.name }),
    ) {
        if (only == null) {
            CoverButton(
                stringResource(R.string.school_today_see_which),
                inBrowser = true,
            ) { openSchoolPage("today/not-taken?school=$schoolId") }
        } else {
            CoverButton(stringResource(R.string.school_today_open_one, only.name)) { open(only) }
        }
    }
}

/** A good day says so and asks for nothing. */
@Composable
private fun CalmCover(
    read: SeeSchoolDayOutput,
    came: ListTodayOutputMeetingsInnerRollTaken?,
) {
    val title =
        when {
            read.day != read.today -> R.string.school_child_no_classes
            came == null -> R.string.school_today_nothing_waiting
            read.classes.all { it.came != null } -> R.string.school_today_accounted
            else -> R.string.school_today_accounted_so_far
        }
    SchoolCover(
        stringResource(title),
        PictureKind.Nothing,
        line = came?.let { stringResource(R.string.school_today_roll, it.here, it.of - it.here) },
    )
}
