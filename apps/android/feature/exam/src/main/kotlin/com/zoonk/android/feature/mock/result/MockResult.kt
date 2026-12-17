package com.zoonk.android.feature.mock.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.window.core.layout.WindowSizeClass
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.essay.answersAction
import com.zoonk.android.feature.essay.writingReport
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.mock.mockTitle
import com.zoonk.android.feature.mock.runner.EssayGrading
import com.zoonk.android.feature.mock.runner.MockRun
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.mock.runner.MockRunnerViewModel
import com.zoonk.android.feature.mock.runner.StepColumn
import com.zoonk.android.feature.mock.runner.unsettled
import com.zoonk.android.feature.story.Earned
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.earnedBeats
import com.zoonk.android.feature.story.storyMissions
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.LocalStepHeading
import com.zoonk.android.ui.components.MeterSkeleton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StepPagerActions
import com.zoonk.android.ui.components.StepsTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.scaffold.TaskAside
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageFold
import com.zoonk.android.ui.scaffold.supportingPaneBeside
import com.zoonk.api.models.MockEssay
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockResult
import com.zoonk.api.models.MockResultPreparation
import com.zoonk.api.models.MockScoreNotes

private class ResultStep(
    val id: String,
    val beside: Boolean,
    val skippable: Boolean = false,
    val content: @Composable () -> Unit,
)

