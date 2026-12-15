package com.zoonk.android.feature.activities.sorting

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.click
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.timelinePlacements
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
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
    fun movingTheActiveEventOnTheAxisKeepsTheOtherDate() {
        var answer by mutableStateOf<ActivityAnswer?>(null)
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
        compose.setContent {
            ZoonkTheme { timelineRenderer.canvas(props.copy(answer = answer)) }
        }

        compose.onNodeWithContentDescription("Place Moon landing on the timeline").performClick()
        compose.onNodeWithContentDescription("Place Cleopatra rules Egypt on the timeline").performClick()
        val before = compose.runOnIdle { checkNotNull(answer.timelinePlacements).toMap() }
        compose.onNodeWithContentDescription("A timeline from", substring = true).performTouchInput { click(topLeft) }

        compose.runOnIdle {
            assertEquals(mapOf("moon" to before.getValue("moon"), "cleo" to -3000L), answer.timelinePlacements?.toMap())
        }
    }
}
