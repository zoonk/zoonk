package com.zoonk.android.ui.components

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.ZoonkRadius

/** A key a task's bar answers with one of its buttons: [Sound] is P, main's `audio` shortcut, and [Main] is Enter. */
enum class TaskBarKey { Sound, Main }

/**
 * The keys a task's frame hands to the buttons in its bar: each button takes its key while it shows
 * ([TakeTaskBarKey]), so the key does exactly what pressing it does, and nothing once it's gone.
 */
class TaskBarKeys(
    /** Whether the button in a bar's main slot takes [TaskBarKey.Main] by itself, as main's `EnterButton` does. */
    val mainButtons: Boolean = false,
) {
    private val taken = mutableMapOf<TaskBarKey, () -> Unit>()

    /** Presses the button that took [key]; false while none shows, so the frame does its own. */
    fun press(key: TaskBarKey): Boolean {
        val press = taken[key] ?: return false
        press()
        return true
    }

    internal fun take(
        key: TaskBarKey,
        press: () -> Unit,
    ) {
        taken[key] = press
    }

    internal fun release(
        key: TaskBarKey,
        press: () -> Unit,
    ) {
        if (taken[key] === press) taken.remove(key)
    }
}

/** The [TaskBarKeys] of the frame around a task's bar; null outside one. */
val LocalTaskBarKeys = staticCompositionLocalOf<TaskBarKeys?> { null }

/** While this shows in a frame's bar, [key] runs [onPress], the button's own click; null while the button can't be pressed. */
@Composable
fun TakeTaskBarKey(
    key: TaskBarKey,
    onPress: (() -> Unit)?,
    keys: TaskBarKeys? = LocalTaskBarKeys.current,
) {
    if (keys == null) return
    val current by rememberUpdatedState(onPress)
    val pressable = onPress != null
    DisposableEffect(keys, key, pressable) {
        val press = { current?.invoke() ?: Unit }
        if (pressable) keys.take(key, press)
        onDispose { keys.release(key, press) }
    }
}

/** The button in a bar's main slot ([TaskActions]) takes Enter in a frame whose main buttons do ([TaskBarKeys.mainButtons]). */
@Composable
internal fun TakeMainKey(
    modifier: Modifier,
    onPress: (() -> Unit)?,
) {
    if (LocalTaskBarKeys.current?.mainButtons == true && modifier.isTaskMain()) TakeTaskBarKey(TaskBarKey.Main, onPress)
}

@Composable
private fun hasKeyboard(): Boolean =
    when (LocalConfiguration.current.keyboard) {
        Configuration.KEYBOARD_NOKEYS, Configuration.KEYBOARD_UNDEFINED -> false
        else -> true
    }

/** For a button whose frame sends Enter to that same action. */
@Composable
fun enterHint(): (@Composable () -> Unit)? =
    if (!hasKeyboard()) {
        null
    } else {
        {
            Text(
                "⏎",
                modifier =
                    Modifier
                        .clearAndSetSemantics {}
                        .background(LocalContentColor.current.copy(alpha = 0.15f), RoundedCornerShape(ZoonkRadius.sm))
                        .padding(horizontal = 4.dp),
            )
        }
    }

/** Main's `ShortcutKbd` on an outline button: the letter key that presses it, where a keyboard is attached. */
@Composable
fun keyHint(cap: String): (@Composable () -> Unit)? = if (hasKeyboard()) ({ Keycap(cap) }) else null
