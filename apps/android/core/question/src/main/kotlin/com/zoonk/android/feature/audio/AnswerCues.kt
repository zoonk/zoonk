package com.zoonk.android.feature.audio

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalView

private fun answerSound(
    isCorrect: Boolean,
    duel: Boolean = false,
): SoundCue =
    if (duel) {
        if (isCorrect) SoundCue.Crack else SoundCue.Knock
    } else {
        if (isCorrect) SoundCue.Right else SoundCue.Miss
    }

/** A right or wrong answer is heard once, as its verdict shows; what it returns plays a pick. [silent] keeps only the touch. */
@Composable
fun rememberAnswerCues(
    sounds: Sounds?,
    silent: Boolean,
    isCorrect: Boolean?,
    checkKey: Any?,
    duel: Boolean = false,
): () -> Unit {
    val view = LocalView.current
    val check = checkKey.takeIf { isCorrect != null }
    var played by remember { mutableStateOf(check) }

    LaunchedEffect(sounds, duel) {
        sounds?.preload(
            listOf(SoundCue.Select, answerSound(true, duel), answerSound(false, duel)),
        )
    }

    LaunchedEffect(check) {
        if (isCorrect == null || check == played) return@LaunchedEffect
        played = check
        sounds?.play(answerSound(isCorrect, duel), view, silent)
    }

    return remember(sounds, view, silent) { { sounds?.play(SoundCue.Select, view, silent) } }
}
