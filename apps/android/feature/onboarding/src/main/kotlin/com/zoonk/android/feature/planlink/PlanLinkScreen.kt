package com.zoonk.android.feature.planlink

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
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
import com.zoonk.android.app.shell.GoalSlots
import com.zoonk.android.app.shell.MakeRoomContent
import com.zoonk.android.app.shell.MakeRoomSheet
import com.zoonk.android.app.shell.heldGoals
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
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonkType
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
    if (!session.isResolved) {
        app.onboarding.planLinks[route.planId].collectShown()
        PageScaffold(onBack = navigator::back) { padding -> PageLoading(Modifier.padding(padding)) }
        return
    }
    val signedIn = session is SessionState.SignedIn
    PlanLinkScreen(route, app.onboarding, signedIn = signedIn, navigator, room = if (signedIn) planLinkRoom(app) else null)
}

/** Main's `loadHeldGoals`: a signed-in learner's active goals, once they fill every slot their plan gives. */
@Composable
private fun planLinkRoom(app: AppContainer): PlanLinkRoom? {
    val caps by app.subscriptions.allowance.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val allowance = caps.value ?: return null
    if (allowance.goalStartLimit() != GoalLimitReason.ActiveGoals) return null
    val held = allowance.heldGoals(summary.value?.goals ?: return null) ?: return null
    val allowanceRead by app.subscriptions.allowance.freshState
        .collectAsStateWithLifecycle()
    val summaryRead by app.learnerSummary.summary.freshState
        .collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val retry: (() -> Unit)? =
        if (allowanceRead is LoadState.Failed || summaryRead is LoadState.Failed) {
            {
                if (allowanceRead is LoadState.Failed) scope.launch { app.subscriptions.allowance.refresh() }
                if (summaryRead is LoadState.Failed) scope.launch { app.learnerSummary.summary.refresh() }
            }
        } else {
            null
        }
    return PlanLinkRoom(
        held,
        refreshing = allowanceRead !is LoadState.Loaded || summaryRead !is LoadState.Loaded,
        onRetry = retry,
    ) { app.plans.setStatus(it, LearnerSummaryGoal.Status.PAUSED) is MutationResult.Done }
}

/** Shows only the plan's subject and shape; its owner is sent to their own Plan. */
@Composable
internal fun PlanLinkScreen(
    route: AppRoute.PlanLink,
    store: OnboardingStore,
    signedIn: Boolean,
    navigator: AppNavigator,
    room: PlanLinkRoom? = null,
) {
    val vm = viewModel { PlanLinkViewModel(store) }
    VisitOf(vm.visit)
    ActOn(vm.started) { navigator.showRoot(AppTab.Plan) }
    val resource = store.planLinks[route.planId]
    val state by resource.collectShown()
    val link = (state as? LoadState.Loaded)?.value
    val scope = rememberCoroutineScope()

    // A monthly cap whose day came while the page is open gives Start back; the server decides again.
    val limit = (vm.failure as? CourseStartFailure.Limit)?.reason?.takeUnless { GoalError.Limit(it).lifted() }

    if (room == null && vm.roomOpen) LaunchedEffect(vm.pausing) { vm.closeRoom() }
    LaunchedEffect(link?.owner) { if (link?.owner != null) navigator.showRoot(AppTab.Plan) }

    PageScaffold(
        onBack = navigator::back,
        barWidth = FORM_WIDTH + 48.dp,
        bottomBar =
            link?.takeIf { it.owner == null }?.let { shared ->
                {
                    if (room != null) {
                        AtLimitBar(onSubscribe = { navigator.open(AppRoute.Subscription) }, onMakeRoom = vm::openRoom)
                    } else if (limit?.needsAccount == true) {
                        CreateAccountButton { navigator.open(AppRoute.Login) }
                    } else if (limit?.isPlusLimit == true) {
                        LimitBar(
                            limit,
                            onSubscribe = { navigator.open(AppRoute.Subscription) },
                            onOpenPlan = { navigator.showRoot(AppTab.Plan) },
                        )
                    } else {
                        Button(busy = vm.isStarting, modifier = Modifier.fillMaxWidth(), onClick = {
                            // A plan on a private course has no name to start from, so the learner types their own goal.
                            if (signedIn && shared.outline.subject != null) {
                                vm.start(route.planId)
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
                        }) { Text(stringResource(R.string.planlink_start)) }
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
                            Modifier.verticalScroll(rememberBarScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
                        )
                    },
                    panesTouch = true,
                    halfWidth = true,
                    modifier = Modifier.padding(padding),
                ) { beside ->
                    Column(
                        Modifier
                            .fillMaxSize()
                            .verticalScroll(
                                rememberBarScrollState(),
                            ).padding(horizontal = pageMargin(), vertical = 24.dp),
                        verticalArrangement = Arrangement.spacedBy(24.dp),
                    ) {
                        Heading(shown.value, describes = room == null)
                        if (room != null) {
                            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                SectionHeader(stringResource(R.string.goal_switcher_your_goals))
                                GoalSlots(room.held.active, stringResource(R.string.planlink_this_plan), shown.value.title())
                            }
                            if (vm.roomOpen) {
                                MakeRoomSheet(onDismiss = vm::closeRoom) {
                                    when {
                                        room.onRetry != null -> {
                                            LoadFailedMessage(onRetry = room.onRetry, inBar = false)
                                        }

                                        room.refreshing -> {
                                            PageLoading()
                                        }

                                        else -> {
                                            MakeRoomContent(
                                                waitingName = shown.value.title(),
                                                held = room.held,
                                                pausing = vm.pausing,
                                                failed = vm.pauseFailed,
                                                onPause = { vm.makeRoom(it, room.pause) },
                                                onSubscribe = { navigator.open(AppRoute.Subscription) },
                                                onDismiss = vm::closeRoom,
                                            )
                                        }
                                    }
                                }
                            }
                        } else if (signedIn) {
                            StartForm(limit, failed = vm.failure == CourseStartFailure.Failed)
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
private fun Heading(
    link: PlanLink,
    describes: Boolean,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(stringResource(R.string.planlink_eyebrow), icon = R.drawable.ic_group)
        Text(
            link.title(),
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.displaySmall,
        )
        SharedPlanReadout(link.outline, Modifier.padding(top = 16.dp).widthIn(max = READOUT_WIDTH))
        link.outline.subject?.description?.takeIf { describes }?.let {
            ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.lead)
        }
    }
}

/** Why a start was refused takes the place of what starting gives, as main's does. */
@Composable
private fun StartForm(
    limit: GoalLimitReason?,
    failed: Boolean,
) {
    Column(Modifier.widthIn(max = FORM_WIDTH), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (failed) {
            Text(
                stringResource(R.string.planlink_failed),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        if (limit != null) {
            Note(goalLimitMessage(limit), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        } else {
            Note(stringResource(R.string.planlink_make_it_yours))
        }
    }
}

@Composable
private fun Note(
    text: String,
    modifier: Modifier = Modifier,
) {
    Text(
        text,
        modifier = modifier,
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
