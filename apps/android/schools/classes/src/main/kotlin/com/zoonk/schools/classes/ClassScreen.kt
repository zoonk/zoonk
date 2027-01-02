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
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.SeeClassOutput
import com.zoonk.schools.api.models.SeeClassOutputAttendance
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.at
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.ClassWorkPage
import com.zoonk.schools.navigation.NewMessagePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.today.DayStep
import com.zoonk.schools.today.HowItWentSheet
import com.zoonk.schools.today.HowItWentViewModel
import com.zoonk.schools.today.MeetingCover
import com.zoonk.schools.today.PlanItButton
import com.zoonk.schools.today.hasBegun
import com.zoonk.schools.today.meetingKey
import com.zoonk.schools.today.pickNow
import com.zoonk.schools.today.stepOf
import com.zoonk.schools.today.withOwn
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FacesPicture
import com.zoonk.schools.ui.HereChip
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.Taken
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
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
    val now by rememberNow()
    val here = LocalPeopleHere.current
    val zone = ZoneId.of(seen?.let { here.schoolOf(it.schoolId) }?.timeZone ?: "UTC")
    val onPhone by app.attendance.onPhone.collectAsStateWithLifecycle(emptyList())
    val roll = seen?.attendance?.forToday(now, zone)
    val own = roll?.let { day -> onPhone.firstOrNull { it.content.isOf(page.classId, day.day, day.slot) }?.content }
    val taken = own?.let { Taken(it.here.toLong(), it.of.toLong()) } ?: roll?.taken?.let { Taken(it.here, it.of) }
    var chosen by rememberSaveable(page) { mutableStateOf(page.subjectId) }
    val teaches = !students && seen?.taught?.any { it.isMine } == true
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
    val moment = seen?.let { ClassMoment(it, day, now, chosen) }
    ResourcePage(
        if (students) stringResource(R.string.school_place_students) else page.name,
        resource,
        state,
        onBack = { navigator.back() },
        actions = {
            if (seen != null && !students) {
                if (seen.may.seeAttendance && (taken != null || moment?.asksAttendance != true)) {
                    HereChip(taken) { navigator.open(AttendancePage(seen.id, roll?.day?.toString(), roll?.slot)) }
                }
                ClassMenu(seen, taken != null, navigator)
            }
        },
    ) { shown ->
        if (students) {
            ClassStudents(shown, app, navigator)
        } else if (moment != null) {
            ClassHome(shown, page, app, navigator, moment) { chosen = it }
        }
    }
}

internal fun SeeClassOutputAttendance.forToday(
    now: Instant,
    zone: ZoneId,
): SeeClassOutputAttendance? = takeIf { it.day.toJavaLocalDate() == now.atZone(zone).toLocalDate() }

private class ClassMoment(
    seen: SeeClassOutput,
    val day: ListTodayOutput?,
    val now: Instant,
    chosen: String?,
) {
    private val meetings = day?.meetings.orEmpty().filter { it.classId == seen.id }
    val here = pickNow(meetings, now)
    private val ahead = here.current.firstOrNull()?.classSubjectId ?: day?.next?.takeIf { it.classId == seen.id }?.classSubjectId
    val subject = seen.subjects.find { it.id == chosen } ?: seen.subjects.find { it.id == ahead } ?: seen.subjects.firstOrNull()
    val today = pickNow(meetings.filter { it.classSubjectId == subject?.id || it.classSubjectId == null }, now)
    private val next = today.current.firstOrNull()
    val meeting = next?.takeIf { it.hasBegun(now) } ?: today.untaken.firstOrNull() ?: next
    val asksAttendance = subject?.isLanguage == false && meeting != null && stepOf(meeting, now) == DayStep.Attendance
}

