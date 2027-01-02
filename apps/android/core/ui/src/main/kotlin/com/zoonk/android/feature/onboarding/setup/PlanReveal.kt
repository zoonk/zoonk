package com.zoonk.android.feature.onboarding.setup

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.home.StopRow
import com.zoonk.android.feature.home.StopRows
import com.zoonk.android.feature.howitworks.HowItWorks
import com.zoonk.android.feature.howitworks.HowItWorksActions
import com.zoonk.android.feature.howitworks.Story
import com.zoonk.android.feature.howitworks.StoryFacts
import com.zoonk.android.feature.howitworks.rememberStory
import com.zoonk.android.feature.missions.celebrate
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.lineStop
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.setProgressWords
import com.zoonk.android.feature.stages.PLAN_REBUILD_REFRESH
import com.zoonk.android.feature.stages.PathStageList
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.stages.WhileShown
import com.zoonk.android.feature.stages.planGoal
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dividedRows
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Plan
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Where a reveal leads: Learn, and [step] over it when Start opened the plan's first stop. */
internal data class Revealed(
    val step: AppRoute? = null,
    /** The missions after the plan was marked seen, naming one that finished. */
    val missions: OnboardingMissions? = null,
)

/**
 * What the reveal reaches outside its page, from the app's container: Learn read again before it's shown, and the goal's
 * sets, whose first stop Start opens. Without [stops] the reveal has no first set and Start leads to Learn.
 */
class RevealDoors(
    val prepareLearn: suspend () -> Unit = {},
    val stops: GoalStopStore? = null,
)

/** Why Start didn't go on: the plan wasn't marked seen, or its first stop didn't open. */
enum class RevealFailure { Save, Open }

