package com.zoonk.android.feature.onboarding.setup

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.READING_RUN
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.feature.wait.SetupStrip
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.TryLessonRow
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.WaitLessons
import com.zoonk.android.feature.wait.WaitNotice
import com.zoonk.android.feature.wait.WaitStop
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.barNoteTextAlign
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.PathGoal

/** What the setup's waits stand on: the goal, its lesson 1 and the lessons to try meanwhile. */
internal data class SetupWaitContext(
    val goalId: String? = null,
    val goalKind: PathGoal.Kind = PathGoal.Kind.LEARN,
    val firstLesson: GenerationFirstLesson? = null,
    val onStartLesson: ((String) -> Unit)? = null,
    val lessons: TryLessons? = null,
    /** Lesson 1's own stop: its run's, or its reads' lost connection, whose Reconnect only reads again. */
    val lessonStop: WaitStop? = null,
)

internal val LocalSetupWait = compositionLocalOf { SetupWaitContext() }
internal val LocalWaitBeside = compositionLocalOf { false }

internal fun waitNote(
    @StringRes message: Int?,
): (@Composable () -> Unit)? =
    message?.let {
        {
            Text(
                text = stringResource(it),
                modifier = Modifier.fillMaxWidth(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = barNoteTextAlign(),
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }

/**
 * Says what arrived, once, without moving focus, over [content]: the announcement takes no place of its own, which in a
 * spaced column would push what follows down by a gap.
 */
@Composable
internal fun Announced(
    words: String?,
    content: @Composable () -> Unit,
) {
    Box {
        content()
        ActivityAnnouncement(words.orEmpty())
    }
}

/**
 * Main's `QuestionWait`: lesson 1 behind a question. [answersFirst] is the learner's choice to go on with the questions,
 * so Start waits on the strip; on the Tailor path ([tailor]) answering is the main action.
 */
internal data class QuestionWait(
    val wait: SetupWait,
    val goalKind: PathGoal.Kind,
    val run: GenerationRun,
    val answersFirst: Boolean,
    val tailor: Boolean,
    val offersLessons: Boolean,
    val onAnswerFirst: () -> Unit,
    val onTry: () -> Unit,
    val onStartLesson: (String) -> Unit,
) {
    val startLessonId: String? get() = (wait as? SetupWait.LessonReady)?.lesson?.id?.takeUnless { answersFirst }
}

internal val LocalQuestionWait = compositionLocalOf<QuestionWait?> { null }

/** Over a question: the strip, with "Try a lesson" in its panel until lesson 1 is ready on a new question. */
@Composable
internal fun QuestionWaitStrip() {
    val value = LocalQuestionWait.current ?: return
    val ready = value.wait is SetupWait.LessonReady
    // The row keeps its place when lesson 1 becomes ready, so the question under it never moves.
    val openedReady = remember { ready }
    Announced(stringResource(R.string.wait_lesson_one_ready).takeIf { ready && !openedReady }) {
        SetupStrip(value.wait, value.goalKind, value.run, arrives = !openedReady, onStartLesson = value.onStartLesson) {
            if (value.offersLessons && !openedReady) TryLessonRow(value.onTry)
        }
    }
}

/**
 * A question's bar: its own actions, or once lesson 1 is ready "Answer first" beside "Start lesson 1", a control of its
 * own so a press already on its way can't start it.
 */
@Composable
internal fun QuestionWaitActions(content: @Composable () -> Unit) {
    val value = LocalQuestionWait.current
    val lessonId = value?.startLessonId
    val guard = rememberPressGuard(lessonId ?: "question", arrives = lessonId != null)
    Box(Modifier.pressGuard(guard)) {
        if (value == null || lessonId == null) {
            content()
            return@Box
        }
        val start = guard.guarded { value.onStartLesson(lessonId) }
        TaskActions { main ->
            if (value.tailor) {
                OutlinedButton(onClick = start) { Text(stringResource(R.string.onboarding_start_lesson_one)) }
                Button(onClick = value.onAnswerFirst, modifier = main) { Text(stringResource(R.string.wait_answer_first)) }
            } else {
                OutlinedButton(onClick = value.onAnswerFirst) { Text(stringResource(R.string.wait_answer_first)) }
                Button(onClick = start, modifier = main) { Text(stringResource(R.string.onboarding_start_lesson_one)) }
            }
        }
    }
}

/** The lessons to try in a question's place; Back returns to the question with its answer still there. */
@Composable
internal fun ColumnScope.QuestionWaitLessons(
    subject: String,
    value: QuestionWait,
    lessons: TryLessons,
) {
    val opened = rememberSaveable { value.wait.key }
    val wait = value.wait
    SetupContent {
        WaitLessons(
            strip = { SetupStrip(wait, value.goalKind, value.run, arrives = wait.key != opened, onStartLesson = value.onStartLesson) },
            subject = subject,
            lessons = lessons,
        ) {}
        if (wait is SetupWait.LessonReady) {
            val guard = rememberPressGuard(wait.key, arrives = true)
            PageActions {
                Button(
                    onClick = guard.guarded { value.onStartLesson(wait.lesson.id) },
                    modifier = Modifier.fillMaxWidth().pressGuard(guard),
                ) { Text(stringResource(R.string.onboarding_start_lesson_one)) }
            }
        }
    }
}

/**
 * Main's `PlanWait`, the setup's last screen until the plan shows: nothing moves on by itself. With lessons to try,
 * the strip over them; without, the wait's own progress. Lesson 1 ready as this opens is all there is to show.
 */
@Composable
internal fun ColumnScope.PlanWait(
    wait: SetupWait,
    run: GenerationRun,
    notice: WaitNotice?,
    subject: String,
    onSeePlan: () -> Unit,
    onRetry: (() -> Unit)?,
) {
    val context = LocalSetupWait.current
    val opened = rememberSaveable { wait.key }
    val ready = wait is SetupWait.LessonReady || wait == SetupWait.PlanReady
    val guard = rememberPressGuard(wait.key, arrives = true)
    val reading = notice?.takeIf { wait.readingNotice }
    if (!ready) TrackVisibleWait(if (reading != null) "examNotice" else "planWait", "curriculum", context.goalId)
    val strip = @Composable {
        SetupStrip(
            wait,
            context.goalKind,
            run,
            arrives = wait.key != opened,
            notice = notice,
            onStartLesson = context.onStartLesson,
        )
    }
    val arrived =
        when {
            wait.key == opened -> null
            wait is SetupWait.LessonReady -> stringResource(R.string.wait_lesson_one_ready)
            wait == SetupWait.PlanReady -> stringResource(R.string.wait_plan_ready)
            else -> null
        }
    SetupContent {
        val own: @Composable ColumnScope.() -> Unit = { OwnProgress(wait, run, reading, subject, strip, onRetry) }
        if (opened == "lessonReady") own() else WaitLessons(strip, subject, context.lessons, own)
        if (ready) {
            PageActions {
                val lesson = (wait as? SetupWait.LessonReady)?.lesson
                Announced(arrived) {
                    Button(
                        onClick =
                            guard.guarded {
                                if (lesson != null) context.onStartLesson?.invoke(lesson.id) else onSeePlan()
                            },
                        modifier = Modifier.fillMaxWidth().pressGuard(guard),
                    ) {
                        Text(stringResource(if (lesson != null) R.string.onboarding_start_lesson_one else R.string.onboarding_see_plan))
                    }
                }
            }
        }
    }
}

/** The wait's own progress where no lesson can be played meanwhile: its title and every step of the build. */
@Composable
private fun ColumnScope.OwnProgress(
    wait: SetupWait,
    run: GenerationRun,
    notice: WaitNotice?,
    subject: String,
    strip: @Composable () -> Unit,
    onRetry: (() -> Unit)?,
) {
    val readingTitle =
        stringResource(
            if (notice?.lastEdition == true) R.string.onboarding_reveal_reading_last_title else R.string.onboarding_reveal_reading_title,
        )
    val title =
        when (wait) {
            is SetupWait.Lesson -> if (notice != null) readingTitle else stringResource(R.string.wait_getting_lesson_one_ready)
            is SetupWait.LessonReady -> stringResource(R.string.wait_lesson_one_ready)
            is SetupWait.Plan -> if (notice != null) readingTitle else stringResource(R.string.onboarding_reveal_building_title)
            SetupWait.PlanReady -> stringResource(R.string.wait_plan_ready)
            is SetupWait.Stopped -> stringResource(R.string.onboarding_plan_stopped)
        }
    androidx.compose.foundation.layout.Column {
        Eyebrow(subject)
        OnboardingHeading(title)
    }
    when {
        wait !is SetupWait.Lesson && wait !is SetupWait.Plan -> {
            if (wait != SetupWait.PlanReady) strip()
        }

        notice != null -> {
            val kind = if (notice.document == ExamDocument.GUIDE) GenerationKind.GuideReading else GenerationKind.NoticeReading
            GenerationWait(kind, READING_RUN, onRetry = null)
        }

        else -> {
            GenerationWait(GenerationKind.Curriculum, run, onRetry)
        }
    }
}
