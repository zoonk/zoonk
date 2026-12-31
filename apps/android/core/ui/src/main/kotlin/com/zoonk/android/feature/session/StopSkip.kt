package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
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
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

sealed class StopSkipSurface(
    val value: String,
) {
    class Learn(
        val read: Resource<LearnRead>,
    ) : StopSkipSurface("learn")

    data object NextStop : StopSkipSurface("nextStop")

    data object Task : StopSkipSurface("task")
}

/** What a skip left: what comes next, or the story of the block it ended. */
data class SkippedStop(
    val next: GoalNextView?,
    val story: AppRoute?,
)

/** A lesson this visit skipped, alone or with everything left on its [topic]. */
data class SkippedLesson(
    val stop: StopRef,
    val topic: Boolean,
)

/**
 * Main's `useOfferUndo`: "Lesson skipped" with Undo, which brings what left the path back from the Plan's "Skipped". It runs
 * on the app's scope, so it stays while the learner lands on Learn or the block's story, as main's toast does.
 */
class SkipUndo(
    private val app: AppContainer,
) {
    fun offer(skipped: SkippedLesson) {
        val (stop, topic) = skipped
        app.scope.launch {
            val message = if (topic) R.string.learn_topic_skipped else R.string.learn_lesson_skipped
            val answer = app.snackbars.showForResult(message, R.string.plan_undo)
            if (answer != SnackbarResult.ActionPerformed) return@launch
            if (app.plans.addBack(stop.goalId, stop.key, topic) is MutationResult.Failed) app.snackbars.show(R.string.learn_save_failed)
        }
    }
}

