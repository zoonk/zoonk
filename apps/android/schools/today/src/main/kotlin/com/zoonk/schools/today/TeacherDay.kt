package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.SubjectGlyph
import com.zoonk.android.ui.components.SubjectLabel
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ClassState
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.api.models.ListTodayOutputNext
import com.zoonk.schools.api.models.ListTodayOutputSchoolsInner
import com.zoonk.schools.api.models.RoundTestToGive
import com.zoonk.schools.api.models.UntakenRoll
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.data.at
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DayRow
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import com.zoonk.schools.ui.SavedOnPhone
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.TopCard
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberNow
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.schoolSubject
import com.zoonk.schools.ui.showClockTime
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showPastDay
import kotlinx.datetime.toJavaLocalDate
import java.time.Instant
import java.time.LocalDate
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
    val clocks = clockNames(today.schools, now)
    // A test an office gave them comes first, unless a class is on. Choosing how is the web's own page.
    val roundTests = today.roundTests.takeUnless { isOffline }.orEmpty()
    val firstTest = roundTests.firstOrNull().takeUnless { day.current.any { it.hasBegun(now) } }
    val waitingTests = roundTests.filter { it !== firstTest }
    // Once the day's classes are over, one that still owes its attendance takes their place.
    val owed = day.untaken.take(if (day.current.isEmpty()) 1 else 0)
    val shown = day.current + owed
    val untaken =
        (day.untaken - owed.toSet()).map { UntakenRoll(it.classId, it.className, it.day, it.schoolId, it.roll?.slot ?: 1) } + today.untaken
    val toCheck = untaken.size + today.newcomers.size + today.fixedTests.size + today.toCheck.size + waitingTests.size
    val nameOf = nameLessons(today.meetings, currentLocale().language)
    val next = today.next

    val openClass = { meeting: ListTodayOutputMeetingsInner ->
        navigator.open(ClassPage(meeting.classId, meeting.className, meeting.classSubjectId))
    }

    if (onPhone.any { it.wasTried }) {
        SavedOnPhone()
    } else if (isOffline) {
        NoInternet()
    }

    firstTest?.let { RoundTestCard(it, schoolOf(it.schoolId)) }

    shown.forEach { meeting ->
        ClassCard(
            meeting,
            schoolOf(meeting.schoolId),
            isOver = meeting in owed,
            // With none of our plans a class has its topic and its page.
            planId =
                meeting.plans
                    .firstOrNull()
                    ?.id
                    ?.takeIf { !isOffline && today.schools.any { it.id == meeting.schoolId && it.hasLessons } },
            // Kept attendance goes by itself when there's a signal. The diary doesn't.
            step = stepOf(meeting, now).takeUnless { it == DayStep.HowItWent && isOffline },
            onAttendance = { takeAttendance(meeting) },
            // With no signal, attendance is all there is to open.
            onOpen = if (isOffline) null else ({ openClass(meeting) }),
            onHowItWent = { aboutKey = meeting.key },
        )
    }
    today.meetings.firstOrNull { it.key == aboutKey }?.let { about ->
        val takesPhotos = today.schools.any { it.id == about.schoolId && it.letsStudentsIn }
        HowItWentSheet(about, howItWent, takesPhotos, onClose = { aboutKey = null })
    }

    if (shown.isEmpty() && next != null) {
        NextClassCard(
            next,
            schoolOf(next.schoolId),
            dayAt(next.schoolId),
            planId =
                next.plans
                    .firstOrNull()
                    ?.id
                    ?.takeIf { !isOffline && today.schools.any { it.id == next.schoolId && it.hasLessons } },
            onOpen = { navigator.open(ClassPage(next.classId, next.className, next.classSubjectId)) }.takeUnless { isOffline },
        )
    }

    if (shown.isEmpty() && next == null && day.later.isEmpty() && toCheck == 0 && firstTest == null && !hasMore) {
        if (today.hasClasses || isOffline) {
            Text(
                stringResource(R.string.school_today_no_classes),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        } else {
            WholeSchool()
        }
    }

    DaySection(stringResource(R.string.school_today_later), day.later) { meeting ->
        MeetingRow(
            meeting,
            name = nameOf(meeting),
            clock = clocks[meeting.schoolId],
            clashes = today.meetings.any { it.key != meeting.key && overlaps(it, meeting) },
            school = schoolOf(meeting.schoolId),
            onOpen = { if (isOffline && meeting.roll != null) takeAttendance(meeting) else openClass(meeting) },
        )
    }

    ToCheck(today, untaken, waitingTests, isAlone = firstTest == null, dayAt) {
        navigator.open(AttendancePage(it.classId, it.day.toString(), it.slot))
    }
}

