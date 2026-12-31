package com.zoonk.android.feature.skilltest

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.recode
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.player.language.countWords
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.practice.RunColumn
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.RunMaterial
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.rememberOffline
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionAnswer
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.writingAreaColors
import com.zoonk.android.ui.components.writingAreaFocusRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatWholeMinutes
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestQuestion
import com.zoonk.api.models.SkillTestTarget
import kotlinx.coroutines.delay
import kotlinx.serialization.builtins.serializer
import java.util.UUID
import kotlin.math.ceil

@Composable
internal fun SkillTestScreen(
    route: AppRoute.SkillTest,
    app: AppContainer,
    navigator: AppNavigator,
    call: @Composable (SkillTestCall) -> Unit,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    if (signedIn == null) {
        RunLoading(navigator::closeTask)
        return
    }
    if (signedIn.isGuest) {
        SkillTestLogIn(navigator)
        return
    }
    var started by rememberSaveable { mutableStateOf(route.skillTestId) }
    val opened = started
    if (opened == null) {
        SkillTestStart(route, app, navigator) { started = it.toString() }
        return
    }
    val id = remember(opened) { opened.toUuidOrNull() }
    if (id == null) {
        TaskNotFound(navigator)
        return
    }
    Sitting(id, signedIn, app, navigator, call)
}

@Composable
private fun Sitting(
    id: UUID,
    signedIn: SessionState.SignedIn,
    app: AppContainer,
    navigator: AppNavigator,
    call: @Composable (SkillTestCall) -> Unit,
) {
    val test =
        viewModel(key = "skill-test:$id:${signedIn.session.localId}") {
            SkillTestViewModel(
                id,
                app.skillTests,
                app.ownPage,
                app.drafts.open(signedIn.session, "skilltest.text.$id", String.serializer()),
                createSavedStateHandle(),
            )
        }
    LifecycleEventEffect(Lifecycle.Event.ON_START) { test.onReturn() }
    val close = {
        test.saveNow()
        navigator.closeTask()
    }
    val sitting = test.sitting
    when {
        sitting == null && test.openFailure == ApiError.NotFound -> TaskNotFound(navigator)
        sitting == null && test.openFailure != null -> RunLoadFailed(close, onRetry = test::open)
        sitting == null -> RunLoading(close)
        else -> SittingBody(sitting, test, app, navigator, close, call)
    }
}

@Composable
private fun SittingBody(
    sitting: SkillTest,
    test: SkillTestViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
    call: @Composable (SkillTestCall) -> Unit,
) {
    val result = sitting.result
    val conversation = sitting.conversation
    val isGrading = test.busy == SittingPart.Result || test.busy == SittingPart.Talk
    val isSpeaking = sitting.stage == SkillTest.Stage.SPEAKING
    when {
        result != null -> {
            CelebrationScope(play = test.isNews) { SkillTestEnd(sitting, result, test, app, navigator) }
        }

        test.hasTalked || (sitting.isLanguage && isGrading) -> {
            Checking(test, app, onClose)
        }

        test.waitsForResult -> {
            TimeUp(sitting, test, app, onClose)
        }

        sitting.stage == SkillTest.Stage.PAUSED && !test.isTalking -> {
            Stopped(sitting, test, app, onClose)
        }

        sitting.stage == SkillTest.Stage.WRITING && sitting.writing != null -> {
            Writing(sitting, test, app, onClose)
        }

        (isSpeaking || test.isTalking) && conversation != null -> {
            call(
                SkillTestCall(
                    conversation,
                    test.isSilent,
                    onStart = test::onTalk,
                    onStopped = test::readAgain,
                    onEnded = test::endTalk,
                ) { screen ->
                    val shown = remember(sitting) { sitting.copy(stage = SkillTest.Stage.SPEAKING) }
                    val left = screen.secondsLeft
                    SittingFrame(
                        shown,
                        test.deadline,
                        app,
                        onClose,
                        note = screen.note,
                        actions = screen.bar,
                        leaving = screen.leaving,
                        clock = { if (left == null) SittingClock(test.deadline, sitting.secondsLeft) else ClockFace(left) },
                    ) { part, _ ->
                        if (part.showsScreen) {
                            screen.content(this)
                            screen.character?.let { character ->
                                val room = (LocalStepViewHeight.current ?: 0.dp) * CHARACTER_SHARE
                                Box(Modifier.fillMaxWidth().heightIn(min = room), contentAlignment = Alignment.Center) { character() }
                            }
                        }
                    }
                },
            )
        }

        sitting.next != null -> {
            QuestionStage(sitting, requireNotNull(sitting.next), test, app, onClose)
        }

        // A part newer than the build: nothing of it can be drawn, and no answer guessed.
        else -> {
            RunLoadFailed(onClose, onRetry = test::readAgain)
        }
    }
}

