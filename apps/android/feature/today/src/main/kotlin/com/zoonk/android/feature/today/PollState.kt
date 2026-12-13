package com.zoonk.android.feature.today

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds

/** [stalled] once polling gave up; [restart] starts it over, as Reconnect does. */
internal class PollState(
    val stalled: Boolean,
    val restart: () -> Unit,
)

/** Only the initial plan wait offers Reconnect after repeated unchanged reads. */
@Composable
internal fun pollWhile(
    active: Boolean,
    read: Resource<*>,
    context: Any,
    poll: (suspend () -> Boolean)? = null,
): PollState {
    var stalled by remember(context) { mutableStateOf(false) }
    var round by remember(context) { mutableIntStateOf(0) }
    val lifecycle = LocalLifecycleOwner.current.lifecycle

    LaunchedEffect(active, read, context, round) {
        stalled = false
        if (!active) return@LaunchedEffect

        var failures = 0
        var unchanged = 0

        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (!stalled) {
                delay(INTERVAL)
                val readAgain = poll?.invoke() ?: read.refreshShowingNew()
                failures = if (read.freshState.value is LoadState.Failed) failures + 1 else 0
                unchanged = if (readAgain) 0 else unchanged + 1
                stalled = failures >= MAX_FAILURES || (poll == null && unchanged >= PLAN_WAIT_READS)
            }
        }
    }

    return PollState(active && stalled) { round++ }
}

private suspend fun Resource<*>.refreshShowingNew(): Boolean {
    val shown = state.value
    refresh()
    return state.value != shown
}

private val INTERVAL = 5.seconds

private val PLAN_WAIT_READS = (15.minutes / INTERVAL).toInt() + 1
private const val MAX_FAILURES = 3
