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
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.recode
import com.zoonk.android.data.value
import com.zoonk.android.feature.activities.play.toPlaySet
import com.zoonk.android.feature.feedback.rememberSaveFailureReport
import com.zoonk.android.feature.mindmaps.MapPlace
import com.zoonk.android.feature.player.BlockStory
import com.zoonk.android.feature.player.leaveTaskFor
import com.zoonk.android.feature.practice.AnswerActions
import com.zoonk.android.feature.practice.Draft
import com.zoonk.android.feature.practice.DrillStage
import com.zoonk.android.feature.practice.QuestionRun
import com.zoonk.android.feature.practice.RunAskButton
import com.zoonk.android.feature.practice.RunFinished
import com.zoonk.android.feature.practice.RunFrame
import com.zoonk.android.feature.practice.RunLoadFailed
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.RunQuestion
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.practice.answerAction
import com.zoonk.android.feature.practice.answerFor
import com.zoonk.android.feature.practice.checked
import com.zoonk.android.feature.practice.ideasHelp
import com.zoonk.android.feature.practice.netTally
import com.zoonk.android.feature.practice.questionRunVerdict
import com.zoonk.android.feature.practice.rememberDraft
import com.zoonk.android.feature.practice.runAccount
import com.zoonk.android.feature.practice.runReportTarget
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.TrackQuestionTime
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.feature.session.studyBlockSkip
import com.zoonk.android.feature.story.StoryTask
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.focusOnShow
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockDetail
import com.zoonk.api.models.StudyBlockMapsInner
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun QuestionBlockScreen(
    route: AppRoute.QuestionBlock,
    app: AppContainer,
    navigator: AppNavigator,
    mapReview: @Composable (MapReview) -> Unit,
) {
    QuestionBlock(
        route.sessionId,
        route.blockId,
        app,
        navigator,
        mapReview,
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
    mapReview: @Composable (MapReview) -> Unit,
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
        ) { QuestionBlockViewModel(key, app.questionBlocks, app.todayChoices, app.sessions) }
    val skip = studyBlockSkip(app, navigator) { it.blockId == key.blockId }
    CompositionLocalProvider(LocalStudyBlockSkip provides skip) {
        QuestionBlockContent(viewModel, app, navigator, mapReview, onClose, onLeave, finished)
    }
}

