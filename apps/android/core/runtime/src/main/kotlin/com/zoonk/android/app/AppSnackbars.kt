package com.zoonk.android.app

import android.content.res.Resources
import androidx.annotation.PluralsRes
import androidx.annotation.StringRes
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalResources
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update

/**
 * Snackbars for work that outlives its screen, such as a sign-out or a sent message: the window
 * showing when one is due shows it, and one a recreated window cut short shows again in the next.
 */
class AppSnackbars {
    private class Due(
        val message: (Resources) -> String,
        @param:StringRes val action: Int? = null,
        val result: CompletableDeferred<SnackbarResult>? = null,
    )

    private val queue = MutableStateFlow<List<Due>>(emptyList())

    fun show(
        @StringRes message: Int,
    ) = queue.update { due -> due + Due({ it.getString(message) }) }

    /** The same, for words that count something. */
    fun show(
        @PluralsRes message: Int,
        count: Int,
    ) = queue.update { due -> due + Due({ it.getQuantityString(message, count, count) }) }

    /** A screen owns this message. Leaving it or replacing the offer withdraws even a queued action. */
    suspend fun showForResult(
        @StringRes message: Int,
        @StringRes action: Int?,
    ): SnackbarResult {
        val result = CompletableDeferred<SnackbarResult>()
        val due = Due({ it.getString(message) }, action, result)
        queue.update { it + due }
        try {
            return result.await()
        } finally {
            queue.update { it - due }
        }
    }

    suspend fun showIn(
        host: SnackbarHostState,
        resources: Resources,
    ) {
        queue.map { it.firstOrNull() }.distinctUntilChanged().collectLatest { next ->
            if (next == null) return@collectLatest
            val result =
                host.showSnackbar(
                    message = next.message(resources),
                    actionLabel = next.action?.let(resources::getString),
                    duration = if (next.action == null) SnackbarDuration.Short else SnackbarDuration.Long,
                )
            queue.update { it - next }
            next.result?.complete(result)
        }
    }
}

/** The window's snackbars, which also show the app's own [snackbars]. */
@Composable
fun rememberWindowSnackbars(snackbars: AppSnackbars): SnackbarHostState {
    val host = remember { SnackbarHostState() }
    val resources = LocalResources.current

    LaunchedEffect(snackbars, host) { snackbars.showIn(host, resources) }

    return host
}
