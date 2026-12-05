package com.zoonk.android.feature.audio

import android.view.HapticFeedbackConstants
import android.view.View
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.feature.story.StoryHost
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

@RunWith(AndroidJUnit4::class)
class AnswerSoundsTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun onlyNewChecksPlayTheirCue() {
        val check = mutableStateOf<Int?>(0)
        lateinit var view: View

        compose.setContent {
            val hostView = LocalView.current
            SideEffect { view = hostView }
            val speech = previewSpeech()
            val sounds = remember(hostView, speech) { Sounds(hostView.context, speech) }
            CompositionLocalProvider(LocalStoryHost provides StoryHost(sounds = sounds, soundsOn = { false })) {
                rememberAnswerSounds(check.value?.let { false }, check.value)
            }
        }

        compose.runOnIdle { assertEquals(-1, shadowOf(view).lastHapticFeedbackPerformed()) }

        compose.runOnIdle { check.value = 1 }
        compose.runOnIdle {
            assertEquals(HapticFeedbackConstants.KEYBOARD_TAP, shadowOf(view).lastHapticFeedbackPerformed())
            view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            check.value = null
        }

        compose.runOnIdle { check.value = 1 }
        compose.runOnIdle {
            assertEquals(HapticFeedbackConstants.LONG_PRESS, shadowOf(view).lastHapticFeedbackPerformed())
            check.value = 2
        }

        compose.runOnIdle {
            assertEquals(HapticFeedbackConstants.KEYBOARD_TAP, shadowOf(view).lastHapticFeedbackPerformed())
        }
    }
}
