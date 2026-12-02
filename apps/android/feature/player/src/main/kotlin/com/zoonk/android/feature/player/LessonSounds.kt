package com.zoonk.android.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalView
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState

/**
 * A sound and its haptic when a check comes back, on a first miss the learner fixes themselves, and when the lesson ends,
 * never while the learner goes back to review a screen; with the sounds setting off only the haptic plays.
 */
@Composable
fun LessonSounds(
    state: LessonPlayerState?,
    sounds: Sounds,
    enabled: Boolean,
) {
    val view = LocalView.current
    var previous by remember { mutableStateOf(state?.phase) }
    val phase = state?.phase
    val stepId = state?.currentStep?.id
    val isCorrect = stepId?.let { state.results[it]?.isCorrect }
    val missedTry = state?.missedTry != null

    LaunchedEffect(sounds) { sounds.preload(listOf(SoundCue.Select, SoundCue.Right, SoundCue.Miss, SoundCue.Done)) }

    var wasMissed by remember { mutableStateOf(missedTry) }
    LaunchedEffect(missedTry) {
        val missed = missedTry && !wasMissed
        wasMissed = missedTry
        if (missed) sounds.play(SoundCue.Miss, view, silent = !enabled)
    }

    LaunchedEffect(phase) {
        val changed = previous != null && previous != phase
        previous = phase

        if (!changed || state == null || state.reviewing) return@LaunchedEffect

        val cue =
            when {
                phase == LessonPhase.Completed -> SoundCue.Done
                phase == LessonPhase.Feedback && isCorrect != null -> if (isCorrect) SoundCue.Right else SoundCue.Miss
                else -> null
            }

        cue?.let { sounds.play(it, view, silent = !enabled) }
    }
}

/** A pick's sound and haptic, for [LocalAnswerPick] on the lesson's answers. */
@Composable
fun rememberPickSound(
    sounds: Sounds,
    enabled: Boolean,
): () -> Unit {
    val view = LocalView.current
    return remember(sounds, view, enabled) { { sounds.play(SoundCue.Select, view, silent = !enabled) } }
}
