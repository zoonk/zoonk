package com.zoonk.android.feature.brands

import com.zoonk.api.models.LessonVisitInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/**
 * Tells a company how far one visit to its lesson got. Nothing goes out before the first press, each thing goes out once, and
 * nothing on screen waits for it or hears that it failed.
 */
class LessonVisit(
    /** Times the pause on a screen. */
    private val scope: CoroutineScope,
    private val send: (LessonVisitInput) -> Unit,
) {
    private val seen = mutableSetOf<UUID>()
    private var waiting = emptyList<UUID>()
    private var pause: Job? = null
    private var isOpened = false
    private var isFinished = false
    private var hasGoneOn = false

    fun open() {
        if (isOpened) return
        isOpened = true
        tell(LessonVisitInput(opened = true))
    }

    fun reach(stepId: String) {
        val id = runCatching { UUID.fromString(stepId) }.getOrNull() ?: return
        if (!seen.add(id)) return
        waiting = waiting + id
        if (!isOpened) return
        pause?.cancel()
        pause =
            scope.launch {
                delay(PAUSE)
                leave()
            }
    }

    fun finish() {
        if (isFinished) return
        isFinished = true
        tell(LessonVisitInput(finished = true))
    }

    fun goOn() {
        if (hasGoneOn) return
        hasGoneOn = true
        tell(LessonVisitInput(wentOn = true))
    }

    /** Sends the screens they passed since the last call, as they stop on one or leave. */
    fun leave() {
        if (isOpened && waiting.isNotEmpty()) tell(LessonVisitInput())
    }

    private fun tell(moment: LessonVisitInput) {
        pause?.cancel()
        send(moment.copy(reached = waiting.ifEmpty { null }))
        waiting = emptyList()
    }

    private companion object {
        val PAUSE = 4.seconds
    }
}
