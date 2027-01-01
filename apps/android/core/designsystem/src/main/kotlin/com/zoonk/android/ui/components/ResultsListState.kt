package com.zoonk.android.ui.components

import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.key

/**
 * For a list that [words] search. A lazy list [follows its first row's key](https://developer.android.com/develop/ui/compose/lists#item-keys)
 * when rows land above it, which would hide the best matches. Call it where the rows are read, so each change of theirs passes here.
 */
@Composable
fun rememberResultsListState(words: String): LazyListState {
    val list = key(words) { rememberLazyListState() }

    // Not `canScrollBackward`, which is false for a restored position until the list is measured.
    SideEffect {
        if (list.firstVisibleItemIndex == 0 && list.firstVisibleItemScrollOffset == 0) list.requestScrollToItem(0)
    }

    return list
}
