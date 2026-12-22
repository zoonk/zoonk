package com.zoonk.android.feature.activities.play

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.keepScreenOn
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.play.drawing.InstrumentPosition
import com.zoonk.android.ui.theme.ZoonkMotion

/** The set under way, hands-free: the tuner, the hum that sets a singer's key, or the step to play. */
@Composable
fun PlaySetView(
    model: PlaySetModel,
    modifier: Modifier = Modifier,
) {
    val snapshot = model.snapshot
    val words = rememberPlayWords(model.set)
    val tuning = snapshot.tuning
    val strings = model.set.strings

    Box(if (snapshot.stage.isRunning) modifier.fillMaxSize().keepScreenOn() else modifier.fillMaxSize()) {
        when {
            tuning != null && strings != null -> TunerView(strings, tuning, words)
            snapshot.stage == PlayStage.Humming -> HumView { snapshot.hummed }
            else -> StepView(model.set, snapshot, words, LocalLeftHanded.current.isOn, pitch = { model.pitch })
        }
        PlayAnnouncer(model.set, snapshot, words)
    }
}

/** What to play now, where the hands go, and what comes next. */
@Composable
internal fun StepView(
    set: PlaySet,
    snapshot: PlaySnapshot,
    words: PlayWords,
    isLeftHanded: Boolean,
    pitch: () -> Double?,
) {
    val part = set.parts[snapshot.work.part]
    val shown = part.sequence.soundedFrom(snapshot.step) ?: return
    val step = part.sequence[shown] as PlayStep.Sounded
    val positions = remember(part) { part.steps.filterIsInstance<PlayStep.Sounded>().map { it.position } }

    if (set.drawing == PlaySet.Drawing.Voice) {
        PlayStageLayout(words.name(step)) { SungTrack(part, snapshot, words, pitch, it.fillMaxSize()) }
        return
    }

    PlayStageLayout(
        name = words.name(step),
        isBeside = set.drawing is PlaySet.Drawing.Holes,
        strip = { isTight -> PartTrack(part, set, snapshot, words, isTight) },
    ) { room ->
        InstrumentPosition(
            drawing = set.drawing,
            position = step.position,
            modifier = room.pulsing(snapshot.hint != null),
            positions = positions,
            hint = snapshot.hint?.midi,
            isFlipped = isLeftHanded,
        )
    }
}

/** Help draws the eye to the hands' place without a word. */
@Composable
private fun Modifier.pulsing(isOn: Boolean): Modifier {
    if (!isOn) return this
    val pulse by rememberInfiniteTransition(label = "hint").animateFloat(
        initialValue = 0.5f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(ZoonkMotion.FILL_MILLIS, easing = ZoonkMotion.EaseSwing), RepeatMode.Reverse),
        label = "hint",
    )
    return graphicsLayer { alpha = pulse }
}

/** Says each step to a learner who can't look at the screen. */
@Composable
private fun PlayAnnouncer(
    set: PlaySet,
    snapshot: PlaySnapshot,
    words: PlayWords,
) {
    val tuned = snapshot.tuning?.let { set.strings?.getOrNull(it.current) }
    val said =
        when {
            snapshot.stage == PlayStage.Paused -> stringResource(R.string.activities_play_paused)
            tuned != null -> stringResource(tuneWords(snapshot.tuning.direction), words.spokenString(tuned))
            snapshot.stage == PlayStage.Humming -> stringResource(R.string.activities_play_hum)
            snapshot.stage == PlayStage.Playing -> stepWords(set, snapshot, words)
            else -> ""
        }

    Box(
        Modifier.size(1.dp).semantics {
            liveRegion = LiveRegionMode.Polite
            contentDescription = said
        },
    )
}

private fun tuneWords(direction: TuningDirection?): Int =
    when (direction) {
        TuningDirection.Higher -> R.string.activities_play_tune_string_higher
        TuningDirection.Lower -> R.string.activities_play_tune_string_lower
        null -> R.string.activities_play_tune_string
    }

private fun stepWords(
    set: PlaySet,
    snapshot: PlaySnapshot,
    words: PlayWords,
): String {
    val part = set.parts[snapshot.work.part]

    // On the beat there's no time to say each note as it comes.
    if (snapshot.timeline != null) return part.steps.filterIsInstance<PlayStep.Sounded>().joinToString(", ") { words.spokenName(it) }

    val step = part.sequence.getOrNull(snapshot.step) as? PlayStep.Sounded ?: return ""
    val before = set.parts.take(snapshot.work.part).flatMap { it.steps } + part.sequence.take(snapshot.step)

    // The microphone hears a screen reader, so a shape is described only the first time.
    return if (before.any { it.asksTheSameAs(step) }) words.spokenName(step) else words.spoken(step)
}
