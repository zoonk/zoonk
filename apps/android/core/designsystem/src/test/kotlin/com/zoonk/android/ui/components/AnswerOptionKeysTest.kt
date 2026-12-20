package com.zoonk.android.ui.components

import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.InputModeManager
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * With a keyboard, Enter on a focused answer goes on to the screen's main action, as a radio's does in main's forms, and
 * Space picks it.
 */
@RunWith(AndroidJUnit4::class)
class AnswerOptionKeysTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private val keys = ScreenKeys(showShortcuts = {})
    private var picks by mutableStateOf(emptyList<Int>())
    private var checked by mutableStateOf(false)
    private var mainPresses by mutableIntStateOf(0)

    /** Three answers in a frame that, as a task's does, runs its main action on Enter once per press, checking them. */
    private fun showAnswers(role: Role) {
        lateinit var inputModes: InputModeManager
        compose.setContent {
            inputModes = LocalInputModeManager.current
            ZoonkTheme {
                keys.Host {
                    Column(
                        Modifier.screenKeys { event ->
                            if (!event.isMainKey) return@screenKeys false
                            mainPresses++
                            checked = true
                            true
                        },
                    ) {
                        AnswerOptionGroup {
                            repeat(3) { index ->
                                AnswerOption(
                                    marker = index + 1,
                                    picked = index in picks,
                                    result = null,
                                    onClick = { picks = if (index in picks) picks - index else picks + index },
                                    enabled = !checked,
                                    role = role,
                                ) { Text("Option ${index + 1}") }
                            }
                        }
                    }
                }
            }
        }
        compose.runOnIdle { assertTrue(inputModes.requestInputMode(InputMode.Keyboard)) }
    }

    private fun focusSecondAnswer() {
        compose.onNodeWithText("Option 2").requestFocus().assertIsFocused()
    }

    private fun assertEnterPressesTheMainAction(role: Role) {
        showAnswers(role)
        picks = listOf(0, 1)
        focusSecondAnswer()

        compose.onRoot().performKeyInput { pressKey(Key.Enter) }
        compose.waitForIdle()

        assertEquals(1, mainPresses)
        assertEquals(listOf(0, 1), picks)
    }

    @Test
    fun `Enter on a focused pick-several answer presses the main action and keeps the picks`() =
        assertEnterPressesTheMainAction(Role.Checkbox)

    @Test
    fun `Enter still reaches the screen once checking locks the answers`() {
        showAnswers(Role.RadioButton)
        focusSecondAnswer()

        compose.onRoot().performKeyInput { pressKey(Key.Enter) }
        compose.waitForIdle()
        compose.runOnIdle {
            val enter = KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER)
            assertTrue(keys.dispatch(enter))
            assertTrue(keys.dispatch(KeyEvent.changeTimeRepeat(enter, enter.eventTime, 1)))
            assertTrue(keys.dispatch(KeyEvent.changeAction(enter, KeyEvent.ACTION_UP)))
        }

        assertEquals(2, mainPresses)
    }

    @Test
    fun `a pick made away from the focused answer takes the focus to it`() {
        showAnswers(Role.RadioButton)
        focusSecondAnswer()

        picks = listOf(2)

        compose.onNodeWithText("Option 3").assertIsFocused()
    }
}
