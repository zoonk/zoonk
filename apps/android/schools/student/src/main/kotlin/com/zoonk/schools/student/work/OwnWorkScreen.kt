package com.zoonk.schools.student.work

import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeHandInOutput
import com.zoonk.schools.api.models.SeeHandInOutput.State
import com.zoonk.schools.api.models.SeeOwnReplyOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.OwnWork
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.OwnWorkPage
import com.zoonk.schools.navigation.PracticePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.student.study.ToToday
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.ThingHead
import com.zoonk.schools.ui.cursorHere
import com.zoonk.schools.ui.showNearDay
import com.zoonk.schools.ui.showPastDay
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

private const val MAX_TEXT = 20_000

/** Something to hand in, or what a teacher wrote about what they did. */
@Composable
internal fun OwnWorkScreen(
    page: OwnWorkPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val context = LocalContext.current
    val work = app.ownWork.work(page.assignmentId)
    val state by work.collectShown()
    val model =
        viewModel { HandInViewModel(HandInViewModel.recorderFor(context), page.assignmentId, app.ownWork, app.drafts, app.sessions) }
    val read = state.value
    VisitOf(model.visit)
    ActOn(model.trouble) { app.snackbars.show(it.words) }
    LaunchedEffect(read) { (read as? OwnWork.ToHandIn)?.let { model.take(it.task) } }
    LifecycleStartEffect(model) { onStopOrDispose { model.pause() } }

    ReadPage(
        page.title,
        work,
        navigator = navigator,
        heading = { shown ->
            val task = (shown as? OwnWork.ToHandIn)?.task
            ThingHead(
                page.title,
                line = task?.dueOn?.let { showDue(it.toJavaLocalDate(), task.today.toJavaLocalDate()) },
                art = { size ->
                    when (shown) {
                        is OwnWork.ToHandIn -> {
                            if (shown.task.readFor != null) {
                                KindPicture(PictureKind.Writing, size)
                            } else {
                                SubjectPicture(shown.task.subjectKey, size, shown.task.languages)
                            }
                        }

                        is OwnWork.Replied -> {
                            val lesson = shown.reply.kind == SeeOwnReplyOutput.Kind.LESSON
                            KindPicture(if (lesson) PictureKind.Lesson else PictureKind.Practice, size, picture = shown.reply.picture)
                        }
                    }
                },
            )
        },
        bottomBar = { shown ->
            when (shown) {
                is OwnWork.ToHandIn -> handInBar(model) { navigator.back() }
                is OwnWork.Replied -> replyBar(shown.reply, page.assignmentId, navigator)
            }
        },
    ) { shown ->
        when (shown) {
            is OwnWork.ToHandIn -> model.task?.let { HandIn(it, model, app) }
            is OwnWork.Replied -> TeacherReply(shown.reply)
        }
    }
}

private fun handInBar(
    model: HandInViewModel,
    onLeave: () -> Unit,
): (@Composable ColumnScope.() -> Unit)? =
    when {
        model.readingReply -> {
            {
                TaskActions { main ->
                    Button(onClick = model::tryAgain, modifier = main) { Text(stringResource(R.string.school_today_try_again)) }
                }
            }
        }

        model.isOpen -> {
            {
                TaskActions { main ->
                    Button(onClick = model::handIn, modifier = main, enabled = model.mayHandIn, busy = model.isSending) {
                        Text(stringResource(R.string.school_work_hand_in))
                    }
                }
            }
        }

        model.task?.state == State.HANDED_IN && model.task?.workId != null -> {
            {
                TaskActions { main ->
                    OutlinedButton(
                        onClick = model::takeBack,
                        busy = model.isSending,
                    ) { Text(stringResource(R.string.school_work_change_it)) }
                    ToToday(onLeave, main)
                }
            }
        }

        else -> {
            null
        }
    }

private fun replyBar(
    reply: SeeOwnReplyOutput,
    assignmentId: String,
    navigator: SchoolNavigator,
): (@Composable ColumnScope.() -> Unit)? {
    if (reply.isDone) return null
    val again = if (reply.kind == SeeOwnReplyOutput.Kind.LESSON) LessonPage(assignmentId) else PracticePage(assignmentId)
    return {
        TaskActions { main ->
            Button(onClick = { navigator.open(again) }, modifier = main) { Text(stringResource(R.string.school_today_try_again)) }
        }
    }
}

