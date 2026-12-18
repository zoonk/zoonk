package com.zoonk.android.feature.mock.runner

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.mock.mockSubject
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.feature.mock.rememberNow
import com.zoonk.android.feature.mock.result.MockResult
import com.zoonk.android.feature.questions.hasPassage
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MeterSkeleton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PendingReadout
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.StepsTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.LocalBarNoteRoom
import com.zoonk.android.ui.scaffold.SpreadScreen
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.passageFitsBeside
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockExamCurrent
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

/** Main's `/mock/{blockId}`: a mock in exam-room conditions, from its first section to its result. */
@Composable
fun MockScreen(
    route: AppRoute.Mock,
    app: AppContainer,
    navigator: AppNavigator,
    store: MockRunStore = app.mockRuns,
) {
    val account = app.sessions.current?.localId
    key(account) {
        val opening = viewModel(key = "mock-open-${route.blockId}-$account") { MockOpening(store.open(route.blockId)) }
        val state by opening.mock.collectShown()
        val scope = rememberCoroutineScope()
        val loaded = state.value

        when {
            loaded == null -> {
                val current = state
                if ((current as? LoadState.Failed)?.error == ApiError.NotFound || current is LoadState.Empty) {
                    TaskNotFound(navigator)
                } else {
                    TaskScaffold(onClose = { navigator.closeTask() }) { padding ->
                        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                            if (current is LoadState.Failed) {
                                LoadFailedMessage(onRetry = { scope.launch { opening.mock.refresh() } })
                            } else {
                                PageLoading()
                            }
                        }
                    }
                }
            }

            // Before it starts, a mock is its challenge's intro: when it is, its size, Start.
            loaded.view.status == MockExam.Status.READY -> {
                LaunchedEffect(loaded.view.planItemId) {
                    navigator.closeTask()
                    loaded.view.planItemId?.let { navigator.open(AppRoute.Challenge(it.toString(), route.sessionId)) }
                }
            }

            else -> {
                val viewModel =
                    viewModel(key = "mock-${route.blockId}-$account") {
                        MockRunnerViewModel(
                            store,
                            app.sessions,
                            route.blockId,
                            loaded,
                            reread = opening.mock::refresh,
                            writingWaits = app.writingWaits,
                        )
                    }
                LaunchedEffect(loaded) { viewModel.show(loaded.view) }
                LifecycleStartEffect(viewModel) {
                    viewModel.onStart()
                    onStopOrDispose { viewModel.onStop() }
                }
                MockRunScreen(viewModel, route, app, store, navigator)
            }
        }
    }
}

/** One opening of a mock: its read lives as long as the screen, so leaving and opening it again reads it again. */
internal class MockOpening(
    val mock: Resource<OpenedMock>,
) : ViewModel()

@Composable
private fun MockRunScreen(
    viewModel: MockRunnerViewModel,
    route: AppRoute.Mock,
    app: AppContainer,
    store: MockRunStore,
    navigator: AppNavigator,
) {
    val run by viewModel.state.collectAsStateWithLifecycle()
    val leave: () -> Unit = viewModel::leave
    VisitOf(viewModel.visit)
    ActOn(viewModel.closed) { navigator.closeTask() }
    val view = run.view
    val current = view.current

    BackHandler(onBack = leave)

    when {
        view.status == MockExam.Status.EXPIRED -> MockExpired(viewModel, run, route, navigator, leave)
        view.status == MockExam.Status.FINISHED -> MockResult(viewModel, run, route, app, store, navigator)
        view.breakUntil != null && current == null -> MockBreak(viewModel, run, view.breakUntil!!, leave)
        current != null && run.timeUp -> MockTimeUp(viewModel, run, leave)
        current?.kind == MockExamCurrent.Kind.SPEAKING -> MockSpeaking(viewModel, run, current, navigator, leave)
        current != null -> MockQuestionScreen(viewModel, run, current, app, leave)
        view.status == MockExam.Status.HANDED_IN -> MockScorePending(viewModel, run, leave)
        else -> MockHandInAgain(viewModel, run, leave)
    }
}

@Composable
private fun MockQuestionScreen(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    current: MockExamCurrent,
    app: AppContainer,
    leave: () -> Unit,
) {
    val question = run.question ?: return
    BoxWithConstraints {
        val hasPassage = !question.essay && question.question.hasPassage
        val beside = hasPassage && passageFitsBeside() && !supportingPaneBeside(maxWidth, panesTouch = true)
        SpreadScreen(spreads = beside, hasPassage = beside) {
            MockRunnerView(viewModel, run, current, MockAudio(app.speech, app.listeningPlays, app.sessions.current), leave)
        }
    }
}

/**
 * A step's frame: the task's close, one centered column, its actions pinned below with what's
 * saving. [title] is the top bar's (a clock); an [aside] shows beside the column where there's
 * room, and not at all where there isn't, as main's step asides.
 */
