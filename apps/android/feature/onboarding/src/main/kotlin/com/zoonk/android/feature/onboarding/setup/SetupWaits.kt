package com.zoonk.android.feature.onboarding.setup

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.READING_RUN
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.feature.guide.GuideSteps
import com.zoonk.android.feature.onboarding.guide.LessonWriting
import com.zoonk.android.feature.onboarding.guide.guideSteps
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.feature.wait.Announced
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.SetupStrip
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.StoppedStrip
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.WaitNotice
import com.zoonk.android.feature.wait.WaitStop
import com.zoonk.android.feature.wait.lessonOneSeconds
import com.zoonk.android.feature.wait.noticeTitle
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberEstimateShare
import com.zoonk.android.feature.wait.rememberMinutesLeft
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.seconds
import com.zoonk.android.feature.wait.startedAt
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.android.ui.scaffold.barNoteTextAlign
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.OnboardingGuideLesson
import com.zoonk.api.models.OnboardingGuideStepsInner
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
    /** The goal's way to its plan, which the wait shows with the step it's on. */
    val guide: OnboardingGuide? = null,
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
 * Main's `PlanWait`, the setup's last screen until the plan shows (11, 13): the goal's name, the buddy's line and the way
 * to the plan with the step it's on, lesson 1's ringed as it's written. Its one action is "Play a lesson now" while lesson
 * 1 is written, "Start lesson 1" once it's ready, "See plan" once the plan is. Nothing moves on by itself.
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
    val arrived =
        when {
            wait.key == opened -> null
            wait is SetupWait.LessonReady -> stringResource(R.string.wait_lesson_one_ready)
            wait == SetupWait.PlanReady -> stringResource(R.string.wait_plan_ready)
            else -> null
        }
    val guide = context.guide
    SetupContent {
        if (guide == null) {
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
            OwnProgress(wait, run, reading, subject, arrived, strip, onRetry)
        } else {
            Announced(arrived) {
                StepHeading(
                    subject,
                    why =
                        when (wait) {
                            is SetupWait.LessonReady -> stringResource(R.string.onboarding_guide_why_ready)
                            is SetupWait.Plan -> stringResource(R.string.onboarding_guide_why_plan)
                            SetupWait.PlanReady -> stringResource(R.string.onboarding_lesson_one_why_plan)
                            is SetupWait.Lesson -> stringResource(R.string.onboarding_guide_why_wait)
                            is SetupWait.Stopped -> null
                        },
                )
            }
            GuideSteps(guideSteps(guide.shownFor(wait), waitWriting(wait, context.goalKind, run, reading)))
            (wait as? SetupWait.Stopped)?.let { StoppedStrip(it.failure, it.retry) }
        }
        PageActions {
            TaskActions { main ->
                when {
                    ready -> {
                        val lesson = (wait as? SetupWait.LessonReady)?.lesson
                        Button(
                            onClick =
                                guard.guarded {
                                    if (lesson != null) context.onStartLesson?.invoke(lesson.id) else onSeePlan()
                                },
                            modifier = main.pressGuard(guard),
                        ) {
                            Text(stringResource(if (lesson != null) R.string.onboarding_start_lesson_one else R.string.onboarding_see_plan))
                        }
                    }

                    context.lessons != null -> {
                        PlayLessonNow(context.lessons, main)
                    }
                }
            }
        }
    }
}

/** The guide as the wait shows it: the run reports lesson 1 and the plan before the goal's read says so. */
private fun OnboardingGuide.shownFor(wait: SetupWait): OnboardingGuide {
    fun state(
        key: OnboardingGuideStepsInner.Key,
        to: OnboardingGuideStepsInner.State,
    ) = steps.map { if (it.key == key) it.copy(state = to) else it }
    return when (wait) {
        is SetupWait.LessonReady -> {
            copy(
                steps = state(OnboardingGuideStepsInner.Key.LESSON, OnboardingGuideStepsInner.State.CURRENT),
                lesson = lesson.copy(state = OnboardingGuideLesson.State.READY, title = wait.lesson.title ?: lesson.title),
            )
        }

        is SetupWait.Lesson -> {
            copy(
                steps = state(OnboardingGuideStepsInner.Key.LESSON, OnboardingGuideStepsInner.State.CURRENT),
                lesson = lesson.copy(state = OnboardingGuideLesson.State.WRITING),
            )
        }

        is SetupWait.Plan, SetupWait.PlanReady -> {
            copy(
                steps =
                    steps.map {
                        when {
                            it.key == OnboardingGuideStepsInner.Key.PLAN -> it.copy(state = OnboardingGuideStepsInner.State.CURRENT)
                            it.state == OnboardingGuideStepsInner.State.CURRENT -> it.copy(state = OnboardingGuideStepsInner.State.TODO)
                            else -> it
                        }
                    },
            )
        }

        is SetupWait.Stopped -> {
            copy(
                steps =
                    steps.map {
                        if (it.state == OnboardingGuideStepsInner.State.CURRENT) {
                            it.copy(state = OnboardingGuideStepsInner.State.TODO)
                        } else {
                            it
                        }
                    },
                lesson = lesson.copy(preparationMinutes = null),
            )
        }
    }
}

/** Lesson 1's writing, or the plan's build, as its step's ring and the time left, titled by the documents' [reading]. */
@Composable
private fun waitWriting(
    wait: SetupWait,
    kind: PathGoal.Kind,
    run: GenerationRun,
    reading: WaitNotice?,
): LessonWriting? {
    val title = reading?.let { noticeTitle(it) }
    return when (wait) {
        is SetupWait.Lesson -> {
            val seconds = lessonOneSeconds(kind)
            val since = run.startedAt()
            val share = rememberEstimateShare(seconds, since)
            LessonWriting(share, rememberMinutesLeft(seconds, share, since), title)
        }

        is SetupWait.Plan -> {
            val share = rememberGenerationProgress(GenerationKind.Curriculum, run)
            LessonWriting(share, rememberMinutesLeft(GenerationKind.Curriculum.seconds(run), share, run.startedAt()), title)
        }

        else -> {
            null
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
    arrived: String?,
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
    Announced(arrived) {
        androidx.compose.foundation.layout.Column {
            Eyebrow(subject)
            OnboardingHeading(title)
        }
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
