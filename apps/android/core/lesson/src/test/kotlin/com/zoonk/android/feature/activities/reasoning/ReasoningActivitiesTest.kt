package com.zoonk.android.feature.activities.reasoning

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSlotsValue as Slots

@RunWith(AndroidJUnit4::class)
class ReasoningActivitiesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aCorrectionNeverPairsIndividuallyValidCardsThatContradictEachOther() {
        val fields = (ActivityFixtures.content("slots") as Slots).value.fields
        assertEquals(listOf("keys", "yes"), fields.closest(listOf("keys", "no")))
        assertEquals(listOf("pocket", "no"), fields.closest(listOf("summary", "no")))
    }

    @Test
    fun switchingTheReturnDayAppliesTheWeekendRuleAndKeepsTheChoiceForReplay() {
        var kept: String? = null
        val props =
            ActivityProps(
                content = ActivityFixtures.content("ruleBoard"),
                answer = null,
                expected = null,
                isCorrect = null,
                phase = ActivityPhase.Explore,
                isLocked = false,
                onAnswerChange = { kept = it.assignmentPairs?.get("day") },
            )
        compose.setContent { ZoonkTheme { ruleBoardRenderer.canvas(props) } }
        compose.onNodeWithText("Saturday").performClick()
        compose.onNodeWithText("Weekend rule applies").assertIsDisplayed()
        assertEquals("1", kept)
    }
}
