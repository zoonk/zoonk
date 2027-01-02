package com.zoonk.schools.student.tests

import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.input.then
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceAtLeast
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.player.PreloadPictures
import com.zoonk.android.feature.player.steps.HeardQuestion
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.heardPictures
import com.zoonk.android.feature.practice.RunAround
import com.zoonk.android.feature.practice.RunHeader
import com.zoonk.android.feature.practice.RunMeter
import com.zoonk.android.feature.practice.RunPages
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.picks
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.centeredTaskColumn
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeTestToTakeOutput
import com.zoonk.schools.api.models.SeeTestToTakeOutput.State
import com.zoonk.schools.api.models.SignedQuestions
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.OwnTestPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.TestResultPage
import com.zoonk.schools.student.signing.SignButton
import com.zoonk.schools.student.signing.Signed
import com.zoonk.schools.student.signing.rememberSigning
import com.zoonk.schools.student.signing.wordsOf
import com.zoonk.schools.student.study.NotRead
import com.zoonk.schools.student.study.StudyLabel
import com.zoonk.schools.student.study.StudyMenu
import com.zoonk.schools.student.study.StudyStop
import com.zoonk.schools.student.study.ToToday
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.seconds
import com.zoonk.android.R as ZoonkR

/** A student's test on their own phone. */
@Composable
internal fun OwnTestScreen(
    page: OwnTestPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { OwnTestViewModel(page.assignmentId, app.ownTests, app.sessions) }
    val state by model.test.collectShown()
    val read = (state as? LoadState.Loaded)?.value
    val close: () -> Unit = { navigator.back() }
    VisitOf(model.visit)
    ActOn(model.failed) { app.snackbars.show(ZoonkR.string.suggestion_save_failed) }
    LaunchedEffect(read) { read?.let(model::take) }

    val run = model.run
    val isHeard = read?.shown?.isHeard == true
    val results = { navigator.open(TestResultPage(page.assignmentId, read?.shown?.title.orEmpty())) }
    when {
        model.isOver -> {
            Stopped(
                if (model.hasLost) State.CLOSED else State.DONE,
                seesResults = read?.shown?.seesResults == true,
                isHeard,
                navigator,
                close,
                results,
            )
        }

        run != null -> {
            TakenTest(run, isHeard, read?.shown?.signed, model, app, navigator, close)
        }

        read == null -> {
            NotRead(state, model.test, navigator, close)
        }

        read.shown.state != State.OPEN -> {
            Stopped(read.shown.state, read.shown.seesResults, isHeard, navigator, close, results)
        }

        read.open == null -> {
            StartTest(read.shown, model, navigator, close)
        }

        else -> {
            TaskScaffold(onClose = close, reserveActions = true) { bars -> PageLoading(Modifier.padding(bars)) }
        }
    }
}

/** What stands where the questions would be: before its time, after it, or once it's handed in. */
@Composable
private fun Stopped(
    state: State,
    seesResults: Boolean,
    isHeard: Boolean,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    onSeeResults: () -> Unit,
) {
    val (icon, title) =
        when (state) {
            State.EARLY -> ZoonkR.drawable.ic_calendar_month to R.string.school_test_early
            State.DONE -> ZoonkR.drawable.ic_check to ZoonkR.string.mock_handed_in
            else -> ZoonkR.drawable.ic_lock to R.string.school_test_closed
        }
    StudyStop(icon, stringResource(title), navigator, onClose) { main ->
        if (state == State.DONE && seesResults) {
            Button(onClick = onSeeResults, modifier = main) { Text(stringResource(R.string.school_test_see_results)) }
        } else {
            ToToday(onClose, main, isHeard)
        }
    }
}

