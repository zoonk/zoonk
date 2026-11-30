package com.zoonk.android.feature.practice.block

import androidx.activity.compose.BackHandler
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.android.feature.ceremonies.MomentAfterCeremony
import com.zoonk.android.feature.certificates.naming
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.mindmaps.FinishedChapterMoment
import com.zoonk.android.feature.mindmaps.MindMapReviewScreen
import com.zoonk.android.feature.player.SessionEndActions
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.practice.AnswerActions
import com.zoonk.android.feature.practice.Draft
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunAskButton
import com.zoonk.android.feature.practice.RunFinished
import com.zoonk.android.feature.practice.RunFrame
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.RunQuestion
import com.zoonk.android.feature.practice.RunSegments
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.answerAction
import com.zoonk.android.feature.practice.answerFor
import com.zoonk.android.feature.practice.rememberDraft
import com.zoonk.android.feature.practice.runAccount
import com.zoonk.android.feature.practice.runReportTarget
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.session.CatchUpLine
import com.zoonk.android.feature.session.DayMoment
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.SessionDayProgress
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.feature.session.ownBrainPower
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.session.toDayStep
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockDetail
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun QuestionBlockScreen(
    route: AppRoute.QuestionBlock,
    app: AppContainer,
    navigator: AppNavigator,
) {
    QuestionBlock(
        route.sessionId,
        route.blockId,
        app,
        navigator,
        onClose = navigator::closeTask,
        onLeave = navigator::leaveTaskFor,
    )
}

/**
 * A session's practice or review block played one question at a time (main's `QuestionBlock`), for
 * its own route or a session screen hosting it. [finished] takes the whole screen once the block is
 * done, as main's day moment does.
 */
@Composable
fun QuestionBlock(
    sessionId: String,
    blockId: String,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
    onLeave: (AppRoute) -> Unit,
    finished: (@Composable (StudyBlockCompletion) -> Unit)? = null,
) {
    val key = remember(sessionId, blockId) { blockKey(sessionId, blockId) }
    if (key == null) {
        BackHandler(onBack = onClose)
        TaskNotFound(navigator)
        return
    }
    val viewModel =
        viewModel(
            key = "block:$blockId:${runAccount(app)}",
        ) { QuestionBlockViewModel(key, app.questionBlocks, app.studyOpener, app.focusTests) }
    val skip = studyBlockSkip(app, navigator, key.sessionId, select = { it.id == key.blockId })
    CompositionLocalProvider(LocalStudyBlockSkip provides skip) {
        QuestionBlockContent(viewModel, app, navigator, onClose, onLeave, finished)
    }
}

