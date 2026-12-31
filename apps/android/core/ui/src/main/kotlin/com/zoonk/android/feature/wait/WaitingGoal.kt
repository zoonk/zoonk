package com.zoonk.android.feature.wait

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.api.models.PathGoal

/** The learner's goal a lesson was tried from, waiting on its own lesson 1. */
class WaitingGoal(
    val goalId: String,
    val name: String,
    val kind: PathGoal.Kind,
    val needsSetup: Boolean,
    /** A limit holds lesson 1, but not the lessons that are ready. */
    val playsReady: Boolean,
    val wait: SetupWait,
    val run: GenerationRun,
    /** Reads the goal again, for a lesson that may have been the learner's last. */
    val reread: suspend () -> Unit,
)

/** Read while the learner is on what shows it, following its run until lesson 1 is ready; null for a goal not theirs. */
sealed interface WaitingGoalRead {
    data object Loading : WaitingGoalRead

    data object None : WaitingGoalRead

    data class Shown(
        val goal: WaitingGoal,
    ) : WaitingGoalRead
}

@Composable
fun rememberWaitingGoal(
    app: AppContainer,
    goalId: String,
): WaitingGoalRead {
    val read by app.onboarding.onboardings[goalId].collectShown()
    val view = read.value
    val followed = rememberFollowedLessonOne(app.onboarding, goalId, view, GenerationKind.Placement)
    val lessonOne = followed.lessonOne
    return when {
        view != null -> {
            val hold = view.guide.lesson.hold
            WaitingGoalRead.Shown(
                WaitingGoal(
                    goalId,
                    view.goal.displayName,
                    view.goal.kind,
                    needsSetup = view.required.isNotEmpty(),
                    playsReady = hold?.playsReady == true,
                    setupWait(
                        lessonOne.lesson,
                        planReady = false,
                        readingNotice = false,
                        stop = lessonOne.stop,
                        limit = lessonOne.limit,
                    ),
                    followed.run,
                    reread = { app.onboarding.onboardings[goalId].refresh() },
                ),
            )
        }

        read is LoadState.Failed || read == LoadState.Empty -> {
            WaitingGoalRead.None
        }

        else -> {
            WaitingGoalRead.Loading
        }
    }
}

/** Main's `OwnLesson` at a tried lesson's end: the goal's chip over its lesson 1, ready, still written or held. */
@Composable
fun WaitingGoalLesson(goal: WaitingGoal) {
    val opened = rememberSaveable { goal.wait.key }
    LaunchedEffect(goal.goalId) { goal.reread() }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(goal.name)
        SetupStrip(goal.wait, goal.kind, goal.run, arrives = goal.wait.key != opened)
    }
}
