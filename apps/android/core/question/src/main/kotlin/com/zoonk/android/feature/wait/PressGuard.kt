package com.zoonk.android.feature.wait

import android.os.SystemClock
import android.view.KeyEvent.KEYCODE_DPAD_CENTER
import android.view.KeyEvent.KEYCODE_ENTER
import android.view.KeyEvent.KEYCODE_NUMPAD_ENTER
import android.view.KeyEvent.KEYCODE_SPACE
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.nativeKeyCode
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput

/** Nobody sees what came up and presses it this fast, so a press in that time was for what was there. */
internal const val UNSEEN_MILLIS = 400L

/**
 * Main's `usePressGuard`: keeps a press meant for the controls that were there from landing on the ones that took their
 * place. When the press was made decides (a touch's down, on the uptime clock), since a busy phone can deliver a tap long
 * after it. After a change the learner made, only a touch is held back, and with [afterOwnPress] only once a touch on the
 * controls before moved them; keys and TalkBack are meant. What arrives by itself (lesson 1 or the plan ready, a test
 * ready) holds back any press in that moment.
 */
@Stable
class PressGuard(
    private val afterOwnPress: Boolean = false,
) {
    private var shown: Any? = UNSET
    private var pressedOn: Any? = UNSET
    private var seenAt = Long.MIN_VALUE
    private var arrives = false

    /** [screen] is what the controls show now; a change to it opens the moment, from [at]. */
    fun show(
        screen: Any?,
        arrives: Boolean,
        at: Long,
    ) {
        // Nothing shown yet (null) is no screen a press could have been meant for.
        val changed = shown !== UNSET && shown != null && shown != screen
        if (changed) seenAt = if (arrives || !afterOwnPress || pressedOn == shown) at + UNSEEN_MILLIS else Long.MIN_VALUE
        if (shown != screen) pressedOn = UNSET
        shown = screen
        this.arrives = arrives
    }

    /** A touch on the controls went through, so the next ones they bring hold back the touch that may follow it. */
    fun pressed() {
        pressedOn = shown
    }

    fun ignoresTouch(downAt: Long) = downAt < seenAt

    fun ignoresPress(at: Long = SystemClock.uptimeMillis()) = arrives && at < seenAt

    /** For a control's own click, which a key or TalkBack sends without a touch. */
    fun guarded(action: () -> Unit): () -> Unit = { if (!ignoresPress()) action() }

    private companion object {
        val UNSET = Any()
    }
}

/** A guard for controls showing [shown]; the first composition opens no moment. */
@Composable
fun rememberPressGuard(
    shown: Any?,
    arrives: Boolean = false,
    afterOwnPress: Boolean = false,
): PressGuard {
    val guard = remember { PressGuard(afterOwnPress) }
    guard.show(shown, arrives, SystemClock.uptimeMillis())
    return guard
}

/** The controls see each touch and key first: a held-back one is swallowed whole, drawn as nothing happened. */
fun Modifier.pressGuard(guard: PressGuard?): Modifier =
    if (guard == null) {
        this
    } else {
        onPreviewKeyEvent { it.key.nativeKeyCode in PRESS_KEYS && guard.ignoresPress() }
            .pointerInput(guard) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    if (guard.ignoresTouch(down.uptimeMillis)) {
                        down.consume()
                        do {
                            val event = awaitPointerEvent(PointerEventPass.Initial)
                            event.changes.forEach { it.consume() }
                        } while (event.changes.any { it.pressed })
                    } else if (waitForUpOrCancellation(PointerEventPass.Initial) != null) {
                        guard.pressed()
                    }
                }
            }
    }

private val PRESS_KEYS = setOf(KEYCODE_ENTER, KEYCODE_NUMPAD_ENTER, KEYCODE_SPACE, KEYCODE_DPAD_CENTER)
