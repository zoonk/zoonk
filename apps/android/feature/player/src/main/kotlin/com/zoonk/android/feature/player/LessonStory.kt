package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.feature.story.StoryDots
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.story.storyBeats
import com.zoonk.android.feature.story.storyNext
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.WaitingGoal
import com.zoonk.android.feature.wait.WaitingGoalLesson
import com.zoonk.android.feature.wait.pressGuard
import com.zoonk.android.feature.wait.rememberPressGuard
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.StepBackButton
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonCompletionPlanReveal

@Composable
internal fun LessonStory(
    lesson: PlayableLesson,
    state: LessonPlayerState,
    result: LibraryLessonCompletion,
    ending: LessonEnding,
    viewModel: LessonPlayerViewModel,
    exits: LessonPlayerExits,
    unsaved: @Composable RowScope.() -> Unit,
    waiting: WaitingGoal? = null,
) {
    val segments = state.screen().segments
    val correct = segments.count { it == TaskSegment.Right }
    val total = correct + segments.count { it == TaskSegment.Wrong || it == TaskSegment.Almost }
    val beats = remember(result) { result.storyBeats(lesson.id, correct, total) }
    val testedOut = state.completion?.testedOut == true
    val goalId = (result.studyBlock?.finishedChapter ?: result.finishedChapter)?.goalId
    val offer =
        result.placementOffer?.takeUnless { viewModel.offerDismissed }?.let { placement ->
            @Composable {
                LevelCheckOffer(placement, viewModel.dismissingOffer, viewModel.offerFailed, exits::open, viewModel::dismissOffer)
            }
        }

    if (ending.inSession) {
        val next = remember(result) { result.studyBlock?.storyNext }
        val goOn = { exits.replace(next?.route ?: AppRoute.Today) }
        Story(
            beats = beats,
            live = true,
            onClose = exits::close,
            navigate = exits::open,
            goalId = goalId,
            testedOut = testedOut,
            headerActions = unsaved,
            next = next,
            extra = offer,
            fallbackEnding =
                offer?.let { draw ->
                    @Composable { story ->
                        LessonEnd(story, lesson, ending, null, draw, exits, unsaved, mainAction = { main ->
                            Button(onClick = goOn, modifier = main) { Text(stringResource(R.string.steps_continue)) }
                        })
                    }
                },
            onDone = goOn,
        )
        return
    }

    val reveal = result.planReveal
    // A plan ready by now is the reward itself, one press away from the story's last screen: only one still being
    // built gets a screen of its own.
    val building = reveal?.takeUnless { it.planReady }
    val hasEnd = building != null || offer != null || ending.guest
    Story(
        beats = beats,
        live = true,
        onClose = exits::close,
        navigate = exits::open,
        goalId = goalId,
        testedOut = testedOut,
        headerActions = unsaved,
        ending =
            if (hasEnd) {
                { story -> LessonEnd(story, lesson, ending, reveal, offer, exits, unsaved, waiting = waiting) }
            } else {
                null
            },
        lastActions = { main ->
            if (reveal != null) SeePlanButton(reveal, exits, main) else CompletionLinks(lesson, ending, exits, main)
        },
    )
}

