package com.zoonk.android.feature.audio

import androidx.compose.runtime.Composable
import com.zoonk.android.feature.story.LocalStoryHost

@Composable
fun rememberAnswerSounds(
    isCorrect: Boolean?,
    checkKey: Any?,
    duel: Boolean = false,
): () -> Unit {
    val host = LocalStoryHost.current
    return rememberAnswerCues(host.sounds, silent = !host.soundsOn(), isCorrect, checkKey, duel)
}
