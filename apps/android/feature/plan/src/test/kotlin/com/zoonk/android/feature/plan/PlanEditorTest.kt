package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appPlural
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
@Config(qualifiers = "w411dp-h2000dp")
class PlanEditorTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var latest by mutableStateOf<EditorChange?>(null)
    private var asked by mutableStateOf(emptyMap<PlanPart, List<PlanOp>>())
    private var sheetAnswers by mutableStateOf(emptyMap<UUID, PathChangeResult?>())
    private val toolAskers = mutableListOf<PlanAsker?>()

    private fun show(extra: String) {
        val summary = learnerSummary()
        val page = PlanPageState(summary.goals.first(), plan(extra), summary)
        compose.setContent {
            val edits =
                PlanEdits(
                    asked = asked,
                    latest = latest,
                    chooseTools = { answer, asker ->
                        toolAskers += asker
                        asked = asked + (PlanPart.Tools to listOf(answer.operation))
                    },
                    sheetAnswers = sheetAnswers,
                )
            ZoonkTheme {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomCenter) {
                    Column { PlanEditorBody(page.editorState(), edits) }
                }
            }
        }
    }

    @Test
    fun aSaveKeepsTheToolInPlaceAndUndoInReach() {
        show(TOOLS)
        val row = compose.onNodeWithText("Python")
        val before = row.fetchSemanticsNode().boundsInRoot
        compose.runOnIdle { latest = EditorChange(planChange()) }
        assertEquals(before, row.fetchSemanticsNode().boundsInRoot)
        compose.onNodeWithContentDescription(appString(R.string.plan_undo)).assertIsDisplayed()
    }

    @Test
    fun anEarlierToolSaveLeavesTheNextToolsSheetOpen() {
        show(TOOLS)
        compose.onNodeWithText("Python").performScrollTo().performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).assertIsNotEnabled()
        compose.onNodeWithText(appString(R.string.plan_tool_setup)).performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).assertIsNotEnabled()
        compose.onNodeWithText(appString(R.string.plan_tool_have)).performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).performClick()
        compose.onNodeWithText(appString(R.string.plan_cancel)).performClick()
        compose.onNodeWithText(appPlural(R.plurals.plan_more_tools_later, 1, 1, "Spreadsheet")).performScrollTo().performClick()
        compose.onNodeWithText("Spreadsheet").performScrollTo().performClick()

        compose.runOnIdle {
            val opening = (toolAskers.single() as PlanAsker.Sheet).opening
            sheetAnswers =
                sheetAnswers +
                (
                    opening to
                        PathChangeResult(change = pathPlanChange(), onboardingMissions = null, status = PathChangeResult.Status.APPLIED)
                )
        }

        compose.onNodeWithText(appString(R.string.plan_tool_have_question)).assertIsDisplayed()
    }

    private companion object {
        const val TOOLS =
            """"tools":[{"choice":null,"essential":true,"later":false,"name":"Python","system":null},""" +
                """{"choice":null,"essential":false,"later":true,"name":"Spreadsheet (Google Sheets or Excel)","system":null}]"""
    }
}