/** Main's `MockResultView`. A result opened again never celebrates. */
@Composable
internal fun MockResult(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    route: AppRoute.Mock,
    app: AppContainer,
    store: MockRunStore,
    navigator: AppNavigator,
) {
    val view = run.view
    val result = view.result
    val blockId = view.blockId.toString()
    val grading by viewModel.essayGrading.collectAsStateWithLifecycle()
    val offersViewModel =
        viewModel(key = "mock-offers-$blockId-${app.sessions.current?.localId}") { MockPlanOffersViewModel(store, app.sessions, blockId) }
    val offers by offersViewModel.state.collectAsStateWithLifecycle()
    val practice = view.mockId?.takeIf { view.practiceAvailable }?.let { AppRoute.MistakePractice(mockId = it.toString()) }
    val essays = essaySteps(view)
    val speaking = view.speaking
    val preparation = result?.preparation
    val offered = planOffers(view.adapt)
    val movedTopics = result?.movedTopics?.takeIf { it.isNotEmpty() }
    val planChanged = offered.isNotEmpty() || movedTopics != null
    val measuring = view.settling && view.goalId != null
    // Known from the first answer, while what the mock earned is still being recorded, so the steps and the aside drawn
    // then never change while the learner reads.
    val planned = view.goalId != null || preparation != null || planChanged
    val has =
        buildSet {
            if (result != null && (result.total > 0 || (essays.isEmpty() && speaking == null))) add(MockResultPart.Score)
            if (essays.isNotEmpty()) add(MockResultPart.Essays)
            if (speaking != null) add(MockResultPart.Speaking)
            if (planned) add(MockResultPart.Plan)
        }
    val about = result?.let { mockAboutLines(view) }.orEmpty()
    val onContinue = { navigator.continueAfter(route) }
    // A result opened again was celebrated then: it tells what it earned no more. What it earned is only known once settled.
    val earned =
        remember(view, viewModel.openedFinished) {
            if (viewModel.openedFinished || view.unsettled) {
                emptyList()
            } else {
                earnedBeats(
                    Earned(
                        id = blockId,
                        ceremony = view.ceremony,
                        certificates = view.certificates,
                        level = view.reached.level,
                        energy = view.reached.energy,
                        missions = view.missionMoment?.storyMissions(blockId),
                        week = view.week,
                    ),
                )
            }
        }
    val secondary = stringResource(R.string.mock_result_continue).takeIf { practice != null }

    Story(
        beats = earned,
        live = !viewModel.openedFinished,
        onClose = navigator::closeTask,
        navigate = navigator::open,
        goalId = view.goalId,
        lastActions = { main ->
            secondary?.let { OutlinedButton(onClick = onContinue) { Text(it) } }
            MainAction(practice, navigator, onContinue, main)
        },
        openingSound = SoundCue.Done,
        opening = { page ->
            val review = rememberReviewPlace()
            // Above the steps, so paging away from the score and back keeps the areas the learner opened.
            var opened by rememberSaveable { mutableStateOf(emptyList<String>()) }
            val toggle = { key: String -> opened = if (key in opened) opened - key else opened + key }
            var detailsOpen by rememberSaveable { mutableStateOf(false) }

            BoxWithConstraints {
                val fold = pageFold(maxWidth)
                val asideFits = supportingPaneBeside(maxWidth, panesTouch = true)
                // An open book reads how it went before the fold, and what's next after it, with the way on.
                val nextAfterFold = MockResultPart.Score in has && fold != null && asideFits
                val mainAside = planned
                val hasSummary = result != null && MockResultPart.Score in has && (hasAnswerCounts(result) || hasBreakdown(result))
                val hasAside = mainAside || nextAfterFold || hasSummary
                val asideTitle = stringResource(R.string.mock_result_after).takeIf { mainAside && (!hasSummary || nextAfterFold) }
                // Main's `lg`: the aside beside the steps, or a window as wide without one; the review then sits in the score step.
                val wide =
                    if (hasAside) {
                        asideFits
                    } else {
                        maxWidth >=
                            WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND.dp
                    }

                val steps =
                    resultSteps(has).flatMap { part ->
                        when (part.part) {
                            MockResultPart.Score -> {
                                listOfNotNull(
                                    result?.let {
                                        ResultStep(SCORE, part.beside) {
                                            ScoreStep(
                                                view,
                                                it,
                                                // An open book keeps the numbers the score is made of on the page before the fold.
                                                summary =
                                                    if (hasSummary &&
                                                        (!wide || nextAfterFold)
                                                    ) {
                                                        ({ ResultSummary(view, it, opened, toggle) })
                                                    } else {
                                                        null
                                                    },
                                                review =
                                                    if (nextAfterFold) {
                                                        null
                                                    } else {
                                                        (
                                                            {
                                                                ReviewSection(
                                                                    view,
                                                                    app,
                                                                    review,
                                                                    opened,
                                                                    toggle,
                                                                )
                                                            }
                                                        )
                                                    },
                                            )
                                        }
                                    },
                                )
                            }

                            MockResultPart.Essays -> {
                                essays.map { step ->
                                    ResultStep(
                                        step.id,
                                        part.beside,
                                        skippable = step.essay.status == MockEssay.Status.PENDING && grading != EssayGrading.Grading,
                                    ) {
                                        EssayStepContent(
                                            step,
                                            grading,
                                            viewModel::gradeEssays,
                                            view.goalId?.let { answersAction(app, navigator, step.essay.writing, it) },
                                        )
                                    }
                                }
                            }

                            MockResultPart.Speaking -> {
                                listOfNotNull(
                                    speaking?.let { paper ->
                                        ResultStep(SPEAKING, part.beside) {
                                            SpeakingEstimate(paper) { task ->
                                                navigator.open(AppRoute.Conversation(task.conversationId.toString(), mock = blockId))
                                            }
                                        }
                                    },
                                )
                            }

                            MockResultPart.Plan -> {
                                listOf(
                                    ResultStep(PLAN, part.beside) {
                                        PlanStep(view.adapt, preparation, movedTopics, offers, measuring = measuring)
                                    },
                                )
                            }
                        }
                    }

                var reachedId by rememberSaveable { mutableStateOf(steps.lastOrNull()?.id?.takeIf { page.returned }) }
                var left by rememberSaveable { mutableStateOf(listOf<String>()) }
                // Continue pressed before what the mock earned is recorded: it goes on by itself once it is.
                var continuing by rememberSaveable { mutableStateOf(false) }
                val shown = if (wide) steps.filterNot { it.beside } else steps
                val reached = steps.indexOfFirst { it.id == reachedId }.coerceAtLeast(0)
                // Where the step reached is beside, the step before it shows with the aside.
                val current = shown.lastOrNull { steps.indexOf(it) <= reached } ?: shown.firstOrNull()
                val position = shown.indexOf(current).coerceAtLeast(0)
                val asking =
                    view.adapt
                        ?.let { adapt -> offers.open(adapt)?.let { offerCopy(it, adapt) to it } }
                        ?.takeIf { current?.id == PLAN && position == shown.lastIndex }
                val heading = remember { FocusRequester() }
                var announced by rememberSaveable { mutableStateOf(current?.id) }
                // The earned screens count on from the report's steps, as Main's do.
                val goOn = { page.next?.invoke(shown.size) ?: onContinue() }

                LaunchedEffect(continuing, view.settling) {
                    if (!continuing || view.settling) return@LaunchedEffect
                    continuing = false
                    if (asking == null) goOn()
                }

                // Main's `focusStepTitle`: a new step takes TalkBack to its heading, never on the first one.
                LaunchedEffect(current?.id) {
                    if (current?.id != announced) {
                        announced = current?.id
                        heading.requestFocus()
                    }
                }

                val actions: @Composable () -> Unit = {
                    TaskActionBar {
                        val skip = if (current?.skippable == true) stringResource(R.string.essay_skip_rewrite) else null
                        StepPagerActions(
                            skipLabel = skip,
                            count = shown.size,
                            index = position,
                            onIndexChange = { to ->
                                current?.let { if (it.id !in left) left = left + it.id }
                                continuing = false
                                reachedId = shown[to].id
                            },
                            ask = { TutorAskButton(TutorScope.Mock(blockId), app, navigator) },
                        ) { main ->
                            if (skip != null) {
                                OutlinedButton(
                                    onClick = { page.next?.invoke(shown.size) ?: onContinue() },
                                    modifier = main,
                                ) { Text(skip) }
                                if (page.next == null && practice != null) {
                                    OutlinedButton(onClick = { navigator.open(practice) }) {
                                        Text(stringResource(R.string.mistakes_practice))
                                    }
                                }
                            } else if (asking != null) {
                                val (copy, offer) = asking
                                OutlinedButton(
                                    onClick = { offersViewModel.decline(offer) },
                                    enabled = !offers.applying && !view.settling,
                                    focusableWhenDisabled = true,
                                ) { Text(copy.decline) }
                                Button(
                                    busy = offers.applying,
                                    enabled = !view.settling,
                                    focusableWhenDisabled = true,
                                    onClick = { offersViewModel.accept(offer) },
                                    modifier = main,
                                ) { Text(copy.accept) }
                            } else if (page.next != null || view.settling) {
                                Button(
                                    busy = continuing,
                                    onClick = { if (view.settling) continuing = true else goOn() },
                                    modifier = main,
                                ) { Text(stringResource(R.string.steps_continue)) }
                            } else {
                                if (secondary != null) OutlinedButton(onClick = onContinue) { Text(secondary) }
                                MainAction(practice, navigator, onContinue, main)
                            }
                        }
                    }
                }
                val step: @Composable () -> Unit = {
                    current?.let {
                        CompositionLocalProvider(LocalStepHeading provides heading) {
                            StepColumn(step = it.id) {
                                CelebrationScope(play = it.id !in left) {
                                    it.content()
                                }
                            }
                        }
                    }
                }
                CelebrationScope(play = !viewModel.openedFinished && !page.returned) {
                    TaskScaffold(
                        onClose = navigator::closeTask,
                        title = { StepsTitle(mockTitle(view.number), shown.size, position) },
                        actions = {
                            if (result != null && hasDetails(view, result, about)) {
                                TextButton(onClick = { detailsOpen = true }) { Text(stringResource(R.string.mock_result_details)) }
                            }
                            essays.firstOrNull { it.id == current?.id && it.essay.grade != null }?.let {
                                ReportProblemMenu(writingReport(app, "mock-result", it.essay.itemId))
                            }
                        },
                        bottomBar = actions.takeUnless { nextAfterFold },
                        aside =
                            if (hasAside) {
                                TaskAside(
                                    // Its blocks name themselves once the answers lead it, so the rail's own line would repeat them.
                                    title = asideTitle,
                                    footer = actions.takeIf { nextAfterFold },
                                ) {
                                    ResultAside(
                                        summary =
                                            result?.takeIf { hasSummary && !nextAfterFold }?.let {
                                                {
                                                    ResultSummary(
                                                        view,
                                                        it,
                                                        opened,
                                                        toggle,
                                                    )
                                                }
                                            },
                                        preparation,
                                        measuring = measuring,
                                    ) {
                                        if (planChanged) {
                                            AsideSection(stringResource(R.string.mock_result_your_plan)) {
                                                movedTopics?.let { MovedTopics(it) }
                                                view.adapt?.takeIf { offered.isNotEmpty() }?.let { adapt ->
                                                    PlanChange(adapt, offers, true) { offer ->
                                                        InlinePlanAnswers(
                                                            adapt,
                                                            offer,
                                                            offers,
                                                            view.settling,
                                                            offersViewModel::accept,
                                                            offersViewModel::decline,
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                        if (nextAfterFold) ReviewSection(view, app, review, opened, toggle)
                                    }
                                }
                            } else {
                                null
                            },
                    ) { padding -> Box(Modifier.padding(padding)) { step() } }
                }

                if (detailsOpen && result != null) {
                    TitledSheet(
                        stringResource(R.string.mock_result_details),
                        onDismiss = { detailsOpen = false },
                    ) { ScoreDetails(view, result, about) }
                }
            }
        },
    )
}

/** [practice] is the run of this mock's mistakes, there while any is left to practice; otherwise the way on. */
@Composable
private fun MainAction(
    practice: AppRoute.MistakePractice?,
    navigator: AppNavigator,
    onContinue: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (practice == null) {
        Button(onClick = onContinue, modifier) { Text(stringResource(R.string.mock_result_continue)) }
    } else {
        Button(onClick = { navigator.open(practice) }, modifier) {
            Text(stringResource(R.string.mistakes_practice))
        }
    }
}

/** Main's `continueHref`: the session it was played in, else Today. */
private fun AppNavigator.continueAfter(route: AppRoute.Mock) {
    if (route.sessionId == null) {
        showRoot(AppTab.Today)
    } else {
        closeTask()
        if (currentRoute !is AppRoute.Session) open(AppRoute.Session())
    }
}

/** Main's `MockResultSummary`: how the answers went, then each subject or topic. */
@Composable
private fun ResultSummary(
    view: MockExam,
    result: MockResult,
    opened: List<String>,
    onToggle: (String) -> Unit,
) {
    if (hasAnswerCounts(result)) {
        ResultSection(stringResource(R.string.mock_result_answers)) { AnswerMeter(result) }
    }
    if (hasBreakdown(result)) Breakdown(result, inPoints = view.scoreNotes.counts != MockScoreNotes.Counts.RIGHT_ANSWERS, opened, onToggle)
}

/** [preparation] shows even when it didn't move, as its single value; while [measuring], its section holds its places. */
@Composable
private fun ResultAside(
    summary: (@Composable () -> Unit)?,
    preparation: MockResultPreparation?,
    measuring: Boolean,
    rest: @Composable ColumnScope.() -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
        summary?.invoke()
        if (preparation != null) {
            AsideSection(stringResource(R.string.mock_result_your_preparation)) {
                PreparationReadout(preparation)
                PreparationMeter(preparation)
            }
        } else if (measuring) {
            AsideSection(
                stringResource(R.string.mock_result_your_preparation),
                Modifier.semantics(mergeDescendants = true) { progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate },
            ) {
                ReadoutSkeleton()
                MeterSkeleton()
            }
        }
        rest()
    }
}

@Composable
private fun AsideSection(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(title)
        content()
    }
}

private const val SCORE = "score"
private const val SPEAKING = "speaking"
private const val PLAN = "plan"