/** With no class of theirs and no day to draw, such as a school still being set up, what waits for them is on the web's Today. */
@Composable
private fun WholeSchool() {
    val openSchoolPage = rememberOpenSchoolPage()
    DayRows(listOf(stringResource(R.string.school_today_whole_school))) {
        DayRow(it, ZoonkR.drawable.ic_school, inBrowser = true, onOpen = { openSchoolPage("today") })
    }
}

/** Attendance is taken here. The rest is read on the web's own pages. */
@Composable
private fun ToCheck(
    today: ListTodayOutput,
    /** Each on its day, by its school's clock. */
    untaken: List<UntakenRoll>,
    roundTests: List<RoundTestToGive>,
    /** Nothing more urgent is above it. */
    isAlone: Boolean,
    dayAt: (schoolId: String) -> LocalDate,
    onAttendance: (UntakenRoll) -> Unit,
) {
    val locale = currentLocale()
    val openSchoolPage = rememberOpenSchoolPage()
    val rows: List<@Composable () -> Unit> =
        roundTests.map<_, @Composable () -> Unit> {
            {
                DayRow(
                    it.title,
                    R.drawable.ic_assignment,
                    factsLine(it.className, showRoundDays(it.firstDay, it.lastDay, it.today)),
                    inBrowser = true,
                    onOpen = { openSchoolPage("tests/${it.assignmentId}") },
                )
            }
        } +
            untaken.map {
                {
                    DayRow(
                        stringResource(R.string.school_today_attendance_for, showRollDay(it.day.toJavaLocalDate(), dayAt(it.schoolId))),
                        R.drawable.ic_assignment,
                        it.className,
                        onOpen = { onAttendance(it) },
                    )
                }
            } +
            today.toCheck.map {
                {
                    DayRow(
                        stringResource(R.string.school_today_work_to_read),
                        R.drawable.ic_inbox,
                        factsLine(it.className, it.count.toString()),
                        inBrowser = true,
                        onOpen = { openSchoolPage(it.assignmentId?.let { id -> "given/$id" } ?: "classes/${it.classId}/work") },
                    )
                }
            } +
            today.fixedTests.map {
                {
                    val words = if (it.isWaiting) R.string.school_today_key_waiting else R.string.school_today_key_fixed
                    DayRow(
                        stringResource(words, it.title, it.className),
                        ZoonkR.drawable.ic_key,
                        inBrowser = true,
                        onOpen = { openSchoolPage("tests/${it.assignmentId}") },
                    )
                }
            } +
            today.newcomers.map {
                {
                    val starts = it.startsOn.toJavaLocalDate()
                    DayRow(
                        stringResource(R.string.school_today_joins, it.name, it.className),
                        ZoonkR.drawable.ic_person_add,
                        formatDate(starts, locale, DateStyle.Day, starts),
                        inBrowser = true,
                        onOpen = { openSchoolPage("joining/${it.enrollmentId}") },
                    )
                }
            }
    DaySection(stringResource(if (isAlone) R.string.school_today_waiting else R.string.school_today_also_waiting), rows) { it() }
}

/** "today", or "Friday 25": a class meets every week, so its weekday alone isn't enough. */
@Composable
private fun showRollDay(
    day: LocalDate,
    today: LocalDate,
): String =
    if (day == today) {
        showNearDay(day, today)
    } else {
        "${showPastDay(day, today, currentLocale())} ${day.dayOfMonth}"
    }

/** A test many classes take, waiting for this teacher to say how. */
@Composable
private fun RoundTestCard(
    test: RoundTestToGive,
    school: ShownSchool?,
) = TestCard(
    days = showRoundDays(test.firstDay, test.lastDay, test.today),
    title = test.title,
    about = factsLine(test.className, test.subjectName?.readName(currentLocale().language, test.languages)),
    action = stringResource(R.string.school_today_test_choose),
    page = "tests/${test.assignmentId}",
    school = school,
)