/**
 * The reveal's Start, on whichever screen shows it (the setup's last step, or Learn): it marks the plan seen, starts the
 * first set's stop and reads Learn again, then leads there, while the visit that asked lasts. It belongs to the screen,
 * not to the reveal on it: Learn drops the reveal as soon as the plan is marked seen.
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

    /** The reveal stays while its Start ends it and opens the step, and to say the step didn't open. */
    val keepsReveal: Boolean get() = starting || failed == RevealFailure.Open

    /** A mission the wait's "See plan" finished, played over the reveal it shows. */
    internal val seen = visit.outcome<OnboardingMissions>()

    /**
     * The wait's "See plan": counts "See your plan" done as the reveal shows. Start counts it again when this didn't
     * save, so a failure here says nothing.
     */
    fun see(goalId: String) {
        val started = visit.number
        viewModelScope.launch {
            val marked = store.markPlanRevealed(goalId)
            (marked as? WriteOutcome.Done)?.value?.takeIf { it.finished.isNotEmpty() }?.let { seen.send(started, it) }
        }
    }

    /** [stop] is the first set's stop Start opens; without it (or the goal's sets), the reveal leads to Learn. */
    internal fun start(
        goalId: String,
        stop: StopRef?,
    ) {
        if (starting) return
        starting = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val marked = store.markPlanRevealed(goalId)) {
                is WriteOutcome.Done -> {
                    // A visit that ended while it marked opens no stop and leads nowhere.
                    if (visit.number == started) open(started, stop, marked.value)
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
        stop: StopRef?,
        missions: OnboardingMissions?,
    ) {
        val stops = doors.stops
        if (stop == null || stops == null) {
            doors.prepareLearn()
            revealed.send(started, Revealed(missions = missions))
            return
        }
        when (val result = stops.start(stop)) {
            is MutationResult.Done -> {
                // A stop that changed shows the set it's in now, for the next press.
                (result.value as? StopStart.Open)?.let {
                    doors.prepareLearn()
                    revealed.send(started, Revealed(it.route, missions))
                }
            }

            MutationResult.Obsolete -> {}

            is MutationResult.Failed -> {
                failure.send(started, RevealFailure.Open)
            }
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
    key: String = "reveal",
): RevealViewModel {
    val reveal = viewModel(key = key) { RevealViewModel(store, doors) }
    VisitOf(reveal.visit)
    ActOn(reveal.revealed) { leadToRevealed(navigator, it) }
    ActOn(reveal.seen, navigator::celebrate)
    return reveal
}

/** Where a reveal leads once its page's visit acts on it: Learn, and the stop it opened over it. */
internal fun leadToRevealed(
    navigator: AppNavigator,
    revealed: Revealed,
) {
    navigator.closeSection()
    navigator.open(AppRoute.Learn)
    revealed.step?.let(navigator::open)
    // A mission the reveal finished plays first; its Continue uncovers the stop Start opened.
    navigator.celebrate(revealed.missions)
}

class FirstSet(
    val next: GoalNextView.Study,
    val stop: PathStop,
)

/** What a reveal shows, read once for its page: the plan, its first set, and what Start does. */
class RevealShown(
    val plan: Plan,
    val goal: PathGoal,
    val first: FirstSet?,
    /** The first lessons are still being picked. */
    val preparing: Boolean,
    val starting: Boolean,
    val failure: RevealFailure?,
    val onStart: () -> Unit,
    /** The setup's questions still ahead, until Start is pressed. */
    val onTailor: (() -> Unit)? = null,
    val story: PlanStory? = null,
) {
    val tellsStory: Boolean get() = story?.shown == true
}

/** The goal's story behind the plan's first screen: [shown] while the learner who asked for it is in it. */
class PlanStory internal constructor(
    val story: Story,
    internal val facts: StoryFacts?,
    private val asked: MutableState<Boolean>,
) {
    internal val shown: Boolean get() = facts != null && asked.value && story.isOpen

    internal val open: (() -> Unit)?
        get() =
            if (facts == null || story.isOver) {
                null
            } else {
                {
                    story.open()
                    asked.value = true
                }
            }

    internal fun leave() {
        asked.value = false
    }
}

@Composable
fun rememberPlanStory(
    goal: PathGoal,
    facts: StoryFacts?,
): PlanStory {
    val asked = rememberSaveable(goal.id.toString()) { mutableStateOf(false) }
    return PlanStory(rememberStory(goal.id.toString(), goal.kind), facts, asked)
}

private fun GoalNextView.Study.firstKey() = block.stops.firstOrNull()?.key

/**
 * Main's `keepShownStops`: the stops the reveal showed first, with each one's latest state. A block that gains stops
 * while the learner looks keeps the ones they saw, so nothing moves under them. Start follows the latest next stop, so a
 * lesson finished elsewhere meanwhile is never the one it opens; with none of the shown stops left to start, it leads to
 * Learn.
 */
internal fun keepShownStops(
    shown: GoalNextView?,
    read: GoalNextView?,
): GoalNextView? {
    if (shown !is GoalNextView.Study) return read
    if (read !is GoalNextView.Study || read.firstKey() != shown.firstKey()) return shown
    val latest = read.block.stops.associateBy { it.key }
    return shown.copy(nextKey = read.nextKey, block = shown.block.copy(stops = shown.block.stops.map { latest[it.key] ?: it }))
}

/** Main's `getFirstSet`: the first set with the stop Start opens; null while its lessons are being chosen. */
internal fun firstSet(next: GoalNextView?): FirstSet? {
    val study = next as? GoalNextView.Study ?: return null
    val stop = study.block.stops.firstOrNull { it.key == study.nextKey } ?: return null
    return FirstSet(study, stop)
}

@Composable
fun rememberRevealShown(
    plan: Plan,
    goal: PathGoal,
    plans: PlanStore,
    stops: GoalStopStore?,
    reveal: RevealViewModel,
    onTailor: (() -> Unit)? = null,
    story: PlanStory? = null,
): RevealShown {
    FollowRevealRebuild(goal, plans, stops)
    // Without the goal's sets (a host with none), Start leads to Learn.
    val resource = stops?.next?.get(goal.id)
    val nextState = resource?.collectShown()?.value ?: LoadState.Empty
    var shownNext by remember(goal.id) { mutableStateOf<GoalNextView?>(null) }
    val next = keepShownStops(shownNext, nextState.value)
    SideEffect { if (shownNext !is GoalNextView.Study) shownNext = next }
    val first = firstSet(next)
    val reading = nextState == LoadState.Idle || nextState == LoadState.Loading
    val preparing = next is GoalNextView.Preparing
    // The first set is being chosen, or its first lesson written: read again until it's there.
    rememberPoll(active = resource != null && (preparing || first?.stop?.writing == true)) { resource?.refreshed() == true }
    return RevealShown(
        plan = plan,
        goal = goal,
        first = first,
        preparing = reading || preparing,
        starting = reveal.starting || reading,
        failure = reveal.failed,
        onStart = { reveal.start(goal.id.toString(), first?.let { it.stop.ref(goal.id) }) },
        onTailor = onTailor.takeUnless { reveal.starting },
        story = story,
    )
}

/** A goal whose lessons are being written for another audience reads its plan and first set again once they're ready. */
@Composable
private fun FollowRevealRebuild(
    goal: PathGoal,
    plans: PlanStore,
    stops: GoalStopStore?,
) {
    val preparing = goal.rebuild == PathGoal.Rebuild.PREPARING
    var followed by remember(goal.id) { mutableStateOf(false) }

    WhileShown(preparing, goal.id) {
        followed = true
        while (true) {
            delay(PLAN_REBUILD_REFRESH)
            plans.plan[goal.id].refresh()
        }
    }
    LaunchedEffect(preparing, goal.id) {
        if (!preparing && followed) {
            plans.plan[goal.id].refresh()
            stops?.next?.get(goal.id)?.refresh()
            followed = false
        }
    }
}

/**
 * Main's `RevealBody`: the plan's first screen. Its first set as a line of stops, "Your plan is ready" with the goal's name
 * ([goalName], none on Learn and Plan, whose switcher names it), the set's lessons with the one Start opens highlighted,
 * and what the rest of the plan holds behind one row ([pathInline]; beside the column, a pane holds it). "How it works"
 * opens the plan's story in its place, and Back closes it. Under the page's own title ([titled]) it heads a section.
 */
@Composable
fun ColumnScope.RevealContent(
    shown: RevealShown,
    pathInline: Boolean,
    goalName: String?,
    titled: Boolean = false,
) {
    val told = shown.story?.takeIf { it.shown }
    val facts = told?.facts
    if (told != null && facts != null) {
        BackHandler(onBack = told::leave)
        HowItWorks(told.story, facts, titled = titled)
        return
    }
    val first = shown.first
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        if (first != null) {
            FirstSetLine(first)
        } else if (shown.preparing) {
            PreparingLine()
        }
        val title = stringResource(if (shown.preparing) R.string.onboarding_reveal_choosing else R.string.wait_plan_ready)
        if (titled) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        } else {
            StepHeading(title, description = goalName)
        }
    }
    first?.let { FirstSetRows(it, busy = shown.starting, onStart = shown.onStart) }
    val hasPath = pathInline && shown.plan.stages.isNotEmpty()
    val howItWorks = shown.story?.open
    if (hasPath || howItWorks != null) {
        Column(Modifier.bleed(LIST_ITEM_INSET).dividedRows()) {
            if (hasPath) RevealPathRow(shown)
            if (hasPath && howItWorks != null) ListDivider()
            howItWorks?.let {
                ListRow(
                    headline = { Text(stringResource(R.string.how_it_works_open)) },
                    onClick = it,
                    leading = { MarkIcon(R.drawable.ic_signpost) },
                )
            }
        }
    }
}

