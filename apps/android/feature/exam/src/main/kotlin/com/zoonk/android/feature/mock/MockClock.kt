package com.zoonk.android.feature.mock

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.ui.components.LocalClock
import kotlinx.coroutines.delay
import kotlin.time.Duration
import kotlin.time.Instant
import kotlin.time.toKotlinInstant

/** The time now, read again every [tick] while the screen is started, and at once when it returns. */
@Composable
fun rememberNow(tick: Duration): State<Instant> {
    val clock = LocalClock.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    return produceState(clock.instant().toKotlinInstant(), clock, lifecycle, tick) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                value = clock.instant().toKotlinInstant()
                delay(tick)
            }
        }
    }
}
