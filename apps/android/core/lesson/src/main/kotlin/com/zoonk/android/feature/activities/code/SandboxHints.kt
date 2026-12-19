package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Badge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.activities.ActivityHintRow
import com.zoonk.android.feature.activities.LocalPracticeHelp
import com.zoonk.android.feature.activities.ReportWork
import com.zoonk.android.feature.activities.restoredWork
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.liveLimit
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.api.models.ActivityHint
import com.zoonk.api.models.ActivityHintFocus
import com.zoonk.api.models.ActivityHintRequest
import com.zoonk.api.models.ActivityHintRequestWork
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.time.Clock
import java.util.UUID
import kotlin.time.Duration
import kotlin.time.Duration.Companion.nanoseconds

/** The lesson a code exercise is drawn in; only a lesson's own player provides it. */
val LocalExerciseHelp = staticCompositionLocalOf<ExerciseHelp?> { null }

/** Main's `template` for the exercise events. */
internal enum class ExerciseTemplate(
    val id: String,
) {
    CodeRunner("codeRunner"),
    SqlPlayground("sqlPlayground"),
}

/** Main's hint `focus`: the one place a hint is about, [index] counting from 1. */
internal data class HintFocus(
    val target: HintTarget,
    val index: Int,
)

internal enum class HintTarget { Line, Input }

private fun ActivityHintFocus.shown(): HintFocus? {
    val target =
        when (kind) {
            ActivityHintFocus.Kind.LINE -> HintTarget.Line
            ActivityHintFocus.Kind.INPUT -> HintTarget.Input
            else -> return null
        }
    return HintFocus(target, index.toInt())
}

internal sealed interface HintProblem {
    /** No hint came: the connection, our servers, or a tap the server already answered. */
    data object Failed : HintProblem

    data class Refused(
        val limit: Limit,
    ) : HintProblem
}

/**
 * Main's `useSandboxHints` for one screen: Hint asks for a hint about the learner's own work, twice a visit, and then the seat
 * offers the Solution. A refusal offers it at once; a hint that couldn't come (offline, our servers) leaves the seat on Hint
 * to try again, and a second one in a row offers the Solution, so nobody is stranded. A 409 (the tap already asked) moves
 * nothing. A hint that lands after the work changed counts but isn't shown, and a shown one leaves the screen once the work
 * changes, kept only to send as [previous]. The seat gains its dot once the learner seems stuck ([finish], [offered]).
 * Everything is held for the step's visit, which a rotation keeps and leaving the step ends.
 */
