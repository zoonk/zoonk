package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.activities.code.HintOffer
import com.zoonk.android.feature.activities.code.LocalExerciseHelp
import com.zoonk.android.feature.activities.code.revealedAnswer
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.engine.distance
import com.zoonk.android.feature.player.engine.exploration
import com.zoonk.android.feature.player.engine.practice
import com.zoonk.android.feature.player.engine.round
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.LocalAskSimpler
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.richtext.RichText
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.nanoseconds

internal class PracticeHelp(
    val personal: Boolean,
    val recordPattern: ((String) -> Unit)?,
    val progress: (Int, Boolean) -> Unit,
)

@Composable
internal fun PracticeProgress(
    count: Int,
    failed: Boolean,
) {
    val help = LocalPracticeHelp.current
    LaunchedEffect(count, failed) { help?.progress?.invoke(count, failed) }
}

internal val LocalPracticeHelp = compositionLocalOf<PracticeHelp?> { null }

@Composable
internal fun rememberPracticeHelp(
    state: LessonPlayerState,
    actions: StepActions,
): PracticeHelp? {
    val step = state.currentStep ?: return null
    val task = step.content as? StepContent.Activity ?: return null
    val practice = step.practice ?: return null
    val shown = state.revealed[step.id] ?: 0
    val enabled = !state.bridge && state.phase == LessonPhase.Playing && shown == 0
    val currentActions by rememberUpdatedState(actions)
    val active by rememberUpdatedState(enabled)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var best by rememberSaveable(step.id, state.round(step.id)) { mutableDoubleStateOf(task.distance(null)) }
    val distance = task.distance((state.answers[step.id] as? LessonAnswer.Activity)?.answer)
    LaunchedEffect(distance) { if (enabled && distance < best) best = distance }
    LaunchedEffect(step.id, state.round(step.id), enabled, lifecycle, best) {
        if (!enabled) return@LaunchedEffect
        var remaining = HintOffer.WAIT
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            val start = System.nanoTime()
            try {
                delay(remaining)
                if (active) currentActions.hint(step.id)
            } finally {
                remaining -= (System.nanoTime() - start).nanoseconds
            }
        }
    }
    val personal = state.original == null && shown >= practice.hints.size
    return remember(step.id, state.round(step.id), personal) {
        val recordPattern: ((String) -> Unit)? =
            if (state.original !=
                null
            ) {
                { text -> currentActions.editPractice(step.id, "passingPattern", text) }
            } else {
                null
            }
        PracticeHelp(personal, recordPattern) { count, failed ->
            if (active && count > 0 && -count.toDouble() < best) best = -count.toDouble()
            if (active && failed) currentActions.hint(step.id)
        }
    }
}

@Composable
internal fun PracticeButton(
    state: LessonPlayerState,
    actions: StepActions,
) {
    val step = state.currentStep ?: return
    val task = step.content as? StepContent.Activity ?: return
    val practice = step.practice ?: return
    val solution = (state.revealed[step.id] ?: 0) >= practice.hints.size
    val sandbox = task.frame.template in setOf("codeRunner", "sqlPlayground")
    if (solution && (step.exploration || (sandbox && state.original == null && LocalExerciseHelp.current?.hints != null))) return
    OutlinedButton(onClick = {
        if (solution) {
            actions.select(LessonAnswer.Activity(revealedAnswer()))
            actions.runPrimary()
        } else {
            actions.hint(step.id)
        }
    }, enabled = state.phase == LessonPhase.Playing, leadingIcon = { ButtonIcon(R.drawable.ic_lightbulb) }) {
        Text(stringResource(if (solution) R.string.player_show_solution else R.string.activities_code_hint))
    }
}

internal fun LessonPlayerState.practiceNote(): (@Composable () -> Unit)? {
    val step = currentStep ?: return null
    val hint = step.practice?.hints?.getOrNull((revealed[step.id] ?: 0) - 1) ?: return null
    if (phase != LessonPhase.Playing || checkFailed || bridge) return null
    return {
        Row(
            Modifier.heightIn(max = 180.dp).verticalScroll(rememberScrollState()).semantics(mergeDescendants = true) {
                liveRegion =
                    LiveRegionMode.Polite
            },
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Buddy(LocalAskSimpler.current?.look ?: BuddyLook(), Modifier.size(22.dp), crop = BuddyCrop.Face)
            RichText(hint.text, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
