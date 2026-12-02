package com.zoonk.android.feature.testout

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.mindmaps.FinishedChapterMoment
import com.zoonk.android.feature.plan.restoredLessonsLine
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.practice.ChoiceQuestionsRun
import com.zoonk.android.feature.practice.RunFinished
import com.zoonk.android.feature.practice.RunIntro
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.RunPage
import com.zoonk.android.feature.practice.UndoButton
import com.zoonk.android.feature.practice.UndoFailed
import com.zoonk.android.feature.practice.UndoState
import com.zoonk.android.feature.session.DayMoment
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.rememberPressFocus
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.math.roundToInt

/** `/test-out/{chapterId}`: "Already know this?" for a chapter of the goal in the switcher. */
@Composable
fun TestOutScreen(
    route: AppRoute.TestOut,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val chapterId = remember(route.chapterId) { runCatching { UUID.fromString(route.chapterId) }.getOrNull() }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.session
    val summary by app.learnerSummary.summary.collectShown()
    val scope = rememberCoroutineScope()
    val close = navigator::closeTask
    val learner = summary.value

    if (chapterId == null) {
        TaskNotFound(navigator)
        return
    }
    if (signedIn == null || learner == null) {
        if (summary is LoadState.Failed) {
            RunLoadFailed(close, onRetry = { scope.launch { app.learnerSummary.summary.refresh() } })
        } else {
            RunLoading(close)
        }
        return
    }
    val goalId = learner.activeGoalId
    if (goalId == null) {
        LaunchedEffect(Unit) { navigator.showRoot(AppTab.Today) }
        RunLoading(close)
        return
    }

    val key = TestOutKey(goalId, chapterId)
    val viewModel =
        viewModel(key = "test-out:$goalId:$chapterId:${signedIn.localId}") {
            TestOutViewModel(
                key,
                app.testOuts,
                app.plans,
                app.testOuts.answers(signedIn, key),
                LiveGenerationSource(app.api, signedIn),
                createSavedStateHandle(),
            )
        }
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { viewModel.onStop() }
    val plan by app.plans.plan[goalId].collectShown()
    val lessonsLeft =
        plan.value
            ?.plan
            ?.phases
            ?.let { planChapter(it, chapterId) }
            ?.lessonsLeft

    val showChapter = { navigator.open(AppRoute.Chapter(route.chapterId)) }

    LaunchedEffect(ui.nothingToSkip) { if (ui.nothingToSkip) showChapter() }

    val outcome = ui.outcome
    val sent = ui.sent
    when {
        outcome != null -> TestOutResult(outcome, ui, viewModel, close, navigator::open)
        sent != null && !ui.sending -> RecordedTestOut(viewModel, sent, close)
        else -> TestOutBody(viewModel, ui, lessonsLeft, app, navigator, showChapter)
    }
}

internal data class TestOutPage(
    val title: String,
    val chapterTitle: String,
    val lessonsLeft: Int?,
)

@Composable
internal fun testOutPage(
    test: TestOutRead.Ready,
    lessonsLeft: Int?,
) = TestOutPage(stringResource(R.string.testout_title, test.chapterTitle), test.chapterTitle, lessonsLeft)

@Composable
private fun RecordedTestOut(
    viewModel: TestOutViewModel,
    requestId: String,
    onClose: () -> Unit,
) {
    val record = viewModel.record(requestId)
    val read by record.collectShown()
    val scope = rememberCoroutineScope()
    LaunchedEffect(read) { viewModel.showRecorded(read) }
    if (read is LoadState.Failed) {
        RunLoadFailed(onClose, onRetry = { scope.launch { record.refresh() } })
    } else {
        RunLoading(onClose)
    }
}

