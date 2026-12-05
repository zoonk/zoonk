package com.zoonk.android.feature.audio

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalView
import com.zoonk.android.feature.story.LocalStoryHost

private fun answerSound(
    isCorrect: Boolean,
    duel: Boolean = false,
): SoundCue =
    if (duel) {
        if (isCorrect) SoundCue.Crack else SoundCue.Knock
    } else {
        if (isCorrect) SoundCue.Right else SoundCue.Miss
    }

@Composable
fun rememberAnswerSounds(
    isCorrect: Boolean?,
    checkKey: Any?,
    duel: Boolean = false,
): () -> Unit {
    val host = LocalStoryHost.current
    val sounds = host.sounds
    val silent = !host.soundsOn()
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
