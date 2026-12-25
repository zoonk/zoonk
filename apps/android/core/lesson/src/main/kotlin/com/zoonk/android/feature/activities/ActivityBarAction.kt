package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TakeTaskBarKey
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.enterHint

class BarAction(
    val label: String,
    val enabled: Boolean,
    val onPress: () -> Unit,
)

/** Main's `MainActionSlot`: a screen's action takes the place of its bar's own while it has one. */
@Stable
class BarActionSlot {
    var placed by mutableStateOf<BarAction?>(null)
        internal set
}

/** Null where the bar keeps its own action, as a guide's does. */
val LocalBarActionSlot = staticCompositionLocalOf<BarActionSlot?> { null }

/**
 * Main's `ActivityBarAction`: a step that needs a start before it can be checked draws it in the bar, where Check is, until
 * there's something to check. Without a bar that takes it, it stays in place.
 */
@Composable
internal fun ActivityBarAction(
    label: String,
    enabled: Boolean = true,
    onPress: () -> Unit,
) {
    val slot = LocalBarActionSlot.current
    if (slot == null) {
        OutlinedButton(onClick = onPress, modifier = Modifier.fillMaxWidth(), enabled = enabled) { Text(label) }
        return
    }
    val press by rememberUpdatedState(onPress)
    DisposableEffect(slot, label, enabled) {
        val action = BarAction(label, enabled) { press() }
        slot.placed = action
        onDispose { if (slot.placed === action) slot.placed = null }
    }
}

/** The bar's main button while [action] has its place. */
@Composable
fun PlacedAction(
    action: BarAction,
    modifier: Modifier,
) {
    TakeTaskBarKey(TaskBarKey.Main, action.onPress.takeIf { action.enabled })
    Button(onClick = action.onPress, modifier = modifier, enabled = action.enabled, trailingIcon = enterHint()) { Text(action.label) }
}
