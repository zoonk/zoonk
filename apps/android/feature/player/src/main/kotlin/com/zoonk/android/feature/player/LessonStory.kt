package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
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
import com.zoonk.android.feature.story.StoryTestOut
import com.zoonk.android.feature.story.queue
import com.zoonk.android.feature.story.storyBeats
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
    menu: @Composable RowScope.() -> Unit,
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
        val queue = result.studyBlock?.queue
        val move = viewModel.sessionMover.move
        val moveNote = move.failed?.let { failed -> @Composable { SessionMoveFailure(failed) } }
        SessionMoveEffects(viewModel.sessionMover, exits::replace)
        Story(
            beats = beats,
            live = true,
            onClose = exits::close,
            navigate = exits::open,
            goalId = goalId,
            testedOut = testedOut,
            headerActions = menu,
            queue = queue,
            extra = offer,
            fallbackEnding =
                offer?.let { draw ->
                    @Composable { story ->
                        LessonEnd(story, lesson, ending, null, {
                            draw()
                            queue?.testOutChapterId?.let { StoryTestOut(it, exits::open) }
                        }, exits, menu, note = moveNote) { main ->
                            Button(onClick = viewModel::continueSession, modifier = main, busy = move.busy) {
                                Text(stringResource(R.string.steps_continue))
                            }
                        }
                    }
                },
            onDone = viewModel::continueSession,
            doneBusy = move.busy,
            doneNote = moveNote,
        )
        return
    }

    val reveal = result.planReveal
    val hasEnd = reveal != null || offer != null || ending.guest
    Story(
        beats = beats,
        live = true,
        onClose = exits::close,
        navigate = exits::open,
        goalId = goalId,
        testedOut = testedOut,
        headerActions = menu,
        ending =
            if (hasEnd) {
                { story -> LessonEnd(story, lesson, ending, reveal, offer, exits, menu) }
            } else {
                null
            },
        lastActions = { main -> CompletionLinks(lesson, ending, exits, main) },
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
    menu: @Composable RowScope.() -> Unit,
    note: (@Composable () -> Unit)? = null,
    mainAction: (@Composable (Modifier) -> Unit)? = null,
) {
    val guestActions = ending.guest && reveal == null && mainAction == null
    val back: (@Composable () -> Unit)? =
        if (guestActions) null else ({ StepBackButton(onClick = { story.back?.invoke() }, enabled = story.back != null) })
    TaskScaffold(
        onClose = story.onClose,
        title = { StoryDots(story) },
        actions = menu,
        note = note,
        bottomBar = {
            TaskActionBar {
                TaskActions(back = back) { main ->
                    when {
                        mainAction != null -> {
                            mainAction(main)
                        }

                        reveal != null -> {
                            Button(onClick = { exits.replace(AppRoute.GoalSetup(reveal.goalId.toString())) }, modifier = main) {
                                Text(stringResource(R.string.onboarding_see_plan))
                            }
                        }

                        guestActions -> {
                            OutlinedButton(onClick = { exits.replace(AppRoute.Login) }) {
                                Text(stringResource(R.string.player_create_account_to_save))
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
            reveal?.let { PlanReveal(it) }
            offer?.invoke()
            if (reveal == null && ending.guest) {
                ending.fit?.let { WhereItFits(it) }
                Text(
                    stringResource(R.string.player_guest_save_note),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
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
    if (next != null) {
        OutlinedButton(onClick = exits::close) {
            Text(stringResource(if (lesson.targetLanguage != null) R.string.player_back_to_unit else R.string.player_back_to_chapter))
        }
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
