package com.zoonk.android.app.shell

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.missions.celebrate
import com.zoonk.android.feature.onboarding.CreatedGoals
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.toGoalCreateInput
import com.zoonk.android.feature.stages.GoalShareMark
import com.zoonk.android.feature.stages.goalCountdown
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.GoalMark
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.goalSpokenName
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.GoalNumber
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.LearnerSummaryWaitingGoal
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * The tab roots' top app bar title: the goal switcher (main's goal menu), listing the followed goals,
 * the goals typed with them that their plan didn't start, open quick explanations, New goal and
 * Explore courses. Empty until the learner summary exists to fill it, as main keeps neutral
 * placeholders while the summary is unread.
 */
@Composable
fun GoalSwitcher(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val pending by app.goalSwitch.pending.collectAsStateWithLifecycle()
    val learner = summary.value ?: return
    val goals = learner.goals.filter(LearnerSummaryGoal::isListed)
    val followed = goals.filter { it.kind != LearnerSummaryGoal.Kind.EXPLAIN }
    val explanations = goals.filter { it.kind == LearnerSummaryGoal.Kind.EXPLAIN }
    val selectedId = pending ?: learner.activeGoalId
    val selected = followed.firstOrNull { it.id == selectedId }
    val viewModel = viewModel { GoalSwitcherViewModel(app.onboarding) }
    val selectGoal = rememberGoalSelection(app, key = "header-goal")
    var expanded by rememberSaveable { mutableStateOf(false) }
    var makingRoomFor by rememberSaveable { mutableStateOf<String?>(null) }
    VisitOf(viewModel.visit)
    ActOn(viewModel.started) { navigator.openCreated(it) }
    ActOn(viewModel.failed) { app.snackbars.show(R.string.goal_switcher_start_failed) }

    val allowance =
        if ((expanded || makingRoomFor != null) && !learner.identity.isAnonymous && learner.waitingGoals.any { it.locked }) {
            waitingGoalAllowance(app)
        } else {
            LoadState.Idle
        }
    val held = allowance.value?.heldGoals(followed)
    if (makingRoomFor != null) {
        VisitOf(viewModel.makeRoomSheet)
        val close = {
            makingRoomFor = null
            viewModel.forgetMakeRoomFailure()
        }
        ActOn(viewModel.startedFromSheet) {
            close()
            navigator.openCreated(it)
        }
        learner.waitingGoals.firstOrNull { it.id == makingRoomFor && it.locked }?.let { waiting ->
            MakeRoomSheet(onDismiss = close) {
                when {
                    held != null -> {
                        MakeRoomContent(
                            waitingName = waiting.displayName,
                            held = held,
                            pausing = viewModel.pausing,
                            failed = viewModel.makeRoomFailed,
                            onPause = { goalId ->
                                if (held.severalPauses) {
                                    viewModel.pause(goalId) {
                                        app.plans.setStatus(it, LearnerSummaryGoal.Status.PAUSED) is MutationResult.Done
                                    }
                                } else {
                                    viewModel.start(waiting, pauseGoalId = goalId)
                                }
                            },
                            onSubscribe = {
                                close()
                                navigator.open(AppRoute.Subscription)
                            },
                            onDismiss = close,
                        )
                    }

                    allowance is LoadState.Failed -> {
                        val scope = rememberCoroutineScope()
                        LoadFailedMessage(onRetry = { scope.launch { app.subscriptions.allowance.refresh() } }, inBar = false)
                    }

                    allowance is LoadState.Loaded || allowance is LoadState.Empty -> {
                        LaunchedEffect(viewModel.pausing) { if (viewModel.pausing == null) close() }
                    }

                    else -> {
                        PageLoading()
                    }
                }
            }
        }
    }

    if (showsStartRow(followed = followed.size, waiting = learner.waitingGoals.size, explanations = explanations.size)) {
        // Today's own goal box starts a goal there, so the bar doesn't offer "New goal" again.
        if (navigator.currentRoute == AppRoute.Learn) return
        TextButton(onClick = { navigator.open(AppRoute.StartGoal()) }) {
            Icon(painterResource(R.drawable.ic_add), contentDescription = null, modifier = Modifier.size(18.dp))
            Text(text = stringResource(R.string.goal_switcher_start_goal), modifier = Modifier.padding(start = 8.dp))
        }
        return
    }

    val home by app.home.learn.collectShown()
    val progress = (home.value as? LearnRead.Day)?.learn?.takeIf { it.goal.id == selected?.id }?.progress
    val unselected =
        if (followed.isNotEmpty() || learner.waitingGoals.isNotEmpty()) {
            R.string.goal_switcher_your_goals
        } else {
            R.string.goal_switcher_quick_explanations
        }
    val description =
        selected?.let {
            stringResource(
                R.string.goal_switcher_current_goal,
                goalSpokenName(it.displayName, it.targetLanguage, it.targetRegion, it.company?.mark),
            )
        } ?: stringResource(unselected)

    val spoken = listOfNotNull(description, progress?.let { formatPercent(it.value, currentLocale()) }).joinToString(", ")
    Box {
        // The button keeps its role and click action; only the words it reads are replaced.
        TextButton(
            onClick = { expanded = true },
            edge = ButtonEdge.Start,
            modifier = Modifier.semantics { contentDescription = spoken },
        ) {
            Row(Modifier.clearAndSetSemantics {}, verticalAlignment = Alignment.CenterVertically) {
                SwitcherTitle(selected, unselected, progress)
            }
        }

        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }, modifier = Modifier.widthIn(max = MENU_WIDTH)) {
            MenuItems(
                selected,
                followed,
                learner.waitingGoals,
                explanations,
                hasAccount = !learner.identity.isAnonymous,
                severalPauses = held?.severalPauses == true,
                onSelect = selectGoal,
                onMakeRoom = { makingRoomFor = it.id },
                onDismiss = { expanded = false },
                navigator = navigator,
                viewModel = viewModel,
            )
        }
    }
}

