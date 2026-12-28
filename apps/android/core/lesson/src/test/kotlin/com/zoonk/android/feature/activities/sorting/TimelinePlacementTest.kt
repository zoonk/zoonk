package com.zoonk.android.feature.activities.sorting

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.timelinePlacements
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class TimelinePlacementTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun eachEventPutCloseEnoughGoesToItsRealDateAndTheLastOneAnswers() {
        var answer: ActivityAnswer? = null
        val props =
            ActivityProps(
                content = ActivityFixtures.content("timeline"),
                answer = null,
                expected = null,
                isCorrect = null,
                phase = ActivityPhase.Answering,
                isLocked = false,
                onAnswerChange = { answer = it },
            )
        compose.setContent { ZoonkTheme { timelineRenderer.canvas(props) } }

        compose.onNodeWithText(appString(R.string.activities_sorting_put_it_here)).performClick()
        compose.runOnIdle { assertNull(answer) }
        move("Moon landing", 1950)
        move("Cleopatra rules Egypt", -100)

        compose.runOnIdle { assertEquals(mapOf("moon" to 1969L, "cleo" to -51L), answer.timelinePlacements?.toMap()) }
    }

    private fun move(
        event: String,
        year: Long,
    ) {
        compose.onNodeWithContentDescription(event).performSemanticsAction(SemanticsActions.SetProgress) { set ->
            assertTrue(set(yearIndex(year).toFloat()))
        }
        compose.onNodeWithText(appString(R.string.activities_sorting_put_it_here)).performClick()
        compose.waitForIdle()
    }
}
