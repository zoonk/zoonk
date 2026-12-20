package com.zoonk.android.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.onFocusChanged

private class PickFocus {
    var inGroup by mutableStateOf(false)
}

private val LocalPickFocus = staticCompositionLocalOf<PickFocus?> { null }

/**
 * Main's `useFocusFollowsPick`: a pick-one group's focus goes with its pick, as an arrow key moves both, so a number key
 * that picks another option takes the keyboard's ring there and the ring never marks an option the learner left. Put
 * the modifier [content] gets on the group, and each option's [rememberFollowsPick] on it, before its focusable.
 */
@Composable
fun PickFocusGroup(content: @Composable (Modifier) -> Unit) {
    val focus = remember { PickFocus() }
    CompositionLocalProvider(LocalPickFocus provides focus) {
        content(Modifier.onFocusChanged { focus.inGroup = it.hasFocus })
    }
}

/**
 * Focuses this option when it becomes [picked] while focus is on another option of its [PickFocusGroup]: put the
 * requester on the option with `focusRequester`.
 */
@Composable
fun rememberFollowsPick(picked: Boolean): FocusRequester {
    val focus = LocalPickFocus.current
    val requester = remember { FocusRequester() }
    LaunchedEffect(picked) {
        if (picked && focus?.inGroup == true) requester.requestFocus()
    }
    return requester
}