@Composable
private fun LessonEnd(
    story: StoryEnd,
    lesson: PlayableLesson,
    ending: LessonEnding,
    reveal: LibraryLessonCompletionPlanReveal?,
    offer: (@Composable () -> Unit)?,
    exits: LessonPlayerExits,
    unsaved: @Composable RowScope.() -> Unit,
    mainAction: (@Composable (Modifier) -> Unit)? = null,
    waiting: WaitingGoal? = null,
) {
    // Tried in a goal's wait, it ends on that goal's lesson 1, never on the other course it's from.
    val goal = waiting.takeIf { ending.guest && reveal == null && mainAction == null }
    val guestActions = ending.guest && reveal == null && mainAction == null && goal == null
    val readyLesson = (goal?.wait as? SetupWait.LessonReady)?.lesson
    val guard = rememberPressGuard(readyLesson?.id, arrives = true)
    // Main's "See plan" stands alone in its bar; system back still steps to the story's earlier screens.
    val back = story.back.takeUnless { reveal != null && mainAction == null }
    TaskScaffold(
        onClose = story.onClose,
        title = { StoryDots(story) },
        actions = unsaved,
        bottomBar = {
            TaskActionBar {
                TaskActions(back = back?.let { { StepBackButton(onClick = it) } }) { main ->
                    when {
                        mainAction != null -> {
                            mainAction(main)
                        }

                        reveal != null -> {
                            SeePlanButton(reveal, exits, main)
                        }

                        goal != null -> {
                            // Lesson 1 ready: Start opens it in this lesson's place, so Back returns to its wait.
                            Button(
                                onClick = guard.guarded { readyLesson?.let { exits.replace(AppRoute.Lesson(it.id)) } ?: exits.close() },
                                modifier = main.pressGuard(guard),
                            ) {
                                Text(stringResource(if (readyLesson != null) R.string.wait_start else R.string.steps_continue))
                            }
                        }

                        guestActions -> {
                            if (ending.tried) {
                                OutlinedButton(onClick = { exits.replace(AppRoute.StartGoal()) }) {
                                    Text(stringResource(R.string.player_learn_something_else))
                                }
                            } else {
                                OutlinedButton(onClick = { exits.replace(AppRoute.Login) }) {
                                    Text(stringResource(R.string.player_create_account_to_save))
                                }
                            }
                            Button(onClick = { exits.replace(guestPlan(lesson, ending)) }, modifier = main) {
                                Text(stringResource(R.string.player_build_my_plan))
                            }
                        }

                        else -> {
                            CompletionLinks(lesson, ending, exits, main)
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
            reveal?.takeUnless { it.planReady }?.let { PlanReveal(it) }
            offer?.invoke()
            if (goal != null) {
                WaitingGoalLesson(goal)
            } else if (reveal == null && ending.guest) {
                if (ending.fit != null) {
                    WhereItFits(ending.fit)
                } else {
                    ListRow(
                        headline = { Text(lesson.title) },
                        leading = { DoneMark() },
                        modifier = Modifier.bleed(LIST_ITEM_INSET),
                    )
                }
            }
        }
    }
}

@Composable
private fun SeePlanButton(
    reveal: LibraryLessonCompletionPlanReveal,
    exits: LessonPlayerExits,
    modifier: Modifier,
) {
    Button(onClick = { exits.replace(AppRoute.GoalSetup(reveal.goalId.toString())) }, modifier = modifier) {
        Text(stringResource(R.string.onboarding_see_plan))
    }
}

@Composable
private fun PlanReveal(reveal: LibraryLessonCompletionPlanReveal) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionLabel(stringResource(R.string.onboarding_whats_next))
        ListRow(
            headline = {
                val title = if (reveal.planReady) R.string.onboarding_your_plan_ready else R.string.onboarding_reveal_building_title
                Text(stringResource(title))
            },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading = { if (reveal.planReady) DoneMark() else MarkIcon(R.drawable.ic_map) },
            supporting = { Text(reveal.goalTitle) },
        )
    }
}

@Composable
private fun CompletionLinks(
    lesson: PlayableLesson,
    ending: LessonEnding,
    exits: LessonPlayerExits,
    modifier: Modifier = Modifier,
) {
    val next = ending.nextLessonId
    val chapter = lesson.chapterId
    if (next != null && chapter != null) {
        val (route, label) =
            if (lesson.targetLanguage != null) {
                AppRoute.LanguageUnit(chapter) to R.string.player_back_to_unit
            } else {
                AppRoute.Chapter(chapter) to R.string.player_back_to_chapter
            }
        OutlinedButton(onClick = { exits.replace(route) }) { Text(stringResource(label)) }
    }
    Button(onClick = { if (next != null) exits.replace(AppRoute.Lesson(next)) else exits.close() }, modifier = modifier) {
        Text(stringResource(if (next != null) R.string.player_next_lesson else R.string.player_action_continue))
    }
}

/** "Build my plan" starts the lesson's course as a goal, from its chapter; without a course, from its title. */
private fun guestPlan(
    lesson: PlayableLesson,
    ending: LessonEnding,
): AppRoute =
    ending.fit?.course?.let { AppRoute.CourseStart(it.id.toString(), it.startChapterId?.toString()) }
        ?: AppRoute.StartGoal(goal = lesson.title)

@Composable
internal fun OwnEndStory(
    lesson: PlayableLesson,
    state: LessonPlayerState,
    result: LibraryLessonCompletion,
    end: LessonEndSlot,
    exits: LessonPlayerExits,
) {
    val earned = remember(result) { result.storyBeats(lesson.id, 0, 0).filterNot { it is StoryBeat.Done } }

    Story(
        beats = earned,
        live = true,
        onClose = exits::close,
        navigate = exits::open,
        lastActions = { main -> Button(onClick = end.done, modifier = main) { Text(stringResource(R.string.player_done)) } },
        openingSound = SoundCue.Done,
        opening = { page ->
            TaskScaffold(
                onClose = exits::close,
                title = { if (page.after > 0) StepDots(page.after + 1, 0) },
                bottomBar = {
                    TaskActionBar {
                        TaskActions { main ->
                            Button(onClick = { page.next?.invoke(1) ?: end.done() }, modifier = main) {
                                Text(stringResource(if (page.next != null) R.string.steps_continue else R.string.player_done))
                            }
                        }
                    }
                },
            ) { padding -> Column(Modifier.fillMaxSize().padding(padding)) { end.body(state) } }
        },
    )
}
