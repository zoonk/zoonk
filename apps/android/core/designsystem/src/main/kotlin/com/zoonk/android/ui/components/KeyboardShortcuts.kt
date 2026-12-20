package com.zoonk.android.ui.components

import android.content.Context
import android.view.KeyEvent
import android.view.KeyboardShortcutGroup
import android.view.KeyboardShortcutInfo
import androidx.annotation.StringRes
import com.zoonk.android.R

private class Shortcut(
    @param:StringRes val line: Int,
    val info: (String) -> KeyboardShortcutInfo,
)

private fun key(
    @StringRes line: Int,
    keyCode: Int,
    modifiers: Int = 0,
) = Shortcut(line) { KeyboardShortcutInfo(it, keyCode, modifiers) }

private fun typed(
    @StringRes line: Int,
    character: Char,
) = Shortcut(line) { KeyboardShortcutInfo(it, character, 0) }

/**
 * Main's `SHORTCUT_GROUPS` (`packages/ui/src/lib/shortcuts.ts`) in its order and words, less the sidebar's Ctrl+B, since
 * the app has no sidebar to collapse. A number key picks the option with its number, listed by its first, 1.
 */
private val GROUPS =
    listOf(
        R.string.shortcuts_anywhere to
            listOf(
                key(R.string.shortcuts_search, KeyEvent.KEYCODE_K, KeyEvent.META_CTRL_ON),
                key(R.string.shortcuts_main, KeyEvent.KEYCODE_ENTER),
                key(R.string.shortcuts_leave, KeyEvent.KEYCODE_ESCAPE),
                typed(R.string.shortcuts_list, '?'),
            ),
        R.string.shortcuts_study to
            listOf(
                key(R.string.shortcuts_next, KeyEvent.KEYCODE_DPAD_RIGHT),
                key(R.string.shortcuts_previous, KeyEvent.KEYCODE_DPAD_LEFT),
                key(R.string.shortcuts_pick, KeyEvent.KEYCODE_1),
                key(R.string.shortcuts_audio, KeyEvent.KEYCODE_P),
                key(R.string.shortcuts_unsure, KeyEvent.KEYCODE_U),
                key(R.string.shortcuts_save, KeyEvent.KEYCODE_S),
                key(R.string.shortcuts_tap, KeyEvent.KEYCODE_SPACE),
            ),
    )

/** The keys Zoonk answers, for Android's Keyboard Shortcuts Helper (Meta+/, or `?` in the app). */
fun keyboardShortcutGroups(context: Context): List<KeyboardShortcutGroup> =
    GROUPS.map { (title, shortcuts) ->
        KeyboardShortcutGroup(context.getString(title), shortcuts.map { it.info(context.getString(it.line)) })
    }

/** `?`, which opens the list on the web too; whatever Shift it takes on the keyboard's layout counts toward it. */
internal fun androidx.compose.ui.input.key.KeyEvent.opensShortcutList(): Boolean =
    nativeKeyEvent.action == KeyEvent.ACTION_DOWN && nativeKeyEvent.repeatCount == 0 && !nativeKeyEvent.isCtrlPressed &&
        !nativeKeyEvent.isAltPressed && !nativeKeyEvent.isMetaPressed && nativeKeyEvent.unicodeChar == '?'.code
