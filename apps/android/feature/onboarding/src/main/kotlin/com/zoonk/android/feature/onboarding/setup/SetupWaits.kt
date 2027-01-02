package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.ColumnScope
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
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.feature.guide.GuideMark
import com.zoonk.android.feature.guide.GuideStep
import com.zoonk.android.feature.guide.GuideSteps
import com.zoonk.android.feature.howitworks.HowItWorks
import com.zoonk.android.feature.howitworks.HowItWorksActions
import com.zoonk.android.feature.howitworks.Story
import com.zoonk.android.feature.howitworks.StoryFacts
import com.zoonk.android.feature.howitworks.StoryWait
import com.zoonk.android.feature.onboarding.guide.LessonWriting
import com.zoonk.android.feature.onboarding.guide.guideSteps
import com.zoonk.android.feature.session.LessonLimitAction
import com.zoonk.android.feature.session.heldLessonLine
import com.zoonk.android.feature.wait.Announced
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.PressGuard
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.StoppedStrip
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.feature.wait.WaitNotice
import com.zoonk.android.feature.wait.WaitStop
import com.zoonk.android.feature.wait.lessonOneSeconds
import com.zoonk.android.feature.wait.noticeTitle
import com.zoonk.android.feature.wait.playsReady
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberEstimateShare
import com.zoonk.android.feature.wait.rememberMinutesLeft
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.feature.wait.seconds
import com.zoonk.android.feature.wait.startedAt
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.rememberGenerationProgress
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
    /** What holds lesson 1, so no wait ends in it. */
    val lessonLimit: Limit.Reached? = null,
    /** The goal's way to its plan, which the wait shows with the step it's on. */
    val guide: OnboardingGuide? = null,
    /** What the story of how a plan works says of this goal; null where it isn't told. */
    val story: StoryFacts? = null,
)

internal val LocalSetupWait = compositionLocalOf { SetupWaitContext() }
internal val LocalWaitBeside = compositionLocalOf { false }

/**
 * Main's `PlanWait`, the setup's last screen until the plan shows (11, 13). A wait for lesson 1 tells how the plan works
 * ([HowItWorks]) until the learner skips it, and what they wait for takes its main button once it's ready. Nothing moves
 * on by itself.
 */
@Composable
internal fun ColumnScope.PlanWait(
    wait: SetupWait,
    run: GenerationRun,
    notice: WaitNotice?,
    subject: String,
    story: Story,
    onSeePlan: () -> Unit,
    navigate: (AppRoute) -> Unit,
) {
    val context = LocalSetupWait.current
    val opened = rememberSaveable { wait.key }
    val ready = wait is SetupWait.LessonReady || wait == SetupWait.PlanReady
    val guard = rememberPressGuard(wait.key, arrives = true)
    val reading = notice?.takeIf { wait.readingNotice }
    if (!ready && wait !is SetupWait.Held) TrackVisibleWait(if (reading != null) "examNotice" else "planWait", "curriculum", context.goalId)
    val arrived =
        when {
            wait.key == opened -> null
            wait is SetupWait.LessonReady -> stringResource(R.string.wait_lesson_one_ready)
            wait == SetupWait.PlanReady -> stringResource(R.string.wait_plan_ready)
            else -> null
        }
    val guide = requireNotNull(context.guide)
    val writing = waitWriting(wait, context.goalKind, guide.lesson.preparationMinutes, run, reading)
    val steps = guideSteps(guide.shownFor(wait), writing)
    val now = steps.find { it.mark == GuideMark.Current }
    val facts = context.story.takeIf { now != null }

    // It opens by itself only over a lesson being written: one that's ready is the better way to see.
    val tells = story.isOpen || (story.isNew && opened == LESSON_WAIT)

    if (now != null && facts != null && tells) {
        SetupContent {
            Announced(arrived) {
                HowItWorks(
                    story,
                    facts,
                    StoryWait(now.icon, now.title, ready, share = now.progress ?: 0f, minutesLeft = writing?.minutesLeft),
                )
            }
            PageActions {
                HowItWorksActions(story, guard, open = if (ready) ({ OpenReady(wait, guard, onSeePlan, it) }) else null)
            }
        }
        return
    }
    StepsWait(wait, guide, steps, subject, arrived, guard, onSeePlan, navigate, onHowItWorks = facts?.let { story::open })
}