internal class HintsModel(
    private val hints: ActivityHints,
    private val stepId: String,
    private val lessonId: String,
    private val template: ExerciseTemplate,
    private val tracker: EventTracker,
    private val clock: Clock,
) : ViewModel() {
    private var job: Job? = null

    val visit = Visit(onEnd = ::clear)

    /** The last hint shown, which the next request sends; non-null once a hint helped on this visit. */
    var previous by mutableStateOf<String?>(null)
        private set

    /** Whether [previous] still describes the work on the screen, so it shows. */
    var showsPrevious by mutableStateOf(false)
        private set

    var focus by mutableStateOf<HintFocus?>(null)
        private set

    var solution by mutableStateOf(false)
        private set

    var problem by mutableStateOf<HintProblem?>(null)
        private set

    var loading by mutableStateOf(false)
        private set

    var asked by mutableStateOf(false)
        private set

    var offered by mutableStateOf(false)
        private set

    private var savedHint: ActivityHint? = null
    private var written = 0
    private var failures = 0
    private var stale = false
    private var matchTracked = false
    private var progress = RunProgress()

    /** The foreground time left before the dot shows, which only progress gives back in full. */
    var waitLeft: Duration = HintOffer.WAIT
        private set

    fun restore(ladder: HintLadder) {
        written = ladder.written.coerceIn(0, MAX_HINTS)
        failures = if (ladder.failed) 1 else 0
        savedHint = ladder.hint
        previous = ladder.previous
        showsPrevious = ladder.hint != null
        focus = ladder.hint?.focus?.shown()
        solution = ladder.solution
        asked = solution || written > 0 || failures > 0
    }

    fun ladder() = HintLadder(failures > 0, savedHint.takeIf { showsPrevious }, previous, solution, written)

    fun ask(work: ActivityHintRequestWork) {
        if (loading) return
        val started = visit.number
        val number = written + 1
        val request = ActivityHintRequest(UUID.randomUUID(), work, previous)
        stale = false
        loading = true
        problem = null
        asked = true
        tracker.track(AnalyticsEvent.ActivityHintAsked(lessonId, template.id, number))
        job =
            viewModelScope.launch {
                val result = hints.hint(stepId, request)
                if (visit.number != started) return@launch
                loading = false
                when (result) {
                    is MutationResult.Done -> {
                        written += 1
                        failures = 0
                        solution = written == MAX_HINTS
                        if (stale) return@launch
                        tracker.track(AnalyticsEvent.ActivityHintShown(lessonId, template.id, number))
                        savedHint = result.value
                        previous = result.value.text
                        showsPrevious = true
                        focus = result.value.focus?.shown()
                    }

                    is MutationResult.Failed -> {
                        val limit = Limit.of(result, clock.instant())?.takeUnless { result.status == ALREADY_ASKED }
                        if (result.status == ALREADY_ASKED) return@launch
                        if (limit == null) failures += 1
                        if (limit != null || failures == FAILURES_BEFORE_SOLUTION) solution = true
                        problem = limit?.let(HintProblem::Refused) ?: HintProblem.Failed.takeUnless { solution }
                    }

                    MutationResult.Obsolete -> {}
                }
            }
    }

    /** The Solution, asked for in the seat: the frame submits it. */
    fun showSolution() {
        tracker.track(AnalyticsEvent.ActivitySolutionShown(lessonId, template.id))
    }

    /**
     * Main's `change`: the work changed, so a hint on its way is dropped when it lands, a failure's note goes and, unless only a
     * new run started on the same work ([edited] false), the shown hint goes too. The mark goes when its own place changed
     * ([target], at [index] when given) or on a start over ([reset]).
     */
    fun change(
        target: HintTarget?,
        index: Int? = null,
        reset: Boolean = false,
        edited: Boolean = true,
    ) {
        stale = true
        problem = null
        if (edited) showsPrevious = false
        val mark = focus ?: return
        if (reset || (mark.target == target && (index == null || mark.index == index))) focus = null
    }

    /** Main's `editInput`: typing in the input moves the mark only when the line it's on changed. */
    fun editInput(
        input: List<String>,
        text: String,
    ) {
        val index = focus?.takeIf { it.target == HintTarget.Input }?.index?.minus(1) ?: 0
        change(if (text.split("\n").getOrNull(index) == input.getOrNull(index)) null else HintTarget.Input)
    }

    /** Main's `finish`: a run that ended without a match, for the stuck offer. */
    fun finish(
        error: Boolean,
        matches: Set<Int>,
    ) {
        progress = progress.next(error, matches)
        if (progress.stalled == 0) {
            waitLeft = HintOffer.WAIT
        } else if (progress.stalled >= HintOffer.RUNS) {
            offered = true
        }
    }

    fun waited(time: Duration) {
        waitLeft = (waitLeft - time).coerceAtLeast(Duration.ZERO)
        if (waitLeft == Duration.ZERO) offered = true
    }

    /** The step was checked: a hint still on its way would describe work that's done. */
    fun drop() {
        job?.cancel()
        loading = false
    }

    /** A step checked right after a hint, once a visit. */
    fun matched() {
        if (previous == null || matchTracked) return
        matchTracked = true
        tracker.track(AnalyticsEvent.ActivityMatchedAfterHint(lessonId, template.id))
    }

    private fun clear() {
        job?.cancel()
        savedHint = null
        previous = null
        showsPrevious = false
        focus = null
        solution = false
        problem = null
        loading = false
        asked = false
        offered = false
        written = 0
        failures = 0
        stale = false
        matchTracked = false
        progress = RunProgress()
        waitLeft = HintOffer.WAIT
    }
}

private const val MAX_HINTS = 2
private const val FAILURES_BEFORE_SOLUTION = 2
private const val ALREADY_ASKED = 409

/**
 * The step's hints, where the lesson offers them: never on an explanation screen ([isExploring]), in a quick check or outside a
 * lesson's own player. While [isChecked] the mark and a hint on its way go; the stuck clock runs only while the screen is in
 * front of the learner and no run is going.
 */
