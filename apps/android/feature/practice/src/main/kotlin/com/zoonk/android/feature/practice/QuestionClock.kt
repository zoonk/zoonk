package com.zoonk.android.feature.practice

import androidx.compose.runtime.Composable
import androidx.lifecycle.compose.LifecycleResumeEffect

internal class QuestionClock(
    private val now: () -> Long,
) {
    private var since: Long? = now()
    private var elapsed = 0L

    fun restart() {
        elapsed = 0L
        if (since != null) since = now()
    }

    fun pause() {
        elapsed = durationMs()
        since = null
    }

    fun resume() {
        if (since == null) since = now()
    }

    fun durationMs(): Long = elapsed + (since?.let { (now() - it).coerceAtLeast(0) } ?: 0L)
}

@Composable
internal fun TrackQuestionTime(clock: QuestionClock) {
    LifecycleResumeEffect(clock) {
        clock.resume()
        onPauseOrDispose { clock.pause() }
    }
}
