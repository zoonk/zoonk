package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.today.TodayRead
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockSkipResult
import kotlinx.coroutines.launch
import java.util.UUID

enum class BlockSkipSurface(
    val value: String,
) {
    Today("today"),
    NextStop("nextStop"),
    Task("task"),
}

class StudyBlockSkipViewModel(
    private val sessions: SessionSource,
    private val studySessions: StudySessionStore,
    private val today: Resource<TodayRead>,
    private val analytics: EventTracker,
    private val prepare: suspend () -> Boolean = { true },
    private val steps: SessionSteps? = null,
) : ViewModel() {
    constructor(app: AppContainer, prepare: suspend () -> Boolean = { true }) :
        this(app.sessions, app.studySessions, app.today.today, app.analytics, prepare, app.studyOpener)

    val visit = Visit()
    val completed = visit.outcome<UUID>()

    val stopped = visit.outcome<AppRoute>()
    val failed = visit.outcome<Unit>()
    var busy by mutableStateOf(false)
        private set

    fun change(
        goalId: UUID,
        day: DayView,
        step: DayStep,
        surface: BlockSkipSurface,
    ) {
        val skipped =
            when (step.skip) {
                StudyBlock.Skip.OFFER -> true
                StudyBlock.Skip.PUT_BACK -> false
                else -> return
            }
        if (busy) return
        val learner = sessions.current ?: return
        val started = visit.number
        failed.clear()
        busy = true

        viewModelScope.launch {
            try {
                if (!prepare() || started != visit.number || sessions.current != learner) return@launch
                val answer =
                    when (val result = studySessions.setBlockSkipped(goalId, day, step)) {
                        is MutationResult.Done -> {
                            result.value
                        }

                        is MutationResult.Failed -> {
                            if (sessions.current == learner) failed.send(started, Unit)
                            return@launch
                        }

                        MutationResult.Obsolete -> {
                            return@launch
                        }
                    }
                val completedOnServer =
                    answer is StudyBlockSkipResult.StudyBlockSkipAppliedValue || answer is StudyBlockSkipResult.StudyBlockSkipSettledValue
                val savedId = day.sessionId
                val sessionId = (answer as? StudyBlockSkipResult.StudyBlockSkipAppliedValue)?.value?.sessionId ?: savedId
                if (completedOnServer && started == visit.number) {
                    analytics.track(AnalyticsEvent.StudyBlockSkip(step.kind.value, surface.value, skipped))
                }
                when (surface) {
                    BlockSkipSurface.Today -> {
                        today.refresh()
                    }

                    BlockSkipSurface.NextStop -> {
                        if (savedId == null) today.refresh()
                        sessionId?.let { studySessions.day[it].refresh() }
                    }

                    BlockSkipSurface.Task -> {
                        today.refresh()
                        if (!completedOnServer && savedId != null) studySessions.day[savedId].refresh()
                    }
                }
                val moveOn = surface == BlockSkipSurface.NextStop || (surface == BlockSkipSurface.Task && completedOnServer)
                if (moveOn && sessionId != null && sessions.current == learner) {
                    completed.send(started, sessionId)
                }
            } finally {
                busy = false
            }
        }
    }

    fun stop(sessionId: UUID) {
        val steps = steps ?: return
        if (busy) return
        val started = visit.number
        failed.clear()
        busy = true
        viewModelScope.launch {
            try {
                if (!prepare() || started != visit.number) return@launch
                when (val result = steps.stop(sessionId)) {
                    is MutationResult.Done -> {
                        stopped.send(started, result.value)
                    }

                    is MutationResult.Failed -> {
                        failed.send(started, Unit)
                    }

                    MutationResult.Obsolete -> {}
                }
            } finally {
                busy = false
            }
        }
    }
}

@Composable
fun StudyBlockSkipVisit(
    model: StudyBlockSkipViewModel,
    snackbars: AppSnackbars,
) {
    VisitOf(model.visit)
    ActOn(model.failed) { snackbars.show(R.string.today_save_failed) }
}

@Composable
fun studyBlockSkip(
    app: AppContainer,
    navigator: AppNavigator,
    sessionId: UUID?,
    shownDate: String? = null,
    modelKey: String = "study-block-skip",
    select: (DayStep) -> Boolean,
    prepare: suspend () -> Boolean = { true },
    stops: Boolean = true,
    canSkip: Boolean = true,
    surface: BlockSkipSurface = BlockSkipSurface.Task,
): StudyBlockSkipAction {
    val model = viewModel(key = modelKey) { StudyBlockSkipViewModel(app, prepare) }
    StudyBlockSkipVisit(model, app.snackbars)
    ActOn(model.completed) { id ->
        if (surface == BlockSkipSurface.NextStop) navigator.afterNextStopSkip(app, id, shown = null) else navigator.showRoot(AppTab.Today)
    }
    ActOn(model.stopped) { route ->
        navigator.closeTask()
        navigator.open(route)
    }

    val read =
        if (sessionId != null) {
            val session by app.studySessions.day[sessionId].collectShown()
            session.value?.let { it.toDayView() to it.goalId }
        } else {
            val today by app.today.today.collectShown()
            (today.value as? TodayRead.Day)?.let { it.day to it.today.goal.id }
        }
    val day = read?.first?.takeIf { shownDate == null || it.localDate.toString() == shownDate }
    val goal = read?.second
    val step = day?.steps?.singleOrNull { select(it) && (!canSkip || it.skip == StudyBlock.Skip.OFFER) }
    return StudyBlockSkipAction(
        busy = model.busy,
        noun = step?.skipNoun,
        skip =
            if (canSkip && day != null && goal != null && step != null) {
                { model.change(goal, day, step, surface) }
            } else {
                null
            },
        stop = day?.sessionId?.takeIf { stops && step != null }?.let { saved -> { model.stop(saved) } },
    )
}

