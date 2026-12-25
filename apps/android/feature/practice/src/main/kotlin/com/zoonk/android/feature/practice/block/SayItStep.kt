package com.zoonk.android.feature.practice.block

import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.mistakes.practiceVerdict
import com.zoonk.android.feature.player.HeardWords
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.language.PromptAudioBarButton
import com.zoonk.android.feature.player.language.PromptAudioEffect
import com.zoonk.android.feature.player.language.rememberLessonLanguage
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.shownVerdict
import com.zoonk.android.feature.player.steps.FillingColumn
import com.zoonk.android.feature.player.steps.LocalBoardMisses
import com.zoonk.android.feature.player.steps.LocalStepViewHeight
import com.zoonk.android.feature.player.steps.SpokenRecordAction
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.StepKeys
import com.zoonk.android.feature.player.steps.StepView
import com.zoonk.android.feature.player.steps.lessonBarNote
import com.zoonk.android.feature.player.steps.recordsInBar
import com.zoonk.android.feature.player.steps.rememberBoardMisses
import com.zoonk.android.feature.practice.PAGE_SPACING
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunMeter
import com.zoonk.android.feature.practice.RunPages
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.learnersRun
import com.zoonk.android.feature.practice.segments
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LocalOptionKeys
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.focusOnShow

/** The run's meter with the say-it's segment after the questions. */
@Composable
internal fun BlockSegments(
    read: BlockQuestions,
    run: QuestionRun,
    sayIt: SayItState?,
) {
    if (read.sayIt == null) {
        if (read.questions.isNotEmpty()) RunMeter(run.index, read.questions.size, segments(read.questions, run))
        return
    }
    val said = sayIt?.isCorrect ?: read.sayItAnswered
    val slot =
        when {
            said == true -> TaskSegment.Right
            said == false -> TaskSegment.Wrong
            run.index == read.sayItIndex -> TaskSegment.Current
            else -> TaskSegment.Ahead
        }
    RunMeter(run.index, read.questions.size + 1, segments(read.questions, run) + slot)
}

/**
 * Main's `SayItStep`: a practice or review block's sentence to say out loud, on the lesson's own speaking screen
 * (Record, "I can't talk now"). It becomes the screen's listening version when the learner can't talk today or a
 * spoken answer's check is refused for its help limit.
 */
@Composable
internal fun SayItStep(
    read: BlockQuestions,
    run: QuestionRun,
    state: SayItState,
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    val task = state.task
    val lesson = state.lesson
    val screen = lesson.screen()
    val stepKeys = remember { StepKeys() }
    val actions =
        object : StepActions {
            override fun select(answer: LessonAnswer?) = viewModel.selectSayIt(answer)

            override fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = stepKeys.takePicks(pick)

            override fun takeNumberKeys(keys: ((Int) -> Boolean)?) = stepKeys.takeNumbers(keys)

            override fun runPrimary() {
                val current = viewModel.sayIt.value ?: return
                when {
                    current.answered -> viewModel.sayItDone()

                    current.lesson
                        .screen()
                        .primary
                        ?.enabled == true -> viewModel.checkSayIt()
                }
            }

            override fun dontKnow(stepId: String) = viewModel.selectSayIt(null)

            override fun explainFirst() = Unit

            override val cantTalk get() = viewModel.cantTalk

            override fun setCantTalk(chosen: Boolean) = viewModel.setCantTalk(chosen)

            override val cantListen get() = viewModel.cantListen

            override fun setCantListen(chosen: Boolean) = viewModel.setCantListen(chosen)

            override suspend fun gradeSpoken(
                stepId: String,
                recording: VoiceRecording,
            ): GradeOutcome<Unit> = viewModel.gradeSayIt(recording)

            override fun exampleLine(stepId: String): Resource<String>? = null
        }
    val checking = lesson.phase == LessonPhase.Checking
    val records = !state.answered && !checking && recordsInBar(task.step, lesson, actions)
    val language = rememberLessonLanguage(task.language, task.targetLanguage, app.speech)
    val boardMisses = rememberBoardMisses(run.index)
    val saveReport = rememberSaveFailureReport(app, "question-block")
    language.prompt?.let {
        PromptAudioEffect(task.step.takeIf { viewModel.todayChoicesRead }, lesson, viewModel.cantTalk, viewModel.cantListen, it)
    }
    val verdict =
        practiceVerdict(
            lesson.shownVerdict(viewModel.cantTalk, viewModel.cantListen),
            feedback = null,
            index = run.index,
            language = task.language,
            targetLanguage = language.languages.target,
            dispute = null,
            onDispute = {},
            onSendRecording = {},
            boardMisses = boardMisses.value,
            notes = null,
            onContinue = actions::runPrimary,
            ask = {},
        )

    RunPages(
        learnersRun(blockTitle(read.detail.block), app),
        question = null,
        place = run.index,
        onClose = onClose,
        mainAction = actions::runPrimary,
        progress = { BlockSegments(read, run, state) },
        note = if (state.answered) null else lessonBarNote(task.step, lesson, actions),
        onNumberKey = { index ->
            !state.answered && lesson.phase == LessonPhase.Playing &&
                stepKeys.press(task.step, index, lesson, actions::select)
        },
        actions = {
            if (state.failures > 0 && !checking) SaveErrorText(state.failures, onRetry = viewModel::checkSayIt, onReport = saveReport::open)
            TaskActions { width ->
                language.prompt?.let { PromptAudioBarButton(task.step, lesson, actions, it) }
                if (records) {
                    SpokenRecordAction(task.step, actions, width)
                } else {
                    Button(
                        onClick = actions::runPrimary,
                        modifier = if (state.answered || checking) width.focusOnShow() else width,
                        enabled = state.answered || (screen.primary?.enabled == true && !checking),
                        busy = checking,
                    ) {
                        Text(stringResource(if (state.answered) R.string.practice_continue else R.string.practice_check))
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
            LocalOptionKeys provides true,
        ) {
            FillingColumn(
                (if (part.showsTurn) Modifier.focusOnShow() else Modifier).heightIn(min = LocalStepViewHeight.current ?: 0.dp),
                PAGE_SPACING,
            ) {
                StepView(task.step, lesson, screen, actions, navigator, language, part, writingOptions = false)
                if (part.showsTurn) HeardWords(lesson, task.step, state.take)
            }
        }
    }
}