@Composable
private fun waitingGoalAllowance(app: AppContainer): LoadState<AllowanceResponse> {
    val resource = app.subscriptions.allowance
    val shown by resource.collectShown()
    val fresh by resource.freshState.collectAsStateWithLifecycle()
    return when (val state = fresh) {
        is LoadState.Failed -> state
        is LoadState.Loaded -> shown
        else -> LoadState.Loading
    }
}

/**
 * With no goal to follow or start, the switcher is the plain "New goal" row. One quick explanation is on Today
 * already; two or more keep the menu, so the older ones stay in reach.
 */
internal fun showsStartRow(
    followed: Int,
    waiting: Int,
    explanations: Int,
): Boolean = followed == 0 && waiting == 0 && explanations <= 1

@Composable
private fun RowScope.SwitcherTitle(
    selected: LearnerSummaryGoal?,
    @StringRes unselected: Int,
    progress: GoalNumber?,
) {
    if (selected != null) GoalMark(selected.displayName, selected.languageFlag, selected.company?.mark)
    Text(
        text = selected?.displayName ?: stringResource(unselected),
        modifier = Modifier.weight(1f, fill = false).padding(horizontal = 8.dp),
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.titleMedium,
        color = MaterialTheme.colorScheme.onSurface,
    )
    progress?.let { GoalShareMark(it) }
    Icon(
        painterResource(R.drawable.ic_expand_more),
        contentDescription = null,
        modifier = Modifier.size(18.dp),
        tint = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun MenuItems(
    selected: LearnerSummaryGoal?,
    followed: List<LearnerSummaryGoal>,
    waiting: List<LearnerSummaryWaitingGoal>,
    explanations: List<LearnerSummaryGoal>,
    hasAccount: Boolean,
    severalPauses: Boolean,
    onSelect: (LearnerSummaryGoal) -> Unit,
    onMakeRoom: (LearnerSummaryWaitingGoal) -> Unit,
    onDismiss: () -> Unit,
    navigator: AppNavigator,
    viewModel: GoalSwitcherViewModel,
) {
    val hasGoals = followed.isNotEmpty() || waiting.isNotEmpty()
    if (hasGoals) {
        MenuLabel(stringResource(R.string.goal_switcher_your_goals))
        followed.forEach { goal ->
            val isSelected = goal.id == selected?.id
            DropdownMenuItem(
                text = {
                    Column {
                        val spoken = goalSpokenName(goal.displayName, goal.targetLanguage, goal.targetRegion, goal.company?.mark)
                        Text(goal.displayName, Modifier.semantics { contentDescription = spoken })
                        GoalLine(goal)
                    }
                },
                leadingIcon = { GoalMark(goal.displayName, goal.languageFlag, goal.company?.mark) },
                trailingIcon = if (isSelected) ({ Icon(painterResource(R.drawable.ic_check), contentDescription = null) }) else null,
                onClick = {
                    onDismiss()
                    if (!isSelected) onSelect(goal)
                },
                modifier = Modifier.semantics { this.selected = isSelected },
            )
        }
        waiting.forEach { goal ->
            val name = goal.displayName
            val draft = goal.input.goals.firstOrNull()
            DropdownMenuItem(
                text = {
                    Column {
                        val spoken = goalSpokenName(name, draft?.targetLanguage, draft?.targetRegion)
                        Text(name, Modifier.semantics { contentDescription = spoken })
                        Text(
                            text =
                                stringResource(
                                    when {
                                        !goal.locked -> R.string.goal_switcher_ready_to_start
                                        !hasAccount -> R.string.goal_switcher_starts_with_free_account
                                        severalPauses -> R.string.planlink_make_room
                                        else -> R.string.goal_switcher_pause_to_start
                                    },
                                ),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.labelMedium,
                        )
                    }
                },
                leadingIcon = { GoalMark(name, goal.languageFlag) },
                onClick = {
                    onDismiss()
                    when {
                        !goal.locked -> viewModel.start(goal)
                        hasAccount -> onMakeRoom(goal)
                        else -> navigator.open(AppRoute.Login)
                    }
                },
            )
        }
    }

    if (explanations.isNotEmpty()) {
        if (hasGoals) HorizontalDivider()
        MenuLabel(stringResource(R.string.goal_switcher_quick_explanations))
        explanations.forEach { goal ->
            DropdownMenuItem(
                text = { Text(goal.displayName) },
                leadingIcon = { Icon(painterResource(R.drawable.ic_lightbulb), contentDescription = null) },
                onClick = {
                    onDismiss()
                    navigator.open(AppRoute.Explain(goal.id.toString()))
                },
            )
        }
    }

    HorizontalDivider()
    DropdownMenuItem(
        text = { Text(stringResource(R.string.goal_switcher_start_goal)) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_add), contentDescription = null) },
        onClick = {
            onDismiss()
            navigator.open(AppRoute.StartGoal())
        },
    )
    DropdownMenuItem(
        text = { Text(stringResource(R.string.goal_switcher_explore_courses)) },
        leadingIcon = { Icon(painterResource(R.drawable.ic_grid_view), contentDescription = null) },
        onClick = {
            onDismiss()
            navigator.open(AppRoute.Catalog())
        },
    )
}