@Composable
internal fun QuestionBlockContent(
    viewModel: QuestionBlockViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    mapReview: @Composable (MapReview) -> Unit,
    onClose: () -> Unit,
    onLeave: (AppRoute) -> Unit,
    finished: (@Composable (StudyBlockCompletion) -> Unit)? = null,
) {
    val loaded by viewModel.block.collectShown()
    val closed by viewModel.closed.collectAsStateWithLifecycle()
    TrackQuestionTime(viewModel.questionClock)
    val close = viewModel::close

    BackHandler(onBack = close)
    VisitOf(viewModel.visit)
    LaunchedEffect(closed) { if (closed) onClose() }

    when (val state = loaded) {
        is LoadState.Loaded -> {
            val block = state.value.block
            if (block.maps != null) {
                MapReviewBlock(block, app, navigator, viewModel, mapReview, close, onLeave, finished)
                return
            }

            val set =
                remember(state.value.play) {
                    state.value.play
                        ?.score
                        ?.toPlaySet()
                }
            val session = app.sessions.current
            if (set != null && session != null) {
                PlayBlock(viewModel.key, block, set, session, app, close) { completion ->
                    if (finished !=
                        null
                    ) {
                        finished(completion)
                    } else {
                        BlockFinished(completion, state.value.isReview, close, onLeave, navigator::open)
                    }
                }
                return
            }

            LaunchedEffect(state.value) { viewModel.begin(state.value) }
            val shownRead by viewModel.read.collectAsStateWithLifecycle()
            val run by viewModel.state.collectAsStateWithLifecycle()
            val read = shownRead ?: return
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
                            close,
                            onLeave,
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

/** A block's mind maps to review: which they are, the learner's place in them, and how the block ends. */
class MapReview(
    val goalId: UUID,
    val blockId: UUID,
    val refs: List<StudyBlockMapsInner>,
    val close: () -> Unit,
    val finish: ((DraftHandle<MapPlace>) -> Unit)?,
    val keepPlace: (DraftHandle<MapPlace>, MapPlace) -> Unit,
    val finishing: Boolean,
    val finishFailed: Boolean,
)

@Composable
private fun MapReviewBlock(
    block: StudyBlock,
    app: AppContainer,
    navigator: AppNavigator,
    viewModel: QuestionBlockViewModel,
    mapReview: @Composable (MapReview) -> Unit,
    close: () -> Unit,
    onLeave: (AppRoute) -> Unit,
    finished: (@Composable (StudyBlockCompletion) -> Unit)?,
) {
    val review = viewModel.mapReviewFinish.value
    val saving by viewModel.mapReviewSaving.collectAsStateWithLifecycle()
    val completion = (review as? MapReviewFinish.Done)?.completion
    if (completion != null) {
        if (finished != null) {
            finished(completion)
        } else {
            BlockFinished(completion, true, close, onLeave, navigator::open)
        }
        return
    }

    val summary = app.learnerSummary.summary
    val learner by summary.collectShown()
    val goalId = learner.value?.activeGoalId
    val scope = rememberCoroutineScope()
    when {
        goalId != null -> {
            mapReview(
                MapReview(
                    goalId = goalId,
                    blockId = block.id,
                    refs = block.maps.orEmpty(),
                    close = close,
                    finish = if (block.status == StudyBlock.Status.ACTIVE) viewModel::finishMapReview else null,
                    keepPlace = viewModel::keepMapReviewPlace,
                    finishing = saving,
                    finishFailed = review == MapReviewFinish.Failed,
                ),
            )
        }

        learner is LoadState.Failed -> {
            RunLoadFailed(close, onRetry = { scope.launch { summary.refresh() } })
        }

        learner is LoadState.Loaded -> {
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

@Composable
internal fun BlockFinished(
    completion: StudyBlockCompletion?,
    review: Boolean,
    onClose: () -> Unit,
    onLeave: (AppRoute) -> Unit = {},
    navigate: (AppRoute) -> Unit = {},
) {
    if (completion == null) {
        RunFinished(
            title = stringResource(if (review) R.string.practice_done_review else R.string.practice_done_title),
            action = stringResource(R.string.practice_continue),
            saving = true,
            onClose = onClose,
            headerTitle = stringResource(R.string.navigation_today),
        ) {}
        return
    }

    BlockStory(
        completion = completion,
        task = if (review) StoryTask.Review else StoryTask.Practice,
        onLeave = onLeave,
        onClose = onClose,
        navigate = navigate,
    )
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
    val sayIt by viewModel.sayIt.collectAsStateWithLifecycle()

    if (run.phase == RunPhase.Finishing) {
        BlockFinished(null, detail.isReview, onClose)
        return
    }

    sayIt?.takeIf { run.index == read.sayItIndex }?.let { state ->
        SayItStep(read, run, state, viewModel, app, navigator, onClose)
        return
    }

    val mainAction: (() -> Unit)? =
        when (run.phase) {
            RunPhase.FinishReady, RunPhase.FinishFailed -> viewModel::finish
            else -> answerAction(questions, question, run, draft, viewModel)
        }

    val blockId = detail.block.id.toString()
    val ask: @Composable () -> Unit = { question?.let { RunAskButton(it, run, blockId, app, navigator) } }

    RunFrame(
        help = ideasHelp(run, question?.drill, app, navigator),
        title = blockTitle(detail.block),
        question = question.takeUnless { run.stage == DrillStage.Ideas },
        place = run.index,
        app = app,
        onClose = onClose,
        mainAction = mainAction,
        report = runReportTarget("question-block", question, run),
        progress = { BlockSegments(read, run, sayIt) },
        actions = {
            BlockActions(read, run, question, draft, viewModel, ask, openLesson = { navigator.open(AppRoute.Lesson(it)) }, saveReport::open)
        },
        closeHint = stringResource(R.string.practice_leave_saved),
        verdict = questionRunVerdict(run.checked(question, detail.trueFalseWords), run.index, { viewModel.next(questions) }, ask),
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
                    words = detail.trueFalseWords,
                    navigator = navigator,
                    part = part,
                    inlineSet = inlineSet,
                    draft = draft,
                    onDraft = { answer -> saved = Draft(run.index, question.itemId, answer) },
                    netScore = netTally(questions, run) { isNetScored(it, detail) },
                )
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
    ask: @Composable () -> Unit,
    openLesson: (lessonId: String) -> Unit,
    onReportSaveFailure: () -> Unit,
) {
    when (run.phase) {
        RunPhase.FinishReady, RunPhase.FinishFailed -> {
            val failed = run.phase == RunPhase.FinishFailed
            if (failed) SaveErrorText(run.saveFailures, onReport = onReportSaveFailure, onReconnect = viewModel::finish)
            TaskActions { width ->
                Button(onClick = viewModel::finish, modifier = width.focusOnShow()) {
                    Text(stringResource(if (failed) R.string.practice_try_again else R.string.practice_finish))
                }
            }
        }

        else -> {
            question?.let {
                AnswerActions(
                    read.questions,
                    it,
                    run,
                    draft,
                    viewModel,
                    ask,
                    openLesson,
                    onReportSaveFailure,
                    netScored = isNetScored(it, read.detail),
                )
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
