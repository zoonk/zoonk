package com.zoonk.android.feature.player

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput

/** Hears the learner's first tap or key in the lesson, which starts its run. */
@Composable
internal fun Modifier.onLessonInput(onInput: () -> Unit): Modifier {
    val currentOnInput by rememberUpdatedState(onInput)
    return pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            val up = waitForUpOrCancellation(PointerEventPass.Initial)
            if (up != null && (up.position - down.position).getDistance() <= viewConfiguration.touchSlop) currentOnInput()
        }
    }.onPreviewKeyEvent {
        if (it.type == KeyEventType.KeyDown && it.key != Key.Tab && it.key != Key.Escape) currentOnInput()
        false
    }
}
