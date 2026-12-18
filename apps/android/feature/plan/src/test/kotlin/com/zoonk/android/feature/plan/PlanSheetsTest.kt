package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PathChangeResult
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h1600dp")
class PlanSheetsTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var asker: PlanAsker? = null
    private var done = 0
    private val sheetAnswers = mutableStateMapOf<UUID, PathChangeResult?>()
    private var open by mutableStateOf(true)

    /** The view model's answer to the sheet that asked. */
    private fun answer(result: PathChangeResult?) {
        sheetAnswers[(asker as PlanAsker.Sheet).opening] = result
    }

    private fun focus() {
        val plan = plan(""""areas":[${area("Algebra", focused = true)},${area("Geometry")}]""")
        val page = learnerSummary().let { PlanPageState(it.goals.first(), plan, it) }
        val edits =
            PlanEdits(
                change = { _, _, asked -> asker = asked },
                sheetAnswers = sheetAnswers,
            )
        compose.setContent {
            ZoonkTheme { Column { if (open) ChooseFocusBody(page.editorState(), edits, onFocusTest = {}, onDone = { done++ }) } }
        }
    }

    @Test
    fun aFocusSavedFromAnEarlierOpeningLeavesTheNextOneOpen() {
        focus()
        compose.onNodeWithText("Geometry").performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).performClick()
        open = false
        compose.waitForIdle()
        open = true
        compose.waitForIdle()

        answer(PathChangeResult(change = null, onboardingMissions = null, status = PathChangeResult.Status.APPLIED))

        compose.onNodeWithText(appString(R.string.plan_save)).assertIsDisplayed()
        assertEquals(0, done)
    }

    @Test
    fun aFocusThePlanRefusedShowsThePlanAsItIsNow() {
        val summary = learnerSummary()

        fun page(areas: String) = PlanPageState(summary.goals.first(), plan(""""areas":[$areas]"""), summary).editorState()
        var shown by mutableStateOf(page("${area("Algebra", focused = true)},${area("Geometry")}"))
        var edits by mutableStateOf(PlanEdits(change = { _, _, asked -> asker = asked }))
        compose.setContent {
            ZoonkTheme { Column { ChooseFocusBody(shown, edits, onFocusTest = {}, onDone = { done++ }) } }
        }
        compose.onNodeWithText("Geometry").performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).performClick()

        val opening = (asker as PlanAsker.Sheet).opening
        shown = page("${area("Algebra and functions", focused = true)},${area("Geometry and measures")}")
        edits = edits.copy(failed = setOf(PlanPart.Focus), sheetAnswers = mapOf(opening to null), sheetRefusals = setOf(opening))

        compose.onNodeWithText(appString(R.string.plan_focus_refused)).assertIsDisplayed()
        compose.onNodeWithText("Algebra and functions").assertIsOn()
        compose.onNodeWithText("Geometry and measures").assertIsOff()
        compose.onNodeWithText(appString(R.string.plan_save)).assertIsNotEnabled()
        compose.onNodeWithText(appString(R.string.plan_save_failed)).assertDoesNotExist()
        assertEquals(0, done)
    }

    private companion object {
        val BASES =
            """
            "bases":{"daysLeft":12,"knownCount":0,"items":[
             {"area":"Matemática","choice":"essential","choices":["deep","essential","quick","skip"],
              "minutes":{"deep":120,"essential":40,"quick":10},"name":"Frações","neededFor":["Probabilidade"],
              "skillId":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01","studied":false}]}
            """.trimIndent()
    }
}
