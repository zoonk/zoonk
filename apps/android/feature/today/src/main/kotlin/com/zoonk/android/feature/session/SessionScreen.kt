package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.story.beats
import com.zoonk.android.feature.story.shownBeats
import com.zoonk.android.feature.today.TodayRead
import com.zoonk.android.feature.wait.rememberFirstLessonTries
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.GoalStopWriting
import com.zoonk.api.models.StudyCompletionStory
import java.util.UUID

/** Main's session page: what's next in a goal, after the story a tap handed over or a finished block's, read back. */
@Composable
fun SessionScreen(
    route: AppRoute.Session,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val today by app.today.today.collectShown()
    val goalId = route.goalId?.toUuidOrNull() ?: (today.value as? TodayRead.Day)?.today?.goal?.id

    when {
        goalId != null -> {
            GoalSession(route, goalId, app, navigator)
        }

        today is LoadState.Failed -> {
            SessionFailed(navigator) { app.today.today.invalidate() }
        }

        today is LoadState.Loaded -> {
            ToToday(navigator)
        }

        else -> {
            SessionLoading(navigator)
        }
    }
}

@Composable
private fun GoalSession(
    route: AppRoute.Session,
    goalId: UUID,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val told = remember(route.storyId) { route.storyId?.let(app.goalStops::story) }
    val blockId = route.blockId?.toUuidOrNull()
    val sessionId = route.sessionId?.toUuidOrNull()

    when {
        told != null -> {
            SessionStory(told, live = true, goalId, app, navigator) { story -> NextStop(route, goalId, app, navigator, story) }
        }

        blockId != null && sessionId != null -> {
            FinishedBlock(
                app.goalStops.blockStories[CompletedStudyBlock(sessionId, blockId)],
                navigator,
                story = { read ->
                    SessionStory(read, live = false, goalId, app, navigator) { story -> NextStop(route, goalId, app, navigator, story) }
                },
                // A block still under way has no story yet: it goes on.
                otherwise = {
                    if (isOpen(goalId, blockId, app)) {
                        LaunchedEffect(Unit) { navigator.leaveTaskFor(AppRoute.QuestionBlock(sessionId.toString(), blockId.toString())) }
                        SessionLoading(navigator)
                    } else {
                        NextStop(route, goalId, app, navigator)
                    }
                },
            )
        }

        else -> {
            NextStop(route, goalId, app, navigator)
        }
    }
}

@Composable
private fun isOpen(
    goalId: UUID,
    blockId: UUID,
    app: AppContainer,
): Boolean {
    val next = goalNext(goalId, app).value as? GoalNextView.OnSet
    return next?.rows?.any { it.blockId == blockId && it.status == StopStatus.Active && it.kind in QUESTION_KINDS } == true
}

private val QUESTION_KINDS = setOf(StopKind.Practice, StopKind.Review, StopKind.Test)

@Composable
internal fun FinishedBlock(
    resource: Resource<StudyCompletionStory>,
    navigator: AppNavigator,
    story: @Composable (StudyCompletionStory) -> Unit,
    otherwise: @Composable () -> Unit,
) {
    val read by resource.collectShown()
    when (val shown = read) {
        is LoadState.Loaded -> {
            story(shown.value)
        }

        is LoadState.Failed -> {
            if (shown.error == ApiError.NotFound) otherwise() else SessionFailed(navigator, resource::invalidate)
        }

        LoadState.Empty -> {
            otherwise()
        }

        else -> {
            SessionLoading(navigator)
        }
    }
}

/** It ends on what's next, or goes on to Today with nothing next yet. */
@Composable
private fun SessionStory(
    story: StudyCompletionStory,
    live: Boolean,
    goalId: UUID,
    app: AppContainer,
    navigator: AppNavigator,
    next: @Composable (StoryEnd) -> Unit,
) {
    val goal = goalNext(goalId, app).value
    val beats = remember(story) { shownBeats(story.beats()) }
    Story(
        beats = beats,
        live = live,
        onClose = navigator::closeTask,
        navigate = navigator::open,
        goalId = goalId,
        ending = if ((goal as? GoalNextView.OnSet)?.next != null) next else null,
        onDone = { navigator.leaveTaskFor(AppRoute.Today) },
    )
}

