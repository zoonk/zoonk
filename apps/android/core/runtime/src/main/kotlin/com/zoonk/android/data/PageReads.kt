package com.zoonk.android.data

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * What the page collects through [collectShown], so what it shows in place of a failed read knows by itself when trying again
 * can't help. No page passes the reason along.
 */
@Stable
class PageReads {
    private val latest = mutableStateListOf<State<LoadState<*>>>()

    /** A read needs a newer build, and none failed in a way another try could fix. */
    val needUpdate: Boolean
        get() {
            val errors = latest.mapNotNull { (it.value as? LoadState.Failed)?.error }
            return ApiError.UpdateNeeded in errors && ApiError.Network !in errors && ApiError.Unavailable !in errors
        }

    @Composable
    internal fun Follow(read: State<LoadState<*>>) {
        DisposableEffect(this, read) {
            latest += read
            onDispose { latest -= read }
        }
    }
}

val LocalPageReads = staticCompositionLocalOf<PageReads?> { null }

/** Around each page: [PageReads] tells one page's reads from another's beside or under it. */
@Composable
fun WithPageReads(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPageReads provides remember { PageReads() }, content = content)
}
