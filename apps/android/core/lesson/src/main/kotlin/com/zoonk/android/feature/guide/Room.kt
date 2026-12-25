package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusProperties
import com.zoonk.android.ui.components.reservesRoom

/**
 * Holds the room of everything a press can put here, so nothing around it moves when one does. What's held is under the
 * [content], never seen, read or pressed.
 */
@Composable
internal fun <T> Room(
    later: List<T>,
    held: @Composable (T) -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    Box(modifier) {
        later.forEach { other ->
            Box(Modifier.reservesRoom().focusProperties { canFocus = false }) {
                CompositionLocalProvider(LocalLitPart provides null) { held(other) }
            }
        }
        content()
    }
}