@Composable
internal fun MockStepFrame(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    onClose: () -> Unit,
    actions: @Composable () -> Unit,
    title: @Composable () -> Unit = {},
    aside: TaskAside? = null,
    content: @Composable () -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        title = title,
        bottomBar = { TaskActionBar { actions() } },
        note = mockStepNote(viewModel, run),
        aside = aside,
        lonePage = true,
    ) { padding -> StepColumn(Modifier.padding(padding), content = content) }
}

/**
 * Scrolls on the whole pane, margins included, with the step held to a readable column on the page
 * before a fold. A new [step] starts at its top.
 */
@Composable
internal fun StepColumn(
    modifier: Modifier = Modifier,
    step: Any? = null,
    content: @Composable () -> Unit,
) {
    BeforeFold(modifier) { beforeFold ->
        key(step) {
            val noteRoom = LocalBarNoteRoom.current
            Box(
                beforeFold.fillMaxSize().barNoteViewport(noteRoom).verticalScroll(rememberScrollState()),
                contentAlignment = Alignment.TopCenter,
            ) {
                Column(
                    Modifier.taskColumn().padding(vertical = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    content()
                    BarNoteInPage(noteRoom)
                }
            }
        }
    }
}

/** Main's step header: an icon set apart, then what says where the learner is, close together. */
@Composable
internal fun StepHeader(
    icon: Int? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        icon?.let { Icon(painterResource(it), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

private val DraftSaveStatus.hasNote: Boolean
    get() = this != DraftSaveStatus.Saved && this != DraftSaveStatus.Saving

/** [MockStepStatus] just above a step's bar, as main's sits, while it has something to say. */
@Composable
internal fun mockStepNote(
    viewModel: MockRunnerViewModel,
    run: MockRun,
): (@Composable () -> Unit)? {
    val saveStatus by viewModel.saveStatus.collectAsStateWithLifecycle()
    val says = saveStatus.hasNote || run.error || run.slow
    return if (says) ({ Column { MockStepStatus(viewModel, run) } }) else null
}

/** Main's `MockStepStatus`: whether answers are saving, and a step that didn't go through or is slow. */
@Composable
private fun MockStepStatus(
    viewModel: MockRunnerViewModel,
    run: MockRun,
) {
    val saveStatus by viewModel.saveStatus.collectAsStateWithLifecycle()
    val live = Modifier.semantics { liveRegion = LiveRegionMode.Polite }

    when (saveStatus) {
        DraftSaveStatus.Retrying, DraftSaveStatus.Resending -> {
            Row(live, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    stringResource(R.string.essay_unsaved_title),
                    Modifier.weight(1f),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
                OutlinedButton(
                    onClick = viewModel::retrySaves,
                    busy = saveStatus == DraftSaveStatus.Resending,
                    size = ButtonSize.Small,
                ) {
                    Text(stringResource(R.string.mock_try_again))
                }
            }
        }

        DraftSaveStatus.Refused -> {
            Text(
                stringResource(R.string.mock_answer_not_saved),
                Modifier.semantics {
                    liveRegion = LiveRegionMode.Assertive
                },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        DraftSaveStatus.Saved, DraftSaveStatus.Saving -> {}
    }

    if (saveStatus.hasNote) return

    when {
        run.error -> {
            Text(
                stringResource(if (saveStatus == DraftSaveStatus.Saved) R.string.mock_step_failed_saved else R.string.mock_step_failed),
                Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }

        run.slow -> {
            val message =
                when (run.busy) {
                    MockStep.EndBreak, MockStep.StartSpeaking -> R.string.challenge_start_slow
                    MockStep.Finish -> R.string.explain_slow
                    MockStep.Submit -> R.string.mock_step_slow
                    null -> return
                }
            Text(
                stringResource(message),
                live,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
internal fun MockMainButton(
    text: String,
    busy: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    trailingIcon: (@Composable () -> Unit)? = null,
) = Button(
    busy = busy,
    onClick = onClick,
    modifier = modifier,
    enabled = enabled,
    trailingIcon = trailingIcon,
) { Text(text) }

/** "Mock exam", or "Mock exam · Mathematics" for one subject. */
@Composable
internal fun MockEyebrow(view: MockExam) {
    val subject = mockSubject(view.shape)
    Eyebrow(if (subject.isEmpty()) stringResource(R.string.mock_label) else stringResource(R.string.mock_label_shape, subject))
}

@Composable
internal fun StepDetail(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(text, modifier, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
}

/** A clock never starts grading: time closes the answers, and the learner hands them in. */
@Composable
private fun MockTimeUp(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    onClose: () -> Unit,
) {
    val saveStatus by viewModel.saveStatus.collectAsStateWithLifecycle()
    val isLast =
        run.view.current
            ?.section
            ?.toInt() == run.view.sections.lastIndex
    val handingIn = run.busy == MockStep.Submit

    MockStepFrame(
        viewModel,
        run,
        onClose,
        actions = {
            TaskActions { main ->
                MockMainButton(
                    text = stringResource(if (isLast) R.string.mock_see_result else R.string.mock_continue_section),
                    busy = handingIn,
                    enabled = !run.pending,
                    onClick = viewModel::submitSection,
                    modifier = main,
                )
            }
        },
    ) {
        StepHeader(R.drawable.ic_timer_off) {
            MockEyebrow(run.view)
            StepTitle(stringResource(R.string.mock_time_up))
            if (saveStatus == DraftSaveStatus.Saved) StepDetail(stringResource(R.string.mock_answers_saved))
        }
    }
}

/** Every section is done, but the hand-in didn't go through. */
@Composable
private fun MockHandInAgain(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    onClose: () -> Unit,
) {
    MockStepFrame(
        viewModel,
        run,
        onClose,
        actions = {
            TaskActions { main ->
                MockMainButton(
                    text = stringResource(R.string.mock_see_result),
                    busy = run.busy == MockStep.Finish,
                    enabled = !run.pending,
                    onClick = viewModel::finish,
                    modifier = main,
                )
            }
        },
    ) {
        StepHeader {
            StepTitle(stringResource(R.string.mock_handed_in_title))
            StepDetail(stringResource(R.string.mock_answers_saved))
        }
    }
}

/** The report while a typed answer is still graded: its score's place held, so it lands there. */
@Composable
private fun MockScorePending(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    onClose: () -> Unit,
) {
    MockStepFrame(
        viewModel,
        run,
        onClose,
        title = { StepsTitle(mockTitle(run.view.number), count = 1, index = 0) },
        actions = {
            TaskActions { main ->
                MockMainButton(
                    text = stringResource(R.string.steps_continue),
                    busy = false,
                    enabled = false,
                    onClick = {},
                    modifier = main,
                )
            }
        },
    ) {
        PendingReadout(
            stringResource(R.string.mock_checking_answers),
            Modifier.semantics(mergeDescendants = true) {
                heading()
                progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate
            },
            MaterialTheme.typography.displayMedium,
        )
        MeterSkeleton()
    }
}

/** When the break ends, its clock already started the next section on the server; this shows it. */
@Composable
private fun MockBreak(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    until: kotlin.time.Instant,
    onClose: () -> Unit,
) {
    val now by rememberNow(1.seconds)
    val remaining = (until - now).inWholeMilliseconds.coerceAtLeast(0)
    val next = run.currentSection
    val label = stringResource(R.string.mock_break_time_left)

    LaunchedEffect(remaining == 0L) { if (remaining == 0L) viewModel.endBreak() }

    MockStepFrame(
        viewModel,
        run,
        onClose,
        actions = {
            TaskActions { main ->
                MockMainButton(
                    stringResource(R.string.mock_start_now),
                    busy = run.busy == MockStep.EndBreak,
                    enabled = !run.pending,
                    onClick = viewModel::endBreak,
                    modifier = main,
                )
            }
        },
        aside =
            if (run.view.sections.size >
                1
            ) {
                TaskAside(title = stringResource(R.string.mock_sections)) { SheetSections(run, titled = false) }
            } else {
                null
            },
    ) {
        StepHeader {
            StepTitle(stringResource(R.string.mock_break))
            Text(
                formatClock(remaining),
                Modifier.padding(top = 6.dp).semantics { contentDescription = "$label ${formatClock(remaining)}" },
                style = MaterialTheme.typography.displayMedium.withTabularFigures(),
            )
            StepDetail(stringResource(R.string.mock_break_detail))
        }
        if (next != null) {
            Column {
                HorizontalDivider()
                Row(
                    Modifier
                        .fillMaxWidth()
                        .heightIn(min = 56.dp)
                        .padding(vertical = 8.dp)
                        .semantics(mergeDescendants = true) {},
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            next.name?.let { stringResource(R.string.mock_next_named, it) } ?: stringResource(R.string.mock_next_section),
                            style = MaterialTheme.typography.titleSmall,
                        )
                        next.tools?.let {
                            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                    Text(
                        formatDuration(next.minutes * SECONDS_PER_MINUTE, currentLocale()),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                    )
                }
                HorizontalDivider()
            }
        }
    }
}

@Composable
private fun MockExpired(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    route: AppRoute.Mock,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    MockStepFrame(
        viewModel,
        run,
        onClose,
        actions = {
            TaskActions { main ->
                Button(
                    onClick = {
                        navigator.closeTask()
                        navigator.open(
                            run.view.planItemId?.let { AppRoute.Challenge(it.toString(), route.sessionId) } ?: AppRoute.MockChooser,
                        )
                    },
                    modifier = main,
                ) { Text(stringResource(R.string.mock_take_another)) }
            }
        },
    ) {
        StepHeader(R.drawable.ic_timer_off) {
            MockEyebrow(run.view)
            StepTitle(stringResource(R.string.mock_expired_title))
            StepDetail(stringResource(R.string.mock_expired_detail))
        }
    }
}

private const val SECONDS_PER_MINUTE = 60L
