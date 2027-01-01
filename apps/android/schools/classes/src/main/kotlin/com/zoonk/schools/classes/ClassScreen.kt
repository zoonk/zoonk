package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.at
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.ClassWorkPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.HowItWentSheet
import com.zoonk.schools.today.HowItWentViewModel
import com.zoonk.schools.today.MeetingCover
import com.zoonk.schools.today.hasBegun
import com.zoonk.schools.today.pickNow
import com.zoonk.schools.today.stepOf
import com.zoonk.schools.today.withOwn
import com.zoonk.schools.ui.ClassCircle
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FaceStack
import com.zoonk.schools.ui.HereChip
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.Taken
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import kotlinx.datetime.toJavaLocalDate
import java.time.ZoneId
import com.zoonk.android.R as ZoonkR

@Composable
internal fun ClassScreen(
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    students: Boolean = false,
) {
    val resource = remember(page.classId) { app.classes.seen(page.classId) }
    val state by resource.collectShown()
    val seen = state.value
    ResourcePage(
        if (students) stringResource(R.string.school_place_students) else page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (seen != null) {
                if (!students && seen.may.seeAttendance) ClassRoll(seen, app, navigator)
                ClassMenu(seen, navigator)
            }
        },
    ) { shown ->
        if (students) ClassStudents(shown, app, navigator) else ClassHome(shown, page, app, navigator)
    }
}

@Composable
private fun ClassRoll(
    seen: SeeClassOutput,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val onPhone by app.attendance.onPhone.collectAsStateWithLifecycle(emptyList())
    val roll = seen.attendance
    val own = roll?.let { day -> onPhone.firstOrNull { it.content.isOf(seen.id, day.day, day.slot) }?.content }
    val taken = own?.let { Taken(it.here.toLong(), it.of.toLong()) } ?: roll?.taken?.let { Taken(it.here, it.of) }
    if (taken != null) HereChip(taken) { navigator.open(AttendancePage(seen.id, roll?.day?.toString(), roll?.slot)) }
}

@Composable
private fun ClassMenu(
    seen: SeeClassOutput,
    navigator: SchoolNavigator,
) {
    val web = rememberOpenSchoolPage()
    var menu by rememberSaveable { mutableStateOf(false) }
    var teachers by rememberSaveable { mutableStateOf(false) }
    val may = seen.may
    val names = seen.taught.filter { it.teachers != null }
    val other = seen.taught.none { it.isMine }
    if (!may.writeFamilies && !may.seeAttendance && !may.changeClass && !may.seeKeys && names.isEmpty() &&
        !(other && (may.askRoom || may.giveWork))
    ) {
        return
    }
    Box {
        IconButton({ menu = true }) {
            Icon(painterResource(ZoonkR.drawable.ic_more_horiz), stringResource(R.string.school_class_more))
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            @Composable
            fun Option(
                title: Int,
                act: () -> Unit,
            ) {
                DropdownMenuItem(text = { Text(stringResource(title)) }, onClick = {
                    menu = false
                    act()
                })
            }
            if (other && may.giveWork && seen.students.isNotEmpty()) Option(R.string.school_class_give) { web("classes/${seen.id}/give") }
            if (other && may.askRoom) Option(R.string.school_class_ask) { navigator.open(RoomPage(seen.id, seen.name)) }
            if (may.seeAttendance) {
                Option(
                    if (seen.attendance?.taken ==
                        null
                    ) {
                        R.string.school_today_attendance
                    } else {
                        R.string.school_class_other_day
                    },
                ) { navigator.open(AttendancePage(seen.id)) }
            }
            if (may.writeFamilies) Option(R.string.school_writing_to_families) { navigator.open(NewMessagePage(seen.schoolId, seen.id)) }
            if (may.seeKeys) Option(R.string.school_class_login) { web("classes/${seen.id}/keys") }
            if (names.isNotEmpty()) Option(R.string.school_class_teachers) { teachers = true }
            if (may.changeClass) {
                Option(R.string.school_class_subjects) { web("classes/${seen.id}/subjects") }
                Option(R.string.school_class_change) { web("classes/${seen.id}/edit") }
            }
        }
    }
    if (teachers) {
        TitledSheet(stringResource(R.string.school_class_teachers), onDismiss = { teachers = false }) {
            Taught(names, seen.languages)
        }
    }
}

