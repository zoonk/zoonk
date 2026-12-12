package com.zoonk.android.feature.planlink

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.shell.MakeRoomSheet
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.TrackShown
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.course.CourseStartFailure
import com.zoonk.android.feature.onboarding.goalLimitMessage
import com.zoonk.android.feature.onboarding.goalStartLimit
import com.zoonk.android.feature.onboarding.lifted
import com.zoonk.android.feature.onboarding.start.CreateAccountButton
import com.zoonk.android.feature.onboarding.start.GoalLimitButtons
import com.zoonk.android.feature.plan.SharedPlanPath
import com.zoonk.android.feature.plan.SharedPlanReadout
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkOutline
import kotlinx.coroutines.launch

@Composable
fun PlanLinkScreen(
    route: AppRoute.PlanLink,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session is SessionState.SignedIn
    PlanLinkScreen(
        route,
        app.onboarding,
        signedIn = signedIn,
        navigator,
        room = if (signedIn) planLinkRoom(app) else null,
        vm =
            viewModel {
                PlanLinkViewModel(app.onboarding, app::switchGoal) {
                    app.plans.setStatus(it, LearnerSummaryGoal.Status.PAUSED) is MutationResult.Done
                }
            },
    )
}

/** Main's `loadHeldGoals`: a signed-in learner's active goals, once they fill every slot their plan gives. */
@Composable
private fun planLinkRoom(app: AppContainer): List<LearnerSummaryGoal>? {
    val caps by app.subscriptions.allowance.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val allowance = caps.value ?: return null
    if (allowance.tier == AllowanceResponse.Tier.GUEST || allowance.goalStartLimit() != GoalLimitReason.ActiveGoals) return null
    val goals = summary.value?.goals?.filter { it.status == LearnerSummaryGoal.Status.ACTIVE } ?: return null
    return goals
}

