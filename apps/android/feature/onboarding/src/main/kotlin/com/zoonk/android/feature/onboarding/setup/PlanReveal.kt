package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.goalcontent.RevealStructure
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.plan.PLAN_REBUILD_REFRESH
import com.zoonk.android.feature.plan.PlanAudienceLine
import com.zoonk.android.feature.plan.PlanChoiceLines
import com.zoonk.android.feature.plan.PlanSection
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.plan.WhileShown
import com.zoonk.android.feature.plan.rememberGoalPlanEditor
import com.zoonk.android.feature.session.BlockMark
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.DayView
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.feature.session.toDayView
import com.zoonk.android.feature.today.DayMinutes
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.api.models.Goal
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.Plan
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.Syllabus
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.util.UUID

/** Where a reveal leads: Today, and [step] over it when the learner opened one of its steps. */
internal data class Revealed(
    val step: AppRoute? = null,
)

/**
 * What the reveal reaches outside its page, from the app's container: Today read again before it's shown, and a step
 * of the revealed day opened. Without [openRow] (a host with no study opener) the day's steps don't open.
 */
class RevealDoors(
    val prepareToday: suspend () -> Unit = {},
    val openRow: (suspend (DayView, DayStep, UUID) -> MutationResult<AppRoute?>)? = null,
)

/** Why Start didn't go on: the plan wasn't marked seen, or its step didn't open. */
internal enum class RevealFailure { Save, Open }

/**
 * The reveal's Start, on whichever screen shows it (the setup's last step, or Today): it marks the plan seen, opens the
 * day's step the action names and reads Today again, then leads there, while the visit that asked lasts. It belongs to
 * the screen, not to the reveal on it: Today drops the reveal as soon as the plan is marked seen.
 */
class RevealViewModel internal constructor(
    private val store: OnboardingStore,
    private val doors: RevealDoors,
) : ViewModel() {
    internal val visit = Visit()

    internal val revealed = visit.outcome<Revealed>()

    private val failure = visit.outcome<RevealFailure>()

    internal val failed: RevealFailure? get() = failure.value

    internal var starting by mutableStateOf(false)
        private set

    /** [step] is the one the action names; without it (or an opener), the reveal leads to Today. */
    internal fun start(
        goalId: String,
        day: DayView?,
        step: DayStep?,
    ) {
        if (starting) return
        starting = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (store.markPlanRevealed(goalId)) {
                is WriteOutcome.Done -> {
                    // A visit that ended while it marked opens no step and leads nowhere.
                    if (visit.number == started) open(started, goalId, day, step)
                }

                WriteOutcome.Obsolete -> {}

                else -> {
                    failure.send(started, RevealFailure.Save)
                }
            }
            starting = false
        }
    }

    private suspend fun open(
        started: Int,
        goalId: String,
        day: DayView?,
        step: DayStep?,
    ) {
        val opener = doors.openRow
        if (day == null || step == null || opener == null) {
            doors.prepareToday()
            revealed.send(started, Revealed())
            return
        }
        when (val result = opener(day, step, UUID.fromString(goalId))) {
            is MutationResult.Done -> {
                result.value?.let {
                    doors.prepareToday()
                    revealed.send(started, Revealed(it))
                }
            }

            MutationResult.Obsolete -> {}

            is MutationResult.Failed -> {
                failure.send(started, RevealFailure.Open)
            }
        }
    }

    /** The reveal's "Use this date": the day the exam's notice gives becomes the goal's date. */
    internal fun useNoticeDay(
        goalId: String,
        plans: PlanStore,
        date: LocalDate,
    ) {
        if (starting) return
        starting = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            val result =
                plans.change(
                    UUID.fromString(goalId),
                    listOf(
                        com.zoonk.android.feature.plan.PlanOp
                            .TargetDate(date),
                    ),
                )
            val applied = result is MutationResult.Done && result.value.status == com.zoonk.api.models.PlanChangeResult.Status.APPLIED
            if (!applied && result != MutationResult.Obsolete) failure.send(started, RevealFailure.Save)
            starting = false
        }
    }
}

