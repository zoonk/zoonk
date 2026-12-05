package com.zoonk.android.feature.story

import android.os.Looper
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StoryHapticsTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private lateinit var view: View

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun theWinKeepsBothImpactsWhileItsBeatIsVisible() {
        showWin()

        finishHaptics()

        assertEquals(HapticFeedbackConstants.CONFIRM, shadowOf(view).lastHapticFeedbackPerformed())
        System.getProperty("zoonk.shots")?.takeIf { it.isNotEmpty() }?.let { folder ->
            compose.mainClock.autoAdvance = true
            val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
            writeRender(File(folder, "duel-win-phone.png").apply { parentFile?.mkdirs() }, bitmap)
        }
    }

    @Test
    fun continuingPastAWinCancelsItsSecondImpact() {
        showWin()

        compose.onNodeWithText(appString(R.string.steps_continue)).performClick()
        compose.mainClock.advanceTimeByFrame()
        finishHaptics()

        assertEquals(HapticFeedbackConstants.LONG_PRESS, shadowOf(view).lastHapticFeedbackPerformed())
    }

    @Test
    fun backgroundingTheWinCancelsItsSecondImpact() {
        showWin()

        compose.activityRule.scenario.moveToState(Lifecycle.State.STARTED)
        finishHaptics()
        compose.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)

        assertEquals(HapticFeedbackConstants.LONG_PRESS, shadowOf(view).lastHapticFeedbackPerformed())
    }

    private fun showWin() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val hostView = LocalView.current
            SideEffect { view = hostView }
            val speech = previewSpeech()
            val sounds = remember(hostView, speech) { Sounds(hostView.context, speech) }
            ZoonkTheme {
                CompositionLocalProvider(LocalStoryHost provides StoryHost(sounds = sounds, soundsOn = { false })) {
                    Story(
                        beats = listOf(StoryBeat.DuelOutcome("duel", true, 7, 8, 6, 200, true)),
                        live = true,
                        onClose = {},
                        navigate = {},
                        ending = {},
                    )
                }
            }
        }
        compose.mainClock.advanceTimeByFrame()
        assertEquals(HapticFeedbackConstants.LONG_PRESS, shadowOf(view).lastHapticFeedbackPerformed())
    }

    private fun finishHaptics() {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1))
    }
}