/** [prepare] runs first where a task has work to save, and stops the skip when it's false. [undo] is the frame's to offer. */
class StopSkipViewModel(
    private val stops: GoalStopStore,
    private val analytics: EventTracker,
    private val prepare: suspend () -> Boolean = { true },
    val undo: SkipUndo? = null,
) : ViewModel() {
    constructor(app: AppContainer, prepare: suspend () -> Boolean = { true }) : this(app.goalStops, app.analytics, prepare, SkipUndo(app))

    val visit = Visit()
    val skipped = visit.outcome<SkippedStop>()

    /** What this visit skipped, which can come back with one tap. */
    val undoable = visit.outcome<SkippedLesson>()
    val failed = visit.outcome<Unit>()
    var busy by mutableStateOf(false)
        private set

    fun skip(
        stop: StopRef,
        kind: StopKind,
        surface: StopSkipSurface,
        topic: Boolean = false,
    ) {
        if (busy) return
        val started = visit.number
        failed.clear()
        busy = true

        viewModelScope.launch {
            try {
                if (!prepare() || started != visit.number) return@launch
                when (val result = stops.skip(stop, topic)) {
                    is MutationResult.Done -> {
                        val answer = result.value
                        if (answer.skipped) analytics.track(AnalyticsEvent.StudyBlockSkipped(kind.blockKind, surface.value))
                        if (answer.skipped && kind == StopKind.Lesson) undoable.send(started, SkippedLesson(stop, topic))
                        val story = answer.story?.takeIf { it.beats.isNotEmpty() && started == visit.number }
                        skipped.send(started, SkippedStop(answer.next, story?.let { stops.tell(stop.goalId, it) }))
                        // Only Learn draws its cover from a separate read. A failed refresh keeps the old cover.
                        if (surface is StopSkipSurface.Learn) surface.read.freshState.first { it is LoadState.Loaded }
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

/** The study block a stop starts, as analytics counts them. */
private val StopKind.blockKind: String
    get() =
        when (this) {
            StopKind.Lesson -> "learn"
            StopKind.Practice, StopKind.Mistakes, StopKind.Test -> "practice"
            StopKind.Trickster, StopKind.Call, StopKind.Mock -> "checkpoint"
            StopKind.Essay -> "produce"
            StopKind.Review -> "review"
        }

@Composable
fun StopSkipVisit(
    model: StopSkipViewModel,
    snackbars: AppSnackbars,
) {
    VisitOf(model.visit)
    ActOn(model.failed) { snackbars.show(R.string.learn_save_failed) }
    ActOn(model.undoable) { skipped -> model.undo?.offer(skipped) }
}

/** A task's own way to skip its stop, the one [select] finds: back to Learn, or to the story of the block it ended. */
@Composable
fun studyBlockSkip(
    app: AppContainer,
    navigator: AppNavigator,
    modelKey: String = "study-block-skip",
    prepare: suspend () -> Boolean = { true },
    canSkip: Boolean = true,
    select: (PathStop) -> Boolean,
): StudyBlockSkipAction {
    val model = viewModel(key = modelKey) { StopSkipViewModel(app, prepare) }
    StopSkipVisit(model, app.snackbars)
    ActOn(model.skipped) { left ->
        val story = left.story
        if (story == null) {
            navigator.showRoot(AppTab.Learn)
        } else {
            navigator.closeTask()
            navigator.open(story)
        }
    }

    val today by app.home.learn.collectShown()
    val read = today.value as? LearnRead.Day
    val stop = read?.next?.rows?.firstOrNull { it.canSkip && select(it) }
    if (!canSkip || stop == null) return StudyBlockSkipAction(busy = model.busy)
    val ref = stop.ref(read.learn.goal.id)
    return StudyBlockSkipAction(model.busy, stop.kind.skipNoun) { model.skip(ref, stop.kind, StopSkipSurface.Task) }
}

val LocalStudyBlockSkip = staticCompositionLocalOf { StudyBlockSkipAction() }

data class StudyBlockSkipAction(
    val busy: Boolean = false,
    val noun: SkipNoun? = null,
    val skip: (() -> Unit)? = null,
)

/** What a skip leaves, named as its screen names it (main's `SkipNoun`), so "this" never reads as one question. */
enum class SkipNoun(
    internal val label: Int,
) {
    Call(R.string.study_block_skip_call),
    Challenge(R.string.study_block_skip_challenge),
    Lesson(R.string.study_block_skip_lesson),
    Mock(R.string.study_block_skip_mock),
    Practice(R.string.study_block_skip_practice),
    Review(R.string.study_block_skip_review),
    Test(R.string.study_block_skip_test),
    Writing(R.string.study_block_skip_writing),
}

@Composable
fun TaskBlockMenu(
    action: StudyBlockSkipAction,
    stop: PathStop? = null,
    label: String? = null,
    other: (@Composable (close: () -> Unit) -> Unit)? = null,
) {
    val skip = action.skip
    val noun = action.noun
    if (skip == null && other == null) return
    val description =
        label
            ?: if (stop ==
                null
            ) {
                stringResource(R.string.feedback_more)
            } else {
                stringResource(R.string.learn_step_more_options, stopTitle(stop))
            }
    StudyBlockOptions(description, enabled = !action.busy) { close ->
        other?.invoke(close)
        if (skip != null && noun != null) {
            SkipStudyBlockItem(noun, onClick = {
                close()
                skip()
            })
        }
    }
}

@Composable
private fun StudyBlockOptions(
    description: String,
    enabled: Boolean,
    items: @Composable (close: () -> Unit) -> Unit,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = description, enabled = enabled)
        DropdownMenu(expanded = open && enabled, onDismissRequest = { open = false }) {
            items { open = false }
        }
    }
}

@Composable
fun SkipStudyBlockItem(
    noun: SkipNoun,
    onClick: () -> Unit,
    enabled: Boolean = true,
) {
    DropdownMenuItem(
        text = { Text(stringResource(noun.label)) },
        onClick = onClick,
        enabled = enabled,
        leadingIcon = { Icon(painterResource(R.drawable.ic_fast_forward), contentDescription = null) },
    )
}
