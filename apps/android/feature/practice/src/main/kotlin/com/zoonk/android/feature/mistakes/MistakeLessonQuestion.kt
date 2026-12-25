package com.zoonk.android.feature.mistakes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.activities.BarActionSlot
import com.zoonk.android.feature.activities.LocalBarActionSlot
import com.zoonk.android.feature.activities.LocalCanvasQuestion
import com.zoonk.android.feature.activities.PlacedAction
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.rememberCanvasQuestion
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.TakeDispute
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.disputeNote
import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.guide.GuideActions
import com.zoonk.android.feature.guide.GuideScreen
import com.zoonk.android.feature.guide.GuideWork
import com.zoonk.android.feature.guide.GuidedTurn
import com.zoonk.android.feature.player.HeardWords
import com.zoonk.android.feature.player.LessonExplain
import com.zoonk.android.feature.player.LessonVerdict
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.ResultNext
import com.zoonk.android.feature.player.ShownVerdict
import com.zoonk.android.feature.player.actionLabel
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.guided
import com.zoonk.android.feature.player.engine.isMatchBoard
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.explains
import com.zoonk.android.feature.player.language.PromptAudioBarButton
import com.zoonk.android.feature.player.language.PromptAudioEffect
import com.zoonk.android.feature.player.language.rememberLessonLanguage
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.player.shownVerdict
import com.zoonk.android.feature.player.steps.FillingColumn
import com.zoonk.android.feature.player.steps.LocalBoardMisses
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.SpokenRecordAction
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.StepKeys
import com.zoonk.android.feature.player.steps.StepView
import com.zoonk.android.feature.player.steps.drawsTurn
import com.zoonk.android.feature.player.steps.fillsPage
import com.zoonk.android.feature.player.steps.hasPassage
import com.zoonk.android.feature.player.steps.lessonBarNote
import com.zoonk.android.feature.player.steps.recordsInBar
import com.zoonk.android.feature.player.steps.rememberBoardMisses
import com.zoonk.android.feature.player.steps.standaloneCheck
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.practice.DrillStage
import com.zoonk.android.feature.practice.IdeasAskButton
import com.zoonk.android.feature.practice.NotSure
import com.zoonk.android.feature.practice.PAGE_PADDING
import com.zoonk.android.feature.practice.PAGE_SPACING
import com.zoonk.android.feature.practice.RunFrame
import com.zoonk.android.feature.practice.RunMeter
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.RunVerdict
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.ideasHelp
import com.zoonk.android.feature.practice.notSureOffer
import com.zoonk.android.feature.questions.AnswerFeedback
import com.zoonk.android.feature.questions.DrillAnswerNotes
import com.zoonk.android.feature.questions.DrillIdeas
import com.zoonk.android.feature.questions.DrillLessonLink
import com.zoonk.android.feature.questions.DrillNote
import com.zoonk.android.feature.questions.DrillStartButton
import com.zoonk.android.feature.questions.MistakeNote
import com.zoonk.android.feature.questions.NotSureButton
import com.zoonk.android.feature.questions.hasDrillAnswerNotes
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.VerdictExplainActions
import com.zoonk.android.ui.components.VerdictExplainSheet
import com.zoonk.android.ui.components.VerdictSave
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.android.ui.components.focusReadingAction
import com.zoonk.android.ui.components.taskOption
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.MistakePracticeProgress.Verdict

@Composable
internal fun MistakeSegments(state: PracticeState) {
    val earlier =
        state.read.progress.map {
            when {
                it.disputed -> TaskSegment.Done
                it.verdict == Verdict.RIGHT -> TaskSegment.Right
                it.verdict == Verdict.WRONG -> TaskSegment.Wrong
                else -> TaskSegment.Done
            }
        }
    RunMeter(
        state.place,
        earlier.size + state.read.tasks.size,
        earlier +
            state.read.tasks.indices.map { index ->
                val answer = state.run.answers[index]
                when {
                    answer == null -> if (index == state.run.index) TaskSegment.Current else TaskSegment.Ahead
                    answer.blank -> TaskSegment.Done
                    answer.isCorrect -> TaskSegment.Right
                    else -> TaskSegment.Wrong
                }
            },
    )
}

