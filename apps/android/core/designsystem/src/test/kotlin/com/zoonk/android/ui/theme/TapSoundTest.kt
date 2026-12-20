package com.zoonk.android.ui.theme

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalSoundEffect
import androidx.compose.ui.platform.SoundEffect
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** A tap plays Zoonk's own sound or none, never Android's click on top (#4719), as on the web and iPhone. */
@RunWith(AndroidJUnit4::class)
class TapSoundTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun `a tap on a button or an answer plays no system click`() {
        var clicks = 0
        val counting =
            object : SoundEffect {
                override fun playClickSound() {
                    clicks++
                }
            }
        compose.setContent {
            CompositionLocalProvider(LocalSoundEffect provides counting) {
                ZoonkTheme {
                    Column {
                        Button(onClick = {}) { Text("Check") }
                        Text("Paris", Modifier.selectable(selected = false, onClick = {}))
                    }
                }
            }
        }

        compose.onNodeWithText("Check").performClick()
        compose.onNodeWithText("Paris").performClick()

        assertEquals(0, clicks)
    }
}