@Composable
private fun FirstSetLine(first: FirstSet) {
    val stops = first.next.block.stops
    StopsLine(
        stops = stops.map { it.lineStop },
        next = stops.indexOf(first.stop),
        label = setProgressWords(stops.map { it.status }),
        // The plan is ready, so its next stop shows its own mark; a lesson still being written says so on its row.
        state = NextStopState.Ready,
        goesOn = first.next.following != null,
    )
}

@Composable
private fun PreparingLine() {
    StopsLine(
        stops = PREPARING_STOPS,
        next = 0,
        label = stringResource(R.string.onboarding_reveal_getting_ready),
        state = NextStopState.Waiting,
        goesOn = true,
    )
}

private val PREPARING_STOPS = List(3) { LineStop(LearnKind.Lesson) }

/** The first set's stops: "Start here" over a set nobody touched yet, the stop Start opens as the tile. */
@Composable
private fun FirstSetRows(
    first: FirstSet,
    busy: Boolean,
    onStart: () -> Unit,
) {
    val stops = first.next.block.stops
    val untouched = stops.firstOrNull()?.key == first.stop.key

    PageSection(
        stringResource(if (untouched) R.string.onboarding_reveal_start_here else R.string.plan_up_next),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // The line already shows the ones done, such as a first lesson finished before the plan.
        val ahead = stops.filter { it.status != StopStatus.Done && it.status != StopStatus.Known }
        StopRows(ahead, first.stop.key, Modifier.bleed(LIST_ITEM_INSET)) { stop, isNext, divider ->
            StopRow(
                if (isNext) stop.copy(summary = null) else stop,
                isNext,
                onOpen = if (isNext) onStart else null,
                busy = isNext && busy,
                divider = divider,
            )
        }
    }
}

/** Main's `RevealPathRow`: the plan's stages, opened without leaving the screen as the Plan draws them; nothing opens from there. */
@Composable
private fun RevealPathRow(shown: RevealShown) {
    var open by rememberSaveable { mutableStateOf(false) }
    val count = pathCount(shown) ?: return
    ListRow(
        headline = { Text(stringResource(R.string.plan_your_path)) },
        onClick = { open = true },
        leading = { MarkIcon(R.drawable.ic_map) },
        meta = { Text(count, style = MaterialTheme.zoonkType.data) },
    )
    if (open) {
        TitledSheet(stringResource(R.string.plan_your_path), onDismiss = { open = false }) {
            PathStageList(shown.plan.stages, links = null, Modifier.bleed(LIST_ITEM_INSET))
        }
    }
}