@Composable
internal fun MistakeLessonQuestion(
    state: PracticeState,
    task: MistakePracticeTask.Lesson,
    viewModel: MistakePracticeViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val lesson = state.lesson ?: return
    val screen = lesson.screen()
    val stepKeys = remember { StepKeys() }
    val barAction = remember(state.run.index) { BarActionSlot() }
    val canvasQuestion = rememberCanvasQuestion(state.run.index)
    val actions =
        object : StepActions {
            override fun editPractice(
                stepId: String,
                key: String,
                value: String,
            ) = viewModel.editPractice(stepId, key, value)

            override fun select(answer: LessonAnswer?) = viewModel.selectLesson(answer)

            override fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = stepKeys.takePicks(pick)

            override fun takeNumberKeys(keys: ((Int) -> Boolean)?) = stepKeys.takeNumbers(keys)

            override fun runPrimary() {
                val current = viewModel.state.value ?: return
                val primary = current.lesson?.screen()?.primary
                when {
                    current.run.stage == DrillStage.Ideas -> viewModel.startDrill()
                    current.run.phase is RunPhase.Checked -> viewModel.next(current.read.questions)
                    primary?.enabled != true -> Unit
                    else -> viewModel.checkLesson()
                }
            }

            override fun dontKnow(stepId: String) = viewModel.checkLesson(dontKnow = true)

            override fun explainFirst() = Unit

            override val cantTalk get() = viewModel.cantTalk

            override fun setCantTalk(chosen: Boolean) = viewModel.setCantTalk(chosen)

            override val cantListen get() = viewModel.cantListen

            override fun setCantListen(chosen: Boolean) = viewModel.setCantListen(chosen)

            override suspend fun gradeSpoken(
                stepId: String,
                recording: VoiceRecording,
            ): GradeOutcome<Unit> = viewModel.gradeSpoken(task, recording)

            override fun exampleLine(stepId: String): Resource<String>? = null
        }
    val ideas = state.run.stage == DrillStage.Ideas
    val openLesson: (String) -> Unit = { lessonId -> navigator.open(AppRoute.Lesson(lessonId)) }
    val saveReport = rememberSaveFailureReport(app, "mistake-practice")
    val checked = state.run.phase is RunPhase.Checked
    val primary = screen.primary
    val placed = barAction.placed
    val primaryLabel = primary?.label?.actionLabel() ?: R.string.practice_continue
    val skipping = (state.run.phase as? RunPhase.Checking)?.sender == AnswerSender.NotSure
    val offer =
        notSureOffer(
            task.drill,
            task.step.isMatchBoard || task.step.kind in listOf(StepKind.TypedAnswer, StepKind.SpokenAnswer, StepKind.FillBlank),
        )
    val records = !checked && lesson.phase != LessonPhase.Checking && recordsInBar(task.step, lesson, actions)
    val language = rememberLessonLanguage(task.language, task.targetLanguage, app.speech)
    val promptStep = task.step.takeIf { viewModel.todayChoicesRead && !ideas }
    val boardMisses = rememberBoardMisses(state.run.index)
    language.prompt?.let { PromptAudioEffect(promptStep, lesson, viewModel.cantTalk, viewModel.cantListen, it) }
    val ask: @Composable () -> Unit = {
        if (ideas) {
            task.drill.lesson?.let { IdeasAskButton(it, app, navigator) }
        } else if (task.tutorAvailable) {
            val given = lesson.answers[task.step.id] ?: lesson.results[task.step.id]?.answerText?.let(LessonAnswer::Spoken)
            val answer = given?.toApi().takeIf { state.lessonGrade?.lessonResult?.checked == true }
            val scope =
                if (answer != null) {
                    TutorScope.Answer(task.lessonId, task.step.id, task.step.position + 1, answer, task.mistakeId)
                } else {
                    TutorScope.Step(task.lessonId, task.step.id, task.step.position + 1, task.mistakeId)
                }
            TutorAskButton(scope, app, navigator, quote = task.missedQuestion)
        }
    }
    val guided = lesson.guided
    if (guided != null && !ideas) {
        val report =
            task.step.id
                .toUuidOrNull()
                ?.let { rememberReportProblem(app, FeedbackTarget("mistake-practice", FeedbackSubmissionContext.ContentKind.STEP, it)) }
        key(state.run.index) {
            GuideScreen(
                step = task.step,
                shown = guided,
                title = stringResource(R.string.mistakes_practice_title),
                draft = lesson.practiceWork,
                isSending = lesson.phase == LessonPhase.Checking,
                canLeaveBack = false,
                actions = remember(viewModel, task.step.id) { MistakeGuideActions(viewModel, task.step.id) },
                navigator = navigator,
                onClose = viewModel::leave,
                menu = {
                    TaskBlockMenu(LocalStudyBlockSkip.current, other = report?.let { { close -> ReportProblemItem(it, close) } })
                },
                progress = { MistakeSegments(state) },
                ask = ask,
                failure =
                    if (state.run.phase == RunPhase.AnswerFailed) {
                        { SaveErrorText(state.run.saveFailures, onRetry = viewModel::retryLesson, onReport = saveReport::open) }
                    } else {
                        null
                    },
            )
        }
        return
    }
    val shown = lesson.shownVerdict(viewModel.cantTalk, viewModel.cantListen)
    val disputed = state.run.index in state.disputed
    val graded = (state.run.phase as? RunPhase.Checked)?.takeUnless { disputed }
    val notSure = state.lessonGrade?.lessonResult?.checked == false && state.lessonGrade.answerId != null && !disputed
    val drillNotes = !disputed && hasDrillAnswerNotes(task.drill, notSure, state.lessonGrade?.trap)
    val mistakeNote = graded?.feedback?.takeIf { it.fixedCount > 1 || it.requiresLaterDay }
    val verdict =
        practiceVerdict(
            shown,
            graded?.feedback,
            index = state.run.index,
            language = task.language,
            targetLanguage = language.languages.target,
            dispute = state.dispute,
            onDispute = viewModel::disputeTake,
            onSendRecording = viewModel::sendTakeRecording,
            boardMisses = boardMisses.value,
            notes =
                if (drillNotes || mistakeNote != null) {
                    {
                        if (drillNotes) DrillAnswerNotes(task.drill, notSure = notSure, trap = state.lessonGrade?.trap)
                        mistakeNote?.let { MistakeNote(it) }
                    }
                } else {
                    null
                },
            onContinue = actions::runPrimary,
            ask = ask,
        )
    RunFrame(
        help = ideasHelp(state.run, task.drill, app, navigator),
        title = stringResource(R.string.mistakes_practice_title),
        question = null,
        hasPassage = !ideas && task.step.hasPassage,
        fillsPage = !ideas && task.step.fillsPage,
        place = state.place,
        app = app,
        onClose = viewModel::leave,
        mainAction = actions::runPrimary,
        singlePage = !ideas && task.step.standaloneCheck,
        spreads = ideas || task.step.drawsTurn,
        report =
            if (ideas) {
                null
            } else {
                task.step.id
                    .toUuidOrNull()
                    ?.let { FeedbackTarget("mistake-practice", FeedbackSubmissionContext.ContentKind.STEP, it) }
            },
        progress = { MistakeSegments(state) },
        note =
            when {
                ideas -> null
                checked -> disputeNote(state.dispute)
                else -> lessonBarNote(task.step, lesson, actions)
            },
        // As in the lesson, a number key picks what the screen shows while the learner answers.
        onNumberKey = { index ->
            !ideas && !checked && lesson.phase == LessonPhase.Playing && stepKeys.press(task.step, index, lesson, actions::select)
        },
        actions = {
            if (ideas) {
                TaskActions(ask = ask) { width ->
                    DrillLessonLink(task.drill, openLesson)
                    DrillStartButton(viewModel::startDrill, width.focusReadingAction())
                }
            } else {
                if (state.run.phase == RunPhase.AnswerFailed) {
                    SaveErrorText(
                        state.run.saveFailures,
                        onRetry = viewModel::retryLesson,
                        onReport = saveReport::open,
                    )
                }
                TaskActions(ask = ask) { width ->
                    if (checked && task.step.practice != null && state.lessonGrade?.answerId != null) {
                        OutlinedButton(onClick = viewModel::repeatPractice, modifier = Modifier.taskOption()) {
                            Text(stringResource(R.string.player_action_try_again))
                        }
                    } else if (!checked && offer != null && task.step.practice == null) {
                        NotSureButton(
                            onClick = { viewModel.checkLesson(dontKnow = true) },
                            enabled = lesson.phase != LessonPhase.Checking,
                            busy = skipping,
                            focusableWhenDisabled = lesson.phase == LessonPhase.Checking,
                            dontKnowYet = offer == NotSure.DontKnowYet,
                        )
                    }
                    language.prompt?.let { PromptAudioBarButton(task.step, lesson, actions, it) }
                    if (records) {
                        SpokenRecordAction(task.step, actions, width)
                    } else if (placed != null) {
                        PlacedAction(placed, width)
                    } else {
                        Button(
                            onClick = actions::runPrimary,
                            modifier = if (checked || lesson.phase == LessonPhase.Checking) width.focusOnShow() else width,
                            enabled = checked || (primary?.enabled == true && lesson.phase != LessonPhase.Checking),
                            busy = lesson.phase == LessonPhase.Checking && !skipping,
                            focusableWhenDisabled = lesson.phase == LessonPhase.Checking,
                            trailingIcon = enterHint(),
                        ) {
                            Text(stringResource(primaryLabel))
                        }
                    }
                }
            }
        },
        verdict = verdict,
    ) { part, _, _ ->
        CompositionLocalProvider(
            LocalLessonSpeech provides app.speech,
            LocalCodeSandbox provides app.codeSandbox,
            LocalCodeRuns provides app.codeRuns,
            LocalBoardMisses provides boardMisses,
            LocalCanvasQuestion provides canvasQuestion,
            LocalOptionKeys provides true,
            LocalBarActionSlot provides barAction,
        ) {
            if (ideas) {
                if (part.showsScreen) DrillIdeas(task.drill)
                return@CompositionLocalProvider
            }
            FillingColumn(
                (if (part.showsTurn) Modifier.focusOnShow() else Modifier)
                    .heightIn(min = LocalStepViewHeight.current ?: 0.dp)
                    .padding(bottom = LESSON_BANK_GAP - PAGE_PADDING),
                PAGE_SPACING,
            ) {
                if (part.showsScreen && !task.drill.isIdeaFirst) {
                    DrillNote(task.drill, openLesson)
                }
                key(lesson.rounds[task.step.id]) {
                    StepView(task.step, lesson, screen, actions, navigator, language, part, writingOptions = false)
                }
                if (part.showsTurn) HeardWords(lesson, task.step, state.dispute?.localTake)
            }
        }
    }
}