/** Main's skip from a next stop: the session's screen with its next stop in place, or Today once the skip ends the day. */
fun AppNavigator.afterNextStopSkip(
    app: AppContainer,
    sessionId: UUID,
    shown: UUID?,
) {
    val resource = app.studySessions.day[sessionId]
    val next =
        resource.state.value.value
            ?.nextBlockId
    if (resource.freshState.value !is LoadState.Loaded || next == null) {
        showRoot(AppTab.Today)
    } else if (shown != sessionId) {
        closeTask()
        open(AppRoute.Session(sessionId = sessionId.toString()))
    }
}

val LocalStudyBlockSkip = staticCompositionLocalOf { StudyBlockSkipAction() }

data class StudyBlockSkipAction(
    val busy: Boolean = false,
    val noun: SkipNoun? = null,
    val stop: (() -> Unit)? = null,
    val skip: (() -> Unit)? = null,
)

/** What a skip takes off the day, named as its screen names it (main's `SkipNoun`), so "this" never reads as one question. */
enum class SkipNoun { Call, Challenge, Lesson, Practice, Review, UnitCall, Writing }

val DayStep.skipNoun: SkipNoun
    get() =
        when {
            // A unit's call skipped is settled: it doesn't come back another day.
            unitCall != null -> SkipNoun.UnitCall

            isCall -> SkipNoun.Call

            checkpointFacts != null || kind == StudyBlock.Kind.CHECKPOINT -> SkipNoun.Challenge

            fullReview || kind == StudyBlock.Kind.REVIEW -> SkipNoun.Review

            kind == StudyBlock.Kind.LEARN -> SkipNoun.Lesson

            kind == StudyBlock.Kind.PRODUCE -> SkipNoun.Writing

            else -> SkipNoun.Practice
        }

private val SkipNoun.label: Int
    get() =
        when (this) {
            SkipNoun.Call -> R.string.study_block_skip_call
            SkipNoun.Challenge -> R.string.study_block_skip_challenge
            SkipNoun.Lesson -> R.string.study_block_skip_lesson
            SkipNoun.Practice -> R.string.study_block_skip_practice
            SkipNoun.Review -> R.string.study_block_skip_review
            SkipNoun.UnitCall -> R.string.study_block_skip_unit_call
            SkipNoun.Writing -> R.string.study_block_skip_writing
        }

@Composable
fun TaskBlockMenu(
    action: StudyBlockSkipAction,
    step: DayStep? = null,
    label: String? = null,
    other: (@Composable (close: () -> Unit) -> Unit)? = null,
) {
    if (action.skip == null && action.stop == null && other == null) return
    val description = label ?: if (step == null) stringResource(R.string.feedback_more) else studyBlockOptionsLabel(step)
    StudyBlockOptions(description, enabled = !action.busy) { close ->
        other?.invoke(close)
        val skip = action.skip
        val noun = action.noun
        if (skip != null && noun != null) {
            SkipStudyBlockItem(noun, onClick = {
                close()
                skip()
            })
        }
        action.stop?.let { stop ->
            DropdownMenuItem(
                text = { Text(stringResource(R.string.session_next_stop)) },
                onClick = {
                    close()
                    stop()
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_stop_circle), contentDescription = null) },
            )
        }
    }
}

@Composable
fun studyBlockOptionsLabel(step: DayStep): String = stringResource(R.string.today_step_more_options, blockTitle(step))

@Composable
fun StudyBlockOptions(
    description: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    quiet: Boolean = false,
    items: @Composable (close: () -> Unit) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = description, modifier = modifier, enabled = enabled, quiet = quiet)
        DropdownMenu(expanded = open && enabled, onDismissRequest = { open = false }) {
            items { open = false }
        }
    }
}

@Composable
fun SkipStudyBlockItem(
    noun: SkipNoun,
    onClick: () -> Unit,
    putBack: Boolean = false,
    enabled: Boolean = true,
) {
    val label = if (putBack) R.string.study_block_put_back else noun.label
    DropdownMenuItem(
        text = { Text(stringResource(label)) },
        onClick = onClick,
        enabled = enabled,
        // Main's lucide calendar plus and minus, Apple's calendar.badge.plus and calendar.badge.minus.
        leadingIcon = {
            Icon(painterResource(if (putBack) R.drawable.ic_calendar_add_on else R.drawable.ic_calendar_minus), contentDescription = null)
        },
    )
}