/**
 * The reveal's Start for the screen it shows on: its visit, and where it leads once the plan is marked seen. Call it
 * where the screen is always composed, so Start leads on once the reveal has gone.
 */
@Composable
fun rememberReveal(
    store: OnboardingStore,
    doors: RevealDoors,
    navigator: AppNavigator,
): RevealViewModel {
    val reveal = viewModel(key = "reveal") { RevealViewModel(store, doors) }
    VisitOf(reveal.visit)
    ActOn(reveal.revealed) { leadToRevealed(navigator, it) }
    return reveal
}

/** Where a reveal leads once its page's visit acts on it: Today, and the step it opened over it. */
internal fun leadToRevealed(
    navigator: AppNavigator,
    revealed: Revealed,
) {
    navigator.closeSection()
    navigator.open(AppRoute.Today)
    revealed.step?.let(navigator::open)
}

/** What the reveal's plan editor saves with, provided where the reveal shows in the app. */
internal class RevealPlanEditing(
    val writingWaits: WritingWaits,
    val readingScripts: ReadingScriptStore?,
)

internal val LocalRevealPlanEditing = staticCompositionLocalOf<RevealPlanEditing?> { null }

/** What a reveal shows, read once for its page: the plan, the day the action opens, and what the action says. */
internal class RevealShown(
    val plan: Plan,
    val goal: Goal,
    val syllabus: Syllabus?,
    /** The structure waits for the syllabus, so it never shows the path and then swaps to subjects. */
    val syllabusRead: Boolean,
    val day: DayView?,
    /** The step the action opens: the day's next one that can open. */
    val step: DayStep?,
    /** A step of the day is done, so the action goes on rather than starts. */
    val started: Boolean,
    val starting: Boolean,
    val failure: RevealFailure?,
    val isGuest: Boolean,
    val onStart: () -> Unit,
    val onAdjust: () -> Unit,
    val onChangeChoice: () -> Unit,
    val onChangeAudience: () -> Unit,
    val onUseNoticeDay: (LocalDate) -> Unit,
    val onCreateAccount: () -> Unit,
)

@Composable
internal fun rememberRevealShown(
    plan: Plan,
    goal: Goal,
    plans: PlanStore,
    store: OnboardingStore,
    reveal: RevealViewModel,
    isGuest: Boolean,
    navigator: AppNavigator,
): RevealShown {
    val currentGoal = rememberRevealGoal(goal, store, plans)
    val todayState by store.revealToday[goal.id.toString()].collectShown()
    val day = todayState.value?.today?.toDayView()
    val step = day?.steps?.firstOrNull { it.position == day.nextPosition && it.canOpen }
    val syllabus by plans.syllabus[goal.id].collectShown()
    val edit =
        LocalRevealPlanEditing.current?.let {
            rememberGoalPlanEditor(
                currentGoal,
                plan,
                plans,
                it.writingWaits,
                it.readingScripts,
                navigator,
            )
        }
    return RevealShown(
        plan = plan,
        goal = currentGoal,
        syllabus = syllabus.value,
        syllabusRead = syllabus != LoadState.Idle && syllabus != LoadState.Loading,
        day = day,
        step = step,
        started = day?.steps?.any { it.isFinished } == true,
        starting = reveal.starting || todayState == LoadState.Idle || todayState == LoadState.Loading,
        failure = reveal.failed,
        isGuest = isGuest,
        onStart = { reveal.start(goal.id.toString(), day, step) },
        onAdjust = { edit?.invoke(PlanSection.Time) },
        onChangeChoice = { edit?.invoke(PlanSection.Choices) },
        onChangeAudience = { edit?.invoke(PlanSection.Audience) },
        onUseNoticeDay = { reveal.useNoticeDay(goal.id.toString(), plans, it) },
        onCreateAccount = { navigator.open(AppRoute.Login) },
    )
}