@Composable
internal fun rememberSandboxHints(
    stepId: String,
    template: ExerciseTemplate,
    isExploring: Boolean,
    isChecked: Boolean,
    isCorrect: Boolean?,
    isRunning: Boolean,
): HintsModel? {
    if (LocalPracticeHelp.current?.personal == false) return null
    val help = LocalExerciseHelp.current
    val hints = help?.hints?.takeIf { !isExploring && stepId.isNotEmpty() } ?: return null
    val tracker = LocalEventTracker.current
    val clock = LocalClock.current
    val ladder = restoredWork<HintLadder?>("ladder") { null }
    val retained = viewModel(key = "hints:$stepId") { HintsModel(hints, stepId, help.lessonId, template, tracker, clock) }
    val model = remember(retained) { retained.apply { if (!asked && ladder != null) restore(ladder) } }
    ReportWork("ladder", model.ladder())
    VisitOf(model.visit)

    val helped = model.previous != null
    LaunchedEffect(model, helped) {
        if (helped) help.onHinted(stepId)
    }
    LaunchedEffect(model, isChecked, isCorrect) {
        if (isChecked) model.drop()
        if (isChecked && isCorrect == true) model.matched()
    }
    val counting = !isChecked && !model.asked && !isRunning && !model.offered
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(model, counting, lifecycle) {
        if (!counting) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            val wait = model.waitLeft
            val from = System.nanoTime()
            var over = false
            try {
                delay(wait)
                over = true
            } finally {
                model.waited(if (over) wait else (System.nanoTime() - from).nanoseconds)
            }
        }
    }
    return model
}

/** Main's `HintButton`: Hint, or Solution once hints are used up or can't come, in one seat holding both labels' room. */
@Composable
internal fun HintButton(
    model: HintsModel,
    isChecked: Boolean,
    isRunning: Boolean,
    onHint: () -> Unit,
    onSolution: () -> Unit,
) {
    Box {
        OutlinedButton(
            onClick = {
                if (model.solution) {
                    model.showSolution()
                    onSolution()
                } else {
                    onHint()
                }
            },
            modifier = Modifier.fillMaxSize(),
            enabled = !isChecked && !isRunning && !model.loading,
            busy = model.loading,
            leadingIcon = { ButtonIcon(if (model.solution) R.drawable.ic_code else R.drawable.ic_lightbulb) },
            size = ButtonSize.Large,
        ) {
            Box(contentAlignment = Alignment.Center) {
                Text(stringResource(R.string.activities_code_hint), if (model.solution) Modifier.reservesRoom() else Modifier)
                Text(stringResource(R.string.activities_code_solution), if (model.solution) Modifier else Modifier.reservesRoom())
            }
        }
        if (model.offered && !model.asked && !isChecked) {
            Badge(Modifier.align(Alignment.TopEnd).padding(4.dp), containerColor = MaterialTheme.colorScheme.primary)
        }
    }
}

/**
 * Main's `HintNote`: the hint's one row, under the comparison for code and under Run for a query: the screen's own note for
 * the output a run printed ([runHint]), which a written hint replaces, or why no hint came. It holds its room once one was
 * asked for, and once checked it keeps its room unseen, so nothing below it moves.
 */
@Composable
internal fun HintNote(
    model: HintsModel?,
    runHint: String?,
    isChecked: Boolean,
    navigator: AppNavigator?,
) {
    val problem = model?.problem
    val hint = model?.previous?.takeIf { model.showsPrevious } ?: runHint
    // A hint the work outgrew leaves, its room kept, so nothing below it moves.
    val outgrown = model?.previous.takeIf { hint == null }
    val held = model?.asked == true || model?.loading == true
    val loading = model?.loading == true
    val limit = liveLimit((problem as? HintProblem.Refused)?.limit)
    val failed = problem == HintProblem.Failed
    if (hint == null && outgrown == null && !held && !failed && limit == null) return
    val shown = !isChecked && (hint != null || problem != null)
    // The whole hint comes into sight, even when the exercise's top scrolls away for it.
    val reveal = if (shown) Modifier.revealWhenShown(key = hint to problem) else Modifier

    Box(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp)
            .then(reveal)
            .then(if (isChecked) Modifier.reservesRoom() else Modifier.semantics { liveRegion = LiveRegionMode.Polite }),
    ) {
        when {
            limit != null -> {
                LimitNotice(
                    limit,
                    LimitSubject.Help,
                    onCreateAccount = { navigator?.open(AppRoute.Login) },
                    onSubscribe = { navigator?.open(AppRoute.Subscription) },
                )
            }

            failed -> {
                Text(
                    stringResource(R.string.activities_code_hint_failed),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }

            hint != null -> {
                ActivityHintRow(hint)
            }

            outgrown != null && !loading -> {
                ActivityHintRow(outgrown, Modifier.holdsRoomOnly())
            }
        }
    }
}

@Serializable
internal data class HintLadder(
    val failed: Boolean,
    val hint: ActivityHint?,
    val previous: String? = null,
    val solution: Boolean,
    val written: Int,
)
