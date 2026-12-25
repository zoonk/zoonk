package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.awaited
import com.zoonk.android.feature.mock.MockWritingProgress
import com.zoonk.android.feature.player.LessonNotWrittenNotice
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.story.StoryDots
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.subscription.LogInAction
import com.zoonk.android.feature.wait.PlayLessonNow
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.GenerationFailureNotice
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StepBackButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WritingSteps
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.needsAccount
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.components.secondsLeft
import com.zoonk.android.ui.components.taskOption
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LessonReadiness
import java.util.UUID

/** The stop Up next shows and what the reads and the tap that opened it say about it. */
internal class ShownStop(
    val goalId: UUID,
    val next: GoalNextView,
    val stop: PathStop,
    /** Where the stop's lesson stands, as the goal's read has it; null when it doesn't say. */
    val lessonStatus: String? = null,
    /** The lesson cap holding the stop. */
    val limit: Limit.Reached? = null,
    /** Why the API wouldn't start the stop's lesson. */
    val refusal: LessonWriting? = null,
    /** A start just asked for the stop's lesson. */
    val asked: Boolean = false,
    /** What a stop that isn't a lesson waits for. */
    val wait: StopWait? = null,
    val generationId: String? = null,
)

@Composable
internal fun LessonLimitAction(
    limit: Limit.Reached,
    modifier: Modifier,
    navigate: (AppRoute) -> Unit,
    enabled: Boolean,
) {
    if (!limit.hasWayOn) return
    val account = limit.needsAccount
    if (account) LogInAction(onClick = { navigate(AppRoute.Login) }, enabled = enabled)
    Button(
        onClick = { navigate(if (account) AppRoute.Login else AppRoute.Subscription) },
        modifier = modifier,
        enabled = enabled,
    ) {
        Text(stringResource(if (account) R.string.limit_create_account else R.string.subscription_subscribe))
    }
}

@Composable
internal fun PracticeInsteadButton(
    busy: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    OutlinedButton(onClick = onClick, busy = busy, enabled = enabled) {
        Text(stringResource(R.string.today_practice_instead))
    }
}

private enum class StopLesson { Ready, Writing, Failed }

/**
 * Up next: the block as a line of stops with the next one large, its kind and minutes, its title and one sentence, and one Start.
 * The wait for a stop being written, a write that failed and a cap that holds the lesson are the same screen, shown before any
 * tap. A lesson written while the learner waited is offered, never opened: they may be reading, or guessing. It ends a task's
 * story ([story]) and stands on its own.
 */