class GoalSwitcherViewModel(
    private val onboarding: OnboardingStore,
) : ViewModel() {
    /** This visit to the tab the switcher tops: a goal it started opens, or the sheet says it failed, only on it. */
    val visit = Visit()

    /** A waiting goal the switcher started: its setup opens. */
    val started = visit.outcome<CreatedGoals>()

    /** The Make room sheet's opening: a start asked from an earlier one says nothing in a later one. */
    val makeRoomSheet = visit.opening()

    private val makeRoomFailure = makeRoomSheet.outcome<Unit>()

    /** A goal the Make room sheet started: the sheet closes and its setup opens, only while that sheet is the one open. */
    val startedFromSheet = makeRoomSheet.outcome<CreatedGoals>()

    val failed = visit.outcome<Unit>()

    private var starting = false

    /** The goal the Make room sheet pauses, while that request runs. */
    var pausing by mutableStateOf<UUID?>(null)
        private set

    val makeRoomFailed get() = makeRoomFailure.value != null

    fun forgetMakeRoomFailure() = makeRoomFailure.clear()

    /**
     * Starts a goal its card left waiting, then asks its setup; one that didn't start stays listed.
     * [pauseGoalId] is the followed goal the Make room sheet pauses for it, which says a failure itself.
     */
    fun start(
        waiting: LearnerSummaryWaitingGoal,
        pauseGoalId: UUID? = null,
    ) {
        if (starting) return
        starting = true
        pausing = pauseGoalId
        makeRoomFailure.clear()
        // What asked: the Make room sheet, for a start that pauses a goal, else the switcher's tab.
        val asked = if (pauseGoalId != null) makeRoomSheet.number else visit.number
        viewModelScope.launch {
            when (val outcome = onboarding.createGoals(waiting.input.toGoalCreateInput(pauseGoalId))) {
                is WriteOutcome.Done -> {
                    (if (pauseGoalId != null) startedFromSheet else started).send(asked, outcome.value)
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    if (pauseGoalId == null) failed.send(asked, Unit) else makeRoomFailure.send(asked, Unit)
                }
            }
            pausing = null
            starting = false
        }
    }

    /** One of several pauses the waiting goal needs; the refreshed allowance then says what's left. */
    fun pause(
        goalId: UUID,
        pause: suspend (UUID) -> Boolean,
    ) {
        if (starting) return
        starting = true
        pausing = goalId
        makeRoomFailure.clear()
        val asked = makeRoomSheet.number
        viewModelScope.launch {
            if (!pause(goalId)) makeRoomFailure.send(asked, Unit)
            pausing = null
            starting = false
        }
    }
}

/** A goal the switcher started opens on its setup, with a mission making it finished over it. */
private fun AppNavigator.openCreated(created: CreatedGoals) {
    open(AppRoute.GoalSetup(created.ids.first()))
    celebrate(created.missions)
}

/** An explanation read to the end leaves the switcher: search finds it again. */
private val LearnerSummaryGoal.isListed: Boolean
    get() =
        status != LearnerSummaryGoal.Status.ARCHIVED &&
            !(kind == LearnerSummaryGoal.Kind.EXPLAIN && status == LearnerSummaryGoal.Status.COMPLETED)

@Composable
private fun MenuLabel(text: String) {
    Text(
        text = text,
        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp).semantics { heading() },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelMedium,
    )
}

@Composable
private fun GoalLine(goal: LearnerSummaryGoal) {
    val today = LocalDate.now(LocalClock.current)
    val line =
        when (goal.status) {
            LearnerSummaryGoal.Status.COMPLETED -> {
                stringResource(R.string.goal_switcher_finished)
            }

            LearnerSummaryGoal.Status.PAUSED -> {
                stringResource(R.string.goal_switcher_paused)
            }

            else -> {
                val days = goal.examDate?.let { ChronoUnit.DAYS.between(today, it.toJavaLocalDate()).toInt() }
                goalCountdown(days?.takeIf { it <= LAST_DAYS }, false)?.text
            }
        } ?: return

    Text(text = line, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium.withTabularFigures())
}

/** An exam's last stretch, the only time its days are counted. */
private const val LAST_DAYS = 30
private val MENU_WIDTH = 320.dp