@Composable
private fun ClassMenu(
    seen: SeeClassOutput,
    taken: Boolean,
    navigator: SchoolNavigator,
) {
    val web = rememberOpenSchoolPage()
    var menu by rememberSaveable { mutableStateOf(false) }
    var teachers by rememberSaveable { mutableStateOf(false) }
    val may = seen.may
    val names = seen.taught.filter { it.teachers != null }
    val other = seen.taught.none { it.isMine }
    val print = !other && may.seePapers && seen.students.isNotEmpty()
    if (!print && !may.writeFamilies && !may.seeAttendance && !may.changeClass && !may.seeKeys && names.isEmpty() &&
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
                Option(if (taken) R.string.school_class_other_day else R.string.school_today_attendance) {
                    navigator.open(AttendancePage(seen.id))
                }
            }
            if (may.writeFamilies) Option(R.string.school_writing_to_families) { navigator.open(NewMessagePage(seen.schoolId, seen.id)) }
            if (print) Option(R.string.school_class_print) { web("classes/${seen.id}/papers") }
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
    moment: ClassMoment,
    onSubject: (String) -> Unit,
) {
    val web = rememberOpenSchoolPage()
    val language = currentLocale().language
    val may = seen.may
    val teaches = seen.taught.any { it.isMine }
    val school = LocalPeopleHere.current.schoolOf(seen.schoolId)
    val students = seen.people()
    val now = moment.now
    val day = moment.day
    val subject = moment.subject
    val fresh by app.today.teacher.freshState
        .collectAsStateWithLifecycle()
    var aboutKey by rememberSaveable(page) { mutableStateOf<String?>(null) }
    val about = moment.here.meetingForNote(aboutKey)
    if (about != null) {
        val model = viewModel(key = about.meetingKey) { HowItWentViewModel(app.today) }
        val photos = day?.schools.orEmpty().any { it.id == seen.schoolId && it.letsStudentsIn }
        HowItWentSheet(about, model, photos, onClose = { aboutKey = null })
    }
    val query = subject?.let { "?subject=${it.id}" }.orEmpty()
    val path = "classes/${seen.id}"
    // The ones its students' page opens on.
    val stuck =
        if (may.giveWork) {
            rememberPaths(seen, app)?.needs.orEmpty().flatMap { it.personIds }
        } else {
            rememberLearned(seen, app).values.flatMap { it.needs.keys }
        }.distinct().size
    val checks =
        if (teaches && may.seeWork) {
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
        if (teaches && seen.subjects.size > 1) {
            SubjectRow(
                seen.subjects.map { one ->
                    RoadStop(one.id, one.name.readName(language, seen.languages), art = { SubjectPicture(one.key, it, seen.languages) }) {
                        onSubject(one.id)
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
        if (may.changeClass && students.isEmpty() && school?.keepsRecords == true) {
            EmptyClass(seen)
        } else if (may.changeClass && seen.subjects.isEmpty()) {
            SchoolCover(stringResource(R.string.school_class_what, seen.name), PictureKind.Library) {
                CoverButton(stringResource(R.string.school_class_add_subject), inBrowser = true) { web("$path/subjects/add") }
            }
        } else if (subject?.isLanguage == true && (teaches || may.seeLearning)) {
            LanguageCover(subject.id, subject.name.readName(language, seen.languages), app.classes, navigator)
        } else if (teaches && subject != null) {
            val meeting = moment.meeting
            val todayAtSchool = now.atZone(ZoneId.of(school?.timeZone ?: "UTC")).toLocalDate()
            val coming =
                day
                    ?.classes
                    ?.find { it.classId == seen.id }
                    ?.subjects
                    ?.find { it.classSubjectId == subject.id }
                    ?.takeIf { it.next != null || it.topic != null }
            if (meeting != null) {
                val model = viewModel(key = meeting.meetingKey) { HowItWentViewModel(app.today) }
                val take = { navigator.open(AttendancePage(seen.id, meeting.day.toString(), meeting.roll?.slot)) }
                if (about == null) {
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
                    onOpen = null,
                    onNote = { aboutKey = meeting.meetingKey },
                    classTime =
                        when {
                            meeting in moment.today.untaken -> showNearDay(meeting.day.toJavaLocalDate(), todayAtSchool)
                            meeting.hasBegun(now) -> stringResource(R.string.school_today_now)
                            else -> meeting.starts?.let { showClockTime(it) }.orEmpty()
                        },
                )
            } else if (coming != null && may.plan) {
                val topic = coming.topic
                SchoolCover(
                    topic?.title ?: subject.name.readName(language, seen.languages),
                    PictureKind.Plan,
                    line =
                        coming.next?.let {
                            listOf(showNearDay(it.day.toJavaLocalDate(), todayAtSchool), showClockTime(it.starts)).joinToString()
                        },
                    art = { SubjectPicture(subject.key, it, seen.languages, topic?.picture) },
                ) {
                    val planId = topic?.planId
                    if (planId != null) {
                        CoverButton(stringResource(R.string.school_today_open_plan), inBrowser = true) { web("plans/$planId") }
                    } else {
                        PlanItButton(seen.id, subject.id)
                    }
                }
            }
        }
        Doors {
            Door(
                stringResource(R.string.school_place_students),
                PictureKind.LoginCard,
                art = if (students.isEmpty()) null else { size -> FacesPicture(students, size) },
                count = stuck,
                countLabel = pluralStringResource(R.plurals.school_class_need_count, stuck, stuck),
                needed = stuck > 0,
            ) { navigator.open(StudentsPage(page)) }
            if (teaches && may.giveWork && students.isNotEmpty()) {
                Door(
                    stringResource(if (seen.hasLessons) R.string.school_class_give else R.string.school_class_new_test),
                    if (seen.hasLessons) PictureKind.GiveWork else PictureKind.Test,
                    inBrowser = true,
                ) { web("$path/give" + query.takeIf { subject?.mayGiveWork == true }.orEmpty()) }
            }
            if (may.seeWork) {
                Door(
                    stringResource(if (seen.hasLessons) R.string.school_class_work else R.string.school_place_tests),
                    PictureKind.TheirWork,
                    count = checks,
                    countLabel = stringResource(R.string.school_today_check_count, checks),
                ) { navigator.open(ClassWorkPage(page.copy(subjectId = subject?.id))) }
            }
            if (teaches && may.askRoom) {
                Door(
                    stringResource(R.string.school_class_ask),
                    PictureKind.AskClass,
                ) { navigator.open(RoomPage(seen.id, seen.name, subject?.id)) }
            }
            if (seen.learnsToWrite) {
                Door(stringResource(R.string.school_student_writing), PictureKind.Writing, inBrowser = true) {
                    web("$path/writing")
                }
            }
            if (may.plan) Door(stringResource(R.string.school_place_plan), PictureKind.Plan, inBrowser = true) { web("$path/plan$query") }
            if (may.seeMarks) {
                Door(stringResource(R.string.school_class_grades), PictureKind.Grades, inBrowser = true) {
                    web("$path/grades" + query.takeIf { subject?.maySeeMarks == true }.orEmpty())
                }
            }
            if (!teaches && may.seePapers && students.isNotEmpty()) {
                Door(stringResource(R.string.school_class_papers), PictureKind.Papers, inBrowser = true) { web("$path/papers") }
            }
        }
    }
}