@Composable
private fun SendFailure(
    test: SkillTestViewModel,
    app: AppContainer,
) {
    val report = rememberSaveFailureReport(app, SCREEN)
    if (test.failures > 0 && test.busy == null) SaveErrorText(test.failures, test::retry, onReport = report::open)
}

/**
 * One question at a time, as the server hands them out: the next comes with the answer saved, so no device ever holds a
 * question its learner hasn't reached.
 */
@Composable
private fun QuestionStage(
    sitting: SkillTest,
    next: SkillTestQuestion,
    test: SkillTestViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) {
    TrackQuestionTime(test.questionClock)
    val question = remember(next) { next.recode<SkillTestQuestion, Question>() }
    val picked = test.picked
    val sender = test.sender
    val isSending = test.busy == SittingPart.Question
    val isLocked = sender != null
    val isLast = !sitting.isLanguage && sitting.answered + 1 == sitting.total
    val send = picked?.takeUnless { isLocked }?.let { answer -> { test.answer(answer, AnswerSender.Check) } }

    SittingFrame(
        sitting,
        test.deadline,
        app,
        onClose,
        question = question,
        mainAction = send,
        actions = {
            SendFailure(test, app)
            TaskActions { width ->
                NotSureButton(
                    onClick = { test.answer(Answer.DontKnow, AnswerSender.NotSure) },
                    enabled = !isLocked,
                    busy = isSending && sender == AnswerSender.NotSure,
                    focusableWhenDisabled = isSending,
                    dontKnowYet = true,
                )
                Button(
                    onClick = { send?.invoke() },
                    modifier = width,
                    enabled = send != null,
                    busy = isSending && sender == AnswerSender.Check,
                    focusableWhenDisabled = isSending,
                ) { Text(stringResource(if (isLast) R.string.skilltest_see_result else R.string.skilltest_next)) }
            }
        },
    ) { part, inlineSet ->
        key(question.itemId) {
            if (part.showsScreen) {
                RunMaterial(question, app.speech, inlineSet)
            }
            QuestionAnswer(
                question = question,
                words = TrueFalseWords.TrueFalse,
                allowBlank = false,
                check = null,
                draft = picked,
                enabled = !isLocked,
                onAnswer = test::pick,
                onSubmit = { test.answer(it, AnswerSender.Check) },
                part = part,
                focusAnswer = !isLocked,
            )
        }
    }
}

