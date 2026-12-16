package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.app.shell.rememberGoalSelection
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.OnboardingLeft
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.left
import com.zoonk.android.feature.onboarding.questionsLeft
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.GoalExamples
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.rememberGoalExamples
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.Plan
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

@Composable
fun PlanScreen(
    app: AppContainer,
    navigator: AppNavigator,
    focus: String? = null,
    focusGoalId: String? = null,
) {
    val navigation = viewModel { PlanNavigationModel(app.goalSwitch) }
    VisitOf(navigation.visit)
    ActOn(navigation.event) { if (navigation.isCurrent(it)) navigator.select(com.zoonk.android.navigation.AppTab.Today) }
    val summary by app.learnerSummary.summary.collectShown()
    val scope = rememberCoroutineScope()

    TabRootScaffold { padding ->
        val loaded = summary.value
        val goal = loaded?.planGoal
        val otherGoal = focusGoalId?.takeUnless { it == goal?.id?.toString() }

        when {
            loaded == null && summary is LoadState.Failed -> {
                PlanLoadFailed(padding) { scope.launch { app.learnerSummary.summary.refresh() } }
            }

            loaded == null -> {
                PageLoading(Modifier.padding(padding))
            }

            goal == null -> {
                PlanNoGoal(app, navigator, padding)
            }

            else -> {
                key(goal.id) { GoalPlan(goal, loaded, app, navigator, padding, focus.takeIf { otherGoal == null }) }
            }
        }

        if (loaded != null && otherGoal != null) {
            val offered = loaded.goals.firstOrNull { it.id.toString() == otherGoal }
            if (offered == null || offered.isSettingUp) {
                LaunchedEffect(otherGoal) { navigator.open(AppRoute.Plan()) }
            } else {
                key(offered.id) { OtherGoalFocus(offered, app, navigator) }
            }
        }
    }
}

@Composable
private fun OtherGoalFocus(
    goal: LearnerSummaryGoal,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.plans.plan[goal.id]
    val state by resource.collectShown()
    val model = planViewModel(app, goal.id)
    val scope = rememberCoroutineScope()
    VisitOf(model.visit)
    PlanEvents(model, app.snackbars)
    val close = { navigator.open(AppRoute.Plan()) }

    PlanSheet(close) {
        val plan = state.value?.plan
        when {
            plan != null && plan.ready -> {
                ChooseFocusBody(
                    page = goal.editorState(plan),
                    edits = planEdits(model) {},
                    onFocusTest = {
                        close()
                        navigator.open(AppRoute.FocusTest(goal.id.toString()))
                    },
                    onDone = close,
                )
            }

            state is LoadState.Idle || state is LoadState.Loading -> {
                PageLoading()
            }

            state is LoadState.Failed -> {
                LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } })
            }

            else -> {
                LaunchedEffect(Unit) { close() }
            }
        }
    }
}

