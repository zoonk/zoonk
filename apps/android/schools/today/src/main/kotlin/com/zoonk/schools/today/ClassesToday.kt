package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.StudentsHere
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.StudentPage
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.HereChip
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.StudentFaces
import com.zoonk.schools.ui.Taken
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
    showCover: Boolean,
    navigator: SchoolNavigator,
) {
    val day = read.day ?: return
    val now by rememberNow()
    val locale = currentLocale()
    val date = formatDate(day.toJavaLocalDate(), locale, DateStyle.WeekdayDay, read.today.toJavaLocalDate()).labelCased(locale)
    val isToday = day == read.today
    val came = read.came?.takeIf { isToday }
    var picked by rememberSaveable(day.toString()) { mutableStateOf<String?>(null) }
    val late = read.classes.filter { one -> one.untaken.any { it.lateAt.toJavaInstant() <= now } }
    val away = read.classes.filter { it.missing.isNotEmpty() }
    val attention = if (isToday) late.firstOrNull() ?: away.firstOrNull() else null
    if (showCover) {
        if (attention == null) {
            val title =
                when {
                    !isToday -> R.string.school_child_no_classes
                    came == null -> R.string.school_today_nothing_waiting
                    read.classes.all { it.came != null } -> R.string.school_today_accounted
                    else -> R.string.school_today_accounted_so_far
                }
            SchoolCover(
                stringResource(title),
                PictureKind.Nothing,
                line =
                    came?.let {
                        stringResource(
                            R.string.school_today_roll,
                            it.here,
                            it.of - it.here,
                        )
                    },
            )
        } else {
            val untaken = late.isNotEmpty()
            SchoolCover(
                if (untaken) stringResource(R.string.school_town_attendance_missing) else stringResource(R.string.school_attendance_title),
                PictureKind.ClassRecord,
                line = attention.name,
                art = { ClassCircle(attention.name, size = it, state = if (untaken) CircleState.Untaken else CircleState.Plain) },
            ) {
                if (untaken && mayTake) {
                    CoverButton(stringResource(R.string.school_today_take_attendance)) {
                        val slot = attention.untaken.first { it.lateAt.toJavaInstant() <= now }.slot
                        navigator.open(AttendancePage(attention.id, day.toString(), slot))
                    }
                } else {
                    CoverButton(stringResource(R.string.school_class_week)) { picked = attention.id }
                }
            }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        HereHeading(
            stringResource(R.string.school_place_classes),
            came?.let { StudentsHere(it.here, it.of) },
            date.takeUnless { isToday },
            partial =
                read.classes.any {
                    it.came ==
                        null
                },
        )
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
            val state =
                when {
                    !isToday -> CircleState.Plain
                    one in late -> CircleState.Untaken
                    one.came != null && one.unexplained == 0L -> CircleState.Accounted
                    else -> CircleState.Plain
                }
            ClassCircle(
                one.name,
                Modifier.clickable(role = Role.Button) { picked = one.id },
                state = state,
                needed = if (isToday) one.unexplained.toInt() else 0,
                size = if (read.classes.size > 24) 48.dp else 60.dp,
            )
        }
    }
    read.classes.firstOrNull { it.id == picked }?.let { one ->
        val lateTimes = one.untaken.filter { it.lateAt.toJavaInstant() <= now }
        val teachers = lateTimes.mapNotNull { it.teacher }.distinct()
        TitledSheet(one.name, onDismiss = { picked = null }, line = date) {
            if (lateTimes.isNotEmpty()) {
                NeedLine(
                    factsLine(stringResource(R.string.school_town_attendance_missing), *teachers.toTypedArray()),
                )
            }
            val count = one.came
            if (mayTake) {
                HereChip(count?.let { Taken(it.here, it.of) }) {
                    picked = null
                    navigator.open(AttendancePage(one.id, day.toString(), (lateTimes.firstOrNull() ?: one.untaken.firstOrNull())?.slot))
                }
            } else if (count != null) {
                CameToday(StudentsHere(count.here, count.of))
            }
            if (one.missing.isNotEmpty()) {
                SectionHeader(stringResource(R.string.school_today_not_here))
                StudentFaces(one.missing.map { SchoolPerson(it.id, it.name) }) { student ->
                    picked = null
                    navigator.open(StudentPage(student.id, student.name))
                }
            }
            CoverButton(stringResource(R.string.school_today_open_class)) {
                picked = null
                navigator.open(ClassPage(one.id, one.name))
            }
        }
    }
}
