package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset

/**
 * A spread's page before the split, inside a screen that ends where its [BottomBar] starts. The bar belongs to the page after the
 * split, so this one runs down beside it, to the window's bottom or the keyboard. Its scroll is a [leadingPageScroll].
 */
@Composable
fun Modifier.leadingPage(): Modifier {
    val edge = LocalBarEdge.current
    // The scaffold's content also ends above the bar's note, which is over the page after the split too.
    val note = LocalBarNoteRoom.current?.height ?: 0.dp

    DisposableEffect(edge) {
        edge?.addLeadingPage()
        onDispose { edge?.removeLeadingPage() }
    }

    return runsBesideBar(edge, note).imePadding().fillMaxHeight().semantics { isTraversalGroup = true }
}

/** What's drawn behind a screen's pages, such as a lesson's paper, down to where its [leadingPage] ends. */
@Composable
fun Modifier.behindLeadingPage(): Modifier = runsBesideBar(LocalBarEdge.current, LocalBarNoteRoom.current?.height ?: 0.dp)

/** Scrolls a [leadingPage], whose content ends clear of the system's navigation bar. */
@Composable
fun Modifier.leadingPageScroll(scroll: ScrollState): Modifier {
    val edge = LocalBarEdge.current
    val besideBar by remember(edge) { derivedStateOf { edge != null && edge.barHeight > 0 } }
    val page = verticalScroll(scroll)

    // Without a bar the scaffold already ends the page above the system's.
    return if (besideBar) page.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom)) else page
}

private fun Modifier.runsBesideBar(
    edge: BarEdge?,
    note: Dp,
): Modifier =
    layout { measurable, constraints ->
        val beside = edge?.barHeight?.takeIf { it > 0 }?.let { it + note.roundToPx() } ?: 0
        val placeable = measurable.measure(constraints.offset(vertical = beside))
        layout(placeable.width, (placeable.height - beside).coerceAtLeast(0)) { placeable.place(0, 0) }
    }
