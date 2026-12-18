package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.guide.GuideMark
import com.zoonk.android.feature.guide.GuideStep
import com.zoonk.android.feature.guide.GuideSteps
import com.zoonk.android.feature.onboarding.setup.StepHeading
import com.zoonk.android.feature.story.StoryDots
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.LibraryLessonCompletionPlanReveal

/**
 * Main's lesson 1 end: "Lesson 1 done", the buddy's line and the first mission's steps, top-aligned. With the questions
 * put off, Personalize is offered once as the main action with "See plan" above it; otherwise "See plan" is the one
 * action. "See plan" counts "See your plan", so a mission it finishes plays before the plan.
 */
@Composable
internal fun LessonOneEnd(
    story: StoryEnd,
    lessonTitle: String,
    reveal: LibraryLessonCompletionPlanReveal,
    viewModel: LessonPlayerViewModel,
    exits: LessonPlayerExits,
    unsaved: @Composable RowScope.() -> Unit,
    offer: (@Composable () -> Unit)?,
) {
    ActOn(viewModel.planSeen) { routes ->
        routes.firstOrNull()?.let(exits::replace)
        routes.drop(1).forEach(exits::open)
    }
    val goalId = reveal.goalId.toString()
    val later = reveal.questionsLater
    val seePlan = { viewModel.seePlan(goalId, reveal.planReady) }
    TaskScaffold(
        onClose = story.onClose,
        title = { StoryDots(story) },
        actions = unsaved,
        note =
            if (viewModel.seePlanFailed) {
                {
                    Text(
                        stringResource(R.string.onboarding_save_failed),
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            } else {
                null
            },
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    if (later) {
                        QuietAction(onClick = seePlan, busy = viewModel.seeingPlan, enabled = !viewModel.seeingPlan) {
                            Text(stringResource(R.string.onboarding_see_plan))
                        }
                        Button(
                            onClick = { exits.replace(AppRoute.GoalSetup(goalId, tailor = true)) },
                            modifier = main,
                            enabled = !viewModel.seeingPlan,
                        ) { Text(stringResource(R.string.onboarding_guide_personalize)) }
                    } else {
                        Button(onClick = seePlan, modifier = main, busy = viewModel.seeingPlan) {
                            Text(stringResource(R.string.onboarding_see_plan))
                        }
                    }
                }
            }
        },
    ) { padding ->
        Column(
            Modifier
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .taskColumn()
                .padding(vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            StepHeading(
                stringResource(R.string.onboarding_lesson_one_done),
                why =
                    stringResource(
                        if (later) R.string.onboarding_lesson_one_why_personalize else R.string.onboarding_lesson_one_why_plan,
                    ),
            )
            GuideSteps(
                listOf(
                    GuideStep("goal", GuideMark.Done, R.drawable.ic_flag, reveal.goalTitle),
                    if (later) {
                        GuideStep(
                            "personalize",
                            GuideMark.Current,
                            R.drawable.ic_tune,
                            stringResource(R.string.onboarding_guide_personalize),
                            stringResource(R.string.onboarding_guide_optional),
                        )
                    } else {
                        GuideStep("personalize", GuideMark.Done, R.drawable.ic_tune, stringResource(R.string.onboarding_guide_personalize))
                    },
                    GuideStep("lesson", GuideMark.Done, R.drawable.ic_play_arrow, lessonTitle),
                    GuideStep(
                        "plan",
                        if (later) GuideMark.Todo else GuideMark.Current,
                        R.drawable.ic_map,
                        stringResource(R.string.onboarding_guide_plan),
                        stringResource(R.string.onboarding_guide_plan_line),
                    ),
                ),
            )
            offer?.invoke()
        }
    }
}
