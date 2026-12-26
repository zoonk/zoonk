package com.zoonk.schools.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.lifecycle.viewmodel.compose.rememberViewModelStoreOwner

/** [content] with view models of its own for each [whose], gone with it, so none outlives whoever it was for. */
@Composable
internal fun OnlyFor(
    whose: String,
    content: @Composable () -> Unit,
) {
    key(whose) {
        CompositionLocalProvider(LocalViewModelStoreOwner provides rememberViewModelStoreOwner(), content = content)
    }
}
