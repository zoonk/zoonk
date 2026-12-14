package com.zoonk.android.feature.story

import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.isFocusable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** With a keyboard, Enter presses a story's main button on every screen, its last one's own included, and Escape closes. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w390dp-h850dp")
class StoryKeysTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var finished = 0
    private var closed = 0

    private fun showStory() =
        compose.setContent {
            val input = LocalInputModeManager.current
            LaunchedEffect(input) { input.requestInputMode(InputMode.Keyboard) }
            ZoonkTheme {
                CompositionLocalProvider(LocalStoryHost provides StoryHost()) {
                    Story(
                        beats =
                            listOf(
                                StoryBeat.Done("first", StoryTask.Learn, 10, 1, 1),
                                StoryBeat.Done("last", StoryTask.Learn, 10, 1, 1),
                            ),
                        live = true,
                        onClose = { closed++ },
                        navigate = {},
                        lastActions = { main -> Button(onClick = { finished++ }, modifier = main) { Text("Next lesson") } },
                    )
                }
            }
        }

    @Test
    fun enterGoesOnThroughTheStoryToItsLastAction() {
        showStory()

        compose.onRoot().performKeyInput { pressKey(Key.Enter) }
        compose.waitForIdle()
        compose.onNodeWithText("Next lesson").assertIsFocused().assert(!hasAnyAncestor(isFocusable()))
        assertEquals(0, finished)

        compose.onRoot().performKeyInput { pressKey(Key.Enter) }
        compose.waitForIdle()
        assertEquals(1, finished)
    }

    @Test
    fun escapeCloses() {
        showStory()

        compose.onRoot().performKeyInput { pressKey(Key.Escape) }
        compose.waitForIdle()

        assertEquals(1, closed)
    }
}
