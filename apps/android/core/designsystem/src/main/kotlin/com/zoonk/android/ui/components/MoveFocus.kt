package com.zoonk.android.ui.components

import android.view.accessibility.AccessibilityManager
import androidx.compose.foundation.focusable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInputModeManager

/** Whether a screen reader is on, which touches the screen its own way. */
@Composable
fun isScreenReaderOn(): Boolean = LocalContext.current.getSystemService(AccessibilityManager::class.java)?.isTouchExplorationEnabled == true

/** The screen reader starts at the text. A keyboard keeps Enter on the action below it. */
@Composable
fun Modifier.focusReadingTitle(): Modifier = if (isScreenReaderOn()) focusOnShow().focusable() else this

@Composable
fun Modifier.focusReadingAction(place: Any? = Unit): Modifier = if (isScreenReaderOn()) this else focusOnShow(place)

@Composable
private fun rememberFocusMoves(): () -> Boolean {
    val inputModes = LocalInputModeManager.current
    val context = LocalContext.current
    return remember(inputModes, context) {
        {
            val screenReader = context.getSystemService(AccessibilityManager::class.java)?.isTouchExplorationEnabled == true
            inputModes.inputMode == InputMode.Keyboard || screenReader
        }
    }
}

/**
 * Moves focus for a keyboard or a screen reader, say once the control they used gives way. A touch
 * moves no focus, so focus moved for one would stay where it went, unseen.
 */
@Composable
fun rememberMoveFocus(): (FocusRequester) -> Unit {
    val moves = rememberFocusMoves()
    return remember(moves) { { requester -> if (moves()) requester.requestFocus() } }
}

/**
 * Where [rememberMoveFocus] can land: this control, or the first one inside it. Compose takes no
 * button or option into focus in touch mode, which TalkBack never leaves, so a move would otherwise
 * reach one only from a keyboard.
 */
fun Modifier.focusMoveTarget(requester: FocusRequester): Modifier = focusRequester(requester).focusProperties { canFocus = true }

/** Put [requester] on whatever holds the pressed control's place. */
class PressFocus internal constructor(
    val requester: FocusRequester,
    private val arm: () -> Unit,
    private val moveNow: () -> Unit,
) {
    /** From a control that gives way to the next holder, such as Start. */
    fun press() = arm()

    /** From Try again inside the holder: it goes as the wait resumes, so focus moves to the holder now. */
    fun pressInHolder() {
        arm()
        moveNow()
    }
}

/**
 * After a press, each change of [holder] (the control itself, a notice or the wait in its place)
 * moves focus there, as [rememberMoveFocus] does, so it never drops with the control the learner
 * pressed. [holder] names the node, not its state: the wait and its failure are one holder, so a run
 * that fails on its own leaves focus where the learner put it. A null [holder] is a screen of its
 * own, which leaves focus alone. [reveal] brings an off-screen holder into view first.
 */
@Composable
fun rememberPressFocus(
    holder: Any?,
    reveal: suspend () -> Unit = {},
): PressFocus {
    val requester = remember { FocusRequester() }
    val moves = rememberFocusMoves()
    var pressed by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(holder) {
        if (pressed && holder != null && moves() && !requester.requestFocus()) {
            reveal()
            requester.requestFocus()
        }
    }

    return remember(requester, moves) {
        PressFocus(requester, arm = { pressed = true }, moveNow = { if (moves()) requester.requestFocus() })
    }
}

/** The new question's first answer, or the action that replaces the one the learner pressed. */
@Composable
fun Modifier.focusOnShow(place: Any? = Unit): Modifier {
    val target = remember { FocusRequester() }
    val move = rememberMoveFocus()
    LaunchedEffect(place) { move(target) }
    return focusMoveTarget(target)
}
