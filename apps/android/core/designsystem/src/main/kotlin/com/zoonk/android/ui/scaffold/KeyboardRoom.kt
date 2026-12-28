package com.zoonk.android.ui.scaffold

import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.exclude
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imeAnimationTarget
import androidx.compose.foundation.layout.onConsumedWindowInsetsChanged
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.theme.isLargeText

/**
 * The keyboard leaves less height than a screen's top bar, a two-line bottom bar and one line to write on take, as on a phone held
 * sideways. The question and the field it's answered in then get all of it, and the bars wait for the keyboard to go.
 */
@Composable
internal fun keyboardFillsWindow(): Boolean {
    val keyboard = keyboardHeight()
    return keyboard > 0.dp && windowHeight() - keyboard < BARS_AND_A_LINE
}

/** With large text, a [BottomBar]'s lines over the keyboard would leave the field no room, so it keeps only its main action. */
@Composable
fun barKeepsOnlyMain(): Boolean = keyboardHeight() > 0.dp && isLargeText()

/** Where the keyboard is going, not where it is, so what depends on it changes once as it starts to move. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun keyboardHeight() = with(LocalDensity.current) { WindowInsets.imeAnimationTarget.getBottom(this).toDp() }

/** A screen's top bar, out of the way and still composed, so what it holds stays as it was, while [keyboardFillsWindow]. */
@Composable
internal fun Modifier.topBarLeavesForKeyboard(): Modifier {
    if (!keyboardFillsWindow()) return this
    val statusBars = WindowInsets.statusBars

    return layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        layout(placeable.width, statusBars.getTop(this)) {}
    }
}

/**
 * A bottom bar that stays at the window's bottom, for the keyboard to cover, and gives the page above the keyboard its room.
 * [onCovered] gets how far under the keyboard's top it starts.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun Modifier.behindKeyboard(onCovered: (Int) -> Unit): Modifier {
    val keyboard = WindowInsets.ime
    var underPage by remember { mutableStateOf(WindowInsets(0)) }

    return onConsumedWindowInsetsChanged { underPage = it }.layout { measurable, constraints ->
        val placeable = measurable.measure(constraints)
        val height = keyboard.exclude(underPage).getBottom(this)
        val covered = height - placeable.height
        onCovered(covered)
        layout(placeable.width, height) { placeable.place(0, covered) }
    }
}

private val BARS_AND_A_LINE = 240.dp