@Composable
private fun StartTest(
    test: SeeTestToTakeOutput,
    model: OwnTestViewModel,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
) {
    val questions = test.questions.toInt()
    val facts =
        listOfNotNull(
            pluralStringResource(R.plurals.school_test_questions, questions, questions),
            test.minutes?.let { stringResource(R.string.school_today_minutes, it.toInt()) },
        )
    TaskScaffold(
        onClose = onClose,
        actions = { StudyMenu(navigator) },
        lonePage = true,
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    Button(onClick = model::start, modifier = main, busy = model.isMoving) {
                        StudyLabel(
                            stringResource(if (test.isAgain) R.string.school_today_try_again else R.string.school_study_start),
                            ZoonkR.drawable.ic_arrow_forward,
                            test.isHeard,
                        )
                    }
                }
            }
        },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .fillMaxSize()
                .verticalScroll(rememberBarScrollState())
                .centeredTaskColumn(),
            Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        ) {
            StepTitle(test.title)
            Text(facts.factsLine(), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

/** How often a screen with a test open says it's there. */
private val BEAT = 20.seconds

@Composable
private fun TakenTest(
    run: RunningTest,
    isHeard: Boolean,
    signed: SignedQuestions?,
    model: OwnTestViewModel,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
) {
    val question = run.question
    val next = model::goOn
    val canGoOn = !run.isFirst || (question != null && question.itemId in run.answers)
    TrackQuestionTime(model.time)
    LifecycleStartEffect(model) { onStopOrDispose { model.pause() } }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(run.workId) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                model.beat()
                delay(BEAT)
            }
        }
    }

    val signing = rememberSigning(signed?.signing, app)
    val words = signed.wordsOf(question)
    var cantListen by rememberSaveable { mutableStateOf(false) }
    PreloadPictures(remember(run.questions) { run.questions.flatMap { it.heardPictures } })
    Signed(signing, words) {
        RunPages(
            RunAround(
                title = { TestClock(run.endsAt, model::timeUp) },
                menu = {
                    SignButton(signing, words)
                    StudyMenu(navigator, own = it, signing = signing)
                },
                sounds = { _, _ -> {} },
            ),
            question = question,
            place = if (run.isFirst) run.asked else run.index,
            onClose = onClose,
            spreads = !isHeard,
            mainAction = if (question == null) model::handIn else next.takeIf { canGoOn },
            progress = { TestProgress(run) },
            actions = { TestActions(run, model, canGoOn, isHeard) },
            note = if (model.isUnsent) ({ OfflineNote() }) else null,
        ) { part, inlineSet, _ ->
            if (question == null) {
                if (part.showsScreen) LastLook(if (run.isFirst) emptyList() else run.answered, isHeard, onOpen = model::open)
            } else if (question.heard != null) {
                if (part.showsTurn) {
                    HeardQuestion(
                        question,
                        question.heard!!,
                        app.speech,
                        picked = run.answers[question.itemId].picks.firstOrNull(),
                        cantListen = cantListen,
                        setCantListen = { cantListen = it },
                    ) { model.say(question, Answer.Choice(it), isTyped = false) }
                }
            } else {
                key(question.itemId) {
                    Zoomed(run.isLarge) {
                        AskedQuestion(
                            question = question,
                            answer = run.answers[question.itemId],
                            part = part,
                            inlineSet = inlineSet,
                            speech = app.speech,
                            onSay = { answer, isTyped -> model.say(question, answer, isTyped) },
                            onNext = next,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TestProgress(run: RunningTest) {
    if (run.isFirst) {
        val label = stringResource(ZoonkR.string.mock_questions)
        RunHeader { Meter(run.asked.toFloat() / run.total.coerceAtLeast(1), height = 4.dp, contentDescription = label) }
        return
    }
    val answered = run.answered
    val segments =
        answered.mapIndexed { index, isAnswered ->
            when {
                index == run.index -> TaskSegment.Current
                isAnswered -> TaskSegment.Done
                else -> TaskSegment.Ahead
            }
        }
    RunMeter(run.index, answered.size, segments, done = answered.count { it })
}

@Composable
private fun TestActions(
    run: RunningTest,
    model: OwnTestViewModel,
    canGoOn: Boolean,
    isHeard: Boolean,
) {
    val isBackShown = !run.isFirst && run.index > 0
    TaskActions(back = if (isBackShown) ({ BackToQuestion { model.open(run.index - 1) } }) else null) { main ->
        if (run.question == null) {
            Button(onClick = model::handIn, modifier = main, busy = model.isMoving) {
                StudyLabel(stringResource(ZoonkR.string.mock_hand_in), ZoonkR.drawable.ic_check, isHeard)
            }
        } else {
            Button(onClick = model::goOn, modifier = main, enabled = canGoOn, busy = model.isMoving) {
                StudyLabel(stringResource(ZoonkR.string.practice_next), ZoonkR.drawable.ic_arrow_forward, isHeard)
            }
        }
    }
}

@Composable
private fun BackToQuestion(onBack: () -> Unit) {
    val label = stringResource(ZoonkR.string.player_back)
    OutlinedButton(
        onClick = onBack,
        modifier = Modifier.semantics { contentDescription = label },
    ) { ButtonIcon(ZoonkR.drawable.ic_arrow_back) }
}

@Composable
private fun OfflineNote() {
    Text(
        stringResource(R.string.school_test_offline),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** A test open until tonight or until Friday has no clock to race: it shows once the end is near. */
private val SHOWN_FOR = 2.hours.inWholeMilliseconds

@Composable
private fun TestClock(
    endsAt: Long?,
    onTimeUp: () -> Unit,
) {
    if (endsAt == null) return
    val timeUp by rememberUpdatedState(onTimeUp)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val left by produceState(leftUntil(endsAt), endsAt, lifecycle) {
        // The school's clock waits for a phone that's locked or in another app, so nothing ends meanwhile.
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                value = leftUntil(endsAt)
                if (value == 0L) break
                // On the clock's own second, however long the frame took.
                delay((value - 1) % 1000 + 1)
            }
            timeUp()
        }
    }
    if (left > SHOWN_FOR) return
    val label = stringResource(ZoonkR.string.mock_time_left_label)
    Text(
        formatClock(left),
        Modifier.semantics { contentDescription = "$label, ${formatClock(left)}" },
        style = MaterialTheme.typography.headlineSmall.withTabularFigures(),
    )
}

private fun leftUntil(endsAt: Long) = (endsAt - SystemClock.elapsedRealtime()).coerceAtLeast(0)

/** Before the last press: each question by its number, the empty ones easy to see and to go back to. */
@Composable
private fun LastLook(
    answered: List<Boolean>,
    isHeard: Boolean,
    onOpen: (Int) -> Unit,
) {
    val blanks = answered.count { !it }
    val words =
        if (blanks >
            0
        ) {
            pluralStringResource(R.plurals.school_test_blank, blanks, blanks)
        } else {
            stringResource(R.string.school_test_all_answered)
        }
    if (!isHeard) {
        StepTitle(words)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            answered.forEachIndexed { index, isAnswered -> QuestionNumber(index + 1, isAnswered) { onOpen(index) } }
        }
        return
    }
    // Its numbers say it all to a child who doesn't read yet.
    Column(
        Modifier.fillMaxWidth().heightIn(min = LocalStepViewHeight.current ?: 0.dp),
        Arrangement.Center,
        Alignment.CenterHorizontally,
    ) {
        Box(
            Modifier.size(1.dp).semantics {
                heading()
                contentDescription = words
            },
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            answered.forEachIndexed { index, isAnswered -> QuestionNumber(index + 1, isAnswered, size = 64.dp) { onOpen(index) } }
        }
    }
}

@Composable
private fun QuestionNumber(
    number: Int,
    isAnswered: Boolean,
    size: Dp = 48.dp,
    onOpen: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val words = stringResource(if (isAnswered) R.string.school_test_question_answered else R.string.school_test_question_blank, number)
    Box(
        Modifier
            .size(size * glyphScale())
            .clip(CircleShape)
            .then(if (isAnswered) Modifier.background(colors.surfaceContainerHigh) else Modifier.border(1.dp, colors.outline, CircleShape))
            .clickable(role = Role.Button, onClick = onOpen)
            .clearAndSetSemantics {
                contentDescription = words
                role = Role.Button
                onClick {
                    onOpen()
                    true
                }
            },
        Alignment.Center,
    ) { Text(number.toString(), style = MaterialTheme.typography.titleMedium.withTabularFigures()) }
}

/** For a student whose paper would be printed larger. */
@Composable
private fun Zoomed(
    isLarge: Boolean,
    content: @Composable () -> Unit,
) {
    val density = LocalDensity.current
    val shown = if (isLarge) Density(density.density * LARGER, density.fontScale) else density
    CompositionLocalProvider(LocalDensity provides shown, content = content)
}

private const val LARGER = 1.3f
