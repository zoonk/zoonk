package com.zoonk.android.app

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
        @param:StringRes val message: Int,
        @param:StringRes val action: Int? = null,
        val result: CompletableDeferred<SnackbarResult>? = null,
    )

    private val queue = MutableStateFlow<List<Due>>(emptyList())

    fun show(
        @StringRes message: Int,
    ) = queue.update { it + Due(message) }

    /** A screen owns this message. Leaving it or replacing the offer withdraws even a queued action. */
    suspend fun showForResult(
        @StringRes message: Int,
        @StringRes action: Int?,
    ): SnackbarResult {
        val result = CompletableDeferred<SnackbarResult>()
        val due = Due(message, action, result)
        queue.update { it + due }
        try {
            return result.await()
        } finally {
            queue.update { it - due }
        }
    }

    internal suspend fun showIn(
        host: SnackbarHostState,
        text: (Int) -> String,
    ) {
        queue.map { it.firstOrNull() }.distinctUntilChanged().collectLatest { next ->
            if (next == null) return@collectLatest
            val result =
                host.showSnackbar(
                    message = text(next.message),
                    actionLabel = next.action?.let(text),
                    duration = if (next.action == null) SnackbarDuration.Short else SnackbarDuration.Long,
                )
            queue.update { it - next }
            next.result?.complete(result)
        }
    }
}

/** The window's snackbars, which also show [AppContainer.snackbars]. */
@Composable
fun rememberWindowSnackbars(app: AppContainer): SnackbarHostState {
    val host = remember { SnackbarHostState() }
    val resources = LocalResources.current

    LaunchedEffect(app, host) { app.snackbars.showIn(host, resources::getString) }

    return host
}
