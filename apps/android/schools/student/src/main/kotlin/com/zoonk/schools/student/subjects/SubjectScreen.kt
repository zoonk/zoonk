package com.zoonk.schools.student.subjects

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.OpenMySubjectOutput
import com.zoonk.schools.api.models.StudentDay
import com.zoonk.schools.api.models.SubjectLesson
import com.zoonk.schools.api.models.SubjectTopic
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.HandedInPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.navigation.TopicPage
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.today.DayNow
import com.zoonk.schools.student.today.dayNow
import com.zoonk.schools.student.work.ItemDoor
import com.zoonk.schools.student.work.rememberItemOpener
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.FirstCards
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SubjectPicture
import kotlinx.coroutines.launch
import java.util.UUID
import com.zoonk.android.R as ZoonkR

@Composable
internal fun SubjectScreen(
    page: SubjectPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    ReadPage(
        page.name,
        remember(page.classSubjectId) { app.students.subject(page.classSubjectId) },
        navigator = navigator,
    ) { subject ->
        val (earlier, near) = subject.topics.partition { it.place == SubjectTopic.Place.EARLIER }
        val begun = subject.work.isNotEmpty() || subject.topics.any { it.place != SubjectTopic.Place.AHEAD }
        subject.finishedCourseId?.let { courseId ->
            Doors { OwnCertificate(page.classSubjectId, courseId, app, navigator) }
        }
        DayNow(
            subject.day.practiceFirst(),
            subject.languages,
            subject.today.dayNow(),
            app,
            navigator,
            hasBegun = begun,
        ) {
            near.forEach { TopicDoor(it, subject, navigator) }
            if (subject.work.isNotEmpty()) {
                Door(stringResource(R.string.school_subject_your_work), PictureKind.TheirWork) {
                    navigator.open(HandedInPage(page.classSubjectId))
                }
            }
        }
        if (earlier.isNotEmpty()) {
            SectionHeader(stringResource(R.string.school_subject_earlier))
            Doors { FirstCards(earlier) { TopicDoor(it, subject, navigator) } }
        }
    }
}

private fun StudentDay.practiceFirst(): StudentDay {
    val work = top ?: return this
    if (speaking.isEmpty()) return this
    return if (work.kind == AssignmentKind.TEST) {
        copy(top = null, tests = listOf(work) + tests)
    } else {
        copy(top = null, due = listOf(work) + due)
    }
}

@Composable
private fun TopicDoor(
    topic: SubjectTopic,
    subject: OpenMySubjectOutput,
    navigator: SchoolNavigator,
) {
    if (topic.place == SubjectTopic.Place.AHEAD) {
        Ahead(topic.title, topic.picture, subject)
        return
    }
    val count = topic.lessons.size
    Door(
        topic.title,
        art = { subject.Art(topic.picture, it) },
        done = topic.done == count.toLong(),
        mark = {
            if (topic.done > 0) {
                ProgressMark(
                    topic.done.toFloat() / count.coerceAtLeast(1),
                    contentDescription = pluralStringResource(R.plurals.school_subject_progress, topic.done.toInt(), topic.done, count),
                )
            }
        },
    ) { navigator.open(TopicPage(subject.subject.id, topic.id, topic.title)) }
}

@Composable
private fun OpenMySubjectOutput.Art(
    picture: LessonIcon?,
    size: Dp,
) {
    if (picture == null && subject.language != null) {
        KindPicture(PictureKind.Talk, size)
    } else {
        SubjectPicture(subject.key, size, languages, picture)
    }
}

@Composable
private fun Ahead(
    title: String,
    picture: LessonIcon?,
    subject: OpenMySubjectOutput,
) {
    val ahead = stringResource(R.string.school_study_not_there_yet)
    Column(
        Modifier.padding(horizontal = 10.dp, vertical = 20.dp).semantics(mergeDescendants = true) { stateDescription = ahead },
        Arrangement.spacedBy(20.dp),
        Alignment.CenterHorizontally,
    ) {
        subject.Art(picture, 72.dp)
        WholeWordsText(
            title,
            MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
    }
}

@Composable
internal fun TopicScreen(
    page: TopicPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    ReadPage(
        page.title,
        remember(page.classSubjectId) { app.students.subject(page.classSubjectId) },
        navigator = navigator,
    ) { subject ->
        val topic = subject.topics.find { it.id == page.topicId && it.place != SubjectTopic.Place.AHEAD }
        if (topic == null || topic.lessons.isEmpty()) {
            Text(stringResource(R.string.school_nothing_yet))
        } else {
            Doors {
                topic.lessons.forEach { lesson ->
                    val item = lesson.item
                    if (item == null) {
                        Ahead(lesson.title, lesson.picture, subject)
                    } else {
                        ItemDoor(
                            item.copy(title = lesson.title, picture = lesson.picture ?: item.picture),
                            subject.languages,
                            opener,
                            line = if (lesson.state == SubjectLesson.State.NEXT) stringResource(R.string.school_study_next) else null,
                            done = lesson.state == SubjectLesson.State.DONE,
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun HandedInScreen(
    page: HandedInPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val opener = rememberItemOpener(app, navigator)
    ReadPage(
        stringResource(R.string.school_subject_your_work),
        remember(page.classSubjectId) { app.students.subject(page.classSubjectId) },
        navigator = navigator,
    ) { subject ->
        if (subject.work.isEmpty()) Text(stringResource(R.string.school_nothing_yet))
        Doors {
            FirstCards(subject.work) { item ->
                ItemDoor(
                    item,
                    subject.languages,
                    opener,
                    line = if (item.isAgain) stringResource(R.string.school_today_try_again) else null,
                    done = !item.isAgain,
                )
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
private fun OwnCertificate(
    classSubjectId: String,
    courseId: UUID,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { OwnCertificateViewModel(app.students) }
    VisitOf(model.visit)
    ActOn(model.taken) { navigator.open(CertificatePage(it)) }
    ActOn(model.failed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    Door(stringResource(R.string.school_certificate_yours), PictureKind.ReportCard) { model.open(classSubjectId, courseId) }
}