@Composable
private fun OpenReady(
    wait: SetupWait,
    guard: PressGuard,
    onSeePlan: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val start = LocalSetupWait.current.onStartLesson
    val lesson = (wait as? SetupWait.LessonReady)?.lesson
    Button(
        onClick = guard.guarded { if (lesson != null) start?.invoke(lesson.id) else onSeePlan() },
        modifier = modifier.pressGuard(guard),
    ) {
        Text(stringResource(if (lesson != null) R.string.onboarding_start_lesson_one else R.string.onboarding_see_plan))
    }
}

/**
 * The goal's name, the buddy's line and the way to the plan with the step it's on, lesson 1's ringed as it's written. Its
 * one action is "Play a lesson now" while lesson 1 is written, "Start lesson 1" once it's ready, "See plan" once the plan
 * is, with [onHowItWorks] quiet over it. No wait ends in a lesson 1 that a limit holds, so the bar has the way on.
 */
@Composable
private fun ColumnScope.StepsWait(
    wait: SetupWait,
    guide: OnboardingGuide,
    steps: List<GuideStep>,
    subject: String,
    arrived: String?,
    guard: PressGuard,
    onSeePlan: () -> Unit,
    navigate: (AppRoute) -> Unit,
    onHowItWorks: (() -> Unit)?,
) {
    val context = LocalSetupWait.current
    SetupContent {
        Announced(arrived) {
            StepHeading(
                subject,
                why =
                    when (wait) {
                        is SetupWait.Held -> heldLessonLine(wait.limit)
                        is SetupWait.LessonReady -> stringResource(R.string.onboarding_guide_why_ready)
                        is SetupWait.Plan -> stringResource(R.string.onboarding_guide_why_plan)
                        SetupWait.PlanReady -> stringResource(R.string.onboarding_lesson_one_why_plan)
                        is SetupWait.Lesson -> stringResource(R.string.onboarding_guide_why_wait)
                        is SetupWait.Stopped -> null
                    },
            )
        }
        GuideSteps(steps)
        (wait as? SetupWait.Stopped)?.let { StoppedStrip(it.failure, it.retry) }
        PageActions {
            TaskActions { main ->
                onHowItWorks?.let { open ->
                    QuietAction(onClick = guard.guarded(open), modifier = Modifier.pressGuard(guard)) {
                        Text(stringResource(R.string.how_it_works_open))
                    }
                }
                when {
                    wait is SetupWait.LessonReady || wait == SetupWait.PlanReady -> {
                        OpenReady(wait, guard, onSeePlan, main)
                    }

                    wait is SetupWait.Held -> {
                        val lessons = context.lessons?.takeIf { it.playsReady(guide.lesson.hold) }
                        LessonLimitAction(wait.limit, main, navigate, other = lessons?.let { { PlayLessonNow(it, quiet = true) } })
                    }

                    context.lessons != null -> {
                        PlayLessonNow(context.lessons, main)
                    }
                }
            }
        }
    }
}

private val LESSON_WAIT = SetupWait.Lesson(SetupWait.LessonPhase.Writing).key

/** The guide as the wait shows it: the run reports lesson 1 and the plan before the goal's read says so. */
private fun OnboardingGuide.shownFor(wait: SetupWait): OnboardingGuide {
    // The questions are behind the learner here, answered or put off.
    val steps =
        steps.map {
            if (it.key == OnboardingGuideStepsInner.Key.PERSONALIZE && it.state == OnboardingGuideStepsInner.State.CURRENT) {
                it.copy(state = OnboardingGuideStepsInner.State.DONE)
            } else {
                it
            }
        }

    fun state(
        key: OnboardingGuideStepsInner.Key,
        to: OnboardingGuideStepsInner.State,
    ) = steps.map { if (it.key == key) it.copy(state = to) else it }
    return when (wait) {
        is SetupWait.Held -> {
            // The buddy says what holds it and the bar has the way on, so its step is only the lesson.
            copy(
                steps = state(OnboardingGuideStepsInner.Key.LESSON, OnboardingGuideStepsInner.State.TODO),
                lesson =
                    lesson.copy(
                        hold = null,
                        state = OnboardingGuideLesson.State.STOPPED,
                        title = wait.lesson?.title ?: lesson.title,
                    ),
            )
        }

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
    preparationMinutes: Long?,
    run: GenerationRun,
    reading: WaitNotice?,
): LessonWriting? {
    val title = reading?.let { noticeTitle(it) }
    return when (wait) {
        is SetupWait.Lesson -> {
            val seconds = lessonOneSeconds(kind, preparationMinutes)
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