@Composable
private fun GoalPlan(
    goal: LearnerSummaryGoal,
    summary: LearnerSummary,
    app: AppContainer,
    navigator: AppNavigator,
    padding: PaddingValues,
    focus: String?,
) {
    val resource = app.plans.plan[goal.id]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val read = state.value
    val viewModel = planViewModel(app, goal.id)

    // One visit to this goal's Plan, whichever of its states shows: switching between them is the same visit.
    VisitOf(viewModel.visit)
    PlanEvents(viewModel, app.snackbars)

    when {
        // A plan is built while the questions are still answered, on a time the learner hasn't chosen yet.
        goal.isSettingUp -> {
            PlanStateColumn(padding) { PlanSetupLeft(goal, app, navigator) }
        }

        read != null && read.plan.ready -> {
            ReadyPlan(goal, summary, read.plan, app, navigator, padding, focus)
        }

        state is LoadState.Loaded || state is LoadState.Empty || (state as? LoadState.Failed)?.error == ApiError.NotFound -> {
            PlanWithoutPlan(goal, app, navigator, padding, onRefresh = { resource.refresh() })
        }

        state is LoadState.Failed -> {
            PlanLoadFailed(padding) { scope.launch { resource.refresh() } }
        }

        else -> {
            PageLoading(Modifier.padding(padding))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReadyPlan(
    goal: LearnerSummaryGoal,
    summary: LearnerSummary,
    plan: Plan,
    app: AppContainer,
    navigator: AppNavigator,
    padding: PaddingValues,
    focus: String?,
) {
    val resource = app.plans.plan[goal.id]
    var pulled by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val farTopics = viewModel(key = "far-topics-${goal.id}") { FarTopicViewModel(app.plans, goal.id) }
    val viewModel = planViewModel(app, goal.id)

    WhileShown(plan.isPhaseBeingWritten) {
        while (true) {
            delay(WRITING_REFRESH)
            app.plans.refreshIfChanged(goal.id)
        }
    }

    PullToRefreshBox(
        isRefreshing = pulled,
        onRefresh = {
            pulled = true
            scope.launch {
                resource.refresh()
                pulled = false
            }
        },
        modifier = Modifier.fillMaxSize().padding(padding),
    ) {
        PlanPage(
            page = PlanPageState(goal, plan, summary),
            app = app,
            navigator = navigator,
            viewModel = viewModel,
            farTopics = farTopics,
            focus = focus,
        )
    }
}

enum class SetupLeft { Yes, No, Unknown }

@Composable
fun setupLeft(
    onboarding: OnboardingStore,
    goalId: UUID,
): SetupLeft {
    val setup by onboarding.onboardings[goalId.toString()].collectShown()
    val loaded = setup.value ?: return if (setup is LoadState.Empty) SetupLeft.No else SetupLeft.Unknown
    return if (loaded.questionsLeft) SetupLeft.Yes else SetupLeft.No
}

@Composable
private fun SetupLoading(
    app: AppContainer,
    goal: LearnerSummaryGoal,
    padding: PaddingValues,
) {
    val setup by app.onboarding.onboardings[goal.id.toString()].collectShown()
    val scope = rememberCoroutineScope()
    if (setup is LoadState.Failed) {
        PlanLoadFailed(padding) { scope.launch { app.onboarding.onboardings[goal.id.toString()].refresh() } }
    } else {
        PageLoading(Modifier.padding(padding))
    }
}

@Composable
private fun PlanWithoutPlan(
    goal: LearnerSummaryGoal,
    app: AppContainer,
    navigator: AppNavigator,
    padding: PaddingValues,
    onRefresh: suspend () -> Unit,
) {
    when (setupLeft(app.onboarding, goal.id)) {
        SetupLeft.Yes -> PlanStateColumn(padding) { PlanSetupLeft(goal, app, navigator) }
        SetupLeft.No -> PlanStateColumn(padding) { PlanBuilding(goal, app, navigator, onRefresh) }
        SetupLeft.Unknown -> SetupLoading(app, goal, padding)
    }
}

@Composable
private fun planViewModel(
    app: AppContainer,
    goalId: UUID,
): PlanViewModel {
    val navigation = viewModel { PlanNavigationModel(app.goalSwitch) }
    return viewModel(key = "plan-$goalId") { PlanViewModel(app.plans, goalId, app.writingWaits, navigation, app.readingScripts) }
}

/**
 * The Plan's title before its plan shows, with the goal's menu at its end as on the ready Plan: an
 * unwanted goal can be paused or archived without finishing its setup.
 */
@Composable
private fun PlanTitleWithGoalMenu(
    goal: LearnerSummaryGoal,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val viewModel = planViewModel(app, goal.id)
    val isSaving by viewModel.isSaving.collectAsStateWithLifecycle()
    val renameDialog by viewModel.rename.collectAsStateWithLifecycle()

    PageTitleRow(stringResource(R.string.plan_title), verticalAlignment = Alignment.CenterVertically) {
        GoalMenu(
            goal = goal,
            resume = if (viewModel.resumeFailure == ResumeFailure.GoalLimit) Resume.Pending else Resume.Plain,
            isSaving = isSaving,
            onSetStatus = viewModel::setStatus,
            rename = GoalRename(renameDialog, viewModel::openRename, viewModel::closeRename, viewModel::rename),
        )
    }
}

@Composable
private fun PlanSetupLeft(
    goal: LearnerSummaryGoal,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val viewModel = planViewModel(app, goal.id)
    val isSaving by viewModel.isSaving.collectAsStateWithLifecycle()
    val paused = goal.status == LearnerSummaryGoal.Status.PAUSED
    val selectGoal = rememberGoalSelection(app)
    val setup by app.onboarding.onboardings[goal.id.toString()].collectShown()
    val left = setup.value?.left().takeUnless { paused }

    Text(text = goal.displayName, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    PlanTitleWithGoalMenu(goal, app, navigator)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text =
                if (paused) {
                    stringResource(R.string.plan_this_goal_paused)
                } else {
                    stringResource(
                        when (left) {
                            OnboardingLeft.Test -> R.string.placementtest_resume
                            OnboardingLeft.Result -> R.string.placementtest_result_ready
                            else -> R.string.plan_setup_left_title
                        },
                    )
                },
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleMedium,
        )
        if (left != OnboardingLeft.Result) {
            Text(
                text =
                    stringResource(
                        when {
                            paused -> R.string.plan_nothing_planned_until_resume
                            left == OnboardingLeft.Test -> R.string.onboarding_answers_saved
                            else -> R.string.plan_setup_left_description
                        },
                    ),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (paused && viewModel.resumeFailure == ResumeFailure.GoalLimit) {
            val summary by app.learnerSummary.summary.collectShown()
            Text(stringResource(R.string.plan_goal_limit_reached))
            ActiveGoalsMenu(summary.value?.goals.orEmpty(), selectGoal)
        } else if (paused) {
            Button(
                onClick = { viewModel.setStatus(LearnerSummaryGoal.Status.ACTIVE) },
                modifier = Modifier.padding(top = 8.dp),
                busy = isSaving,
            ) {
                Text(stringResource(R.string.plan_resume))
            }
        } else {
            Button(onClick = { navigator.open(AppRoute.GoalSetup(goal.id.toString())) }, modifier = Modifier.padding(top = 8.dp)) {
                Text(stringResource(if (left == OnboardingLeft.Result) R.string.focustest_see_your_result else R.string.plan_continue))
            }
        }
    }
}

/**
 * The planner is building the plan: main's `JourneyBuilding`, which follows the run and reads the
 * plan again until it shows. It follows only while the Plan shows, and only for the session that
 * started it.
 */
@Composable
private fun PlanBuilding(
    goal: LearnerSummaryGoal,
    app: AppContainer,
    navigator: AppNavigator,
    onRefresh: suspend () -> Unit,
) {
    val session = app.sessions.current ?: return
    val viewModel =
        viewModel(key = "plan-building-${goal.id}-${session.localId}") { PlanBuildingViewModel(app.plans, app.api, session, goal.id) }
    val run by viewModel.follower.run.collectAsStateWithLifecycle()
    val ready = run.status == GenerationRun.Status.Ready

    LifecycleStartEffect(viewModel) {
        if (viewModel.follower.run.value.status != GenerationRun.Status.Ready) viewModel.follower.follow(null)
        onStopOrDispose { viewModel.follower.stop() }
    }
    WhileShown(true, ready) {
        while (true) {
            delay(if (ready) READY_REFRESH else FALLBACK_REFRESH)
            onRefresh()
        }
    }

    PlanTitleWithGoalMenu(goal, app, navigator)
    if (run.status != GenerationRun.Status.Failed) {
        Text(
            text = stringResource(R.string.plan_building_eyebrow, goal.displayName),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    GenerationWait(
        kind = GenerationKind.Curriculum,
        run = run,
        onRetry = viewModel.follower::retry,
    )
}

private val READY_REFRESH = 2.seconds
private val FALLBACK_REFRESH = 20.seconds
private val WRITING_REFRESH = 10.seconds

/** Runs [block] while the screen is started and [active], restarting it when [key] changes. */
@Composable
fun WhileShown(
    active: Boolean,
    key: Any? = null,
    block: suspend () -> Unit,
) {
    if (!active) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle, key) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { block() }
    }
}

@Composable
private fun PlanLoadFailed(
    padding: PaddingValues,
    onRetry: () -> Unit,
) {
    Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
        LoadFailedMessage(onRetry = onRetry)
    }
}

/**
 * Main's Plan without a goal to plan (none yet, or only a quick explanation): Build my plan reads the words at once, and
 * goal setup opens on the draft it saved, already reading them. On an open book it faces the goal's examples, as Today's
 * does, and an example sends the same way. Where no drawer lists Mind maps, More holds the way there, which every
 * learner has.
 */
@Composable
private fun PlanNoGoal(
    app: AppContainer,
    navigator: AppNavigator,
    padding: PaddingValues,
) {
    val sender = viewModel(key = "plan-no-goal") { GoalSenderViewModel(app.onboarding, app.analytics) }
    val words = rememberTextFieldState()
    SentGoalOpens(sender, words, navigator)
    val language = currentLocale().language
    val send = { goal: String -> sender.send(goal, language) }

    PageWithSupportingPane(
        atFoldOnly = true,
        supportingPane = {
            GoalExamples(
                examples = rememberGoalExamples(),
                onPick = send,
                modifier = Modifier.verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
            )
        },
        modifier = Modifier.padding(padding),
    ) {
        PlanStateColumn(PaddingValues()) {
            PlanTitle()
            Text(
                text = stringResource(R.string.plan_no_goal_description),
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            GoalBox(
                state = words,
                onSubmit = send,
                isSubmitting = sender.isSending,
                modifier = Modifier.padding(top = 16.dp),
                onPasteMaterial = { sender.pasteToStart(it, words.text.toString()) },
            )
            GoalErrorAlert(
                sender.error,
                onCreateAccount = { navigator.open(AppRoute.Login) },
                onOpenPlan = { navigator.open(AppRoute.Plan()) },
                onSubscribe = { navigator.open(AppRoute.Subscription) },
            )
            if (LocalNavigationSuiteType.current != NavigationSuiteType.NavigationDrawer) {
                MoreSection(
                    navigator::open,
                    lessons = false,
                    mindMaps = true,
                    exam = false,
                    modifier = Modifier.padding(top = 24.dp),
                )
            }
        }
    }
}

@Composable
private fun PlanStateColumn(
    padding: PaddingValues,
    content: @Composable () -> Unit,
) {
    BeforeFold { beforeFold ->
        Column(
            modifier =
                beforeFold
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = pageMargin(), vertical = 8.dp)
                    .widthIn(max = 672.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            content()
        }
    }
}

@Composable
internal fun PlanTitle(modifier: Modifier = Modifier) {
    Text(
        text = stringResource(R.string.plan_title),
        modifier = modifier.semantics { heading() },
        style = MaterialTheme.typography.headlineMedium,
    )
}
