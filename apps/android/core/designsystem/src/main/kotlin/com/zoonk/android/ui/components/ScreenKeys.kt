package com.zoonk.android.ui.components

import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.lifecycle.compose.LifecycleResumeEffect

private val LocalScreenKeys = staticCompositionLocalOf<ScreenKeys?> { null }

/**
 * After a tap leaves no control focused, Compose can consume Enter or an arrow for focus search.
 * The activity handles those shortcuts first. With focus, the key bubbles from the control instead.
 * `?` runs [showShortcuts] from anywhere a control doesn't type it.
 */
class ScreenKeys(
    private val showShortcuts: () -> Unit,
) {
    private var controlFocused = false
    private val pressed = mutableSetOf<Int>()
    internal val handlers = mutableListOf<(KeyEvent) -> Boolean>()

    fun dispatch(event: android.view.KeyEvent): Boolean {
        val code = event.keyCode
        if (event.action == android.view.KeyEvent.ACTION_UP) return pressed.remove(code)
        if (event.repeatCount > 0) return code in pressed
        pressed.remove(code)
        if (controlFocused) return false
        val key = KeyEvent(event)
        val handled = key.showsShortcuts() || key.shortcut { press -> handlers.asReversed().any { it(press) } }
        if (handled) pressed.add(code)
        return handled
    }

    @Composable
    fun Host(content: @Composable () -> Unit) {
        CompositionLocalProvider(LocalScreenKeys provides this) {
            Box(
                Modifier.onFocusChanged { controlFocused = it.hasFocus }.onKeyEvent { it.showsShortcuts() }.focusGroup(),
                propagateMinConstraints = true,
            ) { content() }
        }
    }

    private fun KeyEvent.showsShortcuts(): Boolean = opensShortcutList().also { if (it) showShortcuts() }
}

@Composable
fun Modifier.screenKeys(press: (KeyEvent) -> Boolean): Modifier {
    val keys = LocalScreenKeys.current
    val current by rememberUpdatedState(press)
    LifecycleResumeEffect(keys) {
        val handler: (KeyEvent) -> Boolean = { current(it) }
        keys?.handlers?.add(handler)
        onPauseOrDispose { keys?.handlers?.remove(handler) }
    }
    return onKeyEvent { it.shortcut(press) }
}

private fun KeyEvent.shortcut(press: (KeyEvent) -> Boolean): Boolean =
    type == KeyEventType.KeyDown && nativeKeyEvent.repeatCount == 0 && !isCtrlPressed && !isAltPressed &&
        !isMetaPressed && !isShiftPressed && press(this)

val KeyEvent.isMainKey get() = key == Key.Enter || key == Key.NumPadEnter
