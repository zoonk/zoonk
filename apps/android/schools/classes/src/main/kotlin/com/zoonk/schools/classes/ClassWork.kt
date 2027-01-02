package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.SeeClassWorkOutput
import com.zoonk.schools.api.models.SeeClassWorkOutputWorkInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.PilePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.FirstRows
import com.zoonk.schools.ui.InBrowserIcon
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.pictureKind
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showPastDay
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

/** Of what doesn't wait for its teacher. */
private const val MOST_OTHERS = 5

@Composable
internal fun ClassWork(
    page: ClassPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val resource = remember(page.classId) { app.tests.work(page.classId) }
    val state by resource.collectShown()
    val seen by remember(page.classId) { app.classes.seen(page.classId) }.collectShown()
    val gives =
        seen.value
            ?.subjects
            .orEmpty()
            .filter { it.mayGiveWork }
            .map { it.id }
    val web = rememberOpenSchoolPage()
    var chosen by rememberSaveable(page) { mutableStateOf(page.subjectId) }
    val title = stringResource(if (state.value?.hasLessons == false) R.string.school_place_tests else R.string.school_class_work)
    ResourcePage(
        title,
        resource,
        state,
        onBack = { navigator.back() },
        actions = { state.value?.let { if (it.work.isNotEmpty()) ClassReport(page.classId, it.subjectFrom(chosen)) } },
    ) { read ->
        PageColumn {
            val filter = read.work.size > 12 && read.subjects.size > 1
            val subjectId = read.subjectFrom(chosen)
            val current = subjectId.takeIf { filter }
            val shown = read.work.filter { current == null || it.classSubjectId == current }
            val onPaths =
                read.paths
                    .filter { current == null || it.classSubjectId == current }
                    .flatMap { it.personIds }
                    .distinct()
                    .size
            val hasWork = shown.isNotEmpty() || onPaths > 0
            val give = stringResource(if (read.hasLessons) R.string.school_class_give else R.string.school_class_new_test)
            val givePath = "classes/${page.classId}/give" + subjectId?.let { "?subject=$it" }.orEmpty()
            ThingHead(
                title,
                readout = {
                    if (read.mayGive && hasWork) {
                        Button({ web(givePath) }, trailingIcon = { InBrowserIcon() }) { Text(give) }
                    }
                },
            )
            if (filter) {
                val language = currentLocale().language
                val subjects =
                    read.subjects.filter { subject ->
                        subject.id == current || read.work.any { it.classSubjectId == subject.id }
                    }
                SubjectRow(
                    subjects.map { subject ->
                        RoadStop(
                            subject.id,
                            subject.name.readName(language, read.languages),
                            art = { SubjectPicture(subject.key, it, read.languages) },
                        ) { chosen = subject.id.takeUnless { it == current } }
                    },
                    current,
                )
            }
            if (!hasWork) {
                SchoolCover(
                    stringResource(if (read.hasLessons) R.string.school_class_nothing_given else R.string.school_class_no_tests),
                    if (read.hasLessons) PictureKind.GiveWork else PictureKind.Test,
                    actions = if (read.mayGive) ({ CoverButton(give, inBrowser = true) { web(givePath) } }) else null,
                )
                return@PageColumn
            }
            val waiting = shown.filter { it.toCheck > 0 }
            val today = read.today.toJavaLocalDate()
            Column {
                if (onPaths > 0) PathsRow(onPaths) { navigator.open(StudentsPage(page)) }
                key(current) {
                    // All that waits for its teacher, then the newest of the rest.
                    FirstRows(waiting + shown.filter { it.toCheck == 0L }, most = waiting.size + MOST_OTHERS) { work ->
                        val canRead = work.classSubjectId in gives && work.done < work.of
                        val paper = canRead && work.way == SeeClassWorkOutputWorkInner.Way.PAPER
                        val cards = canRead && work.way == SeeClassWorkOutputWorkInner.Way.CARDS
                        val line =
                            when {
                                paper -> stringResource(R.string.school_tests_read)
                                cards -> stringResource(R.string.school_tests_ask_cards)
                                work.toCheck > 0 -> stringResource(R.string.school_today_check_count, work.toCheck)
                                else -> work.day(today)
                            }
                        GivenRow(work, line, isForTeacher = paper || cards || work.toCheck > 0, opensWeb = !paper && !cards) {
                            when {
                                paper -> navigator.open(PilePage(work.id, work.title))
                                cards -> navigator.open(RoomPage(page.classId, page.name, work.classSubjectId, work.id))
                                work.kind == AssignmentKind.TEST -> web("tests/${work.id}")
                                else -> web("given/${work.id}")
                            }
                        }
                    }
                }
            }
        }
    }
}

