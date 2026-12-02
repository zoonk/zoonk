package com.zoonk.android.feature.planlink

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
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
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.goalStartLimit
import com.zoonk.android.feature.plan.SharedPlanPath
import com.zoonk.android.feature.plan.SharedPlanReadout
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DailyTimePicker
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkOutlinePhasesInner
import com.zoonk.api.models.PlanPhase
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun PlanLinkScreen(
    route: AppRoute.PlanLink,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session is SessionState.SignedIn
    PlanLinkScreen(route, app.onboarding, signedIn = signedIn, navigator, room = if (signedIn) planLinkRoom(app) else null)
}

/** Main's `loadHeldGoals`: a signed-in learner's active goals, once they fill every slot their plan gives. */
@Composable
private fun planLinkRoom(app: AppContainer): PlanLinkRoom? {
    val caps by app.subscriptions.allowance.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val allowance = caps.value ?: return null
    if (allowance.tier == AllowanceResponse.Tier.GUEST || allowance.goalStartLimit() != GoalLimitReason.ActiveGoals) return null
    val goals = summary.value?.goals?.filter { it.status == LearnerSummaryGoal.Status.ACTIVE } ?: return null
    return PlanLinkRoom(goals) { app.plans.setStatus(it, LearnerSummaryGoal.Status.PAUSED) is MutationResult.Done }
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
    val vm = viewModel { PlanLinkViewModel(store, createSavedStateHandle()) }
    VisitOf(vm.visit)
    ActOn(vm.started) { navigator.showRoot(AppTab.Plan) }
    val resource = store.planLinks[route.planId]
    val state by resource.collectShown()
    val link = (state as? LoadState.Loaded)?.value
    val scope = rememberCoroutineScope()

    LaunchedEffect(link?.owner) { if (link?.owner != null) navigator.showRoot(AppTab.Plan) }

    PageScaffold(
        onBack = navigator::back,
        barWidth = FORM_WIDTH + 48.dp,
        bottomBar =
            link?.takeIf { it.owner == null }?.let { shared ->
                {
                    if (room != null) {
                        AtLimitBar(onSubscribe = { navigator.open(AppRoute.Subscription) }, onMakeRoom = vm::openRoom)
                    } else {
                        Button(busy = vm.isStarting, modifier = Modifier.fillMaxWidth(), onClick = {
                            if (signedIn) {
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
                        if (room != null) {
                            GoalSlots(room.goals, shown.value.title())
                            if (vm.roomOpen) {
                                MakeRoomSheet(
                                    waitingName = shown.value.title(),
                                    active = room.goals,
                                    pausing = vm.pausing,
                                    failed = vm.pauseFailed,
                                    onPause = { vm.makeRoom(it, room.pause) },
                                    onSubscribe = { navigator.open(AppRoute.Subscription) },
                                    onDismiss = vm::closeRoom,
                                )
                            }
                        } else if (signedIn) {
                            StartForm(vm, shown.value.dailyTimes)
                        } else {
                            Note(stringResource(R.string.planlink_signed_out))
                        }
                        if (!beside) Phases(shown.value.outline)
                    }
                }
            }

            is LoadState.Failed -> {
                if (shown.error == ApiError.NotFound) {
                    NotFound(padding)
                } else {
                    LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, modifier = Modifier.padding(padding))
                }
            }

            LoadState.Empty -> {
                NotFound(padding)
            }

            LoadState.Idle, LoadState.Loading -> {
                PageLoading(Modifier.padding(padding))
            }
        }
    }
}

@Composable
private fun NotFound(padding: PaddingValues) {
    BeforeFold(Modifier.padding(padding)) { beforeFold ->
        EmptyState(
            icon = R.drawable.ic_link,
            title = stringResource(R.string.planlink_not_found),
            description = stringResource(R.string.planlink_not_found_description),
            modifier = beforeFold.padding(pagePadding()),
        )
    }
}

/** The plan's subject, or a plain name for a plan without one. */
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
private fun StartForm(
    vm: PlanLinkViewModel,
    times: List<Long>,
) {
    Column(Modifier.widthIn(max = FORM_WIDTH), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.planlink_minutes_label), fontWeight = FontWeight.Medium)
        DailyTimePicker(times, vm.minutes, stringResource(R.string.onboarding_schedule_time_label), vm::pick)
        vm.failure?.let {
            Text(
                stringResource(if (it == StartFailure.Refused) R.string.planlink_refused else R.string.planlink_failed),
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Note(stringResource(R.string.planlink_make_it_yours))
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
        SharedPlanPath(outline.phases, Modifier.bleed(LIST_ITEM_INSET))
    }
}

private val FORM_WIDTH = 480.dp

/** Main's `max-w-xl`. */
private val READOUT_WIDTH = 576.dp
