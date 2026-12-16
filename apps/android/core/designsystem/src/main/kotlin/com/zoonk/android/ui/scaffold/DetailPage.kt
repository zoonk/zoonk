package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass

/**
 * Main's `DetailLayout`: one column from the window's start margin, capped at a readable measure
 * (wider windows give it room, never wider margins), with [mainBar] pinned under the column and [aside] beside it behind a hairline where
 * there's room, with [asideBar] pinned under it. Where there isn't, [content] is told so and shows
 * what the aside and its bar hold its own way, as main does under `lg`. A [BottomBar] under both panes
 * passes its [noteRoom], so each pane's scrolling content ends clear of the note drawn over them, and the column holds a note too
 * tall to draw over it; a [noteRoom] made with [listState] scrolls the column to it.
 */
@Composable
fun DetailPage(
    aside: (@Composable ColumnScope.() -> Unit)?,
    asideLabel: String,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState(),
    asideBar: (@Composable () -> Unit)? = null,
    noteRoom: BarNoteRoom? = null,
    mainBar: (@Composable () -> Unit)? = null,
    content: LazyListScope.(asideBeside: Boolean) -> Unit,
) {
    val padding = pagePadding().plusBottom(noteRoom?.height ?: 0.dp)

    PageWithSupportingPane(
        modifier = modifier,
        panesTouch = true,
        supportingPane =
            aside?.let {
                {
                    Row {
                        VerticalDivider()
                        Column(Modifier.semantics { paneTitle = asideLabel }) {
                            Column(
                                Modifier
                                    .weight(1f)
                                    .fillMaxWidth()
                                    .verticalScroll(rememberScrollState())
                                    .padding(if (mainBar == null) padding else pagePadding()),
                                verticalArrangement = Arrangement.spacedBy(DETAIL_SECTION_GAP),
                                content = it,
                            )
                            asideBar?.let { bar -> BottomBar { bar() } }
                        }
                    }
                }
            },
    ) { asideBeside ->
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopStart) {
            Column(Modifier.widthIn(max = DETAIL_PAGE_WIDTH).fillMaxSize()) {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.weight(1f).fillMaxWidth().barNoteViewport(noteRoom),
                    contentPadding = padding,
                    verticalArrangement = Arrangement.spacedBy(DETAIL_SECTION_GAP),
                ) {
                    content(asideBeside)
                    noteRoom?.let { barNoteInPage(it) }
                }
                mainBar?.invoke()
            }
        }
    }
}

/** A page's main action fills the row on a phone and on a book's page, as main's does under `md` ([isMediumLayout]), and keeps its own width beyond. */
@Composable
fun Modifier.mainActionWidth(): Modifier = if (isMediumLayout()) this else fillMaxWidth()

val DETAIL_PAGE_WIDTH = 720.dp
val DETAIL_SECTION_GAP = 32.dp
