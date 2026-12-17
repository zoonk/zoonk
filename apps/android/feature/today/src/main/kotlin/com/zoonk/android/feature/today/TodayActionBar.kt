package com.zoonk.android.feature.today

import androidx.annotation.StringRes
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import com.zoonk.android.R
import com.zoonk.android.feature.plan.ExamOverActions
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.LessonLimitAction
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.OpeningWaitLine
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.PracticeInsteadButton
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.WaitState
import com.zoonk.android.feature.session.isLong
import com.zoonk.android.feature.session.rememberWaitState
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.hasWayOn
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.BarNoteRoom
import com.zoonk.android.ui.scaffold.BottomBar

/** The page's one action; nothing to do leaves the page without a bar. */
internal sealed interface TodayMainAction {
    data class Start(
        val stop: PathStop,
    ) : TodayMainAction

    data class KeepGoing(
        val offer: NextLevel,
    ) : TodayMainAction

    data object ExamOver : TodayMainAction

    data object Prepare : TodayMainAction
}

internal val TodayModel.action: TodayMainAction?
    get() =
        when (val next = read.next) {
            is GoalNextView.Finished -> {
                next.offer?.takeUnless { it is NextLevel.Related }?.let(TodayMainAction::KeepGoing)
            }

            else -> {
                when {
                    examOver == null -> null
                    examOver -> TodayMainAction.ExamOver
                    next is GoalNextView.Preparing -> TodayMainAction.Prepare.takeUnless { preparing }
                    else -> study?.next?.takeUnless { it.hold?.hasWayOn == false }?.let(TodayMainAction::Start)
                }
            }
        }

/** Pinned to the bottom at every width; what it waits for or why it failed shows over the bar. */
@Composable
internal fun TodayActionBar(
    model: TodayModel,
    viewModel: TodayViewModel,
    skipping: Boolean,
    actions: TodayActions,
    beside: Boolean,
    noteRoom: BarNoteRoom,
) {
    val action = model.action ?: return
    val wait = rememberWaitState(viewModel.pending == TodayTap.Next || viewModel.pending == TodayTap.PracticeInstead)
    val failure = failure(viewModel.failed)

    BottomBar(
        columnWidth = PAGE_WIDTH,
        columnAtStart = beside,
        note =
            if (failure != null || wait != WaitState.None) {
                {
                    OpeningWaitLine(wait)
                    failure?.let { BarError(stringResource(it)) }
                }
            } else {
                null
            },
        noteRoom = noteRoom,
    ) {
        when (action) {
            is TodayMainAction.Start -> {
                StartActions(action.stop, viewModel, skipping, actions)
            }

            is TodayMainAction.KeepGoing -> {
                TaskActions { main ->
                    Button(
                        onClick = { viewModel.keepGoing(model.read, action.offer) },
                        main,
                        busy = viewModel.pending == TodayTap.KeepGoing,
                    ) {
                        Text(stringResource(R.string.story_next_level_keep_going))
                    }
                }
            }

            TodayMainAction.ExamOver -> {
                ExamOverBar(model, viewModel)
            }

            TodayMainAction.Prepare -> {
                TaskActions { main ->
                    Button(onClick = actions.prepare, main, busy = viewModel.pending == TodayTap.Prepare) {
                        Text(stringResource(R.string.today_get_lessons))
                    }
                }
            }
        }
    }
}

@StringRes
private fun failure(tap: TodayTap?): Int? =
    when (tap) {
        TodayTap.Next, TodayTap.PracticeInstead -> R.string.today_open_failed
        TodayTap.Prepare, TodayTap.KeepGoing -> R.string.today_save_failed
        is TodayTap.Stop, is TodayTap.Mission, null -> null
    }

/** One press starts the next stop or goes on with it, and a long task is as fine to skip as to start. */
@Composable
private fun StartActions(
    stop: PathStop,
    viewModel: TodayViewModel,
    skipping: Boolean,
    actions: TodayActions,
) {
    val limit = stop.hold
    if (limit != null) {
        TaskActions { main ->
            LessonLimitAction(limit, main, actions.navigate, enabled = !skipping && viewModel.pending == null)
        }
        return
    }
    val title = stopTitle(stop)
    val busy = viewModel.pending == TodayTap.Next
    val failed = viewModel.failed == TodayTap.Next
    val waiting = skipping || (viewModel.pending != null && !busy)
    TaskActions(
        back =
            if (stop.practiceKey != null) {
                {
                    PracticeInsteadButton(
                        busy = viewModel.pending == TodayTap.PracticeInstead,
                        enabled = !skipping && viewModel.pending == null,
                        onClick = { actions.start(stop, TodayTap.PracticeInstead) },
                    )
                }
            } else if (stop.canSkip && (stop.kind.isLong || failed)) {
                {
                    OutlinedButton(onClick = { actions.skip(stop) }, busy = skipping, enabled = viewModel.pending == null) {
                        Text(stringResource(R.string.today_skip))
                    }
                }
            } else {
                null
            },
    ) { main ->
        Button(
            onClick = { actions.start(stop, TodayTap.Next) },
            modifier = main.then(Modifier.semantics { stateDescription = title }),
            busy = busy,
            enabled = !waiting,
            focusableWhenDisabled = waiting,
        ) {
            val action =
                when {
                    failed -> R.string.load_failed_try_again
                    stop.status == StopStatus.Active -> R.string.today_continue_session
                    else -> R.string.today_start_session
                }
            Text(stringResource(action))
        }
    }
}

/** Main's `TodayExamOver`: the Plan's answers after the exam's date; the page says a failed save in the app's snackbars. */
@Composable
private fun ExamOverBar(
    model: TodayModel,
    viewModel: TodayViewModel,
) {
    val goal = model.today.goal
    val answer = viewModel.examOverAnswer?.takeIf { it.goalId == goal.id }

    ExamOverActions(
        goalTitle = goal.displayName,
        keeping = answer?.archive == false,
        archiving = answer?.archive == true,
        onArchive = { viewModel.archiveGoal(goal.id) },
        onKeepStudying = { viewModel.keepStudying(goal.id) },
    )
}