@Composable
private fun Writing(
    sitting: SkillTest,
    test: SkillTestViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) {
    val writing = sitting.writing ?: return
    val text = test.text
    val isSending = test.busy == SittingPart.Writing
    val count = remember(text) { countWords(text.orEmpty()) }
    val needed = writing.words.toInt()
    val isWritten = count >= needed
    val isOffline = rememberOffline(test::saveNow)

    SittingFrame(
        sitting,
        test.deadline,
        app,
        onClose,
        note =
            if (isOffline && test.failures == 0) {
                {
                    Text(
                        "${stringResource(R.string.generation_connection_lost)}. ${stringResource(R.string.skilltest_text_kept)}",
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            } else {
                null
            },
        actions = {
            SendFailure(test, app)
            TaskActions { width ->
                Button(onClick = test::sendText, modifier = width, enabled = isWritten, busy = isSending) {
                    Text(stringResource(R.string.skilltest_next))
                }
            }
        },
    ) { part, _ ->
        if (part.showsScreen) QuestionTitle(writing.prompt, graded = false)
        if (part.showsTurn && text != null) {
            val field = rememberTextFieldState(text)
            field.ObserveEdits(test::write)
            val counted =
                if (isWritten) {
                    pluralStringResource(R.plurals.skilltest_words, count, count)
                } else {
                    val locale = currentLocale()
                    val language = (sitting.target as? SkillTestTarget.SkillTestTargetLanguageLevelValue)?.value?.targetLanguage
                    factsLine(
                        pluralStringResource(R.plurals.skilltest_word_count, needed, formatNumber(count.toDouble(), locale), needed),
                        language?.let { languageName(it, locale) },
                    )
                }
            val answer = stringResource(R.string.skilltest_your_answer)
            // Most of the page is theirs to write on, however much of it the keyboard leaves.
            val room = ((LocalStepViewHeight.current ?: 0.dp) * WRITING_SHARE).coerceAtLeast(WRITING_HEIGHT)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    state = field,
                    maxLength = MAX_LETTERS,
                    modifier =
                        Modifier.fillMaxWidth().heightIn(min = room).semantics {
                            contentDescription = answer
                            stateDescription = counted
                        },
                    readOnly = isSending || test.isOver,
                    colors = writingAreaColors(),
                    focusRing = writingAreaFocusRing(),
                    lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = WRITING_LINES),
                )
                Text(counted, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
internal fun StillPage(
    onClose: () -> Unit,
    bottomBar: (@Composable () -> Unit)?,
    title: @Composable () -> Unit = {},
    progress: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) = TaskScaffold(
    onClose = onClose,
    title = title,
    bottomBar = bottomBar?.let { { TaskActionBar { it() } } },
    lonePage = true,
) { padding ->
    RunColumn(Modifier.padding(padding)) {
        progress?.invoke()
        content()
    }
}

/** Something of ours failed: the time left waits with them, and starts again with their press. */
@Composable
private fun Stopped(
    sitting: SkillTest,
    test: SkillTestViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) {
    val minutes = ceil((sitting.secondsLeft ?: 0) / 60.0).toInt()
    StillPage(
        onClose,
        bottomBar = {
            SendFailure(test, app)
            TaskActions { width ->
                Button(onClick = test::resume, modifier = width, busy = test.busy == SittingPart.Pause) {
                    Text(stringResource(R.string.skilltest_go_on))
                }
            }
        },
    ) {
        TestTitle(skillTestName(sitting.target, sitting.title), stringResource(R.string.skilltest_stopped))
        Column {
            Readout(formatWholeMinutes(minutes, currentLocale()), style = bigNumber())
            Text(
                stringResource(R.string.skilltest_time_left),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

/** The text and the talk being checked: a language test's one wait, after its clock has stopped. */
@Composable
private fun Checking(
    test: SkillTestViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) {
    val hasFailed = test.failures > 0 && test.busy == null
    var share by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(hasFailed) {
        while (!hasFailed) {
            delay(METER_STEP_MS)
            // Closer to the end and never there: how long it takes isn't known.
            share += (METER_END - share) * METER_PACE
        }
    }
    val title = stringResource(R.string.skilltest_checking)
    StillPage(onClose, bottomBar = if (hasFailed) ({ SendFailure(test, app) }) else null) {
        StepTitle(title, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Meter(share, contentDescription = title)
    }
}

/** The clock ran out, here or while they were away: everything saved is in, and the result waits. */
@Composable
private fun TimeUp(
    sitting: SkillTest,
    test: SkillTestViewModel,
    app: AppContainer,
    onClose: () -> Unit,
) = StillPage(
    onClose,
    title = { if (test.isOver) ClockFace(0) },
    progress = { SittingProgress(sitting) },
    bottomBar = {
        SendFailure(test, app)
        TaskActions { width ->
            Button(
                onClick = test::finish,
                modifier = width,
                enabled = !test.owesAnswer,
                busy = test.busy != null,
            ) { Text(stringResource(R.string.skilltest_see_result)) }
        }
    },
) {
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StepTitle(stringResource(if (test.isOver) R.string.skilltest_time_up else R.string.skilltest_everything))
        if (test.lost != null || (!test.owesAnswer && !test.openedOver)) {
            Text(
                stringResource(
                    when (test.lost) {
                        LostPart.Answer -> R.string.skilltest_answer_lost
                        LostPart.Text -> R.string.skilltest_text_lost
                        null -> R.string.skilltest_saved
                    },
                ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

private const val MAX_LETTERS = 4_000
private const val WRITING_LINES = 4
private val WRITING_HEIGHT = 120.dp
private const val WRITING_SHARE = 0.6f
private const val CHARACTER_SHARE = 0.7f
private const val METER_STEP_MS = 100L
private const val METER_END = 0.95f
private const val METER_PACE = 0.01f