@Composable
private fun pathCount(shown: RevealShown): String? =
    shown.plan.stages.size
        .takeIf { it > 0 }
        ?.let { pluralStringResource(R.plurals.onboarding_reveal_stages, it, it) }

/** The action says where it leads: the first stop, or on into a set already started. */
@Composable
private fun startLabel(shown: RevealShown): String =
    stringResource(
        if (shown.first != null && shown.first.stop.status != StopStatus.Active) {
            R.string.onboarding_reveal_start
        } else {
            R.string.onboarding_continue
        },
    )

@Composable
fun RevealBar(shown: RevealShown) {
    shown.story?.takeIf { it.shown }?.let {
        HowItWorksActions(it.story)
        return
    }
    TaskActions { main ->
        shown.onTailor?.let { tailor ->
            QuietAction(onClick = tailor) { Text(stringResource(R.string.onboarding_tailor_my_plan)) }
        }
        Button(busy = shown.starting, onClick = shown.onStart, modifier = main) { Text(startLabel(shown)) }
    }
}

fun RevealShown.barNote(): (@Composable () -> Unit)? =
    when {
        failure != null -> {
            { RevealFailureLine(failure) }
        }

        else -> {
            null
        }
    }

@Composable
private fun RevealFailureLine(failure: RevealFailure) {
    Text(
        stringResource(if (failure == RevealFailure.Save) R.string.onboarding_save_failed else R.string.learn_step_open_failed),
        color = MaterialTheme.colorScheme.error,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    )
}

/** The supporting pane: "Your path", with its own scroll and margins, as the setup's plan-so-far pane has. */
@Composable
fun RevealPathPane(shown: RevealShown) {
    if (pathCount(shown) == null) return
    PageSection(stringResource(R.string.plan_your_path), Modifier.verticalScroll(rememberScrollState()).padding(24.dp)) {
        PathStageList(shown.plan.stages, links = null, Modifier.bleed(LIST_ITEM_INSET))
    }
}

/** A tab's reveal Start, for the goal it shows: Learn read again and the first stop started from the app's container. */
@Composable
fun rememberTabReveal(
    app: AppContainer,
    navigator: AppNavigator,
): RevealViewModel {
    val summary by app.learnerSummary.summary.collectShown()
    return rememberReveal(
        app.onboarding,
        RevealDoors({ app.home.learn.refresh() }, app.goalStops),
        navigator,
        key = "reveal-${summary.value?.planGoal?.id}",
    )
}

/**
 * Learn and Plan for a goal whose plan is ready but not seen yet: the reveal itself in the tab's [frame], laid out as the
 * setup's at every width, so one press ends it and opens the first lesson. Until the plan is read, or while an exam's
 * documents are still read, [fallback] shows. [facts] are what the plan's story says of the goal. [reveal] is the tab's own ([rememberTabReveal]), and [titled] says its frame
 * holds the page's title.
 */
@Composable
fun TabPlanReveal(
    plans: PlanStore,
    stops: GoalStopStore?,
    reveal: RevealViewModel,
    goal: PathGoal,
    buddy: BuddyLook,
    frame: RevealFrame,
    fallback: @Composable () -> Unit,
    facts: StoryFacts? = null,
    onTailor: (() -> Unit)? = null,
    titled: Boolean = false,
) {
    val state by plans.plan[goal.id].collectShown()
    val plan = state.value?.plan
    if (plan == null || !plan.ready || plan.notice == Plan.Notice.READING) {
        fallback()
        return
    }
    val shown = rememberRevealShown(plan, goal, plans, stops, reveal, onTailor, rememberPlanStory(goal, facts))
    CompositionLocalProvider(LocalSetupBuddy provides buddy) {
        key(shown.tellsStory) {
            frame(
                shown.barNote(),
                { RevealBar(shown) },
                { RevealPathPane(shown) },
            ) { beside -> RevealContent(shown, pathInline = !beside, goalName = null, titled = titled) }
        }
    }
}

/**
 * A page that frames the reveal as the setup does: its [note] and [bar] at the bottom, and [aside] (what the plan holds) in
 * a supporting pane where the window has room, its content told whether the pane is [beside] it.
 */
typealias RevealFrame = @Composable (
    note: (@Composable () -> Unit)?,
    bar: @Composable ColumnScope.() -> Unit,
    aside: @Composable () -> Unit,
    content: @Composable ColumnScope.(beside: Boolean) -> Unit,
) -> Unit