/** [asked] while the class still has it. */
private fun SeeClassWorkOutput.subjectFrom(asked: String?) = asked.takeIf { id -> subjects.any { it.id == id } }

/** What the class did in a term and what it knows, on a page the website has. */
@Composable
private fun ClassReport(
    classId: String,
    subjectId: String?,
) {
    val web = rememberOpenSchoolPage()
    TextButton(
        { web("classes/$classId/report" + subjectId?.let { "?subject=$it" }.orEmpty()) },
        trailingIcon = { InBrowserIcon() },
    ) { Text(stringResource(R.string.school_class_report)) }
}

/** All the paths of its students, as one row: seven students' activities would be twenty. */
@Composable
private fun PathsRow(
    students: Int,
    onOpen: () -> Unit,
) = ListRow(
    headline = { Text(stringResource(R.string.school_paths)) },
    modifier = Modifier.bleed(LIST_ITEM_INSET),
    onClick = onOpen,
    leading = { KindPicture(PictureKind.Goal, 44.dp) },
    supporting = { Text(pluralStringResource(R.plurals.school_classes_students, students, students)) },
)

/** What a class was given: how many did it, or a check once it's over. */
@Composable
private fun GivenRow(
    work: SeeClassWorkOutputWorkInner,
    line: String,
    /** It waits for its teacher, so it says so in ink. */
    isForTeacher: Boolean,
    opensWeb: Boolean,
    onOpen: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    ListRow(
        headline = { Text(work.title, color = if (work.allIn) colors.onSurfaceVariant else colors.onSurface) },
        onClick = onOpen,
        leading = { KindPicture(work.kind.pictureKind(), 44.dp, picture = work.picture) },
        supporting = {
            if (isForTeacher) {
                Text(line, color = colors.onSurface, fontWeight = FontWeight.Medium)
            } else {
                Text(line)
            }
        },
        meta = {
            if (work.allIn) DoneMark() else Text(stringResource(R.string.school_today_attendance_taken, work.done, work.of))
        },
        trailing = if (opensWeb) ({ OutsideMark() }) else null,
    )
}

/** What the day is: the one it's due by, was due or, where nobody set one, was given. */
@Composable
private fun SeeClassWorkOutputWorkInner.day(today: LocalDate): String {
    val due = dueOn?.toJavaLocalDate()
    val test = kind == AssignmentKind.TEST
    return when {
        due == null -> {
            stringResource(R.string.school_class_given, showPastDay(givenOn.toJavaLocalDate(), today, currentLocale()))
        }

        due < today -> {
            stringResource(
                if (test) R.string.school_class_was_on else R.string.school_class_due,
                showPastDay(due, today, currentLocale()),
            )
        }

        test -> {
            showTestDays(due, opensOn?.toJavaLocalDate(), today)
        }

        else -> {
            stringResource(R.string.school_class_by, showNearDay(due, today))
        }
    }
}

private val SeeClassWorkOutputWorkInner.allIn: Boolean
    get() = (kind == AssignmentKind.QUICK_CHECK && done == 0L) || (of > 0 && done >= of && toCheck == 0L)
