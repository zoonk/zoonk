package com.zoonk.android.feature.testout

import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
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
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.placementtest.TestStop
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
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.doneBeats
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.withMissionsDone
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.StatusMessage
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.limitLifted
import com.zoonk.android.ui.components.rememberPressFocus
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.TestOut
import com.zoonk.api.models.TestOutQuestion
import com.zoonk.api.models.TestOutScopeLevel
import kotlinx.coroutines.launch
import java.util.UUID

/**
 * `/test-out/{testOutId}`: a test-out of a chapter or a language level, for the goal in the switcher. An offer's tap
 * opens it by what it covers, which starts it.
 */
@Composable
fun TestOutScreen(
    route: AppRoute.TestOut,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val opened = remember(route.testOutId) { route.testOutId?.toUuid() }
    val subject =
        remember(route.chapterId, route.level) {
            route.chapterId?.toUuid()?.let(TestOutSubject::Chapter)
                ?: TestOutScopeLevel.Level.entries
                    .firstOrNull { it.value == route.level }
                    ?.let(TestOutSubject::Level)
        }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.session
    val summary by app.learnerSummary.summary.collectShown()
    val scope = rememberCoroutineScope()
    val close = navigator::closeTask
    val learner = summary.value

    if (opened == null && subject == null) {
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

    val viewModel =
        viewModel(key = "test-out:$goalId:${route.testOutId}:${route.chapterId}:${route.level}:${signedIn.localId}") {
            TestOutViewModel(
                goalId,
                subject,
                opened,
                app.testOuts,
                app.plans,
                LiveGenerationSource(app.api, signedIn),
                createSavedStateHandle(),
            )
        }
    TrackQuestionTime(viewModel.questionClock)
    val ui by viewModel.ui.collectAsStateWithLifecycle()

    if (ui.nothingToSkip) {
        TestOutNothingToSkip(close)
        return
    }

    val outcome = ui.outcome
    val testOutId = ui.testOutId
    when {
        outcome != null -> TestOutResult(outcome, ui, viewModel, close, navigator::open)
        testOutId == null -> TestOutPreparing(viewModel, ui, title = "", topic = "", navigator)
        else -> TestOutBody(viewModel, testOutId, ui, app, navigator)
    }
}

private fun String.toUuid(): UUID? = runCatching { UUID.fromString(this) }.getOrNull()

/** An offer read before the plan already skipped what it covers: good news, and the way back is the task's close. */
@Composable
internal fun TestOutNothingToSkip(onClose: () -> Unit) {
    TaskScaffold(onClose = onClose, lonePage = true) { padding ->
        StatusMessage(
            icon = R.drawable.ic_check_circle,
            title = stringResource(R.string.testout_nothing_to_skip),
            description = stringResource(R.string.testout_already_skipped),
            modifier = Modifier.padding(padding).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        ) {}
    }
}

/** "Photosynthesis", "Spanish B2": a chapter by its name, a level with its language. */
@Composable
private fun testOutTopic(sitting: TestOut): String {
    val level = sitting.level?.value
    val language = sitting.targetLanguage
    return if (level != null && language != null) {
        "${languageName(language, currentLocale()).replaceFirstChar { it.titlecase(currentLocale()) }} $level"
    } else {
        sitting.chapterTitle.orEmpty()
    }
}

@Composable
private fun TestOutBody(
    viewModel: TestOutViewModel,
    testOutId: UUID,
    ui: TestOutUi,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = viewModel.testOut(testOutId)
    val loaded by resource.collectShown()
    val scope = rememberCoroutineScope()
    val close = navigator::closeTask

    when (val read = loaded) {
        is LoadState.Loaded -> {
            val sitting = read.value
            val topic = testOutTopic(sitting)
            val title = stringResource(R.string.testout_title, topic)
            LaunchedEffect(sitting) { viewModel.begin(sitting) }
            if (sitting.result == null && (sitting.questions.isEmpty() || ui.writing)) {
                TestOutPreparing(viewModel, ui, title, topic, navigator)
            } else {
                val questions = remember(sitting.questions) { sitting.questions.map { it.recode<TestOutQuestion, Question>() } }
                val run =
                    TestOutRunPage(
                        title,
                        topic,
                        sitting.id.toString(),
                        questions,
                        sitting.trueFalseLabels.recode(),
                        sitting.lessonsAhead.toInt(),
                    )
                TestOutQuestions(run, viewModel, ui, app, close)
            }
        }

        is LoadState.Failed -> {
            if (read.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                RunLoadFailed(close, onRetry = { scope.launch { resource.refresh() } })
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
    topic: String,
    navigator: AppNavigator,
) {
    val run by viewModel.run.collectAsStateWithLifecycle()
    val waiting = ui.writing || ui.startFailed || (ui.starting && ui.testOutId == null)
    val shown =
        when {
            ui.writing -> run
            ui.startFailed -> GenerationRun(GenerationRun.Status.Failed, GenerationFailure.NotStarted)
            else -> GenerationRun()
        }
    val failed = shown.status == GenerationRun.Status.Failed
    val focus =
        rememberPressFocus(
            when {
                failed -> "retry"
                waiting -> "wait"
                ui.refused != null -> "limit"
                else -> "start"
            },
        )
    val start = {
        if (waiting) focus.pressInHolder() else focus.press()
        viewModel.start()
    }
    val retryWriting = {
        focus.pressInHolder()
        viewModel.retryWriting()
    }

    val retry = if (ui.writing) retryWriting.takeIf { viewModel.canRestart } else start
    RunPage(
        onClose = navigator::closeTask,
        title = { LessonTitle(title) },
        bottomBar =
            when {
                failed && retry != null -> {
                    {
                        TaskActionBar {
                            TaskActions { width ->
                                Button(onClick = retry, modifier = width.focusMoveTarget(focus.requester)) {
                                    Text(
                                        stringResource(
                                            if (shown.failure ==
                                                GenerationFailure.Connection
                                            ) {
                                                R.string.generation_reconnect
                                            } else {
                                                R.string.generation_try_again
                                            },
                                        ),
                                    )
                                }
                            }
                        }
                    }
                }

                waiting -> {
                    null
                }

                else -> {
                    { TaskActionBar { StartActions(ui, navigator, focus.requester, start) } }
                }
            },
    ) {
        if (waiting) {
            GenerationWait(
                kind = GenerationKind.TestOutQuestions,
                run = shown,
                onRetry = null,
            ) {
                RunIntro(stringResource(R.string.testout_writing_title), titleFocus = focus.requester)
            }
        } else {
            RunIntro(stringResource(R.string.testout_intro_title), stringResource(R.string.testout_intro_detail, topic))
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
                    modifier = width.focusMoveTarget(replacementFocus),
                ) {
                    Text(stringResource(R.string.testout_start))
                }
            }
        }
    }
}

/** What the run shows of its sitting: [title] names the test, [topic] what it covers. */
internal class TestOutRunPage(
    val title: String,
    val topic: String,
    val sittingId: String,
    val questions: List<Question>,
    val words: TrueFalseWords,
    val lessonsAhead: Int,
)

@Composable
internal fun TestOutQuestions(
    page: TestOutRunPage,
    viewModel: TestOutViewModel,
    ui: TestOutUi,
    app: AppContainer,
    onClose: () -> Unit,
) {
    val given = ui.given
    if (given == null) {
        RunLoading(onClose)
        return
    }
    val questions = page.questions
    val label = pluralStringResource(R.plurals.testout_skips_lessons, page.lessonsAhead, page.lessonsAhead).takeIf { page.lessonsAhead > 0 }
    val rule = stringResource(R.string.testout_rule)

    ChoiceQuestionsRun(
        title = page.title,
        questions = questions,
        answered = given,
        words = page.words,
        app = app,
        screen = "test-out",
        askedIn = page.sittingId,
        pending = ui.pending,
        failures = ui.failures,
        onAnswer = { question, answer -> viewModel.answer(questions, question, answer) },
        onRetry = viewModel::retry,
        onClose = onClose,
        stop = TestStop(enabled = !ui.pending, onStop = viewModel::stop),
        hint = { question -> label.takeIf { question == questions.first() } },
        aside = { TestOutAside(page.topic, page.lessonsAhead.takeIf { given > 0 }, rule) },
    )
}

@Composable
private fun TestOutAside(
    topic: String,
    lessonsAhead: Int?,
    rule: String,
) {
    val title = stringResource(R.string.testout_aside_title)
    Column(Modifier.semantics { paneTitle = title }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(painterResource(R.drawable.ic_menu_book), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(topic, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            lessonsAhead?.takeIf { it > 0 }?.let {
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
            undone -> restoredLessonsLine(outcome.skippedLessons)
            !outcome.passed && outcome.skippedLessons == 0 -> stringResource(R.string.testout_not_passed_detail)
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
                withMissionsDone(
                    earnedBeats(
                        Earned(
                            id = "test-out",
                            ceremony = outcome.ceremony,
                            certificates = outcome.certificates,
                            finishedChapter = outcome.finishedChapter?.takeUnless { undone },
                            level = outcome.reached?.level,
                            energy = outcome.reached?.energy,
                        ),
                    ),
                    outcome.missions.doneBeats("test-out"),
                )
            }
        }

    Story(
        beats = earned,
        live = ui.celebrate,
        openingSound = SoundCue.Done,
        onClose = onClose,
        navigate = navigate,
        goalId = outcome.finishedChapter?.goalId,
        onDone = onClose,
        opening = { page ->
            RunFinished(
                title =
                    if (undone) {
                        detail
                    } else {
                        stringResource(
                            when {
                                outcome.passed -> R.string.testout_passed
                                outcome.stoppedEarly -> R.string.testout_stopped
                                else -> R.string.testout_not_passed
                            },
                        )
                    },
                action = stringResource(R.string.testout_continue),
                saving = false,
                onClose = onClose,
                detail = detail.takeUnless { undone },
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
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    MomentReadouts(
                        brainPower = 0,
                        score = if (outcome.stoppedEarly) null else MomentScore(answered = outcome.total, correct = outcome.correct),
                        facts = scoreLines(outcome),
                    )
                    if (outcome.total > 0) {
                        val shown = if (outcome.stoppedEarly) outcome.answered else outcome.correct
                        Meter(share = shown.toFloat() / outcome.total)
                    }
                }
            }
        },
    )
}

private val TestOutOutcome.stoppedEarly: Boolean get() = answered < total

@Composable
private fun scoreLines(outcome: TestOutOutcome): List<String> {
    if (!outcome.stoppedEarly) return emptyList()
    val locale = currentLocale()
    val answered = formatNumber(outcome.answered.toDouble(), locale)
    val total = formatNumber(outcome.total.toDouble(), locale)
    val correct = formatNumber(outcome.correct.toDouble(), locale)
    return listOf(
        stringResource(R.string.testout_answered, answered, total),
        pluralStringResource(R.plurals.testout_right, outcome.correct, correct),
    )
}