@Composable
private fun TestOutBody(
    viewModel: TestOutViewModel,
    ui: TestOutUi,
    lessonsLeft: Int?,
    app: AppContainer,
    navigator: AppNavigator,
    showChapter: () -> Unit,
) {
    val loaded by viewModel.testOut.collectShown()
    val scope = rememberCoroutineScope()
    val close = navigator::closeTask

    when (val read = loaded) {
        is LoadState.Loaded -> {
            when (val test = read.value) {
                is TestOutRead.Ready -> {
                    val page = testOutPage(test, lessonsLeft)
                    if (test.questions.isEmpty() || ui.writing) {
                        TestOutPreparing(viewModel, ui, page.title, navigator)
                    } else {
                        TestOutQuestions(test, viewModel, ui, page, app, close)
                    }
                }

                TestOutRead.NothingToSkip -> {
                    LaunchedEffect(Unit) { showChapter() }
                    RunLoading(close)
                }
            }
        }

        is LoadState.Failed -> {
            if (read.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                RunLoadFailed(close, onRetry = { scope.launch { viewModel.testOut.refresh() } })
            }
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        else -> {
            RunLoading(close)
        }
    }
}

@Composable
internal fun TestOutPreparing(
    viewModel: TestOutViewModel,
    ui: TestOutUi,
    title: String,
    navigator: AppNavigator,
) {
    val run by viewModel.run.collectAsStateWithLifecycle()
    val waiting = ui.writing || ui.startFailed
    val focus =
        rememberPressFocus(
            when {
                waiting -> "wait"
                ui.refused != null -> "limit"
                else -> "start"
            },
        )
    val start = {
        focus.press()
        viewModel.start()
    }
    val retryWriting = {
        focus.pressInHolder()
        viewModel.retryWriting()
    }

    RunPage(
        onClose = navigator::closeTask,
        title = { LessonTitle(title) },
        bottomBar =
            if (waiting) {
                null
            } else {
                { TaskActionBar { StartActions(ui, navigator, focus.requester, start) } }
            },
    ) {
        if (waiting) {
            GenerationWait(
                kind = GenerationKind.TestOutQuestions,
                run = if (ui.writing) run else GenerationRun(GenerationRun.Status.Failed, GenerationFailure.NotStarted),
                onRetry = if (ui.writing) retryWriting.takeIf { viewModel.canRestart } else start,
            ) {
                RunIntro(
                    stringResource(R.string.testout_writing_title),
                    stringResource(R.string.testout_writing_detail),
                    titleFocus = focus.requester,
                )
            }
        } else {
            RunIntro(stringResource(R.string.testout_intro_title), stringResource(R.string.testout_intro_detail))
        }
    }
}

@Composable
private fun StartActions(
    ui: TestOutUi,
    navigator: AppNavigator,
    replacementFocus: FocusRequester,
    onStart: () -> Unit,
) {
    val refused = ui.refused?.takeUnless { limitLifted(it) }
    val replacementModifier = Modifier.focusRequester(replacementFocus).semantics(mergeDescendants = true) {}.focusable()
    when {
        refused != null -> {
            LimitNotice(
                refused,
                LimitSubject.Help,
                onCreateAccount = { navigator.open(AppRoute.Login) },
                onSubscribe = { navigator.open(AppRoute.Subscription) },
                modifier = replacementModifier,
            )
        }

        else -> {
            TaskActions { width ->
                Button(
                    busy = ui.starting,
                    onClick = onStart,
                    modifier = width.focusRequester(replacementFocus),
                ) {
                    Text(stringResource(R.string.testout_start))
                }
            }
        }
    }
}

@Composable
internal fun TestOutQuestions(
    test: TestOutRead.Ready,
    viewModel: TestOutViewModel,
    ui: TestOutUi,
    page: TestOutPage,
    app: AppContainer,
    onClose: () -> Unit,
) {
    LaunchedEffect(test.questions) { viewModel.begin(test.questions) }
    val answers = ui.answers
    if (answers == null) {
        RunLoading(onClose)
        return
    }
    val rule = stringResource(R.string.testout_rule, (test.passMark * PERCENT).roundToInt())

    ChoiceQuestionsRun(
        title = page.title,
        questions = test.questions,
        answered = answers.size,
        words = test.words,
        app = app,
        screen = "test-out",
        pending = ui.sending,
        failures = ui.sendFailures,
        onAnswer = { question, answer -> viewModel.answer(test.questions, question, answer) },
        onSend = viewModel::retrySend,
        onClose = onClose,
        // The rule shows over the first question only; the others keep its line so the count never moves.
        hint = { question -> rule.takeIf { question == test.questions.first() } },
        aside = { TestOutAside(page, rule) },
    )
}

@Composable
private fun TestOutAside(
    page: TestOutPage,
    rule: String,
) {
    val title = stringResource(R.string.testout_aside_title)
    Column(Modifier.semantics { paneTitle = title }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_menu_book), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(page.chapterTitle, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            page.lessonsLeft?.takeIf { it > 0 }?.let {
                Text(
                    pluralStringResource(R.plurals.testout_lessons_left, it, it),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                )
            }
        }
        Text(rule, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

/** Main's test-out result: its score on its own page, then what it earned one screen each. A result opened again celebrates nothing. */
@Composable
internal fun TestOutResult(
    outcome: TestOutOutcome,
    ui: TestOutUi,
    viewModel: TestOutViewModel,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit = {},
) {
    val undone = ui.undo == UndoState.Done
    val detail =
        when {
            !outcome.passed -> stringResource(R.string.testout_not_passed_detail)
            undone -> restoredLessonsLine(outcome.skippedLessons)
            outcome.skippedLessons == 0 -> stringResource(R.string.testout_already_skipped)
            else -> pluralStringResource(R.plurals.testout_lessons_off, outcome.skippedLessons, outcome.skippedLessons)
        }
    val canUndo = outcome.changeId != null && !undone
    // An undone test put the chapter back in the plan, so it isn't finished.
    val earned =
        remember(outcome, ui.celebrate, undone) {
            if (!ui.celebrate) {
                emptyList()
            } else {
                earnedBeats(
                    Earned(
                        id = "test-out",
                        ceremony = outcome.ceremony,
                        certificates = outcome.certificates,
                        finishedChapter = outcome.finishedChapter?.takeUnless { undone },
                        level = outcome.reached?.level,
                        energy = outcome.reached?.energy,
                    ),
                )
            }
        }

    Story(
        beats = earned,
        live = ui.celebrate,
        onClose = onClose,
        navigate = navigate,
        goalId = outcome.finishedChapter?.goalId,
        onDone = onClose,
        opening = { page ->
            RunFinished(
                title = stringResource(if (outcome.passed) R.string.testout_passed else R.string.testout_not_passed),
                action = stringResource(R.string.testout_continue),
                saving = false,
                onClose = onClose,
                detail = detail,
                actions = {
                    UndoFailed(ui.undo)
                    TaskActions { width ->
                        if (canUndo) UndoButton(ui.undo, viewModel::undo)
                        Button(onClick = { page.next?.invoke(1) ?: onClose() }, modifier = width) {
                            Text(stringResource(R.string.testout_continue))
                        }
                    }
                },
            ) {
                MomentReadouts(brainPower = 0, facts = listOf(scoreLine(outcome)))
            }
        },
    )
}

@Composable
private fun scoreLine(outcome: TestOutOutcome): String {
    val locale = currentLocale()
    return pluralStringResource(
        R.plurals.moment_score,
        outcome.correct,
        formatNumber(outcome.correct.toDouble(), locale),
        formatNumber(outcome.total.toDouble(), locale),
    )
}

private const val PERCENT = 100
