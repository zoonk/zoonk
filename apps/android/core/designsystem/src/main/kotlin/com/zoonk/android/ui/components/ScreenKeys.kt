package com.zoonk.android.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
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
import androidx.compose.ui.platform.LocalView
import androidx.core.view.ViewCompat
import androidx.lifecycle.compose.LifecycleResumeEffect

/** A focused control gets first refusal. After a touch, when no child holds focus, Android delivers the unclaimed key. */
@Composable
fun Modifier.screenKeys(press: (KeyEvent) -> Boolean): Modifier {
    val view = LocalView.current
    val current by rememberUpdatedState(press)
    LifecycleResumeEffect(view) {
        val listener = ViewCompat.OnUnhandledKeyEventListenerCompat { _, event -> KeyEvent(event).shortcut(current) }
        ViewCompat.addOnUnhandledKeyEventListener(view, listener)
        onPauseOrDispose { ViewCompat.removeOnUnhandledKeyEventListener(view, listener) }
    }
    return onKeyEvent { it.shortcut(press) }
}

private fun KeyEvent.shortcut(press: (KeyEvent) -> Boolean): Boolean =
    type == KeyEventType.KeyDown && nativeKeyEvent.repeatCount == 0 && !isCtrlPressed && !isAltPressed &&
        !isMetaPressed && !isShiftPressed && press(this)

val KeyEvent.isMainKey get() = key == Key.Enter || key == Key.NumPadEnter
