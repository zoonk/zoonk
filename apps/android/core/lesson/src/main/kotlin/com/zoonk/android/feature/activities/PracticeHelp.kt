package com.zoonk.android.feature.activities

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.activities.code.LocalExerciseHelp
import com.zoonk.android.feature.activities.code.revealedAnswer
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.TextButton

/** The help on a practice's own screen: hints on the learner's own code where they're offered, else only the solution. */
internal enum class PracticeHelp { Hints, Solution }

internal val LocalPracticeHelp = compositionLocalOf<PracticeHelp?> { null }

@Composable
internal fun practiceHelp(state: LessonPlayerState): PracticeHelp? {
    val step = state.currentStep?.takeIf { it.practice != null } ?: return null
    val isSandbox =
        (step.content as? StepContent.Activity)
            ?.frame
            ?.renderer
            ?.practice
            ?.sandbox == true
    val offersHints = state.original == null && isSandbox && LocalExerciseHelp.current?.hints != null
    return if (offersHints) PracticeHelp.Hints else PracticeHelp.Solution
}

@Composable
internal fun ShowSolution(
    state: LessonPlayerState,
    actions: StepActions,
) {
    if ((state.currentStep?.content as? StepContent.Activity)?.offersSolution != true) return
    TextButton(
        onClick = {
            actions.select(LessonAnswer.Activity(revealedAnswer()))
            actions.runPrimary()
        },
        enabled = state.phase == LessonPhase.Playing,
        leadingIcon = { ButtonIcon(R.drawable.ic_visibility) },
        size = ButtonSize.Small,
        edge = ButtonEdge.Start,
    ) { Text(stringResource(R.string.player_show_solution)) }
}