/** What was asked, what they've put in, and the teacher's words when they come. */
@Composable
private fun HandIn(
    task: SeeHandInOutput,
    model: HandInViewModel,
    app: SchoolsContainer,
) {
    val isOpen = model.isOpen
    val reply = task.reply
    val marked = reply?.takeIf { task.state != State.HANDED_IN && it.points.isNotEmpty() }

    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (reply != null && task.state != State.HANDED_IN) {
            if (reply.words.isNotEmpty()) TeacherWords(reply.words, reply.from)
        }
        if (marked != null) {
            // While they change it in the box, it's here only for the passages marked in it.
            TextReply(marked, task.prompt, task.text, showText = !isOpen || marked.points.any { it.span != null })
        } else if (task.prompt.isNotEmpty() && task.prompt.withoutEnd() != task.title.withoutEnd()) {
            Text(task.prompt, style = MaterialTheme.typography.bodyLarge)
        }
        if (task.texts.isNotEmpty()) TextsFirst(task.texts, startsOpen = isOpen && task.text.isEmpty())
        if (isOpen) task.readFor?.takeIf { it.isNotEmpty() }?.let { ReadFor(it) }
        var writing by rememberSaveable { mutableStateOf(false) }
        val takesText = SeeHandInOutput.Accepts.TEXT in task.accepts && (marked == null || isOpen)
        val offerWrite = isOpen && takesText && task.accepts.size > 1 && task.readFor == null && !writing && model.text.text.isEmpty()
        if (takesText && !offerWrite) {
            if (isOpen) {
                WrittenAnswer(model)
            } else if (task.text.isNotEmpty()) {
                Text(task.text, style = MaterialTheme.typography.bodyLarge)
            }
        }
        WorkFiles(task, model, app, if (offerWrite) ({ writing = true }) else null)
        if (isOpen) PageNote(model)
        if (task.state == State.HANDED_IN) WithTeacher()
    }
}

@Composable
internal fun showDue(
    day: LocalDate,
    today: LocalDate,
): String =
    if (day < today) {
        stringResource(R.string.school_class_due, showPastDay(day, today, currentLocale()))
    } else {
        stringResource(R.string.school_class_by, showNearDay(day, today))
    }

private fun String.withoutEnd(): String = trim().trimEnd('.', '!', ':', ';', ',', '…')

@Composable
private fun WithTeacher() {
    Row(
        Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        DoneMark()
        Text(stringResource(R.string.school_work_with_teacher), style = MaterialTheme.typography.titleMedium)
    }
}

@Composable
private fun WrittenAnswer(model: HandInViewModel) {
    val context = LocalContext.current
    val label = stringResource(ZoonkR.string.questions_your_answer)
    val watchPaste =
        remember(model) {
            InputTransformation {
                repeat(changes.changeCount) { index ->
                    val range = changes.getRange(index)
                    if (range.length < LONG_PASTE) return@repeat
                    // Dictation and corrections put in long pieces too. Only what's on the clipboard was pasted.
                    val words = asCharSequence().substring(range.min, range.max)
                    if (context.hasOnClipboard(words)) model.pasted(words, before = originalText.toString())
                }
            }
        }
    OutlinedTextField(
        model.text,
        // "Try again" is pressed over the teacher's words, and the box is under them.
        Modifier
            .fillMaxWidth()
            .then(if (model.isAgain) Modifier.cursorHere() else Modifier)
            .semantics { contentDescription = label },
        placeholder = { Text(stringResource(R.string.school_work_write_here)) },
        maxLength = MAX_TEXT,
        inputTransformation = watchPaste,
        lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 7),
    )
}

private fun Context.hasOnClipboard(words: String): Boolean {
    val clip = getSystemService(ClipboardManager::class.java).primaryClip ?: return false
    return (0 until clip.itemCount).any { clip.getItemAt(it).coerceToText(this).contains(words) }
}

/** While a photo of a page becomes words, and after: they're the student's to put right. */
@Composable
private fun PageNote(model: HandInViewModel) {
    val words =
        when {
            model.reading > 0 -> R.string.school_work_reading_page
            model.isEnough -> R.string.school_work_type_page
            model.wasRead -> R.string.school_work_check_page
            else -> return
        }
    Text(
        stringResource(words),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        style = MaterialTheme.typography.titleSmall,
    )
}
