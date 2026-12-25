package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/**
 * [content] is told whether the aside is beside it: where it isn't, [content] shows what [aside] and [asideBar] hold its own way.
 * A [noteRoom] made with [listState] scrolls the column to a note too tall to draw over it.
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
                        ProvideBarEdge {
                            Column(Modifier.semantics { paneTitle = asideLabel }) {
                                Column(
                                    Modifier
                                        .weight(1f)
                                        .fillMaxWidth()
                                        .verticalScroll(rememberBarScrollState())
                                        .padding(if (mainBar == null) padding else pagePadding()),
                                    verticalArrangement = Arrangement.spacedBy(DETAIL_GAP),
                                    content = it,
                                )
                                asideBar?.let { bar -> BottomBar { bar() } }
                            }
                        }
                    }
                }
            },
    ) { asideBeside ->
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopStart) {
            TrackBarEdge(listState)
            Column(Modifier.widthIn(max = DETAIL_PAGE_WIDTH).fillMaxSize()) {
                LazyColumn(
                    state = listState,
                    modifier = Modifier.weight(1f).fillMaxWidth().barNoteViewport(noteRoom),
                    contentPadding = padding,
                    verticalArrangement = Arrangement.spacedBy(DETAIL_GAP),
                ) {
                    content(asideBeside)
                    noteRoom?.let { barNoteInPage(it) }
                }
                mainBar?.invoke()
            }
        }
    }
}

val DETAIL_PAGE_WIDTH = 720.dp
