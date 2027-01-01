package com.zoonk.android.feature.activities.music

import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class RhythmTapPadTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    @Test
    fun aThumbThatLandsBeforeTheOtherLiftsCountsWhenItLands() {
        val taps = mutableListOf<Double>()
        val focus = FocusRequester()
        rule.setContent {
            ZoonkTheme { RhythmTapPad(isActive = true, isCountingIn = false, focus, onTap = taps::add) }
        }

        rule.onNode(hasClickAction()).performTouchInput {
            down(0, centerLeft)
            advanceEventTime(150)
            down(1, centerRight)
            advanceEventTime(50)
            up(0)
            advanceEventTime(100)
            down(0, centerLeft)
            up(0)
            up(1)
        }

        assertEquals(listOf(0.15, 0.15), taps.zipWithNext { earlier, later -> later - earlier }.map { Math.round(it * 1_000) / 1_000.0 })
    }
}
