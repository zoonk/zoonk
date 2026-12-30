package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlin.time.Duration.Companion.seconds

val PLAN_REBUILD_REFRESH = 10.seconds

/** Runs [block] while the screen is started and [active], restarting it when [key] changes. */
@Composable
fun WhileShown(
    active: Boolean,
    key: Any? = null,
    block: suspend () -> Unit,
) {
    if (!active) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle, key) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { block() }
    }
}