/** Shows only the plan's subject and shape; its owner is sent to their own Plan. */
@Composable
internal fun PlanLinkScreen(
    route: AppRoute.PlanLink,
    store: OnboardingStore,
    signedIn: Boolean,
    navigator: AppNavigator,
    room: List<LearnerSummaryGoal>? = null,
    vm: PlanLinkViewModel,
) {
    VisitOf(vm.visit)
    ActOn(vm.started) { navigator.showRoot(AppTab.Plan) }
    val resource = store.planLinks[route.planId]
    val state by resource.collectShown()
    val link = (state as? LoadState.Loaded)?.value
    val scope = rememberCoroutineScope()
    val held = room.takeIf { link?.copyGoalId == null }
    val name = rememberTextFieldState()
    val needsName = signedIn && link?.outline?.subject == null && link?.copyGoalId == null
    val limit = (vm.failure as? CourseStartFailure.Limit)?.reason?.takeUnless { GoalError.Limit(it).lifted() }
    val blocked = limit != null && (limit.needsAccount || limit.isPlusLimit)

    LaunchedEffect(link?.owner) { if (link?.owner != null) navigator.showRoot(AppTab.Plan) }

    PageScaffold(
        onBack = navigator::back,
        barWidth = FORM_WIDTH + 48.dp,
        bottomBar =
            link?.takeIf { it.owner == null }?.let { shared ->
                {
                    if (held != null) {
                        AtLimitBar(onSubscribe = { navigator.open(AppRoute.Subscription) }, onMakeRoom = vm::openRoom)
                    } else if (limit?.needsAccount == true) {
                        CreateAccountButton { navigator.open(AppRoute.Login) }
                    } else if (limit?.isPlusLimit == true) {
                        GoalLimitButtons(
                            limit,
                            onSubscribe = { navigator.open(AppRoute.Subscription) },
                            onOpenPlan = { navigator.showRoot(AppTab.Plan) },
                        )
                    } else {
                        val label = if (shared.copyGoalId != null) R.string.onboarding_go_to_plan else R.string.planlink_start
                        Button(
                            enabled = !needsName || name.text.isNotBlank(),
                            busy = vm.isStarting,
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                if (signedIn) {
                                    vm.start(
                                        route.planId,
                                        name.text
                                            .toString()
                                            .trim()
                                            .takeIf { needsName },
                                        shared.copyGoalId,
                                    )
                                } else {
                                    navigator.open(
                                        AppRoute.StartGoal(
                                            goal =
                                                shared.outline.subject
                                                    ?.title
                                                    .orEmpty(),
                                            planId = route.planId,
                                        ),
                                    )
                                }
                            },
                        ) { Text(stringResource(label)) }
                    }
                }
            },
    ) { padding ->
        when (val shown = state) {
            is LoadState.Loaded -> {
                if (shown.value.owner != null) return@PageScaffold
                TrackShown(AnalyticsEvent.PlanLinkOpened(route.planId))
                PageWithSupportingPane(
                    supportingPane = {
                        Phases(
                            shown.value.outline,
                            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
                        )
                    },
                    panesTouch = true,
                    halfWidth = true,
                    modifier = Modifier.padding(padding),
                ) { beside ->
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
                        verticalArrangement = Arrangement.spacedBy(24.dp),
                    ) {
                        Heading(shown.value)
                        if (held != null) {
                            GoalSlots(held, shown.value.title())
                            if (vm.roomOpen) {
                                VisitOf(vm.sheet)
                                MakeRoomSheet(
                                    waitingName = shown.value.title(),
                                    active = held,
                                    pausing = vm.pausing,
                                    failed = vm.pauseFailed,
                                    onPause = vm::makeRoom,
                                    onSubscribe = { navigator.open(AppRoute.Subscription) },
                                    onDismiss = vm::closeRoom,
                                )
                            }
                        } else if (signedIn) {
                            if (needsName && !blocked) {
                                OutlinedTextField(
                                    state = name,
                                    label = stringResource(R.string.plan_rename_label),
                                    maxLength = 120,
                                    lineLimits = TextFieldLineLimits.SingleLine,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                            if (limit != null || vm.failure == CourseStartFailure.Failed) {
                                Text(
                                    limit?.let { goalLimitMessage(it) } ?: stringResource(R.string.planlink_failed),
                                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                                    color =
                                        if (limit == null) {
                                            MaterialTheme.colorScheme.error
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        },
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                            } else if (shown.value.copyGoalId == null) {
                                Note(stringResource(R.string.planlink_make_it_yours))
                            }
                        } else {
                            Note(stringResource(R.string.planlink_signed_out))
                        }
                        if (!beside) Phases(shown.value.outline)
                    }
                }
            }

            is LoadState.Failed -> {
                if (shown.error == ApiError.NotFound) {
                    NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(padding))
                } else {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, modifier = Modifier.padding(padding))
                }
            }

            LoadState.Empty -> {
                NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) }, Modifier.padding(padding))
            }

            LoadState.Idle, LoadState.Loading -> {
                PageLoading(Modifier.padding(padding))
            }
        }
    }
}

@Composable
private fun PlanLink.title(): String = outline.subject?.title ?: stringResource(R.string.planlink_study_plan)

@Composable
private fun Heading(link: PlanLink) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(stringResource(R.string.planlink_eyebrow), icon = R.drawable.ic_group)
        Text(
            link.title(),
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.displaySmall,
        )
        SharedPlanReadout(link.outline, Modifier.padding(top = 16.dp).widthIn(max = READOUT_WIDTH))
        link.outline.subject?.description?.let {
            Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.lead)
        }
    }
}

@Composable
private fun Note(text: String) {
    Text(
        text,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** Main's "What's in it": the plan's phases on the rail. */
@Composable
private fun Phases(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionHeader(stringResource(R.string.planlink_whats_in_it))
        SharedPlanPath(outline, Modifier.bleed(LIST_ITEM_INSET))
    }
}

private val FORM_WIDTH = 480.dp

/** Main's `max-w-xl`. */
private val READOUT_WIDTH = 576.dp
