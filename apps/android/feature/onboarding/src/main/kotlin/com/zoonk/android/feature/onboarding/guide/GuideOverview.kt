package com.zoonk.android.feature.onboarding.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.guide.GuideMark
import com.zoonk.android.feature.guide.GuideStep
import com.zoonk.android.feature.guide.GuideSteps
import com.zoonk.android.feature.onboarding.setup.StepHeading
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.OnboardingGuideLesson
import com.zoonk.api.models.OnboardingGuideStepsInner
import com.zoonk.api.models.PathGoal

/** What lesson 1's step shows while the wait follows its writing: its ring's [share], and about how long is [left]. */
internal data class LessonWriting(
    val share: Float,
    val minutesLeft: Int?,
)

/** Lesson 1 as the guide says it: ready, written, stopped or done. */
internal val OnboardingGuide.lessonReady: Boolean get() = lesson.state == OnboardingGuideLesson.State.READY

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

/**
 * The way from the goal to its plan, from the [guide]: the first goal's four steps, a later goal's Personalize and lesson
 * 1 only. [writing] follows lesson 1's writing on the wait, its step then ringed as it fills.
 */
@Composable
internal fun guideSteps(
    guide: OnboardingGuide,
    writing: LessonWriting? = null,
): List<GuideStep> {
    val locale = currentLocale()
    val lesson = guide.lesson
    val lessonOne = stringResource(R.string.wait_lesson_one)
    val steps =
        guide.steps.mapNotNull { step ->
            val mark = step.state.mark()
            when (step.key) {
                OnboardingGuideStepsInner.Key.GOAL -> {
                    GuideStep(
                        "goal",
                        mark,
                        R.drawable.ic_flag,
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
                            stringResource(R.string.onboarding_guide_personalize),
                            personalizeLine(guide).takeIf { mark != GuideMark.Done },
                        )
                    }
                }

                OnboardingGuideStepsInner.Key.LESSON -> {
                    when {
                        mark == GuideMark.Done -> {
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, lesson.title ?: lessonOne)
                        }

                        guide.lessonReady && mark == GuideMark.Current -> {
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, lesson.title ?: lessonOne, lessonOne)
                        }

                        guide.lessonReady -> {
                            GuideStep("lesson", mark, R.drawable.ic_play_arrow, lessonOne, lesson.title)
                        }

                        writing != null && mark == GuideMark.Current -> {
                            GuideStep(
                                "lesson",
                                mark,
                                R.drawable.ic_menu_book,
                                stringResource(R.string.wait_writing_lesson_one),
                                writing.minutesLeft?.let {
                                    stringResource(R.string.onboarding_guide_time_left, formatDuration(it * 60L, locale))
                                },
                                progress = writing.share,
                                moving = writing.minutesLeft == null,
                            )
                        }

                        else -> {
                            GuideStep(
                                "lesson",
                                mark,
                                R.drawable.ic_schedule,
                                lessonOne,
                                lesson.preparationMinutes?.let {
                                    stringResource(R.string.onboarding_guide_lesson_prepare, formatDuration(it * 60L, locale))
                                },
                            )
                        }
                    }
                }

                OnboardingGuideStepsInner.Key.PLAN -> {
                    GuideStep(
                        "plan",
                        mark,
                        R.drawable.ic_map,
                        stringResource(R.string.onboarding_guide_plan),
                        stringResource(R.string.onboarding_guide_plan_line).takeIf { mark != GuideMark.Done },
                    )
                }

                OnboardingGuideStepsInner.Key.UNKNOWN_DEFAULT_OPEN_API -> {
                    null
                }
            }
        }
    // A later goal gets only what's its own: Personalize and lesson 1.
    return if (guide.firstGoal) steps else steps.filter { it.key == "personalize" || it.key == "lesson" }
}

@Composable
private fun personalizeLine(guide: OnboardingGuide): String {
    val questions = guide.planQuestions.toInt()
    val what =
        when {
            guide.testMinutes == null && questions == 0 -> null
            guide.testMinutes == null -> pluralStringResource(R.plurals.onboarding_guide_questions, questions, questions)
            questions == 0 -> stringResource(R.string.onboarding_guide_short_test)
            else -> pluralStringResource(R.plurals.onboarding_guide_questions_and_test, questions, questions)
        }
    return factsLine(what, stringResource(R.string.onboarding_guide_optional))
}

/** The buddy's sentence on the overview: what the answers change, in their own words for a course, a language and an exam. */
@Composable
internal fun guideWhy(
    kind: String,
    buddyName: String,
): String =
    stringResource(
        when (kind) {
            PathGoal.Kind.LANGUAGE.value -> R.string.onboarding_guide_why_language
            PathGoal.Kind.EXAM.value -> R.string.onboarding_guide_why_exam
            else -> R.string.onboarding_guide_why_course
        },
        buddyName,
    )

/**
 * Main's `GuideOverview`: the goal's name, the buddy's one sentence, "Your first mission" and its steps; a later goal
 * gets its steps alone. Its bar is [GuideActions].
 */
@Composable
internal fun ColumnScope.GuideOverview(
    title: String,
    guide: OnboardingGuide,
    why: String?,
) {
    StepHeading(title, why = why.takeIf { guide.firstGoal })
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (guide.firstGoal) {
            Text(
                stringResource(R.string.onboarding_guide_mission),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleSmall,
            )
        }
        GuideSteps(guideSteps(guide))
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
                ) { Text(stringResource(R.string.onboarding_guide_personalize)) }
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
