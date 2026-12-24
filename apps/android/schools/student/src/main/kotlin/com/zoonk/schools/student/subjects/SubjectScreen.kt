package com.zoonk.schools.student.subjects

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.recode
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMySubjectOutputOthersInner
import com.zoonk.schools.api.models.OpenMySubjectOutputUnitsInnerLessonsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.work.ItemOpener
import com.zoonk.schools.student.work.ItemRow
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DaySection
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.android.R as ZoonkR

/** The course in its own order, then whatever else the teacher gave in this subject. */
@Composable
internal fun SubjectScreen(
    page: SubjectPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    ReadPage(
        page.name,
        remember(page.classSubjectId) { app.students.subject(page.classSubjectId) },
        onBack = { navigator.back() },
    ) { subject ->
        subject.finishedCourseId?.let { OwnCertificate(page.classSubjectId, it, app, navigator) }
        subject.units.forEach { unit ->
            DaySection(unit.title, unit.lessons) { LessonRow(it, opener) }
        }
        DaySection(stringResource(R.string.school_subject_from_teacher), subject.others) { OtherRow(it, opener) }
    }
}

@Composable
private fun LessonRow(
    lesson: OpenMySubjectOutputUnitsInnerLessonsInner,
    opener: ItemOpener,
) {
    val item = lesson.item
    if (item == null) {
        ListRow(
            headline = { Text(lesson.title, color = MaterialTheme.colorScheme.onSurfaceVariant) },
            leading = { StatusMark(MarkStatus.Todo, contentDescription = stringResource(R.string.school_study_not_there_yet)) },
        )
        return
    }
    ItemRow(item.copy(title = lesson.title), opener, mark = { StateMark(lesson.state) })
}

@Composable
private fun StateMark(state: OpenMySubjectOutputUnitsInnerLessonsInner.State) =
    when (state) {
        OpenMySubjectOutputUnitsInnerLessonsInner.State.DONE -> {
            Finished()
        }

        OpenMySubjectOutputUnitsInnerLessonsInner.State.NEXT -> {
            StatusMark(
                MarkStatus.Next,
                contentDescription = stringResource(R.string.school_study_next),
            )
        }

        else -> {
            StatusMark(MarkStatus.Todo)
        }
    }

@Composable
private fun Finished() = StatusMark(MarkStatus.Done, contentDescription = stringResource(R.string.school_study_finished))

@Composable
private fun OtherRow(
    other: OpenMySubjectOutputOthersInner,
    opener: ItemOpener,
) {
    val item = remember(other) { other.recode<OpenMySubjectOutputOthersInner, DayItem>() }
    ItemRow(
        item,
        opener,
        end = if (other.isAgain) stringResource(R.string.school_today_try_again) else null,
        mark = { if (other.isDone) Finished() else StatusMark(MarkStatus.Todo) },
    )
}

internal class OwnCertificateViewModel(
    private val students: StudentStore,
) : ViewModel() {
    val visit = Visit()
    val taken = visit.outcome<String>()
    val failed = visit.outcome<Unit>()

    var isOpening by mutableStateOf(false)
        private set

    fun open(
        classSubjectId: String,
        courseId: UUID,
    ) {
        if (isOpening) return
        val asked = visit.number
        isOpening = true
        viewModelScope.launch {
            when (val result = students.takeCertificate(classSubjectId, courseId)) {
                is MutationResult.Done -> taken.send(asked, result.value)
                is MutationResult.Failed -> failed.send(asked, Unit)
                MutationResult.Obsolete -> Unit
            }
            isOpening = false
        }
    }
}

/** On a finished course. It opens the one they have, and gives it when the course's end was missed. */
@Composable
private fun ColumnScope.OwnCertificate(
    classSubjectId: String,
    courseId: UUID,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { OwnCertificateViewModel(app.students) }
    VisitOf(model.visit)
    ActOn(model.taken) { navigator.open(CertificatePage(it)) }
    ActOn(model.failed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    DayRows(listOf(courseId)) {
        ListRow(
            headline = { Text(stringResource(R.string.school_certificate_yours)) },
            onClick = { model.open(classSubjectId, it) },
            busy = model.isOpening,
            leading = { MarkIcon(ZoonkR.drawable.ic_workspace_premium) },
        )
    }
}
