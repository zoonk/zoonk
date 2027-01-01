package com.zoonk.schools.classes

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.SeeClassWorkOutputWorkInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ClassPage
import com.zoonk.schools.navigation.PilePage
import com.zoonk.schools.navigation.RoomPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FirstCards
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showPastDay
import com.zoonk.schools.ui.showTestDays
import kotlinx.datetime.toJavaLocalDate
import com.zoonk.android.R as ZoonkR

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
    ResourcePage(page.name, resource, state, onBack = { navigator.back() }) { read ->
        PageColumn {
            var chosen by rememberSaveable(page) { mutableStateOf(page.subjectId) }
            val filter = read.work.size > 12 && read.subjects.size > 1
            val subjectId = read.subjects.find { it.id == chosen }?.id
            val current = subjectId.takeIf { filter }
            val shown = read.work.filter { current == null || it.classSubjectId == current }
            val give = stringResource(if (read.hasLessons) R.string.school_class_give else R.string.school_class_new_test)
            val givePath = "classes/${page.classId}/give" + subjectId?.let { "?subject=$it" }.orEmpty()
            ThingHead(
                stringResource(if (read.hasLessons) R.string.school_class_work else R.string.school_place_tests),
                readout = {
                    if (read.mayGive && shown.isNotEmpty()) {
                        Button({ web(givePath) }, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_add) }) { Text(give) }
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
            if (shown.isEmpty()) {
                SchoolCover(
                    stringResource(if (read.hasLessons) R.string.school_class_nothing_given else R.string.school_class_no_tests),
                    if (read.hasLessons) PictureKind.GiveWork else PictureKind.Test,
                    actions = if (read.mayGive) ({ CoverButton(give) { web(givePath) } }) else null,
                )
                return@PageColumn
            }
            val ordered =
                shown.sortedBy {
                    when {
                        it.toCheck > 0 -> 0
                        it.allIn -> 2
                        else -> 1
                    }
                }
            key(current) {
                Doors {
                    FirstCards(ordered) { work ->
                        val canRead = work.classSubjectId in gives && work.done < work.of
                        val paper = canRead && work.way == SeeClassWorkOutputWorkInner.Way.PAPER
                        val cards = canRead && work.way == SeeClassWorkOutputWorkInner.Way.CARDS
                        val today = read.today.toJavaLocalDate()
                        val due = work.dueOn?.toJavaLocalDate()
                        val test = work.kind == AssignmentKind.TEST
                        val given = work.givenOn.toJavaLocalDate()
                        val past = if (test) R.string.school_class_was_on else R.string.school_class_due
                        val line =
                            when {
                                paper -> stringResource(R.string.school_tests_read)
                                cards -> stringResource(R.string.school_tests_ask_cards)
                                work.toCheck > 0 -> stringResource(R.string.school_today_check_count, work.toCheck)
                                due == null -> stringResource(R.string.school_class_given, showPastDay(given, today, currentLocale()))
                                due < today -> stringResource(past, showPastDay(due, today, currentLocale()))
                                test -> showTestDays(due, work.opensOn?.toJavaLocalDate(), today)
                                else -> stringResource(R.string.school_class_by, showNearDay(due, today))
                            }
                        Door(
                            work.title,
                            work.kind.pictureKind(),
                            line = line,
                            picture = work.picture,
                            done = work.allIn,
                            mark = {
                                ProgressMark(
                                    work.done.toFloat() / work.of.coerceAtLeast(1),
                                    contentDescription = stringResource(R.string.school_tests_did_it, work.done, work.of),
                                )
                            },
                        ) {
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

private val SeeClassWorkOutputWorkInner.allIn: Boolean
    get() = (kind == AssignmentKind.QUICK_CHECK && done == 0L) || (of > 0 && done >= of && toCheck == 0L)

private fun AssignmentKind.pictureKind() =
    when (this) {
        AssignmentKind.LESSON -> PictureKind.Lesson
        AssignmentKind.PRACTICE -> PictureKind.Practice
        AssignmentKind.TEST -> PictureKind.Test
        AssignmentKind.WRITING -> PictureKind.Writing
        AssignmentKind.READ_ALOUD -> PictureKind.ReadAloud
        AssignmentKind.QUICK_CHECK -> PictureKind.QuickCheck
        AssignmentKind.FILE -> PictureKind.File
        AssignmentKind.UNKNOWN_DEFAULT_OPEN_API -> PictureKind.Unknown
    }
