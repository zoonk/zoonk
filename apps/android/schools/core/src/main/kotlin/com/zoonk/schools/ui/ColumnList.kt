package com.zoonk.schools.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceAtLeast
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.rememberBarScrollState

/** How wide a list of a school's people, classes or messages gets. One for all, so a page opens where the last one was. */
val PAGE_WIDTH = 720.dp

/** A page's column of at most [PAGE_WIDTH], which the whole page scrolls. */
@Composable
fun PageColumn(
    gap: Dp = 32.dp,
    content: @Composable ColumnScope.() -> Unit,
) = Column(
    Modifier.verticalScroll(rememberBarScrollState()).centeredColumn(PAGE_WIDTH).padding(pagePadding()),
    Arrangement.spacedBy(gap),
    content = content,
)

/**
 * A page's list in a column of at most [width], as wide as the page itself: on a tablet a finger beside the rows scrolls them, or
 * pulls for what's new, as one on them does.
 */
@Composable
fun ColumnList(
    width: Dp,
    modifier: Modifier = Modifier,
    state: LazyListState = rememberLazyListState(),
    gap: Dp = 0.dp,
    content: LazyListScope.() -> Unit,
) = BoxWithConstraints(modifier.fillMaxSize()) {
    val beside = ((maxWidth - width) / 2).coerceAtLeast(0.dp)
    val page = pagePadding()
    val direction = LocalLayoutDirection.current
    LazyColumn(
        Modifier.fillMaxSize(),
        state,
        PaddingValues(
            start = page.calculateStartPadding(direction) + beside,
            top = page.calculateTopPadding(),
            end = page.calculateEndPadding(direction) + beside,
            bottom = page.calculateBottomPadding(),
        ),
        verticalArrangement = Arrangement.spacedBy(gap),
        content = content,
    )
}