/** Today's read when it's that goal's, which a tap's answer already changed; any other goal's own read. */
@Composable
private fun goalNext(
    goalId: UUID,
    app: AppContainer,
): LoadState<GoalNextView> {
    val today by app.today.today.collectShown()
    val day = today.value as? TodayRead.Day
    if (day?.today?.goal?.id == goalId) return LoadState.Loaded(day.next)
    val next by app.goalStops.next[goalId].collectShown()
    return next
}

@Composable
private fun NextStop(
    route: AppRoute.Session,
    goalId: UUID,
    app: AppContainer,
    navigator: AppNavigator,
    story: StoryEnd? = null,
) {
    val viewModel = viewModel(key = "session-up-next:$goalId") { UpNextViewModel(app) }
    val skips = viewModel(key = "session-up-next-skip:$goalId") { StopSkipViewModel(app) }
    val today by app.today.today.collectShown()
    val day = (today.value as? TodayRead.Day)?.takeIf { it.today.goal.id == goalId }
    val read = goalNext(goalId, app)

    when {
        read is LoadState.Loaded -> {
            val next = read.value as? GoalNextView.OnSet
            val named = next?.rows?.firstOrNull { it.key == route.stopKey && !it.isOver && it.status != StopStatus.Later }
            val stop = named ?: next?.next
            // Only the set we opened on can predate Search. A skip's answer already says what follows.
            val source = if (day == null) app.goalStops.next[goalId] else app.today.today
            val opening = rememberSaveable(route, source) { source.revision }
            if (source.revision == opening && named == null && (route.stopKey != null || stop == null)) {
                val fresh by source.freshState.collectAsStateWithLifecycle()
                when (fresh) {
                    is LoadState.Loaded -> Unit
                    is LoadState.Failed -> return SessionFailed(navigator, source::invalidate)
                    else -> return SessionLoading(navigator)
                }
            }
            if (next == null || stop == null) return ToToday(navigator)
            val here = stop.key == route.stopKey
            UpNextScreen(
                ShownStop(
                    goalId,
                    next,
                    stop,
                    lessonStatus =
                        day
                            ?.today
                            ?.lessonStatus
                            ?.get(stop.lessonId.toString())
                            ?.value,
                    refusal = app.goalStops.refusal(goalId, stop.key),
                    asked = here && route.writing == GoalStopWriting.Kind.LESSON.value,
                    wait = StopWait.of(route.writing).takeIf { here },
                    generationId = route.generationId.takeIf { here },
                ),
                viewModel,
                skips,
                navigator,
                app.snackbars,
                lessonsFor = { goal, lesson -> rememberFirstLessonTries(app, goal, lesson, navigator::open) },
                story = story,
            )
        }

        read is LoadState.Failed -> {
            SessionFailed(navigator) { app.goalStops.next[goalId].invalidate() }
        }

        read == LoadState.Empty -> {
            ToToday(navigator)
        }

        else -> {
            SessionLoading(navigator)
        }
    }
}

/** Nothing to start here: Today says where the goal is. */
@Composable
private fun ToToday(navigator: AppNavigator) {
    LaunchedEffect(Unit) { navigator.leaveTaskFor(AppRoute.Today) }
    SessionLoading(navigator)
}

@Composable
private fun SessionFailed(
    navigator: AppNavigator,
    onRetry: () -> Unit,
) {
    TaskScaffold(onClose = navigator::closeTask) { padding ->
        LoadFailedMessage(
            onRetry = onRetry,
            modifier = Modifier.padding(padding),
            description = null,
        )
    }
}

@Composable
private fun SessionLoading(navigator: AppNavigator) {
    TaskScaffold(onClose = navigator::closeTask) { padding -> PageLoading(Modifier.padding(padding)) }
}