@Composable
internal fun UpNextScreen(
    shown: ShownStop,
    viewModel: UpNextViewModel,
    skips: StopSkipViewModel,
    navigator: AppNavigator,
    snackbars: AppSnackbars,
    /** Lessons to try while a goal's own lesson 1 is written, for that goal and lesson. */
    lessonsFor: @Composable (goalId: String, lessonId: String?) -> TryLessons? = { _, _ -> null },
    onClose: () -> Unit = navigator::closeTask,
    story: StoryEnd? = null,
    extra: (@Composable () -> Unit)? = null,
) {
    VisitOf(viewModel.visit)
    ActOn(viewModel.route, navigator::leaveTaskFor)
    StopSkipVisit(skips, snackbars)
    ActOn(skips.skipped) { left -> left.story?.let(navigator::leaveTaskFor) ?: viewModel.show(left.next) }

    ResultScreen {
        val goalId = shown.goalId
        val stop = shown.stop
        val practiceKey = stop.practiceKey
        val cap = shown.limit ?: stop.hold
        val limit = cap.takeUnless { limitLifted(it) }
        val known = viewModel.lesson?.takeIf { it.id == stop.lessonId }
        val refusal = (shown.refusal ?: LessonWriting.SetAside.takeIf { known?.setAside == true }).takeIf { limit == null }
        val status =
            known?.status?.value ?: LessonReadiness.Status.GENERATING.value
                .takeIf { shown.asked || stop.writing } ?: shown.lessonStatus
        val lesson =
            when {
                stop.kind != StopKind.Lesson || limit != null || refusal != null -> StopLesson.Ready
                status == LessonReadiness.Status.GENERATING.value -> StopLesson.Writing
                status == LessonReadiness.Status.FAILED.value -> StopLesson.Failed
                else -> StopLesson.Ready
            }
        val wait = shown.wait ?: StopWait.Mock.takeIf { stop.paper?.requested == true }
        val stopRun =
            viewModel.stopRun
                ?.collectAsStateWithLifecycle()
                ?.value
                ?.takeIf { wait != null }
        val pending = wait != null && !viewModel.followedStop
        val failed = lesson == StopLesson.Failed || (wait != null && viewModel.stopEnd == StopEnd.Stopped)
        val waiting = lesson == StopLesson.Writing || stopRun != null || pending
        val ready = lesson == StopLesson.Ready && !waiting && !failed && refusal == null && limit == null
        val waitKind = wait?.kind?.takeIf { stopRun != null } ?: GenerationKind.Lesson
        val lessonRun by viewModel.run.collectAsStateWithLifecycle()
        // The run the wait follows: the stop's own, or the lesson's, whose readiness alone says whether it stopped.
        val writingRun =
            when {
                failed || wait == StopWait.Mock -> {
                    null
                }

                stopRun != null -> {
                    stopRun
                }

                !pending && waiting -> {
                    lessonRun.awaited
                }

                else -> {
                    null
                }
            }
        val writingShare =
            writingRun?.takeUnless { it.status == GenerationRun.Status.Failed }?.let {
                rememberGenerationProgress(
                    waitKind,
                    it,
                )
            }
        // A practice and a test wait for questions as a fight does, each under its own name.
        val writingLabel =
            stringResource(
                when {
                    waitKind != GenerationKind.ChallengeQuestions -> waitKind.label
                    stop.kind == StopKind.Practice -> R.string.challenge_writing_practice
                    stop.kind == StopKind.Test -> R.string.challenge_writing_test
                    else -> waitKind.label
                },
            )
        val writing =
            writingRun?.let { run -> writingShare?.let { StopWriting(writingLabel, it, waitKind.secondsLeft(run, it)) } }
        val busy = viewModel.starting != null || viewModel.moving || skips.busy
        val lessons = lessonsFor(goalId.toString(), stop.lessonId?.toString())?.takeIf { waiting && !failed }
        if (waiting) {
            TrackVisibleWait(
                "nextStop",
                if (stopRun == null) {
                    "lesson"
                } else {
                    wait
                        ?.name
                        ?.lowercase()
                        .orEmpty()
                },
                goalId.toString(),
            )
        }
        val written = ready && viewModel.writtenWhileWaiting == stop.key
        val startFocus = remember { FocusRequester() }
        val moveFocus = rememberMoveFocus()
        var screenFocused by remember { mutableStateOf(false) }
        val opening = rememberWaitState(viewModel.starting != null)
        val alternative =
            (shown.next as? GoalNextView.Study)?.review?.takeIf {
                !ready && !failed && it.key != stop.key &&
                    (it.status == StopStatus.Todo || it.status == StopStatus.Active)
            }

        LaunchedEffect(stop.key, waiting || failed) {
            if (stop.kind != StopKind.Lesson) return@LaunchedEffect
            if (waiting || failed) viewModel.waitForLesson(stop.key) else viewModel.lessonWritten(stop.key)
        }
        val lifecycle = LocalLifecycleOwner.current.lifecycle
        val followed = stop.lessonId?.takeIf { (lesson != StopLesson.Ready) }
        LaunchedEffect(followed) {
            val lessonId = followed ?: return@LaunchedEffect
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { viewModel.followLesson(lessonId, shown.asked, shown.generationId) }
        }
        LaunchedEffect(wait, viewModel.stopAttempt) { wait?.let { viewModel.followStop(it, goalId, shown.generationId) } }

        fun start(target: PathStop) {
            viewModel.start(target.ref(goalId), afterWriting = target.key == stop.key && wait != null)
        }

        val skip =
            StudyBlockSkipAction(busy, stop.kind.skipNoun) { skips.skip(stop.ref(goalId), stop.kind, StopSkipSurface.NextStop) }

        TaskScaffold(
            onClose = onClose,
            modifier = Modifier.onFocusChanged { screenFocused = it.hasFocus },
            title = { story?.let { StoryDots(it) } },
            actions = { if (stop.canSkip && practiceKey == null) TaskBlockMenu(skip, stop = stop) },
            // A wait with no step of its own keeps Start in its place, disabled, so nothing moves when the stop is ready.
            bottomBar =
                run {
                    {
                        TaskActionBar {
                            if (viewModel.failed) {
                                Text(
                                    stringResource(R.string.today_open_failed),
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            }
                            OpeningWaitLine(opening)
                            TaskActions(back = story?.back?.let { back -> { StepBackButton(onClick = back) } }) { main ->
                                if (limit != null) {
                                    LessonLimitAction(limit, main, navigator::open, enabled = !busy)
                                }
                                if (ready && practiceKey != null) {
                                    PracticeInsteadButton(
                                        busy = viewModel.starting == practiceKey,
                                        enabled = !busy,
                                        onClick = { viewModel.start(StopRef(goalId, practiceKey)) },
                                    )
                                } else if (failed && stop.canSkip) {
                                    OutlinedButton(
                                        onClick = { skips.skip(stop.ref(goalId), stop.kind, StopSkipSurface.NextStop) },
                                        enabled = !busy,
                                    ) {
                                        Text(stringResource(R.string.today_skip))
                                    }
                                }
                                if (limit == null && alternative == null && !ready && !failed) {
                                    Button(
                                        onClick = {},
                                        modifier = main,
                                        enabled = false,
                                    ) { Text(stringResource(R.string.session_next_start)) }
                                }
                                if (ready || failed) {
                                    LaunchedEffect(written) { if (written && !screenFocused) moveFocus(startFocus) }
                                    val open = { start(stop) }
                                    Button(
                                        busy = viewModel.starting == stop.key,
                                        onClick = open,
                                        modifier = main.focusMoveTarget(startFocus),
                                        enabled = !busy,
                                    ) {
                                        val label =
                                            when {
                                                failed -> R.string.load_failed_try_again
                                                stop.status == StopStatus.Active -> R.string.session_next_continue
                                                else -> R.string.session_next_start
                                            }
                                        Text(stringResource(label))
                                    }
                                }
                                alternative?.takeIf { limit == null }?.let { other ->
                                    Button(
                                        busy = viewModel.starting == other.key,
                                        onClick = { start(other) },
                                        modifier = main,
                                        enabled = !busy,
                                    ) { Text(stringResource(R.string.session_next_review_now)) }
                                }
                            }
                        }
                    }
                },
        ) { padding ->
            CelebrationScope(play = story?.arrives == true) {
                Stage(Modifier.padding(padding)) {
                    // What waits is the lesson itself, a free account away: its mark, minutes and title stay.
                    if (limit?.needsAccount == true) {
                        UpNextStop(shown.next, NextStopState.Ready, stop, line = stringResource(R.string.limit_lessons_guest_line))
                        return@Stage
                    }
                    if (limit != null) {
                        val words = limitWords(limit, LimitSubject.Lessons)
                        UpNextStop(
                            shown.next,
                            NextStopState.Locked,
                            stop,
                            title = words.title,
                            line = words.line,
                        ) { alternative?.let { FreeStop(it) { start(it) } } }
                        return@Stage
                    }

                    val state =
                        when {
                            failed -> NextStopState.Failed
                            waiting -> NextStopState.Waiting
                            else -> NextStopState.Ready
                        }
                    UpNextStop(shown.next, state, stop, writing = writing)
                    if (wait == StopWait.Mock && waiting) {
                        val paper = stopRun ?: GenerationRun()
                        if (paper.status == GenerationRun.Status.Failed) {
                            StopWritingLine(
                                GenerationKind.MockPaper,
                                paper,
                                writing = null,
                                onReconnect = viewModel::reconnectStop,
                                barHasMainAction = alternative != null,
                                modifier = Modifier.padding(top = 24.dp),
                            )
                        } else {
                            Column(Modifier.padding(top = 12.dp)) {
                                MockWritingProgress(stringResource(R.string.mock_preparing_title), paper)
                            }
                        }
                    }
                    stop.paper?.takeIf { it.canDefer }?.let { paper ->
                        OutlinedButton(
                            onClick = { viewModel.deferMock(stop.ref(goalId), paper.day) },
                            enabled = !busy,
                            busy = viewModel.moving,
                            modifier = Modifier.padding(top = 16.dp),
                        ) {
                            // A mock the learner dated moves to their next day; the plan's own comes after the next lessons.
                            Text(
                                stringResource(
                                    if (stop.key ==
                                        shown.next.datedMock?.key
                                    ) {
                                        R.string.session_defer_dated_mock
                                    } else {
                                        R.string.session_defer_mock
                                    },
                                ),
                            )
                        }
                        if (viewModel.moveFailed) {
                            Text(
                                stringResource(R.string.today_save_failed),
                                modifier = Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                    // An instrument's Review is a set to play, which no question explains.
                    if (ready && stop.kind == StopKind.Review && stop.questions != null) ReviewIntro(Modifier.padding(top = 24.dp))
                    if (written && stop.kind == StopKind.Lesson) {
                        Text(
                            stringResource(R.string.session_next_lesson_ready),
                            Modifier.padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    refusal?.let { NotWritten(it, onRetry = { start(stop) }, onOpen = navigator::open) }
                    when {
                        failed -> {
                            StageText(
                                stringResource(
                                    if (stop.kind ==
                                        StopKind.Lesson
                                    ) {
                                        R.string.session_next_lesson_failed
                                    } else {
                                        R.string.session_next_stop_failed
                                    },
                                ),
                                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                            )
                        }

                        writingRun != null -> {
                            StopWritingLine(
                                waitKind,
                                writingRun,
                                writing = writing,
                                onReconnect = if (stopRun != null) viewModel::reconnectStop else null,
                                barHasMainAction = alternative != null,
                                modifier = Modifier.padding(top = 12.dp),
                            )
                        }
                    }
                    lessons?.takeUnless { ready }?.let { PlayLessonNow(it, Modifier.padding(top = 24.dp).fillMaxWidth()) }
                    if (ready && extra != null) {
                        Column(Modifier.padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) { extra() }
                    }
                }
            }
        }
    }
}

/** Main's `Waiting`: its writing steps, or its lost updates with Reconnect; a run that stopped is the failed stop's. */
@Composable
private fun StopWritingLine(
    kind: GenerationKind,
    run: GenerationRun,
    writing: StopWriting?,
    onReconnect: (() -> Unit)?,
    barHasMainAction: Boolean,
    modifier: Modifier = Modifier,
) {
    if (writing == null || run.status == GenerationRun.Status.Failed) {
        GenerationFailureNotice(
            run.failure ?: GenerationFailure.Generation,
            onRetry = onReconnect.takeIf { run.failure == GenerationFailure.Connection },
            modifier = modifier,
            barHasMainAction = barHasMainAction,
        )
    } else {
        WritingSteps(kind, run, writing.label, modifier)
    }
}

@Composable
private fun NotWritten(
    refusal: LessonWriting,
    onRetry: () -> Unit,
    onOpen: (AppRoute) -> Unit,
) {
    Surface(
        Modifier.padding(top = 24.dp).fillMaxWidth(),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            LessonNotWrittenNotice(refusal, onRetry = onRetry, onOpen = onOpen)
        }
    }
}

/** What's still free to do while the cap holds the next lesson. */
@Composable
private fun FreeStop(
    stop: PathStop,
    onStart: () -> Unit,
) {
    ListRow(
        headline = { Text(stopTitle(stop)) },
        modifier = Modifier.padding(top = 24.dp).bleed(LIST_ITEM_INSET).fillMaxWidth(),
        leading = { KindMark(stop.kind.learnKind) },
        meta =
            stop.minutes?.let {
                {
                    Text(
                        formatMinutes(it, currentLocale()),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data,
                    )
                }
            },
        onClick = onStart,
    )
}
