package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.LearningProfileSuggestedInner
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w900dp-h900dp")
class PlanEditorResizeTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val restoration = StateRestorationTester(compose)

    private var width by mutableStateOf(411.dp)

    @Test
    fun anAudienceChangeThatFailsAfterResizeKeepsTheConfirmationOpenForRetry() {
        var pending by mutableStateOf(false)
        var failed by mutableStateOf(false)
        val outcomes = PlanOutcomes()
        showEditor {
            PlanEdits(
                pending = if (pending) setOf(PlanPart.Audience) else emptySet(),
                failed = if (failed) setOf(PlanPart.Audience) else emptySet(),
                setAudience = {
                    pending = true
                    failed = false
                },
                outcomes = outcomes,
            )
        }

        compose.onNodeWithText(appString(R.string.catalog_for_professionals)).performClick()
        compose.onNodeWithText(appString(R.string.plan_apply)).performClick()
        compose.onNodeWithText(appString(R.string.plan_cancel)).assertIsNotEnabled()

        compose.runOnIdle { width = 900.dp }
        compose.onNodeWithText(appString(R.string.plan_cancel)).assertIsNotEnabled()

        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText(appString(R.string.plan_cancel)).assertIsNotEnabled()

        compose.runOnIdle {
            pending = false
            failed = true
        }
        compose.onNodeWithText(appString(R.string.plan_save_failed)).assertIsDisplayed()
        compose.onNodeWithText(appString(R.string.plan_apply)).assertIsEnabled()

        compose.onNodeWithText(appString(R.string.plan_cancel)).performClick()
        compose.onNodeWithText(appString(R.string.catalog_for_professionals)).performClick()
        compose.onNodeWithText(appString(R.string.plan_save_failed)).assertDoesNotExist()

        compose.onNodeWithText(appString(R.string.plan_apply)).performClick()
        compose.runOnIdle { width = 411.dp }
        compose.onNodeWithText(appString(R.string.plan_cancel)).assertIsNotEnabled()

        compose.runOnIdle {
            pending = false
            outcomes.audienceSaved.send(outcomes.editor.number, Unit)
        }
        compose.onNodeWithText(appString(R.string.plan_apply)).assertDoesNotExist()
    }

    @Test
    fun aCountryAwaitingConfirmationStaysAsTheEditorMovesToTheSidePanel() {
        showEditor { PlanEdits() }

        compose.onNodeWithText(appString(R.string.country_label)).performClick()
        compose.onNodeWithText("Portugal").performClick()
        compose.onNodeWithText(appString(R.string.country_change_title)).assertIsDisplayed()

        assertConfirmationSurvivesTurningThePhone()
    }

    @Test
    fun aCountryPickedAgainAfterAFailedSaveStaysAsTheEditorMovesToTheSidePanel() {
        var failed by mutableStateOf(false)
        showEditor {
            PlanEdits(
                failed = if (failed) setOf(PlanPart.Country) else emptySet(),
                setContentCountry = { failed = true },
            )
        }

        compose.onNodeWithText(appString(R.string.country_label)).performClick()
        compose.onNodeWithText("Portugal").performClick()
        compose.onNodeWithText(appString(R.string.country_change_confirm)).performClick()
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.country_change_title)).assertDoesNotExist()

        compose.onNodeWithText("Portugal").performClick()
        compose.onNodeWithText(appString(R.string.country_change_title)).assertIsDisplayed()

        assertConfirmationSurvivesTurningThePhone()
    }

    private fun showEditor(edits: () -> PlanEdits) {
        val summary = learnerSummary()
        val goal =
            summary.goals.first().copy(
                countryDependent = true,
                contentCountry =
                    GoalContentCountry(
                        "BR",
                        "Brazil",
                        editable = true,
                        kind = GoalContentCountry.Kind.CONTENT,
                        rebuild = GoalContentCountry.Rebuild.NONE,
                        source = GoalContentCountry.Source.SAID,
                    ),
                suggested = listOf(LearningProfileSuggestedInner("PT", "Portugal", null)),
                audience =
                    GoalAudience(
                        built = GoalAudience.Built.GENERAL,
                        choice = null,
                        rebuild = GoalAudience.Rebuild.NONE,
                        switching = null,
                    ),
            )
        val page = PlanPageState(goal, plan(), summary.copy(goals = listOf(goal)))
        restoration.setContent {
            val density = LocalDensity.current
            val window = LocalWindowInfo.current
            val sized =
                object : WindowInfo by window {
                    override val containerSize get() = with(density) { IntSize(width.roundToPx(), 900.dp.roundToPx()) }
                }
            CompositionLocalProvider(LocalWindowInfo provides sized) {
                ZoonkTheme { PlanEditor(page.editorState(), edits(), section = null, onDismiss = {}) }
            }
        }
    }

    private fun assertConfirmationSurvivesTurningThePhone() {
        width = 900.dp
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.country_change_title)).assertIsDisplayed()

        restoration.emulateSavedInstanceStateRestore()
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.country_change_title)).assertIsDisplayed()
    }
}
