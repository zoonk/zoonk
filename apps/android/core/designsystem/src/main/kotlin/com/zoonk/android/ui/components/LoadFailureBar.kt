package com.zoonk.android.ui.components

import androidx.annotation.StringRes
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.data.LocalPageReads

/**
 * What a page's status puts in its bottom bar: the update a page this build can't show needs, else a failed load's retries,
 * else a missing page's way home.
 */
private class StatusAction {
    val updates = mutableStateListOf<() -> Unit>()
    val retries = mutableStateListOf<() -> Unit>()
    val goHome = mutableStateListOf<WayHome>()
}

private class WayHome(
    @param:StringRes val label: Int,
    val open: () -> Unit,
)

private val LocalStatusAction = compositionLocalOf<StatusAction?> { null }

/**
 * A page's status (a load that failed, a page that's missing) uses its screen's action slot only when the screen has no
 * main action of its own: "Update", else "Try again", else "Today", as main's error and not-found pages put them in the bar.
 */
@Composable
fun WithStatusAction(
    enabled: Boolean,
    content: @Composable (action: (@Composable () -> Unit)?) -> Unit,
) {
    val action = remember { StatusAction() }
    val bar: (@Composable () -> Unit)? =
        when {
            !enabled -> {
                null
            }

            action.updates.isNotEmpty() -> {
                { TaskActions { main -> UpdateButton(main.loadFailed(), isMain = true) } }
            }

            action.retries.isNotEmpty() -> {
                barButton(
                    R.string.load_failed_try_again,
                    Modifier.loadFailed(),
                ) { action.retries.toList().forEach { it() } }
            }

            action.goHome.isNotEmpty() -> {
                action.goHome.first().let { barButton(it.label, onClick = it.open) }
            }

            else -> {
                null
            }
        }
    CompositionLocalProvider(LocalStatusAction provides action.takeIf { enabled }) { content(bar) }
}

private fun barButton(
    @StringRes label: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
): @Composable () -> Unit =
    {
        TaskActions { main ->
            Button(onClick = onClick, modifier = main.then(modifier)) { Text(stringResource(label)) }
        }
    }

/** Puts [onClick] in the page's bar through [list]'s holder; false where the page has no free bar to take it. */
@Composable
private fun <T> inStatusAction(
    onClick: () -> Unit,
    list: StatusAction.() -> MutableList<T>,
    item: (onClick: () -> Unit) -> T,
    allowed: Boolean = true,
): Boolean {
    val action = LocalStatusAction.current.takeIf { allowed } ?: return false
    val latest by rememberUpdatedState(onClick)
    DisposableEffect(action) {
        val added = item { latest() }
        action.list().add(added)
        onDispose { action.list().remove(added) }
    }
    return true
}

/** "Try again", or "Update" where only a newer build can show the page. */
@Composable
fun LoadFailureRetry(
    onRetry: () -> Unit,
    inBar: Boolean = true,
) {
    if (LocalPageReads.current?.needUpdate == true) {
        if (!inStatusAction({}, { updates }, { it }, allowed = inBar)) UpdateButton(Modifier.loadFailed())
        return
    }
    if (!inStatusAction(onRetry, { retries }, { it }, allowed = inBar)) {
        OutlinedButton(onClick = onRetry, modifier = Modifier.loadFailed()) { Text(stringResource(R.string.load_failed_try_again)) }
    }
}

/** A missing page's way on, "Today" unless [label] says where else: in the page's bar where it's free, else under the message. */
@Composable
fun NotFoundGoHome(
    onGoHome: () -> Unit,
    @StringRes label: Int = R.string.not_found_go_home,
) {
    if (!inStatusAction(onGoHome, { goHome }, { WayHome(label, it) })) {
        OutlinedButton(onClick = onGoHome) { Text(stringResource(label)) }
    }
}
