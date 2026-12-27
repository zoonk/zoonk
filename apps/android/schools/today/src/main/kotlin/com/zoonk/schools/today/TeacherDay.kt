package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.ui.text.style.TextOverflow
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
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.api.models.ListTodayOutputNext
import com.zoonk.schools.api.models.ListTodayOutputSchoolsInner
import com.zoonk.schools.api.models.RoundTestToGive
import com.zoonk.schools.data.RollOnPhone
import com.zoonk.schools.data.Waiting
import com.zoonk.schools.data.at
import com.zoonk.schools.navigation.AttendancePage
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.DayRow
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
import com.zoonk.schools.ui.showComingDay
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
    val clocks = clockNames(today.schools, now)
    // A test an office gave them comes first, unless a class is on. Choosing how is the web's own page.
    val roundTests = today.roundTests.takeUnless { isOffline }.orEmpty()
    val firstTest = roundTests.firstOrNull().takeUnless { day.current.any { it.hasBegun(now) } }
    val waitingTests = roundTests.filter { it !== firstTest }
    val toCheck =
        day.untaken.size + today.newcomers.size + today.fixedTests.size + today.toCheck.size + waitingTests.size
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

    day.current.forEach { meeting ->
        ClassCard(
            meeting,
            schoolOf(meeting.schoolId),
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

    if (day.current.isEmpty() && next != null) {
        val zone = today.schools.firstOrNull { it.id == next.schoolId }?.timeZone ?: "UTC"
        NextClassCard(next, schoolOf(next.schoolId), now.atZone(ZoneId.of(zone)).toLocalDate())
    }

    if (day.current.isEmpty() && next == null && day.later.isEmpty() && toCheck == 0 && firstTest == null) {
        Text(
            stringResource(if (today.hasClasses) R.string.school_today_no_classes else R.string.school_today_nothing_waiting),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
    }

    DaySection(stringResource(R.string.school_today_later), day.later) { meeting ->
        MeetingRow(
            meeting,
            clock = clocks[meeting.schoolId],
            clashes = today.meetings.any { it.key != meeting.key && overlaps(it, meeting) },
            school = schoolOf(meeting.schoolId),
            onOpen = { if (isOffline && meeting.roll != null) takeAttendance(meeting) else openClass(meeting) },
        )
    }

    ToCheck(today, day.untaken, waitingTests, takeAttendance)
}

/** Attendance is taken here. The rest is read on the web's own pages. */
@Composable
private fun ToCheck(
    today: ListTodayOutput,
    untaken: List<ListTodayOutputMeetingsInner>,
    roundTests: List<RoundTestToGive>,
    onAttendance: (ListTodayOutputMeetingsInner) -> Unit,
) {
    val locale = currentLocale()
    val openSchoolPage = rememberOpenSchoolPage()
    val rows: List<@Composable () -> Unit> =
        roundTests.map<_, @Composable () -> Unit> {
            {
                DayRow(
                    it.title,
                    R.drawable.ic_assignment,
                    factsLine(it.className, showDays(it)),
                    inBrowser = true,
                    onOpen = { openSchoolPage("tests/${it.assignmentId}") },
                )
            }
        } +
            untaken.map {
                {
                    DayRow(
                        stringResource(R.string.school_today_attendance_missing, it.className),
                        R.drawable.ic_assignment,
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
    DaySection(stringResource(R.string.school_today_waiting), rows) { it() }
}

/** The days a class can still take it on. */
@Composable
private fun showDays(test: RoundTestToGive): String {
    val locale = currentLocale()
    val today = test.today.toJavaLocalDate()
    val first = test.firstDay.toJavaLocalDate()
    val last = showComingDay(test.lastDay.toJavaLocalDate(), today, locale)
    return if (first > today) {
        "${showComingDay(first, today, locale)} – $last"
    } else {
        stringResource(R.string.school_today_test_until, last)
    }
}

/** A test many classes take: its days, its class, and the page where its teacher says how. */
@Composable
private fun RoundTestCard(
    test: RoundTestToGive,
    school: ShownSchool?,
) {
    val locale = currentLocale()
    val openSchoolPage = rememberOpenSchoolPage()
    TopCard {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            MarkIcon(R.drawable.ic_assignment)
            Text(showDays(test), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            school?.let { SchoolCrest(it, size = 20.dp, isNamed = true) }
        }
        Text(test.title, style = MaterialTheme.typography.headlineSmall)
        Text(
            factsLine(test.className, test.subjectName?.readName(locale.language, test.languages)),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
        Button(
            { openSchoolPage("tests/${test.assignmentId}") },
            Modifier.fillMaxWidth(),
            trailingIcon = { ButtonIcon(ZoonkR.drawable.ic_open_in_new) },
            size = ButtonSize.Large,
        ) {
            Text(stringResource(R.string.school_today_test_choose))
        }
    }
}

@Composable
private fun ClassCard(
    meeting: ListTodayOutputMeetingsInner,
    school: ShownSchool?,
    step: DayStep?,
    onAttendance: () -> Unit,
    onOpen: (() -> Unit)?,
    onHowItWent: () -> Unit,
) {
    TopCard {
        CardHead(
            subject = schoolSubject(meeting.subjectKey),
            subjectName = meeting.subjectName?.readName(currentLocale().language, meeting.languages),
            time = meeting.starts?.let { showClockTime(it) },
            school = school,
        )
        ClassName(meeting.className)
        meeting.plans.mapNotNull { it.title }.forEach { Text(it, style = MaterialTheme.typography.titleSmall) }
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
                Button(onAttendance, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.school_today_take_attendance))
                }
            }

            DayStep.HowItWent -> {
                Button(onHowItWent, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                    Text(stringResource(R.string.school_today_how_it_went))
                }
            }

            null -> {
                if (onOpen != null) {
                    OutlinedButton(onOpen, Modifier.fillMaxWidth(), size = ButtonSize.Large) {
                        Text(stringResource(R.string.school_today_open_class))
                    }
                }
            }
        }
    }
}

/** After the day's last class: the next one, whenever it is. */
@Composable
private fun NextClassCard(
    next: ListTodayOutputNext,
    school: ShownSchool?,
    today: LocalDate,
) {
    val day = next.day.toJavaLocalDate()
    val locale = currentLocale()
    val named = if (day == today.plusDays(1)) stringResource(R.string.school_today_tomorrow) else showComingDay(day, today, locale)
    TopCard {
        CardHead(
            subject = schoolSubject(next.subjectKey),
            subjectName = next.subjectName?.readName(locale.language, next.languages),
            time = listOfNotNull(named, next.starts?.let { showClockTime(it) }).joinToString(" "),
            school = school,
        )
        ClassName(next.className)
        next.plans.mapNotNull { it.title }.forEach { Text(it, style = MaterialTheme.typography.titleSmall) }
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
    clock: String?,
    clashes: Boolean,
    school: ShownSchool?,
    onOpen: () -> Unit,
) {
    val topic = meeting.plans.mapNotNull { it.title }.joinToString()
    val about = topic.ifEmpty { meeting.subjectName?.readName(currentLocale().language, meeting.languages) }
    ListRow(
        headline = { Text(about ?: meeting.className, maxLines = 2, overflow = TextOverflow.Ellipsis) },
        onClick = onOpen,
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
                if (about != null) DayDetail(meeting.className)
                school?.let { SchoolCrest(it, size = 20.dp, isNamed = true) }
            }
        },
        chevron = true,
    )
}

private val ListTodayOutputMeetingsInner.key get() = "$classId:$classSubjectId:$day:$sessionSlot"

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
