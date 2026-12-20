package com.zoonk.android.ui.components

import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.InputModeManager
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.withKeyDown
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** `?` opens the list of keys from anywhere, as on the web, and still types in a text field (#4717). */
@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalTestApi::class)
class ShortcutListKeyTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private var shown = 0
    private val keys = ScreenKeys(showShortcuts = { shown++ })

    private fun show(keyboard: Boolean = false) {
        lateinit var inputModes: InputModeManager
        compose.setContent {
            inputModes = LocalInputModeManager.current
            ZoonkTheme {
                keys.Host {
                    Column {
                        Button(onClick = {}) { Text("Check") }
                        BasicTextField(rememberTextFieldState(), Modifier.testTag("field"))
                        BasicTextField(rememberTextFieldState(), Modifier.testTag("search").shortcutListKey(asButton = true))
                    }
                }
            }
        }
        if (keyboard) compose.runOnIdle { assertTrue(inputModes.requestInputMode(InputMode.Keyboard)) }
    }

    private fun questionMark(action: Int) = KeyEvent(0, 0, action, KeyEvent.KEYCODE_SLASH, 0, KeyEvent.META_SHIFT_ON)

    @Test
    fun `with nothing focused`() {
        show()
        compose.runOnIdle {
            keys.dispatch(questionMark(KeyEvent.ACTION_DOWN))
            keys.dispatch(questionMark(KeyEvent.ACTION_UP))
        }
        assertEquals(1, shown)
    }

    @Test
    fun `from a focused button, and not from a text field`() {
        show(keyboard = true)
        val questionMark: (SemanticsNodeInteraction) -> Unit = { node ->
            node.performKeyInput { withKeyDown(Key.ShiftLeft) { pressKey(Key.Slash) } }
        }
        questionMark(compose.onNodeWithText("Check").requestFocus())
        compose.runOnIdle { assertEquals(1, shown) }

        val field = compose.onNodeWithTag("field").requestFocus()
        questionMark(field)
        compose.runOnIdle { assertEquals(1, shown) }
        field.assertTextEquals("?")
    }

    @Test
    fun `from a search field that stands for a button`() {
        show(keyboard = true)
        val search = compose.onNodeWithTag("search").requestFocus()
        search.performKeyInput { withKeyDown(Key.ShiftLeft) { pressKey(Key.Slash) } }
        compose.runOnIdle { assertEquals(1, shown) }
        search.assertTextEquals("")
    }
}
