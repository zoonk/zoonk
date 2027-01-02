package com.zoonk.android.feature.practice.block

import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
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
import com.zoonk.android.feature.mistakes.LESSON_BANK_GAP
import com.zoonk.android.feature.mistakes.practiceVerdict
import com.zoonk.android.feature.player.HeardWords
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.actionLabel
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
import com.zoonk.android.feature.practice.PAGE_PADDING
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
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.focusOnShow

/**
 * Main's `BlockScreen`: one question of a block, played on a lesson's own screen, so a Review plays like a lesson. The question's
 * place in the run, its segment and its result stay the question's.
 */
@Composable
internal fun BlockScreenStep(
    read: BlockQuestions,
    run: QuestionRun,
    state: ScreenState,
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    val step = state.step
    val lesson = state.lesson
    val answered = state.result != null
    val screen = lesson.screen()
    val stepKeys = remember { StepKeys() }
    val actions =
        object : StepActions {
            override fun select(answer: LessonAnswer?) = viewModel.selectOnScreen(answer)

            override fun takeKeyPicks(pick: ((LessonAnswer?) -> Unit)?) = stepKeys.takePicks(pick)

            override fun takeNumberKeys(keys: ((Int) -> Boolean)?) = stepKeys.takeNumbers(keys)

            override fun runPrimary() {
                val current = viewModel.screen.value ?: return
                val primary = current.lesson.screen().primary
                when {
                    current.result != null -> viewModel.screenDone()
                    primary?.enabled == true -> viewModel.checkScreen()
                }
            }

            override fun showLine(stepId: String) = viewModel.showLine(stepId)

            override fun dontKnow(stepId: String) = Unit

            override fun explainFirst() = Unit

            override val cantTalk get() = viewModel.cantTalk

            override fun setCantTalk(chosen: Boolean) = viewModel.setCantTalk(chosen)

            override val cantListen get() = viewModel.cantListen

            override fun setCantListen(chosen: Boolean) = viewModel.setCantListen(chosen)

            override suspend fun gradeSpoken(
                stepId: String,
                recording: VoiceRecording,
            ): GradeOutcome<Unit> = viewModel.gradeOnScreen(recording)

            override fun exampleLine(stepId: String): Resource<String>? = null
        }
    val checking = lesson.phase == LessonPhase.Checking
    val records = !answered && !checking && recordsInBar(step, lesson, actions)
    val language = rememberLessonLanguage(state.screen.language, state.screen.targetLanguage, app.speech)
    val boardMisses = rememberBoardMisses(run.index)
    val saveReport = rememberSaveFailureReport(app, "question-block")
    language.prompt?.let {
        PromptAudioEffect(step.takeIf { viewModel.todayChoicesRead }, lesson, viewModel.cantTalk, viewModel.cantListen, it)
    }
    val verdict =
        practiceVerdict(
            lesson.shownVerdict(viewModel.cantTalk, viewModel.cantListen),
            feedback = null,
            index = run.index,
            language = state.screen.language,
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
        progress = { RunMeter(run.index, read.questions.size, segments(read.questions, run)) },
        note = if (answered) null else lessonBarNote(step, lesson, actions),
        onNumberKey = { index ->
            !answered && lesson.phase == LessonPhase.Playing &&
                stepKeys.press(step, index, lesson, actions::select)
        },
        actions = {
            if (state.failures > 0 &&
                !checking
            ) {
                SaveErrorText(state.failures, onRetry = viewModel::checkScreen, onReport = saveReport::open)
            }
            TaskActions { width ->
                language.prompt?.let { PromptAudioBarButton(step, lesson, actions, it) }
                if (records) {
                    SpokenRecordAction(step, actions, width)
                } else {
                    Button(
                        onClick = actions::runPrimary,
                        modifier = if (answered || checking) width.focusOnShow() else width,
                        enabled = answered || (screen.primary?.enabled == true && !checking),
                        busy = checking,
                        focusableWhenDisabled = checking,
                        trailingIcon = enterHint(),
                    ) {
                        val label = screen.primary?.label?.actionLabel() ?: R.string.practice_check
                        Text(stringResource(if (answered) R.string.practice_continue else label))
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
                (if (part.showsTurn) Modifier.focusOnShow() else Modifier)
                    .heightIn(min = LocalStepViewHeight.current ?: 0.dp)
                    .padding(bottom = LESSON_BANK_GAP - PAGE_PADDING),
                PAGE_SPACING,
            ) {
                StepView(step, lesson, screen, actions, navigator, language, part, writingOptions = false)
                if (part.showsTurn) HeardWords(lesson, step, state.take)
            }
        }
    }
}