@Composable
internal fun QuestionBlockContent(
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
    onLeave: (AppRoute) -> Unit,
    finished: (@Composable (StudyBlockCompletion) -> Unit)? = null,
) {
    val loaded by viewModel.block.collectShown()
    val closed by viewModel.closed.collectAsStateWithLifecycle()
    val move by viewModel.sessionMove.collectAsStateWithLifecycle()
    val close = viewModel::close

    BackHandler(onBack = close)
    VisitOf(viewModel.visit)
    LaunchedEffect(closed) { if (closed) onClose() }
    LaunchedEffect(move.leaving) { move.leaving?.let(onLeave) }

    when (val state = loaded) {
        is LoadState.Loaded -> {
            val block = state.value.block
            if (block.maps != null) {
                MapReviewBlock(block, app, navigator, viewModel, close, finished)
                return
            }

            val read = remember(state.value) { viewModel.questions(state.value) }
            LaunchedEffect(read) { viewModel.begin(read.questions) }
            val run by viewModel.state.collectAsStateWithLifecycle()
            run?.let { shown ->
                val phase = shown.phase
                when {
                    phase !is RunPhase.Finished -> {
                        Runner(read, shown, viewModel, app, navigator, close)
                    }

                    finished != null -> {
                        finished(phase.completion)
                    }

                    else -> {
                        BlockFinished(
                            phase.completion,
                            read.detail.isReview,
                            app,
                            viewModel,
                            close,
                            navigator::open,
                        )
                    }
                }
            }
        }

        is LoadState.Failed -> {
            if (state.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                RunLoadFailed(close, onRetry = viewModel::reread)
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
private fun MapReviewBlock(
    block: StudyBlock,
    app: AppContainer,
    navigator: AppNavigator,
    viewModel: QuestionBlockViewModel,
    close: () -> Unit,
    finished: (@Composable (StudyBlockCompletion) -> Unit)?,
) {
    val review = viewModel.mapReviewFinish.value
    val saving by viewModel.mapReviewSaving.collectAsStateWithLifecycle()
    val completion = (review as? MapReviewFinish.Done)?.completion
    if (completion != null) {
        if (finished != null) {
            finished(completion)
        } else {
            BlockFinished(completion, true, app, viewModel, close, navigator::open, showsReadouts = false)
        }
        return
    }

    val session = app.studySessions.day[viewModel.sessionId]
    val day = session.collectShown().value
    val goalId = day.value?.goalId
    val scope = rememberCoroutineScope()
    when {
        goalId != null -> {
            MindMapReviewScreen(
                goalId = goalId,
                blockId = block.id,
                refs = block.maps.orEmpty(),
                app = app,
                navigator = navigator,
                close = close,
                finish = if (block.status == StudyBlock.Status.ACTIVE) viewModel::finishMapReview else null,
                keepPlace = viewModel::keepMapReviewPlace,
                finishing = saving,
                finishFailed = review == MapReviewFinish.Failed,
            )
        }

        day is LoadState.Failed && day.error != ApiError.NotFound -> {
            RunLoadFailed(close, onRetry = { scope.launch { session.refresh() } })
        }

        day is LoadState.Failed || day == LoadState.Empty || day is LoadState.Loaded -> {
            TaskNotFound(navigator)
        }

        else -> {
            RunLoading(close)
        }
    }
}

private fun blockKey(
    sessionId: String,
    blockId: String,
): BlockKey? = runCatching { BlockKey(UUID.fromString(sessionId), UUID.fromString(blockId)) }.getOrNull()

/** The block's result in place of its questions; [completion] null while it saves. [navigate] opens Plus and a finished chapter's map. */
@Composable
internal fun BlockFinished(
    completion: StudyBlockCompletion?,
    review: Boolean,
    app: AppContainer,
    viewModel: QuestionBlockViewModel,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit = {},
    showsReadouts: Boolean = true,
) {
    val move by viewModel.sessionMove.collectAsStateWithLifecycle()
    val onSeePlus = { navigate(AppRoute.Subscription) }

    MomentAfterCeremony(app, completion?.ceremony, completion?.certificates.orEmpty().map { it.naming }, onSeePlus) { buddy ->
        RunFinished(
            title = stringResource(if (review) R.string.practice_done_review else R.string.practice_done_title),
            action = stringResource(R.string.practice_continue),
            saving = completion == null,
            onClose = onClose,
            headerTitle = stringResource(R.string.navigation_today),
            actions =
                completion?.let { done ->
                    {
                        SessionEndActions(
                            move,
                            completed = done.sessionCompleted,
                            canStop = true,
                            onStop = viewModel::stopSession,
                            onContinue = viewModel::continueSession,
                        )
                    }
                },
        ) {
            completion?.let {
                if (showsReadouts) MomentReadouts(it.ownBrainPower, score = MomentScore(it.total.toInt(), it.correct.toInt()))
                CatchUpLine(it.dayProgress.catchUp)
                SessionDayProgress(it)
                DayMoment(it, buddy.look, buddy.name)
                it.finishedChapter?.let { finished -> FinishedChapterMoment(finished, app, navigate) }
            }
        }
    }
}

private val StudyBlockDetail.isReview get() = block.kind == StudyBlock.Kind.REVIEW

@Composable
internal fun Runner(
    read: BlockQuestions,
    run: QuestionRun,
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    val saveReport = rememberSaveFailureReport(app, "question-block")
    val detail = read.detail
    val questions = read.questions
    val question = questions.getOrNull(run.index)
    var saved by rememberDraft()
    val draft = saved.answerFor(run.index, question)

    if (run.phase == RunPhase.Finishing) {
        BlockFinished(null, detail.isReview, app, viewModel, onClose, navigator::open)
        return
    }

    val mainAction: (() -> Unit)? =
        when (run.phase) {
            RunPhase.FinishReady, RunPhase.FinishFailed -> viewModel::finish
            else -> answerAction(questions, question, run, draft, viewModel)
        }

    RunFrame(
        title = blockTitle(detail.block.toDayStep()),
        question = question,
        place = run.index,
        app = app,
        onClose = onClose,
        mainAction = mainAction,
        report = runReportTarget("question-block", question, run),
        progress = { RunSegments(questions, run) },
        actions = { BlockActions(read, run, question, draft, viewModel, app, navigator, onReportSaveFailure = saveReport::open) },
    ) { part, inlineSet, _ ->
        if (run.phase == RunPhase.FinishReady) {
            if (part.showsScreen) FinishReady()
        } else if (question != null) {
            key(run.index) {
                RunQuestion(
                    questions = questions,
                    run = run,
                    question = question,
                    controls = viewModel,
                    app = app,
                    words = detail.trueFalseWords,
                    navigator = navigator,
                    part = part,
                    inlineSet = inlineSet,
                    draft = draft,
                    onDraft = { answer -> saved = Draft(run.index, question.itemId, answer) },
                    netScored = isNetScored(question, detail),
                ) { if ((run.phase as? RunPhase.Checked)?.feedback?.pauseSuggested == true) PauseSuggestion(viewModel) }
            }
        }
    }
}

@Composable
private fun BlockActions(
    read: BlockQuestions,
    run: QuestionRun,
    question: Question?,
    draft: Answer?,
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onReportSaveFailure: () -> Unit,
) {
    when (run.phase) {
        RunPhase.FinishReady -> {
            TaskActions { width ->
                Button(onClick = viewModel::finish, modifier = width) { Text(stringResource(R.string.practice_finish)) }
            }
        }

        RunPhase.FinishFailed -> {
            SaveErrorText(run.saveFailures, onReport = onReportSaveFailure)
            TaskActions { width ->
                Button(onClick = viewModel::finish, modifier = width) { Text(stringResource(R.string.practice_try_again)) }
            }
        }

        else -> {
            question?.let {
                AnswerActions(read.questions, it, run, draft, viewModel, onReportSaveFailure = onReportSaveFailure, ask = {
                    RunAskButton(
                        it,
                        run,
                        read.detail.block.id
                            .toString(),
                        app,
                        navigator,
                    )
                })
            }
        }
    }
}

private val StudyBlockDetail.trueFalseWords: TrueFalseWords
    get() = trueFalseLabels.recode()

/** A swipe capsule scores net; outside capsules, the block says. */
private fun isNetScored(
    question: Question,
    detail: StudyBlockDetail,
): Boolean =
    detail.block.capsules
        .firstOrNull { it.key == question.capsuleKey }
        ?.let { it.format.value == "swipe" }
        ?: detail.block.netScored