private class MistakeGuideActions(
    private val viewModel: MistakePracticeViewModel,
    private val stepId: String,
) : GuideActions {
    override fun change(
        waits: Boolean,
        change: (GuidedTurn) -> GuideWork?,
    ) {
        val work =
            viewModel.state.value
                ?.lesson
                ?.guided
                ?.let(change) ?: return
        viewModel.editPractice(stepId, GuideWork.KEY, work.encode())
    }

    override fun edit(
        name: String,
        value: String,
    ) = viewModel.editPractice(stepId, name, value)

    override fun back() = viewModel.previousTurn()

    override fun next() = viewModel.nextTurn()
}

/** The lesson's gap between a word bank and the actions under it. */
private val LESSON_BANK_GAP = 16.dp

/**
 * The lesson's verdict in the notebook's bar (main's `PracticeVerdict`), with the notebook's own mark at its line's end, and
 * Explain over the run for the rest: the lesson's Explain, then the screen's [notes]. Its foot is the way back, [onContinue]
 * and the buddy's [ask].
 */
@Composable
internal fun practiceVerdict(
    shown: ShownVerdict?,
    feedback: AnswerFeedback?,
    index: Int,
    language: String,
    targetLanguage: String,
    dispute: TakeDispute?,
    onDispute: () -> Unit,
    onSendRecording: () -> Unit,
    boardMisses: (@Composable () -> Unit)?,
    notes: (@Composable () -> Unit)?,
    onContinue: () -> Unit,
    ask: @Composable () -> Unit,
): RunVerdict? {
    var explaining by rememberSaveable { mutableStateOf<Int?>(null) }
    var seen by rememberSaveable { mutableStateOf<Int?>(null) }
    val row = remember { FocusRequester() }
    shown ?: return null
    val arrives = remember(index) { seen != index }
    SideEffect { seen = index }
    val explains = !shown.result.disputed && (notes != null || shown.explains(language, boardMisses != null, recap = false))
    val save =
        when {
            feedback == null -> null
            feedback.fixedCount > 0 && shown.result.isCorrect -> VerdictSave.Fixed
            feedback.requiresLaterDay -> VerdictSave.Later
            feedback.savedToNotebook -> VerdictSave.Saved
            else -> null
        }

    if (explains && explaining == index) {
        val close: () -> Unit = {
            explaining = null
            row.requestFocus()
        }
        VerdictExplainSheet(
            onDismiss = close,
            actions = {
                VerdictExplainActions(onBack = close, ask = ask) { width ->
                    Button(
                        onClick = {
                            explaining = null
                            onContinue()
                        },
                        modifier = width,
                    ) { Text(stringResource(R.string.practice_continue)) }
                }
            },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
                LessonExplain(shown, boardMisses, recap = {}, explainAnswer = {}, targetLanguage = targetLanguage)
                notes?.invoke()
            }
        }
    }

    return RunVerdict(shown.tone, arrives, shown.result.isCorrect.takeIf { shown.result.checked }) {
        LessonVerdict(
            shown,
            next = ResultNext(save = save, willReturn = false),
            hyperdriveStreak = null,
            language = language,
            onExplain = if (explains) ({ explaining = index }) else null,
            explainFocus = row,
            dispute = dispute,
            onDispute = onDispute,
            onSendRecording = onSendRecording,
        )
    }
}
