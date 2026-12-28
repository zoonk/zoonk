package com.zoonk.android.feature.player

import androidx.compose.runtime.Composable
import androidx.compose.runtime.IntState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import com.zoonk.android.feature.player.engine.strugglePauseMs
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import kotlinx.coroutines.delay

/**
 * Text that teaches, which the buddy can explain another way: an explanation, a hook's fact, or the lesson's map. On the
 * lesson's own drawing, the drawing takes the page beside the words.
 */
internal val LessonStep.teachesInText: Boolean
    get() =
        when (val content = content) {
            is StepContent.Explanation -> content.drawn == null
            is StepContent.Fact -> content.drawn == null
            else -> content is StepContent.Map
        }

/** Main's struggle pause: no press, scroll or key on an explanation for its pause while the app shows. */
@Composable
internal fun StrugglePause(
    step: LessonStep,
    position: Int,
    touches: IntState,
    offer: @Composable () -> Unit,
) {
    val pause = remember(step) { step.strugglePauseMs() } ?: return
    var stuck by rememberSaveable(step.id, position) { mutableStateOf(false) }
    val shown =
        LocalLifecycleOwner.current.lifecycle
            .currentStateAsState()
            .value
            .isAtLeast(Lifecycle.State.STARTED)
    val touched = touches.intValue

    LaunchedEffect(step.id, position, touched, shown) {
        if (shown && !stuck) {
            delay(pause)
            stuck = true
        }
    }

    if (stuck) offer()
}
