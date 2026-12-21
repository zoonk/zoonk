package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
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
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.richtext.RichText
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.nanoseconds

internal class PracticeHelp(
    val personal: Boolean,
    val hint: String?,
    val progress: (Int, Boolean) -> Unit,
) {
    var runHint by mutableStateOf<String?>(null)
}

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
    val personal =
        state.original == null && shown >= practice.hints.size &&
            task.frame.renderer
                ?.practice
                ?.sandbox == true && LocalExerciseHelp.current?.hints != null
    val hint = practice.hints.getOrNull(shown - 1)?.text
    return remember(step.id, state.round(step.id), personal, hint) {
        PracticeHelp(personal, hint) { count, failed ->
            if (active && count > 0 && -count.toDouble() < best) best = -count.toDouble()
            if (active && failed) currentActions.hint(step.id)
        }
    }
}

@Composable
internal fun PracticeHints(
    state: LessonPlayerState,
    actions: StepActions,
    help: PracticeHelp,
) {
    val step = state.currentStep ?: return
    val practice = step.practice ?: return
    val shown = state.revealed[step.id] ?: 0
    val hint = if (shown == 1) help.runHint ?: help.hint else help.hint
    val solution = shown >= practice.hints.size
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (!solution ||
            (!step.exploration && (step.content as? StepContent.Activity)?.frame?.template !in setOf("scene", "fillTable", "categorize"))
        ) {
            TextButton(
                onClick = {
                    if (solution) {
                        actions.select(LessonAnswer.Activity(revealedAnswer()))
                        actions.runPrimary()
                    } else {
                        actions.hint(step.id)
                    }
                },
                enabled = state.phase == LessonPhase.Playing,
                leadingIcon = { ButtonIcon(if (solution) R.drawable.ic_visibility else R.drawable.ic_lightbulb) },
                size = ButtonSize.Small,
                edge = ButtonEdge.Start,
            ) {
                Text(stringResource(if (solution) R.string.player_show_solution else R.string.activities_code_hint))
            }
        }
        if (hint != null) PracticeHintRow(hint)
    }
}

@Composable
internal fun PracticeHintRow(hint: String) {
    Row(
        Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Buddy(LocalAskSimpler.current?.look ?: BuddyLook(), Modifier.size(22.dp), crop = BuddyCrop.Face)
        RichText(hint, style = MaterialTheme.typography.bodyMedium)
    }
}
