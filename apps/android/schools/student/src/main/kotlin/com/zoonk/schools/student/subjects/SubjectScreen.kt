package com.zoonk.schools.student.subjects

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.recode
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.schools.R
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.OpenMySubjectOutputOthersInner
import com.zoonk.schools.api.models.OpenMySubjectOutputUnitsInnerLessonsInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.student.language.LanguageCover
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.work.ItemDoor
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SubjectPicture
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
        navigator = navigator,
    ) { subject ->
        subject.finishedCourseId?.let { OwnCertificate(page.classSubjectId, it, app, navigator) }
        subject.speakingCourseId?.let { LanguageCover(page.classSubjectId, it.toString(), app, navigator) }
        subject.units.forEach { unit ->
            if (unit.lessons.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    SectionHeader(unit.title)
                    Doors {
                        unit.lessons.forEach { lesson ->
                            val item = lesson.item
                            if (item == null) {
                                val ahead = stringResource(R.string.school_study_not_there_yet)
                                Column(
                                    Modifier.padding(12.dp).semantics(mergeDescendants = true) {
                                        stateDescription = ahead
                                    },
                                    Arrangement.spacedBy(12.dp),
                                    Alignment.CenterHorizontally,
                                ) {
                                    SubjectPicture(subject.subject.key, 56.dp, subject.languages, lesson.picture)
                                    Text(
                                        lesson.title,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        textAlign = TextAlign.Center,
                                        style = MaterialTheme.typography.titleSmall,
                                    )
                                }
                            } else {
                                ItemDoor(
                                    item.copy(title = lesson.title, picture = lesson.picture ?: item.picture),
                                    subject.languages,
                                    opener,
                                    line =
                                        if (lesson.state ==
                                            OpenMySubjectOutputUnitsInnerLessonsInner.State.NEXT
                                        ) {
                                            stringResource(R.string.school_study_next)
                                        } else {
                                            null
                                        },
                                    done = lesson.state == OpenMySubjectOutputUnitsInnerLessonsInner.State.DONE,
                                )
                            }
                        }
                    }
                }
            }
        }
        if (subject.others.isNotEmpty()) {
            SectionHeader(stringResource(R.string.school_subject_from_teacher))
            Doors {
                subject.others.forEach { other ->
                    val item = remember(other) { other.recode<OpenMySubjectOutputOthersInner, DayItem>() }
                    ItemDoor(
                        item,
                        subject.languages,
                        opener,
                        line = if (other.isAgain) stringResource(R.string.school_today_try_again) else null,
                        done = other.isDone && !other.isAgain,
                    )
                }
            }
        }
    }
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
    Doors {
        Door(stringResource(R.string.school_certificate_yours), PictureKind.ReportCard) { model.open(classSubjectId, courseId) }
    }
}
