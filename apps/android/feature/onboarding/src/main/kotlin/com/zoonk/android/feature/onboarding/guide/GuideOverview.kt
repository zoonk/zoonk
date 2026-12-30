package com.zoonk.android.feature.onboarding.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.guide.GuideMark
import com.zoonk.android.feature.guide.GuideStep
import com.zoonk.android.feature.guide.GuideSteps
import com.zoonk.android.feature.guide.personalizeLine
import com.zoonk.android.feature.onboarding.InstrumentMark
import com.zoonk.android.feature.onboarding.setup.StepHeading
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.OnboardingGuideLesson
import com.zoonk.api.models.OnboardingGuideStepsInner
import com.zoonk.api.models.PathGoal

/**
 * What the step being written shows while the wait follows it: its ring's [share], about how long is left, and the
 * exam documents' reading as its [title] while they're read.
 */
internal data class LessonWriting(
    val share: Float,
    val minutesLeft: Int?,
    val title: String? = null,
)

/** Nothing of lesson 1 is written before it can be tried: it's ready, or a limit answers the try. */
internal val OnboardingGuide.lessonReady: Boolean get() = lesson.state == OnboardingGuideLesson.State.READY || lesson.hold != null

/** Whether Personalize has anything left to ask. */
internal val OnboardingGuide.personalizes: Boolean
    get() = steps.any { it.key == OnboardingGuideStepsInner.Key.PERSONALIZE && it.state != OnboardingGuideStepsInner.State.DONE }

/** The goal's required questions are still ahead: no shortcut to lesson 1 until they're answered. */
internal val OnboardingGuide.requiredLeft: Boolean
    get() = steps.any { it.key == OnboardingGuideStepsInner.Key.GOAL && it.state != OnboardingGuideStepsInner.State.DONE }

private fun OnboardingGuideStepsInner.State.mark(): GuideMark =
    when (this) {
        OnboardingGuideStepsInner.State.DONE -> GuideMark.Done
        OnboardingGuideStepsInner.State.CURRENT -> GuideMark.Current
        OnboardingGuideStepsInner.State.LATER -> GuideMark.Later
        OnboardingGuideStepsInner.State.TODO, OnboardingGuideStepsInner.State.UNKNOWN_DEFAULT_OPEN_API -> GuideMark.Todo
    }

/** Past the usual time no number would be true, so the wait says that instead of nothing. */
@Composable
private fun timeLeft(writing: LessonWriting): String =
    writing.minutesLeft?.let { stringResource(R.string.onboarding_guide_time_left, formatDuration(it * 60L, currentLocale())) }
        ?: stringResource(R.string.explain_slow)

/**
 * The way from the goal to its plan, from the [guide]. [writing] follows what the wait is writing, lesson 1 or the plan,
 * its step then ringed as it fills.
 */
@Composable
internal fun guideSteps(
    guide: OnboardingGuide,
    writing: LessonWriting? = null,
): List<GuideStep> {
    val locale = currentLocale()
    val lesson = guide.lesson
    val preparation = lesson.preparationMinutes
    val lessonOne = stringResource(R.string.wait_lesson_one)
    val steps =
        guide.steps.mapNotNull { step ->
            val mark = step.state.mark()
            when (step.key) {
                OnboardingGuideStepsInner.Key.GOAL -> {
                    GuideStep(
                        "goal",
                        mark,
                        R.drawable.ic_target,
                        (listOf(stringResource(R.string.onboarding_guide_goal)) + guide.goalAnswers).factsLine(),
                    )
                }

                OnboardingGuideStepsInner.Key.PERSONALIZE -> {
                    if (mark == GuideMark.Later) {
                        GuideStep("personalize", mark, R.drawable.ic_tune, stringResource(R.string.onboarding_guide_questions_later))
                    } else {
                        GuideStep(
                            "personalize",
                            mark,
                            R.drawable.ic_tune,
                            stringResource(R.string.missions_step_personalize),
                            personalizeLine(guide.planQuestions, guide.testMinutes).takeIf { mark != GuideMark.Done },
                        )
                    }
                }

                OnboardingGuideStepsInner.Key.LESSON -> {
                    when {
                        mark == GuideMark.Done -> {
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, lesson.title ?: lessonOne)
                        }

                        guide.lessonReady && mark == GuideMark.Current -> {
                            val title = lesson.title
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, title ?: lessonOne, lessonOne.takeIf { title != null })
                        }

                        guide.lessonReady -> {
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, lessonOne, lesson.title)
                        }

                        writing != null && mark == GuideMark.Current -> {
                            GuideStep(
                                "lesson",
                                mark,
                                R.drawable.ic_menu_book,
                                writing.title ?: stringResource(R.string.wait_writing_lesson_one),
                                timeLeft(writing),
                                progress = writing.share,
                                moving = writing.minutesLeft == null,
                            )
                        }

                        preparation == null -> {
                            GuideStep("lesson", mark, R.drawable.ic_menu_book, lesson.title ?: lessonOne)
                        }

                        else -> {
                            GuideStep(
                                "lesson",
                                mark,
                                R.drawable.ic_schedule,
                                lessonOne,
                                stringResource(R.string.onboarding_guide_lesson_prepare, formatDuration(preparation * 60L, locale)),
                            )
                        }
                    }
                }

                OnboardingGuideStepsInner.Key.PLAN -> {
                    if (writing != null && mark == GuideMark.Current) {
                        GuideStep(
                            "plan",
                            mark,
                            R.drawable.ic_map,
                            writing.title ?: stringResource(R.string.onboarding_reveal_building_title),
                            timeLeft(writing),
                            progress = writing.share,
                            moving = writing.minutesLeft == null,
                        )
                    } else {
                        GuideStep(
                            "plan",
                            mark,
                            R.drawable.ic_map,
                            stringResource(R.string.onboarding_guide_plan),
                        )
                    }
                }

                OnboardingGuideStepsInner.Key.UNKNOWN_DEFAULT_OPEN_API -> {
                    null
                }
            }
        }
    return steps
}