@Composable
private fun ClassHome(
    seen: SeeClassOutput,
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val web = rememberOpenSchoolPage()
    val language = currentLocale().language
    val may = seen.may
    val teaches = seen.taught.any { it.isMine }
    val students = seen.students.map { SchoolPerson(it.personId, it.name.full, it.name.short, it.alerts) }
    var chosen by rememberSaveable(page) { mutableStateOf(page.subjectId) }
    val now by rememberNow()
    val onPhone by app.attendance.onPhone.collectAsStateWithLifecycle(emptyList())
    val fresh by app.today.teacher.freshState
        .collectAsStateWithLifecycle()
    val day =
        if (teaches) {
            app.today.teacher
                .collectShown()
                .value.value
                ?.at(now)
                ?.withOwn(onPhone)
        } else {
            null
        }
    val todayHere = day?.meetings.orEmpty().filter { it.classId == seen.id }
    val ahead = pickNow(todayHere, now).current.firstOrNull()?.classSubjectId ?: day?.next?.takeIf { it.classId == seen.id }?.classSubjectId
    val subject = seen.subjects.find { it.id == chosen } ?: seen.subjects.find { it.id == ahead } ?: seen.subjects.firstOrNull()
    val query = subject?.let { "?subject=${it.id}" }.orEmpty()
    val path = "classes/${seen.id}"
    val learned = rememberLearned(seen, app)
    val stuck =
        learned.values
            .flatMap { it.groups }
            .flatMap { it.personIds }
            .distinct()
            .size
    val checks =
        if (may.seeWork) {
            val work = remember(seen.id) { app.tests.work(seen.id) }
            val state by work.collectShown()
            state.value
                ?.work
                .orEmpty()
                .sumOf { it.toCheck.toInt() }
        } else {
            0
        }
    PageColumn {
        if (seen.subjects.size > 1) {
            SubjectRow(
                seen.subjects.map { one ->
                    RoadStop(one.id, one.name.readName(language, seen.languages), art = { SubjectPicture(one.key, it, seen.languages) }) {
                        chosen =
                            one.id
                    }
                },
                subject?.id,
                add = {
                    if (may.changeClass) {
                        IconButton({ web("$path/subjects/add") }) {
                            Icon(painterResource(ZoonkR.drawable.ic_add), stringResource(R.string.school_class_add_subject))
                        }
                    }
                },
            )
        }
        if (may.changeClass && students.isEmpty() && LocalPeopleHere.current.school?.keepsRecords == true) {
            SchoolCover(
                stringResource(R.string.school_class_who, seen.name),
                PictureKind.LoginCard,
                art = { ClassCircle(seen.name, size = it) },
            ) {
                CoverButton(stringResource(R.string.school_class_add_students)) { web("$path/students") }
            }
        } else if (may.changeClass && seen.subjects.isEmpty()) {
            SchoolCover(stringResource(R.string.school_class_what, seen.name), PictureKind.Library) {
                CoverButton(stringResource(R.string.school_class_add_subject)) { web("$path/subjects/add") }
            }
        } else if (subject?.isLanguage == true && (teaches || may.seeLearning)) {
            LanguageCover(subject.id, subject.name.readName(language, seen.languages), app.classes, navigator)
        } else if (teaches && subject != null) {
            val meetings = todayHere.filter { it.classSubjectId == subject.id || it.classSubjectId == null }
            val today = pickNow(meetings, now)
            val next = today.current.firstOrNull()
            val meeting = next?.takeIf { it.hasBegun(now) } ?: today.untaken.firstOrNull() ?: next
            val todayAtSchool = now.atZone(ZoneId.of(LocalPeopleHere.current.school?.timeZone ?: "UTC")).toLocalDate()
            val coming = day?.next?.takeIf { it.classId == seen.id && it.classSubjectId == subject.id }
            if (meeting != null) {
                val model =
                    viewModel(key = "finish:${meeting.classId}:${meeting.classSubjectId}:${meeting.sessionSlot}:${meeting.day}") {
                        HowItWentViewModel(app.today)
                    }
                var writing by rememberSaveable(meeting.day, meeting.classSubjectId, meeting.sessionSlot) { mutableStateOf(false) }
                val take = { navigator.open(AttendancePage(seen.id, meeting.day.toString(), meeting.roll?.slot)) }
                if (writing) {
                    val photos = day?.schools.orEmpty().any { it.id == seen.schoolId && it.letsStudentsIn }
                    HowItWentSheet(meeting, model, photos, onClose = { writing = false })
                } else {
                    VisitOf(model.visit)
                    ActOn(model.saved) {}
                }
                MeetingCover(
                    meeting,
                    subject.name.readName(language, seen.languages),
                    crest = null,
                    hasLessons = seen.hasLessons,
                    offline = fresh == LoadState.Failed(ApiError.Network),
                    step = stepOf(meeting, now),
                    model = model,
                    onAttendance = take,
                    onOpen = { web("$path/plan$query") },
                    onNote = { writing = true },
                    classTime =
                        when {
                            meeting in today.untaken -> showNearDay(meeting.day.toJavaLocalDate(), todayAtSchool)
                            meeting.hasBegun(now) -> stringResource(R.string.school_today_now)
                            else -> meeting.starts?.let { showClockTime(it) }.orEmpty()
                        },
                )
            } else if (coming != null && seen.hasLessons && may.plan) {
                val plan = coming.plans.firstOrNull()
                val date = showNearDay(coming.day.toJavaLocalDate(), todayAtSchool)
                SchoolCover(
                    plan?.title ?: subject.name.readName(language, seen.languages),
                    PictureKind.Plan,
                    line = listOfNotNull(date, coming.starts?.let { showClockTime(it) }).joinToString(),
                    art = { SubjectPicture(subject.key, it, seen.languages, plan?.picture) },
                ) {
                    if (plan != null) {
                        CoverButton(stringResource(R.string.school_today_open_plan)) { web("plans/${plan.id}") }
                    } else {
                        CoverButton(stringResource(R.string.school_today_plan_it)) { web("$path/plan$query") }
                    }
                }
            }
        }
        Doors {
            Door(
                stringResource(R.string.school_place_students),
                PictureKind.LoginCard,
                art = if (students.isEmpty()) null else { size -> FaceStack(students, size) },
                count = stuck,
                countLabel = pluralStringResource(R.plurals.school_class_need_count, stuck, stuck),
                needed = stuck > 0,
            ) { navigator.open(StudentsPage(page)) }
            if (teaches && may.giveWork && students.isNotEmpty()) {
                Door(
                    stringResource(if (seen.hasLessons) R.string.school_class_give else R.string.school_class_new_test),
                    if (seen.hasLessons) PictureKind.GiveWork else PictureKind.Test,
                ) { web("$path/give" + query.takeIf { subject?.mayGiveWork == true }.orEmpty()) }
            }
            if (may.seeWork) {
                Door(
                    stringResource(if (seen.hasLessons) R.string.school_class_work else R.string.school_place_tests),
                    PictureKind.TheirWork,
                    count = checks,
                    countLabel = stringResource(R.string.school_today_check_count, checks),
                ) { navigator.open(ClassWorkPage(page)) }
            }
            if (teaches && may.askRoom) {
                Door(
                    stringResource(R.string.school_class_ask),
                    PictureKind.AskClass,
                ) { navigator.open(RoomPage(seen.id, seen.name, subject?.id)) }
            }
            if (may.plan) Door(stringResource(R.string.school_place_plan), PictureKind.Plan) { web("$path/plan$query") }
            if (may.seeMarks) {
                Door(stringResource(R.string.school_class_grades), PictureKind.Grades) {
                    web("$path/grades" + query.takeIf { subject?.maySeeMarks == true }.orEmpty())
                }
            }
            if (may.seePapers &&
                students.isNotEmpty()
            ) {
                Door(stringResource(R.string.school_class_papers), PictureKind.Papers) { web("$path/papers") }
            }
        }
    }
}
