package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isPopup
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppText
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.PlanChangeResult
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.time.LocalDate
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h2000dp")
class PlanEditorTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var asked by mutableStateOf(emptyMap<PlanPart, List<PlanOp>>())
    private var sheetAnswers by mutableStateOf(emptyMap<UUID, PlanChangeResult?>())
    private val toolAskers = mutableListOf<PlanAsker?>()

    private fun show(extra: String) {
        val summary = learnerSummary()
        val page = PlanPageState(summary.goals.first(), plan(extra), summary)
        compose.setContent {
            val edits =
                PlanEdits(
                    asked = asked,
                    chooseTools = { answer, asker ->
                        toolAskers += asker
                        asked = asked + (PlanPart.Tools to listOf(answer.operation))
                    },
                    sheetAnswers = sheetAnswers,
                )
            ZoonkTheme { Column { PlanEditorBody(page.editorState(), edits) } }
        }
    }

    @Test
    fun anEarlierToolSaveLeavesTheNextToolsSheetOpen() {
        show(TOOLS)
        compose.onNodeWithContentDescription(appString(R.string.plan_tool_choose_how, "Python")).performScrollTo().performClick()
        compose.onNodeWithText(appString(R.string.plan_tool_have)).performClick()
        compose.onNodeWithText(appString(R.string.plan_save)).performClick()
        compose.onNodeWithText(appString(R.string.plan_cancel)).performClick()
        compose.onNodeWithText(appPlural(R.plurals.plan_more_tools_later, 1, 1, "Spreadsheet")).performScrollTo().performClick()
        compose
            .onNodeWithContentDescription(
                appString(R.string.plan_tool_choose_how, "Spreadsheet (Google Sheets or Excel)"),
            ).performScrollTo()
            .performClick()

        compose.runOnIdle {
            val opening = (toolAskers.single() as PlanAsker.Sheet).opening
            sheetAnswers = sheetAnswers + (opening to PlanChangeResult(change = planChange(), status = PlanChangeResult.Status.APPLIED))
        }

        compose.onNodeWithText(appString(R.string.plan_tool_have_question)).assertIsDisplayed()
    }

    @Test
    fun changingDailyTimeUsesTheWeekShapeThatArrivedWhileTheMenuWasOpen() {
        val summary = learnerSummary()
        val plan = coveragePlan()
        val shape = plan.schedule.shape.copy(canDiffer = true, weekendDays = listOf(0L, 6L))
        var schedule by mutableStateOf(plan.schedule.copy(shape = shape))
        val drafts = EditorDrafts()
        val changes = mutableListOf<PlanOp>()
        val edits = PlanEdits(change = { _, operations, _ -> changes += operations })
        compose.setContent {
            ZoonkTheme {
                PlanScheduleSection(
                    PlanPageState(summary.goals.first(), plan.copy(schedule = schedule), summary).editorState(),
                    edits,
                    drafts,
                )
            }
        }

        compose
            .onNodeWithContentDescription(
                "${appString(R.string.plan_daily_study_time)}, ${formatMinutes(20, appLocale())}",
            ).performClick()
        compose.onNode(hasText(formatMinutes(30, appLocale())) and hasAnyAncestor(isPopup())).assertExists()
        compose.runOnIdle { schedule = schedule.copy(shape = shape.copy(weekend = 30)) }
        compose.onNode(hasText(formatMinutes(30, appLocale())) and hasAnyAncestor(isPopup())).performClick()

        assertEquals(listOf(PlanOp.WeekdayMinutes(listOf(1, 2, 3, 4, 5), 30)), changes)
    }

    @Test
    fun changingWeekendTimeAfterRemovingSaturdayLeavesSaturdayOff() {
        val summary = learnerSummary()
        val plan = coveragePlan()
        val shape = plan.schedule.shape.copy(canDiffer = true, weekend = 20, weekendDays = listOf(0L, 6L))
        var schedule by mutableStateOf(plan.schedule.copy(shape = shape))
        val drafts = EditorDrafts()
        val changes = mutableListOf<PlanOp>()
        val edits = PlanEdits(change = { _, operations, _ -> changes += operations })
        compose.setContent {
            ZoonkTheme {
                PlanScheduleSection(
                    PlanPageState(summary.goals.first(), plan.copy(schedule = schedule), summary).editorState(),
                    edits,
                    drafts,
                )
            }
        }
        compose.onNodeWithText(appString(R.string.weekend_time_label)).performClick()
        compose.onNode(hasText(formatMinutes(30, appLocale())) and hasAnyAncestor(isPopup())).assertExists()
        compose.runOnIdle { schedule = schedule.copy(shape = shape.copy(weekendDays = listOf(0L))) }
        compose.onNode(hasText(formatMinutes(30, appLocale())) and hasAnyAncestor(isPopup())).performClick()

        assertEquals(listOf(PlanOp.WeekdayMinutes(listOf(0), 30)), changes)
    }

    @Test
    fun movingTheDateUsesTheDateThatFinishedLoading() {
        val summary = learnerSummary()
        val plan = coveragePlan()
        val page = PlanPageState(summary.goals.first(), plan, summary)
        val date = LocalDate.of(2027, 4, 18)
        var search by mutableStateOf<TimeToCoverState>(TimeToCoverState.Idle)
        var searches = 0
        val changes = mutableListOf<PlanOp>()
        val edits =
            PlanEdits(
                findTimeToCover = { _, _ -> searches++ },
                change = { _, operations, _ -> changes += operations },
            )
        compose.setContent {
            ZoonkTheme { MoveDateSwitch(page.editorState(), edits.copy(timeToCover = search), remember { CoverageFocus() }) }
        }
        compose.onNodeWithText(appString(R.string.plan_move_date)).assertIsDisplayed()

        compose.runOnIdle { search = TimeToCoverState.Answered(planAdviceRevision(plan), timeToCover(fittingDate = date.toString())) }
        compose.onNode(hasAppText(R.string.plan_move_date_to, null)).performClick()

        assertEquals(0, searches)
        assertEquals(listOf(PlanOp.TargetDate(date)), changes)
    }

    @Test
    fun thePastDateSuggestionSearchesFromTheRefreshedPlan() {
        val summary = learnerSummary()
        val plan = coveragePlan()
        var shown by mutableStateOf(plan)
        val searchedMinutes = mutableListOf<Long>()
        val edits = PlanEdits(findTimeToCover = { asked, _ -> searchedMinutes += asked.schedule.dailyMinutes })
        val state = SlotState()
        val focus = SlotFocus()
        val host = SlotHost()
        compose.setContent {
            ZoonkTheme {
                val page = PlanPageState(summary.goals.first(), shown, summary)
                val links = PlanLinks(rememberAppNavigator(), page)
                val slot = Slot(page, edits, links, host, state, SuggestionLayout.Panel, focus)
                PastDateSuggestion(SlotItem.PastDate(4), slot, onAdjust = {})
            }
        }
        compose.onNodeWithText(appString(R.string.plan_find_date)).assertIsDisplayed()
        compose.runOnIdle { shown = plan.copy(schedule = plan.schedule.copy(dailyMinutes = 30)) }
        compose.onNodeWithText(appString(R.string.plan_find_date)).performClick()
        assertEquals(listOf(30L), searchedMinutes)
    }

    private companion object {
        const val TOOLS =
            """"tools":[{"choice":null,"essential":true,"later":false,"name":"Python","system":null},""" +
                """{"choice":null,"essential":false,"later":true,"name":"Spreadsheet (Google Sheets or Excel)","system":null}]"""
    }
}