@Composable
private fun ClassCard(
    meeting: ListTodayOutputMeetingsInner,
    school: ShownSchool?,
    /** It ended, and its attendance still waits. */
    isOver: Boolean,
    planId: String?,
    step: DayStep?,
    onAttendance: () -> Unit,
    onOpen: (() -> Unit)?,
    onHowItWent: () -> Unit,
) {
    TopCard {
        CardHead(
            subject = schoolSubject(meeting.subjectKey),
            subjectName = meeting.subjectName?.readName(currentLocale().language, meeting.languages),
            time =
                listOfNotNull(
                    showNearDay(meeting.day.toJavaLocalDate(), meeting.day.toJavaLocalDate()).labelCased(currentLocale()).takeIf { isOver },
                    showHours(meeting.starts, meeting.ends),
                ).joinToString(),
            school = school,
        )
        ClassName(meeting.className)
        meeting.plans.mapNotNull { it.title }.forEach { Text(it, style = MaterialTheme.typography.titleSmall) }
        meeting.note?.let { FromLastClass(it) }
        meeting.roll?.taken?.let { taken ->
            val attendance = stringResource(R.string.school_today_attendance)
            val count = stringResource(R.string.school_today_attendance_taken, taken.here, taken.of)
            Row(
                Modifier
                    .clip(MaterialTheme.shapes.small)
                    .clickable(role = Role.Button, onClick = onAttendance)
                    .heightIn(min = 48.dp)
                    .semantics(mergeDescendants = true) { contentDescription = "$attendance $count" },
                Arrangement.spacedBy(8.dp),
                Alignment.CenterVertically,
            ) {
                DoneMark()
                Text(count, style = MaterialTheme.typography.titleSmall)
            }
        }
        when (step) {
            DayStep.Attendance -> {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onAttendance, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                        Text(stringResource(R.string.school_today_take_attendance))
                    }
                    planId?.let { OpenPlan(it) }
                }
            }

            DayStep.HowItWent -> {
                Button(onHowItWent, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.school_today_how_it_went))
                }
            }

            null -> {
                when {
                    planId != null && meeting.state == ClassState.PLANNED -> StartClass(planId)
                    planId != null -> OpenPlan(planId)
                    onOpen != null -> OpenClass(onOpen)
                }
            }
        }
    }
}

@Composable
private fun OpenClass(onOpen: () -> Unit) {
    OutlinedButton(onOpen, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
        Text(stringResource(R.string.school_today_open_class))
    }
}

/** A plan, and going through it with the class, are the web's own pages. */
@Composable
private fun OpenPlan(planId: String) {
    val openSchoolPage = rememberOpenSchoolPage()
    OutlinedButton(
        { openSchoolPage("plans/$planId") },
        Modifier.fillMaxWidth(),
        trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
        size = ButtonSize.Large,
    ) { Text(stringResource(R.string.school_today_open_plan)) }
}

@Composable
private fun StartClass(planId: String) {
    val openSchoolPage = rememberOpenSchoolPage()
    Button(
        { openSchoolPage("plans/$planId/teach") },
        Modifier.fillMaxWidth(),
        trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
        size = ButtonSize.Large,
    ) { Text(stringResource(R.string.school_today_start_class)) }
}

