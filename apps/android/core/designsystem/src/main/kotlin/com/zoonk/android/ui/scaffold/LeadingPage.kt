package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset

/**
 * How far above the window's bottom the screen's content ends, for its bar and the keyboard. Read as the content is measured, from
 * what sizes the content itself: a page that got it a pass earlier would be too tall while the bar grows, and lose the learner's place.
 */
val LocalContentFoot = compositionLocalOf<Density.() -> Dp> { { 0.dp } }

/** Around content that keeps a scaffold's [padding] clear, bar and all, for a [leadingPage] in it to run past. */
@Composable
fun ProvideContentFoot(
    padding: PaddingValues,
    content: @Composable () -> Unit,
) {
    val shown = rememberUpdatedState(padding)
    val foot: Density.() -> Dp = remember { { shown.value.calculateBottomPadding() } }
    CompositionLocalProvider(LocalContentFoot provides foot, content = content)
}

/**
 * A spread's page before the split, inside a screen that ends where its [BottomBar] starts. The bar belongs to the page after the
 * split, so this one runs down beside it, to the window's bottom or the keyboard. Its scroll is a [leadingPageScroll].
 */
@Composable
fun Modifier.leadingPage(): Modifier {
    val edge = LocalBarEdge.current

    DisposableEffect(edge) {
        edge?.addLeadingPage()
        onDispose { edge?.removeLeadingPage() }
    }

    return behindLeadingPage().fillMaxHeight().semantics { isTraversalGroup = true }
}

/** What's drawn behind a screen's pages, such as a lesson's paper, down to where its [leadingPage] ends. */
@Composable
fun Modifier.behindLeadingPage(): Modifier {
    val foot = LocalContentFoot.current
    val keyboard = WindowInsets.ime

    return layout { measurable, constraints ->
        val beside = foot().roundToPx() - keyboard.getBottom(this)
        val placeable = measurable.measure(constraints.offset(vertical = beside))
        layout(placeable.width, (placeable.height - beside).coerceAtLeast(0)) { placeable.place(0, 0) }
    }
}

/** Scrolls a [leadingPage], whose content ends clear of the system's navigation bar. */
@Composable
fun Modifier.leadingPageScroll(scroll: ScrollState): Modifier {
    val window = WindowInsets.safeDrawing
    val keyboard = WindowInsets.ime

    // Read from the window, since a scaffold around the page may count the navigation bar as already kept clear.
    return verticalScroll(scroll).layout { measurable, constraints ->
        val clear = (window.getBottom(this) - keyboard.getBottom(this)).coerceAtLeast(0)
        val placeable = measurable.measure(constraints.offset(vertical = -clear))
        layout(placeable.width, placeable.height + clear) { placeable.place(0, 0) }
    }
}
