package com.zoonk.schools.classes

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.TextButton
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
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.RoadStop
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.SubjectRow
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showNearDay
import kotlinx.datetime.toJavaLocalDate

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
    ResourcePage(stringResource(R.string.school_class_work), resource, state, onBack = { navigator.back() }) { read ->
        PageColumn {
            if (read.work.isEmpty()) {
                SchoolCover(stringResource(R.string.school_class_nothing_given), PictureKind.TheirWork, ground = CoverGround.Calm) {
                    if (read.mayGive) CoverButton(stringResource(R.string.school_class_give)) { web("classes/${page.classId}/give") }
                }
            }
            if (read.work.isNotEmpty() && read.mayGive) {
                TextButton({ web("classes/${page.classId}/give") }) { Text(stringResource(R.string.school_class_give)) }
            }
            var chosen by rememberSaveable(page.classId) { mutableStateOf(page.subjectId) }
            if (read.subjects.size > 1) {
                val language = currentLocale().language
                SubjectRow(
                    read.subjects.map { subject ->
                        RoadStop(
                            subject.id,
                            subject.name.readName(language, read.languages),
                            art = { SubjectPicture(subject.key, it, read.languages) },
                        ) {
                            chosen = subject.id.takeUnless { it == chosen }
                        }
                    },
                    chosen,
                )
            }
            val shown = read.work.filter { chosen == null || it.classSubjectId == chosen }
            if (shown.isEmpty() && read.work.isNotEmpty()) Text(stringResource(R.string.school_class_nothing_given))
            Column {
                for (work in shown.sortedByDescending { it.toCheck > 0 }) {
                    val canRead = work.classSubjectId in gives && work.done < work.of
                    val paper = canRead && work.way == SeeClassWorkOutputWorkInner.Way.PAPER
                    val cards = canRead && work.way == SeeClassWorkOutputWorkInner.Way.CARDS
                    val picture =
                        when (work.kind) {
                            AssignmentKind.LESSON -> PictureKind.Lesson
                            AssignmentKind.PRACTICE -> PictureKind.Practice
                            AssignmentKind.TEST -> PictureKind.Test
                            AssignmentKind.WRITING -> PictureKind.Writing
                            AssignmentKind.READ_ALOUD -> PictureKind.ReadAloud
                            AssignmentKind.QUICK_CHECK -> PictureKind.QuickCheck
                            AssignmentKind.FILE -> PictureKind.File
                            AssignmentKind.UNKNOWN_DEFAULT_OPEN_API -> PictureKind.Unknown
                        }
                    val line =
                        when {
                            paper -> stringResource(R.string.school_tests_read)
                            cards -> stringResource(R.string.school_tests_ask_cards)
                            work.toCheck > 0 -> stringResource(R.string.school_today_check_count, work.toCheck)
                            else -> showNearDay((work.dueOn ?: work.givenOn).toJavaLocalDate(), read.today.toJavaLocalDate())
                        }
                    ListRow(
                        leading = { KindPicture(picture, 40.dp, picture = work.picture) },
                        headline = { Text(work.title) },
                        supporting = { Text(line) },
                        meta = {
                            ProgressMark(
                                work.done.toFloat() / work.of.coerceAtLeast(1),
                                contentDescription = stringResource(R.string.school_tests_did_it, work.done, work.of),
                            )
                        },
                        onClick = {
                            when {
                                paper -> navigator.open(PilePage(work.id, work.title))
                                cards -> navigator.open(RoomPage(page.classId, page.name, work.classSubjectId, work.id))
                                work.kind == AssignmentKind.TEST -> web("tests/${work.id}")
                                else -> web("given/${work.id}")
                            }
                        },
                    )
                }
            }
        }
    }
}