/**
 * The buddy's sentence on the overview: what the answers change, in their own words for a course, a language and an exam.
 * With nothing to ask, what the wait for lesson 1 says.
 */
@Composable
internal fun guideWhy(
    guide: OnboardingGuide,
    kind: String,
    buddyName: String,
): String =
    when {
        guide.steps.none { it.key == OnboardingGuideStepsInner.Key.PERSONALIZE } -> {
            stringResource(if (guide.lessonReady) R.string.onboarding_guide_why_ready else R.string.onboarding_guide_why_wait)
        }

        kind == PathGoal.Kind.LANGUAGE.value -> {
            stringResource(R.string.onboarding_guide_why_language, buddyName)
        }

        kind == PathGoal.Kind.EXAM.value -> {
            stringResource(R.string.onboarding_guide_why_exam, buddyName)
        }

        else -> {
            stringResource(R.string.onboarding_guide_why_course, buddyName)
        }
    }

/**
 * Main's `GuideOverview`: the goal's name, the buddy's one sentence, "Your first mission" and its steps; a later goal
 * gets its steps alone. Its bar is [GuideActions].
 */
@Composable
internal fun ColumnScope.GuideOverview(
    title: String,
    guide: OnboardingGuide,
    why: String?,
    /** What the goal plays, drawn above its name. */
    instrument: InstrumentChoice? = null,
) {
    instrument?.let { InstrumentMark(it, Modifier.size(32.dp)) }
    StepHeading(title, why = why.takeIf { guide.firstGoal })
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (guide.firstGoal) {
            Text(
                stringResource(R.string.onboarding_guide_mission),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleSmall,
            )
        }
        val steps = guideSteps(guide)
        // A later goal gets only what's its own: Personalize and lesson 1.
        GuideSteps(if (guide.firstGoal) steps else steps.filter { it.key == "personalize" || it.key == "lesson" })
    }
}

/** What the overview's learner chose: the questions, or lesson 1 first. */
internal enum class GuideChoice { Personalize, LessonFirst }

/**
 * The overview's bar. Personalize is the main action. Above it, quiet, the way straight to lesson 1: "Play lesson 1" when
 * it's ready, "Wait for lesson 1" when not. With nothing to ask, lesson 1 is the one action; with required questions left,
 * Personalize asks them first and there's no way around them.
 */
@Composable
internal fun GuideActions(
    guide: OnboardingGuide,
    busy: GuideChoice?,
    enabled: Boolean,
    note: (@Composable () -> Unit)? = null,
    onChoose: (GuideChoice) -> Unit,
) {
    val ready = guide.lessonReady
    val lessonLabel = stringResource(if (ready) R.string.onboarding_guide_play_lesson_one else R.string.onboarding_guide_wait_lesson_one)
    val held = busy != null || !enabled
    OnboardingActions(note = note) {
        TaskActions { main ->
            if (guide.personalizes || guide.requiredLeft) {
                if (!guide.requiredLeft) {
                    QuietAction(
                        onClick = { onChoose(GuideChoice.LessonFirst) },
                        busy = busy == GuideChoice.LessonFirst,
                        enabled = !held,
                        focusableWhenDisabled = busy != null,
                        leadingIcon = if (ready) ({ ButtonIcon(R.drawable.ic_play_arrow) }) else null,
                    ) { Text(lessonLabel) }
                }
                Button(
                    onClick = { onChoose(GuideChoice.Personalize) },
                    modifier = main,
                    busy = busy == GuideChoice.Personalize,
                    enabled = !held,
                    focusableWhenDisabled = busy != null,
                ) { Text(stringResource(if (guide.requiredLeft) R.string.onboarding_continue else R.string.onboarding_guide_personalize)) }
            } else {
                Button(
                    onClick = { onChoose(GuideChoice.LessonFirst) },
                    modifier = main,
                    busy = busy == GuideChoice.LessonFirst,
                    enabled = !held,
                    focusableWhenDisabled = busy != null,
                ) { Text(lessonLabel) }
            }
        }
    }
}
