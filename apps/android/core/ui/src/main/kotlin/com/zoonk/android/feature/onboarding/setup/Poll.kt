package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.value
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds

@Stable
class Poll {
    var stopped by mutableStateOf(false)
        internal set

    var round by mutableIntStateOf(0)
        private set

    internal var readsAtOnce = false

    fun restart() {
        stopped = false
        readsAtOnce = true
        round++
    }
}

enum class PollStatus { Idle, Polling, Failed }

/**
 * [read] every few seconds after the screen's own load while [active] and the screen is on, until
 * three reads in a row fail or [timeout] passes, which stops it until a new [key] or [Poll.restart],
 * whose Try again reads at once. With [readsAtOnce], what it waits on may have changed since that
 * load, so it reads at once too.
 */
@Composable
fun rememberPoll(
    active: Boolean,
    key: Any? = null,
    timeout: Duration = POLL_TIMEOUT,
    readsAtOnce: Boolean = false,
    read: suspend () -> Boolean,
): Poll {
    val poll = remember { Poll() }
    val currentRead by rememberUpdatedState(read)
    val lifecycle = LocalLifecycleOwner.current.lifecycle

    LaunchedEffect(active, key, poll.round, lifecycle, timeout) {
        poll.stopped = false
        if (!active) return@LaunchedEffect
        if (readsAtOnce) poll.readsAtOnce = true
        var failures = 0
        withTimeoutOrNull(timeout) {
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (!poll.stopped) {
                    if (poll.readsAtOnce) poll.readsAtOnce = false else delay(POLL_INTERVAL)
                    failures = if (currentRead()) 0 else failures + 1
                    if (failures >= MAX_FAILURES) poll.stopped = true
                }
            }
        } ?: run { poll.stopped = true }
    }

    return poll
}

fun Poll.status(active: Boolean) =
    when {
        !active -> PollStatus.Idle
        stopped -> PollStatus.Failed
        else -> PollStatus.Polling
    }

/** True when the read came back with a value; a stored failure (a 404 too) counts as failed. */
suspend fun Resource<*>.refreshed(): Boolean {
    val before = revision
    refresh()
    return revision != before && state.value !is LoadState.Failed
}

private val POLL_INTERVAL = 3.seconds

private val POLL_TIMEOUT = 10.minutes

private const val MAX_FAILURES = 3
