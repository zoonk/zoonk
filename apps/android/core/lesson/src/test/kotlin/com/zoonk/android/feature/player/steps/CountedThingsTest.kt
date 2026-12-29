package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.player.model.CountedPlace
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CountedThingsTest {
    @get:Rule val rule = createComposeRule()

    private val count =
        listOf("one", "two", "three").mapIndexed { thing, text ->
            CountedPlace(left = thing / 3.0, top = 0.0, width = 1 / 3.0, height = 1.0, text = text, audioUrl = "$text.mp3")
        }

    @Test
    fun numbersGoUpInWhateverOrderThingsAreTouchedAndATouchedOneSaysItsOwnAgain() {
        var touched by mutableStateOf(emptyList<Int>())
        val said = mutableListOf<String>()
        rule.setContent {
            ZoonkTheme {
                CountedThings(count, touched, showsHand = touched.isEmpty(), Modifier.size(300.dp, 200.dp)) { order, number ->
                    touched = order
                    said += number.text
                }
            }
        }

        listOf(2, 0, 2, 1, 0).forEach { thing ->
            rule.onAllNodes(hasClickAction())[thing].performClick()
            rule.waitForIdle()
        }

        assertEquals(listOf("one", "two", "one", "three", "two"), said)
    }
}