@Composable
private fun rememberRevealGoal(
    goal: Goal,
    store: OnboardingStore,
    plans: PlanStore,
): Goal {
    val goalId = goal.id.toString()
    val onboarding = store.onboardings[goalId]
    val state by onboarding.collectShown()
    val current = state.value?.goal ?: goal
    val preparing = current.audience?.rebuild == GoalAudience.Rebuild.PREPARING
    var followed by remember(goal.id) { mutableStateOf(false) }

    WhileShown(preparing, goal.id) {
        followed = true
        while (true) {
            delay(PLAN_REBUILD_REFRESH)
            onboarding.refresh()
        }
    }
    LaunchedEffect(preparing, goal.id) {
        if (!preparing && followed) {
            plans.plan[goal.id].refresh()
            plans.syllabus[goal.id].refresh()
            store.revealToday[goalId].refresh()
            followed = false
        }
    }
    return current
}

/**
 * Main's `RevealPlan`: what the learner chose, to check before starting: the time a day and where the plan ends, which
 * open the plan's editor, an exam's options, and the lines that only show when the plan needs something from them.
 */
@Composable
internal fun RevealChoices(shown: RevealShown) {
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        RevealReadoutsButton(shown.plan, shown.goal, shown.onAdjust)
        PlanChoiceLines(shown.plan.examChoices, onChange = shown.onChangeChoice)
        PlanAudienceLine(shown.goal.audience, onChange = shown.onChangeAudience)
        NoticeDayLine(shown.plan, enabled = !shown.starting, onUse = shown.onUseNoticeDay)
        if (shown.plan.notice == Plan.Notice.USUAL) {
            Text(
                stringResource(R.string.onboarding_reveal_usual_structure),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/** The readouts are the way to change the plan: they open its editor, as main's do. */
@Composable
private fun RevealReadoutsButton(
    plan: Plan,
    goal: Goal,
    onAdjust: () -> Unit,
) {
    val label = stringResource(R.string.plan_adjust_plan)
    Column(
        Modifier
            .bleed(LIST_ITEM_INSET)
            .clickable(onClickLabel = label, onClick = onAdjust)
            .padding(horizontal = LIST_ITEM_INSET, vertical = 8.dp),
    ) {
        RevealReadouts(plan, goal) { ListRowChevron() }
    }
}

/**
 * The reveal's page: the plan's ready moment, what was chosen when it isn't in a pane beside it, the step the action
 * opens at the head of the plan, and what the plan holds.
 */
@Composable
internal fun ColumnScope.RevealContent(
    shown: RevealShown,
    choicesInline: Boolean,
    goalName: String?,
) {
    BuddyHeading(BuddyExpression.Happy, ActReaction(BuddyAct.Cheer, ZoonkMotion.BEAT_MILLIS), reserveBuddySpace = true) {
        StepHeading(stringResource(R.string.warm_up_plan_ready), description = goalName)
    }
    if (choicesInline) RevealChoices(shown)
    shown.step?.let { RevealFirstStep(it, first = !shown.started, busy = shown.starting, onStart = shown.onStart) }
    if (shown.syllabusRead) RevealStructure(shown.plan, shown.syllabus)
}

/**
 * Main's `RevealFirstStep`: what starts now, at the head of the plan, held like Today's next row: its title, "Lesson 1"
 * under it when the plan starts with a lesson, and its minutes. Tapping it does what the action does.
 */
@Composable
private fun RevealFirstStep(
    step: DayStep,
    first: Boolean,
    busy: Boolean,
    onStart: () -> Unit,
) {
    ListRow(
        headline = { Text(blockTitle(step)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = onStart,
        busy = busy,
        highlighted = true,
        leading = { BlockMark(step) },
        supporting =
            if (first && step.kind == StudyBlock.Kind.LEARN) {
                { Text(stringResource(R.string.onboarding_reveal_lesson_one)) }
            } else {
                null
            },
        meta = { DayMinutes(step.estimatedMinutes) },
    )
}

/** The action says where it leads: lesson 1, the day's next step, or Today when nothing opens yet. */
@Composable
private fun startLabel(shown: RevealShown): String =
    stringResource(
        when {
            shown.started -> R.string.onboarding_continue
            shown.step == null -> R.string.onboarding_reveal_go_to_today
            shown.step.kind == StudyBlock.Kind.LEARN -> R.string.onboarding_start_lesson_one
            else -> R.string.onboarding_reveal_start
        },
    )

/** One action, full width; a guest's save note under it. */
@Composable
internal fun RevealBar(shown: RevealShown) {
    Button(busy = shown.starting, onClick = shown.onStart, modifier = Modifier.fillMaxWidth()) { Text(startLabel(shown)) }
    if (shown.isGuest) {
        Text(
            stringResource(R.string.onboarding_reveal_save_note),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
        TextButton(onClick = shown.onCreateAccount) { Text(stringResource(R.string.onboarding_create_account)) }
    }
}

/** Whether the plan didn't save or its step didn't open, over the bar. */
@Composable
internal fun RevealFailureLine(failure: RevealFailure) {
    Text(
        stringResource(if (failure == RevealFailure.Save) R.string.onboarding_save_failed else R.string.today_step_open_failed),
        color = MaterialTheme.colorScheme.error,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

/** Today's reveal Start: Today read again and the day's step opened from the app's container. */
@Composable
fun rememberTodayReveal(
    app: AppContainer,
    navigator: AppNavigator,
): RevealViewModel =
    rememberReveal(
        app.onboarding,
        RevealDoors({ app.today.today.refresh() }, { day, step, goalId -> app.studyOpener.openRow(day, step, goalId) }),
        navigator,
    )

/**
 * Today for a goal whose plan is ready but not seen yet: the reveal itself in Today's [frame], laid out as the setup's
 * at every width, so one press ends it and opens lesson 1. Until the plan is read, or while an exam's documents are still read, [fallback] shows. [reveal] is
 * Today's own ([rememberTodayReveal]).
 */
@Composable
fun TodayPlanReveal(
    app: AppContainer,
    navigator: AppNavigator,
    reveal: RevealViewModel,
    goal: Goal,
    buddy: BuddyLook,
    frame: RevealFrame,
    fallback: @Composable () -> Unit,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    CompositionLocalProvider(LocalRevealPlanEditing provides RevealPlanEditing(app.writingWaits, app.readingScripts)) {
        TodayPlanReveal(
            app.plans,
            app.onboarding,
            reveal,
            isGuest = (session as? SessionState.SignedIn)?.isGuest == true,
            navigator,
            goal,
            buddy,
            frame,
            fallback,
        )
    }
}

@Composable
fun TodayPlanReveal(
    plans: PlanStore,
    store: OnboardingStore,
    reveal: RevealViewModel,
    isGuest: Boolean,
    navigator: AppNavigator,
    goal: Goal,
    buddy: BuddyLook,
    frame: RevealFrame,
    fallback: @Composable () -> Unit,
) {
    val state by plans.plan[goal.id].collectShown()
    val plan = state.value?.plan
    if (plan == null || !plan.ready || plan.notice == Plan.Notice.READING) {
        fallback()
        return
    }
    val shown = rememberRevealShown(plan, goal, plans, store, reveal, isGuest, navigator)
    CompositionLocalProvider(LocalSetupBuddy provides buddy) {
        frame(
            shown.failure?.let { { RevealFailureLine(it) } },
            { RevealBar(shown) },
            { RevealPlanPane { RevealChoices(shown) } },
        ) { beside -> RevealContent(shown, choicesInline = !beside, goalName = null) }
    }
}

/**
 * A page that frames the reveal as the setup does: its [note] and [bar] at the bottom, and [aside] (what was chosen) in
 * a supporting pane where the window has room, its content told whether the pane is [beside] it.
 */
typealias RevealFrame = @Composable (
    note: (@Composable () -> Unit)?,
    bar: @Composable ColumnScope.() -> Unit,
    aside: @Composable () -> Unit,
    content: @Composable ColumnScope.(beside: Boolean) -> Unit,
) -> Unit
