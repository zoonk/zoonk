package com.zoonk.schools.student.practice

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.getOrNull
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.rememberAnswerCues
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.feature.practice.AnswerActions
import com.zoonk.android.feature.practice.Draft
import com.zoonk.android.feature.practice.FinishReady
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunAround
import com.zoonk.android.feature.practice.RunMeter
import com.zoonk.android.feature.practice.RunPages
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.RunQuestion
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.answerAction
import com.zoonk.android.feature.practice.answerFor
import com.zoonk.android.feature.practice.checked
import com.zoonk.android.feature.practice.questionRunVerdict
import com.zoonk.android.feature.practice.rememberDraft
import com.zoonk.android.feature.practice.segments
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.Practice
import com.zoonk.schools.navigation.PracticePage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.signing.SignButton
import com.zoonk.schools.student.signing.Signed
import com.zoonk.schools.student.signing.rememberSigning
import com.zoonk.schools.student.signing.wordsOf
import com.zoonk.schools.student.study.NotRead
import com.zoonk.schools.student.study.StudyEnd
import com.zoonk.schools.student.study.StudyMenu
import com.zoonk.schools.student.study.goOn
import com.zoonk.schools.student.study.page
import com.zoonk.android.R as ZoonkR

@Composable
internal fun PracticeScreen(
    page: PracticePage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { PracticeViewModel(page.assignmentId, app.practices) }
    val state by model.practice.collectShown()
    val onPath by remember { app.students.nextStop(page.assignmentId) }.collectShown()
    val close: () -> Unit = { navigator.back() }
    val finished = model.finished
    val played = model.played
    val run = model.run
    LaunchedEffect(state) { (state as? LoadState.Loaded)?.let { model.begin(it.value) } }
    TrackQuestionTime(model.clock)

    when {
        finished != null -> {
            StudyEnd(played?.title.orEmpty(), finished, navigator, close) { main ->
                if (finished.wrong > 0) {
                    OutlinedButton(onClick = model::again) { Text(stringResource(ZoonkR.string.practice_try_again)) }
                }
                val next = onPath.value?.next
                if (next != null) {
                    Button(onClick = { navigator.goOn(next.page) }, modifier = main) { Text(stringResource(R.string.school_study_next)) }
                } else {
                    Button(onClick = close, modifier = main) { Text(stringResource(ZoonkR.string.player_done)) }
                }
            }
        }

        played == null || run == null -> {
            NotRead(state, model.practice, navigator, close)
        }

        else -> {
            PlayedPractice(played, run, model, app, navigator, close)
        }
    }
}

private val WORDS = TrueFalseWords.TrueFalse

@Composable
private fun PlayedPractice(
    practice: Practice,
    run: QuestionRun,
    model: PracticeViewModel,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
) {
    val questions = practice.questions
    val question = questions.getOrNull(run.index)
    var saved by rememberDraft()
    val draft = saved.answerFor(run.index, question)
    val verdict = questionRunVerdict(run.checked(question, WORDS), run.index, { model.next(questions) }, ask = null)
    val signing = rememberSigning(practice.signed?.signing, app)
    val words = practice.signed.wordsOf(question)
    val isEnding = run.phase == RunPhase.FinishReady || run.phase == RunPhase.Finishing || run.phase == RunPhase.FinishFailed

    Signed(signing, words) {
        RunPages(
            RunAround(
                title = { LessonTitle(practice.title) },
                menu = {
                    SignButton(signing, words)
                    StudyMenu(navigator, own = it, signing = signing)
                },
                sounds = { isCorrect, place -> rememberAnswerCues(app.sounds, silent = false, isCorrect, place) },
            ),
            question = question,
            place = run.index,
            onClose = onClose,
            mainAction = if (isEnding) model::finish else answerAction(questions, question, run, draft, model),
            progress = { RunMeter(run.index, questions.size, segments(questions, run)) },
            actions = {
                if (isEnding) {
                    FinishActions(run, model::finish)
                } else if (question != null) {
                    AnswerActions(questions, question, run, draft, model, ask = null, openLesson = {}, onReportSaveFailure = null)
                }
            },
            closeHint = stringResource(ZoonkR.string.practice_leave_saved),
            verdict = verdict,
        ) { part, inlineSet, _ ->
            if (isEnding) {
                if (part.showsScreen) FinishReady()
            } else if (question != null) {
                RunQuestion(
                    questions = questions,
                    run = run,
                    question = question,
                    controls = model,
                    words = WORDS,
                    speech = app.speech,
                    openLesson = {},
                    part = part,
                    inlineSet = inlineSet,
                    draft = draft,
                    onDraft = { answer -> saved = Draft(run.index, question.itemId, answer) },
                )
            }
        }
    }
}

@Composable
private fun FinishActions(
    run: QuestionRun,
    onFinish: () -> Unit,
) {
    val hasFailed = run.phase == RunPhase.FinishFailed
    if (hasFailed) SaveErrorText(run.saveFailures, onReport = null, onReconnect = onFinish)
    TaskActions { main ->
        Button(onClick = onFinish, modifier = main.focusOnShow(), busy = run.phase == RunPhase.Finishing) {
            Text(stringResource(if (hasFailed) ZoonkR.string.practice_try_again else ZoonkR.string.practice_finish))
        }
    }
}
