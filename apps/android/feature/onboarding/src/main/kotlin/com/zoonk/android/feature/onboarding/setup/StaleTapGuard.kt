package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput

/** About one double tap: a learner moving on screen after screen on purpose is slower than this. */
private const val GUARD_MILLIS = 400L

/**
 * The next screen's buttons sit where the last one's were, so a second tap on a button that moved the screen would
 * press the next screen's. For a moment after a tap on the setup's bar moves to another screen, taps on that screen's
 * bar count for nothing, drawn as they always are; keyboard and TalkBack activations aren't touches and always count
 * (main's `StaleTapGuard`). Times are the touches' own, so the guard reads one clock.
 */
@Stable
internal class StaleTapGuard {
    private var current: Any? = null
    private var pressedOn: Any? = null
    private var pressedAt = 0L
    private var guardEnds = Long.MIN_VALUE

    /** [screen] showed: a tap on the bar of the screen before it moved here, so its own bar waits a moment. */
    fun shown(screen: Any) {
        guardEnds = if (pressedOn != null && pressedOn != screen) pressedAt + GUARD_MILLIS else Long.MIN_VALUE
        current = screen
        pressedOn = null
    }

    fun ignores(downAt: Long) = downAt < guardEnds

    /** A tap on the bar of the screen shown ended at [upAt]. */
    fun pressed(upAt: Long) {
        pressedOn = current
        pressedAt = upAt
    }
}

internal val LocalStaleTapGuard = staticCompositionLocalOf<StaleTapGuard?> { null }

/** Marks each screen's arrival, once as it shows. */
@Composable
internal fun StaleTapScreen(
    guard: StaleTapGuard,
    screen: Any,
) {
    DisposableEffect(guard, screen) {
        guard.shown(screen)
        onDispose {}
    }
}

/** The bar sees each touch before its buttons do: a stale one is swallowed whole, and the rest count as presses. */
internal fun Modifier.staleTaps(guard: StaleTapGuard?): Modifier =
    if (guard == null) {
        this
    } else {
        pointerInput(guard) {
            awaitEachGesture {
                val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                if (guard.ignores(down.uptimeMillis)) {
                    down.consume()
                    do {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        event.changes.forEach { it.consume() }
                    } while (event.changes.any { it.pressed })
                } else {
                    waitForUpOrCancellation(PointerEventPass.Initial)?.let { guard.pressed(it.uptimeMillis) }
                }
            }
        }
    }