/** What a teacher wrote at the end of the last class, for whoever gives this one. */
@Composable
private fun FromLastClass(note: String) {
    val muted = SpanStyle(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val from = stringResource(R.string.school_today_from_last)
    Text(
        buildAnnotatedString {
            withStyle(muted) { append(from) }
            append(" $note")
        },
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** "9:00 – 9:50", or what's known of it. */
@Composable
private fun showHours(
    starts: String?,
    ends: String?,
): String? = listOfNotNull(starts, ends).map { showClockTime(it) }.joinToString(" – ").ifEmpty { null }

/** After the day's last class: the next one, whenever it is. */
@Composable
private fun NextClassCard(
    next: ListTodayOutputNext,
    school: ShownSchool?,
    today: LocalDate,
    planId: String?,
    onOpen: (() -> Unit)?,
) {
    val locale = currentLocale()
    val named = showNearDay(next.day.toJavaLocalDate(), today).labelCased(locale)
    TopCard {
        CardHead(
            subject = schoolSubject(next.subjectKey),
            subjectName = next.subjectName?.readName(locale.language, next.languages),
            time = listOfNotNull(named, showHours(next.starts, next.ends)).joinToString(),
            school = school,
        )
        ClassName(next.className)
        next.plans.mapNotNull { it.title }.forEach { Text(it, style = MaterialTheme.typography.titleSmall) }
        if (planId != null) OpenPlan(planId) else onOpen?.let { OpenClass(it) }
    }
}

/** What it is, when, and at which school when there's more than one. */
@Composable
private fun CardHead(
    subject: Subject,
    subjectName: String?,
    time: String?,
    school: ShownSchool?,
) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        subjectName?.let { SubjectLabel(subject, it) }
        time?.let { DayDetail(it) }
        school?.let { SchoolCrest(it, size = 20.dp, isNamed = true) }
    }
}

@Composable
private fun ClassName(name: String) {
    Text(name, style = MaterialTheme.typography.displaySmall)
}

@Composable
private fun MeetingRow(
    meeting: ListTodayOutputMeetingsInner,
    name: String,
    clock: String?,
    clashes: Boolean,
    school: ShownSchool?,
    onOpen: () -> Unit,
) {
    val topic = meeting.plans.mapNotNull { it.title }.joinToString()
    ListRow(
        headline = { Text(name) },
        onClick = onOpen,
        supporting = if (topic.isEmpty()) null else ({ Text(topic, maxLines = 2, overflow = TextOverflow.Ellipsis) }),
        lead = {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    meeting.starts?.let { showClockTime(it) }.orEmpty(),
                    Modifier.widthIn(min = 64.dp * glyphScale()),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
                SubjectGlyph(schoolSubject(meeting.subjectKey))
            }
        },
        trailing = {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (clashes) {
                    val clash = stringResource(R.string.school_today_clash)
                    MarkIcon(
                        ZoonkR.drawable.ic_error,
                        Modifier.semantics { contentDescription = clash },
                        tint = MaterialTheme.colorScheme.onSurface,
                    )
                }
                if (meeting.roll?.taken != null) DoneMark()
                clock?.let { DayDetail(it) }
                school?.let { SchoolCrest(it, size = 20.dp, isNamed = true) }
            }
        },
        chevron = true,
    )
}

private val ListTodayOutputMeetingsInner.key get() = "$classId:$classSubjectId:$day:$sessionSlot"

/**
 * What tells one class of a teacher's from another: its name where they have several, and its subject where they have several. With
 * one of each, the class. As the web's `nameLessons`.
 */
internal fun nameLessons(
    all: List<ListTodayOutputMeetingsInner>,
    language: String,
): (ListTodayOutputMeetingsInner) -> String {
    val hasClasses = all.distinctBy { it.classId }.size > 1
    val hasSubjects = all.mapNotNull { it.subjectKey }.distinct().size > 1
    return { meeting ->
        val subject = meeting.subjectName?.takeIf { hasSubjects }?.readName(language, meeting.languages)
        factsLine(meeting.className.takeIf { hasClasses || subject == null }, subject)
    }
}

/** The day with what this phone took since it was read, sent or not. */
private fun ListTodayOutput.withOwn(onPhone: List<Waiting<RollOnPhone>>): ListTodayOutput {
    if (onPhone.isEmpty()) return this
    val own =
        meetings.map { meeting ->
            val roll = meeting.roll ?: return@map meeting
            val mine = onPhone.firstOrNull { it.content.isOf(meeting.classId, meeting.day, roll.slot) }?.content ?: return@map meeting
            meeting.copy(roll = roll.copy(taken = ListTodayOutputMeetingsInnerRollTaken(mine.here.toLong(), mine.of.toLong())))
        }
    return copy(meetings = own)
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

/** "GMT-4" by school, and only when the day's schools don't keep the same time. */
private fun clockNames(
    schools: List<ListTodayOutputSchoolsInner>,
    now: Instant,
): Map<String, String> {
    val names =
        schools.associate { school ->
            val offset = ZoneId.of(school.timeZone).rules.getOffset(now)
            school.id to if (offset.totalSeconds == 0) "GMT" else "GMT${offset.id.replace(Regex("^([+-])0?(\\d+):00$"), "$1$2")}"
        }
    return if (names.values.distinct().size > 1) names else emptyMap()
}
