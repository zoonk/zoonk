package com.zoonk.android.feature.wait

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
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
    val wait: SetupWait,
    val run: GenerationRun,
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
            WaitingGoalRead.Shown(
                WaitingGoal(
                    goalId,
                    view.goal.displayName,
                    view.goal.kind,
                    view.required.isNotEmpty(),
                    setupWait(lessonOne.lesson, planReady = false, readingNotice = false, stop = lessonOne.stop, tailor = false),
                    followed.run,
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

/** Main's `OwnLesson` at a tried lesson's end: the goal's chip over its lesson 1, ready or still written. */
@Composable
fun WaitingGoalLesson(
    goal: WaitingGoal,
    modifier: Modifier = Modifier,
) {
    val opened = rememberSaveable { goal.wait.key }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(goal.name)
        SetupStrip(goal.wait, goal.kind, goal.run, arrives = goal.wait.key != opened)
    }
}
