package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.ListTodayOutputSchoolsInner
import com.zoonk.schools.api.models.UntakenRoll
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.data.at
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.ClassWorkPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CircleState
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRoad
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SavedOnPhone
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.WaitingCards
import com.zoonk.schools.ui.WaitingList
import com.zoonk.schools.ui.WaitingThing
import com.zoonk.schools.ui.pictureKind
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showPastDay
import kotlinx.datetime.toJavaLocalDate
import java.time.ZoneId
import com.zoonk.android.R as ZoonkR

private val ListTodayOutputSchoolsInner.shown get() = ShownSchool(name, color, crestUrl)

/** A teacher's day in every school they work at: the class on now, the rest, and what waits for them. */
@Composable
internal fun TeacherDay(
    read: ListTodayOutput,
    onPhone: List<Waiting<RollOnPhone>>,
    isOffline: Boolean,
    howItWent: HowItWentViewModel,
    navigator: SchoolNavigator,
    /** Something else on the page is to do, so an empty day says nothing. */
    hasMore: Boolean = false,
) {
    var aboutKey by rememberSaveable { mutableStateOf<String?>(null) }
    val now by rememberNow()
    val today = remember(read, onPhone, now) { read.at(now).withOwn(onPhone) }
    val day = pickNow(today.meetings, now)
    val takeAttendance = { meeting: ListTodayOutputMeetingsInner ->
        navigator.open(AttendancePage(meeting.classId, meeting.day.toString(), meeting.roll?.slot))
    }
    val schoolOf = { id: String ->
        today.schools
            .takeIf { it.size > 1 }
            ?.firstOrNull { it.id == id }
            ?.shown
    }
    val dayAt = { id: String ->
        now.atZone(ZoneId.of(today.schools.firstOrNull { it.id == id }?.timeZone ?: "UTC")).toLocalDate()
    }
    val openWeb = rememberOpenSchoolPage()
    val locale = currentLocale()
    val only = today.classes.singleOrNull()?.takeIf { it.subjects.size > 1 }
    val first = day.current.firstOrNull()
    val owed = day.untaken.firstOrNull()?.takeUnless { first?.hasBegun(now) == true }
    val cover = owed ?: first
    if (cover != null && aboutKey == null) {
        key(cover.meetingKey) {
            VisitOf(howItWent.visit)
            ActOn(howItWent.saved) {}
        }
    }
    val next = today.next.takeUnless { isOffline || cover != null }
    var showAll by rememberSaveable { mutableStateOf(false) }

    fun open(meeting: ListTodayOutputMeetingsInner) {
        if (isOffline) {
            if (meeting.roll != null) takeAttendance(meeting)
        } else {
            navigator.open(ClassPage(meeting.classId, meeting.className, meeting.classSubjectId))
        }
    }

    if (onPhone.any { it.wasTried }) {
        SavedOnPhone()
    } else if (isOffline) {
        NoInternet()
    }

    val meetings = today.meetings.filter { only == null || it.classSubjectId != null }
    val stops =
        meetings.map { meeting ->
            val current = meeting in day.current
            val state =
                when {
                    meeting.starts == null -> {
                        if (meeting.roll?.taken != null) CircleState.Done else CircleState.Plain
                    }

                    current && meeting.hasBegun(now) -> {
                        CircleState.Now
                    }

                    meeting.end?.isAfter(now) == false || (!current && meeting.start?.isAfter(now) == false) -> {
                        if (meeting.isUntaken) CircleState.Untaken else CircleState.Done
                    }

                    else -> {
                        CircleState.Plain
                    }
                }
            val subject = meeting.subjectName?.takeIf { only != null }?.readName(locale.language, meeting.languages)
            RoadStop(
                meeting.meetingKey,
                subject ?: meeting.className,
                state,
                if (state == CircleState.Now) stringResource(R.string.school_look_now) else meeting.starts?.let { showClockTime(it) },
                crest = schoolOf(meeting.schoolId),
                art = if (subject == null) null else ({ SubjectPicture(meeting.subjectKey, it, meeting.languages) }),
            ) {
                val plan = meeting.plans.firstOrNull()
                if (!isOffline && only != null && plan != null) openWeb("plans/${plan.id}") else open(meeting)
            }
        }
    val others =
        when {
            isOffline -> {
                emptyList()
            }

            only != null -> {
                val languages =
                    today.meetings
                        .firstOrNull()
                        ?.languages
                        .orEmpty()
                only.subjects
                    .filter { subject -> meetings.none { it.classSubjectId == subject.classSubjectId } }
                    .sortedBy { it.next == null }
                    .map { subject ->
                        RoadStop(
                            subject.classSubjectId,
                            subject.subjectName.readName(locale.language, languages),
                            time = subject.next?.let { showNearDay(it.day.toJavaLocalDate(), dayAt(only.schoolId)) },
                            later = subject.next != null,
                            art = { SubjectPicture(subject.subjectKey, it, languages) },
                        ) { navigator.open(ClassPage(only.classId, only.className, subject.classSubjectId)) }
                    }
            }

            else -> {
                today.classes.filter { one -> meetings.none { one.classId == it.classId } }.map { one ->
                    RoadStop(
                        one.classId,
                        one.className,
                        time = one.next?.let { showNearDay(it.day.toJavaLocalDate(), dayAt(one.schoolId)) },
                        later = true,
                        crest = schoolOf(one.schoolId),
                    ) { navigator.open(ClassPage(one.classId, one.className)) }
                }
            }
        }
    DayRoad(stops + others)

    val waiting =
        buildList {
            for (other in day.current.filterNot { it === cover }) {
                add(
                    WaitingThing(
                        other.className,
                        line = other.plans.firstOrNull()?.title,
                        crest = schoolOf(other.schoolId),
                        classState = CircleState.Now,
                    ) { open(other) },
                )
            }
            val missed =
                day.untaken.filterNot { it === owed }.map {
                    UntakenRoll(
                        it.classId,
                        it.className,
                        it.day,
                        it.schoolId,
                        it.roll?.slot ?: 1,
                    )
                }
            for (roll in missed + today.untaken) {
                val date = roll.day.toJavaLocalDate()
                val here = dayAt(roll.schoolId)
                val whenDue = if (date == here) showNearDay(date, here) else showPastDay(date, here, locale)
                add(
                    WaitingThing(
                        roll.className,
                        line = whenDue,
                        action = stringResource(R.string.school_today_take_attendance),
                        crest = schoolOf(roll.schoolId),
                        classState = CircleState.Untaken,
                    ) {
                        navigator.open(AttendancePage(roll.classId, roll.day.toString(), roll.slot))
                    },
                )
            }
            if (!isOffline) {
                for (meeting in day.unsaid) {
                    add(
                        WaitingThing(
                            meeting.className,
                            line = meeting.plans.firstOrNull()?.title,
                            action = stringResource(R.string.school_today_finish),
                            picture = meeting.plans.firstOrNull()?.picture,
                            crest = schoolOf(meeting.schoolId),
                        ) { aboutKey = meeting.meetingKey },
                    )
                }
                for (test in today.roundTests) {
                    add(
                        WaitingThing(
                            test.title,
                            PictureKind.Test,
                            factsLine(test.className, showRoundDays(test.firstDay, test.lastDay, test.today)),
                            action = stringResource(R.string.school_today_choose_how),
                            crest = schoolOf(test.schoolId),
                            inBrowser = true,
                        ) { openWeb("tests/${test.assignmentId}") },
                    )
                }
                for (work in today.toCheck) {
                    val many = stringResource(R.string.school_today_check_count, work.count)
                    val one = work.work
                    add(
                        WaitingThing(
                            one?.title?.ifBlank { null } ?: many,
                            one?.kind?.pictureKind() ?: PictureKind.TheirWork,
                            if (one == null) work.className else "$many, ${work.className}",
                            one?.picture,
                            inBrowser = work.assignmentId != null,
                        ) {
                            val assignment = work.assignmentId
                            if (assignment == null) {
                                navigator.open(ClassWorkPage(ClassPage(work.classId, work.className)))
                            } else {
                                openWeb("given/$assignment")
                            }
                        },
                    )
                }
                for (test in today.fixedTests) {
                    val words = if (test.isWaiting) R.string.school_today_key_waiting else R.string.school_today_key_fixed
                    add(
                        WaitingThing(
                            test.title,
                            PictureKind.LoginCode,
                            stringResource(words, test.className),
                            inBrowser = true,
                        ) { openWeb("tests/${test.assignmentId}") },
                    )
                }
                for (new in today.newcomers) {
                    val starts = new.startsOn.toJavaLocalDate()
                    add(
                        WaitingThing(
                            stringResource(R.string.school_today_joins, new.name, new.className),
                            PictureKind.School,
                            formatDate(starts, locale, DateStyle.Day, starts),
                            inBrowser = true,
                        ) { openWeb("joining/${new.enrollmentId}") },
                    )
                }
            }
        }

    val promoted = waiting.firstOrNull().takeIf { cover == null && next == null && !hasMore }
    when {
        cover != null -> {
            val school = today.schools.firstOrNull { it.id == cover.schoolId }
            val name = cover.subjectName?.takeIf { only != null }?.readName(locale.language, cover.languages) ?: cover.className
            MeetingCover(
                cover,
                name,
                schoolOf(cover.schoolId),
                school?.hasLessons == true,
                isOffline,
                stepOf(cover, now),
                howItWent,
                onAttendance = { takeAttendance(cover) },
                onOpen = { open(cover) },
                onNote = { aboutKey = cover.meetingKey },
                isOwed = cover === owed,
            )
        }

        next != null -> {
            val plan = next.plans.firstOrNull()
            val topic = plan?.title ?: next.topic?.title
            val subject = next.subjectName?.readName(locale.language, next.languages)
            val name = subject?.takeIf { only != null } ?: next.className
            val under = (if (topic != null || subject == null) name else subject).takeIf { it != (topic ?: name) }
            val date = showNearDay(next.day.toJavaLocalDate(), dayAt(next.schoolId))
            val time = next.starts?.let { showClockTime(it) }
            val line =
                when {
                    under == null -> listOfNotNull(date, time).joinToString(" ").labelCased(locale)
                    time == null -> "$under, $date"
                    else -> stringResource(R.string.school_today_with_time, under, date, time)
                }
            val isUnwritten = next.topic?.isWritten == false
            SchoolCover(
                topic ?: name,
                PictureKind.Plan,
                line = line,
                ground = if (isUnwritten) CoverGround.Unwritten else CoverGround.Next,
                art = { SubjectPicture(next.subjectKey, it, next.languages, plan?.picture ?: next.topic?.picture, isUnwritten) },
                tag = schoolOf(next.schoolId)?.let { { SchoolCrest(it, isNamed = true) } },
            ) {
                val coming = next.topic
                when {
                    plan != null -> {
                        CoverButton(stringResource(R.string.school_today_open_plan), inBrowser = true) { openWeb("plans/${plan.id}") }
                    }

                    coming != null -> {
                        PlanItButton(next.classId, coming.classSubjectId)
                    }

                    else -> {
                        CoverButton(stringResource(R.string.school_today_open_class)) {
                            navigator.open(ClassPage(next.classId, next.className, next.classSubjectId))
                        }
                    }
                }
            }
        }

        promoted != null -> {
            SchoolCover(promoted.title, promoted.kind, line = promoted.line, picture = promoted.picture, art = promoted.art) {
                CoverButton(
                    promoted.action ?: stringResource(R.string.school_place_see_it),
                    inBrowser = promoted.inBrowser,
                    onClick = promoted.open,
                )
            }
        }

        !hasMore -> {
            if (today.hasClasses || isOffline) {
                SchoolCover(stringResource(R.string.school_today_no_classes), PictureKind.Nothing, ground = CoverGround.Calm)
            } else {
                SchoolCover(stringResource(R.string.school_today_whole_school), PictureKind.School) {
                    CoverButton(stringResource(R.string.school_today_whole_school), inBrowser = true) { openWeb("today") }
                }
            }
        }
    }
    val cards = if (promoted == null) waiting else waiting.drop(1)
    WaitingCards(cards) { showAll = true }
    if (showAll) {
        TitledSheet(stringResource(R.string.school_today_waiting), onDismiss = { showAll = false }) {
            WaitingList(
                cards.map { thing ->
                    thing.copy(open = {
                        showAll = false
                        thing.open()
                    })
                },
            )
        }
    }
    day.meetingForNote(aboutKey)?.let { about ->
        val takesPhotos = today.schools.any { it.id == about.schoolId && it.letsStudentsIn }
        HowItWentSheet(about, howItWent, takesPhotos, onClose = { aboutKey = null })
    }
}

/** The day is the one this phone had. */
@Composable
private fun NoInternet() {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        MarkIcon(ZoonkR.drawable.ic_cloud_off, size = 18.dp, tint = color)
        Text(stringResource(R.string.school_today_no_internet), color = color, style = MaterialTheme.typography.bodyMedium)
    }
}
